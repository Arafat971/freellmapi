'use strict';
/** SupabaseStore adapter tests with a fake PostgREST fetch (no network, no keys). */
const { test } = require('node:test');
const assert = require('node:assert');
const { SupabaseStore } = require('../src/store-supabase');

const PK = {
  chatpay_users: 'id', chatpay_otps: 'phone', chatpay_payments: 'id',
  chatpay_calls: 'id', chatpay_rates: 'code', chatpay_packages: 'id', chatpay_counters: 'kind',
};

function fakeFetch(tables) {
  return async (url, opts = {}) => {
    const u = new URL(url);
    const table = u.pathname.split('/').pop();
    const method = opts.method || 'GET';
    const rows = tables[table] || (tables[table] = []);
    const respond = (status, body) => ({
      ok: status >= 200 && status < 300, status,
      json: async () => JSON.parse(JSON.stringify(body ?? null)),
      text: async () => '',
    });
    if (method === 'GET') return respond(200, rows);
    if (method === 'POST') {
      const body = JSON.parse(opts.body);
      const pk = PK[table];
      for (const row of body) {
        const i = rows.findIndex(r => r[pk] === row[pk]);
        if (i >= 0) rows[i] = row; else rows.push(row);
      }
      return respond(201, null);
    }
    if (method === 'DELETE') {
      const cond = u.searchParams.get('phone') || '';
      const phone = decodeURIComponent(cond.replace(/^eq\./, ''));
      tables[table] = rows.filter(r => r.phone !== phone);
      return respond(200, null);
    }
    return respond(405, null);
  };
}

const OPTS = tables => ({ url: 'https://example.supabase.co', key: 'test-key', fetchImpl: fakeFetch(tables) });

test('seeds rates/packages/counters on first boot against empty tables', async () => {
  const tables = {};
  const store = await SupabaseStore.create(OPTS(tables));
  assert.equal(store.mode, 'supabase');
  assert.equal(store.data.rates.length, 14);
  assert.equal(store.data.packages.length, 7);
  assert.equal(tables.chatpay_rates.length, 14);
  assert.equal(tables.chatpay_counters.length, 3);
});

test('round-trips users, counters and OTP deletion through (fake) Supabase', async () => {
  const tables = {};
  const s1 = await SupabaseStore.create(OPTS(tables));
  const id = 'u' + s1.nextId('user');
  s1.data.users.push({
    id, phone: '01712345678', name: 'Rahim', balancePaisa: 1000,
    pack: { code: '+880', mins: 0, label: '' }, agent: { joined: false },
    tx: [{ label: 'Welcome bonus', amtPaisa: 1000, type: 'bonus', t: 'now' }],
    pushSubscriptions: [], calls: [], createdAt: new Date().toISOString(),
  });
  s1.data.otps['01712345678'] = { hash: 'abc', expiresAt: 9999999999999, attempts: 1 };
  s1.save();
  await s1.flush();
  assert.equal(tables.chatpay_users[0].balance_paisa, 1000);
  assert.equal(tables.chatpay_otps.length, 1);

  const s2 = await SupabaseStore.create(OPTS(tables));
  assert.equal(s2.data.users.length, 1);
  assert.equal(s2.userByPhone('01712345678').balancePaisa, 1000);
  assert.equal(s2.nextId('user'), 2); // counter persisted

  delete s2.data.otps['01712345678'];
  s2.save();
  await s2.flush();
  assert.equal(tables.chatpay_otps.length, 0);

  const s3 = await SupabaseStore.create(OPTS(tables));
  assert.deepEqual(s3.data.otps, {});
  assert.equal(s3.data.users.length, 1);
});
