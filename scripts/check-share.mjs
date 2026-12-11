// Periksa kesiapan pratinjau tautan (og:image) pada satu halaman.
// Cara pakai: node scripts/check-share.mjs https://domain-anda/slug-artikel/
import { readImageSize } from '../lib/images.js';

const target = process.argv[2];

if (!target) {
  console.log('Cara pakai: node scripts/check-share.mjs <URL halaman>');
  process.exit(1);
}

const ok = (label, detail) => console.log('  OK    ' + label + (detail ? ' — ' + detail : ''));
const warn = (label, detail) => console.log('  AWAS  ' + label + (detail ? ' — ' + detail : ''));
const bad = (label, detail) => {
  failed += 1;
  console.log('  GAGAL ' + label + (detail ? ' — ' + detail : ''));
};
let failed = 0;

console.log('Pemeriksaan pratinjau tautan\n');
console.log('Halaman: ' + target + '\n');

let html = '';
try {
  const res = await fetch(target, { headers: { 'user-agent': 'facebookexternalhit/1.1' } });
  if (!res.ok) {
    bad('Halaman', 'HTTP ' + res.status);
    process.exit(1);
  }
  ok('Halaman', 'HTTP ' + res.status);
  html = await res.text();
} catch (err) {
  bad('Halaman', err.message);
  process.exit(1);
}

const meta = {};
const tags = html.match(/<meta[^>]+>/gi) || [];
for (const tag of tags) {
  const prop = tag.match(/(?:property|name)="([^"]+)"/i);
  const content = tag.match(/content="([^"]*)"/i);
  if (prop && content) meta[prop[1].toLowerCase()] = content[1];
}

const need = ['og:title', 'og:description', 'og:url', 'og:image'];
for (const key of need) {
  if (meta[key]) ok(key, meta[key].slice(0, 80) + (meta[key].length > 80 ? '…' : ''));
  else bad(key, 'tidak ada');
}

for (const key of ['og:image:width', 'og:image:height', 'og:image:type', 'og:image:secure_url', 'twitter:image']) {
  if (meta[key]) ok(key, meta[key].slice(0, 60));
  else warn(key, 'tidak ada (pratinjau bisa tetap muncul, tapi sebagian platform memerlukannya)');
}

const image = meta['og:image'] || '';
if (image) {
  if (!/^https?:\/\//i.test(image)) {
    bad('og:image absolut', 'masih relatif: ' + image);
  } else {
    ok('og:image absolut', image);
  }

  try {
    const res = await fetch(image, { headers: { 'user-agent': 'facebookexternalhit/1.1' } });
    const buf = Buffer.from(await res.arrayBuffer());
    if (!res.ok) {
      bad('Unduh gambar', 'HTTP ' + res.status);
    } else {
      const type = res.headers.get('content-type') || '';
      ok('Unduh gambar', 'HTTP ' + res.status + ', ' + type + ', ' + Math.round(buf.length / 1024) + ' KB');
      if (!type.startsWith('image/')) bad('Tipe konten gambar', type || 'kosong');
      const dim = readImageSize(buf);
      if (dim) {
        ok('Ukuran piksel', dim.width + '×' + dim.height);
        if (dim.width < 300 || dim.height < 200) {
          bad('Ukuran minimum', 'WhatsApp butuh minimal 300×200, sekarang ' + dim.width + '×' + dim.height);
        }
      } else {
        warn('Ukuran piksel', 'tidak terbaca dari header berkas');
      }
      if (buf.length > 300 * 1024) {
        warn('Bobot gambar', Math.round(buf.length / 1024) + ' KB — disarankan < 300 KB agar cepat dimuat scraper');
      }
    }
  } catch (err) {
    bad('Unduh gambar', err.message);
  }
}

console.log('');
if (failed === 0) {
  console.log('Pratinjau siap. Bila platform masih kosong, paksa muat ulang cache:');
  console.log('  Facebook/WhatsApp: https://developers.facebook.com/tools/debug/');
  console.log('  Telegram: kirim ulang dengan ?v=2 di belakang tautan');
  console.log('  X/Twitter: https://cards-dev.twitter.com/validator');
} else {
  console.log(failed + ' masalah pada pratinjau tautan.');
  process.exit(1);
}