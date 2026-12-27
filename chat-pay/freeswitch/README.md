# CHAT-Pay — Wholesale SIP + FreeSWITCH (আসল কল চালু করার গাইড)

এই ফোল্ডারে আসল ফোন কলের পুরো মিডিয়া সিস্টেম আছে। আমি (agent) কোড, কনফিগ,
বিলিং সব তৈরি করে দিয়েছি — **শুধু ২টা কাজ আপনার নিজের অ্যাকাউন্ট দিয়ে করতে হবে**
(পেমেন্ট/পরিচয় ছাড়া এগুলো কারো পক্ষে করা সম্ভব না):

1. **Wholesale SIP ক্যারিয়ারে অ্যাকাউন্ট + ছোট টেস্ট ব্যালেন্স ($10–20)**
2. **একটা VPS সার্ভার কেনা (Singapore, ~$20/মাস)**

বাকি সব — Docker সেটআপ, ব্রাউজার থেকে কল, সার্ভার-সাইড বিলিং — এখানে রেডি।

## 🏗️ সিস্টেমটা কীভাবে কাজ করবে

```
ব্রাউজার (SIP.js/WebRTC, wss://)
   └─► FreeSWITCH (আপনার VPS)  ──► Wholesale SIP ক্যারিয়ার ──► বাংলাদেশি মোবাইল নম্বর
            │
            └─► cdr-watcher.js ──(signed webhook)──► CHAT-Pay backend (Vercel/Supabase)
                                                        └─► সার্ভার রেটে ব্যালেন্স কাটে
```

- কল শুরুতে backend `/api/calls/session` ব্যালেন্স চেক করে
- কল শেষে FreeSWITCH থেকে CDR আসে → backend সার্ভার রেটে টাকা কাটে (ক্লায়েন্ট টাকা বদলাতে পারে না)
- 121 কাস্টমার কেয়ার ফ্রি (support extension 2000-এ যায়)

## 📋 ধাপ ১ — ক্যারিয়ার অ্যাকাউন্ট (আপনার কাজ, ~১০ মিনিট)

সাবস্ক্রাইব/টাকা তোলার আগে **টেস্ট** করুন — সবচেয়ে সস্তা রুট সবসময় ভালো হয় না:

| ক্যারিয়ার | বাংলাদেশ রেট | শুরু করা |
|---|---|---|
| IDT Telecom | Premium CLI $0.0061/min | সেলসের সাথে কথা বলে টেস্ট ক্রেডেনশিয়াল |
| PacketExchange | $0.0101/min (mixed CLI) | $5 থেকে, SIP ক্রেডেনশিয়াল সাথে সাথেই |
| CloudyVoice | $0.0087/min থেকে | prepaid |

ক্যারিয়ারের কাছে নিশ্চিত করুন:
- ✅ বাংলাদেশ মোবাইল (GP/Robi/Banglalink/Teletalk/Airtel) সব অপারেটরে ডেলিভারি
- ✅ Premium **CLI** রুট (কলারের নম্বর দেখাবে কিনা) — টেস্ট কলে যাচাই করুন
- ✅ **Per-second (1/1) বিলিং** আছে কিনা, নম্বর ফরম্যাট (+880 নাকি 880)
- ✅ **বৈধ রুট** (BTRC IGW) — বাংলাদেশ termination-এর নিয়ম মেনে চলে কিনা

টেস্টে পাবেন: `host`, `username`, `password`, `from-user` (CLI) — এগুলো ধাপ ৩-এ লাগবে।

## 🖥️ ধাপ ২ — VPS সার্ভার (আপনার কাজ)

- 📍 **Singapore** রিজিয়ন (বাংলাদেশ+Gulf দুইদিক থেকে latency কম)
- VPS: **2 vCPU / 4GB RAM** (Vultr বা DigitalOcean, ~$20/মাস) যথেষ্ট শুরুতে
- OS: Ubuntu 24.04, Docker ইনস্টল করুন (`apt install docker.io docker-compose-v2`)
- **Firewall:** UDP 5060, TCP 5060, TCP 7443, UDP 16384–32768 খুলুন।
  ⚠️ TCP 8021 (ESL) ইন্টারনেটে **খুলবেন না** — docker-compose এটা শুধু
  host loopback-এ bind করে রেখেছে।
- ডোমেইন থাকলে `sip.yourdomain.com` → VPS IP-তে A record দিন (WSS সার্টিফিকেটের জন্য ভালো)।

## ⚙️ ধাপ ৩ — FreeSWITCH চালু করুন (5 মিনিট)

