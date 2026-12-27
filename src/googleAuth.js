import crypto from 'node:crypto';
import {
  ADMIN_GOOGLE_EMAIL,
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  GOOGLE_REDIRECT_URI,
  SESSION_SECRET
} from './config.js';
import { parseCookies } from './utils.js';

export const OAUTH_STATE_COOKIE = 'rt_oauth_state';
export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);

export class GoogleAuthError extends Error {
  constructor(code, message) {
    super(message || code);
    this.name = 'GoogleAuthError';
    this.code = code;
  }
}

export function isGoogleAuthConfigured() {
  return Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);
}

function isSecureRequest(req) {
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

export function resolveGoogleRedirectUri(req) {
  if (GOOGLE_REDIRECT_URI) return GOOGLE_REDIRECT_URI;
  const proto = String(req.headers['x-forwarded-proto'] || (req.secure ? 'https' : 'http'))
    .split(',')[0]
    .trim() || 'http';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim();
  if (!host) throw new GoogleAuthError('config', 'Unable to determine redirect host');
  return `${proto}://${host}/api/admin/auth/google/callback`;
}

function signStateValue(value) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(value).digest('base64url');
}

export function safeEqualText(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

export function createOAuthState(req) {
  const state = crypto.randomBytes(32).toString('base64url');
  const nonce = crypto.randomBytes(32).toString('base64url');
  const codeVerifier = crypto.randomBytes(48).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  const redirectUri = resolveGoogleRedirectUri(req);
  const payload = {
    state,
    nonce,
    codeVerifier,
    redirectUri,
    exp: Date.now() + OAUTH_STATE_TTL_MS
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return {
    state,
    nonce,
    codeChallenge,
    redirectUri,
    cookieValue: `${body}.${signStateValue(body)}`
  };
}

export function readOAuthState(req) {
  const cookies = parseCookies(req.headers.cookie);
  const raw = cookies[OAUTH_STATE_COOKIE];
  if (!raw || typeof raw !== 'string') return null;
  const parts = raw.split('.');
  if (parts.length !== 2) return null;
  const [body, signature] = parts;
  if (!safeEqualText(signature, signStateValue(body))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload || typeof payload !== 'object') return null;
    if (!Number.isFinite(Number(payload.exp)) || Number(payload.exp) < Date.now()) return null;
    if (typeof payload.state !== 'string' || typeof payload.nonce !== 'string') return null;
    if (typeof payload.codeVerifier !== 'string' || typeof payload.redirectUri !== 'string') return null;
    return payload;
  } catch {
    return null;
  }
}

export function setOAuthStateCookie(req, res, value) {
  res.cookie(OAUTH_STATE_COOKIE, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureRequest(req),
    maxAge: OAUTH_STATE_TTL_MS,
    path: '/api/admin/auth/google'
  });
}

export function clearOAuthStateCookie(req, res) {
  res.clearCookie(OAUTH_STATE_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureRequest(req),
    path: '/api/admin/auth/google'
  });
}

export function buildGoogleAuthUrl({ state, nonce, codeChallenge, redirectUri }) {
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
    access_type: 'online'
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

export async function exchangeGoogleCode({ code, redirectUri, codeVerifier }) {
  const body = new URLSearchParams({
    code,
    client_id: GOOGLE_CLIENT_ID,
    client_secret: GOOGLE_CLIENT_SECRET,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
    code_verifier: codeVerifier
  });
  let response;
  try {
    response = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body,
      signal: AbortSignal.timeout(10000)
    });
  } catch {
    throw new GoogleAuthError('token_exchange_failed', 'Token endpoint request failed');
  }
  if (!response.ok) throw new GoogleAuthError('token_exchange_failed', 'Token endpoint rejected the code');
  let data;
  try {
    data = await response.json();
  } catch {
    throw new GoogleAuthError('token_exchange_failed', 'Token endpoint returned invalid JSON');
  }
  if (!data || typeof data.id_token !== 'string') {
    throw new GoogleAuthError('token_exchange_failed', 'Google did not return an ID token');
  }
  return data;
}

let cachedJwks = { keys: null, expiresAt: 0 };

function parseMaxAge(cacheControl) {
  const match = /max-age=(\d+)/i.exec(String(cacheControl || ''));
  const seconds = match ? Number(match[1]) : 3600;
  return Math.min(86400, Math.max(60, seconds));
}

