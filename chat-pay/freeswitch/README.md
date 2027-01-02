# CHAT-Pay — Wholesale SIP + FreeSWITCH (আসল কল চালু করার গাইড)

এই ফোল্ডারে আসল ফোন কলের পুরো মিডিয়া সিস্টেম আছে। আমি (agent) কোড, কনফিগ,
বিলিং সব তৈরি করে দিয়েছি — **শুধু ২টা কাজ আপনার নিজের অ্যাকাউন্ট দিয়ে করতে হবে**
(পেমেন্ট/পরিচয় ছাড়া এগুলো কারো পক্ষে করা সম্ভব না):

1. **Wholesale SIP ক্যারিয়ারে অ্যাকাউন্ট + ছোট টেস্ট ব্যালেন্স ($10–20)**
2. **একটা VPS সার্ভার কেনা (Singapore, ~$20/মাস)**

বাকি সব — Docker সেটআপ, ব্রাউজার থেকে কল, সার্ভার-সাইড বিলিং — এখানে রেডি।

## 🟢 সহজ গাইড — শুরু থেকে শেষ (নতুনদের জন্য)

মোট সময় ~৩০–৪৫ মিনিট। **ফ্রি ভার্সন:** VPS = Oracle Cloud Always Free ($0 চিরদিনের জন্য),
ক্যারিয়ার = PacketExchange test credit দিয়ে ফ্রি টেস্ট। (আসল ব্যবসায় মোবাইল কলের
খরচ প্রতি মিনিটে ক্যারিয়ারকে দিতেই হয় — সেটা গ্রাহকের wallet টাকা থেকে কাটবে।
Vultr-এর paid ($20/মাস) পথও নিচে বিকল্প হিসেবে আছে।)

### ধাপ ১ — PacketExchange অ্যাকাউন্ট + বাংলাদেশ রুট ($5 test)
1. https://packetexchange.io/register — email+password দিন অথবা Google দিয়ে ঢুকুন
2. Dashboard-এ **$5 top up** করুন (card বা crypto)
3. এই লিংকে যান: https://packetexchange.io/marketplace?number=8801712345678
   বাংলাদেশ মোবাইলের সব route দেখাবে (দাম $0.0101/min থেকে, 1/1 billing)
4. একটা route **Buy** করুন — Buy করলেই SIP details পেয়ে যাবেন:
   `host`, `username`, `password`, port `5060` (digest auth, REGISTER লাগে না)
5. এই ৪টা তথ্য নিজের কাছে (খাতায়/নোটে) লিখে রাখুন — **আমাকে বা চ্যাটে পাঠাবেন না!**

> 💡 **$5 বাঁচাতে চাইলে:** PacketExchange support-কে এই message-টা পাঠান (copy-paste করুন) —
> test credit / invite code চাইলে ওরা দিতে পারে (invite code-এ সর্বোচ্চ $50 test credit পর্যন্ত হয়):
> *"Hi, we are evaluating wholesale voice termination to Bangladesh for a new calling app (CHAT-Pay). Could you please share test credit or an invite code so we can test the Bangladesh route before funding our account?"*
> $5 দিলেই সাথে সাথে শুরু করা যায় — দুটোর যেকোনো একটা হলেই চলবে।

### ধাপ ২ — Oracle Cloud Always Free VPS ($0 চিরদিনের জন্য) 🆓
Vultr-এর বদলে Oracle-এর **Always Free** সার্ভার নিন — টাকা লাগবে না:

1. https://www.oracle.com/cloud/free/ → **Start for free** — country, নাম, email দিন, email verify করুন
2. ⚠️ **Home Region = Singapore** বাছুন — এটা পরে আর বদলানো যায় না! Capacity না থাকলে পাশের region (Tokyo) নিন
3. Address + phone দিন, তারপর **card verification**: আসল card (credit/debit, নিজের নামে) লাগবে
   শুধু পরিচয় যাচাইয়ের জন্য — ~$1-এর একটা temporary hold দেখাবে, যা ৩–৫ দিনে অটোমেটিক ফেরত আসে।
   ⚠️ Prepaid/virtual card Oracle নেয় না। Free account-এ **কোনো চার্জ হয় না**।
4. Account activate হওয়ার email আসবে (কিছুটা সময় লাগতে পারে)
5. Console-এ ঢুকে **Compute → Instances → Create instance**:
   - Name: `chatpay-voice` · Image: **Ubuntu 24.04** · Shape: **VM.Standard.A1.Flex** → **2 OCPU / 12 GB RAM** (free সীমা)
   - Public IPv4: **Assign** করুন · SSH key: "Generate a key pair" দিয়ে **private key download করে রাখুন**
6. ❌ "Out of host capacity" দেখালে ঘাবড়াবেন না — অন্য Availability Domain try করুন অথবা কিছুক্ষণ পরে আবার চেষ্টা করুন (Singapore-এ capacity মাঝে মাঝে শেষ হয়ে যায়)
7. **Network security list**-এ এই port গুলো খুলুন (Networking → Virtual Cloud Network → Security Lists → Add Ingress Rules):
   `22/tcp` (SSH), `5060/udp`, `5060/tcp`, `7443/tcp`, `16384–32768/udp` — সব Source: `0.0.0.0/0`
8. Login: terminal-এ `ssh -i <download-করা-key> ubuntu@<server-IP>` (Windows হলে PowerShell-এও এই একই command চলে)

