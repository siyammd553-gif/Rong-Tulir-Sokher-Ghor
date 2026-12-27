import express from 'express';
import { db, getPublicSettings, getSettings } from '../db.js';
import {
  clearSessionCookie,
  createSession,
  destroySession,
  requireAdminApi,
  setSessionCookie,
  verifyCredentials
} from '../auth.js';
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

export const adminRouter = express.Router();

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

adminRouter.post('/login', rateLimit('admin-login', { windowMs: 15 * 60 * 1000, max: 10 }), (req, res) => {
  const body = req.body || {};
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!username || !password) {
    throw new HttpError(400, 'ইউজারনেম ও পাসওয়ার্ড দিন।');
  }
  if (!verifyCredentials(username, password)) {
    throw new HttpError(401, 'ইউজারনেম বা পাসওয়ার্ড সঠিক নয়।');
  }
  const { token } = createSession(username);
  setSessionCookie(req, res, token);
  res.json({ user: { username } });
});

adminRouter.post('/logout', (req, res) => {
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

function fetchProductById(id) {
  const row = db.prepare(`${PRODUCT_SELECT} WHERE p.id = ?`).get(id);
  return row ? mapProduct(row) : null;
}

function fetchOrderById(id) {
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!row) return null;
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC').all(id);
  return mapOrder(row, items);
}

adminRouter.get('/stats', (req, res) => {
  const orderStats = db.prepare(`
    SELECT
      COUNT(*) AS totalOrders,
      COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pendingOrders,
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

adminRouter.get('/products', (req, res) => {
  const rows = db.prepare(`${PRODUCT_SELECT} ORDER BY p.sort_order ASC, p.id DESC`).all();
  res.json({ products: rows.map(mapProduct) });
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
    throw new HttpError(400, 'পণ্যের একটি ছবি আপলোড করুন।');
  }
  return { name, categoryId, shortDesc, description, price, originalPrice, imagePath, stock, featured, active, sortOrder };
}

adminRouter.post('/products', uploadImage.single('image'), (req, res) => {
  const body = req.body || {};
  const filePath = uploadedPath(req.file);
  const fallback = isValidImagePath(body.image) ? body.image : '';
  const data = validateProductBody(body, filePath || fallback, { requireImage: true });
  const result = db.prepare(`
    INSERT INTO products (name, category_id, short_desc, description, price, original_price, image, stock, featured, active, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(data.name, data.categoryId, data.shortDesc, data.description, data.price, data.originalPrice, data.imagePath, data.stock, data.featured, data.active, data.sortOrder);
  res.status(201).json({ product: fetchProductById(Number(result.lastInsertRowid)), message: 'পণ্য যোগ করা হয়েছে।' });
});

adminRouter.put('/products/:id', uploadImage.single('image'), (req, res) => {
  const id = Number(req.params.id);
  const existing = fetchProductById(id);
  if (!existing) throw new HttpError(404, 'পণ্যটি খুঁজে পাওয়া যায়নি।');
  const body = req.body || {};
  const filePath = uploadedPath(req.file);
  let imagePath = existing.image;
  if (filePath) imagePath = filePath;
  else if (isValidImagePath(body.image)) imagePath = body.image;
  const data = validateProductBody(body, imagePath, { requireImage: true });
  db.prepare(`
    UPDATE products SET name = ?, category_id = ?, short_desc = ?, description = ?, price = ?, original_price = ?,
      image = ?, stock = ?, featured = ?, active = ?, sort_order = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(data.name, data.categoryId, data.shortDesc, data.description, data.price, data.originalPrice, data.imagePath, data.stock, data.featured, data.active, data.sortOrder, id);
  if (existing.image !== data.imagePath) removeUploadedFile(existing.image);
  res.json({ product: fetchProductById(id), message: 'পণ্য আপডেট করা হয়েছে।' });
});

adminRouter.delete('/products/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = fetchProductById(id);
  if (!existing) throw new HttpError(404, 'পণ্যটি খুঁজে পাওয়া যায়নি।');
  db.prepare('DELETE FROM products WHERE id = ?').run(id);
  removeUploadedFile(existing.image);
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
  const row = db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(result.lastInsertRowid));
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
  if (requireImage && !imagePath) throw new HttpError(400, 'ব্যানারের ছবি আপলোড করুন।');
  return { title, subtitle, badge, ctaText, ctaLink, imagePath, sortOrder, active };
}

adminRouter.post('/banners', uploadImage.single('image'), (req, res) => {
  const body = req.body || {};
  const filePath = uploadedPath(req.file);
  const fallback = isValidImagePath(body.image) ? body.image : '';
  const data = validateBannerBody(body, filePath || fallback, { requireImage: true });
  const result = db.prepare(`
    INSERT INTO banners (badge, title, subtitle, cta_text, cta_link, image, sort_order, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(data.badge, data.title, data.subtitle, data.ctaText, data.ctaLink, data.imagePath, data.sortOrder, data.active);
  const row = db.prepare('SELECT * FROM banners WHERE id = ?').get(Number(result.lastInsertRowid));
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
  if (existing.image !== data.imagePath) removeUploadedFile(existing.image);
  const row = db.prepare('SELECT * FROM banners WHERE id = ?').get(id);
  res.json({ banner: mapBanner(row), message: 'ব্যানার আপডেট করা হয়েছে।' });
});

adminRouter.delete('/banners/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM banners WHERE id = ?').get(id);
  if (!existing) throw new HttpError(404, 'ব্যানার খুঁজে পাওয়া যায়নি।');
  db.prepare('DELETE FROM banners WHERE id = ?').run(id);
  removeUploadedFile(existing.image);
  res.json({ ok: true, message: 'ব্যানার মুছে ফেলা হয়েছে।' });
});

adminRouter.get('/reviews', (req, res) => {
  const rows = db.prepare('SELECT * FROM reviews ORDER BY sort_order ASC, id DESC').all();
  res.json({ reviews: rows.map(mapReview) });
});

function validateReviewBody(body) {
  const name = requireText(body.name, 'কাস্টমারের নাম', { min: 2, max: 60 });
  const rating = parseInteger(body.rating, 'রেটিং', { min: 1, max: 5 });
  const text = requireText(body.text, 'রিভিউ', { min: 10, max: 800 });
  const productName = optionalText(body.product_name, 'পণ্যের নাম', { max: 120 });
  const sortOrder = parseInteger(body.sort_order === undefined ? 0 : body.sort_order, 'ক্রমিক নম্বর', { min: 0, max: 1000000 });
  const active = body.active === undefined ? 1 : parseFlag(body.active);
  return { name, rating, text, productName, sortOrder, active };
}

adminRouter.post('/reviews', uploadImage.single('photo'), (req, res) => {
  const body = req.body || {};
  const data = validateReviewBody(body);
  const photo = uploadedPath(req.file) || '';
  const result = db.prepare(`
    INSERT INTO reviews (name, photo, rating, text, product_name, sort_order, active)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(data.name, photo, data.rating, data.text, data.productName, data.sortOrder, data.active);
  const row = db.prepare('SELECT * FROM reviews WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ review: mapReview(row), message: 'রিভিউ যোগ করা হয়েছে।' });
});

adminRouter.put('/reviews/:id', uploadImage.single('photo'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM reviews WHERE id = ?').get(id);
  if (!existing) throw new HttpError(404, 'রিভিউ খুঁজে পাওয়া যায়নি।');
  const body = req.body || {};
  const data = validateReviewBody(body);
  const filePath = uploadedPath(req.file);
  let photo = existing.photo;
  if (filePath) photo = filePath;
  else if (body.remove_photo === '1') photo = '';
  db.prepare(`
    UPDATE reviews SET name = ?, photo = ?, rating = ?, text = ?, product_name = ?, sort_order = ?, active = ?
    WHERE id = ?
  `).run(data.name, photo, data.rating, data.text, data.productName, data.sortOrder, data.active, id);
  if (existing.photo && existing.photo !== photo) removeUploadedFile(existing.photo);
  const row = db.prepare('SELECT * FROM reviews WHERE id = ?').get(id);
  res.json({ review: mapReview(row), message: 'রিভিউ আপডেট করা হয়েছে।' });
});

adminRouter.delete('/reviews/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM reviews WHERE id = ?').get(id);
  if (!existing) throw new HttpError(404, 'রিভিউ খুঁজে পাওয়া যায়নি।');
  db.prepare('DELETE FROM reviews WHERE id = ?').run(id);
  removeUploadedFile(existing.photo);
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

const ORDER_STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];
const PAYMENT_STATUSES = ['pending', 'awaiting_verification', 'paid', 'refunded'];

adminRouter.patch('/orders/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = fetchOrderById(id);
  if (!existing) throw new HttpError(404, 'অর্ডার খুঁজে পাওয়া যায়নি।');
  const body = req.body || {};
  const newStatus = body.status === undefined ? existing.status : String(body.status);
  const newPaymentStatus = body.payment_status === undefined ? existing.paymentStatus : String(body.payment_status);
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
    db.prepare("UPDATE orders SET status = ?, payment_status = ?, updated_at = datetime('now') WHERE id = ?")
      .run(newStatus, newPaymentStatus, id);
    db.exec('COMMIT');
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch { /* noop */ }
    throw error;
  }

  res.json({ order: fetchOrderById(id), message: 'অর্ডার আপডেট করা হয়েছে।' });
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
  if (!['new', 'contacted', 'completed', 'cancelled'].includes(status)) {
    throw new HttpError(400, 'স্ট্যাটাস সঠিক নয়।');
  }
  db.prepare("UPDATE custom_orders SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, id);
  const row = db.prepare('SELECT * FROM custom_orders WHERE id = ?').get(id);
  res.json({ customOrder: mapCustomOrder(row), message: 'কাস্টম অর্ডার আপডেট করা হয়েছে।' });
});

adminRouter.delete('/custom-orders/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM custom_orders WHERE id = ?').get(id);
  if (!existing) throw new HttpError(404, 'কাস্টম অর্ডার খুঁজে পাওয়া যায়নি।');
  db.prepare('DELETE FROM custom_orders WHERE id = ?').run(id);
  removeUploadedFile(existing.reference_image);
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

adminRouter.get('/settings', (req, res) => {
  res.json({ settings: getSettings() });
});

function validateSettingValue(key, value) {
  const raw = value === undefined || value === null ? '' : String(value);
  switch (key) {
    case 'brand_name':
      return requireText(raw, 'ব্র্যান্ডের নাম', { min: 2, max: 80 });
    case 'brand_tagline':
      return optionalText(raw, 'ট্যাগলাইন', { max: 80 });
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
    case 'delivery_fee':
      return String(parseInteger(raw === '' ? 0 : raw, 'ডেলিভারি ফি', { min: 0, max: 10000 }));
    case 'free_delivery_threshold':
      return String(parseInteger(raw === '' ? 0 : raw, 'ফ্রি ডেলিভারি সীমা', { min: 0, max: 1000000 }));
    case 'bkash_enabled':
    case 'nagad_enabled':
      return String(parseFlag(raw));
    case 'bkash_number':
    case 'nagad_number': {
      const digits = raw.replace(/\D/g, '');
      if (digits && (digits.length < 10 || digits.length > 15)) {
        throw new HttpError(400, 'পেমেন্ট নম্বর ১০–১৫ ডিজিটের হতে হবে।');
      }
      return raw.trim();
    }
    default:
      return null;
  }
}

adminRouter.put('/settings', (req, res) => {
  const body = req.body || {};
  const keys = Object.keys(body);
  const updated = { ...getSettings() };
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
  const upsert = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  for (const key of Object.keys(updated)) {
    if (keys.includes(key)) upsert.run(key, updated[key]);
  }
  res.json({
    settings: getSettings(),
    publicSettings: getPublicSettings(),
    message: 'সেটিংস সংরক্ষণ করা হয়েছে।'
  });
});
