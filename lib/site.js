// Router permintaan halaman publik.
import db from './db.js';
import { getSettings, allCategories, getCategoryBySlug } from './data.js';
import { postBySlug, addView, relatedPosts, adjacentPosts } from './posts.js';
import { renderHome, renderCategory, renderSearch, renderPostPage, renderPage } from './pages.js';
import { layout } from './render.js';
import { getSetting } from './data.js';
import { html } from './http.js';

export function baseUrl(port) {
  const settings = getSettings();
  if (settings.base_url) return String(settings.base_url).replace(/\/+$/, '');
  return 'http://localhost:' + port;
}

export function pageNumber(value, fallback = 1) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function missing(settings, categories, message) {
  const body =
    '<main id="main" class="site-main-single" role="main">' +
    '<div class="site-main gmr-single hentry"><div class="gmr-box-content-single">' +
    '<h1 class="entry-title">Tidak ditemukan</h1>' +
    '<div class="entry-content entry-content-single"><p>' + message + '</p>' +
    '<p><a class="btn" href="/">Kembali ke beranda</a></p></div>' +
    '</div></div></main>';
  return layout({ settings, categories, title: 'Tidak ditemukan', content: body });
}

export function handlePublic(pathname, searchParams, res, port) {
  const route = (pathname || '/').replace(/\/+$/, '') || '/';
  const settings = getSettings();
  const categories = allCategories();
  const pageQ = pageNumber(searchParams.get('page'), 1);
  const paged = route.match(/^\/page\/(\d+)$/);

  if (paged) {
    html(res, 200, renderHome(settings, categories, pageNumber(paged[1], 1)));
    return true;
  }

  if (route === '/') {
    html(res, 200, renderHome(settings, categories, pageQ));
    return true;
  }

  if (route === '/cari' || route === '/search') {
    const q = (searchParams.get('q') || searchParams.get('s') || '').trim();
    html(res, 200, renderSearch(settings, categories, q, pageQ));
    return true;
  }

  const categoryMatch = route.match(/^\/category\/(.+?)(?:\/page\/(\d+))?$/);
  if (categoryMatch) {
    const category = getCategoryBySlug(categoryMatch[1]);
    if (!category) {
      html(res, 404, missing(settings, categories, 'Kategori tidak ditemukan.'));
      return true;
    }
    html(res, 200, renderCategory(settings, categories, category, pageNumber(categoryMatch[2], pageQ)));
    return true;
  }

  if (route.indexOf('/') !== 0) return false;
  const slug = route.slice(1);
  if (!slug || slug.indexOf('/') >= 0) return false;
  if (['feed', 'rss', 'sitemap.xml', 'admin', 'css', 'js', 'img', 'uploads'].indexOf(slug) >= 0) return false;

  const post = postBySlug(slug);
  if (post) {
    addView(post.id);
    post.views += 1;
    html(res, 200, renderPostPage(settings, categories, post, relatedPosts(post.id, post.category_id, 6), adjacentPosts(post)));
    return true;
  }

  const page = db.prepare("SELECT * FROM pages WHERE slug = ? AND status = 'publish'").get(slug);
  if (page) {
    html(res, 200, renderPage(settings, categories, page));
    return true;
  }

  return false;
}
