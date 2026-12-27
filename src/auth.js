import crypto from 'node:crypto';
import {
  ADMIN_PASSWORD,
  ADMIN_USER,
  SESSION_COOKIE,
  SESSION_SECRET,
  SESSION_TTL_MS
} from './config.js';
import { db } from './db.js';
import { parseCookies, safeEqual } from './utils.js';

function hashToken(token) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(token).digest('hex');
}

function isSecureRequest(req) {
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

export function verifyCredentials(username, password) {
  const userOk = safeEqual(username || '', ADMIN_USER);
  const passOk = safeEqual(password || '', ADMIN_PASSWORD);
  return userOk && passOk;
}

export function createSession(username) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
  db.prepare('INSERT INTO sessions (token_hash, username, expires_at) VALUES (?, ?, ?)')
    .run(hashToken(token), username, expiresAt);
  return { token, expiresAt };
}

export function setSessionCookie(req, res, token) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: isSecureRequest(req),
    maxAge: SESSION_TTL_MS,
    path: '/'
  });
}

export function clearSessionCookie(req, res) {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: 'strict',
    secure: isSecureRequest(req),
    path: '/'
  });
}

export function getAdmin(req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  if (!token || token.length < 32) return null;
  const row = db.prepare('SELECT username, expires_at FROM sessions WHERE token_hash = ?').get(hashToken(token));
  if (!row) return null;
  if (Number(row.expires_at) < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
    return null;
  }
  return { username: row.username };
}

export function destroySession(req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
}

export function requireAdminApi(req, res, next) {
  const admin = getAdmin(req);
  if (!admin) return res.status(401).json({ error: 'অ্যাডমিন অ্যাক্সেস প্রয়োজন। আবার লগইন করুন।' });
  req.admin = admin;
  next();
}

export function requireAdminPage(req, res, next) {
  const admin = getAdmin(req);
  if (!admin) return res.redirect('/admin/login');
  req.admin = admin;
  next();
}
