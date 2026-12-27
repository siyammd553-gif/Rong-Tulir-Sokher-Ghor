import express from 'express';
import { db, getPublicSettings, getSettings } from '../db.js';
import {
  clearSessionCookie,
  createSession,
  destroySession,
  getAdmin,
  provisionGoogleAdmin,
  requireAdminApi,
  setSessionCookie
} from '../auth.js';
import {
  GoogleAuthError,
  buildGoogleAuthUrl,
  clearOAuthStateCookie,
  createOAuthState,
  exchangeGoogleCode,
  isGoogleAuthConfigured,
  readOAuthState,
  safeEqualText,
  setOAuthStateCookie,
  verifyGoogleIdToken
} from '../googleAuth.js';
import {
  HttpError,
  isValidImagePath,
  optionalText,
  parseFlag,
  parseInteger,
  parseOptionalInteger,
  parsePhone,
  rateLimit,
  requireText
} from '../utils.js';
import {
  PRODUCT_SELECT,
  mapBanner,
  mapCategory,
  mapContactMessage,
  mapCustomOrder,
  mapOrder,
  mapProduct,
  mapReview
} from '../mappers.js';
import { removeUploadedFile, uploadImage, uploadedPath } from '../uploads.js';
import {
  deleteFileIfUnused,
  isImageInUse,
  recordUploadedFile,
  syncMediaLibrary
} from '../media.js';
import { logActivity, mapActivityLog } from '../activity.js';

export const adminRouter = express.Router();

const ORDER_STATUSES = ['pending', 'confirmed', 'processing', 'ready_for_delivery', 'shipped', 'delivered', 'cancelled'];
const PAYMENT_STATUSES = ['pending', 'awaiting_verification', 'paid', 'refunded'];
const CUSTOM_STATUSES = ['new', 'contacted', 'discussing', 'confirmed', 'completed', 'rejected'];

adminRouter.use((req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (origin) {
    try {
      if (new URL(origin).host !== req.headers.host) {
        return res.status(403).json({ error: 'অনুরোধের উৎস যাচাই করা যায়নি।' });
      }
    } catch {
      return res.status(403).json({ error: 'অনুরোধের উৎস সঠিক নয়।' });
    }
  }
  next();
});

adminRouter.post('/login', (req, res) => {
  res.status(410).json({ error: 'পাসওয়ার্ড লগইন বন্ধ করা হয়েছে। Google অ্যাকাউন্ট দিয়ে লগইন করুন।' });
});

const OAUTH_ERROR_CODES = new Set([
  'unauthorized_account',
  'email_unverified',
  'invalid_token',
  'invalid_state',
  'token_exchange_failed',
  'jwks_unreachable'
]);

function redirectOAuthError(res, code) {
  const safeCode = OAUTH_ERROR_CODES.has(code) ? code : 'oauth_failed';
  return res.redirect(`/admin?error=${encodeURIComponent(safeCode)}`);
}

adminRouter.get('/auth/google', rateLimit('google-oauth-start', { windowMs: 15 * 60 * 1000, max: 60 }), (req, res) => {
  if (getAdmin(req)) return res.redirect('/admin/dashboard');
  if (!isGoogleAuthConfigured()) return res.redirect('/admin?error=google_not_configured');
  try {
    const oauth = createOAuthState(req);
    setOAuthStateCookie(req, res, oauth.cookieValue);
    return res.redirect(buildGoogleAuthUrl(oauth));
  } catch (error) {
    console.warn('Google OAuth start failed:', error?.code || error?.message || error);
    return res.redirect('/admin?error=google_not_configured');
  }
});

adminRouter.get('/auth/google/callback', async (req, res) => {
  clearOAuthStateCookie(req, res);
  if (!isGoogleAuthConfigured()) return res.redirect('/admin?error=google_not_configured');
  if (req.query.error) {
    return redirectOAuthError(res, req.query.error === 'access_denied' ? 'access_denied' : 'oauth_failed');
  }
  const oauth = readOAuthState(req);
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  if (!oauth || !state || !safeEqualText(oauth.state, state)) {
    return redirectOAuthError(res, 'invalid_state');
  }
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  if (!code) return redirectOAuthError(res, 'oauth_failed');
  try {
    const tokens = await exchangeGoogleCode({
      code,
      redirectUri: oauth.redirectUri,
      codeVerifier: oauth.codeVerifier
    });
    const claims = await verifyGoogleIdToken(tokens.id_token, { expectedNonce: oauth.nonce });
    const user = provisionGoogleAdmin(claims);
    const { token } = createSession(user);
    setSessionCookie(req, res, token);
    logActivity(user, 'login', 'auth', user.id, 'Google OAuth দিয়ে অ্যাডমিন প্যানেলে লগইন করেছেন');
    return res.redirect('/admin/dashboard');
  } catch (error) {
    console.warn('Google OAuth callback failed:', error?.code || error?.message || error);
    return redirectOAuthError(res, error instanceof GoogleAuthError ? error.code : 'oauth_failed');
  }
});

adminRouter.post('/logout', (req, res) => {
  const admin = getAdmin(req);
  if (admin) logActivity(admin, 'logout', 'auth', admin.id, 'অ্যাডমিন প্যানেল থেকে লগআউট করেছেন');
  destroySession(req);
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

adminRouter.use(requireAdminApi);

adminRouter.get('/session', (req, res) => {
  res.json({ user: req.admin });
});

function fetchOrders(limit = null) {
  const rows = limit
    ? db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT ?').all(limit)
    : db.prepare('SELECT * FROM orders ORDER BY id DESC').all();
  if (!rows.length) return [];
  const grouped = new Map();
  const placeholders = rows.map(() => '?').join(',');
  const items = db.prepare(`SELECT * FROM order_items WHERE order_id IN (${placeholders}) ORDER BY id ASC`)
    .all(...rows.map((row) => Number(row.id)));
  for (const item of items) {
    const key = Number(item.order_id);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(item);
  }
  return rows.map((row) => mapOrder(row, grouped.get(Number(row.id)) || []));
}

function fetchProductImages(productId) {
  return db.prepare('SELECT image FROM product_images WHERE product_id = ? ORDER BY sort_order ASC, id ASC')
    .all(productId).map((row) => row.image);
}

function fetchProducts() {
  const rows = db.prepare(`${PRODUCT_SELECT} ORDER BY p.sort_order ASC, p.id DESC`).all();
  const imageMap = new Map();
  for (const row of db.prepare('SELECT product_id, image FROM product_images ORDER BY product_id ASC, sort_order ASC, id ASC').all()) {
    const key = Number(row.product_id);
    if (!imageMap.has(key)) imageMap.set(key, []);
    imageMap.get(key).push(row.image);
  }
  return rows.map((row) => {
    const images = imageMap.get(Number(row.id));
    return mapProduct({ ...row, images: images && images.length ? images : (row.image ? [row.image] : []) });
  });
}

function fetchProductById(id) {
  const row = db.prepare(`${PRODUCT_SELECT} WHERE p.id = ?`).get(id);
  if (!row) return null;
  const images = fetchProductImages(id);
  return mapProduct({ ...row, images: images.length ? images : (row.image ? [row.image] : []) });
}

function fetchOrderById(id) {
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!row) return null;
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC').all(id);
  return mapOrder(row, items);
}

function customerOrderCount() {
  const phones = db.prepare('SELECT phone FROM orders').all();
  const unique = new Set();
  for (const row of phones) {
    const digits = String(row.phone || '').replace(/\D/g, '');
    if (digits) unique.add(digits);
  }
  return unique.size;
}

adminRouter.get('/stats', (req, res) => {
  const orderStats = db.prepare(`
    SELECT
      COUNT(*) AS totalOrders,
      COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pendingOrders,
      COALESCE(SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END), 0) AS completedOrders,
      COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total ELSE 0 END), 0) AS revenue
    FROM orders
  `).get();
  const productStats = db.prepare(`
    SELECT
      COUNT(*) AS totalProducts,
      COALESCE(SUM(CASE WHEN active = 1 THEN 1 ELSE 0 END), 0) AS activeProducts,
      COALESCE(SUM(CASE WHEN active = 1 AND stock <= 3 THEN 1 ELSE 0 END), 0) AS lowStock
    FROM products
  `).get();
  const reviewPending = db.prepare('SELECT COUNT(*) AS count FROM reviews WHERE active = 0').get().count;
  const customNew = db.prepare("SELECT COUNT(*) AS count FROM custom_orders WHERE status = 'new'").get().count;
  const unreadMessages = db.prepare('SELECT COUNT(*) AS count FROM contact_messages WHERE is_read = 0').get().count;

  res.json({
    stats: {
      totalOrders: Number(orderStats.totalOrders),
      pendingOrders: Number(orderStats.pendingOrders),
      completedOrders: Number(orderStats.completedOrders),
      totalCustomers: customerOrderCount(),
      revenue: Number(orderStats.revenue),
      totalProducts: Number(productStats.totalProducts),
      activeProducts: Number(productStats.activeProducts),
      lowStock: Number(productStats.lowStock),
      pendingReviews: Number(reviewPending),
      newCustomOrders: Number(customNew),
      unreadMessages: Number(unreadMessages)
    },
    recentOrders: fetchOrders(5)
  });
});

function dateString(date) {
  return date.toISOString().slice(0, 10);
}

function parseDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return date;
}

