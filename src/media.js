import fs from 'node:fs';
import path from 'node:path';
import { PUBLIC_DIR, UPLOAD_DIR } from './config.js';
import { db } from './db.js';

function readUInt24LE(buffer, offset) {
  return buffer[offset] | (buffer[offset + 1] << 8) | (buffer[offset + 2] << 16);
}

function imageDimensions(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 10) return { width: 0, height: 0 };
  if (buffer.length >= 24 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }
  if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) {
    return { width: buffer.readUInt16LE(6), height: buffer.readUInt16LE(8) };
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buffer.length) {
      if (buffer[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = buffer[offset + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2;
        continue;
      }
      if (marker === 0xd9 || marker === 0xda) break;
      const length = buffer.readUInt16BE(offset + 2);
      if (length < 2) break;
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        return { width: buffer.readUInt16BE(offset + 7), height: buffer.readUInt16BE(offset + 5) };
      }
      offset += 2 + length;
    }
    return { width: 0, height: 0 };
  }
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
    const chunk = buffer.toString('ascii', 12, 16);
    if (chunk === 'VP8 ' && buffer.length >= 30) {
      return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff };
    }
    if (chunk === 'VP8L' && buffer.length >= 25) {
      const bits = buffer.readUInt32LE(21);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (chunk === 'VP8X' && buffer.length >= 30) {
      return { width: readUInt24LE(buffer, 24) + 1, height: readUInt24LE(buffer, 27) + 1 };
    }
  }
  return { width: 0, height: 0 };
}

function mimeFromExt(filename) {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  return 'application/octet-stream';
}

export function mediaFullPath(imagePath) {
  if (typeof imagePath !== 'string') return null;
  if (imagePath.startsWith('/images/')) {
    const full = path.join(PUBLIC_DIR, 'images', path.basename(imagePath));
    return fs.existsSync(full) ? full : null;
  }
  if (imagePath.startsWith('/uploads/')) {
    const full = path.join(UPLOAD_DIR, path.basename(imagePath));
    return fs.existsSync(full) ? full : null;
  }
  return null;
}

export function readImageMeta(imagePath, originalName = '') {
  const full = mediaFullPath(imagePath);
  const fallbackName = path.basename(imagePath || originalName || '');
  if (!full) return { originalName: originalName || fallbackName, mime: mimeFromExt(fallbackName), size: 0, width: 0, height: 0 };
  const stat = fs.statSync(full);
  let buffer = Buffer.alloc(0);
  try {
    const fd = fs.openSync(full, 'r');
    buffer = Buffer.alloc(Math.min(stat.size, 512 * 1024));
    fs.readSync(fd, buffer, 0, buffer.length, 0);
    fs.closeSync(fd);
  } catch {
    buffer = Buffer.alloc(0);
  }
  const { width, height } = imageDimensions(buffer);
  return {
    originalName: originalName || fallbackName,
    mime: mimeFromExt(full),
    size: stat.size,
    width,
    height
  };
}

const insertMedia = db.prepare(`
  INSERT INTO media_library (path, original_name, mime, size, width, height, source, uploaded_by)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(path) DO UPDATE SET
    mime = excluded.mime,
    size = excluded.size,
    width = excluded.width,
    height = excluded.height
`);

export function registerMedia(imagePath, { source = 'upload', originalName = '', uploadedBy = null } = {}) {
  const meta = readImageMeta(imagePath, originalName);
  insertMedia.run(
    imagePath, meta.originalName, meta.mime, meta.size, meta.width, meta.height,
    source, uploadedBy ? Number(uploadedBy) : null
  );
  return { path: imagePath, ...meta, source };
}

export function recordUploadedFile(file, admin = null) {
  if (!file) return null;
  const imagePath = `/uploads/${path.basename(file.filename)}`;
  return registerMedia(imagePath, {
    source: 'upload',
    originalName: file.originalname || path.basename(file.filename),
    uploadedBy: admin?.id || null
  });
}

export function syncMediaLibrary() {
  const imagesDir = path.join(PUBLIC_DIR, 'images');
  const seen = new Set();
  if (fs.existsSync(imagesDir)) {
    for (const entry of fs.readdirSync(imagesDir, { withFileTypes: true })) {
      if (!entry.isFile() || !/\.(jpe?g|png|webp|gif)$/i.test(entry.name)) continue;
      const imagePath = `/images/${entry.name}`;
      seen.add(imagePath);
      registerMedia(imagePath, { source: 'builtin', originalName: entry.name });
    }
  }
  if (fs.existsSync(UPLOAD_DIR)) {
    for (const entry of fs.readdirSync(UPLOAD_DIR, { withFileTypes: true })) {
      if (!entry.isFile() || !/\.(jpe?g|png|webp|gif)$/i.test(entry.name)) continue;
      const imagePath = `/uploads/${entry.name}`;
      seen.add(imagePath);
      registerMedia(imagePath, { source: 'upload', originalName: entry.name });
    }
  }
  for (const row of db.prepare('SELECT id, path FROM media_library').all()) {
    if (seen.has(row.path)) continue;
    const stillExists = row.path.startsWith('/images/') || row.path.startsWith('/uploads/')
      ? fs.existsSync(row.path.startsWith('/images/')
        ? path.join(PUBLIC_DIR, 'images', path.basename(row.path))
        : path.join(UPLOAD_DIR, path.basename(row.path)))
      : false;
    if (!stillExists) db.prepare('DELETE FROM media_library WHERE id = ?').run(row.id);
  }
}

export function isImageInUse(imagePath) {
  if (!imagePath) return false;
  const checks = [
    'SELECT 1 AS found FROM products WHERE image = ? LIMIT 1',
    'SELECT 1 AS found FROM product_images WHERE image = ? LIMIT 1',
    'SELECT 1 AS found FROM banners WHERE image = ? LIMIT 1',
    'SELECT 1 AS found FROM reviews WHERE photo = ? LIMIT 1',
    'SELECT 1 AS found FROM custom_orders WHERE reference_image = ? LIMIT 1',
    'SELECT 1 AS found FROM order_items WHERE image = ? LIMIT 1',
    "SELECT 1 AS found FROM settings WHERE key IN ('logo_image', 'hero_image', 'custom_image', 'about_images') AND value LIKE '%' || ? || '%' LIMIT 1"
  ];
  return checks.some((sql) => Boolean(db.prepare(sql).get(imagePath)));
}

export function deleteFileIfUnused(imagePath) {
  if (typeof imagePath !== 'string' || !imagePath.startsWith('/uploads/')) return false;
  if (isImageInUse(imagePath)) return false;
  const full = path.join(UPLOAD_DIR, path.basename(imagePath));
  if (!full.startsWith(UPLOAD_DIR)) return false;
  try {
    if (fs.existsSync(full)) fs.unlinkSync(full);
  } catch {
    console.warn('Could not remove uploaded file:', path.basename(imagePath));
    return false;
  }
  db.prepare('DELETE FROM media_library WHERE path = ?').run(imagePath);
  return true;
}

export function removeMediaRecordByPath(imagePath) {
  db.prepare('DELETE FROM media_library WHERE path = ?').run(imagePath);
}