async function fetchGoogleJwks(force = false) {
  if (!force && cachedJwks.keys && cachedJwks.expiresAt > Date.now()) return cachedJwks.keys;
  let response;
  try {
    response = await fetch(GOOGLE_JWKS_URL, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10000)
    });
  } catch {
    throw new GoogleAuthError('jwks_unreachable', 'Could not fetch Google signing keys');
  }
  if (!response.ok) throw new GoogleAuthError('jwks_unreachable', 'Google signing keys request failed');
  let data;
  try {
    data = await response.json();
  } catch {
    throw new GoogleAuthError('jwks_unreachable', 'Google signing keys response was invalid');
  }
  if (!data || !Array.isArray(data.keys)) {
    throw new GoogleAuthError('jwks_unreachable', 'Google signing keys response was incomplete');
  }
  const maxAge = parseMaxAge(response.headers.get('cache-control'));
  cachedJwks = { keys: data.keys, expiresAt: Date.now() + maxAge * 1000 };
  return data.keys;
}

export function clearGoogleJwksCache() {
  cachedJwks = { keys: null, expiresAt: 0 };
}

function decodeJwtPart(part) {
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
}

export async function verifyGoogleIdToken(idToken, { expectedNonce, expectedAudience = GOOGLE_CLIENT_ID } = {}) {
  if (typeof idToken !== 'string') throw new GoogleAuthError('invalid_token', 'ID token missing');
  const parts = idToken.split('.');
  if (parts.length !== 3 || parts.some((part) => !part)) {
    throw new GoogleAuthError('invalid_token', 'Malformed ID token');
  }
  let header;
  let payload;
  try {
    header = decodeJwtPart(parts[0]);
    payload = decodeJwtPart(parts[1]);
  } catch {
    throw new GoogleAuthError('invalid_token', 'ID token is not valid JSON');
  }
  if (!header || header.alg !== 'RS256' || typeof header.kid !== 'string') {
    throw new GoogleAuthError('invalid_token', 'Unexpected ID token header');
  }
  if (!payload || typeof payload !== 'object') {
    throw new GoogleAuthError('invalid_token', 'Unexpected ID token payload');
  }

  let keys = await fetchGoogleJwks();
  let jwk = keys.find((key) => key && key.kid === header.kid);
  if (!jwk) {
    keys = await fetchGoogleJwks(true);
    jwk = keys.find((key) => key && key.kid === header.kid);
  }
  if (!jwk || jwk.kty !== 'RSA' || (jwk.alg && jwk.alg !== 'RS256') || (jwk.use && jwk.use !== 'sig')) {
    throw new GoogleAuthError('invalid_token', 'Unknown signing key');
  }

  let publicKey;
  try {
    publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  } catch {
    throw new GoogleAuthError('invalid_token', 'Invalid signing key');
  }
  const signedData = Buffer.from(`${parts[0]}.${parts[1]}`, 'utf8');
  let signature;
  try {
    signature = Buffer.from(parts[2], 'base64url');
  } catch {
    throw new GoogleAuthError('invalid_token', 'Invalid signature encoding');
  }
  const validSignature = crypto.verify('RSA-SHA256', signedData, publicKey, signature);
  if (!validSignature) throw new GoogleAuthError('invalid_token', 'ID token signature is invalid');

  const now = Math.floor(Date.now() / 1000);
  if (!GOOGLE_ISSUERS.has(String(payload.iss || ''))) {
    throw new GoogleAuthError('invalid_token', 'Unexpected ID token issuer');
  }
  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!expectedAudience || !audiences.includes(expectedAudience)) {
    throw new GoogleAuthError('invalid_token', 'ID token audience mismatch');
  }
  if (payload.azp && payload.azp !== expectedAudience) {
    throw new GoogleAuthError('invalid_token', 'ID token authorized party mismatch');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= now) {
    throw new GoogleAuthError('invalid_token', 'ID token has expired');
  }
  if (typeof payload.iat === 'number' && payload.iat > now + 300) {
    throw new GoogleAuthError('invalid_token', 'ID token issued in the future');
  }
  if (!expectedNonce || typeof payload.nonce !== 'string' || !safeEqualText(payload.nonce, expectedNonce)) {
    throw new GoogleAuthError('invalid_state', 'ID token nonce mismatch');
  }
  if (payload.email_verified !== true && payload.email_verified !== 'true') {
    throw new GoogleAuthError('email_unverified', 'Google account email is not verified');
  }
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  if (email !== ADMIN_GOOGLE_EMAIL) {
    throw new GoogleAuthError('unauthorized_account', 'Google account is not authorized');
  }
  if (typeof payload.sub !== 'string' || !payload.sub) {
    throw new GoogleAuthError('invalid_token', 'ID token subject missing');
  }
  return payload;
}
