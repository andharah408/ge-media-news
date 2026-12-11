// Widget sidebar bergaya tema Newkarma.
import db from './db.js';
import { imgExists } from './images.js';
import { h, u, formatDate, formatNumber } from './util.js';
import { img } from './render.js';



const ARROW =
  '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" role="img" width="1em" height="1em" viewBox="0 0 24 24"><path fill="currentColor" d="M17 12v-.09a.88.88 0 0 0-.06-.28a.72.72 0 0 0-.11-.19a1 1 0 0 0-.09-.13l-2.86-3a1 1 0 0 0-1.45 1.38L13.66 11H8a1 1 0 0 0 0 2h5.59l-1.3 1.29a1 1 0 0 0 0 1.42a1 1 0 0 0 1.42 0l3-3a1 1 0 0 0 .21-.32A1 1 0 0 0 17 12Z"/><path fill="currentColor" d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm0 18a8 8 0 1 1 8-8a8 8 0 0 1-8 8Z"/></svg>';

export function recentPostsWidget({ title, link = '#', posts = [] }) {
  if (!posts.length) return '';
  const [first, ...rest] = posts;
  const big = first
    ? '<li class="has-post-thumbnail clearfix">' +
      (imgExists(first.image)
        ? '<div class="content-big-thumbnail"><a href="/' + u(first.slug) + '/" title="' + h(first.title) + '">' +
          img(first.image, first.title, 300, 178, 'attachment-large size-large wp-post-image') +
          '</a></div>'
        : '') +
      '<div class="gmr-rp-big-content">' +
      '<a href="/' + u(first.slug) + '/" class="rp-title" title="' + h(first.title) + '">' + h(first.title) + '</a>' +
      '<div class="gmr-metacontent"><div class="date-links">' + h(formatDate(first.published_at)) + '</div></div>' +
      '</div></li>'
    : '';

  const rows = rest
    .map(
      (p) =>
        '<li class="has-post-thumbnail clearfix">' +
        (imgExists(p.image)
          ? '<div class="content-thumbnail"><a href="/' + u(p.slug) + '/" title="' + h(p.title) + '">' +
            img(p.image, p.title, 90, 90, 'attachment-thumbnail size-thumbnail wp-post-image') +
            '</a></div>'
          : '') +
        '<div class="gmr-rp-content">' +
        '<a href="/' + u(p.slug) + '/" class="rp-title" title="' + h(p.title) + '">' + h(p.title) + '</a>' +
        '<div class="gmr-metacontent"><div class="date-links">' + h(formatDate(p.published_at)) + '</div></div>' +
        '</div></li>',
    )
    .join('');

  return (
    '<div class="widget newkarma-widget-post">' +
    '<h3 class="widget-title"><span>' + h(title) +
    '<a href="' + u(link) + '" class="widget-url" title="' + h(title) + '" aria-label="' + h(title) + '">' + ARROW + '</a>' +
    '</span></h3>' +
    '<div class="newkarma-rp-widget"><div class="newkarma-rp"><ul>' + big + rows + '</ul></div></div>' +
    '</div>'
  );
}

export function popularWidget({ title = 'News Terpopuler', posts = [] }) {
  if (!posts.length) return '';
  const items = posts
    .map(
      (p) =>
        '<li><a class="post-title" href="/' + u(p.slug) + '/">' + h(p.title) + '</a> ' +
        '<span class="count">(' + formatNumber(p.views) + ')</span></li>',
    )
    .join('');
  return (
    '<div class="widget widget_post_views_counter_list_widget">' +
    '<h3 class="widget-title"><span>' + h(title) + '</span></h3><ol>' + items + '</ol></div>'
  );
}

/** Sidebar kiri: daftar artikel satu kategori (seperti "Kab. Bandung"). */
export function sidebarLeft(settings) {
  const leftSlug = settings.sidebar_left_category || 'kabupaten-bandung';
  const cat = db.prepare('SELECT * FROM categories WHERE slug = ?').get(leftSlug);
  const posts = cat
    ? db.prepare("SELECT * FROM posts WHERE status = 'publish' AND category_id = ? ORDER BY published_at DESC LIMIT ?").all(cat.id, 6)
    : [];

  const list = posts.length
    ? posts
    : db.prepare("SELECT * FROM posts WHERE status = 'publish' ORDER BY published_at DESC LIMIT ?").all(6);

  return recentPostsWidget({
    title: settings.sidebar_left_title || (cat ? cat.name : 'Berita'),
    link: '/category/' + (cat ? cat.slug : leftSlug) + '/',
    posts: list,
  });
}

/** Sidebar kanan: kategori terbaru + daftar terpopuler. */
export function sidebarRight(settings) {
  const slug = settings.sidebar_right_category || 'otomotif';
  const cat = db.prepare('SELECT * FROM categories WHERE slug = ?').get(slug);
  const posts = cat
    ? db.prepare("SELECT * FROM posts WHERE status = 'publish' AND category_id = ? ORDER BY published_at DESC LIMIT ?").all(cat.id, 6)
    : [];
  const popular = db
    .prepare("SELECT * FROM posts WHERE status = 'publish' ORDER BY views DESC, published_at DESC LIMIT ?")
    .all(Number(settings.popular_limit) || 8);

  const list = posts.length
    ? posts
    : db.prepare("SELECT * FROM posts WHERE status = 'publish' ORDER BY published_at DESC LIMIT ?").all(6);

  return (
    recentPostsWidget({
      title: settings.sidebar_right_title || (cat ? cat.name : 'Terbaru'),
      link: '/category/' + (cat ? cat.slug : slug) + '/',
      posts: list,
    }) + popularWidget({ title: 'News Terpopuler', posts: popular })
  );
}
