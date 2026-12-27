'use strict';
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
process.env.ADMIN_TOKEN = 'test-admin-token';

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createServer } = require('../src/server');
const { Store } = require('../src/store');

let server, base, token, userId, pendingPaymentId;

async function api(method, p, { body, token: tk, admin, signature } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (tk) headers.Authorization = 'Bearer ' + tk;
  if (admin) headers['X-Admin-Token'] = admin;
  if (signature) headers['X-Signature'] = signature;
  const res = await fetch(base + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json = {};
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, text };
}

before(async () => {
  const dbPath = path.join(os.tmpdir(), `chatpay-test-${process.pid}.json`);
  try { fs.unlinkSync(dbPath); } catch {}
  server = createServer(new Store(dbPath));
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test('health + rates are public', async () => {
  const h = await api('GET', '/health');
  assert.equal(h.status, 200);
  const r = await api('GET', '/api/rates');
  assert.equal(r.status, 200);
  assert.equal(r.json.rates.find(x => x.code === '+880').ratePaisa, 130);
});

test('OTP login creates user with server-side ৳10 welcome balance', async () => {
  const otp = await api('POST', '/api/auth/request-otp', { body: { phone: '01712345678' } });
  assert.equal(otp.status, 200);
  assert.match(otp.json.demoOtp, /^\d{6}$/); // dev mode returns it

  const wrong = await api('POST', '/api/auth/verify-otp', { body: { phone: '01712345678', code: '000000' } });
  assert.equal(wrong.status, 401);

  const ok = await api('POST', '/api/auth/verify-otp', { body: { phone: '01712345678', code: otp.json.demoOtp } });
  assert.equal(ok.status, 200);
  token = ok.json.token; userId = ok.json.user.id;
  assert.equal(ok.json.user.balancePaisa, 1000);
});

test('client cannot set its own balance via PATCH /me', async () => {
  const r = await api('PATCH', '/api/me', { token, body: { name: 'Rahim', balancePaisa: 99999999, balance: 999999 } });
  assert.equal(r.status, 200);
  assert.equal(r.json.user.name, 'Rahim');
  assert.equal(r.json.user.balancePaisa, 1000); // unchanged
});

test('mock recharge credits, pending provider payment + idempotent webhook', async () => {
  const mock = await api('POST', '/api/wallet/recharge', { token, body: { amount: 500, provider: 'mock' } });
  assert.equal(mock.status, 201);
  assert.equal(mock.json.payment.status, 'paid');
  assert.equal(mock.json.credited, true);

  const ssl = await api('POST', '/api/wallet/recharge', { token, body: { amount: 200, provider: 'sslcommerz' } });
  assert.equal(ssl.status, 201);
  assert.equal(ssl.json.payment.status, 'pending');
  pendingPaymentId = ssl.json.payment.id;

  const beforeBal = (await api('GET', '/api/wallet', { token })).json.balancePaisa;
  const payload = JSON.stringify({ paymentId: pendingPaymentId, amount: 200 });
  const sig = crypto.createHmac('sha256', 'demo-secret').update(payload).digest('hex');
  // send raw payload so signature matches exactly
  const res = await fetch(base + '/api/payments/webhook/sslcommerz', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Signature': sig }, body: payload });
  assert.equal(res.status, 200);
  const afterBal = (await api('GET', '/api/wallet', { token })).json.balancePaisa;
  assert.equal(afterBal - beforeBal, 20000);

  // second identical webhook must NOT credit twice
  const res2 = await fetch(base + '/api/payments/webhook/sslcommerz', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Signature': sig }, body: payload });
  const j2 = await res2.json();
  assert.equal(j2.credited, false);
  const after2 = (await api('GET', '/api/wallet', { token })).json.balancePaisa;
  assert.equal(after2, afterBal);
});

test('bad webhook signature is rejected', async () => {
  const payload = JSON.stringify({ paymentId: pendingPaymentId, amount: 200 });
  const res = await fetch(base + '/api/payments/webhook/sslcommerz', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Signature': 'deadbeef' }, body: payload });
  assert.equal(res.status, 401);
});

test('package purchase deducts server price; call charge computed server-side', async () => {
  const buy = await api('POST', '/api/wallet/packages/buy', { token, body: { packageId: 'bd100' } });
  assert.equal(buy.status, 200);
  assert.equal(buy.json.pack.mins, 100);

  // 60s to Bangladesh while BD pack active -> charge 0, pack pays
  const c1 = await api('POST', '/api/calls/complete', { token, body: { to: '+8801812345678', seconds: 60 } });
  assert.equal(c1.status, 200);
  assert.equal(c1.json.call.chargePaisa, 0);
  assert.equal(c1.json.call.fromPackMins, 1);

  // 60s to India (no pack) at 160 paisa/min -> 160 charged from balance
  const balBefore = (await api('GET', '/api/wallet', { token })).json.balancePaisa;
  const c2 = await api('POST', '/api/calls/complete', { token, body: { to: '+919876543210', seconds: 60 } });
  assert.equal(c2.json.call.chargePaisa, 160);
  const balAfter = (await api('GET', '/api/wallet', { token })).json.balancePaisa;
  assert.equal(balBefore - balAfter, 160);
});

test('call session reports provider configuration honestly', async () => {
  const s = await api('POST', '/api/calls/session', { token, body: { to: '+8801712345678' } });
  assert.equal(s.status, 201);
  assert.equal(s.json.calling.twilio.configured, false);
  assert.equal(s.json.voiceToken, null);
});

test('agent join, PIN and business-wallet cash out (server-side)', async () => {
  const join = await api('POST', '/api/agent/join', { token, body: { name: 'Rahim', area: 'Jeddah' } });
  assert.equal(join.status, 200);
  assert.equal(join.json.agent.joined, true);
  assert.equal(join.json.agent.totals.totalPaisa, 158300);

  const noPin = await api('POST', '/api/agent/cashout', { token, body: { amount: 100, method: 'bKash', number: '01712345678', pin: '1234' } });
  assert.equal(noPin.status, 400);

  await api('POST', '/api/agent/set-pin', { token, body: { pin: '1234' } });
  const wrongPin = await api('POST', '/api/agent/cashout', { token, body: { amount: 100, method: 'bKash', number: '01712345678', pin: '9999' } });
  assert.equal(wrongPin.status, 401);

  const ok = await api('POST', '/api/agent/cashout', { token, body: { amount: 100, method: 'bKash', number: '01712345678', pin: '1234' } });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.agent.businessBalancePaisa, 8000); // 180 - 100
});

test('admin can change rates (token required); push subscribe stores endpoint', async () => {
  const denied = await api('PATCH', '/api/admin/rates', { body: { code: '+880', rate: 1.4 } });
  assert.equal(denied.status, 401);

  const ok = await api('PATCH', '/api/admin/rates', { admin: 'test-admin-token', body: { code: '+880', rate: 1.4 } });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.rate.ratePaisa, 140);
  await api('PATCH', '/api/admin/rates', { admin: 'test-admin-token', body: { code: '+880', rate: 1.3 } }); // restore

  const sub = await api('POST', '/api/push/subscribe', { token, body: { endpoint: 'https://push.example/abc', keys: { p256dh: 'k', auth: 'a' } } });
  assert.equal(sub.status, 201);
  const t = await api('POST', '/api/push/test', { token, body: {} });
  assert.equal(t.status, 200);
  assert.equal(t.json.subscriptions, 1);
});
