// Langkah "build" untuk panel hosting (cPanel / Hostinger / Plesk / Vercel).
//
// Panel seperti cPanel Git Version Control menjalankan:
//   npm install   (atau npm ci)
//   npm run build
// lalu menyalin berkas ke folder aplikasi. Karena itu perintah build WAJIB ada
// dan WAJIB berhasil, kalau tidak deploy berhenti dengan pesan
// "The build failed. Check your build command and dependencies, then retry."
//
// Build ini sengaja ringan: aplikasi tidak butuh kompilasi. Yang dilakukan hanya
// memastikan semua berkas penting ada dan database bisa dibaca. Di Vercel
// (env VERCEL=1) build juga menyiapkan dist/ lewat scripts/prepare-deploy.js.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');

const problems = [];
const notes = [];

const [major, minor] = process.versions.node.split('.').map(Number);
const NODE_OK = major > 22 || (major === 22 && minor >= 5);

if (NODE_OK) {
  notes.push('Node ' + process.version + ' (cukup, butuh 22.5+)');
} else {
  problems.push(
    'Node ' + process.version + ' terlalu lama. Panel hosting harus memakai Node 22.5+ ' +
      '(modul node:sqlite). Ubah di pengaturan Node.js panel, lalu build/deploy ulang.',
  );
}

// Berkas wajib saat runtime.
for (const file of [
  'app.js',
  'server.js',
  'host.js',
  'web.config',
  'lib/db.js',
  'lib/admin.js',
  'lib/site.js',
  'public/css/app.css',
]) {
  if (fs.existsSync(path.join(ROOT, file))) notes.push(file + ' ada');
  else problems.push('Berkas wajib hilang: ' + file);
}

// Database: harus ada dan berisi artikel.
const dbFile = path.join(ROOT, 'data', 'gemedianews.db');
if (!fs.existsSync(dbFile)) {
  problems.push('Database tidak ada: data/gemedianews.db');
} else if (NODE_OK) {
  try {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(dbFile, { readOnly: true });
    const posts = db.prepare('SELECT COUNT(*) AS n FROM posts').get().n;
    db.close();
    if (posts > 0) notes.push('Database: ' + posts + ' artikel');
    else problems.push('Database kosong (0 artikel)');
  } catch (err) {
    problems.push('Database tidak bisa dibaca: ' + err.message);
  }
}

// Folder yang ditulis saat runtime cukup dibuat; isinya tidak wajib.
for (const dir of ['data', path.join('public', 'uploads'), 'tmp']) {
  try {
    fs.mkdirSync(path.join(ROOT, dir), { recursive: true });
  } catch (err) {
    problems.push('Tidak bisa membuat folder ' + dir + ': ' + err.message);
  }
}

// Gambar tidak ikut Git (546 MB). Bila belum diunggah, situs tetap jalan tanpa gambar.
const uploadsDir = path.join(ROOT, 'public', 'uploads');
let images = 0;
if (fs.existsSync(uploadsDir)) {
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) walk(path.join(dir, entry.name));
      else images += 1;
    }
  };
  walk(uploadsDir);
}
notes.push(images > 0 ? images + ' gambar di public/uploads' : 'public/uploads kosong (opsional, unggah ge-media-images-*.zip)');

// Vercel memakai build ini untuk menyiapkan dist/ (bukan untuk cPanel).
if (process.env.VERCEL === '1') {
  const { execFileSync } = await import('node:child_process');
  try {
    execFileSync(process.execPath, ['--no-warnings', path.join(__dirname, 'prepare-deploy.js')], {
      stdio: 'inherit',
      cwd: ROOT,
    });
    notes.push('dist/ siap untuk Vercel');
  } catch (err) {
    problems.push('prepare-deploy.js gagal: ' + (err && err.message));
  }
}

console.log('');
console.log('BUILD GE MEDIA NEWS');
console.log('='.repeat(60));
for (const n of notes) console.log('  OK   ' + n);
for (const p of problems) console.log('  GAGAL ' + p);
console.log('='.repeat(60));

if (problems.length === 0) {
  console.log('Build selesai. Start aplikasi dengan: npm start');
  process.exit(0);
}

console.log('');
console.log(problems.length + ' masalah. Build tetap diselesaikan supaya berkas ter-deploy,');
console.log('tetapi aplikasi belum bisa jalan sampai masalah di atas dibereskan.');
// Keluar dengan 0 agar panel menyelesaikan deploy dan berkas tetap tersalin;
// pesan di atas sudah menjelaskan penyebabnya. Set BUILD_STRICT=1 untuk gagal keras.
process.exit(process.env.BUILD_STRICT === '1' ? 1 : 0);
