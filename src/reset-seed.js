import fs from 'node:fs';
import { DB_PATH, UPLOAD_DIR } from './config.js';

for (const suffix of ['', '-wal', '-shm']) {
  fs.rmSync(`${DB_PATH}${suffix}`, { force: true });
}
fs.rmSync(UPLOAD_DIR, { recursive: true, force: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const { db } = await import('./db.js');
db.close();
console.log('ডাটাবেজ রিসেট করে ডেমো ডেটা দিয়ে সিড করা হয়েছে।');
