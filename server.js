import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import {
  PORT,
  PUBLIC_DIR,
  UPLOAD_DIR,
  VIEWS_DIR
} from './src/config.js';
import { db } from './src/db.js';
import { getAdmin, refreshSessionIfNeeded, requireAdminPage } from './src/auth.js';
import { isGoogleAuthConfigured } from './src/googleAuth.js';
import { HttpError } from './src/utils.js';
import { removeUploadedFile, uploadedPath } from './src/uploads.js';
import { syncMediaLibrary } from './src/media.js';
import { publicRouter } from './src/routes/public.js';
import { adminRouter } from './src/routes/admin.js';

const app = express();
app.disable('x-powered-by');

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "img-src 'self' data: blob:",
      "font-src 'self' https://fonts.gstatic.com data:",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "script-src 'self'",
      "connect-src 'self'"
    ].join('; ')
  );
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  }
  next();
});

app.use(refreshSessionIfNeeded);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '200kb' }));

app.use('/uploads', express.static(UPLOAD_DIR, {
  index: false,
  dotfiles: 'deny',
  fallthrough: true,
  maxAge: '7d',
  setHeaders: (res) => {
    res.setHeader('Cache-Control', 'public, max-age=604800');
  }
}));

app.use(express.static(PUBLIC_DIR, {
  index: false,
  dotfiles: 'deny',
  maxAge: '1h',
  setHeaders: (res, filePath) => {
    if (/\.(?:webp|jpe?g|png|gif|svg|ico|woff2?)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
    } else if (/\.(?:css|js)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'public, max-age=3600');
    }
  }
}));

function sendHtml(res, filePath) {
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(filePath);
}

app.get('/', (req, res) => {
  sendHtml(res, path.join(PUBLIC_DIR, 'index.html'));
});

const ADMIN_PAGE_ROUTES = [
  '/admin/dashboard',
  '/admin/products',
  '/admin/categories',
  '/admin/orders',
  '/admin/customers',
  '/admin/custom-orders',
  '/admin/banners',
  '/admin/reviews',
  '/admin/homepage',
  '/admin/media',
  '/admin/contact',
  '/admin/settings',
  '/admin/logs',
  '/admin/messages'
];

app.get('/admin/login', (req, res) => {
  res.redirect(getAdmin(req) ? '/admin/dashboard' : '/admin');
});

app.get('/admin', (req, res) => {
  if (getAdmin(req)) return res.redirect('/admin/dashboard');
  sendHtml(res, path.join(VIEWS_DIR, 'admin-login.html'));
});

app.get('/admin/business', requireAdminPage, (req, res) => {
  res.redirect('/admin/settings');
});

app.get(ADMIN_PAGE_ROUTES, requireAdminPage, (req, res) => {
  sendHtml(res, path.join(VIEWS_DIR, 'admin.html'));
});

app.use('/admin', (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  if (!req.admin && !getAdmin(req)) return res.redirect('/admin');
  next();
});

app.use('/api', publicRouter);
app.use('/api/admin', adminRouter);

app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'এই API এন্ডপয়েন্টটি খুঁজে পাওয়া যায়নি।' });
  }
  res.status(404).type('text/plain; charset=utf-8').send('৪০৪ — পৃষ্ঠাটি খুঁজে পাওয়া যায়নি।');
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (req.file) removeUploadedFile(uploadedPath(req.file));
  if (req.files) {
    const files = Array.isArray(req.files) ? req.files : Object.values(req.files).flat();
    for (const file of files) removeUploadedFile(uploadedPath(file));
  }

  if (error instanceof multer.MulterError) {
    const message = error.code === 'LIMIT_FILE_SIZE'
      ? 'ছবির আকার সর্বোচ্চ ৪ মেগাবাইট হতে পারে।'
      : error.code === 'LIMIT_FILE_COUNT'
        ? 'একবারে সর্বোচ্চ ৮টি ছবি আপলোড করা যাবে।'
        : 'ফাইল আপলোডে সমস্যা হয়েছে।';
    return res.status(400).json({ error: message });
  }
  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return res.status(400).json({ error: 'অনুরোধের ডেটা সঠিক ফরম্যাটে নেই।' });
  }
  if (error instanceof HttpError) {
    return res.status(error.status).json({ error: error.message });
  }
  console.error('Unhandled error:', error);
  if (req.path.startsWith('/api/')) {
    return res.status(500).json({ error: 'সার্ভারে একটি অপ্রত্যাশিত সমস্যা হয়েছে। আবার চেষ্টা করুন।' });
  }
  res.status(500).type('text/plain; charset=utf-8').send('সার্ভারে একটি সমস্যা হয়েছে।');
});

syncMediaLibrary();

export default app;

if (process.env.VERCEL !== '1') {
  const server = app.listen(PORT, () => {
    console.log(`রং তুলির শখের ঘর চালু হয়েছে: http://localhost:${PORT}`);
    console.log(`অ্যাডমিন প্যানেল: http://localhost:${PORT}/admin`);
    if (!isGoogleAuthConfigured()) {
      console.warn('Google OAuth কনফিগার করা হয়নি। .env এ GOOGLE_CLIENT_ID ও GOOGLE_CLIENT_SECRET সেট করুন।');
    }
  });

  function shutdown() {
    server.close(() => {
      try { db.close(); } catch { /* noop */ }
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 3000).unref();
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (!fs.existsSync(path.join(PUBLIC_DIR, 'index.html'))) {
  console.error('public/index.html পাওয়া যায়নি!');
}
