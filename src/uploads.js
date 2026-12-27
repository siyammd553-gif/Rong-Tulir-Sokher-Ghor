import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { UPLOAD_DIR } from './config.js';
import { HttpError } from './utils.js';
import { deleteFileIfUnused } from './media.js';

const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif'
};

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = MIME_TO_EXT[file.mimetype] || '.img';
    cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`);
  }
});

export const uploadImage = multer({
  storage,
  limits: { fileSize: MAX_IMAGE_BYTES, files: 8, fields: 60 },
  fileFilter: (req, file, cb) => {
    if (!MIME_TO_EXT[file.mimetype]) {
      return cb(new HttpError(400, 'শুধু JPG, PNG, WEBP বা GIF ছবি আপলোড করা যাবে।'));
    }
    cb(null, true);
  }
});

export function uploadedPath(file) {
  if (!file) return null;
  return `/uploads/${path.basename(file.filename)}`;
}

export function removeUploadedFile(imagePath) {
  if (typeof imagePath !== 'string' || !imagePath.startsWith('/uploads/')) return;
  deleteFileIfUnused(imagePath);
}
