'use strict';
/**
 * Vercel Serverless adapter for the CHAT-Pay backend.
 *
 * Vercel invokes this file for every /api/* request. It lazily creates the
 * backend store (Supabase when SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY /
 * SUPABASE_ANON_KEY env vars are set, JSON file in /tmp otherwise), then
 * hands the request to the same http handler used by `npm start`.
 * The /api prefix is stripped so backend routes (/health, /api/rates, ...)
 * keep working unchanged; the admin panel is at /api/admin.
 */
const path = require('path');
const { createServer } = require('../backend/src/server');
const { Store } = require('../backend/src/store');

let cachedServer = null;
let initPromise = null;

async function getServer() {
  if (cachedServer) return cachedServer;
  if (!initPromise) {
    initPromise = (async () => {
      const url = (process.env.SUPABASE_URL || '').trim();
      const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
      let store;
      if (url && key) {
        const { SupabaseStore } = require('../backend/src/store-supabase');
        store = await SupabaseStore.create({ url, key });
      } else {
        store = new Store(process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : '/tmp/chatpay-db.json');
      }
      cachedServer = createServer(store);
      return cachedServer;
    })().catch(e => { initPromise = null; throw e; });
  }
  return initPromise;
}

module.exports = async (req, res) => {
  try {
    const url = req.url || '/';
    const [pathname, ...query] = url.split('?');
    const suffix = query.length ? '?' + query.join('?') : '';
    // Backend routes already use /api/*; only alias the two root endpoints.
    if (pathname === '/api/health') req.url = '/health' + suffix;
    else if (pathname === '/api/admin') req.url = '/admin' + suffix;
    else req.url = url;
    const server = await getServer();
    server.emit('request', req, res);
  } catch (e) {
    console.error('[vercel-api]', e);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: { code: 'server_error', message: 'API failed to start — check Supabase env vars in Vercel' } }));
    }
  }
};
