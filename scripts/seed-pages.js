// Isi tabel pages dengan halaman statis (Tentang Kami, Pedoman Media Siber escort, Kebijakan Privasi).
import fs from 'node:fs';
import db from '../lib/db.js';

const data = JSON.parse(fs.readFileSync(new URL('../data/seed/pages.json', import.meta.url), 'utf8'));

const map = {
  'tentang-kami': 'Tentang Kami',
  'pedoman-media-siber': 'Pedoman Media Siber',
  'kebijakan-privasi': 'Kebijakan Privasi',
};

const stmt = db.prepare(
  "INSERT INTO pages (title, slug, content, status) VALUES (?, ?, ?, 'publish') " +
    'ON CONFLICT(slug) DO UPDATE SET title = excluded.title, content = excluded.content',
);

for (const [slug, title] of Object.entries(map)) {
  const row = data[slug];
  if (!row) continue;
  stmt.run(title, slug, row.content);
  console.log('halaman: ' + slug + ' (' + row.content.length + ' byte)');
}

console.log('total halaman: ' + db.prepare('SELECT COUNT(*) AS n FROM pages').get().n);
