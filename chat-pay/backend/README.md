# CHAT-Pay Backend (real server foundation)

Zero-required-dependency Node.js API (Node ≥ 18). The static site in `../`
is still a demo that keeps state in `localStorage`; **this backend is the
production foundation** — real OTP auth, server-authoritative wallet,
provider adapters, agent API, push subscriptions and an admin panel.

Money is stored as **integer paisa** and every balance change happens on the
server (recharge webhook, package purchase, server-computed call charges,
admin adjustment). Clients can never set a balance — there is a test for it.

## Quick start

```bash
cd chat-pay/backend
cp .env.example .env   # then fill secrets; dev defaults work without it
npm install            # optional: only for real Web Push sending (web-push)
npm test               # 9 API tests (OTP, wallet, webhook, packages, calls, agent, admin, push)
npm start              # http://localhost:4100  · admin panel at /admin
```

Dev conveniences (disabled when `NODE_ENV=production`):
- `POST /api/auth/request-otp` returns `demoOtp` in the response.
- Admin token defaults to `dev-admin-token`.
- Webhook HMAC secret defaults to `demo-secret` (header `x-signature`).
- Provider `mock` recharge credits instantly.

## API summary

| Area | Endpoints |
|---|---|
| Health / public | `GET /health`, `GET /api/rates`, `GET /api/packages`, `GET /api/providers/status` |
| Auth (mobile OTP) | `POST /api/auth/request-otp`, `POST /api/auth/verify-otp` → Bearer token (HS256 JWT, 30d). New numbers get ৳10 welcome balance. |
| Me / wallet | `GET /api/me`, `PATCH /api/me` (name only), `GET /api/wallet`, `POST /api/wallet/recharge` `{amount, provider: mock\|sslcommerz\|bkash\|nagad}`, `POST /api/wallet/packages/buy` |
| Payments webhook | `POST /api/payments/webhook/:provider` — HMAC `x-signature`, amount-checked, **idempotent** (double delivery never double-credits) |
| Calls | `POST /api/calls/session` (balance/pack check + Twilio Voice token if configured), `POST /api/calls/complete` (server computes charge from rates/pack), `POST /api/calls/webhook/:provider`, `GET /api/calls/history` |
| Agent | `POST /api/agent/join`, `GET /api/agent/dashboard`, `POST /api/agent/set-pin`, `POST /api/agent/cashout` (min ৳100, PIN-verified, business wallet), `POST /api/agent/customers`, `POST /api/agent/subs` |
| Push | `POST /api/push/subscribe`, `POST /api/push/test` (uses `web-push` when VAPID keys are set) |
| Admin (`X-Admin-Token`) | `GET /api/admin/stats`, `GET /api/admin/users`, `POST /api/admin/users/:id/adjust`, `PATCH /api/admin/rates` `{code, rate}` — plus the web UI at `/admin` |

## Admin panel

