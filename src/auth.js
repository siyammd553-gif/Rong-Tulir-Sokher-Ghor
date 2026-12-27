import crypto from 'node:crypto';
import { ADMIN_GOOGLE_EMAIL, ADMIN_NAME, SESSION_COOKIE, SESSION_SECRET, SESSION_TTL_MS } from './config.js';
import { db } from './db.js';
import { hashPassword } from './password.js';
import { parseCookies } from './utils.js';

function hashToken(token) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(token).digest('hex');
}

function isSecureRequest(req) {
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

export function provisionGoogleAdmin(claims = {}) {
  const email = ADMIN_GOOGLE_EMAIL;
  let user = db.prepare('SELECT * FROM admin_users WHERE lower(email) = ?').get(email);
  if (!user) {
    const rawName = typeof claims.name === 'string' ? claims.name.trim().slice(0, 80) : '';
    const name = rawName || ADMIN_NAME;
    const result = db.prepare('INSERT INTO admin_users (name, email, password_hash, role, active) VALUES (?, ?, ?, ?, 1)')
      .run(name, email, hashPassword(crypto.randomBytes(32).toString('hex')), 'admin');
    user = db.prepare('SELECT * FROM admin_users WHERE id = ?').get(Number(result.lastInsertRowid));
  } else if (Number(user.active) !== 1 || user.role !== 'admin') {
    db.prepare("UPDATE admin_users SET active = 1, role = 'admin' WHERE id = ?").run(user.id);
    user = db.prepare('SELECT * FROM admin_users WHERE id = ?').get(user.id);
  }
  return {
    id: Number(user.id),
    name: user.name,
    email: user.email,
    username: user.email,
    role: user.role
  };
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
    sameSite: 'lax',
    secure: isSecureRequest(req),
    maxAge: SESSION_TTL_MS,
    path: '/'
  });
}

export function clearSessionCookie(req, res) {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureRequest(req),
    path: '/'
  });
}

export function refreshSessionIfNeeded(req, res, next) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  if (!token || token.length < 32) return next();
  const row = db.prepare('SELECT token_hash, expires_at FROM sessions WHERE token_hash = ?').get(hashToken(token));
  if (!row) return next();
  const remaining = Number(row.expires_at) - Date.now();
  if (remaining <= 0 || remaining >= SESSION_TTL_MS) return next();
  db.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?')
    .run(Date.now() + SESSION_TTL_MS, row.token_hash);
  setSessionCookie(req, res, token);
  next();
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
  if (String(row.email || '').trim().toLowerCase() !== ADMIN_GOOGLE_EMAIL) {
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
  if (!admin) return res.redirect('/admin');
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
