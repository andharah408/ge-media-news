// Cadangkan database lama (bukan hapus permanen) agar bisa mulai dari schema bersih.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = path.join(root, 'data', 'gemedianews.db');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
for (const suffix of ['', '-wal', '-shm']) {
  const file = base + suffix;
  if (fs.existsSync(file)) {
    const dest = base + '.bak-' + stamp + suffix;
    fs.renameSync(file, dest);
    console.log('cadangan:', path.relative(root, dest));
  }
}
console.log('Database siap dibuat awal. Selesai.');
