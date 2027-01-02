'use strict';
/**
 * Supabase (Postgres via PostgREST) store adapter.
 *
 * Same interface as the JSON-file Store in store.js ({data, save(), nextId(),
 * userByPhone(), userById()}), so server.js is unchanged. Tables are created
 * by supabase/schema.sql (prefixed `chatpay_`):
 *   chatpay_users (balance_paisa, pack/agent/tx/push_subscriptions as jsonb)
 *   chatpay_otps, chatpay_payments, chatpay_calls,
 *   chatpay_rates, chatpay_packages, chatpay_counters
 *
 * Config (server-only env, see .env.example):
 *   SUPABASE_URL               e.g. https://<project-ref>.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY  preferred (bypasses RLS, server only!)
 *   SUPABASE_ANON_KEY          fallback (works with the permissive policies
 *                              in schema.sql; tighten policies before
 *                              exposing tables to browsers)
 *
 * Saves are queued snapshots: save() is fire-and-forget like the JSON store,
 * calls are serialized so the last snapshot wins. Await `flush()` in tests
 * or graceful shutdown.
 */
const { seedRates, seedPackages } = require('./store');

const TABLES = {
  users: 'chatpay_users', otps: 'chatpay_otps', payments: 'chatpay_payments',
  calls: 'chatpay_calls', rates: 'chatpay_rates', packages: 'chatpay_packages',
  counters: 'chatpay_counters',
};
const PK = {
  chatpay_users: 'id', chatpay_otps: 'phone', chatpay_payments: 'id',
  chatpay_calls: 'id', chatpay_rates: 'code', chatpay_packages: 'id', chatpay_counters: 'kind',
};

const clone = o => JSON.parse(JSON.stringify(o));
const userToRow = u => ({
  id: u.id, phone: u.phone, name: u.name || null, balance_paisa: u.balancePaisa,
  pack: u.pack || { code: '+880', mins: 0, label: '' }, agent: u.agent || {},
  tx: u.tx || [], push_subscriptions: u.pushSubscriptions || [], created_at: u.createdAt || new Date().toISOString(),
});
const rowToUser = r => ({
  id: r.id, phone: r.phone, name: r.name, balancePaisa: r.balance_paisa,
  pack: r.pack, agent: r.agent, tx: r.tx || [], pushSubscriptions: r.push_subscriptions || [],
  calls: [], createdAt: r.created_at,
});
const paymentToRow = p => ({
  id: p.id, user_id: p.userId, provider: p.provider, amount_paisa: p.amountPaisa,
  status: p.status, created_at: p.createdAt || new Date().toISOString(), paid_at: p.paidAt || null,
});
const rowToPayment = r => ({
  id: r.id, userId: r.user_id, provider: r.provider, amountPaisa: r.amount_paisa,
  status: r.status, createdAt: r.created_at, paidAt: r.paid_at || undefined,
});
const callToRow = c => ({
  id: c.id, user_id: c.userId, to_number: c.to || null, seconds: c.seconds || 0,
  charge_paisa: c.chargePaisa || 0, from_pack_mins: c.fromPackMins || 0,
  country: c.country || null, status: c.status, created_at: c.createdAt || new Date().toISOString(),
});
const rowToCall = r => ({
  id: r.id, userId: r.user_id, to: r.to_number, seconds: r.seconds, chargePaisa: r.charge_paisa,
  fromPackMins: Number(r.from_pack_mins || 0), country: r.country, status: r.status, createdAt: r.created_at,
});

class SupabaseStore {
  constructor({ url, key, fetchImpl }) {
    if (!url || !key) throw new Error('SupabaseStore requires url and key');
    this.mode = 'supabase';
    this.base = String(url).replace(/\/$/, '');
    this.key = key;
    this.fetch = fetchImpl || globalThis.fetch;
    if (typeof this.fetch !== 'function') throw new Error('global fetch unavailable (Node >= 18 required)');
    this.data = null;
    this._queue = Promise.resolve();
    this._otpPhones = new Set();
  }

  static async create(opts) {
    const s = new SupabaseStore(opts);
    await s.load();
    return s;
  }

