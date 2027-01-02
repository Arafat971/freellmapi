'use strict';
/**
 * CHAT-Pay API server (zero required dependencies, Node >= 18).
 *
 * Money is ALWAYS integer paisa server-side. Clients can never set a balance:
 * every credit/debit happens here (recharge webhook, package purchase,
 * call charging computed from server rates, admin adjustment).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Store, seedAgent, taka } = require('./store');
const { hashOtp, hashPin, newOtp, signToken, verifyToken, timingSafeEqualStr } = require('./auth');
const providers = require('./providers');

const isDev = () => process.env.NODE_ENV !== 'production';
const nowIso = () => new Date().toISOString();
const round2 = n => Math.round(n * 100) / 100;

function adminToken() {
  return (process.env.ADMIN_TOKEN || '').trim() || (isDev() ? 'dev-admin-token' : null);
}

function createServer(store) {
  const db = store.data;

  function sendJson(res, status, obj) {
    const body = JSON.stringify(obj);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
    res.end(body);
  }
  const err = (res, status, code, message) => sendJson(res, status, { error: { code, message } });

  function readBody(req) {
    return new Promise((resolve, reject) => {
      let raw = '';
      req.on('data', chunk => { raw += chunk; if (raw.length > 1_000_000) req.destroy(); });
      req.on('end', () => {
        let json = {};
        if (raw) { try { json = JSON.parse(raw); } catch { json = {}; } }
        resolve({ raw, json });
      });
      req.on('error', reject);
    });
  }

  function authUser(req) {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : null;
    const payload = verifyToken(token);
    if (!payload) return null;
    return store.userById(payload.sub) || null;
  }
  function requireAuth(req, res) {
    const user = authUser(req);
    if (!user) err(res, 401, 'unauthorized', 'Valid Bearer token required');
    return user;
  }
  function requireAdmin(req, res) {
    const expected = adminToken();
    if (!expected) { err(res, 503, 'admin_disabled', 'ADMIN_TOKEN is not configured'); return false; }
    const given = req.headers['x-admin-token'] || (req.headers.authorization || '').replace(/^Bearer /, '');
    if (!given || !timingSafeEqualStr(given, expected)) { err(res, 401, 'unauthorized', 'Invalid admin token'); return false; }
    return true;
  }

  function publicUser(u) {
    return {
      id: u.id, phone: u.phone, name: u.name || null,
      balancePaisa: u.balancePaisa, balance: u.balancePaisa / 100,
      pack: u.pack, agentJoined: !!(u.agent && u.agent.joined),
      createdAt: u.createdAt,
    };
  }
  function addTx(user, label, amtPaisa, type) {
    user.tx.unshift({ label, amtPaisa, type: type || 'adjustment', t: new Date().toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) });
  }
  function rateForCountry(code) { return db.rates.find(r => r.code === code); }
  function countryForNumber(to) {
    const raw = String(to || '').trim();
    const digits = raw.replace(/\D/g, '');
    if (!digits || digits === '121') return rateForCountry('+880');
    const intl = raw.startsWith('+') ? digits : (digits.startsWith('01') ? '880' + digits.slice(1) : digits);
    const sorted = [...db.rates].sort((a, b) => b.code.length - a.code.length);
    for (const r of sorted) {
      const codeDigits = r.code.slice(1);
      if (intl.startsWith(codeDigits)) return r;
    }
    return rateForCountry('+880');
  }
  function packMinsFor(user, code) {
    return user.pack && user.pack.mins > 0 && user.pack.code === code ? user.pack.mins : 0;
  }
  function completePayment(payment) {
    if (payment.status === 'paid') return false;
    const user = store.userById(payment.userId);
    if (!user) return false;
    payment.status = 'paid'; payment.paidAt = nowIso();
    user.balancePaisa += payment.amountPaisa;
    addTx(user, `${payment.provider} recharge`, payment.amountPaisa, 'recharge');
    store.save();
    return true;
  }
  function chargeCall(user, call, to, seconds) {
    const country = countryForNumber(to);
    const durationMin = seconds / 60;
    let fromPack = 0;
    if (String(to || '').replace(/\D/g, '') === '121') { // free customer care — never billed
      call.to = to; call.seconds = seconds; call.chargePaisa = 0;
      call.fromPackMins = 0; call.country = country.code; call.status = 'charged';
      store.save(); return call;
    }
    if (user.pack && user.pack.code === country.code && user.pack.mins > 0) {
      fromPack = Math.min(user.pack.mins, durationMin);
      user.pack.mins = round2(user.pack.mins - fromPack);
    }
    let chargePaisa = Math.round((durationMin - fromPack) * country.ratePaisa);
    chargePaisa = Math.min(chargePaisa, user.balancePaisa);
    user.balancePaisa -= chargePaisa;
    call.to = to; call.seconds = seconds; call.chargePaisa = chargePaisa;
    call.fromPackMins = round2(fromPack); call.country = country.code; call.status = 'charged';
    if (chargePaisa > 0) addTx(user, `Call to ${to} (${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')})`, -chargePaisa, 'call');
    else if (fromPack > 0) addTx(user, `Pack minutes used (${seconds}s)`, 0, 'call');
    store.save();
    return call;
  }
  function agentPublic(user) {
    const A = user.agent;
    const cust = A.customers.reduce((s, c) => s + (c.earnedPaisa || 0), 0);
    const sub = A.subs.reduce((s, c) => s + (c.youEarnedPaisa || 0), 0);
    const { pinHash, ...safe } = A;
    return {
      ...safe,
      totals: {
        todayPaisa: A.ledger.filter(l => l.when === 'Today').reduce((s, l) => s + l.amtPaisa, 0),
        totalPaisa: cust + sub,
        businessPaisa: A.businessBalancePaisa,
        withdrawnPaisa: Math.max(0, cust + sub - A.businessBalancePaisa),
      },
    };
  }

  async function handle(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Admin-Token, X-Signature');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

    const url = new URL(req.url, 'http://localhost');
    const pathname = url.pathname.replace(/\/$/, '') || '/';
    const method = req.method;
    let body = {}, rawBody = '';
    if (method === 'POST' || method === 'PATCH') { const b = await readBody(req); body = b.json; rawBody = b.raw; }

    try {
      /* ---- public ---- */
      if (method === 'GET' && pathname === '/health') return sendJson(res, 200, { ok: true, service: 'chatpay-api', store: store.mode || 'unknown', time: nowIso() });
      if (method === 'GET' && pathname === '/') return sendJson(res, 200, { name: 'CHAT-Pay API', status: 'ok', providers: providers.providerStatus(), endpoints: ['/api/auth/request-otp', '/api/auth/verify-otp', '/api/me', '/api/wallet', '/api/wallet/recharge', '/api/rates', '/api/packages', '/api/calls/session', '/api/calls/complete', '/api/calls/sip-config', '/api/calls/cdr', '/api/agent/dashboard', '/admin'] });
      if (method === 'GET' && pathname === '/admin') {
        const file = path.join(__dirname, '..', 'public', 'admin.html');
        const html = fs.readFileSync(file, 'utf8');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(html);
      }
      if (method === 'GET' && pathname === '/api/providers/status') return sendJson(res, 200, providers.providerStatus());
      if (method === 'GET' && pathname === '/api/rates') return sendJson(res, 200, { currency: 'BDT', rates: db.rates.map(r => ({ ...r, rate: r.ratePaisa / 100 })) });
      if (method === 'GET' && pathname === '/api/packages') return sendJson(res, 200, { packages: db.packages.map(p => ({ ...p, price: p.pricePaisa / 100 })) });

      /* ---- auth: mobile OTP ---- */
      if (method === 'POST' && pathname === '/api/auth/request-otp') {
        const phone = String(body.phone || '').replace(/[\s-]/g, '');
        if (!/^\+?[0-9]{10,15}$/.test(phone)) return err(res, 400, 'invalid_phone', 'Enter a valid mobile number');
        const code = newOtp();
        db.otps[phone] = { hash: hashOtp(phone, code), expiresAt: Date.now() + 5 * 60 * 1000, attempts: 0 };
        store.save();
        await providers.sendSms(phone, code);
        return sendJson(res, 200, { ok: true, expiresInSec: 300, ...(isDev() ? { demoOtp: code } : {}) });
      }
      if (method === 'POST' && pathname === '/api/auth/verify-otp') {
        const phone = String(body.phone || '').replace(/[\s-]/g, '');
        const code = String(body.code || '').trim();
        const rec = db.otps[phone];
        if (!rec || rec.expiresAt < Date.now()) return err(res, 400, 'otp_expired', 'OTP expired — request a new code');
        if (rec.attempts >= 5) return err(res, 429, 'too_many_attempts', 'Too many attempts — request a new code');
        rec.attempts++;
        if (!timingSafeEqualStr(hashOtp(phone, code), rec.hash)) { store.save(); return err(res, 401, 'invalid_otp', 'Incorrect OTP'); }
        delete db.otps[phone];
        let user = store.userByPhone(phone);
        if (!user) {
          user = {
            id: 'u' + store.nextId('user'), phone, name: body.name || null,
            balancePaisa: taka(10), tx: [{ label: 'Welcome bonus', amtPaisa: taka(10), type: 'bonus', t: nowIso() }],
            pack: { code: '+880', mins: 0, label: '' }, agent: seedAgent(),
            pushSubscriptions: [], calls: [], createdAt: nowIso(),
          };
          db.users.push(user);
        }
        store.save();
        const token = signToken({ sub: user.id, phone: user.phone });
        return sendJson(res, 200, { token, user: publicUser(user) });
      }

      /* ---- me ---- */
      if (method === 'GET' && pathname === '/api/me') { const u = requireAuth(req, res); if (u) return sendJson(res, 200, { user: publicUser(u) }); return; }
      if (method === 'PATCH' && pathname === '/api/me') {
        const u = requireAuth(req, res); if (!u) return;
        // Only profile fields are client-writable. Balance/pack/agent money are server-controlled.
        if (typeof body.name === 'string' && body.name.trim()) u.name = body.name.trim().slice(0, 80);
        store.save();
        return sendJson(res, 200, { user: publicUser(u) });
      }

      /* ---- wallet & payments ---- */
      if (method === 'GET' && pathname === '/api/wallet') {
        const u = requireAuth(req, res); if (!u) return;
        return sendJson(res, 200, { balancePaisa: u.balancePaisa, balance: u.balancePaisa / 100, pack: u.pack, transactions: u.tx });
      }
      if (method === 'POST' && pathname === '/api/wallet/recharge') {
        const u = requireAuth(req, res); if (!u) return;
        const provider = String(body.provider || 'mock').toLowerCase();
        if (!['mock', 'sslcommerz', 'bkash', 'nagad'].includes(provider)) return err(res, 400, 'invalid_provider', 'provider must be mock, sslcommerz, bkash or nagad');
        const amountPaisa = Math.round(parseFloat(body.amount) * 100);
        if (!Number.isFinite(amountPaisa) || amountPaisa < taka(10) || amountPaisa > taka(25000)) return err(res, 400, 'invalid_amount', 'Amount must be between ৳10 and ৳25,000');
        const payment = { id: 'pay_' + store.nextId('payment'), userId: u.id, provider, amountPaisa, status: 'pending', createdAt: nowIso() };
        db.payments.push(payment);
        const checkout = await providers.createCheckout(provider, payment);
        let credited = false;
        if (checkout.autoComplete) credited = completePayment(payment);
        store.save();
        return sendJson(res, 201, {
          payment: { id: payment.id, amountPaisa, amount: amountPaisa / 100, provider, status: payment.status },
          credited, checkoutUrl: checkout.checkoutUrl || null, formFields: checkout.formFields || null, error: checkout.error || null,
        });
      }
      const payWebhook = pathname.match(/^\/api\/payments\/webhook\/(\w+)$/);
      if (method === 'POST' && payWebhook) {
        const provider = payWebhook[1];
        const sig = req.headers['x-signature'] || body.signature;
        if (!providers.verifyWebhookSignature(provider, rawBody, sig)) return err(res, 401, 'invalid_signature', 'Invalid webhook signature');
        const paymentId = body.paymentId || body.tran_id || body.id;
        const payment = db.payments.find(p => p.id === paymentId && p.provider === provider);
        if (!payment) return err(res, 404, 'payment_not_found', 'Payment not found');
        const amountPaisa = body.amountPaisa != null ? Number(body.amountPaisa) : (body.amount != null ? Math.round(parseFloat(body.amount) * 100) : null);
        if (amountPaisa != null && amountPaisa !== payment.amountPaisa) return err(res, 400, 'amount_mismatch', 'Webhook amount does not match payment');
        const credited = completePayment(payment); // idempotent
        return sendJson(res, 200, { ok: true, credited, status: payment.status });
      }
      if (method === 'POST' && pathname === '/api/wallet/packages/buy') {
        const u = requireAuth(req, res); if (!u) return;
        const pkg = db.packages.find(p => p.id === body.packageId);
        if (!pkg) return err(res, 404, 'package_not_found', 'Unknown package');
        if (u.pack.mins > 0 && u.pack.code !== pkg.code) return err(res, 409, 'pack_active', `Finish your current ${u.pack.label} pack first`);
        if (u.balancePaisa < pkg.pricePaisa) return err(res, 402, 'insufficient_balance', 'Insufficient balance');
        u.balancePaisa -= pkg.pricePaisa;
        u.pack = { code: pkg.code, mins: round2(u.pack.mins + pkg.mins), label: pkg.name };
        addTx(u, `Package: ${pkg.name}`, -pkg.pricePaisa, 'package');
        store.save();
        return sendJson(res, 200, { ok: true, balancePaisa: u.balancePaisa, pack: u.pack });
      }

      /* ---- calls ---- */
      if (method === 'POST' && pathname === '/api/calls/session') {
        const u = requireAuth(req, res); if (!u) return;
        const to = String(body.to || '').trim();
        if (!to) return err(res, 400, 'invalid_number', 'Destination number is required');
        const country = countryForNumber(to);
        const isFree = to.replace(/\D/g, '') === '121';
        const packMins = packMinsFor(u, country.code);
        const canCall = isFree || packMins > 0 || u.balancePaisa >= country.ratePaisa;
        if (!canCall) return err(res, 402, 'insufficient_balance', 'Insufficient balance or pack minutes');
        const call = { id: 'call_' + store.nextId('call'), userId: u.id, to, seconds: 0, chargePaisa: 0, status: 'pending', createdAt: nowIso() };
        db.calls.push(call); store.save();
        const voiceToken = providers.twilioVoiceToken('chatpay-' + u.id);
        const sip = providers.sipClientConfig(u);
        // Hard cap for the media server: pack seconds + what the balance affords.
        const maxSeconds = isFree ? 3600 : Math.min(7200,
          Math.floor(packMins * 60) + (country.ratePaisa > 0 ? Math.floor(u.balancePaisa / country.ratePaisa * 60) : 0));
        return sendJson(res, 201, {
          callId: call.id, country: country.code, ratePaisa: country.ratePaisa, packMins: round2(packMins),
          maxSeconds, provider: sip.configured ? 'freeswitch-webrtc' : (voiceToken ? 'twilio' : 'demo'),
          calling: providers.providerStatus().calling,
          voiceToken, sip,
          message: sip.configured
            ? 'Real call: connect the browser with SIP.js using `sip` config, INVITE the destination with header X-ChatPay-CallId=' + call.id + '. FreeSWITCH CDR webhook will bill server-side.'
            : (voiceToken ? 'Use @twilio/voice-sdk Device with voiceToken to place a real call.' : 'Calling provider not configured yet — set FREESWITCH_WSS_URL + SIP_CARRIER_HOST + SIP_DOMAIN + FREESWITCH_EXTENSION_PASSWORD (see chat-pay/freeswitch/) or TWILIO_* env vars. Session created for billing.'),
        });
      }
      if (method === 'POST' && pathname === '/api/calls/complete') {
        const u = requireAuth(req, res); if (!u) return;
        const seconds = Math.floor(Number(body.seconds));
        if (!Number.isFinite(seconds) || seconds < 0 || seconds > 7200) return err(res, 400, 'invalid_seconds', 'seconds must be 0..7200');
        let call = body.callId ? db.calls.find(c => c.id === body.callId && c.userId === u.id) : null;
        if (body.callId && !call) return err(res, 404, 'call_not_found', 'Call session not found');
        if (!call) { call = { id: 'call_' + store.nextId('call'), userId: u.id, to: body.to, seconds: 0, chargePaisa: 0, status: 'pending', createdAt: nowIso() }; db.calls.push(call); }
        if (call.status === 'charged') return sendJson(res, 200, { ok: true, alreadyCharged: true, call });
        chargeCall(u, call, call.to || body.to, seconds);
        return sendJson(res, 200, { ok: true, call, balancePaisa: u.balancePaisa, pack: u.pack });
      }
      /* Browser SIP.js config (real WebRTC calls via FreeSWITCH) */
      if (method === 'GET' && pathname === '/api/calls/sip-config') {
        const u = requireAuth(req, res); if (!u) return;
        return sendJson(res, 200, providers.sipClientConfig(u));
      }
      /* FreeSWITCH CDR webhook — the media server (chat-pay/freeswitch/cdr-watcher.js)
         POSTs this after hangup with HMAC header x-signature (FREESWITCH_WEBHOOK_SECRET).
         Billing happens HERE from server rates; the FS/watcher never sets amounts. */
      if (method === 'POST' && pathname === '/api/calls/cdr') {
        const sig = req.headers['x-signature'] || body.signature;
        if (!providers.verifyWebhookSignature('freeswitch', rawBody, sig)) return err(res, 401, 'invalid_signature', 'Invalid webhook signature');
        const seconds = Math.max(0, Math.min(7200, Math.floor(Number(body.seconds) || 0)));
        let call = body.callId ? db.calls.find(c => c.id === body.callId) : null;
        if (body.callId && !call) return err(res, 404, 'call_not_found', 'Call not found');
        let user;
        if (!call) { // fallback: watcher only knows the SIP extension (1000+n -> un)
          const uid = providers.userIdForExtension(body.extension);
          user = uid ? store.userById(uid) : null;
          if (!user) return err(res, 404, 'user_not_found', 'No user for extension/callId');
          call = { id: 'call_' + store.nextId('call'), userId: user.id, to: body.to || '', seconds: 0, chargePaisa: 0, status: 'pending', provider: 'freeswitch', createdAt: nowIso() };
          db.calls.push(call);
        } else {
          user = store.userById(call.userId);
          if (!user) return err(res, 404, 'user_not_found', 'Call owner not found');
        }
        if (call.status === 'charged') return sendJson(res, 200, { ok: true, alreadyCharged: true, call });
        call.provider = 'freeswitch'; if (body.fsUuid) call.fsUuid = body.fsUuid;
        chargeCall(user, call, body.to || call.to, seconds);
        return sendJson(res, 200, { ok: true, credited: true, call, balancePaisa: user.balancePaisa });
      }
      const callWebhook = pathname.match(/^\/api\/calls\/webhook\/(\w+)$/);
      if (method === 'POST' && callWebhook) {
        const sig = req.headers['x-signature'] || body.signature;
        if (!providers.verifyWebhookSignature(callWebhook[1], rawBody, sig)) return err(res, 401, 'invalid_signature', 'Invalid webhook signature');
        const call = db.calls.find(c => c.id === body.callId);
        if (!call) return err(res, 404, 'call_not_found', 'Call not found');
        if (call.status === 'charged') return sendJson(res, 200, { ok: true, alreadyCharged: true });
        const u = store.userById(call.userId);
        chargeCall(u, call, body.to || call.to, Math.floor(Number(body.seconds) || 0));
        return sendJson(res, 200, { ok: true, credited: true, call });
      }
      if (method === 'GET' && pathname === '/api/calls/history') {
        const u = requireAuth(req, res); if (!u) return;
        return sendJson(res, 200, { calls: db.calls.filter(c => c.userId === u.id && c.status === 'charged').slice().reverse() });
      }

      /* ---- agent ---- */
      if (method === 'POST' && pathname === '/api/agent/join') {
        const u = requireAuth(req, res); if (!u) return;
        if (!u.agent) u.agent = seedAgent();
        if (!u.agent.joined) {
          u.agent.joined = true;
          u.agent.name = String(body.name || u.name || 'Agent').trim().slice(0, 80);
          u.agent.area = String(body.area || '').trim().slice(0, 120);
          u.agent.code = u.agent.code || ('CPAGT-' + u.phone.replace(/\D/g, '').slice(-4));
        }
        store.save();
        return sendJson(res, 200, { agent: agentPublic(u) });
      }
      if (method === 'GET' && pathname === '/api/agent/dashboard') {
        const u = requireAuth(req, res); if (!u) return;
        if (!u.agent) u.agent = seedAgent();
        return sendJson(res, 200, { agent: agentPublic(u) });
      }
      if (method === 'POST' && pathname === '/api/agent/set-pin') {
        const u = requireAuth(req, res); if (!u) return;
        if (!/^\d{4}$/.test(String(body.pin || ''))) return err(res, 400, 'invalid_pin', 'PIN must be 4 digits');
        u.agent.pinHash = hashPin(String(body.pin));
        store.save();
        return sendJson(res, 200, { ok: true });
      }
      if (method === 'POST' && pathname === '/api/agent/customers') {
        const u = requireAuth(req, res); if (!u) return;
        if (!u.agent?.joined) return err(res, 403, 'not_agent', 'Join as agent first');
        const name = String(body.name || '').trim(), phone = String(body.phone || '').trim();
        if (!name || !phone) return err(res, 400, 'invalid_customer', 'Name and phone are required');
        u.agent.customers.unshift({ name, phone, area: String(body.area || '—').trim(), joined: 'Just now', rechargePaisa: 0, earnedPaisa: 0, last: '—' });
        store.save();
        return sendJson(res, 201, { agent: agentPublic(u) });
      }
      if (method === 'POST' && pathname === '/api/agent/subs') {
        const u = requireAuth(req, res); if (!u) return;
        if (!u.agent?.joined) return err(res, 403, 'not_agent', 'Join as agent first');
        const name = String(body.name || '').trim(), phone = String(body.phone || '').trim();
        if (!name || !phone) return err(res, 400, 'invalid_sub', 'Name and phone are required');
        const code = 'CPSUB-' + (phone.replace(/\D/g, '').slice(-4) || crypto.randomInt(1000, 9999));
        u.agent.subs.unshift({ name, phone, area: String(body.area || '—').trim(), code, joined: 'Just now', rechargePaisa: 0, youEarnedPaisa: 0, customers: 0, status: 'Active' });
        store.save();
        return sendJson(res, 201, { agent: agentPublic(u) });
      }
      if (method === 'POST' && pathname === '/api/agent/cashout') {
        const u = requireAuth(req, res); if (!u) return;
        const A = u.agent;
        if (!A?.joined) return err(res, 403, 'not_agent', 'Join as agent first');
        if (!A.pinHash) return err(res, 400, 'pin_not_set', 'Set your Txn PIN first');
        if (!timingSafeEqualStr(hashPin(String(body.pin || '')), A.pinHash)) return err(res, 401, 'invalid_pin', 'Incorrect Txn PIN');
        const amountPaisa = Math.round(parseFloat(body.amount) * 100);
        if (!Number.isFinite(amountPaisa) || amountPaisa < taka(100)) return err(res, 400, 'invalid_amount', 'Minimum cash out is ৳100');
        if (!['bKash', 'Nagad', 'Rocket'].includes(body.method)) return err(res, 400, 'invalid_method', 'Method must be bKash, Nagad or Rocket');
        if (!String(body.number || '').trim()) return err(res, 400, 'invalid_number', 'Cash out number is required');
        if (amountPaisa > A.businessBalancePaisa) return err(res, 402, 'insufficient_balance', 'Insufficient business wallet balance');
        A.businessBalancePaisa -= amountPaisa;
        A.cashouts.unshift({ amtPaisa: amountPaisa, method: body.method, number: String(body.number).trim(), when: 'Just now', status: 'Processing ⏳' });
        store.save();
        return sendJson(res, 200, { ok: true, agent: agentPublic(u) });
      }

      /* ---- push ---- */
      if (method === 'POST' && pathname === '/api/push/subscribe') {
        const u = requireAuth(req, res); if (!u) return;
        const sub = body.subscription || body;
        if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) return err(res, 400, 'invalid_subscription', 'Web Push subscription (endpoint + keys) is required');
        u.pushSubscriptions = u.pushSubscriptions || [];
        if (!u.pushSubscriptions.some(s => s.endpoint === sub.endpoint)) u.pushSubscriptions.push(sub);
        store.save();
        return sendJson(res, 201, { ok: true, subscriptions: u.pushSubscriptions.length });
      }
      if (method === 'POST' && pathname === '/api/push/test') {
        const u = requireAuth(req, res); if (!u) return;
        const subs = u.pushSubscriptions || [];
        const results = [];
        for (const s of subs) results.push(await providers.sendPush(s, { title: 'CHAT-Pay', body: 'Push notifications are working! 🔔', url: '/' }));
        return sendJson(res, 200, { subscriptions: subs.length, results, note: subs.length ? undefined : 'No subscriptions yet — subscribe from the app first.' });
      }

      /* ---- admin ---- */
      if (pathname.startsWith('/api/admin/')) {
        if (!requireAdmin(req, res)) return;
        if (method === 'GET' && pathname === '/api/admin/stats') {
          return sendJson(res, 200, {
            users: db.users.length,
            totalBalancePaisa: db.users.reduce((s, u) => s + u.balancePaisa, 0),
            payments: db.payments.length,
            paidPaisa: db.payments.filter(p => p.status === 'paid').reduce((s, p) => s + p.amountPaisa, 0),
            calls: db.calls.length,
          });
        }
        if (method === 'GET' && pathname === '/api/admin/users') return sendJson(res, 200, { users: db.users.map(publicUser) });
        const adjust = pathname.match(/^\/api\/admin\/users\/([\w-]+)\/adjust$/);
        if (method === 'POST' && adjust) {
          const u = store.userById(adjust[1]);
          if (!u) return err(res, 404, 'user_not_found', 'User not found');
          const amtPaisa = Math.round(parseFloat(body.amount) * 100);
          if (!Number.isFinite(amtPaisa) || amtPaisa === 0) return err(res, 400, 'invalid_amount', 'amount (signed taka) is required');
          if (u.balancePaisa + amtPaisa < 0) return err(res, 400, 'insufficient_balance', 'Adjustment would make balance negative');
          u.balancePaisa += amtPaisa;
          addTx(u, `Admin adjustment`, amtPaisa, 'adjustment');
          store.save();
          return sendJson(res, 200, { user: publicUser(u) });
        }
        if (method === 'PATCH' && pathname === '/api/admin/rates') {
          const rate = db.rates.find(r => r.code === body.code);
          if (!rate) return err(res, 404, 'country_not_found', 'Unknown country code');
          const ratePaisa = body.ratePaisa != null ? Math.round(Number(body.ratePaisa)) : Math.round(parseFloat(body.rate) * 100);
          if (!Number.isFinite(ratePaisa) || ratePaisa <= 0) return err(res, 400, 'invalid_rate', 'rate (taka/min) must be positive');
          rate.ratePaisa = ratePaisa;
          store.save();
          return sendJson(res, 200, { rate: { ...rate, rate: rate.ratePaisa / 100 } });
        }
        return err(res, 404, 'not_found', 'Admin endpoint not found');
      }

      return err(res, 404, 'not_found', `No route for ${method} ${pathname}`);
    } catch (e) {
      console.error('[api]', e);
      return err(res, 500, 'server_error', 'Internal server error');
    }
  }

  const server = http.createServer((req, res) => { handle(req, res).catch(e => { console.error(e); try { err(res, 500, 'server_error', 'Internal server error'); } catch {} }); });
  return server;
}

if (require.main === module) {
  (async () => {
    const port = Number(process.env.PORT || 4100);
    const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
    const supabaseKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
    let store;
    if (supabaseUrl && supabaseKey) {
      const { SupabaseStore } = require('./store-supabase');
      store = await SupabaseStore.create({ url: supabaseUrl, key: supabaseKey });
      console.log(`Store: Supabase (${supabaseUrl})`);
    } else {
      const dbPath = process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : path.join(__dirname, '..', 'data', 'db.json');
      store = new Store(dbPath);
      console.log(`Store: JSON file (${dbPath}) — set SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY to use Supabase`);
    }
    createServer(store).listen(port, '0.0.0.0', () => {
      console.log(`CHAT-Pay API listening on http://0.0.0.0:${port}`);
      console.log(`Admin panel: http://localhost:${port}/admin`);
      console.log('Providers:', JSON.stringify(providers.providerStatus()));
    });
  })().catch(e => { console.error('Failed to start CHAT-Pay API:', e.message); process.exit(1); });
}

module.exports = { createServer };
