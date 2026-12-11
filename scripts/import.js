// Impor kategori & artikel dari WordPress lama.
// node --no-warnings scripts/import.js [--limit N] [--images] [--site URL]
import fs from 'node:fs';
import path from 'node:path';
import db from '../lib/db.js';
import { getJson, sleep } from './wpfetch.js';

const argv = process.argv.slice(2);
const hasFlag = (name) => argv.includes('--' + name);
const getOpt = (name, fallback) => {
  const i = argv.indexOf('--' + name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};

const SITE = getOpt('site', 'https://gemedianews.com').replace(/\/+$/, '');
const LIMIT = Number(getOpt('limit', '0')) || 0;
const WITH_IMAGES = hasFlag('images');

let inserted = 0;
let scanned = 0;
let postCount = 0;
const categoryIdByRemote = new Map();
const seenImages = new Set();
const downloadQueue = [];

const upsertCategory = db.prepare(
  'INSERT INTO categories (name, slug, description, parent_id) VALUES (?, ?, ?, ?) ' +
    'ON CONFLICT(slug) DO UPDATE SET name = excluded.name, ' +
    'description = excluded.description, parent_id = excluded.parent_id',
);

const insertPost = db.prepare(
  'INSERT INTO posts (title, slug, excerpt, content, image, image_alt, ' +
    'category_id, author_name, status, featured, views, published_at, updated_at, legacy_id) ' +
    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'publish', ?, ?, ?, ?, ?) " +
    'ON CONFLICT(slug) DO NOTHING',
);

const findByLegacy = db.prepare('SELECT id FROM posts WHERE legacy_id = ?');

