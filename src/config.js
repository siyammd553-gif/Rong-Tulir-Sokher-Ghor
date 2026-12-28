import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');

const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) {
  try {
    process.loadEnvFile(envFile);
  } catch {
    console.warn('Could not load .env file');
  }
}

const DEFAULT_DATA_DIR = process.env.VERCEL ? '/tmp/rong-tuli-data' : 'data';
export const DATA_DIR = path.resolve(ROOT, process.env.DATA_DIR || DEFAULT_DATA_DIR);
export const DB_PATH = path.resolve(ROOT, process.env.DB_PATH || path.join(DATA_DIR, 'shop.sqlite'));
export const UPLOAD_DIR = path.resolve(ROOT, process.env.UPLOAD_DIR || path.join(DATA_DIR, 'uploads'));
export const PUBLIC_DIR = path.join(ROOT, 'public');
export const VIEWS_DIR = path.join(ROOT, 'src', 'views');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const PORT = Number(process.env.PORT) || 3000;

export const ADMIN_NAME = (process.env.ADMIN_NAME || 'প্রধান অ্যাডমিন').trim();
export const ADMIN_PIN = (process.env.ADMIN_PIN || '2580').trim();
export const ADMIN_PRIMARY_EMAIL = 'admin@rongtuli.local';

function deriveSessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET.trim();
  return crypto.createHmac('sha256', ADMIN_PIN).update('rong-tuli-admin-session-v1').digest('hex');
}
export const SESSION_SECRET = deriveSessionSecret();
export const SESSION_COOKIE = 'rt_admin_session';
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
