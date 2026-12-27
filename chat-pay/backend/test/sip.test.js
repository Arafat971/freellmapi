'use strict';
/* FreeSWITCH + wholesale SIP: sip-config, call session caps, signed CDR billing. */
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
process.env.ADMIN_TOKEN = 'test-admin-token';
process.env.FREESWITCH_WSS_URL = 'wss://sip.chat-pay.example:7443';
process.env.SIP_DOMAIN = 'sip.chat-pay.example';
process.env.SIP_CARRIER_HOST = 'carrier.example.com';
process.env.FREESWITCH_EXTENSION_PASSWORD = 'pool-secret-123';
process.env.FREESWITCH_WEBHOOK_SECRET = 'fs-webhook-secret';

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createServer } = require('../src/server');
const { Store } = require('../src/store');

let server, base, token, userId, extension;

async function api(method, p, { body, token: tk, rawBody, sig } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (tk) headers.Authorization = 'Bearer ' + tk;
  if (sig) headers['x-signature'] = sig;
  const payload = rawBody !== undefined ? rawBody : (body === undefined ? undefined : JSON.stringify(body));
  const res = await fetch(base + p, { method, headers, body: payload });
  const text = await res.text();
  let json = {}; try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, text };
}
const sign = raw => crypto.createHmac('sha256', 'fs-webhook-secret').update(raw).digest('hex');

before(async () => {
  const dbPath = path.join(os.tmpdir(), `chatpay-siptest-${process.pid}.json`);
  try { fs.unlinkSync(dbPath); } catch {}
  server = createServer(new Store(dbPath));
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  const otp = await api('POST', '/api/auth/request-otp', { body: { phone: '01812345678' } });
  const ok = await api('POST', '/api/auth/verify-otp', { body: { phone: '01812345678', code: otp.json.demoOtp } });
  token = ok.json.token; userId = ok.json.user.id;
  await api('POST', '/api/wallet/recharge', { token, body: { amount: 500, provider: 'mock' } });
});
after(() => server.close());

test('provider status reports freeswitchSip configured from env', async () => {
  const r = await api('GET', '/api/providers/status');
  assert.equal(r.json.calling.freeswitchSip.configured, true);
  assert.equal(r.json.calling.freeswitchSip.carrier, 'carrier.example.com');
});

test('sip-config returns derived extension + pool password, no carrier creds', async () => {
  const r = await api('GET', '/api/calls/sip-config', { token });
  assert.equal(r.status, 200);
  assert.equal(r.json.configured, true);
  assert.equal(r.json.mode, 'freeswitch-webrtc');
  assert.equal(r.json.wssUrl, 'wss://sip.chat-pay.example:7443');
  assert.match(r.json.extension, /^\d{4}$/);
  assert.equal(r.json.password, 'pool-secret-123');
  extension = r.json.extension;
  const unauth = await api('GET', '/api/calls/sip-config');
  assert.equal(unauth.status, 401);
});

test('session creates call, caps maxSeconds by balance, returns sip config', async () => {
  const r = await api('POST', '/api/calls/session', { token, body: { to: '+8801712345678' } });
  assert.equal(r.status, 201);
  assert.equal(r.json.provider, 'freeswitch-webrtc');
  assert.equal(r.json.sip.extension, extension);
  assert.ok(r.json.maxSeconds > 60, 'maxSeconds positive: ' + r.json.maxSeconds);
  assert.ok(r.json.callId.startsWith('call_'));
});

test('signed CDR charges server-side and is idempotent', async () => {
  const s = await api('POST', '/api/calls/session', { token, body: { to: '+8801712345678' } });
  const callId = s.json.callId;
  const beforeBal = (await api('GET', '/api/wallet', { token })).json.balancePaisa;
  const body = { callId, fsUuid: 'fs-uuid-1', to: '+8801712345678', seconds: 60 };
  const raw = JSON.stringify(body);
  const r1 = await api('POST', '/api/calls/cdr', { rawBody: raw, sig: sign(raw) });
  assert.equal(r1.status, 200);
  assert.equal(r1.json.call.chargePaisa, 130); // 60s at 130 paisa/min
  const afterBal = (await api('GET', '/api/wallet', { token })).json.balancePaisa;
  assert.equal(beforeBal - afterBal, 130);
  const r2 = await api('POST', '/api/calls/cdr', { rawBody: raw, sig: sign(raw) }); // replay
  assert.equal(r2.json.alreadyCharged, true);
  const bal2 = (await api('GET', '/api/wallet', { token })).json.balancePaisa;
  assert.equal(bal2, afterBal);
});

test('bad CDR signature rejected; unknown callId 404', async () => {
  const raw = JSON.stringify({ callId: 'call_99999', to: '+8801712345678', seconds: 10 });
  const bad = await api('POST', '/api/calls/cdr', { rawBody: raw, sig: 'deadbeef' });
  assert.equal(bad.status, 401);
  const missing = await api('POST', '/api/calls/cdr', { rawBody: raw, sig: sign(raw) });
  assert.equal(missing.status, 404);
});

test('CDR by extension fallback bills the owning user; 121 is free', async () => {
  const beforeBal = (await api('GET', '/api/wallet', { token })).json.balancePaisa;
  const raw = JSON.stringify({ extension, to: '+8801712345678', seconds: 30, fsUuid: 'fs-2' });
  const r = await api('POST', '/api/calls/cdr', { rawBody: raw, sig: sign(raw) });
  assert.equal(r.status, 200);
  assert.equal(r.json.call.chargePaisa, 65); // 30s at 130/min
  const afterBal = (await api('GET', '/api/wallet', { token })).json.balancePaisa;
  assert.equal(beforeBal - afterBal, 65);

  const s121 = await api('POST', '/api/calls/session', { token, body: { to: '121' } });
  const raw121 = JSON.stringify({ callId: s121.json.callId, to: '121', seconds: 120 });
  const r121 = await api('POST', '/api/calls/cdr', { rawBody: raw121, sig: sign(raw121) });
  assert.equal(r121.json.call.chargePaisa, 0);
});
