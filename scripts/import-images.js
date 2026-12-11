// Unduh semua gambar artikel ke public/uploads/import/...
// Pakai: node --no-warnings scripts/import-images.js [--concurrency 6] [--limit N]
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import db from '../lib/db.js';

const SITE = 'https://gemedianews.com';
const UPLOAD_ROOT = path.join(process.cwd(), 'public', 'uploads', 'import');

const argv = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = argv.indexOf('--' + name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};

const CONCURRENCY = Math.max(1, Number(opt('concurrency', '6')) || 6);
const LIMIT = Number(opt('limit', '0')) || 0;

function remoteFor(localPath) {
  const rel = String(localPath).replace(/^\/uploads\/import\//, '');
  return SITE + '/wp-content/uploads/' + rel;
}

async function download(localPath) {
  const rel = String(localPath).replace(/^\/uploads\/import\//, '');
  const dest = path.join(UPLOAD_ROOT, rel);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 1024) return 'skip';

  await fsp.mkdir(path.dirname(dest), { recursive: true });
  const url = remoteFor(localPath);

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; GEMediaImporter/1.0)',
          Referer: SITE + '/',
        },
      });
      if (!res.ok) {
        if (res.status >= 400 && res.status < 500) {
          console.warn('  hilang: ' + url + ' (HTTP ' + res.status + ')');
          return 'gone';
        }
        throw new Error('HTTP ' + res.status);
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 512) throw new Error('file terlalu kecil');
      await fsp.writeFile(dest, buf);
      return 'ok';
    } catch (err) {
      if (attempt === 3) {
        console.warn('  gagal: ' + url + ' (' + err.message + ')');
        return 'fail';
      }
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }
  return 'fail';
}

async function main() {
  const rows = db
    .prepare("SELECT image FROM posts WHERE image IS NOT NULL AND image <> '' GROUP BY image ORDER BY MAX(published_at) DESC")
    .all()
    .map((r) => r.image);
  const queue = LIMIT ? rows.slice(0, LIMIT) : rows;
  console.log('Gambar unik: ' + rows.length + (LIMIT ? ' (diproses ' + queue.length + ')' : ''));

  let done = 0;
  let ok = 0;
  let skip = 0;
  let fail = 0;
  let gone = 0;
  let index = 0;

  async function worker() {
    while (index < queue.length) {
      const current = queue[index];
      index += 1;
      const result = await download(current);
      done += 1;
      if (result === 'ok') ok += 1;
      else if (result === 'skip') skip += 1;
      else if (result === 'gone') gone += 1;
      else fail += 1;
      if (done % 50 === 0) {
        console.log('  ' + done + '/' + queue.length + ' (baru ' + ok + ', ada ' + skip + ', hilang ' + gone + ', gagal ' + fail + ')');
      }
    }
  }

  const workers = Array.from({ length: CONCURRENCY }, () => worker());
  await Promise.all(workers);

  console.log('');
  console.log('Selesai. baru=' + ok + ' ada=' + skip + ' hilang=' + gone + ' gagal=' + fail);
}

main().catch((err) => {
  console.error('Gagal:', err);
  process.exit(1);
});