function decodeEntities(text) {
  return String(text || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&#821[12];/g, '-')
    .replace(/&#821[67];/g, "'")
    .replace(/&#822[01];/g, '"')
    .replace(/&nbsp;/g, ' ')
    .replace(/&hellip;/g, '...');
}

function plainText(raw) {
  return decodeEntities(String(raw || '').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function truncate(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return cut.slice(0, space > max * 0.6 ? space : max) + '...';
}

function toSqlDate(value) {
  const d = new Date(value || Date.now());
  if (Number.isNaN(d.getTime())) return new Date().toISOString();
  return d.toISOString();
}

function slugFor(rawSlug, remoteId) {
  const base = String(rawSlug || '')
    .normalize('NFKD')
    .replace(/[^\x00-\x7F]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'artikel-' + remoteId;
}

function uniqueSlug(rawSlug, remoteId, title) {
  const base = slugFor(rawSlug || title, remoteId);
  const taken = (candidate) =>
    Boolean(
      db.prepare('SELECT id FROM posts WHERE slug = ?').get(candidate) ||
        db.prepare('SELECT id FROM categories WHERE slug = ?').get(candidate),
    );
  if (!taken(base)) return base;
  const alt = slugFor(title, remoteId);
  if (alt !== base && !taken(alt)) return alt;
  return base + '-' + remoteId;
}

function mediaRelPath(url, dateIso) {
  const clean = String(url).split('?')[0];
  const file = clean.substring(clean.lastIndexOf('/') + 1) || 'gambar.jpg';
  const d = new Date(dateIso || Date.now());
  const yyyy = String(d.getFullYear());
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return '/uploads/import/' + yyyy + '/' + mm + '/' + file;
}

function queueImage(url) {
  if (!WITH_IMAGES || !url) return;
  if (!/^https?:\/\//i.test(url)) return;
  if (seenImages.has(url)) return;
  seenImages.add(url);
  downloadQueue.push(url);
}

function localizeContent(html, dateIso) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<img([^>]*?)src=["']([^"']+)["']([^>]*)>/gi, (match, pre, src, post) => {
      const full = src.startsWith('//') ? 'https:' + src : src;
      if (!/^https?:\/\//i.test(full)) return match;
      queueImage(full);
      const rel = mediaRelPath(full, dateIso);
      const altMatch = (pre + post).match(/alt=["']([^"']*)["']/i);
      const alt = altMatch ? altMatch[1] : '';
      return '<img src="' + rel + '" alt="' + alt + '" loading="lazy" decoding="async">';
    });
}

async function downloadImage(url) {
  const rel = mediaRelPath(url, Date.now());
  const dest = path.join(process.cwd(), 'public', rel);
  if (fs.existsSync(dest)) return true;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 GEMediaMigrator' },
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, buf);
  return true;
}

async function runDownloads() {
  if (!downloadQueue.length) return;
  console.log('Mengunduh ' + downloadQueue.length + ' gambar...');
  let done = 0;
  for (const url of downloadQueue) {
    try {
      await downloadImage(url);
      done += 1;
    } catch (err) {
      console.log('  gambar gagal: ' + url + ' (' + err.message + ')');
    }
    await sleep(80);
    if (done > 0 && done % 25 === 0) console.log('  ' + done + ' gambar selesai');
  }
  console.log('Gambar terunduh: ' + done + '/' + downloadQueue.length);
}

async function collectCategories() {
  const pending = [];
  let page = 1;
  for (;;) {
    const url = SITE + '/wp-json/wp/v2/categories?per_page=100&page=' + page
      + '&orderby=id&order=asc&hide_empty=false';
    let payload;
    try {
      payload = await getJson(url);
    } catch (err) {
      console.warn('kategori berhenti di halaman ' + page + ': ' + err.message);
      break;
    }
    if (!Array.isArray(payload.json) || payload.json.length === 0) break;
    for (const raw of payload.json) {
      pending.push({
        remoteId: Number(raw.id),
        name: decodeEntities(raw.name || '').trim() || 'Tanpa Nama',
        slug: String(raw.slug || '').trim() || 'kategori-' + raw.id,
        description: plainText(raw.description || ''),
        parent: Number(raw.parent) || 0,
      });
    }
    const totalPages = Number(payload.headers.get('x-wp-totalpages')) || page;
    if (page >= totalPages) break;
    page += 1;
    await sleep(200);
  }
  return pending;
}

async function importCategories() {
  const pending = await collectCategories();
  const known = new Set(pending.map((x) => x.remoteId));
  const roots = pending.filter((x) => !x.parent || !known.has(x.parent));
  const children = pending.filter((x) => x.parent && known.has(x.parent));

  for (const item of roots) {
    upsertCategory.run(item.name, item.slug, item.description, null);
    const saved = db.prepare('SELECT id FROM categories WHERE slug = ?').get(item.slug);
    if (saved) categoryIdByRemote.set(item.remoteId, saved.id);
  }
  for (const item of children) {
    const parentId = categoryIdByRemote.get(item.parent) || null;
    upsertCategory.run(item.name, item.slug, item.description, parentId);
    const saved = db.prepare('SELECT id FROM categories WHERE slug = ?').get(item.slug);
    if (saved) categoryIdByRemote.set(item.remoteId, saved.id);
  }

  console.log('Kategori: ' + pending.length + ' disinkronkan.');
  return pending.length;
}

function pickCategoryId(post) {
  const groups = post._embedded && post._embedded['wp:term'];
  if (Array.isArray(groups)) {
    for (const group of groups) {
      if (!Array.isArray(group)) continue;
      for (const term of group) {
        if (term && term.taxonomy === 'category') {
          const id = categoryIdByRemote.get(Number(term.id));
          if (id) return id;
        }
      }
    }
  }
  const ids = Array.isArray(post.categories) ? post.categories : [];
  for (const id of ids) {
    const local = categoryIdByRemote.get(Number(id));
    if (local) return local;
  }
  return null;
}

function pickImage(post) {
  const media = post._embedded && post._embedded['wp:featuredmedia'];
  const featured = Array.isArray(media) ? media[0] : null;
  if (featured && featured.source_url) {
    queueImage(featured.source_url);
    return mediaRelPath(featured.source_url, post.date);
  }
  return '';
}

function pickAuthor(post) {
  const authors = post._embedded && post._embedded.author;
  if (Array.isArray(authors) && authors[0] && authors[0].name) {
    return decodeEntities(authors[0].name);
  }
  return 'Redaksi';
}

async function importPosts() {
  let page = 1;
  for (;;) {
    const url = SITE + '/wp-json/wp/v2/posts?per_page=100&page=' + page
      + '&_embed=wp:featuredmedia,wp:term,author&orderby=date&order=desc';
    let payload;
    try {
      payload = await getJson(url);
    } catch (err) {
      console.warn('artikel berhenti di halaman ' + page + ': ' + err.message);
      break;
    }
    if (!Array.isArray(payload.json) || payload.json.length === 0) break;

    for (const post of payload.json) {
      const remoteId = Number(post.id);
      if (findByLegacy.get(String(remoteId))) continue;
      const tainted = post.title && post.title.rendered ? post.title.rendered : '';
      const title = decodeEntities(tainted).trim();
      if (!title) continue;

      const rawContent = post.content && post.content.rendered ? post.content.rendered : '';
      const content = localizeContent(rawContent, post.date);
      const excerpt = truncate(plainText(rawContent), 220);

      const info = insertPost.run(
        title,
        uniqueSlug(post.slug, remoteId, title),
        excerpt,
        content,
        pickImage(post),
        '',
        pickCategoryId(post),
        pickAuthor(post),
        0,
        0,
        toSqlDate(post.date_gmt + 'Z'),
        toSqlDate((post.modified_gmt || post.date_gmt) + 'Z'),
        String(remoteId),
      );

      if (Number(info.changes) > 0) inserted += 1;
      postCount += 1;
      scanned += 1;
      if (LIMIT && postCount >= LIMIT) return;
    }

    const totalPages = Number(payload.headers.get('x-wp-totalpages')) || page;
    if (page >= totalPages) break;
    page += 1;
    console.log('  halaman ' + page + '/' + totalPages + ' ... total ' + postCount);
    await sleep(200);
  }
}

async function main() {
  console.log('Sumber: ' + SITE);
  const totalCategories = await importCategories();
  await importPosts();
  await runDownloads();

  const posts = db.prepare('SELECT COUNT(*) AS n FROM posts').get().n;
  console.log('');
  console.log('Selesai.');
  console.log('  Kategori : ' + totalCategories + ' disinkronkan (' + categoryIdByRemote.size + ' terpetakan)');
  console.log('  Artikel  : ' + scanned + ' dipindai, ' + inserted + ' baru (' + posts + ' total di database)');
  if (WITH_IMAGES) console.log('  Gambar   : ' + seenImages.size + ' antrean, ' + downloadQueue.length + ' diproses');
}

main().catch((err) => {
  console.error('Gagal impor:', err);
  process.exit(1);
});