function addDays(date, days) {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

const BENGALI_MONTHS = ['জানু', 'ফেব', 'মার্চ', 'এপ্রি', 'মে', 'জুন', 'জুল', 'আগ', 'সেপ', 'অক্টো', 'নভে', 'ডিসে'];

function resolveDashboardRange(query) {
  const now = new Date();
  const today = dateString(now);
  const todayDate = parseDateOnly(today);
  const type = typeof query.range === 'string' ? query.range : '7d';
  let start;
  let end = todayDate;
  let label;
  if (type === 'today') {
    start = todayDate;
    label = 'আজ';
  } else if (type === '30d') {
    start = addDays(todayDate, -29);
    label = 'শেষ ৩০ দিন';
  } else if (type === 'year') {
    start = new Date(Date.UTC(todayDate.getUTCFullYear(), 0, 1));
    label = 'এই বছর';
  } else if (type === 'custom') {
    const from = parseDateOnly(query.from);
    const to = parseDateOnly(query.to);
    if (!from || !to) throw new HttpError(400, 'শুরুর ও শেষের তারিখ সঠিকভাবে দিন।');
    if (from > to) throw new HttpError(400, 'শুরুর তারিখ শেষের তারিখের পরে হতে পারে না।');
    start = from;
    end = to;
    label = 'কাস্টম সময়কাল';
  } else {
    start = addDays(todayDate, -6);
    label = 'শেষ ৭ দিন';
  }
  return { type: type === 'custom' ? 'custom' : ['today', '30d', 'year'].includes(type) ? type : '7d', start, end, from: dateString(start), to: dateString(end), label };
}

function buildSalesSeries(orders, start, end) {
  const dayCount = Math.round((end - start) / 86400000) + 1;
  const monthly = dayCount > 45;
  const buckets = new Map();
  if (monthly) {
    let cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
    const last = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1));
    while (cursor <= last) {
      const key = cursor.toISOString().slice(0, 7);
      const label = `${BENGALI_MONTHS[cursor.getUTCMonth()]} ${String(cursor.getUTCFullYear()).slice(2)}`;
      buckets.set(key, { key, label, revenue: 0, orders: 0 });
      cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 1));
    }
  } else {
    for (let i = 0; i < dayCount; i += 1) {
      const date = addDays(start, i);
      const key = dateString(date);
      const label = `${String(date.getUTCDate()).padStart(2, '0')}/${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
      buckets.set(key, { key, label, revenue: 0, orders: 0 });
    }
  }
  for (const order of orders) {
    if (order.status === 'cancelled') continue;
    const key = monthly ? String(order.created_at).slice(0, 7) : String(order.created_at).slice(0, 10);
    const bucket = buckets.get(key);
    if (!bucket) continue;
    bucket.orders += 1;
    bucket.revenue += Number(order.total) || 0;
  }
  return [...buckets.values()];
}

function buildMonthlyRevenue(allOrders) {
  const now = new Date();
  const current = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const months = [];
  const map = new Map();
  for (let i = 11; i >= 0; i -= 1) {
    const date = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() - i, 1));
    const key = date.toISOString().slice(0, 7);
    const item = {
      key,
      label: `${BENGALI_MONTHS[date.getUTCMonth()]} ${String(date.getUTCFullYear()).slice(2)}`,
      revenue: 0,
      orders: 0
    };
    months.push(item);
    map.set(key, item);
  }
  for (const order of allOrders) {
    if (order.status === 'cancelled') continue;
    const key = String(order.created_at).slice(0, 7);
    const bucket = map.get(key);
    if (!bucket) continue;
    bucket.orders += 1;
    bucket.revenue += Number(order.total) || 0;
  }
  return months;
}

adminRouter.get('/dashboard', (req, res) => {
  const range = resolveDashboardRange(req.query || {});
  const allOrders = fetchOrders();
  const rangeOrders = allOrders.filter((order) => {
    const day = String(order.createdAt).slice(0, 10);
    return day >= range.from && day <= range.to;
  });
  const validOrders = rangeOrders.filter((order) => order.status !== 'cancelled');
  const totalRevenue = validOrders.reduce((sum, order) => sum + order.total, 0);
  const statusCounts = new Map();
  for (const order of rangeOrders) statusCounts.set(order.status, (statusCounts.get(order.status) || 0) + 1);

  const productStats = db.prepare(`
    SELECT
      COUNT(*) AS totalProducts,
      COALESCE(SUM(CASE WHEN active = 1 THEN 1 ELSE 0 END), 0) AS activeProducts,
      COALESCE(SUM(CASE WHEN active = 1 AND stock <= 3 THEN 1 ELSE 0 END), 0) AS lowStock
    FROM products
  `).get();
  const pendingReviews = Number(db.prepare('SELECT COUNT(*) AS count FROM reviews WHERE active = 0').get().count);
  const newCustomOrders = Number(db.prepare("SELECT COUNT(*) AS count FROM custom_orders WHERE status = 'new'").get().count);
  const unreadMessages = Number(db.prepare('SELECT COUNT(*) AS count FROM contact_messages WHERE is_read = 0').get().count);

  const topProducts = db.prepare(`
    SELECT oi.name, COALESCE(oi.product_id, 0) AS product_id, SUM(oi.qty) AS qty, SUM(oi.line_total) AS revenue
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE o.status != 'cancelled' AND date(o.created_at) >= ? AND date(o.created_at) <= ?
    GROUP BY oi.name
    ORDER BY qty DESC, revenue DESC
    LIMIT 5
  `).all(range.from, range.to).map((row) => ({
    name: row.name,
    productId: Number(row.product_id),
    qty: Number(row.qty),
    revenue: Number(row.revenue)
  }));

  const recentActivities = [];
  for (const row of db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 4').all()) {
    recentActivities.push({
      type: 'order',
      code: row.order_code,
      title: `নতুন অর্ডার ${row.order_code}`,
      detail: `${row.customer_name} • ${row.phone}`,
      status: row.status,
      amount: Number(row.total),
      createdAt: row.created_at
    });
  }
  for (const row of db.prepare('SELECT * FROM custom_orders ORDER BY id DESC LIMIT 3').all()) {
    recentActivities.push({
      type: 'custom',
      code: row.request_code,
      title: `কাস্টম অর্ডার ${row.request_code}`,
      detail: `${row.name} • ${row.product_type}`,
      status: row.status,
      createdAt: row.created_at
    });
  }
  for (const row of db.prepare('SELECT * FROM contact_messages ORDER BY id DESC LIMIT 2').all()) {
    recentActivities.push({
      type: 'message',
      code: String(row.id),
      title: 'নতুন যোগাযোগ বার্তা',
      detail: `${row.name} • ${String(row.message).slice(0, 60)}`,
      status: row.is_read ? 'read' : 'unread',
      createdAt: row.created_at
    });
  }
  for (const row of db.prepare('SELECT * FROM reviews ORDER BY id DESC LIMIT 2').all()) {
    recentActivities.push({
      type: 'review',
      code: String(row.id),
      title: `রিভিউ (${row.rating}★)`,
      detail: `${row.name} • ${row.product_name || 'সাধারণ রিভিউ'}`,
      status: row.active ? 'active' : 'pending',
      createdAt: row.created_at
    });
  }
  recentActivities.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  res.json({
    range,
    stats: {
      totalProducts: Number(productStats.totalProducts),
      activeProducts: Number(productStats.activeProducts),
      lowStock: Number(productStats.lowStock),
      totalOrders: rangeOrders.length,
      pendingOrders: rangeOrders.filter((order) => order.status === 'pending').length,
      completedOrders: rangeOrders.filter((order) => order.status === 'delivered').length,
      cancelledOrders: rangeOrders.filter((order) => order.status === 'cancelled').length,
      totalCustomers: customerOrderCount(),
      totalRevenue,
      pendingReviews,
      newCustomOrders,
      unreadMessages
    },
    salesOverview: buildSalesSeries(rangeOrders, parseDateOnly(range.from), parseDateOnly(range.to)),
    monthlyRevenue: buildMonthlyRevenue(allOrders),
    statusDistribution: ORDER_STATUSES
      .map((status) => ({ status, count: statusCounts.get(status) || 0 }))
      .filter((item) => item.count > 0),
    topProducts,
    recentOrders: rangeOrders.slice(0, 5),
    recentActivities: recentActivities.slice(0, 7),
    quickCounts: {
      pendingOrders: allOrders.filter((order) => order.status === 'pending').length,
      pendingReviews,
      newCustomOrders,
      unreadMessages,
      lowStock: Number(productStats.lowStock)
    }
  });
});

function parseImagePathList(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  let value = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item) => isValidImagePath(item)))];
}

function uniquePaths(list) {
  const result = [];
  for (const path of list) {
    if (path && isValidImagePath(path) && !result.includes(path)) result.push(path);
  }
  return result;
}

adminRouter.get('/products', (req, res) => {
  res.json({ products: fetchProducts() });
});

function validateProductBody(body, imagePath, { requireImage }) {
  const name = requireText(body.name, 'পণ্যের নাম', { min: 2, max: 120 });
  const categoryId = parseInteger(body.category_id, 'ক্যাটাগরি', { min: 1, max: 100000000 });
  if (!db.prepare('SELECT 1 FROM categories WHERE id = ?').get(categoryId)) {
    throw new HttpError(400, 'নির্বাচিত ক্যাটাগরি খুঁজে পাওয়া যায়নি।');
  }
  const shortDesc = requireText(body.short_desc, 'সংক্ষিপ্ত বিবরণ', { min: 5, max: 200 });
  const description = requireText(body.description, 'বিস্তারিত বিবরণ', { min: 10, max: 3000 });
  const price = parseInteger(body.price, 'বিক্রয় মূল্য', { min: 0, max: 10000000 });
  const originalPrice = parseOptionalInteger(body.original_price, 'আগের মূল্য', { min: 0, max: 10000000 });
  if (originalPrice !== null && originalPrice < price) {
    throw new HttpError(400, 'আগের মূল্য বিক্রয় মূল্যের চেয়ে কম হতে পারে না।');
  }
  const stock = parseInteger(body.stock, 'স্টক', { min: 0, max: 100000 });
  const featured = parseFlag(body.featured);
  const active = body.active === undefined ? 1 : parseFlag(body.active);
  const sortOrder = parseInteger(body.sort_order === undefined ? 0 : body.sort_order, 'ক্রমিক নম্বর', { min: 0, max: 1000000 });
  if (requireImage && !imagePath) {
    throw new HttpError(400, 'পণ্যের একটি ছবি আপলোড বা নির্বাচন করুন।');
  }
  return { name, categoryId, shortDesc, description, price, originalPrice, imagePath, stock, featured, active, sortOrder };
}

function productUploadMiddleware() {
  return uploadImage.fields([
    { name: 'image', maxCount: 1 },
    { name: 'images', maxCount: 8 }
  ]);
}

function recordUploadedFiles(files, admin) {
  for (const file of files || []) recordUploadedFile(file, admin);
}

function saveProductImages(productId, images) {
  db.prepare('DELETE FROM product_images WHERE product_id = ?').run(productId);
  const insert = db.prepare('INSERT INTO product_images (product_id, image, sort_order) VALUES (?, ?, ?)');
  images.forEach((image, index) => insert.run(productId, image, index));
}

adminRouter.post('/products', productUploadMiddleware(), (req, res) => {
  const body = req.body || {};
  const files = req.files || {};
  const mainFile = files.image?.[0] || null;
  const galleryFiles = files.images || [];
  const mainUpload = uploadedPath(mainFile);
  const galleryUploads = galleryFiles.map(uploadedPath).filter(Boolean);
  const keep = parseImagePathList(body.keep_images) || [];
  const legacyImage = isValidImagePath(body.image) ? body.image : '';
  const chosenPrimary = isValidImagePath(body.primary_image) ? body.primary_image : '';
  const primary = mainUpload || chosenPrimary || legacyImage || galleryUploads[0] || keep[0] || '';
  const images = uniquePaths([primary, ...keep, ...(legacyImage ? [legacyImage] : []), ...galleryUploads]);
  const data = validateProductBody(body, images[0] || '', { requireImage: true });
  const result = db.prepare(`
    INSERT INTO products (name, category_id, short_desc, description, price, original_price, image, stock, featured, active, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(data.name, data.categoryId, data.shortDesc, data.description, data.price, data.originalPrice, data.imagePath, data.stock, data.featured, data.active, data.sortOrder);
  const id = Number(result.lastInsertRowid);
  saveProductImages(id, images);
  recordUploadedFiles([mainFile, ...galleryFiles].filter(Boolean), req.admin);
  logActivity(req.admin, 'create', 'product', id, `পণ্য যোগ: ${data.name}`);
  res.status(201).json({ product: fetchProductById(id), message: 'পণ্য যোগ করা হয়েছে।' });
});

adminRouter.put('/products/:id', productUploadMiddleware(), (req, res) => {
  const id = Number(req.params.id);
  const existing = fetchProductById(id);
  if (!existing) throw new HttpError(404, 'পণ্যটি খুঁজে পাওয়া যায়নি।');
  const body = req.body || {};
  const files = req.files || {};
  const mainFile = files.image?.[0] || null;
  const galleryFiles = files.images || [];
  const mainUpload = uploadedPath(mainFile);
  const galleryUploads = galleryFiles.map(uploadedPath).filter(Boolean);
  const hasKeep = body.keep_images !== undefined && body.keep_images !== null && body.keep_images !== '';
  const keep = hasKeep ? (parseImagePathList(body.keep_images) || []) : existing.images;
  const legacyImage = isValidImagePath(body.image) ? body.image : '';
  const chosenPrimary = isValidImagePath(body.primary_image) ? body.primary_image : '';
  let primary = mainUpload || chosenPrimary || legacyImage || '';
  if (!primary) {
    primary = keep.includes(existing.image) ? existing.image : (keep[0] || galleryUploads[0] || '');
  }
  const images = uniquePaths([primary, ...keep, ...(legacyImage ? [legacyImage] : []), ...galleryUploads]);
  const data = validateProductBody(body, images[0] || '', { requireImage: true });
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`
      UPDATE products SET name = ?, category_id = ?, short_desc = ?, description = ?, price = ?, original_price = ?,
        image = ?, stock = ?, featured = ?, active = ?, sort_order = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(data.name, data.categoryId, data.shortDesc, data.description, data.price, data.originalPrice, data.imagePath, data.stock, data.featured, data.active, data.sortOrder, id);
    saveProductImages(id, images);
    db.exec('COMMIT');
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch { /* noop */ }
    throw error;
  }
  for (const oldImage of existing.images) {
    if (!images.includes(oldImage)) removeUploadedFile(oldImage);
  }
  recordUploadedFiles([mainFile, ...galleryFiles].filter(Boolean), req.admin);
  logActivity(req.admin, 'update', 'product', id, `পণ্য আপডেট: ${data.name}`);
  res.json({ product: fetchProductById(id), message: 'পণ্য আপডেট করা হয়েছে।' });
});

adminRouter.delete('/products/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = fetchProductById(id);
  if (!existing) throw new HttpError(404, 'পণ্যটি খুঁজে পাওয়া যায়নি।');
  db.prepare('DELETE FROM products WHERE id = ?').run(id);
  for (const image of existing.images) removeUploadedFile(image);
  logActivity(req.admin, 'delete', 'product', id, `পণ্য মুছে ফেলা: ${existing.name}`);
  res.json({ ok: true, message: 'পণ্য মুছে ফেলা হয়েছে।' });
});

adminRouter.get('/categories', (req, res) => {
  const rows = db.prepare('SELECT * FROM categories ORDER BY sort_order ASC, id ASC').all();
  res.json({ categories: rows.map(mapCategory) });
});

function validateCategoryBody(body, existingId = null) {
  const name = requireText(body.name, 'ক্যাটাগরির নাম', { min: 2, max: 60 });
  const nameEn = optionalText(body.name_en, 'ইংরেজি নাম', { max: 60 });
  const slug = requireText(body.slug, 'স্লাগ', { min: 2, max: 60 }).toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new HttpError(400, 'স্লাগে শুধু ছোট হাতের ইংরেজি অক্ষর, সংখ্যা ও হাইফেন ব্যবহার করুন।');
  }
  const duplicate = db.prepare('SELECT id FROM categories WHERE slug = ? AND id != ?').get(slug, existingId || 0);
  if (duplicate) throw new HttpError(409, 'এই স্লাগ দিয়ে অন্য ক্যাটাগরি ইতিমধ্যে আছে।');
  const sortOrder = parseInteger(body.sort_order === undefined ? 0 : body.sort_order, 'ক্রমিক নম্বর', { min: 0, max: 1000000 });
  const active = body.active === undefined ? 1 : parseFlag(body.active);
  return { name, nameEn, slug, sortOrder, active };
}

adminRouter.post('/categories', (req, res) => {
  const data = validateCategoryBody(req.body || {});
  const result = db.prepare('INSERT INTO categories (name, name_en, slug, sort_order, active) VALUES (?, ?, ?, ?, ?)')
    .run(data.name, data.nameEn, data.slug, data.sortOrder, data.active);
  const id = Number(result.lastInsertRowid);
  const row = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  logActivity(req.admin, 'create', 'category', id, `ক্যাটাগরি যোগ: ${data.name}`);
  res.status(201).json({ category: mapCategory(row), message: 'ক্যাটাগরি যোগ করা হয়েছে।' });
});

adminRouter.put('/categories/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  if (!existing) throw new HttpError(404, 'ক্যাটাগরি খুঁজে পাওয়া যায়নি।');
  const data = validateCategoryBody(req.body || {}, id);
  db.prepare('UPDATE categories SET name = ?, name_en = ?, slug = ?, sort_order = ?, active = ? WHERE id = ?')
    .run(data.name, data.nameEn, data.slug, data.sortOrder, data.active, id);
  const row = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  logActivity(req.admin, 'update', 'category', id, `ক্যাটাগরি আপডেট: ${data.name}`);
  res.json({ category: mapCategory(row), message: 'ক্যাটাগরি আপডেট করা হয়েছে।' });
});

adminRouter.delete('/categories/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  if (!existing) throw new HttpError(404, 'ক্যাটাগরি খুঁজে পাওয়া যায়নি।');
  const used = Number(db.prepare('SELECT COUNT(*) AS count FROM products WHERE category_id = ?').get(id).count);
  if (used > 0) {
    throw new HttpError(409, 'এই ক্যাটাগরিতে পণ্য থাকায় মুছে ফেলা যাবে না। আগে পণ্যগুলোর ক্যাটাগরি পরিবর্তন করুন।');
  }
  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  logActivity(req.admin, 'delete', 'category', id, `ক্যাটাগরি মুছে ফেলা: ${existing.name}`);
  res.json({ ok: true, message: 'ক্যাটাগরি মুছে ফেলা হয়েছে।' });
});

adminRouter.get('/banners', (req, res) => {
  const rows = db.prepare('SELECT * FROM banners ORDER BY sort_order ASC, id ASC').all();
  res.json({ banners: rows.map(mapBanner) });
});

function validateBannerBody(body, imagePath, { requireImage }) {
  const title = requireText(body.title, 'ব্যানারের শিরোনাম', { min: 3, max: 150 });
  const subtitle = optionalText(body.subtitle, 'সাবটাইটেল', { max: 300 });
  const badge = optionalText(body.badge, 'ব্যাজ', { max: 60 });
  const ctaText = optionalText(body.cta_text, 'বাটনের লেখা', { max: 60 });
  const ctaLink = optionalText(body.cta_link, 'বাটনের লিংক', { max: 200 });
  if (ctaLink && !/^(#|\/|https?:\/\/)/.test(ctaLink)) {
    throw new HttpError(400, 'বাটনের লিংক # দিয়ে সেকশন, / দিয়ে পথ অথবা http(s) দিয়ে শুরু হতে হবে।');
  }
  const sortOrder = parseInteger(body.sort_order === undefined ? 0 : body.sort_order, 'ক্রমিক নম্বর', { min: 0, max: 1000000 });
  const active = body.active === undefined ? 1 : parseFlag(body.active);
  if (requireImage && !imagePath) throw new HttpError(400, 'ব্যানারের ছবি আপলোড বা নির্বাচন করুন।');
  return { title, subtitle, badge, ctaText, ctaLink, imagePath, sortOrder, active };
}

adminRouter.patch('/banners/reorder', (req, res) => {
  const ids = Array.isArray((req.body || {}).ids) ? req.body.ids.map(Number) : [];
  const rows = db.prepare('SELECT id FROM banners').all();
  const validIds = rows.map((row) => Number(row.id));
  if (ids.length !== validIds.length || new Set(ids).size !== ids.length || ids.some((id) => !validIds.includes(id))) {
    throw new HttpError(400, 'ব্যানার সাজানোর তথ্য সঠিক নয়। পেজ রিফ্রেশ করে আবার চেষ্টা করুন।');
  }
  db.exec('BEGIN IMMEDIATE');
  try {
    const update = db.prepare('UPDATE banners SET sort_order = ? WHERE id = ?');
    ids.forEach((id, index) => update.run(index + 1, id));
    db.exec('COMMIT');
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch { /* noop */ }
    throw error;
  }
  logActivity(req.admin, 'reorder', 'banner', '', `ব্যানারের ক্রম পরিবর্তন (${ids.length}টি)`);
  const updated = db.prepare('SELECT * FROM banners ORDER BY sort_order ASC, id ASC').all();
  res.json({ banners: updated.map(mapBanner), message: 'ব্যানারের ক্রম সংরক্ষণ করা হয়েছে।' });
});

adminRouter.patch('/banners/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM banners WHERE id = ?').get(id);
  if (!existing) throw new HttpError(404, 'ব্যানার খুঁজে পাওয়া যায়নি।');
  const body = req.body || {};
  if (body.active === undefined) throw new HttpError(400, 'সক্রিয় অবস্থা দিন।');
  const active = parseFlag(body.active);
  db.prepare('UPDATE banners SET active = ? WHERE id = ?').run(active, id);
  const row = db.prepare('SELECT * FROM banners WHERE id = ?').get(id);
  logActivity(req.admin, 'update', 'banner', id, `ব্যানার ${active ? 'সক্রিয়' : 'নিষ্ক্রিয়'}: ${existing.title}`);
  res.json({ banner: mapBanner(row), message: active ? 'ব্যানার সক্রিয় করা হয়েছে।' : 'ব্যানার নিষ্ক্রিয় করা হয়েছে।' });
});

adminRouter.post('/banners', uploadImage.single('image'), (req, res) => {
  const body = req.body || {};
  const filePath = uploadedPath(req.file);
  const fallback = isValidImagePath(body.image) ? body.image : '';
  const data = validateBannerBody(body, filePath || fallback, { requireImage: true });
  const result = db.prepare(`
    INSERT INTO banners (badge, title, subtitle, cta_text, cta_link, image, sort_order, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(data.badge, data.title, data.subtitle, data.ctaText, data.ctaLink, data.imagePath, data.sortOrder, data.active);
  const id = Number(result.lastInsertRowid);
  if (req.file) recordUploadedFile(req.file, req.admin);
  const row = db.prepare('SELECT * FROM banners WHERE id = ?').get(id);
  logActivity(req.admin, 'create', 'banner', id, `ব্যানার যোগ: ${data.title}`);
  res.status(201).json({ banner: mapBanner(row), message: 'ব্যানার যোগ করা হয়েছে।' });
});

adminRouter.put('/banners/:id', uploadImage.single('image'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM banners WHERE id = ?').get(id);
  if (!existing) throw new HttpError(404, 'ব্যানার খুঁজে পাওয়া যায়নি।');
  const body = req.body || {};
  const filePath = uploadedPath(req.file);
  let imagePath = existing.image;
  if (filePath) imagePath = filePath;
  else if (isValidImagePath(body.image)) imagePath = body.image;
  const data = validateBannerBody(body, imagePath, { requireImage: true });
  db.prepare(`
    UPDATE banners SET badge = ?, title = ?, subtitle = ?, cta_text = ?, cta_link = ?, image = ?, sort_order = ?, active = ?
    WHERE id = ?
  `).run(data.badge, data.title, data.subtitle, data.ctaText, data.ctaLink, data.imagePath, data.sortOrder, data.active, id);
  if (req.file) recordUploadedFile(req.file, req.admin);
  if (existing.image !== data.imagePath) removeUploadedFile(existing.image);
  const row = db.prepare('SELECT * FROM banners WHERE id = ?').get(id);
  logActivity(req.admin, 'update', 'banner', id, `ব্যানার আপডেট: ${data.title}`);
  res.json({ banner: mapBanner(row), message: 'ব্যানার আপডেট করা হয়েছে।' });
});

adminRouter.delete('/banners/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM banners WHERE id = ?').get(id);
  if (!existing) throw new HttpError(404, 'ব্যানার খুঁজে পাওয়া যায়নি।');
  db.prepare('DELETE FROM banners WHERE id = ?').run(id);
  removeUploadedFile(existing.image);
  logActivity(req.admin, 'delete', 'banner', id, `ব্যানার মুছে ফেলা: ${existing.title}`);
  res.json({ ok: true, message: 'ব্যানার মুছে ফেলা হয়েছে।' });
});

