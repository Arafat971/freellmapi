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
- **Agent program** (বাংলা) — commission calculator (A 15% / B 5% / C 10% / D 3%),
  application form, 4-step earning guide
- **Auth** (demo, localStorage) — register gets ৳10 welcome balance
- **Tutorials** — Bengali step-by-step guides, free 121 customer-care card
- **EN / বাংলা toggle** for the main headlines

> Demo only: calls, payments and chats are simulated and saved in your
> browser's `localStorage`. To go live, connect a licensed carrier/SIP route
> and bKash/Nagad/Rocket payment checkout, and move auth/wallet to a server.

## Run locally

```bash
cd chat-pay
python3 -m http.server 5173 --bind 0.0.0.0
# open http://localhost:5173
```

No build step, no dependencies — plain HTML/CSS/JS (`index.html`, `style.css`,
`app.js`, `assets/logo.png`).