Open `http://localhost:4100/admin`: enter the admin token, load stats, edit
rates live (all users' `GET /api/rates` reflect the change immediately),
adjust user balances, and run the full OTP→recharge→call flow against the
real API. Provider configuration status is shown on the same page.

## Going live — provider checklist

Nothing here fakes a live provider: endpoints report `configured: false`
with the exact env vars that are missing until you add real credentials.

### 1. Database (server-side wallet) — Supabase ready ✅
The Supabase project **"chat-pay"** (`yeympzoyaukrpzlvvndk`, us-east-1)
already has the tables (`chatpay_users`, `chatpay_otps`, `chatpay_payments`,
`chatpay_calls`, `chatpay_rates`, `chatpay_packages`, `chatpay_counters`),
created from [`supabase/schema.sql`](supabase/schema.sql) and seeded with
14 rates / 7 packages. The backend switches automatically:

```bash
# in backend/.env (server-side only — NEVER share the service_role key in chat)
SUPABASE_URL=https://yeympzoyaukrpzlvvndk.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<Dashboard → Project Settings → API → service_role secret>
```

With those set, `npm start` logs `Store: Supabase (...)` and all wallet data
lives in Postgres (`src/store-supabase.js`, PostgREST adapter, queued
snapshots). Without them it falls back to the JSON file store
(`src/store.js`, `DB_PATH`) — same interface, used by the test suite.
`SUPABASE_ANON_KEY` (publishable) also works with the current permissive
policies; tighten the policies in `schema.sql` before exposing tables to
browsers directly. Health check reports the active store: `GET /health` →
`"store": "supabase" | "json-file"`.

### 2. SMS OTP
Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_SMS_FROM`. The send
call site is marked in `src/providers.js#sendSms` (Twilio Messages API) —
fill it in with your account; dev mode already logs/returns the code.

### 3. Real calls (browser → phone number)
- **Wholesale SIP + FreeSWITCH (implemented, recommended for BD rates):**
  self-hosted media server in [`../freeswitch/`](../freeswitch/) (Docker
  FreeSWITCH + carrier gateway + signed CDR watcher). Set
  `FREESWITCH_WSS_URL`, `SIP_DOMAIN`, `SIP_CARRIER_HOST`,
  `FREESWITCH_EXTENSION_PASSWORD`, `FREESWITCH_WEBHOOK_SECRET`; the browser
  gets its SIP.js config from `GET /api/calls/sip-config`, the session from
  `POST /api/calls/session` (balance-checked, `maxSeconds` cap), and billing
  lands server-side via `POST /api/calls/cdr`. Full Bengali setup guide:
  [`../freeswitch/README.md`](../freeswitch/README.md).
- **Twilio Voice:** create API Key (SID+secret), Account SID, and a TwiML App
  SID whose Voice URL returns TwiML dialling out via your caller number / SIP
  trunk. Fill `TWILIO_*` in `.env`. The browser dialer then uses
  `@twilio/voice-sdk` with the token from `POST /api/calls/session`; billing
  completes via `/api/calls/webhook/twilio` (provider-reported seconds →
  server charge). Note Twilio's BD termination list price (~$0.06/min) is far
  above the ৳1.30/min selling price — use it for app-to-app/tests, wholesale
  SIP for BD PSTN.
- **Vonage** (`VONAGE_API_KEY/SECRET`): status-only stub in `providers.js`.
- Caller-ID / DID numbers in Bangladesh need a licensed termination partner;
  the TwiML/SIP leg is where that number is presented.

### 4. Payments
- **SSLCommerz:** set `SSLCOMMERZ_STORE_ID/PASSWD` (+ webhook secret). The
  checkout fields are returned by `/api/wallet/recharge`; IPN hits the webhook.
- **bKash (tokenized):** merchant app key/secret + username/password.
  Token + create-checkout calls are isolated in
  `providers.js#createCheckout('bkash')` — add your merchant credentials there.
- **Nagad:** merchant ID + RSA keys; signed invoice creation is likewise
  isolated in `createCheckout('nagad')`.
- Webhooks are HMAC-verified and idempotent; never credit from the client.

### 5. Push notifications
Generate keys once: `npx web-push generate-vapid-keys`, set
`VAPID_PUBLIC_KEY/PRIVATE_KEY/SUBJECT`, `npm install`, subscribe devices via
`/api/push/subscribe`, send via `/api/push/test` (real send when keys exist).

### 6. Deploy
Any long-running Node host works (Railway, Render, Fly.io, a VPS):
`npm start` with env vars set, `NODE_ENV=production`, a persistent
`DB_PATH` volume (or Postgres). Point the static frontend at this API base
URL and move its auth/wallet calls from `localStorage` to these endpoints.

**Vercel (already wired):** the repo root of the site (`chat-pay/`) is a
Vercel project with the static frontend at `/` and this backend as a
serverless function at `/api/*` via `api/[...path].js` (+ `vercel.json`).
Create the project with Root Directory `chat-pay`, set env vars
`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_ANON_KEY`),
`JWT_SECRET`, `ADMIN_TOKEN`, `NODE_ENV=production`, then deploy.
Health: `GET /api/health` → `"store":"supabase"`. Admin panel: `/api/admin`.

## Tests

```bash
npm test   # node:test — OTP wrong/right, balance-tamper-proof PATCH,
           # mock + webhook recharge (incl. idempotency & bad signature),
           # server-priced packages & call charges, agent cash-out,
           # admin rates, push subscribe
```