adminRouter.get('/reviews', (req, res) => {
  const rows = db.prepare('SELECT * FROM reviews ORDER BY sort_order ASC, id DESC').all();
  res.json({ reviews: rows.map(mapReview) });
});

function validateReviewBody(body, existing = null) {
  const name = requireText(body.name, 'কাস্টমারের নাম', { min: 2, max: 60 });
  const rating = parseInteger(body.rating, 'রেটিং', { min: 1, max: 5 });
  const text = requireText(body.text, 'রিভিউ', { min: 10, max: 800 });
  const productName = optionalText(body.product_name, 'পণ্যের নাম', { max: 120 });
  const sortOrder = body.sort_order === undefined
    ? (existing ? Number(existing.sort_order) : 0)
    : parseInteger(body.sort_order, 'ক্রমিক নম্বর', { min: 0, max: 1000000 });
  const active = body.active === undefined ? (existing ? Number(existing.active) : 1) : parseFlag(body.active);
  const featured = body.featured === undefined ? (existing ? Number(existing.featured) : 0) : parseFlag(body.featured);
  return { name, rating, text, productName, sortOrder, active, featured };
}

adminRouter.post('/reviews', uploadImage.single('photo'), (req, res) => {
  const body = req.body || {};
  const data = validateReviewBody(body);
  const pickedPhoto = isValidImagePath(body.photo) ? body.photo : '';
  const photo = uploadedPath(req.file) || pickedPhoto || '';
  const result = db.prepare(`
    INSERT INTO reviews (name, photo, rating, text, product_name, sort_order, active, featured)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(data.name, photo, data.rating, data.text, data.productName, data.sortOrder, data.active, data.featured);
  const id = Number(result.lastInsertRowid);
  if (req.file) recordUploadedFile(req.file, req.admin);
  const row = db.prepare('SELECT * FROM reviews WHERE id = ?').get(id);
  logActivity(req.admin, 'create', 'review', id, `রিভিউ যোগ: ${data.name} (${data.rating}★)`);
  res.status(201).json({ review: mapReview(row), message: 'রিভিউ যোগ করা হয়েছে।' });
});

adminRouter.put('/reviews/:id', uploadImage.single('photo'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM reviews WHERE id = ?').get(id);
  if (!existing) throw new HttpError(404, 'রিভিউ খুঁজে পাওয়া যায়নি।');
  const body = req.body || {};
  const data = validateReviewBody(body, existing);
  const filePath = uploadedPath(req.file);
  const pickedPhoto = isValidImagePath(body.photo) ? body.photo : '';
  let photo = existing.photo;
  if (filePath) photo = filePath;
  else if (pickedPhoto) photo = pickedPhoto;
  else if (body.remove_photo === '1') photo = '';
  db.prepare(`
    UPDATE reviews SET name = ?, photo = ?, rating = ?, text = ?, product_name = ?, sort_order = ?, active = ?, featured = ?
    WHERE id = ?
  `).run(data.name, photo, data.rating, data.text, data.productName, data.sortOrder, data.active, data.featured, id);
  if (req.file) recordUploadedFile(req.file, req.admin);
  if (existing.photo && existing.photo !== photo) removeUploadedFile(existing.photo);
  const row = db.prepare('SELECT * FROM reviews WHERE id = ?').get(id);
  logActivity(req.admin, 'update', 'review', id, `রিভিউ আপডেট: ${data.name}`);
  res.json({ review: mapReview(row), message: 'রিভিউ আপডেট করা হয়েছে।' });
});

adminRouter.patch('/reviews/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM reviews WHERE id = ?').get(id);
  if (!existing) throw new HttpError(404, 'রিভিউ খুঁজে পাওয়া যায়নি।');
  const body = req.body || {};
  const active = body.active === undefined ? Number(existing.active) : parseFlag(body.active);
  const featured = body.featured === undefined ? Number(existing.featured) : parseFlag(body.featured);
  db.prepare('UPDATE reviews SET active = ?, featured = ? WHERE id = ?').run(active, featured, id);
  const row = db.prepare('SELECT * FROM reviews WHERE id = ?').get(id);
  logActivity(req.admin, 'update', 'review', id, `${active ? 'রিভিউ অনুমোদন' : 'রিভিউ প্রত্যাখ্যান'}: ${existing.name}`);
  res.json({ review: mapReview(row), message: active ? 'রিভিউ অনুমোদন করা হয়েছে।' : 'রিভিউ প্রত্যাখ্যান করা হয়েছে।' });
});

adminRouter.delete('/reviews/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM reviews WHERE id = ?').get(id);
  if (!existing) throw new HttpError(404, 'রিভিউ খুঁজে পাওয়া যায়নি।');
  db.prepare('DELETE FROM reviews WHERE id = ?').run(id);
  removeUploadedFile(existing.photo);
  logActivity(req.admin, 'delete', 'review', id, `রিভিউ মুছে ফেলা: ${existing.name}`);
  res.json({ ok: true, message: 'রিভিউ মুছে ফেলা হয়েছে।' });
});

adminRouter.get('/orders', (req, res) => {
  res.json({ orders: fetchOrders() });
});

adminRouter.get('/orders/:id', (req, res) => {
  const id = Number(req.params.id);
  const order = fetchOrderById(id);
  if (!order) throw new HttpError(404, 'অর্ডার খুঁজে পাওয়া যায়নি।');
  res.json({ order });
});

adminRouter.patch('/orders/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = fetchOrderById(id);
  if (!existing) throw new HttpError(404, 'অর্ডার খুঁজে পাওয়া যায়নি।');
  const body = req.body || {};
  const newStatus = body.status === undefined ? existing.status : String(body.status);
  const newPaymentStatus = body.payment_status === undefined ? existing.paymentStatus : String(body.payment_status);
  const newInternalNote = body.internal_note === undefined
    ? existing.internalNote
    : optionalText(body.internal_note, 'অভ্যন্তরীণ নোট', { max: 1000 });
  if (!ORDER_STATUSES.includes(newStatus)) throw new HttpError(400, 'অর্ডার স্ট্যাটাস সঠিক নয়।');
  if (!PAYMENT_STATUSES.includes(newPaymentStatus)) throw new HttpError(400, 'পেমেন্ট স্ট্যাটাস সঠিক নয়।');

  db.exec('BEGIN IMMEDIATE');
  try {
    if (newStatus === 'cancelled' && existing.status !== 'cancelled') {
      const restore = db.prepare("UPDATE products SET stock = stock + ?, updated_at = datetime('now') WHERE id = ?");
      for (const item of existing.items) {
        if (item.productId) restore.run(item.qty, item.productId);
      }
    } else if (existing.status === 'cancelled' && newStatus !== 'cancelled') {
      const decrement = db.prepare("UPDATE products SET stock = stock - ?, updated_at = datetime('now') WHERE id = ? AND stock >= ?");
      for (const item of existing.items) {
        if (!item.productId) continue;
        const result = decrement.run(item.qty, item.productId, item.qty);
        if (Number(result.changes) !== 1) {
          throw new HttpError(409, `"${item.name}" এর যথেষ্ট স্টক নেই, তাই অর্ডারটি পুনরায় চালু করা যাচ্ছে না।`);
        }
      }
    }
    db.prepare("UPDATE orders SET status = ?, payment_status = ?, internal_note = ?, updated_at = datetime('now') WHERE id = ?")
      .run(newStatus, newPaymentStatus, newInternalNote, id);
    db.exec('COMMIT');
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch { /* noop */ }
    throw error;
  }

  const changes = [];
  if (newStatus !== existing.status) changes.push(`স্ট্যাটাস: ${existing.status} → ${newStatus}`);
  if (newPaymentStatus !== existing.paymentStatus) changes.push(`পেমেন্ট: ${existing.paymentStatus} → ${newPaymentStatus}`);
  if (newInternalNote !== existing.internalNote) changes.push('অভ্যন্তরীণ নোট আপডেট');
  logActivity(req.admin, 'update', 'order', id, `${existing.orderCode}${changes.length ? ' — ' + changes.join(', ') : ''}`);
  res.json({ order: fetchOrderById(id), message: 'অর্ডার আপডেট করা হয়েছে।' });
});

adminRouter.get('/customers', (req, res) => {
  const orders = fetchOrders();
  const grouped = new Map();
  for (const order of orders) {
    const key = String(order.phone || '').replace(/\D/g, '') || String(order.phone || '');
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(order);
  }
  const customers = [...grouped.entries()].map(([key, customerOrders]) => {
    const sorted = [...customerOrders].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const latest = sorted[0];
    return {
      key,
      name: latest.customerName,
      phone: latest.phone,
      email: '',
      address: latest.address,
      totalOrders: sorted.length,
      totalSpent: sorted.filter((order) => order.status !== 'cancelled').reduce((sum, order) => sum + order.total, 0),
      lastOrderAt: latest.createdAt,
      orders: sorted
    };
  }).sort((a, b) => String(b.lastOrderAt).localeCompare(String(a.lastOrderAt)));
  res.json({ customers, total: customers.length });
});

adminRouter.get('/custom-orders', (req, res) => {
  const rows = db.prepare('SELECT * FROM custom_orders ORDER BY id DESC').all();
  res.json({ customOrders: rows.map(mapCustomOrder) });
});

adminRouter.patch('/custom-orders/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM custom_orders WHERE id = ?').get(id);
  if (!existing) throw new HttpError(404, 'কাস্টম অর্ডার খুঁজে পাওয়া যায়নি।');
  const status = String((req.body || {}).status || '');
  if (!CUSTOM_STATUSES.includes(status)) {
    throw new HttpError(400, 'স্ট্যাটাস সঠিক নয়।');
  }
  db.prepare("UPDATE custom_orders SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, id);
  const row = db.prepare('SELECT * FROM custom_orders WHERE id = ?').get(id);
  logActivity(req.admin, 'update', 'custom_order', id, `${existing.request_code} — স্ট্যাটাস: ${existing.status} → ${status}`);
  res.json({ customOrder: mapCustomOrder(row), message: 'কাস্টম অর্ডার আপডেট করা হয়েছে।' });
});

adminRouter.delete('/custom-orders/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM custom_orders WHERE id = ?').get(id);
  if (!existing) throw new HttpError(404, 'কাস্টম অর্ডার খুঁজে পাওয়া যায়নি।');
  db.prepare('DELETE FROM custom_orders WHERE id = ?').run(id);
  removeUploadedFile(existing.reference_image);
  logActivity(req.admin, 'delete', 'custom_order', id, `কাস্টম অর্ডার মুছে ফেলা: ${existing.request_code}`);
  res.json({ ok: true, message: 'কাস্টম অর্ডার মুছে ফেলা হয়েছে।' });
});

adminRouter.get('/messages', (req, res) => {
  const rows = db.prepare('SELECT * FROM contact_messages ORDER BY is_read ASC, id DESC').all();
  res.json({ messages: rows.map(mapContactMessage) });
});

adminRouter.patch('/messages/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM contact_messages WHERE id = ?').get(id);
  if (!existing) throw new HttpError(404, 'মেসেজ খুঁজে পাওয়া যায়নি।');
  const isRead = parseFlag((req.body || {}).is_read);
  db.prepare('UPDATE contact_messages SET is_read = ? WHERE id = ?').run(isRead, id);
  const row = db.prepare('SELECT * FROM contact_messages WHERE id = ?').get(id);
  res.json({ message: mapContactMessage(row), notice: 'মেসেজ আপডেট করা হয়েছে।' });
});

adminRouter.delete('/messages/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM contact_messages WHERE id = ?').get(id);
  if (!existing) throw new HttpError(404, 'মেসেজ খুঁজে পাওয়া যায়নি।');
  db.prepare('DELETE FROM contact_messages WHERE id = ?').run(id);
  res.json({ ok: true, message: 'মেসেজ মুছে ফেলা হয়েছে।' });
});

function mapMediaRow(row) {
  return {
    id: Number(row.id),
    path: row.path,
    originalName: row.original_name,
    mime: row.mime,
    size: Number(row.size),
    width: Number(row.width),
    height: Number(row.height),
    source: row.source,
    isBuiltin: String(row.path).startsWith('/images/'),
    inUse: isImageInUse(row.path),
    createdAt: row.created_at
  };
}

adminRouter.get('/media', (req, res) => {
  syncMediaLibrary();
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'newest';
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 24));
  let rows = db.prepare('SELECT * FROM media_library').all();
  if (search) {
    rows = rows.filter((row) => `${row.path} ${row.original_name}`.toLowerCase().includes(search));
  }
  const sorters = {
    newest: (a, b) => String(b.created_at).localeCompare(String(a.created_at)) || Number(b.id) - Number(a.id),
    oldest: (a, b) => String(a.created_at).localeCompare(String(b.created_at)) || Number(a.id) - Number(b.id),
    name: (a, b) => String(a.original_name).localeCompare(String(b.original_name)),
    size: (a, b) => Number(b.size) - Number(a.size)
  };
  rows.sort(sorters[sort] || sorters.newest);
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, pages);
  const items = rows.slice((safePage - 1) * limit, safePage * limit).map(mapMediaRow);
  res.json({ items, total, page: safePage, pages, limit });
});

adminRouter.post('/media', uploadImage.fields([
  { name: 'files', maxCount: 8 },
  { name: 'file', maxCount: 8 }
]), (req, res) => {
  const files = [...(req.files?.files || []), ...(req.files?.file || [])];
  if (!files.length) throw new HttpError(400, 'কমপক্ষে একটি ছবি নির্বাচন করুন।');
  const media = files.map((file) => recordUploadedFile(file, req.admin));
  logActivity(req.admin, 'upload', 'media', '', `${media.length}টি ছবি আপলোড`);
  res.status(201).json({ media, message: `${media.length}টি ছবি মিডিয়া লাইব্রেরিতে যোগ করা হয়েছে।` });
});

adminRouter.delete('/media/:id', (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM media_library WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, 'ছবিটি খুঁজে পাওয়া যায়নি।');
  if (String(row.path).startsWith('/images/')) {
    throw new HttpError(400, 'সাইটের বিল্ট-ইন ছবি মিডিয়া লাইব্রেরি থেকে মোছা যায় না।');
  }
  if (isImageInUse(row.path)) {
    throw new HttpError(409, 'এই ছবিটি এখনো কোনো পণ্য, ব্যানার, রিভিউ বা সেটিংসে ব্যবহার হচ্ছে, তাই মোছা যাচ্ছে না।');
  }
  const deleted = deleteFileIfUnused(row.path);
  if (!deleted) throw new HttpError(500, 'ছবিটি মুছে ফেলা যায়নি। আবার চেষ্টা করুন।');
  logActivity(req.admin, 'delete', 'media', id, `ছবি মুছে ফেলা: ${row.original_name || row.path}`);
  res.json({ ok: true, message: 'ছবিটি মিডিয়া লাইব্রেরি থেকে মুছে ফেলা হয়েছে।' });
});

function normalizeJsonArraySetting(raw, label) {
  let value = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch {
      throw new HttpError(400, `${label} সঠিক ফরম্যাটে নেই।`);
    }
  }
  if (!Array.isArray(value)) throw new HttpError(400, `${label} একটি তালিকা হতে হবে।`);
  return value;
}

function validateHtmlLink(raw, label) {
  const link = optionalText(raw, label, { max: 200 });
  if (link && !/^(#|\/|https?:\/\/)/.test(link)) {
    throw new HttpError(400, `${label} # দিয়ে সেকশন, / দিয়ে পথ অথবা http(s) দিয়ে শুরু হতে হবে।`);
  }
  return link;
}

function validateSettingValue(key, value, { optionalImage = false } = {}) {
  const raw = value === undefined || value === null ? '' : String(value);
  switch (key) {
    case 'brand_name':
      return requireText(raw, 'ব্র্যান্ডের নাম', { min: 2, max: 80 });
    case 'brand_tagline':
      return optionalText(raw, 'ট্যাগলাইন', { max: 80 });
    case 'logo_image':
      if (!raw.trim()) return '';
      if (!isValidImagePath(raw.trim())) throw new HttpError(400, 'লোগো ছবির পথ সঠিক নয়।');
      return raw.trim();
    case 'currency':
      if (raw.trim() !== 'BDT') throw new HttpError(400, 'বর্তমানে শুধু BDT (বাংলাদেশি টাকা) সমর্থিত।');
      return 'BDT';
    case 'phone':
      return requireText(raw, 'ফোন নম্বর', { min: 6, max: 40 });
    case 'whatsapp': {
      const digits = raw.replace(/\D/g, '');
      if (digits && (digits.length < 10 || digits.length > 15)) {
        throw new HttpError(400, 'হোয়াটসঅ্যাপ নম্বর ১০–১৫ ডিজিটের হতে হবে (কান্ট্রি কোডসহ)।');
      }
      return digits;
    }
    case 'email': {
      const email = optionalText(raw, 'ইমেইল', { max: 120 });
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new HttpError(400, 'ইমেইল ঠিকানা সঠিক নয়।');
      }
      return email;
    }
    case 'address':
      return requireText(raw, 'ঠিকানা', { min: 2, max: 200 });
    case 'facebook':
    case 'instagram': {
      const link = optionalText(raw, 'সোশ্যাল লিংক', { max: 300 });
      if (link && !/^https?:\/\/\S+$/i.test(link)) {
        throw new HttpError(400, 'সোশ্যাল লিংক http:// বা https:// দিয়ে শুরু হতে হবে।');
      }
      return link;
    }
    case 'footer_description':
      return optionalText(raw, 'ফুটার বর্ণনা', { max: 500 });
    case 'delivery_fee':
      return String(parseInteger(raw === '' ? 0 : raw, 'ডেলিভারি ফি', { min: 0, max: 10000 }));
    case 'free_delivery_threshold':
      return String(parseInteger(raw === '' ? 0 : raw, 'ফ্রি ডেলিভারি সীমা', { min: 0, max: 1000000 }));
    case 'cod_enabled':
    case 'bkash_enabled':
    case 'nagad_enabled':
    case 'notify_on_order':
      return String(parseFlag(raw));
    case 'bkash_number':
    case 'nagad_number': {
      const digits = raw.replace(/\D/g, '');
      if (digits && (digits.length < 10 || digits.length > 15)) {
        throw new HttpError(400, 'পেমেন্ট নম্বর ১০–১৫ ডিজিটের হতে হবে।');
      }
      return raw.trim();
    }
    case 'notify_email': {
      const email = optionalText(raw, 'নোটিফিকেশন ইমেইল', { max: 120 });
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new HttpError(400, 'নোটিফিকেশন ইমেইল ঠিকানা সঠিক নয়।');
      }
      return email;
    }
    case 'notify_whatsapp': {
      const digits = raw.replace(/\D/g, '');
      if (digits && (digits.length < 10 || digits.length > 15)) {
        throw new HttpError(400, 'নোটিফিকেশন হোয়াটসঅ্যাপ নম্বর ১০–১৫ ডিজিটের হতে হবে।');
      }
      return digits;
    }
    case 'hero_image':
    case 'custom_image':
      if (!raw.trim()) throw new HttpError(400, `${key === 'hero_image' ? 'হিরো' : 'কাস্টম অর্ডার'} ছবি দিন।`);
      if (!isValidImagePath(raw.trim())) throw new HttpError(400, 'ছবির পথ সঠিক নয়।');
      return raw.trim();
    case 'hero_heading':
    case 'why_heading':
    case 'custom_heading':
    case 'about_heading':
    case 'contact_heading':
      return requireText(raw, 'শিরোনাম', { min: 3, max: 150 });
    case 'hero_heading_highlight':
      return optionalText(raw, 'হাইলাইট অংশ', { max: 100 });
    case 'hero_subtitle':
      return optionalText(raw, 'হিরো সাবটাইটেল', { max: 400 });
    case 'hero_cta_text':
    case 'hero_secondary_text':
    case 'custom_cta_text':
      return optionalText(raw, 'বাটনের লেখা', { max: 60 });
    case 'hero_cta_link':
    case 'hero_secondary_link':
      return validateHtmlLink(raw, 'বাটনের লিংক');
    case 'why_subtitle':
      return optionalText(raw, 'সেকশনের সাবটাইটেল', { max: 300 });
    case 'why_items': {
      const items = normalizeJsonArraySetting(raw, 'কেন বেছে নেবেন তালিকা');
      if (items.length < 1 || items.length > 8) throw new HttpError(400, 'কেন বেছে নেবেন তালিকায় ১–৮টি আইটেম রাখুন।');
      const normalized = items.map((item, index) => {
        if (!item || typeof item !== 'object') throw new HttpError(400, `${index + 1} নম্বর আইটেম সঠিক নয়।`);
        return {
          title: requireText(item.title, `${index + 1} নম্বর আইটেমের শিরোনাম`, { min: 2, max: 80 }),
          desc: requireText(item.desc, `${index + 1} নম্বর আইটেমের বর্ণনা`, { min: 5, max: 300 })
        };
      });
      return JSON.stringify(normalized);
    }
    case 'custom_description':
      return requireText(raw, 'কাস্টম অর্ডার বর্ণনা', { min: 10, max: 1000 });
    case 'custom_steps': {
      const steps = normalizeJsonArraySetting(raw, 'কাস্টম অর্ডার ধাপ');
      if (steps.length < 1 || steps.length > 6) throw new HttpError(400, 'কাস্টম অর্ডার ধাপে ১–৬টি ধাপ রাখুন।');
      const normalized = steps.map((step, index) => requireText(String(step ?? ''), `${index + 1} নম্বর ধাপ`, { min: 3, max: 200 }));
      return JSON.stringify(normalized);
    }
    case 'about_lead':
      return requireText(raw, 'আমাদের গল্পের সূচনা', { min: 5, max: 300 });
    case 'about_description':
      return requireText(raw, 'আমাদের গল্পের বিবরণ', { min: 10, max: 5000 });
    case 'about_images': {
      const images = normalizeJsonArraySetting(raw, 'আমাদের গল্পের ছবি');
      if (images.length > 8) throw new HttpError(400, 'আমাদের গল্পে সর্বোচ্চ ৮টি ছবি রাখা যাবে।');
      const normalized = images.map((item, index) => {
        if (!item || typeof item !== 'object') throw new HttpError(400, `${index + 1} নম্বর ছবি সঠিক নয়।`);
        const image = typeof item.image === 'string' ? item.image.trim() : '';
        if (!isValidImagePath(image)) throw new HttpError(400, `${index + 1} নম্বর ছবির পথ সঠিক নয়।`);
        return { image, caption: optionalText(item.caption, 'ছবির ক্যাপশন', { max: 120 }) };
      });
      return JSON.stringify(normalized);
    }
    case 'about_signature':
      return optionalText(raw, 'সিগনেচার লাইন', { max: 200 });
    case 'about_signature_name':
      return optionalText(raw, 'সিগনেচার নাম', { max: 120 });
    case 'contact_subtitle':
      return optionalText(raw, 'যোগাযোগ সেকশনের সাবটাইটেল', { max: 300 });
    default:
      return null;
  }
}

