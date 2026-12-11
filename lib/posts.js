// Query artikel: daftar, pencarian, kategori, populer, terkait.
import db, { IS_READ_ONLY } from './db.js';
import { paginate } from './util.js';

const BASE = `SELECT p.*, c.name AS category_name, c.slug AS category_slug
              FROM posts p LEFT JOIN categories c ON c.id = p.category_id`;

export function countPosts(where = "p.status = 'publish'", params = []) {
  return db
    .prepare(`SELECT COUNT(*) AS n FROM posts p ${where ? 'WHERE ' + where : ''}`)
    .get(...params).n;
}

export function listPosts(options = {}) {
  const {
    page = 1,
    per = 10,
    categoryId = null,
    categoryIds = [],
    search = '',
    status = 'publish',
    excludeId = null,
    orderBy = 'p.published_at DESC',
  } = options;

  const where = [];
  const params = [];

  if (status) {
    where.push('p.status = ?');
    params.push(status);
  }

  const allCatIds = [...categoryIds, ...(categoryId ? [categoryId] : [])]
    .map(Number)
    .filter((n) => Number.isFinite(n));

  if (allCatIds.length) {
    where.push('p.category_id IN (' + allCatIds.map(() => '?').join(',') + ')');
    params.push(...allCatIds);
  }

  if (search) {
    where.push('(p.title LIKE ? OR p.content LIKE ? OR p.excerpt LIKE ?)');
    const term = '%' + search + '%';
    params.push(term, term, term);
  }

  if (excludeId !== null && excludeId !== undefined) {
    where.push('p.id <> ?');
    params.push(Number(excludeId));
  }

  const clause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = db
    .prepare('SELECT COUNT(*) AS n FROM posts p ' + clause)
    .get(...params).n;
  const pager = paginate(total, page, per);
  const rows = db
    .prepare(BASE + ' ' + clause + ' ORDER BY ' + orderBy + ' LIMIT ? OFFSET ?')
    .all(...params, pager.per, pager.offset);

  return { rows, ...pager };
}

export function postBySlug(slug) {
  return db
    .prepare(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM posts p LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.slug = ? AND p.status = 'publish'`,
    )
    .get(String(slug));
}

export function postById(id) {
  return db
    .prepare(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM posts p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ?`,
    )
    .get(Number(id));
}

export function addView(id) {
  if (IS_READ_ONLY) return;
  try {
    db.prepare('UPDATE posts SET views = views + 1 WHERE id = ?').run(Number(id));
  } catch {
    /* pencatatan kunjungan tidak boleh menggagalkan render halaman */
  }
}

export function popularPosts(limit = 8) {
  return db
    .prepare(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM posts p LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.status = 'publish' ORDER BY p.views DESC, p.published_at DESC LIMIT ?`,
    )
    .all(Number(limit));
}

export function latestPosts(limit = 10) {
  return db
    .prepare(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM posts p LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.status = 'publish' ORDER BY p.published_at DESC LIMIT ?`,
    )
    .all(Number(limit));
}

export function relatedPosts(postId, categoryId, limit = 6) {
  return db
    .prepare(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM posts p LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.status = 'publish' AND p.id <> ? AND p.category_id = ?
       ORDER BY p.published_at DESC LIMIT ?`,
    )
    .all(Number(postId), Number(categoryId), Number(limit));
}

export function adjacentPosts(post) {
  const prev = db
    .prepare(
      `SELECT title, slug FROM posts WHERE status = 'publish'
       AND published_at < ? ORDER BY published_at DESC LIMIT 1`,
    )
    .get(post.published_at);
  const next = db
    .prepare(
      `SELECT title, slug FROM posts WHERE status = 'publish'
       AND published_at > ? ORDER BY published_at ASC LIMIT 1`,
    )
    .get(post.published_at);
  return { prev, next };
}
