import crypto from 'node:crypto';
import { SESSION_COOKIE, SESSION_SECRET, SESSION_TTL_MS } from './config.js';
import { db } from './db.js';
import { verifyPassword } from './password.js';
import { parseCookies } from './utils.js';

function hashToken(token) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(token).digest('hex');
}

function isSecureRequest(req) {
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

export function verifyCredentials(email, password) {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized || typeof password !== 'string' || !password) return null;
  const user = db.prepare('SELECT * FROM admin_users WHERE lower(email) = ? AND active = 1').get(normalized);
  if (!user) return null;
  if (!verifyPassword(password, user.password_hash)) return null;
  return user;
}

export function createSession(admin) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
  db.prepare(`
    INSERT INTO sessions (token_hash, username, admin_id, email, role, expires_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(hashToken(token), admin.email, admin.id, admin.email, admin.role || 'admin', expiresAt);
  db.prepare("UPDATE admin_users SET last_login_at = datetime('now') WHERE id = ?").run(admin.id);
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
  const tokenHash = hashToken(token);
  const row = db.prepare(`
    SELECT s.expires_at, u.id, u.name, u.email, u.role, u.active
    FROM sessions s
    JOIN admin_users u ON u.id = s.admin_id
    WHERE s.token_hash = ?
  `).get(tokenHash);
  if (!row) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  if (Number(row.expires_at) < Date.now() || Number(row.active) !== 1) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    username: row.email,
    role: row.role
  };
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

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.admin) return res.status(401).json({ error: 'অ্যাডমিন অ্যাক্সেস প্রয়োজন। আবার লগইন করুন।' });
    if (!roles.includes(req.admin.role)) return res.status(403).json({ error: 'এই কাজের অনুমতি আপনার নেই।' });
    next();
  };
}
