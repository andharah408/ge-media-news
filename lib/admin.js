// Panel admin: login, artikel, kategori, halaman, pengaturan.
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import db, { IS_READ_ONLY } from './db.js';
import os from 'node:os';
import { h, u, slugify, formatDate, formatDateTime, formatNumber, excerptFrom, stripTags, toInt } from './util.js';
import { getSettings, setSettings, allCategories, getCategory } from './data.js';
import { hashPassword, verifyPassword, createSession, destroySession, userFromRequest, sessionCookie, clearCookie } from './auth.js';
import { send, html, json, redirect, readForm, serveStatic, readMultipart, safeExtension, saveUpload } from './http.js';
import { PUBLIC_DIR as APP_PUBLIC_DIR } from './data.js';
import { readImageSize } from './images.js';

const PUBLIC_DIR = path.join(APP_PUBLIC_DIR);

function ensureAdminUser() {
  const existing = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  if (existing > 0) return;
  if (IS_READ_ONLY) return;
  const username = process.env.ADMIN_USER || 'admin';
  const password = process.env.ADMIN_PASSWORD || 'admin123';
  try {
    db.prepare(
      'INSERT INTO users (username, display_name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)',
    ).run(username, 'Administrator', 'admin@gemedianews.com', hashPassword(password), 'admin');
    console.log('Akun admin dibuat: ' + username);
  } catch (err) {
    console.warn('Akun admin tidak bisa dibuat: ' + err.message);
  }
}

const FLASH_COOKIE = 'ge_flash';

