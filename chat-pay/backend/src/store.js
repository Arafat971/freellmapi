'use strict';
/**
 * Persistence layer.
 *
 * Default: a single JSON file (zero deps, perfect for dev/demo on one node).
 * Production: swap this file's internals for Postgres/Supabase — every read/write
 * in server.js goes through this Store, so only this file needs to change.
 * (Enable the Supabase app in Arena, create tables for users/payments/calls,
 * then implement load()/save() equivalents with the Supabase client.)
 */
const fs = require('fs');
const path = require('path');

const taka = n => Math.round(n * 100); // taka -> paisa (integer money server-side)

function seedRates() {
  const rows = [
    ['+880', 'Bangladesh', '🇧🇩', 1.30], ['+966', 'Saudi Arabia', '🇸🇦', 2.80],
    ['+971', 'UAE', '🇦🇪', 3.20], ['+974', 'Qatar', '🇶🇦', 3.10],
    ['+965', 'Kuwait', '🇰🇼', 3.00], ['+968', 'Oman', '🇴🇲', 2.90],
    ['+973', 'Bahrain', '🇧🇭', 3.00], ['+60', 'Malaysia', '🇲🇾', 1.90],
    ['+91', 'India', '🇮🇳', 1.60], ['+92', 'Pakistan', '🇵🇰', 2.20],
    ['+65', 'Singapore', '🇸🇬', 2.00], ['+44', 'United Kingdom', '🇬🇧', 2.50],
    ['+39', 'Italy', '🇮🇹', 2.40], ['+1', 'USA / Canada', '🇺🇸', 1.80],
  ];
  return rows.map(([code, name, flag, rate]) => ({ code, name, flag, ratePaisa: taka(rate) }));
}

function seedPackages() {
  const rows = [
    ['bd30', 'Bangladesh 30 min', 30, 35, '+880'], ['bd100', 'Bangladesh 100 min', 100, 110, '+880'],
    ['bd400', 'Bangladesh 400 min', 400, 480, '+880'], ['bd500', 'Bangladesh 500 min', 500, 500, '+880'],
    ['sa100', 'Saudi Arabia 100 min', 100, 240, '+966'], ['ae100', 'UAE 100 min', 100, 280, '+971'],
    ['in200', 'India 200 min', 200, 280, '+91'],
  ];
  return rows.map(([id, name, mins, price, code]) => ({ id, name, mins, pricePaisa: taka(price), code }));
}

function seedAgent() {
  const P = taka;
  return {
    joined: false, code: null, name: '', area: '', pinHash: null,
    businessBalancePaisa: P(180),
    customers: [
      { name: 'Rahim Uddin', phone: '+966501234567', area: 'Jeddah, Saudi Arabia', joined: 'Jan 2026', rechargePaisa: P(2450), earnedPaisa: P(245), last: 'Today' },
      { name: 'Fatema Khatun', phone: '01712345678', area: 'Dhaka, Bangladesh', joined: 'Feb 2026', rechargePaisa: P(1800), earnedPaisa: P(180), last: 'Yesterday' },
      { name: 'Jasim Uddin', phone: '+966553344556', area: 'Riyadh, Saudi Arabia', joined: 'Jan 2026', rechargePaisa: P(3200), earnedPaisa: P(320), last: 'Today' },
      { name: 'Sumon Ali', phone: '01898765432', area: 'Chattogram, Bangladesh', joined: 'Mar 2026', rechargePaisa: P(1200), earnedPaisa: P(120), last: 'Yesterday' },
      { name: 'Sharmin Akter', phone: '01987654321', area: 'Sylhet, Bangladesh', joined: 'Apr 2026', rechargePaisa: P(850), earnedPaisa: P(85), last: '3 days ago' },
      { name: 'Mamun Hossain', phone: '+971506677889', area: 'Dubai, UAE', joined: 'Feb 2026', rechargePaisa: P(1500), earnedPaisa: P(150), last: '2 days ago' },
    ],
    subs: [
      { name: 'Karim Store', phone: '+966544332211', area: 'Jeddah, Saudi Arabia', code: 'CPSUB-2211', joined: 'Mar 2026', rechargePaisa: P(5400), youEarnedPaisa: P(162), customers: 14, status: 'Active' },
      { name: 'Rina Telecom', phone: '01733445566', area: 'Chattogram, Bangladesh', code: 'CPSUB-5566', joined: 'Apr 2026', rechargePaisa: P(3100), youEarnedPaisa: P(93), customers: 9, status: 'Active' },
      { name: 'Hasan Agent', phone: '+971521112233', area: 'Dubai, UAE', code: 'CPSUB-2233', joined: 'May 2026', rechargePaisa: P(7600), youEarnedPaisa: P(228), customers: 21, status: 'Active' },
    ],
    ledger: [
      { label: 'Rahim Uddin recharge ৳500 · C 10%', amtPaisa: P(50), when: 'Today' },
      { label: 'Jasim Uddin recharge ৳300 · A 15%', amtPaisa: P(45), when: 'Today' },
      { label: 'Karim Store sub-recharge · D 3%', amtPaisa: P(30), when: 'Today' },
      { label: 'Fatema Khatun recharge ৳400 · C 10%', amtPaisa: P(40), when: 'Yesterday' },
      { label: 'Sumon Ali recharge ৳250 · C 10%', amtPaisa: P(25), when: 'Yesterday' },
      { label: 'Mamun Hossain recharge ৳200 · A 15%', amtPaisa: P(30), when: '2 days ago' },
    ],
    cashouts: [
      { amtPaisa: P(500), method: 'bKash', number: '01712-345678', when: 'Last month', status: 'Paid ✅' },
    ],
  };
}

function defaultDb() {
  return {
    users: [], payments: [], calls: [],
    otps: {}, // phone -> {hash, expiresAt, attempts}
    rates: seedRates(), packages: seedPackages(),
    counters: { user: 1, payment: 1, call: 1 },
  };
}

class Store {
  constructor(file) {
    this.mode = 'json-file';
    this.file = file;
    this.data = defaultDb();
    if (file && fs.existsSync(file)) {
      try {
        const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
        this.data = { ...defaultDb(), ...saved };
        // backfill fields added in later versions
        if (!this.data.rates?.length) this.data.rates = seedRates();
        if (!this.data.packages?.length) this.data.packages = seedPackages();
      } catch (e) {
        console.error('[store] corrupt db file, starting fresh:', e.message);
      }
    }
    this.save();
  }
  save() {
    if (!this.file) return;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
      fs.renameSync(tmp, this.file);
    } catch (e) { console.error('[store] save failed:', e.message); }
  }
  nextId(kind) { return this.data.counters[kind]++; }
  userByPhone(phone) { return this.data.users.find(u => u.phone === phone); }
  userById(id) { return this.data.users.find(u => u.id === id); }
}

module.exports = { Store, seedAgent, seedRates, seedPackages, defaultDb, taka };
