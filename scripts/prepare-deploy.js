// Menyiapkan direktori keluaran untuk deploy (Vercel).
// Hasil: dist/public (aset statis) dan dist/data (database SQLite).
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const OUT_PUBLIC = path.join(DIST, 'public');
const OUT_DATA = path.join(DIST, 'data');

function rmrf(target) {
  if (fs.existsSync(target)) fs.rmSync(target, { recursive: true, force: true });
}

function copyDir(from, to) {
  // Folder opsional (mis. public/uploads tidak ikut di Git) tidak boleh
  // menggagalkan build — cukup dilewati.
  if (!from || !fs.existsSync(from)) return 0;
  fs.mkdirSync(to, { recursive: true });
  let count = 0;
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) {
      count += copyDir(src, dst);
    } else {
      fs.copyFileSync(src, dst);
      count += 1;
    }
  }
  return count;
}

rmrf(DIST);
fs.mkdirSync(OUT_PUBLIC, { recursive: true });
fs.mkdirSync(OUT_DATA, { recursive: true });

// Aset non-gambar
for (const folder of ['css', 'js', 'img']) {
  const n = copyDir(path.join(ROOT, 'public', folder), path.join(OUT_PUBLIC, folder));
  console.log(folder.padEnd(6) + ': ' + n + ' berkas');
}

// Berkas di akar public (favicon.ico, robots.txt, dan sejenisnya)
let rootFiles = 0;
for (const entry of fs.readdirSync(path.join(ROOT, 'public'), { withFileTypes: true })) {
  if (!entry.isFile()) continue;
  fs.copyFileSync(path.join(ROOT, 'public', entry.name), path.join(OUT_PUBLIC, entry.name));
  rootFiles += 1;
}
if (rootFiles) console.log('akar   : ' + rootFiles + ' berkas');

// Gambar: pakai versi teroptimasi bila tersedia, jika tidak salin apa adanya.
const optimized = path.join(ROOT, 'build', 'uploads');
const originalUploads = path.join(ROOT, 'public', 'uploads');
const uploadsSource = fs.existsSync(optimized) ? optimized : originalUploads;
const uploaded = copyDir(uploadsSource, path.join(OUT_PUBLIC, 'uploads'));
// Folder uploads selalu dibuat agar rute /uploads/ tidak error saat folder kosong.
fs.mkdirSync(path.join(OUT_PUBLIC, 'uploads'), { recursive: true });
console.log('uploads: ' + uploaded + ' berkas (' + (fs.existsSync(uploadsSource) ? path.relative(ROOT, uploadsSource) : 'folder tidak ada, dilewati') + ')');

// Sinkronkan gambar hasil unggahan panel admin ke build/uploads bila ada.
const adminUploads = path.join(ROOT, 'public', 'uploads');
const optimizedDir = path.join(ROOT, 'build', 'uploads');
if (fs.existsSync(optimizedDir) && fs.existsSync(adminUploads)) {
  let synced = 0;
  function syncDir(from, to) {
    for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
      const src = path.join(from, entry.name);
      const dst = path.join(to, entry.name);
      if (entry.isDirectory()) {
        fs.mkdirSync(dst, { recursive: true });
        syncDir(src, dst);
      } else if (!fs.existsSync(dst)) {
        fs.copyFileSync(src, dst);
        synced += 1;
      }
    }
  }
  syncDir(adminUploads, optimizedDir);
  if (synced) console.log('sinkron unggahan baru: ' + synced + ' berkas');
}

// Manifest gambar: dipakai fungsi serverless untuk mengetahui gambar mana yang ada.
const manifest = [];
function collectUploads(baseDir, prefix) {
  if (!baseDir || !fs.existsSync(baseDir)) return;
  for (const entry of fs.readdirSync(baseDir, { withFileTypes: true })) {
    const full = path.join(baseDir, entry.name);
    const rel = prefix ? prefix + '/' + entry.name : entry.name;
    if (entry.isDirectory()) collectUploads(full, rel);
    else manifest.push(rel);
  }
}
/** Ukuran gambar (w×h) untuk meta og:image. */
import { readImageSize } from '../lib/images.js';

const sizes = {};
function collectSizes(baseDir, prefix) {
  if (!baseDir || !fs.existsSync(baseDir)) return;
  for (const entry of fs.readdirSync(baseDir, { withFileTypes: true })) {
    const full = path.join(baseDir, entry.name);
    const rel = prefix ? prefix + '/' + entry.name : entry.name;
    if (entry.isDirectory()) {
      collectSizes(full, rel);
      continue;
    }
    const ext = path.extname(entry.name).toLowerCase();
    if (!['.jpg', '.jpeg', '.png', '.gif', '.webp'].includes(ext)) continue;
    try {
      const fd = fs.openSync(full, 'r');
      const head = Buffer.alloc(4096);
      const read = fs.readSync(fd, head, 0, head.length, 0);
      fs.closeSync(fd);
      const dim = readImageSize(head.subarray(0, read));
      if (dim) sizes[rel] = [dim.width, dim.height];
    } catch {
      /* abaikan berkas yang tidak terbaca */
    }
  }
}
collectSizes(uploadsSource, '');
fs.writeFileSync(path.join(OUT_DATA, 'uploads-sizes.json'), JSON.stringify(sizes));

collectUploads(uploadsSource, '');
fs.writeFileSync(path.join(OUT_DATA, 'uploads-manifest.json'), JSON.stringify(manifest));
console.log('manifest  : ' + manifest.length + ' gambar (' + Object.keys(sizes).length + ' dengan ukuran)');

// Database: salin setelah WAL di-checkpoint agar satu berkas sudah lengkap.
const dbSource = path.join(ROOT, 'data', 'gemedianews.db');
if (!fs.existsSync(dbSource)) {
  console.error('Database tidak ditemukan: ' + dbSource);
  process.exit(1);
}
const dbTarget = path.join(OUT_DATA, 'gemedianews.db');
fs.copyFileSync(dbSource, dbTarget);

const { DatabaseSync } = await import('node:sqlite');
const copy = new DatabaseSync(dbTarget);
copy.exec('PRAGMA wal_checkpoint(TRUNCATE);');
copy.close();

// Pastikan salinan berisi data yang utuh.
const verify = new DatabaseSync(dbTarget, { readOnly: true });
const posts = verify.prepare('SELECT COUNT(*) AS n FROM posts').get().n;
verify.close();
console.log('database: ' + posts + ' artikel');

// Halaman statis yang dijadikan seed (tidak wajib ada saat runtime)
const seed = path.join(ROOT, 'data', 'seed');
if (fs.existsSync(seed)) copyDir(seed, path.join(OUT_DATA, 'seed'));

function dirSize(dir) {
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    total += entry.isDirectory() ? dirSize(p) : fs.statSync(p).size;
  }
  return total;
}

const mb = (n) => (n / 1048576).toFixed(1) + ' MB';
console.log('');
console.log('dist/public : ' + mb(dirSize(OUT_PUBLIC)));
console.log('dist/data   : ' + mb(dirSize(OUT_DATA)));
console.log('Siap dideploy.');
