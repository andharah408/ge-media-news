// Pemeriksaan cepat: pastikan rute penting merespons dengan benar.
// Pakai: node --no-warnings scripts/check.js [http://127.0.0.1:3000]
const base = (process.argv[2] || 'http://127.0.0.1:3000').replace(/\/+$/, '');

const routes = [
  ['/', 'GE Media News'],
  ['/page/2/', 'Berita Utama'],
  ['/category/kicaumania/', 'Kicaumania'],
  ['/category/otomotif/', 'Otomotif'],
  ['/cari/?q=persib', 'pencarian'],
  ['/tentang-kami/', 'Tentang Kami'],
  ['/pedoman-media-siber/', 'Pedoman'],
  ['/kebijakan-privasi/', 'Kebijakan'],
  ['/feed/', '<rss'],
  ['/sitemap.xml', '<urlset'],
  ['/css/theme.css', '--'],
  ['/js/app.js', '--'],
  ['/img/logo.png', '--'],
  ['/admin/login', 'Masuk'],
];

let failed = 0;

for (const [path, needle] of routes) {
  try {
    const res = await fetch(base + path);
    const body = await res.text();
    const ok = res.status === 200 && (needle === '--' || body.includes(needle));
    if (!ok) failed += 1;
    console.log((ok ? 'OK   ' : 'GAGAL') + '  ' + res.status + '  ' + path + '  (' + body.length + ' byte)');
  } catch (err) {
    failed += 1;
    console.log('GAGAL  ---  ' + path + '  (' + err.message + ')');
  }
}

// satu artikel nyata dari database
try {
  const db = (await import('../lib/db.js')).default;
  const row = db.prepare("SELECT slug FROM posts WHERE status = 'publish' ORDER BY published_at DESC LIMIT 1").get();
  if (row) {
    const res = await fetch(base + '/' + row.slug + '/');
    const body = await res.text();
    const ok = res.status === 200 && body.includes('entry-title');
    if (!ok) failed += 1;
    console.log((ok ? 'OK   ' : 'GAGAL') + '  ' + res.status + '  /' + row.slug + '/  (' + body.length + ' byte)');
  }
} catch (err) {
  failed += 1;
  console.log('GAGAL  ---  artikel  (' + err.message + ')');
}

console.log('');
console.log(failed === 0 ? 'Semua rute baik.' : failed + ' rute bermasalah.');
process.exit(failed === 0 ? 0 : 1);