```bash
git clone https://github.com/Arafat971/freellmapi.git   # অথবা শুধু chat-pay/freeswitch ফোল্ডার কপি করুন
cd chat-pay/freeswitch
cp .env.example .env
nano .env        # SIP_DOMAIN, ক্যারিয়ারের host/username/password/from-user,
                 # FREESWITCH_EXTENSION_PASSWORD, ESL_PASSWORD, FREESWITCH_WEBHOOK_SECRET পূরণ করুন
docker compose up -d
docker logs chatpay-freeswitch --tail 50
```

খুব জরুরি: **`.env` ফাইলটা কারো সাথে শেয়ার করবেন না, চ্যাটেও পাঠাবেন না।**

যাচাই:
```bash
docker exec chatpay-freeswitch fs_cli -x "sofia status gateway chatpay-carrier"
# register=false trunk হলে status DOWN/NOREG দেখালেও স্বাভাবিক (IP-auth) —
# আসল যাচাই টেস্ট কল দিয়ে করুন।
docker exec chatpay-freeswitch fs_cli -x "sofia status profile internal"
docker logs chatpay-cdr-watcher --tail 20   # "subscribed to CHANNEL_HANGUP_COMPLETE" দেখুন
```

## 🔗 ধাপ ৪ — Backend (Vercel)-এ SIP env বসান (আপনার কাজ, 2 মিনিট)

Vercel Dashboard → **chat-pay** প্রজেক্ট → Settings → Environment Variables — এই ৫টা যোগ করুন
(`freeswitch/.env`-এর মানের সাথে মিলিয়ে):

| Key | Value |
|---|---|
| `FREESWITCH_WSS_URL` | `wss://<আপনার SIP ডোমেইন>:7443` |
| `SIP_DOMAIN` | একই SIP ডোমেইন |
| `SIP_CARRIER_HOST` | ক্যারিয়ারের host |
| `FREESWITCH_EXTENSION_PASSWORD` | freeswitch/.env-এর একই পাসওয়ার্ড |
| `FREESWITCH_WEBHOOK_SECRET` | freeswitch/.env-এর একই সিক্রেট |

তারপর নতুন deployment দিন (অথবা আমাকে বলুন, আমি branch থেকে আবার deploy করে দেব)।
যাচাই: `https://chat-pay-tan.vercel.app/api/providers/status` → `freeswitchSip.configured: true`

## 📞 ধাপ ৫ — টেস্ট কল

Frontend-এ real SIP mode এখনো **ডিফল্ট বন্ধ** (demo dialer আগের মতোই চলবে)।
টেস্ট করতে চাইলে browser console-এ:

```js
localStorage.setItem('chatpay_sip_real', '1');
localStorage.setItem('chatpay_api_token', '<আপনার API টোকেন>');
```

API টোকেন পেতে: `/api/admin` পেজে Demo User Login (OTP) করুন — টোকেনটা
browser-এ save হয়; অথবা যেকোনো API client দিয়ে
`POST /api/auth/verify-otp` কল করুন। (সত্যিকারের SMS OTP চালু হলে frontend
login সরাসরি API-র সাথে যুক্ত করা হবে — সেটা পরের ধাপ।)

তারপর ডায়ালার থেকে নিজের BD নম্বরে কল করুন →
কল শেষ হলে `/api/admin` → Users-এ ব্যালেন্স কমেছে কিনা দেখুন,
আর Supabase `chatpay_calls` টেবিলে CDR এন্ট্রি এসেছে কিনা দেখুন।

## 🔒 নিরাপত্তা নোট (গুরুত্বপূর্ণ)

- Extension পাসওয়ার্ডটা v1-তে **pool password** (সব extension-এ একই) —
  SIP ডোমেইনের ট্রাঙ্ক সিক্রেট হিসেবে ব্যবহার করুন, কখনো ব্রাউজারে হার্ডকোড করবেন না
  (এখন backend `/api/calls/sip-config` থেকে লগইন-করা ইউজারকে দেওয়া হয়)।
- Scale করার আগে করণীয়: per-user directory পাসওয়ার্ড + dialplan-এ Lua
  authorize hook (backend `/api/calls/session` চেক করে তবেই bridge),
  carrier IP allow-list, fraud limit।
- ESL পাসওয়ার্ড শক্তিশালী রাখুন; 8021 পোর্ট ইন্টারনেটে খুলবেন না।

## 🧰 ফাইল পরিচিতি

| ফাইল | কাজ |
|---|---|
| `docker-compose.yml` | FreeSWITCH + cdr-watcher একসাথে চালায় |
| `entrypoint.sh` | `.env` থেকে কনফিগ render করে, extension তৈরি করে |
| `templates/` | sofia profiles, carrier gateway, dialplan, ESL কনফিগ |
| `cdr-watcher.js` | কল শেষ হলে backend-এ signed CDR পাঠায় (বিলিং সার্ভারে) |
| `.env.example` | VPS-এর সিক্রেটের ছাঁচ |
