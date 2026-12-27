import crypto from 'node:crypto';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function safeEqual(a, b) {
  const left = crypto.createHash('sha256').update(String(a)).digest();
  const right = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(left, right);
}

export function parseCookies(header) {
  const cookies = {};
  if (!header) return cookies;
  for (const part of String(header).split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(value);
    } catch {
      cookies[key] = value;
    }
  }
  return cookies;
}

export function requireText(value, label, { min = 1, max = 255 } = {}) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length < min) throw new HttpError(400, `${label} কমপক্ষে ${min} অক্ষরের হতে হবে।`);
  if (text.length > max) throw new HttpError(400, `${label} সর্বোচ্চ ${max} অক্ষরের হতে পারে।`);
  return text;
}

export function optionalText(value, label, { max = 1000 } = {}) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length > max) throw new HttpError(400, `${label} সর্বোচ্চ ${max} অক্ষরের হতে পারে।`);
  return text;
}

export function parsePhone(value, label = 'ফোন নম্বর') {
  const phone = typeof value === 'string' ? value.trim() : '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) {
    throw new HttpError(400, `${label} সঠিকভাবে দিন (১০–১৫ ডিজিট)।`);
  }
  return phone.replace(/\s+/g, ' ');
}

export function parseInteger(value, label, { min = 0, max = 100000000 } = {}) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) {
    throw new HttpError(400, `${label} সঠিক সংখ্যা হতে হবে (${min}–${max})।`);
  }
  return number;
}

export function parseOptionalInteger(value, label, options = {}) {
  if (value === '' || value === null || value === undefined) return null;
  return parseInteger(value, label, options);
}

export function parseFlag(value) {
  return value === true || value === 1 || value === '1' || value === 'true' || value === 'on' ? 1 : 0;
}

export function isValidImagePath(value) {
  return typeof value === 'string' && /^\/(?:images|uploads)\/[A-Za-z0-9._-]+$/.test(value) && !value.includes('..');
}

export function makeCode(prefix) {
  const now = new Date();
  const date = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0')
  ].join('');
  const random = crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 4);
  return `${prefix}-${date}-${random}`;
}

export function rateLimit(name, { windowMs, max }) {
  const buckets = new Map();
  return (req, res, next) => {
    const key = `${name}:${req.ip || 'unknown'}`;
    const now = Date.now();
    let bucket = buckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;
    if (bucket.count > max) {
      const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({ error: 'অনেক বেশি অনুরোধ পাঠানো হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।' });
    }
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) {
        if (now > v.resetAt) buckets.delete(k);
      }
    }
    next();
  };
}

export function pickString(value, max = 500) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}
