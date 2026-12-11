// Diagnosa "502 Bad Gateway": memeriksa semua syarat agar aplikasi bisa hidup.
// Cara pakai, dari folder aplikasi di hosting:
//   node scripts/check-hosting.mjs
// Semua baris harus "OK". Baris "GAGAL" menunjukkan penyebab 502.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const rows = [];
const add = (label, pass, detail) => rows.push([label, pass, detail]);

/* 1. Versi Node */
const [major, minor] = process.versions.node.split('.').map(Number);
const nodeOk = major > 22 || (major === 22 && minor >= 5);
add(
  'Versi Node',
  nodeOk,
  process.version + (nodeOk ? '' : ' — WAJIB 22.5+. Versi lama = 502 Bad Gateway'),
);

/* 2. Modul node:sqlite */
let sqliteOk = false;
try {
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(':memory:');
  db.close();
  sqliteOk = true;
} catch (err) {
  /* dilaporkan di bawah */
}
add('Modul node:sqlite', sqliteOk, sqliteOk ? 'tersedia' : 'TIDAK ADA — naikkan versi Node ke 22.5+');

/* 3. Berkas aplikasi */
for (const file of ['server.js', 'app.js', 'lib/db.js', 'public/css/app.css']) {
  add('Berkas ' + file, fs.existsSync(path.join(ROOT, file)), path.join(ROOT, file));
}

/* 4. Database */
const dbFile = process.env.GE_DB || path.join(ROOT, 'data', 'gemedianews.db');
const dbExists = fs.existsSync(dbFile);
add('Database', dbExists, dbExists ? dbFile : dbFile + ' — tidak ditemukan, unggah folder data/');

if (dbExists && sqliteOk) {
  try {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(dbFile, { readOnly: true });
    const posts = db.prepare("SELECT COUNT(*) AS n FROM posts WHERE status = 'publish'").get().n;
    db.close();
    add('Isi database', posts > 0, posts + ' artikel terbit');
  } catch (err) {
    add('Isi database', false, 'GAGAL dibaca: ' + err.message);
  }
}

/* 5. Izin tulis */
const dataDir = path.join(ROOT, 'data');
const uploadsDir = path.join(ROOT, 'public', 'uploads');
try {
  fs.accessSync(dataDir, fs.constants.W_OK);
  add('Folder data bisa ditulis', true, dataDir);
} catch {
  add('Folder data bisa ditulis', false, dataDir + ' — set izin 755/775');
}
try {
  fs.accessSync(uploadsDir, fs.constants.W_OK);
  add('Folder uploads bisa ditulis', true, uploadsDir);
} catch {
  add('Folder uploads bisa ditulis', false, uploadsDir + ' — set izin 755/775');
}

/* 6. Bisa mendengarkan port */
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const listenOk = await new Promise((resolve) => {
  const srv = net.createServer();
  const done = (ok, why) => {
    try {
      srv.close();
    } catch {
      /* abaikan */
    }
    resolve([ok, why]);
  };
  srv.once('error', (err) => done(false, err.code + ': ' + err.message));
  srv.once('listening', () => done(true, 'port ' + PORT + ' bebas dipakai'));
  srv.listen(PORT, HOST);
});
add('Port bisa dipakai', listenOk[0], listenOk[0] ? listenOk[1] : listenOk[1] + ' — ganti PORT atau hentikan proses lama');

/* 7. Informasi lingkungan */
add('HOST yang dipakai', true, HOST + (process.env.HOST ? ' (dari env)' : ' (bawaan)'));
add('PORT yang dipakai', true, String(PORT) + (process.env.PORT ? ' (dari env)' : ' (bawaan)'));
add('Folder kerja', true, process.cwd());
add('Platform', true, os.platform() + ' ' + os.arch() + ', PID ' + process.pid);
add(
  'Batasan memori',
  true,
  Math.round(os.totalmem() / 1048576) + ' MB total, ' + Math.round(os.freemem() / 1048576) + ' MB bebas',
);

/* Tampilan */
const failed = rows.filter((r) => !r[1]).length;
console.log('');
console.log('PEMERIKSAAN HOSTING — GE Media News');
console.log('='.repeat(64));
for (const [label, pass, detail] of rows) {
  console.log((pass ? '  OK    ' : '  GAGAL ') + label.padEnd(26) + detail);
}
console.log('='.repeat(64));
console.log(failed ? failed + ' hal perlu diperbaiki.' : 'Semua lolos. Aplikasi siap jalan.');

if (failed) {
  console.log('');
  console.log('Penyebab 502 Bad Gateway paling sering:');
  console.log('  1. Node di bawah 22.5  -> naikkan versi Node di panel hosting.');
  console.log('  2. HOST diisi 127.0.0.1 di container -> hapus env HOST (bawaan 0.0.0.0).');
  console.log('  3. PORT salah          -> samakan dengan port yang diminta hosting.');
  console.log('  4. Aplikasi mati saat start -> lihat stderr.log / passenger.log.');
}
process.exit(failed ? 1 : 0);
