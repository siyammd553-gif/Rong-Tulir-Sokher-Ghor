import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { DB_PATH, ADMIN_GOOGLE_EMAIL, ADMIN_NAME } from './config.js';
import { hashPassword } from './password.js';

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;

  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    name_en TEXT NOT NULL DEFAULT '',
    slug TEXT NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
    short_desc TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    price INTEGER NOT NULL CHECK (price >= 0),
    original_price INTEGER,
    image TEXT NOT NULL DEFAULT '',
    stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
    featured INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS banners (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    badge TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    cta_text TEXT NOT NULL DEFAULT '',
    cta_link TEXT NOT NULL DEFAULT '',
    image TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    photo TEXT NOT NULL DEFAULT '',
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    text TEXT NOT NULL,
    product_name TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_code TEXT NOT NULL UNIQUE,
    customer_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    address TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    subtotal INTEGER NOT NULL,
    delivery_fee INTEGER NOT NULL DEFAULT 0,
    total INTEGER NOT NULL,
    payment_method TEXT NOT NULL DEFAULT 'cod',
    payment_number TEXT NOT NULL DEFAULT '',
    payment_trx TEXT NOT NULL DEFAULT '',
    payment_status TEXT NOT NULL DEFAULT 'pending',
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id INTEGER,
    name TEXT NOT NULL,
    price INTEGER NOT NULL,
    qty INTEGER NOT NULL,
    image TEXT NOT NULL DEFAULT '',
    line_total INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS custom_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    product_type TEXT NOT NULL,
    description TEXT NOT NULL,
    reference_image TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'new',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS contact_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    message TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS admin_users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin',
    active INTEGER NOT NULL DEFAULT 1,
    last_login_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS admin_activity_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    admin_id INTEGER,
    admin_name TEXT NOT NULL DEFAULT '',
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL DEFAULT '',
    entity_id TEXT NOT NULL DEFAULT '',
    details TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS media_library (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    path TEXT NOT NULL UNIQUE,
    original_name TEXT NOT NULL DEFAULT '',
    mime TEXT NOT NULL DEFAULT '',
    size INTEGER NOT NULL DEFAULT 0,
    width INTEGER NOT NULL DEFAULT 0,
    height INTEGER NOT NULL DEFAULT 0,
    source TEXT NOT NULL DEFAULT 'upload',
    uploaded_by INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS product_images (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    image TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    username TEXT NOT NULL DEFAULT '',
    admin_id INTEGER,
    email TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'admin',
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
  CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
  CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
  CREATE INDEX IF NOT EXISTS idx_product_images_product ON product_images(product_id);
  CREATE INDEX IF NOT EXISTS idx_activity_created ON admin_activity_logs(created_at);
`);

function hasColumn(table, column) {
  return db.prepare(`PRAGMA table_info(${table})`).all().some((row) => row.name === column);
}

function ensureColumn(table, column, definition) {
  if (!hasColumn(table, column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

ensureColumn('sessions', 'admin_id', 'INTEGER');
ensureColumn('sessions', 'email', "TEXT NOT NULL DEFAULT ''");
ensureColumn('sessions', 'role', "TEXT NOT NULL DEFAULT 'admin'");
ensureColumn('orders', 'internal_note', "TEXT NOT NULL DEFAULT ''");
ensureColumn('reviews', 'featured', 'INTEGER NOT NULL DEFAULT 0');


export const DEFAULT_SETTINGS = {
  brand_name: 'রং তুলির শখের ঘর',
  brand_tagline: 'Handmade with love',
  logo_image: '',
  currency: 'BDT',
  phone: '+880 1712-345678',
  whatsapp: '8801712345678',
  email: 'hello@rongtulirshokherghor.com',
  address: 'ঢাকা, বাংলাদেশ',
  facebook: 'https://facebook.com/rongtulirshokherghor',
  instagram: 'https://instagram.com/rongtulirshokherghor',
  delivery_fee: '60',
  free_delivery_threshold: '1500',
  cod_enabled: '1',
  bkash_enabled: '0',
  bkash_number: '',
  nagad_enabled: '0',
  nagad_number: '',
  notify_on_order: '1',
  notify_email: '',
  notify_whatsapp: '',
  footer_description: 'প্রতিটি হাতে তৈরি সৃষ্টিতে মিশে আছে ভালোবাসা, যত্ন আর গল্পের এক টুকরো ছোঁয়া। রং তুলির শখের ঘর আপনার অনুভূতিকে করে তুলবে আরও ব্যক্তিগত।',
  hero_heading: 'শখের রঙে রাঙিয়ে তুলুন আপনার প্রিয় মুহূর্ত',
  hero_heading_highlight: 'আপনার প্রিয় মুহূর্ত',
  hero_subtitle: 'হাতে আঁকা ক্যানভাস, হাতে তৈরি মগ, সুগন্ধি মোমবাতি আর কাস্টমাইজড গিফট — প্রতিটি সৃষ্টিতে মিশে আছে যত্ন আর ভালোবাসার এক টুকরো গল্প।',
  hero_image: '/images/hero-art.webp',
  hero_cta_text: 'আমাদের পণ্য দেখুন',
  hero_cta_link: '#products',
  hero_secondary_text: 'কাস্টমার রিভিউ',
  hero_secondary_link: '#reviews',
  why_heading: 'কেন বেছে নেবেন রং তুলির শখের ঘর?',
  why_subtitle: 'প্রতিটি পণ্যের পেছনে থাকে একজন শিল্পীর যত্ন, গল্প আর ভালোবাসা।',
  why_items: JSON.stringify([
    { title: 'সম্পূর্ণ হাতে তৈরি', desc: 'প্রতিটি পণ্য হাতে গড়া ও হাতে আঁকা, তাই আপনার পণ্যটি হবে একদম ইউনিক।' },
    { title: 'প্রিমিয়াম উপকরণ', desc: 'নিরাপদ, পরিবেশবান্ধব ও দীর্ঘস্থায়ী উপকরণে তৈরি প্রতিটি সৃষ্টি।' },
    { title: 'কাস্টমাইজড গিফট', desc: 'আপনার পছন্দ, গল্প ও অনুভূতি অনুযায়ী পণ্য সাজিয়ে নিন একদম নিজের মতো।' },
    { title: 'সারাদেশে ডেলিভারি', desc: 'যত্নশীল প্যাকেজিংয়ে সারাদেশে নিরাপদ ও দ্রুত হোম ডেলিভারি।' }
  ]),
  custom_heading: 'আপনার কল্পনা, আমাদের তুলির ছোঁয়া!',
  custom_description: 'কোনো বিশেষ উপহার, ডেকোর বা নিজের পছন্দের ডিজাইন দরকার? আপনার আইডিয়া, রেফারেন্স ছবি বা গল্প আমাদের জানান — আমরা হাতে তৈরি করে দেব আপনার কল্পনার একদম কাছাকাছি।',
  custom_image: '/images/custom-order.webp',
  custom_cta_text: 'কাস্টম অর্ডার করুন',
  custom_steps: JSON.stringify(['আপনার আইডিয়া বা রেফারেন্স ছবি শেয়ার করুন', 'আমাদের টিম ডিজাইন ও দাম কনফার্ম করবে', 'হাতে তৈরি হয়ে ভালোবাসা নিয়ে পৌঁছে যাবে আপনার কাছে']),
  about_heading: 'আমাদের গল্প',
  about_lead: 'শখ থেকে শুরু, ভালোবাসায় পূর্ণ — রং তুলির শখের ঘর।',
  about_description: 'রং তুলির শখের ঘর শুরু হয়েছিল একটি ছোট্ট শখ থেকে — রঙ, তুলি আর কাগজ নিয়ে। ধীরে ধীরে সেই শখ হয়ে ওঠে মানুষের অনুভূতি প্রকাশের এক সুন্দর মাধ্যম।\n\nআমরা বিশ্বাস করি, হাতে তৈরি প্রতিটি জিনিসের মধ্যে থাকে এক টুকরো আত্মা। তাই প্রতিটি পণ্য আমরা তৈরি করি যত্ন নিয়ে, ভালোবাসা দিয়ে আর একেবারে আপনার জন্য ব্যক্তিগত করে।',
  about_images: JSON.stringify([
    { image: '/images/about-studio.webp', caption: 'আমাদের ছোট্ট স্টুডিও' },
    { image: '/images/about-brushes.webp', caption: 'রঙ আর তুলির همراهি' },
    { image: '/images/about-packing.webp', caption: 'যত্নে প্যাকেজিং' },
    { image: '/images/about-gift.webp', caption: 'ভালোবাসা ভরা গিফট' }
  ]),
  about_signature: 'শখ থেকে শুরু, ভালোবাসায় পূর্ণ',
  about_signature_name: '— রং তুলির শখের ঘর পরিবার',
  contact_heading: 'আমাদের সাথে যোগাযোগ করুন',
  contact_subtitle: 'কোনো প্রশ্ন, কাস্টম অর্ডার বা পরামর্শ থাকলে নির্দ্বিধায় আমাদের জানান।'
};

export function seedDatabase() {
  const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    insertSetting.run(key, value);
  }

  const googleAdmin = db.prepare('SELECT id FROM admin_users WHERE lower(email) = ?').get(ADMIN_GOOGLE_EMAIL);
  if (!googleAdmin) {
    db.prepare('INSERT INTO admin_users (name, email, password_hash, role, active) VALUES (?, ?, ?, ?, 1)')
      .run(ADMIN_NAME, ADMIN_GOOGLE_EMAIL, hashPassword(crypto.randomBytes(32).toString('hex')), 'admin');
  } else {
    db.prepare("UPDATE admin_users SET active = 1, role = 'admin' WHERE id = ?").run(googleAdmin.id);
  }
  db.prepare('UPDATE admin_users SET active = 0 WHERE lower(email) != ?').run(ADMIN_GOOGLE_EMAIL);
  db.prepare('DELETE FROM sessions WHERE admin_id IS NULL OR admin_id IN (SELECT id FROM admin_users WHERE active = 0)').run();
  db.prepare("UPDATE custom_orders SET status = 'rejected' WHERE status = 'cancelled'").run();

  const insertCategory = db.prepare('INSERT OR IGNORE INTO categories (name, name_en, slug, sort_order, active) VALUES (?, ?, ?, ?, 1)');
  const categories = [
    ['হাতে আঁকা', 'Hand-painted', 'hand-painted', 1],
    ['হাতে তৈরি', 'Handmade', 'handmade', 2],
    ['কাস্টমাইজড গিফট', 'Customized Gifts', 'customized-gifts', 3],
    ['হোম ডেকোর', 'Home Decor', 'home-decor', 4],
    ['আর্টিস্টিক অ্যাক্সেসরিজ', 'Artistic Accessories', 'artistic-accessories', 5]
  ];
  for (const category of categories) insertCategory.run(...category);
  const categoryIds = {};
  for (const row of db.prepare('SELECT id, slug FROM categories').all()) categoryIds[row.slug] = row.id;

  const productCount = db.prepare('SELECT COUNT(*) AS count FROM products').get().count;
  if (Number(productCount) > 0) {
    seedProductImages();
    seedFeaturedReviews();
    return;
  }

  const insertProduct = db.prepare(`
    INSERT INTO products (name, category_id, short_desc, description, price, original_price, image, stock, featured, active, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  const products = [
    [
      'অ্যাবস্ট্রাক্ট ফ্লুইড আর্ট ক্যানভাস', 'hand-painted',
      'হাতে ঢালা রঙের অনন্য ফ্লুইড আর্ট — প্রতিটি ক্যানভাস একদম ইউনিক।',
      'প্রতিটি ক্যানভাসে রঙ ঢালা হয় হাতে, তাই কোনো দুটি কখনোই এক নয়। রঙের প্রবাহে তৈরি এই আর্ট পিসটি আপনার ঘরের দেয়ালে আনবে এক টুকরো গ্যালারি আবহ।\n\nউপকরণ: প্রিমিয়াম অ্যাক্রিলিক পেইন্ট, কটন ক্যানভাস (১২×১২ ইঞ্চি) ও প্রোটেকটিভ গ্লস ফিনিশ।\n\nযত্ন: সরাসরি রোদ ও পানি থেকে দূরে রাখুন। শুকনো নরম কাপড়ে ধুলা মুছুন।',
      2850, 3500, '/images/product-fluid-art.webp', 5, 1, 1
    ],
    [
      'হাতে তৈরি সিরামিক মগ সেট', 'handmade',
      'মাটির স্বাদে হাতে গড়া মগ — সকালের চায়ে ছোট্ট শিল্প।',
      'হাতে গড়া ও হাতে গ্লেজ করা সিরামিক মগের সেট। প্রতিটি মগের ছোট ছোট ভিন্নতা একে করে তোলে ব্যক্তিগত ও জীবন্ত।\n\nসেটে আছে: ২টি মগ (প্রতিটি প্রায় ৩০০ মি.লি.)।\n\nউপকরণ: ফুড-গ্রেড সিরামিক ও নন-টক্সিক গ্লেজ। মাইক্রোওয়েভ ও ডিশওয়াশার নিরাপদ।',
      1250, 1550, '/images/product-mugs.webp', 8, 1, 2
    ],
    [
      'চাঁদের আলো পেন্ডেন্ট নেকলেস', 'artistic-accessories',
      'হাতে পেইন্ট করা চাঁদের পেন্ডেন্ট — রোজকার লুকেই এক টুকরো আর্ট।',
      'চাঁদের আকৃতির পেন্ডেন্টে হাতে আঁকা হয়েছে নীলচে ও সোনালি টাচ। হালকা চেইন ও আরামদায়ক ফিনিশিং এতে করে তোলে প্রতিদিনের পারফেক্ট অ্যাক্সেসরি।\n\nউপকরণ: অ্যালার্জি-মুক্ত গোল্ড-টোন অ্যালয়, রেজিন পেইন্ট ও স্টেইনলেস স্টিল চেইন।\n\nসাথে থাকছে সুন্দর গিফট পাউচ।',
      950, 1200, '/images/product-necklace.webp', 12, 1, 3
    ],
    [
      'পার্সোনালাইজড গিফট বক্স', 'customized-gifts',
      'নাম, তারিখ বা ছোট্ট নোট — আপনার গল্পে সাজানো কাস্টম গিফট বক্স।',
      'প্রিয় মানুষের জন্য সাজিয়ে নিন একদম পার্সোনালাইজড গিফট বক্স। নাম, বিশেষ তারিখ, ছোট্ট হাতে লেখা নোট কিংবা পছন্দের রঙ—সবকিছুই আপনার ইচ্ছেমতো সাজানো হবে।\n\nবক্সে থাকছে: হাতে সাজানো গিফট আইটেম, কাস্টম কার্ড ও সুন্দর র‍্যাপিং।\n\nঅর্ডারের পর আমাদের টিম আপনার সাথে হোয়াটসঅ্যাপে ডিজাইন কনফার্ম করবে।',
      1450, 1800, '/images/product-gift-box.webp', 10, 1, 4
    ],
    [
      'হাতে ঢালা সুগন্ধি মোমবাতি', 'handmade',
      'সয়া ওয়াক্সে হাতে ঢালা মোমবাতি, হালকা ফুলের সুবাসে ভরা।',
      'প্রাকৃতিক সয়া ওয়াক্স ও কটন উইক দিয়ে হাতে ঢালা এই মোমবাতিটি ঘরে ছড়িয়ে দেবে উষ্ণ, শান্ত আবহ। হালকা ফুল ও ভ্যানিলার মিশেলে সুবাসটি কখনোই ভারী লাগবে না।\n\nউপকরণ: সয়া ওয়াক্স, ফুড-গ্রেড ফ্রেগরেন্স অয়েল, কটন উইক।\n\nবার্ন টাইম: প্রায় ৩০–৩৫ ঘণ্টা। জারটি পুনরায় ব্যবহারযোগ্য।',
      690, 850, '/images/product-candle.webp', 15, 1, 5
    ],
    [
      'মিনিমাল হাতে আঁকা সেরামিক ভাস', 'hand-painted',
      'শান্ত রঙে হাতে আঁকা সেরামিক ভাস — ঘর বা টেবিলের কোণে নিখুঁত ছোঁয়া।',
      'হাতে আঁকা সূক্ষ্ম মিনিমাল প্যাটার্নে সাজানো সেরামিক ভাস। শুকনো ফুল, পাম্পাস বা একা রেখেও এটি ঘরের কোণে আনে শিল্পের ছোঁয়া।\n\nউপকরণ: হাতে গড়া সিরামিক, ম্যাট গ্লেজ ও আন্ডারগ্লেজ হ্যান্ড পেইন্টিং।\n\nউচ্চতা: প্রায় ৯ ইঞ্চি।',
      1680, 2100, '/images/product-vase.webp', 6, 1, 6
    ],
    [
      'নীলচে গ্লেজ সিরামিক বাটি সেট', 'home-decor',
      'হাতে গড়া নীলচে গ্লেজের বাটি সেট — ডাইনিং টেবিলের এলিগ্যান্ট সংযোজন।',
      'হাতে গড়া চারটি বাটি ও দুটি প্লেটের সেট, নীলচে গ্লেজে ঢাকা। খাবার পরিবেশন বা টেবিল সাজাতে দুটোতেই মানানসই।\n\nসেটে আছে: ৪টি বাটি ও ২টি ডিনার প্লেট।\n\nউপকরণ: ফুড-গ্রেড সিরামিক, মাইক্রোওয়েভ ও ডিশওয়াশার নিরাপদ।',
      1890, 2350, '/images/product-bowls.webp', 4, 1, 7
    ],
    [
      'ল্যাভেন্ডার হ্যান্ডমেড সোপ', 'handmade',
      'ল্যাভেন্ডার ও নারিকেল তেলে তৈরি ত্বকের জন্য কোমল হ্যান্ডমেড সোপ।',
      'কোল্ড-প্রসেস পদ্ধতিতে হাতে তৈরি প্রাকৃতিক সাবান। ল্যাভেন্ডার ইসেনশিয়াল অয়েল ও নারিকেল তেলের মিশ্রণ ত্বককে রাখে নরম ও সতেজ।\n\nউপকরণ: কোল্ড-প্রসেস সাবান বেস, নারিকেল তেল, ল্যাভেন্ডার ইসেনশিয়াল অয়েল, শুকনো ল্যাভেন্ডার ফ্লাওয়ার।\n\nওজন: প্রায় ১০০ গ্রাম।',
      420, 520, '/images/product-soap.webp', 20, 1, 8
    ],
    [
      'বোহো ম্যাক্রামে ওয়াল ডেকোর', 'home-decor',
      'হাতে বাঁধা ম্যাক্রামে ওয়াল হ্যাঙ্গিং — ঘরে আনুন উষ্ণ বোহো আবহ।',
      'প্রাকৃতিক তুলার সুতা দিয়ে হাতে বাঁধা ম্যাক্রামে ওয়াল হ্যাঙ্গিং। কাঠের ডোয়েল ও সফট ক্রিম রঙের নাটকীয় নকশা ঘরের দেয়ালে যোগ করবে উষ্ণ বোহো ছোঁয়া।\n\nউপকরণ: ১০০% ন্যাচারাল কটন কর্ড ও কাঠের ডোয়েল।\n\nমাপ: প্রায় ২৪×১০ ইঞ্চি (ডোয়েলসহ)।',
      2250, 2700, '/images/product-macrame.webp', 0, 0, 9
    ]
  ];

  products.forEach((product, index) => {
    const [name, slug, shortDesc, description, price, originalPrice, image, stock, featured, sortOrder] = product;
    insertProduct.run(
      name, categoryIds[slug], shortDesc, description, price, originalPrice, image, stock, featured, sortOrder ?? index + 1
    );
  });

  const insertBanner = db.prepare(`
    INSERT INTO banners (badge, title, subtitle, cta_text, cta_link, image, sort_order, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `);
  insertBanner.run(
    'Handmade with Love',
    'শখের ছোঁয়ায় তৈরি প্রতিটি সৃষ্টি',
    'রঙ, তুলি আর কল্পনার মিশেলে হাতে তৈরি প্রতিটি পণ্যে থাকুক আপনার নিজস্বতার ছোঁয়া।',
    'পণ্য দেখুন', '#products', '/images/banner-brushes.webp', 1
  );
  insertBanner.run(
    '100% Hand-painted',
    'হাতে আঁকা, ভালোবাসায় গড়া',
    'প্রতিটি রেখায়, প্রতিটি রঙে মিশে আছে যত্ন আর ভালোবাসার একটুকরো গল্প।',
    'আমাদের গল্প জানুন', '#about', '/images/banner-pottery.webp', 2
  );
  insertBanner.run(
    'Customized Gifts',
    'আপনার প্রিয়জনের জন্য ইউনিক Handmade Gift',
    'কাস্টমাইজড গিফটে বোঝান আপনার অনুভূতি, একদম নিজের মতো করে।',
    'কাস্টম অর্ডার করুন', '#custom-order', '/images/banner-gift.webp', 3
  );

  const insertReview = db.prepare(`
    INSERT INTO reviews (name, photo, rating, text, product_name, sort_order, active)
    VALUES (?, '', ?, ?, ?, ?, 1)
  `);
  const reviews = [
    ['নুসরাত জাহান', 5, 'অর্ডার করা ফ্লুইড আর্ট ক্যানভাসটা ছবির চেয়েও সুন্দর! প্যাকেজিংও ছিল খুব যত্নশীল। ঘরের দেয়ালে এখন এটাই সবচেয়ে প্রিয় জিনিস।', 'অ্যাবস্ট্রাক্ট ফ্লুইড আর্ট ক্যানভাস', 1],
    ['তানভীর আহমেদ', 5, 'বউয়ের জন্মদিনে কাস্টমাইজড গিফট বক্স নিয়েছিলাম। ওর পছন্দমতো সব সাজিয়ে দেওয়া হয়েছিল, চোখে পানি চলে এসেছিল ওর! ধন্যবাদ পুরো টিমকে।', 'পার্সোনালাইজড গিফট বক্স', 2],
    ['সাদিয়া আফরিন', 4, 'হাতে তৈরি মগ সেটটা দেখতে যেমন সুন্দর, ব্যবহারেও তেমন আরামদায়ক। একটু দেরিতে পেয়েছি, তবে যোগাযোগ ছিল খুব ভালো।', 'হাতে তৈরি সিরামিক মগ সেট', 3],
    ['মেহেদী হাসান', 5, 'কাস্টম অর্ডারে নিজের ডিজাইন পাঠিয়েছিলাম। হুবহু সেভাবেই তৈরি করে দিয়েছেন, আর মান নিয়ে কোনো কম্প্রোমাইজ নেই। আবারও অর্ডার করব।', 'কাস্টম অর্ডার — হাতে আঁকা ভাস', 4],
    ['ফারহানা রহমান', 5, 'ল্যাভেন্ডার মোমবাতির সুবাসটা এতটাই মিষ্টি আর রিল্যাক্সিং! রাতে জ্বালালে পুরো ঘর সুন্দর গন্ধে ভরে যায়।', 'হাতে ঢালা সুগন্ধি মোমবাতি', 5]
  ];
  for (const review of reviews) insertReview.run(...review);
  seedProductImages();
  seedFeaturedReviews();
}

function seedProductImages() {
  const products = db.prepare('SELECT id, image FROM products').all();
  const hasImages = db.prepare('SELECT COUNT(*) AS count FROM product_images WHERE product_id = ?');
  const insertImage = db.prepare('INSERT INTO product_images (product_id, image, sort_order) VALUES (?, ?, 0)');
  for (const product of products) {
    if (product.image && Number(hasImages.get(product.id).count) === 0) {
      insertImage.run(product.id, product.image);
    }
  }
}

function seedFeaturedReviews() {
  const featured = db.prepare('SELECT COUNT(*) AS count FROM reviews WHERE featured = 1').get().count;
  if (Number(featured) === 0) {
    db.prepare('UPDATE reviews SET featured = 1 WHERE id IN (SELECT id FROM reviews ORDER BY sort_order ASC, id ASC LIMIT 2)').run();
  }
}

seedDatabase();

export function getSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const map = { ...DEFAULT_SETTINGS };
  for (const row of rows) map[row.key] = row.value;
  return map;
}

function parseSettingJson(value, fallback) {
  try {
    const parsed = JSON.parse(value);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export function getPublicSettings() {
  const s = getSettings();
  const bkashReady = s.bkash_enabled === '1' && s.bkash_number.trim().length > 0;
  const nagadReady = s.nagad_enabled === '1' && s.nagad_number.trim().length > 0;
  const codEnabled = s.cod_enabled !== '0';
  return {
    brandName: s.brand_name,
    brandTagline: s.brand_tagline,
    logo: s.logo_image || '',
    phone: s.phone,
    whatsapp: s.whatsapp.replace(/\D/g, ''),
    email: s.email,
    address: s.address,
    facebook: s.facebook,
    instagram: s.instagram,
    footerDescription: s.footer_description,
    deliveryFee: Number(s.delivery_fee) || 0,
    freeDeliveryThreshold: Number(s.free_delivery_threshold) || 0,
    payments: {
      cod: codEnabled,
      bkash: bkashReady ? { enabled: true, number: s.bkash_number } : { enabled: false, number: '' },
      nagad: nagadReady ? { enabled: true, number: s.nagad_number } : { enabled: false, number: '' }
    },
    homepage: {
      hero: {
        heading: s.hero_heading,
        headingHighlight: s.hero_heading_highlight,
        subtitle: s.hero_subtitle,
        image: s.hero_image,
        ctaText: s.hero_cta_text,
        ctaLink: s.hero_cta_link,
        secondaryText: s.hero_secondary_text,
        secondaryLink: s.hero_secondary_link
      },
      why: {
        heading: s.why_heading,
        subtitle: s.why_subtitle,
        items: parseSettingJson(s.why_items, [])
      },
      custom: {
        heading: s.custom_heading,
        description: s.custom_description,
        image: s.custom_image,
        ctaText: s.custom_cta_text,
        steps: parseSettingJson(s.custom_steps, [])
      },
      about: {
        heading: s.about_heading,
        lead: s.about_lead,
        description: s.about_description,
        images: parseSettingJson(s.about_images, []),
        signature: s.about_signature,
        signatureName: s.about_signature_name
      },
      contact: {
        heading: s.contact_heading,
        subtitle: s.contact_subtitle
      }
    }
  };
}
