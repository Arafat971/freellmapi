'use strict';
/** OTP + token + PIN helpers. All secrets come from env in production. */
const crypto = require('crypto');

const JWT_SECRET = () => process.env.JWT_SECRET || 'dev-secret-change-me';
const OTP_SECRET = () => process.env.OTP_SECRET || 'dev-otp-secret';

const sha256 = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const hashOtp = (phone, code) => sha256(`${phone}:${code}:${OTP_SECRET()}`);
const hashPin = pin => sha256(`pin:${pin}:${JWT_SECRET()}`);
const newOtp = () => String(crypto.randomInt(100000, 1000000));

const b64url = buf => Buffer.from(buf).toString('base64url');

// HS256 JWT (header.payload.signature), 30-day tokens by default.
function signToken(payload, ttlSec = 30 * 24 * 3600) {
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec, iat: Math.floor(Date.now() / 1000) }));
  const sig = crypto.createHmac('sha256', JWT_SECRET()).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [h, b, s] = parts;
  const expected = crypto.createHmac('sha256', JWT_SECRET()).update(`${h}.${b}`).digest();
  let given;
  try { given = Buffer.from(s, 'base64url'); } catch { return null; }
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(b, 'base64url').toString('utf8'));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch { return null; }
}

function timingSafeEqualStr(a, b) {
  const ba = Buffer.from(String(a)), bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

module.exports = { hashOtp, hashPin, newOtp, signToken, verifyToken, timingSafeEqualStr };
