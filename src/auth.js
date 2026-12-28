import crypto from 'node:crypto';
import { ADMIN_PIN, ADMIN_PRIMARY_EMAIL, ADMIN_NAME, SESSION_COOKIE, SESSION_SECRET, SESSION_TTL_MS } from './config.js';
import { db } from './db.js';
import { hashPassword } from './password.js';
import { parseCookies } from './utils.js';

const TOKEN_VERSION = 'rt1';

function signTokenBody(body) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(`${TOKEN_VERSION}.${body}`).digest('base64url');
}

function safeEqualText(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function isSecureRequest(req) {
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

export function verifyAdminPin(pin) {
  if (typeof pin !== 'string' || !pin) return false;
  const left = Buffer.from(pin);
  const right = Buffer.from(ADMIN_PIN);
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

export function provisionAdmin() {
  const email = ADMIN_PRIMARY_EMAIL;
  let user = db.prepare('SELECT * FROM admin_users WHERE lower(email) = ?').get(email);
  if (!user) {
    const result = db.prepare('INSERT INTO admin_users (name, email, password_hash, role, active) VALUES (?, ?, ?, ?, 1)')
      .run(ADMIN_NAME, email, hashPassword(crypto.randomBytes(32).toString('hex')), 'admin');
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

function issueToken(admin, expiresAt = Date.now() + SESSION_TTL_MS) {
  const payload = {
    sub: Number(admin.id),
    name: admin.name || ADMIN_NAME,
    email: admin.email || ADMIN_PRIMARY_EMAIL,
    role: admin.role || 'admin',
    iat: Date.now(),
    exp: expiresAt
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return { token: `${TOKEN_VERSION}.${body}.${signTokenBody(body)}`, expiresAt };
}

export function readSessionToken(token) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== TOKEN_VERSION || !parts[1] || !parts[2]) return null;
  if (!safeEqualText(parts[2], signTokenBody(parts[1]))) return null;
  let payload;
  try {
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!payload || typeof payload !== 'object') return null;
  if (!Number.isFinite(Number(payload.sub)) || !Number.isFinite(Number(payload.exp))) return null;
  if (Number(payload.exp) <= Date.now()) return null;
  return {
    admin: {
      id: Number(payload.sub),
      name: typeof payload.name === 'string' ? payload.name : ADMIN_NAME,
      email: typeof payload.email === 'string' ? payload.email : ADMIN_PRIMARY_EMAIL,
      username: typeof payload.email === 'string' ? payload.email : ADMIN_PRIMARY_EMAIL,
      role: typeof payload.role === 'string' && payload.role ? payload.role : 'admin'
    },
    expiresAt: Number(payload.exp),
    issuedAt: Number(payload.iat) || 0
  };
}

export function createSession(admin) {
  const { token, expiresAt } = issueToken(admin);
  try {
    db.prepare("UPDATE admin_users SET last_login_at = datetime('now') WHERE lower(email) = ?").run(admin.email);
  } catch { /* noop */ }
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
  if (!req.path.startsWith('/admin') && !req.path.startsWith('/api/admin')) return next();
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  if (!token) return next();
  const session = readSessionToken(token);
  if (!session) return next();
  const remaining = session.expiresAt - Date.now();
  if (remaining < SESSION_TTL_MS - 5 * 60 * 1000) {
    const refreshed = issueToken(session.admin);
    setSessionCookie(req, res, refreshed.token);
  }
  next();
}

export function getAdmin(req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  if (!token) return null;
  const session = readSessionToken(token);
  return session ? session.admin : null;
}

export function destroySession() {
  return undefined;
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