> 💰 বিকল্প (paid, সহজ): Vultr Singapore 2 vCPU/4GB ~$20/মাস — ধাপগুলো একই, শুধু সাইনআপের জায়গা বদলাবে।

### ধাপ ৩ — Free domain (DuckDNS, বিনামূল্যে) + SSL certificate
Browser (WSS)-এর জন্য একটা domain লাগে — টাকা দিয়ে কেনার দরকার নেই:
1. https://www.duckdns.org — GitHub/Google দিয়ে login → subdomain নিন, যেমন `chat-pay`
   → আপনার domain: `chat-pay.duckdns.org`, current IP-তে VPS-এর IP বসিয়ে **update** চাপুন

VPS terminal-এ (SSH দিয়ে login করে — ধাপ ২-এর `ssh -i ... ubuntu@IP`):
```bash
apt update && apt install -y docker.io docker-compose-v2 certbot
# SSL certificate (domain-এর জন্য, বিনামূল্যে):
certbot certonly --standalone -d chat-pay.duckdns.org
mkdir -p certs
cat /etc/letsencrypt/live/chat-pay.duckdns.org/fullchain.pem \
    /etc/letsencrypt/live/chat-pay.duckdns.org/privkey.pem > certs/wss.pem
cp /etc/letsencrypt/live/chat-pay.duckdns.org/fullchain.pem certs/cacert.pem
openssl dhparam -out certs/dh1024.pem 1024
```
⚠️ `chat-pay` এর জায়গায় আপনার নিজের DuckDNS নাম বসান।

### ধাপ ৪ — VPS-এ সব চালু করা (copy-paste)
```bash
git clone https://github.com/Arafat971/freellmapi.git
cd freellmapi/chat-pay/freeswitch
cp .env.example .env
nano .env
```

> ✅ **সুখবর:** আপনার `.env` ফাইল আমি তৈরি করে রেখেছি (domain `chat-pay.duckdns.org` আর
> শক্তিশালী passwords বসানো আছে) — Arena workspace-এর `chat-pay/freeswitch/.env` ফাইলটা
> download করে VPS-এ রাখুন, শুধু PacketExchange-এর ৪টা ঘর (`FILL_FROM_PACKETEXCHANGE`)
> বসালেই হবে। ফাইলটা কাউকে পাঠাবেন না!

`nano`-তে কোন ঘরে কী বসাবেন (নিচের দিকে arrow key দিয়ে যান):
| ঘর | কী বসাবেন | কোথা থেকে |
|---|---|---|
| `SIP_DOMAIN` | `chat-pay.duckdns.org` | ধাপ ৩ |
| `SIP_CARRIER_HOST` | PacketExchange-এর host | ধাপ ১ |
| `SIP_CARRIER_USERNAME` | PacketExchange username | ধাপ ১ |
| `SIP_CARRIER_PASSWORD` | PacketExchange password | ধাপ ১ |
| `FROM_USER` | PacketExchange username (বা callback নম্বর) | ধাপ ১ |
| `FREESWITCH_EXTENSION_PASSWORD` | নিজে বানানো শক্ত password | নিজে তৈরি করুন |
| `ESL_PASSWORD` | আরেকটা শক্ত password | নিজে তৈরি করুন |
| `FREESWITCH_WEBHOOK_SECRET` | আরেকটা শক্ত password | নিজে তৈরি করুন (Vercel-এও একইটা লাগবে) |

Save: **Ctrl+O** → Enter → **Ctrl+X** (বের হওয়া)

```bash
docker compose up -d
docker logs chatpay-freeswitch --tail 30
docker logs chatpay-cdr-watcher --tail 20
```
`cdr-watcher` log-এ **"subscribed to CHANNEL_HANGUP_COMPLETE"** দেখলেই বুঝবেন সব চলছে ✅

> ⚠️ Oracle ARM সার্ভারে `docker compose up` সময় image error দিলে
> ("no matching manifest for linux/arm64") — ঘাবড়াবেন না, screenshot আমাকে পাঠান;
> আমি ARM-এর জন্য build ফাইল তৈরি করে দেব। প্রথমে শুধু এই command দিয়ে দেখে নিতে পারেন:
> `docker pull signalwire/freeswitch:latest`
Firewall (VPS terminal-এ একবার): `ufw allow 5060/udp; ufw allow 5060/tcp; ufw allow 7443/tcp; ufw allow 16384:32768/udp; ufw allow ssh; ufw enable`

### ধাপ ৫ — Vercel-এ ৫টা env var (2 মিনিট)
Vercel Dashboard → **chat-pay** project → Settings → Environment Variables → এই ৫টা যোগ করুন:
`FREESWITCH_WSS_URL=wss://chat-pay.duckdns.org:7443`, `SIP_DOMAIN=chat-pay.duckdns.org`,
`SIP_CARRIER_HOST=<ধাপ ১-এর host>`, `FREESWITCH_EXTENSION_PASSWORD=<ধাপ ৪-এর একই password>`,
`FREESWITCH_WEBHOOK_SECRET=<ধাপ ৪-এর একই secret>`

তারপর আমাকে শুধু বলুন **"হয়ে গেছে"** — আমি redeploy করে টেস্ট কল পর্যন্ত যাচাই করে দেব।

🆘 কোথাও আটকালে: কোন ধাপে আটকেছেন বলুন + `docker logs` এর screenshot পাঠান
(**password-এর জায়গা ঢেকে/কেটে দেবেন**) — বাকিটা আমি দেখে বলছি।

---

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