  async _request(table, { method = 'GET', query = '', body } = {}) {
    const res = await this.fetch(`${this.base}/rest/v1/${table}${query}`, {
      method,
      headers: {
        apikey: this.key, Authorization: `Bearer ${this.key}`,
        'Content-Type': 'application/json',
        ...(method === 'POST' ? { Prefer: 'resolution=merge-duplicates,return=minimal' } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Supabase ${method} ${table} failed (${res.status}): ${txt.slice(0, 300)}`);
    }
    if (method === 'GET') return res.json();
    return null;
  }

  async load() {
    const [rates, packages, counters, users, otps, payments, calls] = await Promise.all([
      this._request(TABLES.rates, { query: '?select=*' }),
      this._request(TABLES.packages, { query: '?select=*' }),
      this._request(TABLES.counters, { query: '?select=*' }),
      this._request(TABLES.users, { query: '?select=*' }),
      this._request(TABLES.otps, { query: '?select=*' }),
      this._request(TABLES.payments, { query: '?select=*' }),
      this._request(TABLES.calls, { query: '?select=*' }),
    ]);
    const counterObj = { user: 1, payment: 1, call: 1 };
    for (const c of counters || []) counterObj[c.kind] = c.value;
    this.data = {
      rates: rates?.length ? rates.map(r => ({ code: r.code, name: r.name, flag: r.flag, ratePaisa: r.rate_paisa })) : seedRates(),
      packages: packages?.length ? packages.map(p => ({ id: p.id, name: p.name, mins: p.mins, pricePaisa: p.price_paisa, code: p.code })) : seedPackages(),
      counters: counterObj,
      users: (users || []).map(rowToUser),
      otps: Object.fromEntries((otps || []).map(o => [o.phone, { hash: o.hash, expiresAt: Number(o.expires_at), attempts: o.attempts }])),
      payments: (payments || []).map(rowToPayment),
      calls: (calls || []).map(rowToCall),
    };
    this._otpPhones = new Set(Object.keys(this.data.otps));
    if (!rates?.length || !packages?.length || !counters?.length) {
      await this._upsertAll(this.data); // persist seeds on first boot
    }
    return this.data;
  }

  async _upsert(table, rows) {
    if (!rows.length) return;
    await this._request(table, { method: 'POST', body: rows });
  }

  async _upsertAll(data) {
    await this._upsert(TABLES.counters, Object.entries(data.counters).map(([kind, value]) => ({ kind, value })));
    await this._upsert(TABLES.rates, data.rates.map(r => ({ code: r.code, name: r.name, flag: r.flag, rate_paisa: r.ratePaisa })));
    await this._upsert(TABLES.packages, data.packages.map(p => ({ id: p.id, name: p.name, mins: p.mins, price_paisa: p.pricePaisa, code: p.code })));
    await this._upsert(TABLES.users, data.users.map(userToRow)); // before payments/calls (FK)
    await this._upsert(TABLES.payments, data.payments.map(paymentToRow));
    await this._upsert(TABLES.calls, data.calls.map(callToRow));
    await this._upsert(TABLES.otps, Object.entries(data.otps).map(([phone, o]) => ({ phone, hash: o.hash, expires_at: o.expiresAt, attempts: o.attempts })));
    const current = new Set(Object.keys(data.otps));
    for (const phone of this._otpPhones) {
      if (!current.has(phone)) {
        await this._request(TABLES.otps, { method: 'DELETE', query: `?phone=eq.${encodeURIComponent(phone)}` });
      }
    }
    this._otpPhones = current;
  }

  save() {
    const snapshot = clone(this.data);
    this._queue = this._queue
      .then(() => this._upsertAll(snapshot))
      .catch(e => console.error('[supabase-store] save failed:', e.message));
    return this._queue;
  }
  flush() { return this._queue; }

  nextId(kind) {
    if (this.data.counters[kind] == null) this.data.counters[kind] = 1;
    return this.data.counters[kind]++;
  }
  userByPhone(phone) { return this.data.users.find(u => u.phone === phone); }
  userById(id) { return this.data.users.find(u => u.id === id); }
}

module.exports = { SupabaseStore };
