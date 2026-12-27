'use strict';
/**
 * External provider adapters.
 *
 * Each adapter has two states:
 *  - NOT CONFIGURED (env vars missing): returns a clear status so the app can
 *    show "connect Twilio/bKash..." instead of pretending. Dev/demo flows
 *    (mock payments, demo OTP in responses) still work.
 *  - CONFIGURED: performs the real first step (Twilio Voice token, SSLCommerz
 *    checkout fields, signature-verified webhooks). The remaining provider
 *    dance (e.g. bKash tokenized API token fetch, Nagad RSA signing) is
 *    isolated in these functions — fill them in with your merchant credentials.
 */
const crypto = require('crypto');

const env = k => (process.env[k] || '').trim();
const isDev = () => process.env.NODE_ENV !== 'production';

/** FreeSWITCH+wholesale-SIP is usable when the browser WSS endpoint, SIP
 *  domain, carrier trunk and the shared extension password are all set. */
function freeswitchSipConfigured() {
  return !!(env('FREESWITCH_WSS_URL') && env('SIP_DOMAIN') && env('SIP_CARRIER_HOST') && env('FREESWITCH_EXTENSION_PASSWORD'));
}

/** Deterministic SIP extension per user (u123 -> 1123) — no DB column needed.
 *  Reverse lookup (cdr-watcher reports the extension) uses the same function. */
function sipExtensionFor(userId) {
  const n = parseInt(String(userId || '').replace(/\D/g, ''), 10);
  if (!Number.isFinite(n)) return null;
  return String(1000 + (n % 9000));
}
function userIdForExtension(extension) {
  const n = parseInt(String(extension || ''), 10);
  if (!Number.isFinite(n) || n < 1000 || n > 9999) return null;
  return 'u' + (n - 1000);
}

/** Browser SIP.js client config for one signed-in user. The extension
 *  password is the FreeSWITCH pool password (FREESWITCH_EXTENSION_PASSWORD);
 *  never expose carrier credentials here — those stay on the FS server. */
function sipClientConfig(user) {
  const configured = freeswitchSipConfigured();
  return {
    configured,
    mode: configured ? 'freeswitch-webrtc' : 'demo',
    wssUrl: env('FREESWITCH_WSS_URL') || null,
    domain: env('SIP_DOMAIN') || null,
    extension: user ? sipExtensionFor(user.id) : null,
    password: configured ? env('FREESWITCH_EXTENSION_PASSWORD') : null,
    missing: ['FREESWITCH_WSS_URL', 'SIP_DOMAIN', 'SIP_CARRIER_HOST', 'FREESWITCH_EXTENSION_PASSWORD']
      .filter(k => !env(k)),
  };
}

function providerStatus() {
  return {
    calling: {
      twilio: {
        configured: !!(env('TWILIO_API_KEY_SID') && env('TWILIO_API_KEY_SECRET') && env('TWILIO_ACCOUNT_SID') && env('TWILIO_TWIML_APP_SID')),
        missing: ['TWILIO_API_KEY_SID', 'TWILIO_API_KEY_SECRET', 'TWILIO_ACCOUNT_SID', 'TWILIO_TWIML_APP_SID'].filter(k => !env(k)),
      },
      vonage: { configured: !!(env('VONAGE_API_KEY') && env('VONAGE_API_SECRET')) },
      sipTrunk: { configured: !!env('SIP_TRUNK_URI') },
      // Wholesale SIP carrier + self-hosted FreeSWITCH media server (see chat-pay/freeswitch/).
      // The browser talks WebRTC (WSS) to FreeSWITCH; FreeSWITCH bridges to the
      // carrier gateway (e.g. IDT/PacketExchange BD termination). Billing is
      // server-side via the signed CDR webhook below.
      freeswitchSip: {
        configured: freeswitchSipConfigured(),
        missing: ['FREESWITCH_WSS_URL', 'SIP_DOMAIN', 'SIP_CARRIER_HOST', 'FREESWITCH_EXTENSION_PASSWORD']
          .filter(k => !env(k)),
        carrier: env('SIP_CARRIER_HOST') || null,
      },
    },
    payments: {
      sslcommerz: { configured: !!(env('SSLCOMMERZ_STORE_ID') && env('SSLCOMMERZ_STORE_PASSWD')) },
      bkash: { configured: !!(env('BKASH_APP_KEY') && env('BKASH_APP_SECRET')) },
      nagad: { configured: !!env('NAGAD_MERCHANT_ID') },
      mock: { configured: true, note: 'Dev-only instant payments' },
    },
    sms: { twilio: { configured: !!(env('TWILIO_ACCOUNT_SID') && env('TWILIO_AUTH_TOKEN') && env('TWILIO_SMS_FROM')) } },
    push: { webPush: { configured: !!(env('VAPID_PUBLIC_KEY') && env('VAPID_PRIVATE_KEY')) } },
  };
}

/** Dev OTP delivery: logs to console; with real Twilio SMS creds, swap in the Messages API call here. */
async function sendSms(phone, code) {
  console.log(`[sms] OTP for ${phone}: ${code}`);
  if (providerStatus().sms.twilio.configured) {
    // Real send: POST https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json
    // with Basic auth (sid:authToken), From=TWILIO_SMS_FROM, Body=`Your CHAT-Pay code is ${code}`.
    // Left as a documented call site so no fake "sent" claim is made from here.
    console.log('[sms] Twilio SMS configured — wire the Messages API call in providers.js sendSms().');
    return { sent: false, queued: true };
  }
  return { sent: false, queued: true, demo: true };
}