function adminLayout({ user, active, title, body, flash = '' }) {
  const nav = [
    ['/admin/', 'Dasbor', 'dash', 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6'],
    ['/admin/posts', 'Artikel', 'posts', 'M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z'],
    ['/admin/posts/new', 'Tulis Baru', 'new', 'M12 4v16m8-8H4'],
  ];

  // Kategori, Halaman, Pengguna, dan Pengaturan hanya untuk administrator.
  if (isAdmin(user)) {
    nav.push(
      ['/admin/categories', 'Kategori', 'categories', 'M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z'],
      ['/admin/pages', 'Halaman', 'pages', 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z'],
      ['/admin/users', 'Pengguna', 'users', 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z'],
      ['/admin/settings', 'Pengaturan', 'settings', 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z'],
    );
  }

  const navHtml = nav
    .map(
      ([href, label, key, icon]) =>
        '<a href="' + href + '"' + (active === key ? ' class="active"' : '') + '>' +
        '<svg class="nav-ico" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + icon + '"/></svg>' +
        '<span>' + h(label) + '</span></a>',
    )
    .join('');

  const flashHtml = flash ? '<div class="ok flash-msg">' + h(flash) + '</div>' : '';

  return `<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(title)} - Admin GE Media News</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;500;600;700&family=Quicksand:wght@600;700&display=swap" rel="stylesheet">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/jpeg" href="/img/site-icon-32.jpg" sizes="32x32">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.jpg">
<link rel="stylesheet" href="/css/admin.css?v=6">
</head><body>
<div class="ambient ambient-a" aria-hidden="true"></div>
<div class="ambient ambient-b" aria-hidden="true"></div>
<header class="top">
  <a class="brand" href="/admin/"><span class="brand-mark"></span><span class="brand-text">GE <em>Media</em></span><span class="brand-tag">Admin</span></a>
  <nav>${navHtml}</nav>
  <div class="top-right">
    ${user ? '<span class="user-chip"><span class="user-dot"></span>' + h(user.display_name || user.username) + '</span><a class="nav-ghost" href="/admin/logout">Keluar</a>' : ''}
    <a class="nav-ghost" href="/" target="_blank">Lihat Situs</a>
  </div>
</header>
<div class="wrap">${flashHtml}${body}</div>
</body></html>`;
}

function flashFrom(req) {
  const cookies = String(req.headers.cookie || '');
  const m = cookies.match(new RegExp('(?:^|; )' + FLASH_COOKIE + '=([^;]*)'));
  if (!m) return '';
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return '';
  }
}

function setFlash(res, message, type = "ok") {
  res.setHeader(
    'Set-Cookie',
    FLASH_COOKIE + '=' + encodeURIComponent(message) + '; Path=/admin; Max-Age=60; HttpOnly; SameSite=Lax',
  );
}

function categoryOptions(selectedId) {
  const cats = allCategories();
  const roots = cats.filter((c) => !c.parent_id);
  let out = '<option value="">- Tanpa kategori -</option>';
  for (const root of roots) {
    out += '<option value="' + root.id + '"' + (Number(selectedId) === Number(root.id) ? ' selected' : '') + '>' + h(root.name) + '</option>';
    for (const kid of cats.filter((c) => Number(c.parent_id) === Number(root.id))) {
      out += '<option value="' + kid.id + '"' + (Number(selectedId) === Number(kid.id) ? ' selected' : '') + '>&nbsp;&nbsp;&nbsp;' + h(kid.name) + '</option>';
    }
  }
  return out;
}

let readOnlySecret = '';

function csrfSecret() {
  let secret = db.prepare("SELECT value FROM settings WHERE key = 'csrf_secret'").get();
  if (secret && secret.value) return secret.value;
  if (IS_READ_ONLY) {
    // Demo read-only: token tidak perlu disimpan, cukup stabil selama proses hidup.
    if (!readOnlySecret) readOnlySecret = crypto.randomBytes(32).toString('hex');
    return readOnlySecret;
  }
  {
    const value = crypto.randomBytes(32).toString('hex');
    db.prepare(
      "INSERT INTO settings (key, value) VALUES ('csrf_secret', ?) " +
        'ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    ).run(value);
    secret = { value };
  }
  return secret.value;
}

function csrfToken(user) {
  if (!user) return '';
  return crypto
    .createHmac('sha256', csrfSecret())
    .update(String(user.id) + ':' + String(user.token))
    .digest('hex')
    .slice(0, 40);
}

function verifyCsrf(user, token) {
  if (!user || !token) return false;
  const expected = csrfToken(user);
  if (expected.length !== String(token).length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(String(token)));
}

function loginPage(error = '') {
  return `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Masuk Admin - GE Media News</title>
<link href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;500;600;700&family=Quicksand:wght@600;700&display=swap" rel="stylesheet">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/jpeg" href="/img/site-icon-32.jpg" sizes="32x32">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.jpg">
<link rel="stylesheet" href="/css/admin.css?v=6">
</head><body class="login-page">
<div class="ambient ambient-a" aria-hidden="true"></div>
<div class="ambient ambient-b" aria-hidden="true"></div>
<div class="login-shell">
  <div class="login-brand"><span class="brand-mark"></span><span class="brand-text">GE <em>Media</em></span></div>
  <form class="login-card" method="post" action="/admin/login">
    <div class="login-head">
      <p class="login-eyebrow">Panel Admin</p>
      <h1>Selamat datang kembali</h1>
      <p class="login-sub">Masuk untuk mengelola konten GE Media News.</p>
    </div>
    ${error ? '<div class="err">' + h(error) + '</div>' : ''}
    <div class="field"><label class="fld" for="u">Nama pengguna</label><input type="text" id="u" name="username" autocomplete="username" required autofocus placeholder="admin"></div>
    <div class="field"><label class="fld" for="p">Kata sandi</label><input type="password" id="p" name="password" autocomplete="current-password" required placeholder="••••••••"></div>
    <button class="btn btn-block" type="submit"><span>Masuk ke Dasbor</span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14m-7-7 7 7-7 7"/></svg></button>
  </form>
  <p class="login-foot"><a href="/">← Kembali ke situs</a></p>
</div>
</body></html>`;
}

function renderLogin(req, res, error = '') {
  html(res, 200, loginPage(error));
}

async function handleLogin(req, res) {
  const form = await readForm(req);
  const username = String(form.username || '').trim();
  const password = String(form.password || '');
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return renderLogin(req, res, 'Nama pengguna atau kata sandi salah.');
  }
  const session = createSession(user.id);
  res.setHeader('Set-Cookie', sessionCookie(session.token, session.expires));
  redirect(res, '/admin/');
}

function requireUser(req, res) {
  const user = userFromRequest(req);
  if (!user) {
    redirect(res, '/admin/login');
    return null;
  }
  return user;
}

function dashboard(req, res, user) {
  const counts = db
    .prepare(
      "SELECT (SELECT COUNT(*) FROM posts WHERE status='publish') AS pub, " +
        "(SELECT COUNT(*) FROM posts WHERE status='draft') AS drf, " +
        '(SELECT COUNT(*) FROM categories) AS cat, ' +
        '(SELECT COALESCE(SUM(views),0) FROM posts) AS views',
    )
    .get();
  const recent = db
    .prepare(
      'SELECT p.*, c.name AS category_name FROM posts p LEFT JOIN categories c ON c.id = p.category_id ' +
        'ORDER BY p.published_at DESC LIMIT 8',
    )
    .all();

  const icon = (d) =>
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';

  const statCards = [
    { label: 'Artikel terbit', value: formatNumber(counts.pub), trend: 'Live', icon: 'M5 13l4 4L19 7' },
    { label: 'Draf', value: formatNumber(counts.drf), trend: 'Draft', icon: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z' },
    { label: 'Kategori', value: formatNumber(counts.cat), trend: 'Topik', icon: 'M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z' },
    { label: 'Total dibaca', value: formatNumber(counts.views), trend: 'Views', icon: 'M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z' },
  ]
    .map(
      (s) =>
        '<div class="stat">' +
        '<div class="stat-head"><span class="stat-icon">' + icon(s.icon) + '</span><span class="stat-trend">' + h(s.trend) + '</span></div>' +
        '<b>' + h(s.value) + '</b><span>' + h(s.label) + '</span></div>',
    )
    .join('');

  const rows = recent
    .map((p) => {
      const thumb = p.image
        ? '<img class="thumb" src="' + u(p.image) + '" alt="" loading="lazy">'
        : '<span class="thumb" style="display:inline-grid;place-items:center;color:#6f819d"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg></span>';
      const statusBadge = '<span class="badge ' + (p.status === 'publish' ? 'live' : 'draft') + '">' + (p.status === 'publish' ? 'Terbit' : 'Draf') + '</span>';
      return (
        '<tr>' +
        '<td><div class="post-cell">' + thumb +
        '<div><a class="post-title" href="/admin/posts/' + p.id + '/edit">' + h(p.title) + '</a>' +
        '<span class="post-meta">' + h(p.category_name || 'Tanpa kategori') + '<span class="dot">•</span>' + h(formatDate(p.published_at)) + '</span></div></div></td>' +
        '<td>' + statusBadge + '</td>' +
        '<td style="font-variant-numeric:tabular-nums;color:#c7d6e8">' + formatNumber(p.views) + '</td>' +
        '<td><div class="row-actions"><a class="btn lite sm" href="/admin/posts/' + p.id + '/edit">Ubah</a>' +
        '<a class="btn sm" href="/' + u(p.slug) + '/" target="_blank">Buka</a></div></td>' +
        '</tr>'
      );
    })
    .join('');

  const body =
    '<section class="dash-hero">' +
    '<div><p class="dash-eyebrow">Command Center</p>' +
    '<h1 class="page">Dasbor</h1>' +
    '<p class="sub">Selamat datang kembali, ' + h(user.display_name || user.username) + '. Pantau performa konten dan kelola GE Media News dari satu tempat.</p></div>' +
    '<div class="dash-hero-actions"><a class="btn" href="/admin/posts/new">Tulis artikel</a><a class="btn lite" href="/" target="_blank">Lihat situs</a></div>' +
    '</section>' +
    '<div class="stats dash-stats">' + statCards + '</div>' +
    '<div class="card">' +
    '<div class="section-head"><div><h2>Artikel terbaru</h2><p>8 artikel terakhir yang diperbarui di sistem.</p></div>' +
    '<a class="btn lite sm" href="/admin/posts">Semua artikel</a></div>' +
    '<div class="table-wrap"><table class="posts-table dash-table"><thead><tr><th>Artikel</th><th>Status</th><th>Dibaca</th><th></th></tr></thead>' +
    '<tbody>' + (rows || '<tr class="empty-row"><td colspan="4">Belum ada artikel.</td></tr>') + '</tbody></table></div></div>';

  return adminLayout({ user, active: 'dash', title: 'Dasbor', body, flash: flashFrom(req) });
}

function postList(req, res, user, url) {
  const q = String(url.searchParams.get('q') || '').trim();
  const status = String(url.searchParams.get('status') || '').trim();
  const page = Math.max(1, toInt(url.searchParams.get('page'), 1));
  const per = 20;

  const where = [];
  const params = [];
  if (q) {
    where.push('(p.title LIKE ? OR p.slug LIKE ?)');
    params.push('%' + q + '%', '%' + q + '%');
  }
  if (status === 'publish' || status === 'draft') {
    where.push('p.status = ?');
    params.push(status);
  }
  const clause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = db.prepare('SELECT COUNT(*) AS n FROM posts p ' + clause).get(...params).n;
  const offset = (page - 1) * per;
  const posts = db
    .prepare(
      'SELECT p.*, c.name AS category_name FROM posts p LEFT JOIN categories c ON c.id = p.category_id ' +
        clause + ' ORDER BY p.published_at DESC LIMIT ? OFFSET ?',
    )
    .all(...params, per, offset);

  const rows = posts
    .map(
      (p) =>
        '<tr><td>' + (p.image ? '<img class="thumb" src="' + u(p.image) + '" alt="">' : '') + '</td>' +
        '<td><strong>' + h(p.title) + '</strong><br><small class="slug-line">/' + u(p.slug) + '/ &middot; ' + h(formatDate(p.published_at)) + '</small></td>' +
        '<td>' + h(p.category_name || '-') + '</td>' +
        '<td><span class="badge ' + (p.status === 'publish' ? 'live' : 'draft') + '">' + (p.status === 'publish' ? 'Terbit' : 'Draf') + '</span></td>' +
        '<td>' + formatNumber(p.views) + '</td>' +
        '<td class="row-actions">' +
        '<a class="btn lite sm" href="/admin/posts/' + p.id + '/edit">Ubah</a>' +
        '<a class="btn sm" href="/' + u(p.slug) + '/" target="_blank">Buka</a>' +
        '<form method="post" action="/admin/posts/' + p.id + '/delete" onsubmit="return confirm(\'Hapus artikel ini?\')" style="display:inline">' +
        '<input type="hidden" name="csrf" value="' + h(csrfToken(user)) + '">' +
        '<button class="btn danger sm" type="submit">Hapus</button></form>' +
        '</td></tr>',
    )
    .join('');

  const pagesTotal = Math.max(1, Math.ceil(total / per));
  let pager = '';
  if (pagesTotal > 1) {
    const base = '/admin/posts?q=' + encodeURIComponent(q) + '&status=' + encodeURIComponent(status) + '&page=';
    pager = '<div class="pager">';
    for (let i = 1; i <= pagesTotal; i += 1) {
      pager += i === page ? '<span class="on">' + i + '</span>' : '<a href="' + h(base + i) + '">' + i + '</a>';
    }
    pager += '</div>';
  }

  const body =
    '<section class="dash-hero"><div><p class="dash-eyebrow">Konten</p><h1 class="page">Artikel</h1>' +
    '<p class="sub">' + formatNumber(total) + ' artikel dikelola dalam sistem.</p></div>' +
    '<div class="dash-hero-actions"><a class="btn" href="/admin/posts/new">Tulis artikel</a></div></section>' +
    '<form class="card" method="get" action="/admin/posts" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
    '<input type="text" name="q" placeholder="Cari judul atau slug" value="' + h(q) + '" style="max-width:280px">' +
    '<select name="status" style="max-width:170px">' +
    '<option value="">Semua status</option>' +
    '<option value="publish"' + (status === 'publish' ? ' selected' : '') + '>Terbit</option>' +
    '<option value="draft"' + (status === 'draft' ? ' selected' : '') + '>Draf</option></select>' +
    '<button class="btn lite" type="submit">Cari</button>' +
    '<a class="btn lite" href="/admin/posts" style="margin-left:auto">Reset</a></form>' +
    '<div class="card"><div class="section-head"><div><h2>Daftar artikel</h2><p>Kelola, ubah, dan tinjau semua konten.</p></div></div>' +
    '<div class="table-wrap"><table class="posts-table"><thead><tr><th></th><th>Judul</th><th>Kategori</th><th>Status</th><th>Dibaca</th><th></th></tr></thead>' +
    '<tbody>' + (rows || '<tr class="empty-row"><td colspan="6">Belum ada artikel.</td></tr>') + '</tbody></table></div>' + pager + '</div>';

  return adminLayout({ user, active: 'posts', title: 'Artikel', body, flash: flashFrom(req) });
}

function postForm({ user, post = null, error = '' }) {
  const isEdit = Boolean(post);
  const action = isEdit ? '/admin/posts/' + post.id : '/admin/posts';
  const catId = post ? post.category_id : '';
  const body =
    '<section class="dash-hero"><div><p class="dash-eyebrow">Editor</p><h1 class="page">' + (isEdit ? 'Ubah artikel' : 'Tulis artikel') + '</h1>' +
    '<p class="sub">' + (isEdit ? 'Memperbarui /' + h(post.slug) + '/' : 'Artikel baru akan tampil di beranda.') + '</p></div>' +
    (isEdit ? '<div class="dash-hero-actions"><a class="btn lite" href="/' + u(post.slug) + '/" target="_blank">Lihat artikel</a></div>' : '') +
    '</section>' +
    (error ? '<div class="err">' + h(error) + '</div>' : '') +
    '<form method="post" action="' + action + '" class="card">' +
    '<input type="hidden" name="csrf" value="' + h(csrfToken(user)) + '">' +
    '<div class="grid"><div><label class="fld" for="title">Judul</label>' +
    '<input type="text" id="title" name="title" required value="' + h(post ? post.title : '') + '"></div>' +
    '<div class="grid g3">' +
    '<div><label class="fld" for="slug">Slug (URL)</label>' +
    '<input type="text" id="slug" name="slug" placeholder="otomatis" value="' + h(post ? post.slug : '') + '"></div>' +
    '<div><label class="fld" for="category_id">Kategori</label>' +
    '<select id="category_id" name="category_id">' + categoryOptions(catId) + '</select></div>' +
    '<div><label class="fld" for="status">Status</label><select id="status" name="status">' +
    '<option value="publish"' + (post && post.status === 'publish' ? ' selected' : '') + '>Terbit</option>' +
    '<option value="draft"' + (post && post.status === 'draft' ? ' selected' : '') + '>Draf</option></select></div>' +
    '</div>' +
    '<div><label class="fld" for="image">Gambar unggulan</label>' +
    '<div class="imgpick">' +
    '<img id="image-preview" class="imgpick-preview' + (post && post.image ? '' : ' empty') + '" src="' +
    h(post && post.image ? post.image : '') + '" alt="" hidden="' + (post && post.image ? 'false' : 'true') + '">' +
    '<div class="imgpick-actions">' +
    '<input type="file" id="image-file" name="image_file" accept="image/png,image/jpeg,image/webp,image/gif" class="imgpick-file">' +
    '<label class="imgpick-or">atau tempel URL</label>' +
    '<input type="text" id="image" name="image" placeholder="/uploads/... atau https://..." value="' + h(post ? post.image : '') + '">' +
    '<button type="button" id="image-clear" class="btn lite sm"' + (post && post.image ? '' : ' hidden') + '>Hapus gambar</button>' +
    '</div></div>' +
    '<p class="hint">Pilih berkas (JPG/PNG/WebP/GIF, maks. 15 MB) lalu tekan “Unggah gambar”. URL di atas akan terisi otomatis.</p>' +
    '<button type="button" id="image-upload" class="btn sm">Unggah gambar</button>' +
    '<span id="image-status" class="imgpick-status"></span>' +
    '<div><label class="fld" for="excerpt">Ringkasan</label>' +
    '<textarea id="excerpt" name="excerpt" rows="3">' + h(post ? post.excerpt : '') + '</textarea></div>' +
    '<div><label class="fld">Isi artikel</label>' +
    '<div class="editor-shell" id="editor-shell">' +
    '<div class="editor-toolbar" role="toolbar" aria-label="Alat penyunting">' +
    '<div class="editor-menu">' +
    '<button type="button" data-cmd="undo" title="Undo" aria-label="Undo">↺</button>' +
    '<button type="button" data-cmd="redo" title="Redo" aria-label="Redo">↻</button>' +
    '<span class="editor-sep"></span>' +
    '<button type="button" data-cmd="bold" title="Tebal" aria-label="Tebal"><b>B</b></button>' +
    '<button type="button" data-cmd="italic" title="Miring" aria-label="Miring"><i>I</i></button>' +
    '<button type="button" data-cmd="underline" title="Garis bawah" aria-label="Garis bawah"><u>U</u></button>' +
    '<button type="button" data-cmd="strikeThrough" title="Coret" aria-label="Coret"><s>S</s></button>' +
    '<span class="editor-sep"></span>' +
    '<button type="button" data-cmd="formatBlock" data-value="H2" title="Judul besar" aria-label="Judul besar">H2</button>' +
    '<button type="button" data-cmd="formatBlock" data-value="H3" title="Judul kecil" aria-label="Judul kecil">H3</button>' +
    '<button type="button" data-cmd="formatBlock" data-value="P" title="Paragraf" aria-label="Paragraf">¶</button>' +
    '<button type="button" data-cmd="formatBlock" data-value="BLOCKQUOTE" title="Kutipan" aria-label="Kutipan">❝</button>' +
    '<span class="editor-sep"></span>' +
    '<button type="button" data-cmd="insertUnorderedList" title="Daftar titik" aria-label="Daftar titik">•</button>' +
    '<button type="button" data-cmd="insertOrderedList" title="Daftar nomor" aria-label="Daftar nomor">1.</button>' +
    '<button type="button" data-cmd="justifyLeft" title="Rata kiri" aria-label="Rata kiri">⬅</button>' +
    '<button type="button" data-cmd="justifyCenter" title="Rata tengah" aria-label="Rata tengah">⬌</button>' +
    '<button type="button" data-cmd="justifyRight" title="Rata kanan" aria-label="Rata kanan">➡</button>' +
    '<span class="editor-sep"></span>' +
    '<button type="button" data-cmd="createLink" title="Tautan" aria-label="Tautan">🔗</button>' +
    '<button type="button" data-cmd="image" title="Gambar" aria-label="Gambar">🖼</button>' +
    '<button type="button" data-cmd="table" title="Tabel" aria-label="Tabel">▦</button>' +
    '<button type="button" data-cmd="insertHorizontalRule" title="Garis pemisah" aria-label="Garis pemisah">—</button>' +
    '<button type="button" data-cmd="removeFormat" title="Hapus format" aria-label="Hapus format">✕</button>' +
    '</div>' +
    '<div class="editor-menu editor-menu-right">' +
    '<button type="button" data-cmd="source" title="Lihat sumber HTML" aria-label="Lihat sumber HTML">Sumber</button>' +
    '<button type="button" data-cmd="clean" title="Bersihkan kode" aria-label="Bersihkan kode">Bersih</button>' +
    '</div>' +
    '</div>' +
    '<div class="editor-main">' +
    '<div id="editor-canvas" class="editor-canvas" contenteditable="true" role="textbox" aria-multiline="true" spellcheck="true"></div>' +
    '<textarea id="content-source" class="editor-source" spellcheck="false" hidden></textarea>' +
    '</div>' +
    '<div class="editor-status"><span class="editor-mode" id="editor-mode">Visual</span><span id="editor-count">0 kata</span><span class="editor-dot">•</span><span>HTML</span></div>' +
    '</div>' +
    '<textarea id="content" name="content" hidden>' + h(post ? post.content : '') + '</textarea></div>' +
    '<div><button class="btn" type="submit">Simpan</button> ' +
    '<a class="btn lite" href="/admin/posts">Batal</a></div>' +
    '</div></form>';

  return adminLayout({
    user,
    active: isEdit ? 'posts' : 'new',
    title: isEdit ? 'Ubah artikel' : 'Tulis artikel',
    body: body + postFormScript(),
    flash: '',
  });
}

/** Skrip formulir artikel: pratinjau gambar + unggah tanpa meninggalkan halaman. */
const POST_FORM_SCRIPT = `
(function () {
  var file = document.getElementById('image-file');
  var url = document.getElementById('image');
  var preview = document.getElementById('image-preview');
  var clearBtn = document.getElementById('image-clear');
  var uploadBtn = document.getElementById('image-upload');
  var status = document.getElementById('image-status');
  var form = document.querySelector('form.card');
  if (!file || !url || !preview) return;

  function setStatus(text, isError) {
    status.textContent = text || '';
    status.classList.toggle('is-error', Boolean(isError));
    status.classList.toggle('is-ok', Boolean(text) && !isError);
  }

  function setPreview(src) {
    if (src) {
      preview.src = src;
      preview.hidden = false;
      preview.classList.remove('empty');
      if (clearBtn) clearBtn.hidden = false;
    } else {
      preview.removeAttribute('src');
      preview.hidden = true;
      preview.classList.add('empty');
      if (clearBtn) clearBtn.hidden = true;
    }
  }

  file.addEventListener('change', function () {
    if (file.files && file.files[0]) {
      preview.src = URL.createObjectURL(file.files[0]);
      preview.hidden = false;
      preview.classList.remove('empty');
      setStatus('Berkas dipilih: ' + file.files[0].name + '. Tekan "Unggah gambar".');
    }
  });

  url.addEventListener('input', function () { setPreview(url.value.trim()); });

  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      url.value = '';
      file.value = '';
      setPreview('');
      setStatus('Gambar dihapus.');
    });
  }

  uploadBtn.addEventListener('click', function () {
    if (!file.files || !file.files[0]) {
      setStatus('Pilih berkas gambar terlebih dahulu.', true);
      return;
    }
    var maxSize = 15 * 1024 * 1024;
    if (file.files[0].size > maxSize) {
      setStatus('Berkas terlalu besar (maksimal 15 MB).', true);
      return;
    }
    var csrfInput = form.querySelector('input[name="csrf"]');
    var data = new FormData();
    data.append('csrf', csrfInput ? csrfInput.value : '');
    data.append('file', file.files[0]);

    uploadBtn.disabled = true;
    setStatus('Mengunggah...');

    fetch('/admin/upload', {
      method: 'POST',
      body: data,
      credentials: 'same-origin',
    })
      .then(function (res) { return res.json().then(function (j) { return { ok: res.ok, json: j }; }); })
      .then(function (res) {
        uploadBtn.disabled = false;
        if (res.ok && res.json.url) {
          url.value = res.json.url;
          setPreview(res.json.url);
          setStatus('Gambar terunggah: ' + res.json.filename);
        } else {
          setStatus(res.json.error || 'Unggahan gagal.', true);
        }
      })
      .catch(function (err) {
        uploadBtn.disabled = false;
        setStatus('Unggahan gagal: ' + err.message, true);
      });
  });
})();
`;

/** Penyunting artikel: WYSIWYG ringan tanpa dependensi + tampilan sumber HTML. */
const EDITOR_SCRIPT = `
(function () {
  var shell = document.getElementById('editor-shell');
  var canvas = document.getElementById('editor-canvas');
  var source = document.getElementById('content-source');
  var hidden = document.getElementById('content');
  var modeLabel = document.getElementById('editor-mode');
  var countLabel = document.getElementById('editor-count');
  var form = document.querySelector('form.card');
  if (!shell || !canvas || !source || !hidden) return;

  var mode = 'visual';
  canvas.innerHTML = hidden.value || '<p></p>';

  function countWords() {
    var text = (mode === 'source' ? source.value : canvas.textContent) || '';
    var words = text.replace(/<[^>]*>/g, ' ').trim().split(/\\s+/).filter(Boolean).length;
    countLabel.textContent = words + ' kata';
  }

  function syncFromCanvas() {
    hidden.value = canvas.innerHTML.trim();
    countWords();
  }

  function syncFromSource() {
    canvas.innerHTML = source.value;
    syncFromCanvas();
  }

  function insertHtml(html) {
    canvas.focus();
    document.execCommand('insertHTML', false, html);
    syncFromCanvas();
  }

  function uploadImage(file) {
    var csrf = form.querySelector('input[name="csrf"]');
    var data = new FormData();
    data.append('csrf', csrf ? csrf.value : '');
    data.append('file', file);
    var temp = document.createElement('img');
    temp.src = URL.createObjectURL(file);
    temp.alt = '';
    canvas.appendChild(temp);
    fetch('/admin/upload', { method: 'POST', body: data, credentials: 'same-origin' })
      .then(function (res) { return res.json().then(function (j) { return { ok: res.ok, json: j }; }); })
      .then(function (res) {
        if (res.ok && res.json.url) {
          temp.src = res.json.url;
          syncFromCanvas();
        } else {
          temp.remove();
          syncFromCanvas();
          alert(res.json.error || 'Unggahan gambar gagal.');
        }
      })
      .catch(function (err) {
        temp.remove();
        syncFromCanvas();
        alert('Unggahan gambar gagal: ' + err.message);
      });
  }

  function pickImage() {
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,image/jpeg,image/webp,image/gif';
    input.addEventListener('change', function () {
      var file = input.files && input.files[0];
      if (!file) return;
      if (file.size > 15 * 1024 * 1024) {
        alert('Berkas terlalu besar (maksimal 15 MB).');
        return;
      }
      uploadImage(file);
    });
    input.click();
  }

  function insertLink() {
    var url = window.prompt('Alamat URL tautan:', 'https://');
    if (!url) return;
    var selected = window.getSelection().toString();
    if (selected) {
      document.execCommand('createLink', false, url);
    } else {
      insertHtml('<a href="' + url.replace(/"/g, '%22') + '">' + url + '</a>');
    }
    syncFromCanvas();
  }

  function insertTable() {
    var size = window.prompt('Ukuran tabel (baris x kolom):', '3x2');
    if (!size) return;
    var parts = size.toLowerCase().split('x');
    var rows = Math.max(1, Math.min(20, parseInt(parts[0], 10) || 3));
    var cols = Math.max(1, Math.min(10, parseInt(parts[1], 10) || 2));
    var html = '<table><tbody>';
    for (var r = 0; r < rows; r += 1) {
      html += '<tr>';
      for (var c = 0; c < cols; c += 1) {
        html += r === 0 ? '<th>Judul ' + (c + 1) + '</th>' : '<td>Isi</td>';
      }
      html += '</tr>';
    }
    html += '</tbody></table><p></p>';
    insertHtml(html);
  }

  function cleanHtml() {
    var raw = (mode === 'source' ? source.value : canvas.innerHTML).replace(/<!--[\\s\\S]*?-->/g, '');
    var doc = new DOMParser().parseFromString(raw, 'text/html');
    var body = doc.body;
    Array.prototype.forEach.call(body.querySelectorAll('*'), function (el) {
      el.removeAttribute('style');
      el.removeAttribute('class');
      el.removeAttribute('id');
      el.removeAttribute('dir');
    });
    Array.prototype.forEach.call(body.querySelectorAll('p,div,span,h1,h2,h3,h4,h5,h6,li,blockquote,strong,em'), function (el) {
      if (!el.textContent.trim() && !el.querySelector('img,video,iframe,table,br')) {
        el.remove();
      }
    });
    var cleaned = body.innerHTML.replace(/[ \\t]+/g, ' ').trim();
    canvas.innerHTML = cleaned || '<p></p>';
    source.value = canvas.innerHTML;
    syncFromCanvas();
  }

  function toggleSource() {
    if (mode === 'visual') {
      source.value = canvas.innerHTML;
      canvas.hidden = true;
      source.hidden = false;
      mode = 'source';
      modeLabel.textContent = 'Sumber HTML';
      source.focus();
    } else {
      canvas.innerHTML = source.value;
      source.hidden = true;
      canvas.hidden = false;
      mode = 'visual';
      modeLabel.textContent = 'Visual';
      syncFromCanvas();
      canvas.focus();
    }
    countWords();
  }

  shell.querySelector('.editor-toolbar').addEventListener('click', function (event) {
    var btn = event.target.closest('button[data-cmd]');
    if (!btn) return;
    event.preventDefault();
    var cmd = btn.getAttribute('data-cmd');
    if (cmd === 'source') return toggleSource();
    if (cmd === 'clean') return cleanHtml();
    if (mode === 'source') {
      canvas.innerHTML = source.value;
      canvas.hidden = false;
      source.hidden = true;
      mode = 'visual';
      modeLabel.textContent = 'Visual';
      syncFromCanvas();
    }
    if (cmd === 'image') return pickImage();
    if (cmd === 'createLink') return insertLink();
    if (cmd === 'table') return insertTable();
    canvas.focus();
    document.execCommand(cmd, false, btn.getAttribute('data-value') || null);
    syncFromCanvas();
  });

  canvas.addEventListener('input', function () {
    hidden.value = canvas.innerHTML.trim();
    countWords();
  });

  source.addEventListener('input', countWords);

  canvas.addEventListener('keydown', function (event) {
    if (event.key === 'Tab') {
      event.preventDefault();
      document.execCommand('insertHTML', false, '&nbsp;&nbsp;&nbsp;&nbsp;');
      syncFromCanvas();
    }
  });

  canvas.addEventListener('paste', function (event) {
    var html = event.clipboardData && event.clipboardData.getData('text/html');
    var plain = event.clipboardData && event.clipboardData.getData('text/plain');
    if (!html && !plain) return;
    event.preventDefault();
    if (html) {
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var body = doc.body;
      Array.prototype.forEach.call(body.querySelectorAll('*'), function (el) {
        el.removeAttribute('style');
        el.removeAttribute('class');
        el.removeAttribute('id');
      });
      document.execCommand('insertHTML', false, body.innerHTML);
    } else {
      document.execCommand('insertText', false, plain);
    }
    syncFromCanvas();
  });

  if (form) {
    form.addEventListener('submit', function () {
      if (mode === 'source') canvas.innerHTML = source.value;
      hidden.value = canvas.innerHTML.trim();
    });
  }

  syncFromCanvas();
})();
`;

function postFormScript() {
  return '<script>' + POST_FORM_SCRIPT + EDITOR_SCRIPT + '</' + 'script>';
}

function nowIso() {
  return new Date().toISOString();
}

function makeUniqueSlug(desired, ignoreId = null) {
  const base = slugify(desired) || 'artikel-' + Date.now().toString(36);
  let candidate = base;
  let i = 2;
  for (;;) {
    const row = db
      .prepare('SELECT id FROM posts WHERE slug = ?')
      .get(candidate);
    const cat = db.prepare('SELECT id FROM categories WHERE slug = ?').get(candidate);
    if ((!row || String(row.id) === String(ignoreId)) && (!cat || String(cat.id) === String(ignoreId))) return candidate;
    candidate = base + '-' + i;
    i += 1;
  }
}

async function handleSavePost(req, res, user, id = null) {
  const form = await readForm(req);
  if (!verifyCsrf(user, form.csrf)) {
    html(res, 403, adminLayout({ user, active: 'posts', title: 'Ditolak', body: '<div class="err">Token keamanan tidak valid. Muat ulang formulir.</div>' }));
    return;
  }

  const title = String(form.title || '').trim();
  if (!title) {
    const post = id ? db.prepare('SELECT * FROM posts WHERE id = ?').get(Number(id)) : null;
    return html(res, 400, postForm({ user, post, error: 'Judul wajib diisi.' }));
  }

  const slug = makeUniqueSlug(String(form.slug || '').trim() || title, id);
  const excerpt = String(form.excerpt || '').trim() || excerptFrom(stripTags(String(form.content || '')));
  const content = String(form.content || '');
  const image = String(form.image || '').trim();
  const status = form.status === 'draft' ? 'draft' : 'publish';
  const categoryId = form.category_id ? Number(form.category_id) : null;

  if (id) {
    const existing = db.prepare('SELECT * FROM posts WHERE id = ?').get(Number(id));
    if (!existing) return notFoundPage(res, user, 'Artikel tidak ditemukan.');
    db.prepare(
      'UPDATE posts SET title=?, slug=?, excerpt=?, content=?, image=?, category_id=?, status=?, updated_at=? WHERE id=?',
    ).run(title, slug, excerpt, content, image, categoryId, status, nowIso(), Number(id));
    setFlash(res, 'Perubahan disimpan.');
    redirect(res, '/admin/posts/' + id + '/edit');
    return;
  }

  const info = db
    .prepare(
      'INSERT INTO posts (title, slug, excerpt, content, image, category_id, author_id, author_name, status, published_at, updated_at) ' +
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .run(title, slug, excerpt, content, image, categoryId, user.id, user.display_name || user.username, status, nowIso(), nowIso());
  setFlash(res, 'Artikel baru tersimpan.');
  redirect(res, '/admin/posts/' + Number(info.lastInsertRowid) + '/edit');
}

/** Unggah gambar dari formulir artikel: multipart, validasi, simpan ke /uploads/<tahun>/<bulan>/. */
async function handleUpload(req, res, user) {
  if (IS_READ_ONLY) {
    return json(res, 400, { error: 'Demo read-only: unggah berkas tidak tersedia.' });
  }
  // Di serverless, berkas disimpan ke /tmp (dapat ditulis) dan dilayani lewat rute dinamis.
  const uploadsRoot = process.env.VERCEL === '1'
    ? path.join(os.tmpdir(), 'ge-media', 'uploads')
    : path.join(APP_PUBLIC_DIR, 'uploads');
  try {
    const { fields, files } = await readMultipart(req, 16 * 1024 * 1024);
    if (!verifyCsrf(user, fields.csrf)) {
      return json(res, 403, { error: 'Token keamanan tidak valid. Muat ulang halaman.' });
    }
    const file = files.find((f) => f.name === 'file');
    if (!file || !file.data || !file.data.length) {
      return json(res, 400, { error: 'Tidak ada berkas yang dikirim.' });
    }

    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.contentType)) {
      return json(res, 400, { error: 'Format harus JPG, PNG, WebP, atau GIF (terima: ' + file.contentType + ').' });
    }

    const extension = safeExtension(file.filename, file.contentType);
    if (!extension) {
      return json(res, 400, { error: 'Ekstensi berkas tidak dikenali.' });
    }

    // Penanda JPEG/PNG/WebP/GIF sederhana.
    const sig = file.data.subarray(0, 4);
    const isJpeg = sig[0] === 0xff && sig[1] === 0xd8;
    const isPng = sig[0] === 0x89 && sig[1] === 0x50;
    const isGif = sig[0] === 0x47 && sig[1] === 0x49;
    const isWebp = sig[0] === 0x52 && sig[1] === 0x49 && file.data.subarray(8, 12).toString('ascii') === 'WEBP';
    if (!isJpeg && !isPng && !isGif && !isWebp) {
      return json(res, 400, { error: 'Isi berkas bukan gambar yang dikenali.' });
    }

    // Serverless + token Blob: unggah ke Vercel Blob agar persisten antar instans.
    if (process.env.VERCEL === '1' && process.env.BLOB_READ_WRITE_TOKEN) {
      try {
        const { put } = await import('@vercel/blob');
        const now = new Date();
        const folder =
          String(now.getFullYear()) +
          '/' +
          String(now.getMonth() + 1).padStart(2, '0');
        // Ukuran piksel disimpan di nama berkas (mis. abc123-1600x1099.jpg) supaya
        // meta og:image:width/height tetap tersedia tanpa membaca berkas saat render.
        const dim = readImageSize(file.data);
        const suffix = dim && dim.width && dim.height ? '-' + dim.width + 'x' + dim.height : '';
        const blobPath =
          'uploads/' + folder + '/' + crypto.randomBytes(10).toString('hex') + suffix + extension;
        const blob = await put(blobPath, file.data, {
          access: 'public',
          addRandomSuffix: false,
          token: process.env.BLOB_READ_WRITE_TOKEN,
        });
        return json(res, 200, {
          url: blob.url,
          filename: path.basename(blob.pathname),
          size: file.data.length,
          width: dim ? dim.width : null,
          height: dim ? dim.height : null,
          storage: 'blob',
        });
      } catch (err) {
        return json(res, 500, { error: 'Unggahan ke penyimpanan gagal: ' + err.message });
      }
    }

    const url = saveUpload(file.data, extension, uploadsRoot);
    return json(res, 200, { url, filename: path.basename(url), size: file.data.length });
  } catch (err) {
    return json(res, 400, { error: err.message || 'Unggahan gagal.' });
  }
}

const ROLE_LABELS = {
  admin: 'Administrator',
  editor: 'Editor',
  author: 'Penulis',
};

function isAdmin(user) {
  return Boolean(user && user.role === 'admin');
}

function adminOnly(res, user) {
  if (isAdmin(user)) return true;
  html(
    res,
    403,
    adminLayout({
      user,
      active: '',
      title: 'Ditolak',
      body: '<h1 class="page">Ditolak</h1><p class="sub">Halaman ini hanya untuk administrator.</p><a class="btn" href="/admin/">Kembali ke dasbor</a>',
    }),
  );
  return false;
}

function roleBadge(role) {
  const key = ROLE_LABELS[role] ? role : 'author';
  return '<span class="badge role-' + key + '">' + h(ROLE_LABELS[key]) + '</span>';
}

function usersPage(req, res, user) {
  if (!adminOnly(res, user)) return;
  const rows = db
    .prepare(
      'SELECT u.*, (SELECT COUNT(*) FROM posts p WHERE p.author_id = u.id) AS post_count ' +
        'FROM users u ORDER BY u.id ASC',
    )
    .all();

  const htmlRows = rows
    .map((u) => {
      const self = Number(u.id) === Number(user.id);
      return (
        '<tr>' +
        '<td><div class="user-cell"><span class="user-avatar">' + h((u.display_name || u.username).slice(0, 1).toUpperCase()) + '</span>' +
        '<div><strong>' + h(u.display_name || u.username) + '</strong><small>@' + h(u.username) + '</small></div></div></td>' +
        '<td>' + h(u.email || '-') + '</td>' +
        '<td>' + roleBadge(u.role) + '</td>' +
        '<td>' + formatNumber(u.post_count) + '</td>' +
        '<td><div class="row-actions">' +
        '<a class="btn lite sm" href="/admin/users/' + u.id + '/edit">Ubah</a>' +
        (self
          ? '<span class="badge live">Sesi ini</span>'
          : '<form method="post" action="/admin/users/' + u.id + '/delete" onsubmit="return confirm(\'Hapus pengguna ini? Artikel yang sudah ditulis tetap tersimpan.\')" style="display:inline">' +
            '<input type="hidden" name="csrf" value="' + h(csrfToken(user)) + '">' +
            '<button class="btn danger sm" type="submit">Hapus</button></form>') +
        '</div></td></tr>'
      );
    })
    .join('');

  const body =
    '<section class="dash-hero"><div><p class="dash-eyebrow">Akses</p><h1 class="page">Pengguna</h1>' +
    '<p class="sub">' + formatNumber(rows.length) + ' pengguna terdaftar. Tambahkan penulis agar banyak yang bisa menyusun berita.</p></div>' +
    '<div class="dash-hero-actions"><a class="btn" href="/admin/users/new">Tambah pengguna</a></div></section>' +
    '<div class="card"><div class="section-head"><div><h2>Daftar pengguna</h2><p>Kelola akun, peran, dan akses menulis.</p></div></div>' +
    '<div class="table-wrap"><table class="users-table"><thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th>Artikel</th><th></th></tr></thead>' +
    '<tbody>' + (htmlRows || '<tr class="empty-row"><td colspan="5">Belum ada pengguna.</td></tr>') + '</tbody></table></div></div>';

  html(res, 200, adminLayout({ user, active: 'users', title: 'Pengguna', body, flash: flashFrom(req) }));
}

function userForm(req, res, user, id = null) {
  if (!adminOnly(res, user)) return;
  const target = id ? db.prepare('SELECT * FROM users WHERE id = ?').get(Number(id)) : null;
  if (id && !target) return notFoundPage(res, user, 'Pengguna tidak ditemukan.');
  const isEdit = Boolean(target);
  const error = String(req.url || '').includes('err=') ? '1' : '';

  const selectedRole = target ? target.role : 'author';
  const roleOptions = Object.keys(ROLE_LABELS)
    .map(
      (key) =>
        '<option value="' + key + '"' + (selectedRole === key ? ' selected' : '') + '>' + h(ROLE_LABELS[key]) + '</option>',
    )
    .join('');

  const body =
    '<section class="dash-hero"><div><p class="dash-eyebrow">Akses</p><h1 class="page">' + (isEdit ? 'Ubah pengguna' : 'Pengguna baru') + '</h1>' +
    '<p class="sub">' + (isEdit ? 'Memperbarui akun @' + h(target.username) : 'Buat akun baru untuk penulis berita.') + '</p></div>' +
    (isEdit ? '<div class="dash-hero-actions"><a class="btn lite" href="/admin/users">Semua pengguna</a></div>' : '') + '</section>' +
    (error ? '<div class="err">Periksa kembali isian formulir.</div>' : '') +
    '<form method="post" action="/admin/users' + (isEdit ? '/' + target.id : '') + '" class="card">' +
    '<input type="hidden" name="csrf" value="' + h(csrfToken(user)) + '">' +
    '<div class="grid g3">' +
    '<div><label class="fld" for="display_name">Nama tampilan</label><input type="text" id="display_name" name="display_name" value="' + h(target ? target.display_name : '') + '" placeholder="Nama penulis" required></div>' +
    '<div><label class="fld" for="username">Nama pengguna</label><input type="text" id="username" name="username" value="' + h(target ? target.username : '') + '" placeholder="mis. redaksi02" required' + (isEdit ? ' readonly' : '') + '></div>' +
    '<div><label class="fld" for="email">Email</label><input type="email" id="email" name="email" value="' + h(target ? target.email : '') + '" placeholder="nama@situs.com"></div>' +
    '</div>' +
    '<div class="grid g3" style="margin-top:16px">' +
    '<div><label class="fld" for="role">Peran</label><select id="role" name="role">' + roleOptions + '</select></div>' +
    '<div><label class="fld" for="password">Kata sandi</label><input type="password" id="password" name="password" autocomplete="new-password" placeholder="' + (isEdit ? 'Kosongkan bila tidak diubah' : 'Minimal 8 karakter') + '"' + (isEdit ? '' : ' required') + '></div>' +
    '<div class="user-hint"><label class="fld">Catatan</label><p>Administrator dapat mengelola semua bagian. Editor dan Penulis dapat menulis artikel.</p></div>' +
    '</div>' +
    '<div style="margin-top:20px;display:flex;gap:10px"><button class="btn" type="submit">Simpan pengguna</button>' +
    '<a class="btn lite" href="/admin/users">Batal</a></div>' +
    '</form>';

  html(res, 200, adminLayout({ user, active: 'users', title: isEdit ? 'Ubah pengguna' : 'Pengguna baru', body, flash: '' }));
}

async function handleSaveUser(req, res, user, id = null) {
  if (!adminOnly(res, user)) return;
  const form = await readForm(req);
  if (!verifyCsrf(user, form.csrf)) {
    return html(res, 403, '<p>Token tidak valid.</p><a href="/admin/users">Kembali</a>');
  }

  const displayName = String(form.display_name || '').trim();
  const username = String(form.username || '').trim();
  const email = String(form.email || '').trim();
  const role = ROLE_LABELS[String(form.role || '')] ? String(form.role) : 'author';
  const password = String(form.password || '');

  const back = id ? '/admin/users/' + id + '/edit?err=1' : '/admin/users/new?err=1';

  if (!displayName || !username) {
    setFlash(res, 'Nama tampilan dan nama pengguna wajib diisi.');
    return redirect(res, back);
  }
  if (!/^[a-zA-Z0-9._-]{3,32}$/.test(username)) {
    setFlash(res, 'Nama pengguna 3-32 karakter: huruf, angka, titik, garis bawah, atau strip.');
    return redirect(res, back);
  }
  if (!id && password.length < 8) {
    setFlash(res, 'Kata sandi minimal 8 karakter.');
    return redirect(res, back);
  }
  if (id && password && password.length < 8) {
    setFlash(res, 'Kata sandi baru minimal 8 karakter.');
    return redirect(res, back);
  }

  const clash = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (clash && String(clash.id) !== String(id)) {
    setFlash(res, 'Nama pengguna sudah dipakai akun lain.');
    return redirect(res, back);
  }

  if (id) {
    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(id));
    if (!target) return notFoundPage(res, user, 'Pengguna tidak ditemukan.');

    if (target.role === 'admin' && role !== 'admin') {
      const admins = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'").get().n;
      if (admins <= 1) {
        setFlash(res, 'Tidak bisa menurunkan administrator terakhir.');
        return redirect(res, back);
      }
    }

    if (password) {
      db.prepare('UPDATE users SET display_name = ?, email = ?, role = ?, password_hash = ? WHERE id = ?')
        .run(displayName, email, role, hashPassword(password), Number(id));
    } else {
      db.prepare('UPDATE users SET display_name = ?, email = ?, role = ? WHERE id = ?')
        .run(displayName, email, role, Number(id));
    }
  } else {
    db.prepare('INSERT INTO users (username, display_name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)')
      .run(username, displayName, email, hashPassword(password), role);
  }

  setFlash(res, id ? 'Pengguna diperbarui.' : 'Pengguna baru dibuat.');
  redirect(res, '/admin/users');
}

async function handleDeleteUser(req, res, user, id) {
  if (!adminOnly(res, user)) return;
  const form = await readForm(req);
  if (!verifyCsrf(user, form.csrf)) {
    return html(res, 403, '<p>Token tidak valid.</p><a href="/admin/users">Kembali</a>');
  }
  if (Number(id) === Number(user.id)) {
    setFlash(res, 'Tidak bisa menghapus akun sendiri.');
    return redirect(res, '/admin/users');
  }
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(id));
  if (target && target.role === 'admin') {
    const admins = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'").get().n;
    if (admins <= 1) {
      setFlash(res, 'Tidak bisa menghapus administrator terakhir.');
      return redirect(res, '/admin/users');
    }
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(Number(id));
  setFlash(res, 'Pengguna dihapus. Artikel lamanya tetap tersimpan.');
  redirect(res, '/admin/users');
}

function notFoundPage(res, user, message) {
  return html(
    res,
    404,
    adminLayout({
      user,
      active: '',
      title: 'Tidak ditemukan',
      body: '<h1 class="page">Tidak ditemukan</h1><p class="sub">' + h(message) + '</p><a class="btn" href="/admin/">Kembali ke dasbor</a>',
    }),
  );
}

async function handleDeletePost(req, res, user, id) {
  const form = await readForm(req);
  if (!verifyCsrf(user, form.csrf)) {
    return html(res, 403, '<p>Token tidak valid.</p><a href="/admin/posts">Kembali</a>');
  }
  db.prepare('DELETE FROM posts WHERE id = ?').run(Number(id));
  setFlash(res, 'Artikel dihapus.');
  redirect(res, '/admin/posts');
}

async function handleToggleStatus(req, res, user, id) {
  const form = await readForm(req);
  if (!verifyCsrf(user, form.csrf)) {
    return html(res, 403, '<p>Token tidak valid.</p><a href="/admin/posts">Kembali</a>');
  }
  const post = db.prepare('SELECT status FROM posts WHERE id = ?').get(Number(id));
  if (post) {
    db.prepare('UPDATE posts SET status = ?, updated_at = ? WHERE id = ?')
      .run(post.status === 'publish' ? 'draft' : 'publish', nowIso(), Number(id));
  }
  redirect(res, '/admin/posts');
}

function categoryPage(req, res, user) {
  const cats = allCategories();
  const rows = cats
    .map((c) => {
      const parent = c.parent_id ? cats.find((x) => Number(x.id) === Number(c.parent_id)) : null;
      return '<tr><td><strong>' + h(c.name) + '</strong><br><small>/category/' + u(c.slug) + '/</small></td>' +
        '<td>' + h(parent ? parent.name : '-') + '</td>' +
        '<td>' + formatNumber(c.post_count) + '</td>' +
        '<td><a class="btn lite sm" href="/admin/categories/' + c.id + '/edit">Ubah</a> ' +
        '<form method="post" action="/admin/categories/' + c.id + '/delete" style="display:inline" onsubmit="return confirm(\'Hapus kategori ini?\')">' +
        '<input type="hidden" name="csrf" value="' + h(csrfToken(user)) + '">' +
        '<button class="btn danger sm" type="submit">Hapus</button></form></td></tr>';
    })
    .join('');

  const body =
    '<section class="dash-hero"><div><p class="dash-eyebrow">Struktur</p><h1 class="page">Kategori</h1>' +
    '<p class="sub">' + formatNumber(cats.length) + ' kategori aktif untuk mengorganisasi konten.</p></div></section>' +
    '<div class="card"><form method="post" action="/admin/categories" style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">' +
    '<input type="hidden" name="csrf" value="' + h(csrfToken(user)) + '">' +
    '<div style="flex:1;min-width:180px"><label class="fld">Nama</label><input type="text" name="name" required></div>' +
    '<div style="flex:1;min-width:150px"><label class="fld">Slug</label><input type="text" name="slug" placeholder="otomatis"></div>' +
    '<div style="flex:1;min-width:170px"><label class="fld">Induk</label><select name="parent_id">' +
    '<option value="">- Tanpa induk -</option>' +
    cats.filter((c) => !c.parent_id).map((c) => '<option value="' + c.id + '">' + h(c.name) + '</option>').join('') +
    '</select></div><button class="btn" type="submit">Tambah</button></form></div>' +
    '<div class="card"><div class="section-head"><div><h2>Semua kategori</h2><p>Struktur induk, slug, dan jumlah artikel.</p></div></div><div class="table-wrap"><table><thead><tr><th>Nama</th><th>Induk</th><th>Artikel</th><th></th></tr></thead><tbody>' + (rows || '<tr class="empty-row"><td colspan="4">Belum ada kategori.</td></tr>') + '</tbody></table></div></div>';

  return adminLayout({ user, active: 'categories', title: 'Kategori', body, flash: flashFrom(req) });
}

async function handleSaveCategory(req, res, user, id = null) {
  const form = await readForm(req);
  if (!verifyCsrf(user, form.csrf)) {
    return html(res, 403, '<p>Token tidak valid.</p><a href="/admin/categories">Kembali</a>');
  }
  const name = String(form.name || '').trim();
  if (!name) {
    setFlash(res, 'Nama kategori wajib diisi.');
    return redirect(res, id ? '/admin/categories/' + id + '/edit' : '/admin/categories');
  }
  const slug = slugify(String(form.slug || '').trim() || name) || 'kategori-' + Date.now();
  const parentId = form.parent_id ? Number(form.parent_id) : null;
  const description = String(form.description || '').trim();

  const clash = db.prepare('SELECT id FROM categories WHERE slug = ?').get(slug);
  if (clash && String(clash.id) !== String(id)) {
    setFlash(res, 'Slug sudah dipakai kategori lain.');
    return redirect(res, id ? '/admin/categories/' + id + '/edit' : '/admin/categories');
  }

  if (id) {
    db.prepare('UPDATE categories SET name = ?, slug = ?, parent_id = ?, description = ? WHERE id = ?')
      .run(name, slug, parentId, description, Number(id));
  } else {
    db.prepare('INSERT INTO categories (name, slug, parent_id, description) VALUES (?, ?, ?, ?)')
      .run(name, slug, parentId, description);
  }
  setFlash(res, 'Kategori disimpan.');
  redirect(res, '/admin/categories');
}

async function handleDeleteCategory(req, res, user, id) {
  const form = await readForm(req);
  if (!verifyCsrf(user, form.csrf)) {
    return html(res, 403, '<p>Token tidak valid.</p><a href="/admin/categories">Kembali</a>');
  }
  db.prepare('DELETE FROM categories WHERE id = ?').run(Number(id));
  setFlash(res, 'Kategori dihapus. Artikel terkait menjadi tanpa kategori.');
  redirect(res, '/admin/categories');
}

function categoryForm(req, res, user, id) {
  const cat = getCategory(id);
  if (!cat) return notFoundPage(res, user, 'Kategori tidak ditemukan.');
  const cats = allCategories();
  const parents = cats
    .filter((c) => Number(c.id) !== Number(cat.id))
    .map((c) => '<option value="' + c.id + '"' + (Number(c.id) === Number(cat.parent_id) ? ' selected' : '') + '>' + h(c.name) + '</option>')
    .join('');
  const body =
    '<h1 class="page">Ubah kategori</h1><p class="sub">/' + h(cat.slug) + '/</p>' +
    '<form class="card" method="post" action="/admin/categories/' + cat.id + '">' +
    '<input type="hidden" name="csrf" value="' + h(csrfToken(user)) + '">' +
    '<div class="grid"><div><label class="fld">Nama</label><input type="text" name="name" required value="' + h(cat.name) + '"></div>' +
    '<div class="grid g3"><div><label class="fld">Slug</label><input type="text" name="slug" value="' + h(cat.slug) + '"></div>' +
    '<div><label class="fld">Induk</label><select name="parent_id"><option value="">- Tanpa induk -</option>' + parents + '</select></div></div>' +
    '<div><label class="fld">Deskripsi</label><textarea name="description" rows="3">' + h(cat.description) + '</textarea></div>' +
    '<div><button class="btn" type="submit">Simpan</button> <a class="btn lite" href="/admin/categories">Batal</a></div>' +
    '</div></form>';
  return adminLayout({ user, active: 'categories', title: 'Ubah kategori', body, flash: '' });
}

function pagesList(req, res, user) {
  const pages = db.prepare('SELECT * FROM pages ORDER BY id ASC').all();
  const rows = pages
    .map(
      (p) =>
        '<tr><td><strong>' + h(p.title) + '</strong><br><small>/' + u(p.slug) + '/</small></td>' +
        '<td>' + h(String(p.updated_at).slice(0, 16).replace('T', ' ')) + '</td>' +
        '<td><a class="btn lite sm" href="/admin/pages/' + p.id + '/edit">Ubah</a> ' +
        '<a class="btn sm" href="/' + u(p.slug) + '/" target="_blank">Buka</a></td></tr>',
    )
    .join('');
  const body =
    '<section class="dash-hero"><div><p class="dash-eyebrow">Halaman</p><h1 class="page">Halaman</h1>' +
    '<p class="sub">Halaman statis seperti Tentang Kami dan Pedoman Media Siber.</p></div>' +
    '<div class="dash-hero-actions"><a class="btn" href="/admin/pages/new">Halaman baru</a></div></section>' +
    '<div class="card"><div class="section-head"><div><h2>Daftar halaman</h2><p>Kelola halaman statis situs.</p></div></div><div class="table-wrap"><table><thead><tr><th>Judul</th><th>Diperbarui</th><th></th></tr></thead><tbody>' +
    (rows || '<tr class="empty-row"><td colspan="3">Belum ada halaman.</td></tr>') +
    '</tbody></table></div></div>';
  return adminLayout({ user, active: 'pages', title: 'Halaman', body, flash: flashFrom(req) });
}

function pageForm(req, res, user, id = null) {
  const page = id ? db.prepare('SELECT * FROM pages WHERE id = ?').get(Number(id)) : null;
  const error = String(req.url || '').includes('err=') ? '1' : '';
  const body =
    '<h1 class="page">' + (page ? 'Ubah halaman' : 'Halaman baru') + '</h1>' +
    (error ? '<div class="err">Judul wajib diisi.</div>' : '') +
    '<form class="card" method="post" action="/admin/pages' + (page ? '/' + page.id : '') + '">' +
    '<input type="hidden" name="csrf" value="' + h(csrfToken(user)) + '">' +
    '<div class="grid"><div><label class="fld">Judul</label><input type="text" name="title" required value="' + h(page ? page.title : '') + '"></div>' +
    '<div class="grid g3"><div><label class="fld">Slug</label><input type="text" name="slug" placeholder="otomatis" value="' + h(page ? page.slug : '') + '"></div>' +
    '<div><label class="fld">Status</label><select name="status">' +
    '<option value="publish"' + (page && page.status === 'publish' ? ' selected' : '') + '>Terbit</option>' +
    '<option value="draft"' + (page && page.status === 'draft' ? ' selected' : '') + '>Draf</option></select></div></div>' +
    '<div><label class="fld">Isi (HTML)</label><textarea class="big" name="content">' + h(page ? page.content : '') + '</textarea></div>' +
    '<div><button class="btn" type="submit">Simpan</button> <a class="btn lite" href="/admin/pages">Batal</a></div>' +
    '</div></form>';
  return adminLayout({ user, active: 'pages', title: page ? 'Ubah halaman' : 'Halaman baru', body, flash: '' });
}

async function handleSavePage(req, res, user, id = null) {
  const form = await readForm(req);
  if (!verifyCsrf(user, form.csrf)) {
    return html(res, 403, '<p>Token tidak valid.</p><a href="/admin/pages">Kembali</a>');
  }
  const title = String(form.title || '').trim();
  if (!title) return redirect(res, '/admin/pages/new?err=1');
  const slug = slugify(String(form.slug || '').trim() || title) || 'halaman-' + Date.now();
  const content = String(form.content || '');
  const status = form.status === 'draft' ? 'draft' : 'publish';
  const stamp = nowIso();

  if (id) {
    db.prepare('UPDATE pages SET title = ?, slug = ?, content = ?, status = ?, updated_at = ? WHERE id = ?')
      .run(title, slug, content, status, stamp, Number(id));
  } else {
    const clash = db.prepare('SELECT id FROM pages WHERE slug = ?').get(slug);
    const finalSlug = clash ? slug + '-' + Date.now().toString(36) : slug;
    db.prepare('INSERT INTO pages (title, slug, content, status, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run(title, finalSlug, content, status, stamp);
  }
  setFlash(res, 'Halaman disimpan.');
  redirect(res, '/admin/pages');
}

async function handleDeletePage(req, res, user, id) {
  const form = await readForm(req);
  if (!verifyCsrf(user, form.csrf)) {
    return html(res, 403, '<p>Token tidak valid.</p><a href="/admin/pages">Kembali</a>');
  }
  db.prepare('DELETE FROM pages WHERE id = ?').run(Number(id));
  setFlash(res, 'Halaman dihapus.');
  redirect(res, '/admin/pages');
}

const SETTING_FIELDS = [
  ['site_name', 'Nama situs', 'text'],
  ['site_tagline', 'Tagline', 'text'],
  ['site_short', 'Nama singkat', 'text'],
  ['base_url', 'Alamat situs (mis. https://gemedianews.com)', 'text'],
  ['logo', 'Logo situs', 'image'],
  ['footer_logo', 'Logo footer', 'image'],
  ['banner_image', 'Banner atas', 'image'],
  ['footer_copyright', 'Teks hak cipta', 'text'],
  ['editor_name', 'Nama editor', 'text'],
  ['posts_per_page', 'Artikel per halaman', 'number'],
  ['popular_limit', 'Jumlah artikel terpopuler', 'number'],
  ['slider_limit', 'Jumlah slide beranda', 'number'],
  ['sidebar_left_category', 'Slug kategori sidebar kiri', 'text'],
  ['sidebar_left_title', 'Judul widget sidebar kiri', 'text'],
  ['sidebar_right_category', 'Slug kategori sidebar kanan', 'text'],
  ['sidebar_right_title', 'Judul widget sidebar kanan', 'text'],
  ['home_bottom_category', 'Slug kategori slider bawah beranda', 'text'],
  ['social_facebook', 'Facebook', 'text'],
  ['social_twitter', 'Twitter / X', 'text'],
  ['social_instagram', 'Instagram', 'text'],
  ['social_telegram', 'Telegram', 'text'],
  ['social_youtube', 'YouTube', 'text'],
];

/** Bidang gambar pada pengaturan situs: unggah berkas + pratinjau langsung. */
function imageSettingField(key, label, value) {
  const current = String(value || '').trim();
  const hasImage = Boolean(current);
  return (
    '<div class="setting-image"><label class="fld" for="' + key + '">' + h(label) + '</label>' +
    '<div class="imgpick imgpick-setting" data-imgpick>' +
    '<img class="imgpick-preview" data-preview src="' + h(hasImage ? current : '') + '" alt="Pratinjau ' + h(label) + '"' + (hasImage ? '' : ' hidden') + '>' +
    '<div class="imgpick-actions">' +
    '<input type="file" class="imgpick-file" data-file accept="image/png,image/jpeg,image/webp,image/gif" aria-label="Pilih berkas ' + h(label) + '">' +
    '<label class="imgpick-or">atau tempel URL</label>' +
    '<input type="text" id="' + key + '" name="' + key + '" data-url value="' + h(current) + '" placeholder="/img/logo.png atau https://...">' +
    '<button type="button" class="btn lite sm" data-clear' + (hasImage ? '' : ' hidden') + '>Hapus gambar</button>' +
    '<div class="imgpick-foot"><button type="button" class="btn sm" data-upload>Unggah gambar</button>' +
    '<span class="imgpick-status" data-status></span></div>' +
    '</div></div>' +
    '<p class="hint">JPG/PNG/WebP/GIF, maks. 15 MB. Pratinjau tampil setelah berkas dipilih atau URL diisi.</p>' +
    '</div>'
  );
}

/** Skrip pengaturan: unggah & pratinjau untuk setiap bidang gambar. */
const SETTINGS_FORM_SCRIPT = `
(function () {
  var form = document.querySelector('form.card');
  if (!form) return;
  var csrf = form.querySelector('input[name="csrf"]');

  function setStatus(wrap, text, isError) {
    var el = wrap.querySelector('[data-status]');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('is-error', Boolean(isError));
    el.classList.toggle('is-ok', Boolean(text) && !isError);
  }

  function setPreview(wrap, src) {
    var img = wrap.querySelector('[data-preview]');
    var clear = wrap.querySelector('[data-clear]');
    if (!img) return;
    if (src) {
      img.src = src;
      img.hidden = false;
      if (clear) clear.hidden = false;
    } else {
      img.removeAttribute('src');
      img.hidden = true;
      if (clear) clear.hidden = true;
    }
  }

  Array.prototype.forEach.call(form.querySelectorAll('[data-imgpick]'), function (wrap) {
    var url = wrap.querySelector('[data-url]');
    var file = wrap.querySelector('[data-file]');
    var upload = wrap.querySelector('[data-upload]');
    var clear = wrap.querySelector('[data-clear]');
    var preview = wrap.querySelector('[data-preview]');
    if (!url || !file || !upload) return;

    if (preview) {
      preview.addEventListener('error', function () {
        setStatus(wrap, 'Gambar tidak bisa dimuat. Periksa URL atau unggah ulang.', true);
      });
    }

    file.addEventListener('change', function () {
      if (!file.files || !file.files[0]) return;
      setPreview(wrap, URL.createObjectURL(file.files[0]));
      setStatus(wrap, 'Berkas dipilih: ' + file.files[0].name + '. Tekan "Unggah gambar".');
    });

    url.addEventListener('input', function () {
      setPreview(wrap, url.value.trim());
      setStatus(wrap, '');
    });

    if (clear) {
      clear.addEventListener('click', function () {
        url.value = '';
        file.value = '';
        setPreview(wrap, '');
        setStatus(wrap, 'Gambar dihapus.');
      });
    }

    upload.addEventListener('click', function () {
      if (!file.files || !file.files[0]) {
        setStatus(wrap, 'Pilih berkas gambar terlebih dahulu.', true);
        return;
      }
      if (file.files[0].size > 15 * 1024 * 1024) {
        setStatus(wrap, 'Berkas terlalu besar (maksimal 15 MB).', true);
        return;
      }
      var data = new FormData();
      data.append('csrf', csrf ? csrf.value : '');
      data.append('file', file.files[0]);
      upload.disabled = true;
      setStatus(wrap, 'Mengunggah...');

      fetch('/admin/upload', { method: 'POST', body: data, credentials: 'same-origin' })
        .then(function (res) { return res.json().then(function (j) { return { ok: res.ok, json: j }; }); })
        .then(function (res) {
          upload.disabled = false;
          if (res.ok && res.json.url) {
            url.value = res.json.url;
            setPreview(wrap, res.json.url);
            setStatus(wrap, 'Gambar terunggah: ' + res.json.filename);
          } else {
            setStatus(wrap, res.json.error || 'Unggahan gagal.', true);
          }
        })
        .catch(function (err) {
          upload.disabled = false;
          setStatus(wrap, 'Unggahan gagal: ' + err.message, true);
        });
    });
  });
})();
`;

function settingsPage(req, res, user) {
  const settings = getSettings();
  const fields = SETTING_FIELDS.map(([key, label, type]) => {
    if (type === 'image') return imageSettingField(key, label, settings[key] || '');
    return (
      '<div><label class="fld" for="' + key + '">' + h(label) + '</label>' +
      '<input type="' + type + '" id="' + key + '" name="' + key + '" value="' + h(settings[key] || '') + '"></div>'
    );
  }).join('');

  const body =
    '<section class="dash-hero"><div><p class="dash-eyebrow">Konfigurasi</p><h1 class="page">Pengaturan situs</h1>' +
    '<p class="sub">Identitas, navigasi sidebar, dan tautan sosial.</p></div></section>' +
    '<form class="card" method="post" action="/admin/settings">' +
    '<input type="hidden" name="csrf" value="' + h(csrfToken(user)) + '">' +
    '<div class="grid g3">' + fields + '</div>' +
    '<div style="margin-top:20px;display:flex;gap:10px"><button class="btn" type="submit">Simpan pengaturan</button></div></form>';

  return adminLayout({
    user,
    active: 'settings',
    title: 'Pengaturan',
    body: body + '<script>' + SETTINGS_FORM_SCRIPT + '</' + 'script>',
    flash: flashFrom(req),
  });
}

async function handleSaveSettings(req, res, user) {
  const form = await readForm(req);
  if (!verifyCsrf(user, form.csrf)) {
    return html(res, 403, '<p>Token tidak valid.</p><a href="/admin/settings">Kembali</a>');
  }
  const map = {};
  for (const [key] of SETTING_FIELDS) map[key] = String(form[key] || '');
  setSettings(map);
  setFlash(res, 'Pengaturan disimpan.');
  redirect(res, '/admin/settings');
}

/* ------------------------------------------------------------------ */
/* Router                                                             */
/* ------------------------------------------------------------------ */

export async function adminRoutes(req, res, pathname, url) {
  ensureAdminUser();
  const method = req.method === 'HEAD' ? 'GET' : req.method;

  if (pathname === '/admin/login' || pathname === '/admin/login/') {
    if (method === 'POST') return handleLogin(req, res);
    return renderLogin(req, res);
  }

  if (pathname === '/admin/logout' || pathname === '/admin/logout/') {
    const user = userFromRequest(req);
    if (user) destroySession(user.token);
    res.setHeader('Set-Cookie', clearCookie());
    return redirect(res, '/admin/login');
  }

  const user = userFromRequest(req);
  if (!user) return redirect(res, '/admin/login');

  // Kategori, Halaman, dan Pengaturan hanya boleh diakses administrator.
  const restricted =
    pathname === '/admin/categories' ||
    pathname.startsWith('/admin/categories/') ||
    pathname === '/admin/pages' ||
    pathname.startsWith('/admin/pages/') ||
    pathname === '/admin/settings' ||
    pathname.startsWith('/admin/settings/');
  if (restricted && !isAdmin(user)) return adminOnly(res, user);

  if (pathname === '/admin' || pathname === '/admin/') {
    return html(res, 200, dashboard(req, res, user));
  }

  if (method === 'POST' && pathname === '/admin/upload') {
    return handleUpload(req, res, user);
  }

  if (method === 'GET' && pathname === '/admin/posts') {
    return html(res, 200, postList(req, res, user, url));
  }
  if (method === 'GET' && pathname === '/admin/posts/new') {
    return html(res, 200, postForm({ user }));
  }
  if (method === 'POST' && pathname === '/admin/posts') {
    return handleSavePost(req, res, user, null);
  }

  let m = pathname.match(/^\/admin\/posts\/(\d+)\/edit$/);
  if (method === 'GET' && m) {
    const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(Number(m[1]));
    if (!post) return notFoundPage(res, user, 'Artikel tidak ditemukan.');
    return html(res, 200, postForm({ user, post }));
  }
  if (method === 'POST' && m) {
    return handleSavePost(req, res, user, m[1]);
  }

  m = pathname.match(/^\/admin\/posts\/(\d+)\/delete$/);
  if (method === 'POST' && m) {
    return handleDeletePost(req, res, user, m[1]);
  }

  m = pathname.match(/^\/admin\/posts\/(\d+)\/toggle$/);
  if (method === 'POST' && m) {
    return handleToggleStatus(req, res, user, m[1]);
  }

  if (method === 'GET' && pathname === '/admin/categories') {
    return html(res, 200, categoryPage(req, res, user));
  }
  if (method === 'POST' && pathname === '/admin/categories') {
    return handleSaveCategory(req, res, user, null);
  }

  m = pathname.match(/^\/admin\/categories\/(\d+)\/edit$/);
  if (method === 'GET' && m) {
    return categoryForm(req, res, user, m[1]);
  }
  if (method === 'POST' && m) {
    return handleSaveCategory(req, res, user, m[1]);
  }

  m = pathname.match(/^\/admin\/categories\/(\d+)\/delete$/);
  if (method === 'POST' && m) {
    return handleDeleteCategory(req, res, user, m[1]);
  }

  if (method === 'GET' && pathname === '/admin/pages') {
    return html(res, 200, pagesList(req, res, user));
  }
  if (method === 'GET' && pathname === '/admin/pages/new') {
    return html(res, 200, pageForm(req, res, user));
  }
  if (method === 'POST' && pathname === '/admin/pages') {
    return handleSavePage(req, res, user, null);
  }

  m = pathname.match(/^\/admin\/pages\/(\d+)\/edit$/);
  if (method === 'GET' && m) {
    return pageForm(req, res, user, m[1]);
  }
  if (method === 'POST' && m) {
    return handleSavePage(req, res, user, m[1]);
  }

  m = pathname.match(/^\/admin\/pages\/(\d+)\/delete$/);
  if (method === 'POST' && m) {
    return handleDeletePage(req, res, user, m[1]);
  }

  if (pathname === '/admin/users') {
    if (method === 'GET') return usersPage(req, res, user);
    if (method === 'POST') return handleSaveUser(req, res, user, null);
  }

  if (method === 'GET' && pathname === '/admin/users/new') {
    return userForm(req, res, user);
  }

  m = pathname.match(/^\/admin\/users\/(\d+)\/edit$/);
  if (method === 'GET' && m) {
    return userForm(req, res, user, m[1]);
  }
  if (method === 'POST' && m) {
    return handleSaveUser(req, res, user, m[1]);
  }

  m = pathname.match(/^\/admin\/users\/(\d+)$/);
  if (method === 'POST' && m) {
    return handleSaveUser(req, res, user, m[1]);
  }

  m = pathname.match(/^\/admin\/users\/(\d+)\/delete$/);
  if (method === 'POST' && m) {
    return handleDeleteUser(req, res, user, m[1]);
  }

  if (pathname === '/admin/settings') {
    if (method === 'POST') return handleSaveSettings(req, res, user);
    return html(res, 200, settingsPage(req, res, user));
  }

  return notFoundPage(res, user, 'Halaman admin tidak ditemukan.');
}

// Hindari impor melingkar: modul ini hanya butuh db, util, auth, http.
