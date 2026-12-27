'use strict';
/**
 * CHAT-Pay CDR watcher — runs next to FreeSWITCH (same docker-compose).
 *
 * Subscribes to ESL CHANNEL_HANGUP_COMPLETE events and POSTs a signed CDR
 * {callId, extension, to, seconds, fsUuid} to the CHAT-Pay backend
 * (POST /api/calls/cdr, HMAC-SHA256 with FREESWITCH_WEBHOOK_SECRET).
 * The backend — never this script — computes the charge from server rates.
 *
 * Env: ESL_HOST, ESL_PORT, ESL_PASSWORD, BACKEND_API_URL, FREESWITCH_WEBHOOK_SECRET
 */
const net = require('net');
const crypto = require('crypto');

const ESL_HOST = process.env.ESL_HOST || '127.0.0.1';
const ESL_PORT = Number(process.env.ESL_PORT || 8021);
const ESL_PASSWORD = process.env.ESL_PASSWORD || '';
const BACKEND = (process.env.BACKEND_API_URL || '').replace(/\/$/, '');
const SECRET = process.env.FREESWITCH_WEBHOOK_SECRET || '';

if (!ESL_PASSWORD) { console.error('[cdr] ESL_PASSWORD missing'); process.exit(1); }
if (!BACKEND) { console.error('[cdr] BACKEND_API_URL missing'); process.exit(1); }
if (!SECRET) { console.error('[cdr] FREESWITCH_WEBHOOK_SECRET missing'); process.exit(1); }

function sign(raw) {
  return crypto.createHmac('sha256', SECRET).update(raw).digest('hex');
}

async function postCdr(payload) {
  const raw = JSON.stringify(payload);
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`${BACKEND}/api/calls/cdr`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-signature': sign(raw) },
        body: raw,
      });
      const text = await res.text();
      if (!res.ok) throw new Error(`backend ${res.status}: ${text.slice(0, 200)}`);
      console.log('[cdr] billed', payload.callId || payload.extension, payload.to, payload.seconds + 's', text.slice(0, 120));
      return;
    } catch (e) {
      console.error(`[cdr] attempt ${attempt} failed: ${e.message}`);
      if (attempt < 3) await new Promise(r => setTimeout(r, 2000 * attempt));
    }
  }
}

/** Parse one ESL plain frame (headers block, optional body by Content-Length). */
function parseFrame(frame) {
  const headers = {};
  for (const line of frame.split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) headers[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return headers;
}

function handleEvent(h) {
  if (h['Event-Name'] !== 'CHANNEL_HANGUP_COMPLETE') return;
  const to = h['variable_chatpay_destination'];
  if (!to) return; // internal/extension traffic — not a billed PSTN call
  const seconds = Math.max(0, Math.floor(Number(h['variable_billsec'] || h['variable_duration'] || 0)));
  const payload = {
    callId: h['variable_chatpay_call_id'] || undefined,
    extension: h['variable_sip_from_user'] || h['variable_chatpay_extension'] || undefined,
    to,
    seconds,
    fsUuid: h['unique-id'] || h['Event-UUID'] || undefined,
  };
  postCdr(payload).catch(e => console.error('[cdr] post failed:', e.message));
}

function connect() {
  console.log(`[cdr] connecting to ESL ${ESL_HOST}:${ESL_PORT} ...`);
  const sock = net.createConnection(ESL_PORT, ESL_HOST);
  let buf = '';
  sock.setEncoding('utf8');
  sock.on('connect', () => console.log('[cdr] connected'));
  sock.on('data', chunk => {
    buf += chunk;
    // ESL frames are separated by a blank line; consume Content-Length bodies too.
    for (;;) {
      const sep = buf.indexOf('\n\n');
      if (sep === -1) break;
      const head = buf.slice(0, sep);
      const len = Number((head.match(/Content-Length:\s*(\d+)/i) || [])[1] || 0);
      if (buf.length < sep + 2 + len) break; // wait for full body
      const frame = head;
      buf = buf.slice(sep + 2 + len);
      const h = parseFrame(frame);
      if (h['Content-Type'] === 'auth/request') {
        sock.write(`auth ${ESL_PASSWORD}\n\n`);
      } else if (String(h['Reply-Text'] || '').startsWith('+OK')) {
        sock.write('event plain CHANNEL_HANGUP_COMPLETE\n\n');
        console.log('[cdr] subscribed to CHANNEL_HANGUP_COMPLETE');
      } else {
        handleEvent(h);
      }
    }
  });
  sock.on('error', e => console.error('[cdr] socket error:', e.message));
  sock.on('close', () => {
    console.error('[cdr] disconnected — reconnecting in 3s');
    setTimeout(connect, 3000);
  });
}

connect();
