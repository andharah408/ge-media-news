// Repository: akses data situs (settings, kategori, artikel, media, statistik).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import db from './db.js';
import { slugify, excerptFrom } from './util.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.join(__dirname, '..');
export const PUBLIC_DIR = path.join(ROOT, 'public');
export const UPLOAD_DIR = path.join(PUBLIC_DIR, 'wp-content', 'uploads');

export const DEFAULT_SETTINGS = {
  site_name: 'GE Media News',
  site_tagline: 'news, hobies, events, community',
  site_short: 'GEMEDIANEWS',
  logo: '/img/logo.png',
  footer_logo: '/img/logo-footer.png',
  banner_image: '/img/banner.jpg',
  footer_copyright: '© 2023 GE Media News',
  posts_per_page: '10',
  popular_limit: '8',
  slider_limit: '6',
  sidebar_left_category: 'kabupaten-bandung',
  sidebar_left_title: 'Kab. Bandung',
  sidebar_right_category: 'otomotif',
  sidebar_right_title: 'Otomatif Terbaru',
  home_bottom_category: 'kicaumania',
  editor_name: 'Redaksi',
  timezone: 'Asia/Jakarta',
};

export function getSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const out = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    if (row.value !== '' || !(row.key in out)) out[row.key] = row.value;
  }
  return out;
}

export function getSetting(key) {
  const row = db.prepare('SELECT key, value FROM settings WHERE key = ?').get(key);
  return row ? row.value : DEFAULT_SETTINGS[key] ?? '';
}

export function setSetting(key, value) {
  db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(key, String(value ?? ''));
}

export function setSettings(map) {
  const stmt = db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  );
  for (const [key, value] of Object.entries(map)) stmt.run(key, String(value ?? ''));
}

export function allCategories() {
  return db
    .prepare(
      `SELECT c.*, p.slug AS parent_slug, p.name AS parent_name,
              (SELECT COUNT(*) FROM posts x WHERE x.category_id = c.id AND x.status = 'publish') AS post_count
       FROM categories c LEFT JOIN categories p ON p.id = c.parent_id
       ORDER BY c.parent_id IS NOT NULL, c.parent_id, c.sort_order, c.name`,
    )
    .all();
}

export function getCategoryBySlug(slug) {
  return db.prepare('SELECT * FROM categories WHERE slug = ?').get(String(slug));
}

export function getCategory(id) {
  return db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(id));
}

export function categoryPath(category) {
  if (!category) return '/';
  return '/category/' + category.slug + '/';
}

export function categoryTree(categories) {
  const roots = categories.filter((c) => !c.parent_id);
  return roots.map((root) => ({
    ...root,
    children: categories.filter((c) => c.parent_id === root.id),
  }));
}
