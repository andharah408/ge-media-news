// Feed RSS dan sitemap XML.
import db from './db.js';
import { allCategories } from './data.js';
import { getBase } from './base.js';

const esc = (value) =>
  String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

export function feedXml(settings, base) {
  const posts = db
    .prepare("SELECT * FROM posts WHERE status = 'publish' ORDER BY published_at DESC LIMIT 25")
    .all();
  const items = posts
    .map(
      (p) =>
        '<item>' +
        '<title>' + esc(p.title) + '</title>' +
        '<link>' + esc(base + '/' + p.slug + '/') + '</link>' +
        '<pubDate>' + new Date(p.published_at).toUTCString() + '</pubDate>' +
        '<description>' + esc(p.excerpt) + '</description>' +
        '</item>',
    )
    .join('');
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<rss version="2.0"><channel>' +
    '<title>' + esc(settings.site_name) + '</title>' +
    '<link>' + esc(base + '/') + '</link>' +
    '<description>' + esc(settings.site_tagline) + '</description>' +
    items +
    '</channel></rss>'
  );
}

export function sitemapXml(base) {
  const posts = db.prepare("SELECT slug, updated_at FROM posts WHERE status = 'publish'").all();
  const cats = allCategories();
  const urls = ['<url><loc>' + esc(base + '/') + '</loc></url>']
    .concat(cats.map((c) => '<url><loc>' + esc(base + '/category/' + c.slug) + '/</loc></url>'))
    .concat(
      posts.map(
  (p) =>
          '<url><loc>' + esc(base + '/' + p.slug) + '/</loc>' +
          '<lastmod>' + esc(String(p.updated_at).slice(0, 10)) + '</lastmod></url>',
      ),
    )
    .join('');
  return '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + urls + '</urlset>';
}
