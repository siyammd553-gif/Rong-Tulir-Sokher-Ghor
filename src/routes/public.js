import express from 'express';
import { db, getPublicSettings, getSettings } from '../db.js';
import {
  HttpError,
  makeCode,
  optionalText,
  parseInteger,
  parsePhone,
  rateLimit,
  requireText
} from '../utils.js';
import { PRODUCT_SELECT, mapBanner, mapCategory, mapProduct, mapReview } from '../mappers.js';
import { uploadImage, uploadedPath } from '../uploads.js';
import { recordUploadedFile } from '../media.js';

export const publicRouter = express.Router();

publicRouter.get('/health', (req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

publicRouter.get('/site', (req, res) => {
  res.json({ settings: getPublicSettings() });
});

publicRouter.get('/categories', (req, res) => {
  const rows = db.prepare('SELECT * FROM categories WHERE active = 1 ORDER BY sort_order ASC, id ASC').all();
  res.json({ categories: rows.map(mapCategory) });
});

publicRouter.get('/products', (req, res) => {
  const slug = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  let rows;
  if (slug && slug !== 'all') {
    rows = db.prepare(`${PRODUCT_SELECT} WHERE p.active = 1 AND c.slug = ? ORDER BY p.featured DESC, p.sort_order ASC, p.id ASC`).all(slug);
  } else {
    rows = db.prepare(`${PRODUCT_SELECT} WHERE p.active = 1 ORDER BY p.featured DESC, p.sort_order ASC, p.id ASC`).all();
  }
  res.json({ products: rows.map(mapProduct) });
});

publicRouter.get('/products/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'পণ্যের আইডি সঠিক নয়।');
  const row = db.prepare(`${PRODUCT_SELECT} WHERE p.id = ? AND p.active = 1`).get(id);
  if (!row) throw new HttpError(404, 'পণ্যটি খুঁজে পাওয়া যায়নি।');
  res.json({ product: mapProduct(row) });
});

publicRouter.get('/banners', (req, res) => {
  const rows = db.prepare('SELECT * FROM banners WHERE active = 1 ORDER BY sort_order ASC, id ASC').all();
  res.json({ banners: rows.map(mapBanner) });
});

publicRouter.get('/reviews', (req, res) => {
  const rows = db.prepare('SELECT * FROM reviews WHERE active = 1 ORDER BY featured DESC, sort_order ASC, id DESC').all();
  res.json({ reviews: rows.map(mapReview) });
});

publicRouter.post('/orders', rateLimit('orders', { windowMs: 10 * 60 * 1000, max: 30 }), (req, res) => {
  const body = req.body || {};
  const name = requireText(body.name, 'নাম', { min: 2, max: 80 });
  const phone = parsePhone(body.phone, 'ফোন নম্বর');
  const address = requireText(body.address, 'সম্পূর্ণ ডেলিভারি ঠিকানা', { min: 10, max: 400 });
  const note = optionalText(body.note, 'অর্ডার নোট', { max: 500 });

  if (!Array.isArray(body.items) || body.items.length === 0) {
    throw new HttpError(400, 'আপনার কার্ট খালি। আগে কিছু পণ্য যোগ করুন।');
  }
  if (body.items.length > 30) {
    throw new HttpError(400, 'কার্টে অনেক বেশি ধরনের পণ্য রয়েছে।');
  }

  const merged = new Map();
  for (const item of body.items) {
    const id = Number(item?.id);
    const qty = Number(item?.qty);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'কার্টে একটি পণ্যের আইডি সঠিক নয়।');
    if (!Number.isInteger(qty) || qty < 1 || qty > 20) throw new HttpError(400, 'পণ্যের পরিমাণ ১ থেকে ২০ এর মধ্যে দিন।');
    merged.set(id, (merged.get(id) || 0) + qty);
  }
  for (const [id, qty] of merged) {
    if (qty > 20) throw new HttpError(400, 'একটি পণ্যের সর্বোচ্চ ২০টি অর্ডার করা যাবে।');
  }

  const rawMethod = typeof body.payment_method === 'string' ? body.payment_method.trim() : 'cod';
  if (!['cod', 'bkash', 'nagad'].includes(rawMethod)) {
    throw new HttpError(400, 'পেমেন্ট পদ্ধতি সঠিক নয়।');
  }
  const settings = getSettings();
  const publicSettings = getPublicSettings();
  if (rawMethod === 'cod' && !publicSettings.payments.cod) {
    throw new HttpError(400, 'ক্যাশ অন ডেলিভারি এই মুহূর্তে বন্ধ আছে।');
  }

  let paymentNumber = '';
  let paymentTrx = '';
  let paymentStatus = 'pending';
  if (rawMethod === 'bkash' || rawMethod === 'nagad') {
    const enabled = settings[`${rawMethod}_enabled`] === '1' && settings[`${rawMethod}_number`].trim().length > 0;
    if (!enabled) {
      throw new HttpError(400, `${rawMethod === 'bkash' ? 'বিকাশ' : 'নগদ'} এই মুহূর্তে চালু নেই।`);
    }
    paymentNumber = parsePhone(body.payment_number, 'পেমেন্ট করার নম্বর');
    paymentTrx = requireText(body.payment_trx, 'ট্রানজেকশন আইডি', { min: 4, max: 60 });
    paymentStatus = 'awaiting_verification';
  }

  let orderId;
  let orderCode;
  let lines;
  let subtotal;
  let deliveryFee;
  let total;

  db.exec('BEGIN IMMEDIATE');
  try {
    const productStmt = db.prepare('SELECT id, name, price, stock, active, image FROM products WHERE id = ?');
    lines = [];
    subtotal = 0;

    for (const [id, qty] of merged) {
      const product = productStmt.get(id);
      if (!product || Number(product.active) !== 1) {
        throw new HttpError(400, 'কার্টের একটি পণ্য এখন আর পাওয়া যাচ্ছে না। কার্ট আপডেট করে আবার চেষ্টা করুন।');
      }
      if (Number(product.stock) < qty) {
        const available = Number(product.stock);
        throw new HttpError(409, available > 0
          ? `"${product.name}" এর যথেষ্ট স্টক নেই (উপলব্ধ: ${available}টি)।`
          : `"${product.name}" এখন স্টকে নেই।`);
      }
      const lineTotal = Number(product.price) * qty;
      subtotal += lineTotal;
      lines.push({
        productId: Number(product.id),
        name: product.name,
        price: Number(product.price),
        qty,
        image: product.image,
        lineTotal
      });
    }

    const threshold = Number(settings.free_delivery_threshold) || 0;
    deliveryFee = threshold > 0 && subtotal >= threshold ? 0 : (Number(settings.delivery_fee) || 0);
    total = subtotal + deliveryFee;

    const decrement = db.prepare("UPDATE products SET stock = stock - ?, updated_at = datetime('now') WHERE id = ? AND stock >= ?");
    for (const line of lines) {
      const result = decrement.run(line.qty, line.productId, line.qty);
      if (Number(result.changes) !== 1) {
        throw new HttpError(409, `"${line.name}" এর স্টক শেষ হয়ে গেছে। কার্ট আপডেট করুন।`);
      }
    }

    const codeExists = db.prepare('SELECT 1 FROM orders WHERE order_code = ?');
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const candidate = makeCode('RT');
      if (!codeExists.get(candidate)) {
        orderCode = candidate;
        break;
      }
    }
    if (!orderCode) throw new HttpError(500, 'অর্ডার নম্বর তৈরি করা যায়নি। আবার চেষ্টা করুন।');

    const orderResult = db.prepare(`
      INSERT INTO orders (order_code, customer_name, phone, address, note, subtotal, delivery_fee, total, payment_method, payment_number, payment_trx, payment_status, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
    `).run(orderCode, name, phone, address, note, subtotal, deliveryFee, total, rawMethod, paymentNumber, paymentTrx, paymentStatus);
    orderId = Number(orderResult.lastInsertRowid);

    const insertItem = db.prepare(`
      INSERT INTO order_items (order_id, product_id, name, price, qty, image, line_total)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const line of lines) {
      insertItem.run(orderId, line.productId, line.name, line.price, line.qty, line.image, line.lineTotal);
    }

    db.exec('COMMIT');
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch { /* noop */ }
    throw error;
  }

  res.status(201).json({
    order: {
      id: orderId,
      orderCode,
      customerName: name,
      phone,
      address,
      note,
      subtotal,
      deliveryFee,
      total,
      paymentMethod: rawMethod,
      paymentNumber,
      paymentTrx,
      paymentStatus,
      status: 'pending',
      items: lines
    },
    whatsapp: publicSettings.whatsapp
  });
});

publicRouter.post(
  '/custom-orders',
  rateLimit('custom-orders', { windowMs: 10 * 60 * 1000, max: 15 }),
  uploadImage.single('reference'),
  (req, res) => {
    const body = req.body || {};
    const name = requireText(body.name, 'নাম', { min: 2, max: 80 });
    const phone = parsePhone(body.phone, 'ফোন নম্বর');
    const productType = requireText(body.product_type, 'পণ্যের ধরন', { min: 2, max: 100 });
    const description = requireText(body.description, 'ডিজাইনের বিবরণ', { min: 10, max: 1500 });
    const referenceImage = uploadedPath(req.file) || '';
    if (req.file) recordUploadedFile(req.file, null);

    const exists = db.prepare('SELECT 1 FROM custom_orders WHERE request_code = ?');
    let requestCode = null;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const candidate = makeCode('CO');
      if (!exists.get(candidate)) {
        requestCode = candidate;
        break;
      }
    }
    if (!requestCode) throw new HttpError(500, 'রিকোয়েস্ট নম্বর তৈরি করা যায়নি।');

    db.prepare(`
      INSERT INTO custom_orders (request_code, name, phone, product_type, description, reference_image, status)
      VALUES (?, ?, ?, ?, ?, ?, 'new')
    `).run(requestCode, name, phone, productType, description, referenceImage);

    res.status(201).json({
      requestCode,
      message: 'আপনার কাস্টম অর্ডার রিকোয়েস্ট আমরা পেয়েছি। শীঘ্রই আপনার সাথে যোগাযোগ করব।',
      whatsapp: getPublicSettings().whatsapp
    });
  }
);

publicRouter.post('/reviews', rateLimit('reviews', { windowMs: 60 * 60 * 1000, max: 10 }), (req, res) => {
  const body = req.body || {};
  const name = requireText(body.name, 'নাম', { min: 2, max: 60 });
  const text = requireText(body.text, 'রিভিউ', { min: 10, max: 800 });
  const rating = parseInteger(body.rating, 'রেটিং', { min: 1, max: 5 });
  const productName = optionalText(body.product_name, 'পণ্যের নাম', { max: 120 });

  db.prepare(`
    INSERT INTO reviews (name, photo, rating, text, product_name, sort_order, active)
    VALUES (?, '', ?, ?, ?, 0, 0)
  `).run(name, rating, text, productName);

  res.status(201).json({
    message: 'ধন্যবাদ! আপনার রিভিউ আমাদের কাছে পৌঁছেছে। যাচাইয়ের পর এটি ওয়েবসাইটে প্রকাশ করা হবে।'
  });
});

publicRouter.post('/contact', rateLimit('contact', { windowMs: 60 * 60 * 1000, max: 10 }), (req, res) => {
  const body = req.body || {};
  const name = requireText(body.name, 'নাম', { min: 2, max: 80 });
  const phone = parsePhone(body.phone, 'ফোন নম্বর');
  const message = requireText(body.message, 'বার্তা', { min: 5, max: 1000 });

  db.prepare('INSERT INTO contact_messages (name, phone, message) VALUES (?, ?, ?)').run(name, phone, message);
  res.status(201).json({ message: 'আপনার বার্তা পেয়েছি। আমরা শীঘ্রই যোগাযোগ করব।' });
});
