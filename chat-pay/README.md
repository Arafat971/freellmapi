# CHAT-Pay

A website like [eFon Call](https://efoncall.com) — low-cost international calling
for Bangladeshis worldwide — rebranded as **CHAT-Pay** (green chat/call logo),
with chat + wallet built in.

## What's inside

- **Landing page** — hero ("Cheap international calls to Bangladesh & beyond",
  ৳1.30/min, ৳10 free), stats, features, 3-step how-it-works, comparison table
- **Live phone app** (right side of the hero, fully interactive in the browser)
  - **Dialer** — country picker, BD operator detection (GP/Robi/Banglalink/
    Airtel/Teletalk), instant rate + talk-time, keypad, simulated HD call
    screen with per-second billing against your balance, recent calls
  - **Chats** — contact list (family, care 121, agent), message threads,
    auto-replies, unread badges, call-from-chat
  - **Wallet** — prepaid balance, demo recharge via bKash / Nagad / Rocket /
    Agent Cash, transaction history
  - **Rates** — searchable per-minute rates for 14 countries
  - **Calls** — call history with duration/cost and one-tap redial
  - **Contacts** — saved contacts, search, add-contact form, call/chat from contact
  - **More** (modelled on the eFon Call app screens)
    - Tutorial Center banner + Bengali video-tutorial help card
    - **Wallet & Payment grid**: Wallet · Packages · Transactions ·
      bKash/Nagad · Cash Out · Txn PIN
    - **Add Money** screen — Manual (Send Money) / Instant Auto Pay tabs,
      Bangla QR (demo QR in `assets/demo-qr.png`, download/share), bKash /
      Nagad / Rocket send-money + TrxID verify
    - **Packages** — minute packs (e.g. BD 100 min ৳110) used before balance
    - **Cash Out** with 4-digit Txn PIN set/change (demo, localStorage)
    - Refer & Earn (৳10), Watch Ad & Earn (৳2), My Profile, Notifications, FAQ
  - **Favorites** — star contacts, dialer favorite chips, one-tap call
  - **Call History** — totals (calls/minutes/spent), search by number/name,
    date, duration, cost, redial
  - **Promo Codes** — demo codes `WELCOME10` / `BANGLA20` / `SAUDI50` in Wallet
  - **Currency switch** — rates in ৳ BDT / SAR / AED / USD (page + phone)
  - **Chat extras** — emoji picker, demo voice messages with player,
    typing indicator, ✓✓ seen ticks
  - **Profile** — photo upload (downscaled, localStorage), name edit,
    demo-OTP number change, logout
  - **Watch Ad** — 5 ads/day limit, rotating demo sponsors, ৳2 each
  - **Referral** — WhatsApp/Facebook share, per-friend earnings, claim total
  - **Full i18n** — বাংলা / English / عربي toggle (saved), Arabic RTL page
  - **Landing FAQ** section + floating **live support chat** widget (121 bot)
- **Agent program** (বাংলা) — commission calculator (A 15% / B 5% / C 10% / D 3%),
  application form, 4-step earning guide
  - **Agent Dashboard** (phone: More → Agent Panel) — apply/join with agent
    code, today's & total commission, customer list (+ add customer, call),
    sub-agent/reseller list with 3% lifetime earnings (+ add sub-agent),
    recent commission ledger, and **Business Wallet Cash Out** (min ৳100,
    bKash/Nagad/Rocket, Txn PIN verified, separate from calling wallet)
- **Auth** (demo, localStorage) — register gets ৳10 welcome balance
- **Tutorials** — Bengali step-by-step guides, free 121 customer-care card
- **EN / বাংলা toggle** for the main headlines

> Demo only: calls, payments and chats are simulated and saved in your
> browser's `localStorage`. To go live, connect a licensed carrier/SIP route
> and bKash/Nagad/Rocket payment checkout, and move auth/wallet to a server.

## Backend (`backend/`)

A real Node.js API foundation lives in [`backend/`](backend/README.md):
mobile-OTP auth (JWT), server-authoritative wallet in integer paisa,
recharge + signature-verified idempotent payment webhooks
(mock/SSLCommerz/bKash/Nagad adapters), call sessions with Twilio Voice
tokens, agent dashboard/cash-out API, Web Push subscriptions, and a working
admin panel at `/admin` (rates, users, balance adjustments). It has zero
required dependencies and an 11-test `npm test` suite. The database can be
the JSON file store **or Supabase Postgres** — the "chat-pay" Supabase
project already has the tables and seed rates/packages
(`backend/supabase/schema.sql`); set `SUPABASE_URL` +
`SUPABASE_SERVICE_ROLE_KEY` in `backend/.env` to switch (see
`backend/README.md`). The static site above still runs standalone in demo
mode until provider credentials are added.

## Run locally

```bash
cd chat-pay
python3 -m http.server 5173 --bind 0.0.0.0
# open http://localhost:5173
```

No build step, no dependencies — plain HTML/CSS/JS (`index.html`, `style.css`,
`app.js`, `assets/logo.png`).