/** Twilio Voice JS capability token (HS256 JWT) — used by the browser dialer via @twilio/voice-sdk. */
function twilioVoiceToken(identity) {
  const st = providerStatus().calling.twilio;
  if (!st.configured) return null;
  const encode = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const scope = `scope:client:outgoing?appSid=${env('TWILIO_TWIML_APP_SID')}&clientName=${encodeURIComponent(identity)}`;
  const header = encode({ alg: 'HS256', typ: 'JWT', cty: 'twilio-cap;version=1.0' });
  const payload = encode({
    iss: env('TWILIO_API_KEY_SID'), sub: env('TWILIO_ACCOUNT_SID'), scope,
    exp: Math.floor(Date.now() / 1000) + 3600, jti: crypto.randomUUID() + '-' + Date.now(),
  });
  const sig = crypto.createHmac('sha256', env('TWILIO_API_KEY_SECRET')).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${sig}`;
}

/**
 * Start a checkout for a pending payment.
 * Returns { checkoutUrl, formFields?, autoComplete }.
 * autoComplete=true only for the dev `mock` provider.
 */
async function createCheckout(provider, payment) {
  const amountTaka = payment.amountPaisa / 100;
  switch (provider) {
    case 'mock':
      return { autoComplete: true, checkoutUrl: null };
    case 'sslcommerz': {
      if (!providerStatus().payments.sslcommerz.configured) return { autoComplete: false, checkoutUrl: null, error: 'SSLCommerz not configured: set SSLCOMMERZ_STORE_ID / SSLCOMMERZ_STORE_PASSWD' };
      // Real flow: POST form to https://sandbox.sslcommerz.com/gwprocess/v4/api.php
      // (store_id, store_passwd, total_amount, currency=BDT, tran_id=payment.id, success/fail/cancel/ipn_url).
      // The gateway redirects back and IPN hits /api/payments/webhook/sslcommerz.
      return {
        autoComplete: false,
        checkoutUrl: 'https://sandbox.sslcommerz.com/gwprocess/v4/api.php',
        formFields: { store_id: env('SSLCOMMERZ_STORE_ID'), total_amount: String(amountTaka), currency: 'BDT', tran_id: payment.id },
      };
    }
    case 'bkash': {
      if (!providerStatus().payments.bkash.configured) return { autoComplete: false, checkoutUrl: null, error: 'bKash not configured: set BKASH_APP_KEY / BKASH_APP_SECRET (+ merchant username/password)' };
      // Real flow (tokenized): POST /tokenized/checkout/token → POST /tokenized/checkout/create
      // with x-app-key header, invoice=payment.id; user approves in bKash app; callback hits webhook.
      return { autoComplete: false, checkoutUrl: null, error: 'bKash checkout create is implemented at the provider boundary — add your tokenized API calls in providers.js createCheckout()' };
    }
    case 'nagad': {
      if (!providerStatus().payments.nagad.configured) return { autoComplete: false, checkoutUrl: null, error: 'Nagad not configured: set NAGAD_MERCHANT_ID (+ RSA keys from Nagad)' };
      return { autoComplete: false, checkoutUrl: null, error: 'Nagad checkout is implemented at the provider boundary — add RSA-signed invoice creation in providers.js createCheckout()' };
    }
    default:
      return { autoComplete: false, checkoutUrl: null, error: `Unknown provider: ${provider}` };
  }
}

const WEBHOOK_SECRETS = {
  sslcommerz: () => env('SSLCOMMERZ_WEBHOOK_SECRET') || (isDev() ? 'demo-secret' : ''),
  bkash: () => env('BKASH_WEBHOOK_SECRET') || (isDev() ? 'demo-secret' : ''),
  nagad: () => env('NAGAD_WEBHOOK_SECRET') || (isDev() ? 'demo-secret' : ''),
  twilio: () => env('TWILIO_AUTH_TOKEN') || (isDev() ? 'demo-secret' : ''),
  freeswitch: () => env('FREESWITCH_WEBHOOK_SECRET') || (isDev() ? 'demo-secret' : ''),
  mock: () => env('MOCK_WEBHOOK_SECRET') || (isDev() ? 'demo-secret' : ''),
};

/** HMAC-SHA256 hex signature check (header `x-signature`). Dev accepts 'demo-secret' for mock. */
function verifyWebhookSignature(provider, rawBody, signature) {
  const secretFn = WEBHOOK_SECRETS[provider];
  if (!secretFn || !signature) return false;
  const secret = secretFn();
  if (!secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody || '').digest('hex');
  const a = Buffer.from(expected), b = Buffer.from(String(signature));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Web Push send — uses the optional `web-push` package only when VAPID keys are set. */
async function sendPush(subscription, payload) {
  if (!providerStatus().push.webPush.configured) {
    return { sent: false, queued: true, reason: 'VAPID keys not configured — generate with: npx web-push generate-vapid-keys' };
  }
  try {
    const webPush = require('web-push');
    webPush.setVapidDetails(env('VAPID_SUBJECT') || 'mailto:support@chat-pay.example', env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'));
    await webPush.sendNotification(subscription, JSON.stringify(payload));
    return { sent: true };
  } catch (e) {
    return { sent: false, error: e.message };
  }
}

module.exports = { providerStatus, sendSms, twilioVoiceToken, createCheckout, verifyWebhookSignature, sendPush, isDev, freeswitchSipConfigured, sipExtensionFor, userIdForExtension, sipClientConfig };