adminRouter.get('/settings', (req, res) => {
  res.json({ settings: getSettings() });
});

adminRouter.put('/settings', (req, res) => {
  const body = req.body || {};
  const keys = Object.keys(body);
  const before = getSettings();
  const updated = { ...before };
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(updated, key)) continue;
    const value = validateSettingValue(key, body[key]);
    if (value === null) continue;
    updated[key] = value;
  }
  if (updated.bkash_enabled === '1' && !updated.bkash_number.trim()) {
    throw new HttpError(400, 'বিকাশ চালু করতে বিকাশ নম্বর দিন।');
  }
  if (updated.nagad_enabled === '1' && !updated.nagad_number.trim()) {
    throw new HttpError(400, 'নগদ চালু করতে নগদ নম্বর দিন।');
  }
  if (updated.notify_on_order === '1') {
    if (!updated.notify_email.trim() && !updated.notify_whatsapp.trim() && !updated.email.trim()) {
      throw new HttpError(400, 'অর্ডার নোটিফিকেশন চালু করতে একটি ইমেইল বা হোয়াটসঅ্যাপ নম্বর দিন।');
    }
  }
  const changed = keys.filter((key) => Object.prototype.hasOwnProperty.call(updated, key) && updated[key] !== before[key]);
  const upsert = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  for (const key of changed) upsert.run(key, updated[key]);
  if (changed.length) logActivity(req.admin, 'update', 'settings', '', `সেটিংস আপডেট: ${changed.join(', ')}`);
  res.json({
    settings: getSettings(),
    publicSettings: getPublicSettings(),
    message: 'সেটিংস সংরক্ষণ করা হয়েছে।'
  });
});

adminRouter.get('/activity-logs', (req, res) => {
  const rows = db.prepare('SELECT * FROM admin_activity_logs ORDER BY id DESC LIMIT 1000').all();
  res.json({ logs: rows.map(mapActivityLog) });
});
