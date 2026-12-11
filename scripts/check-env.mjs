// Periksa kesiapan hosting sebelum aplikasi dijalankan.
// Cara pakai: node scripts/check-env.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');

let failed = 0;
const ok = (label, detail) => console.log('  OK   ' + label + (detail ? ' — ' + detail : ''));
const bad = (label, detail) => {
  failed += 1;
  console.log('  GAGAL ' + label + (detail ? ' — ' + detail : ''));
};

console.log('Pemeriksaan lingkungan GE Media News\n');

const version = process.versions.node;
const [major, minor] = version.split('.').map(Number);
if (major > 22 || (major === 22 && minor >= 5)) {
  ok('Node.js', 'v' + version);
} else {
  bad('Node.js', 'v' + version + ' — butuh 22.5 atau lebih baru (modul node:sqlite)');
}

let sqlite = null;
try {
  sqlite = await import('node:sqlite');
  ok('Modul node:sqlite', typeof sqlite.DatabaseSync === 'function' ? 'tersedia' : 'tidak lengkap');
} catch (err) {
  bad('Modul node:sqlite', err.code || err.message);
}

const dbFile = path.join(ROOT, 'data', 'gemedianews.db');
if (fs.existsSync(dbFile)) {
  const size = (fs.statSync(dbFile).size / 1048576).toFixed(1);
  ok('Database', 'data/gemedianews.db (' + size + ' MB)');
} else {
  bad('Database', 'data/gemedianews.db tidak ditemukan');
}

if (sqlite && sqlite.DatabaseSync && fs.existsSync(dbFile)) {
  try {
    const db = new sqlite.DatabaseSync(dbFile, { readOnly: true });
    const posts = db.prepare('SELECT COUNT(*) AS n FROM posts').get();
    const users = db.prepare('SELECT COUNT(*) AS n FROM users').get();
    db.close();
    ok('Isi database', posts.n + ' artikel, ' + users.n + ' pengguna');
  } catch (err) {
    bad('Baca database', err.message);
  }
}

for (const dir of ['data', path.join('public', 'uploads')]) {
  const target = path.join(ROOT, dir);
  try {
    fs.mkdirSync(target, { recursive: true });
    const probe = path.join(target, '.probe-' + Date.now());
    fs.writeFileSync(probe, 'ok');
    fs.unlinkSync(probe);
    ok('Hak tulis ' + dir, 'bisa ditulis');
  } catch (err) {
    bad('Hak tulis ' + dir, err.code + ' — jalankan chmod 775 pada folder ini');
  }
}

const uploadsDir = path.join(ROOT, 'public', 'uploads');
if (fs.existsSync(uploadsDir)) {
  let count = 0;
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) walk(path.join(dir, entry.name));
      else count += 1;
    }
  };
  walk(uploadsDir);
  if (count > 0) ok('Gambar', count + ' berkas di public/uploads');
  else bad('Gambar', 'public/uploads kosong — unggah isi ge-media-images.zip');
}

console.log('');
if (failed === 0) {
  console.log('Siap dijalankan. Perintah start: node --no-warnings server.js');
} else {
  console.log(failed + ' masalah perlu dibereskan sebelum aplikasi jalan.');
  process.exit(1);
}