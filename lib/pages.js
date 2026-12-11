// Markup halaman: beranda, kategori, pencarian, artikel, halaman statis.
import db from './db.js';
import { imgExists } from './images.js';
import { h, u, formatDate, formatNumber, excerptFrom, stripTags, paginate } from './util.js';
import { layout, layoutAmp, img } from './render.js';
import { sidebarLeft, sidebarRight } from './widgets.js';
import { effectiveBase } from './base.js';

const ARROW =
  '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" role="img" width="1em" height="1em" viewBox="0 0 24 24"><path fill="currentColor" d="M17 12v-.09a.88.88 0 0 0-.06-.28a.72.72 0 0 0-.11-.19a1 1 0 0 0-.09-.13l-2.86-3a1 1 0 0 0-1.45 1.38L13.66 11H8a1 1 0 0 0 0 2h5.59l-1.3 1.29a1 1 0 0 0 0 1.42a1 1 0 0 0 1.42 0l3-3a1 1 0 0 0 .21-.32A1 1 0 0 0 17 12Z"/><path fill="currentColor" d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm0 18a8 8 0 1 1 8-8a8 8 0 0 1-8 8Z"/></svg>';




// Basis URL halaman mengikuti permintaan yang sedang dilayani (lihat lib/base.js).
export const siteBase = effectiveBase;

const SITE_BASE = (settings) => siteBase(settings);

const SELECT = 'SELECT p.*, c.name AS category_name, c.slug AS category_slug FROM posts p LEFT JOIN categories c ON c.id = p.category_id';

/** Gabungkan domain situs dengan sumber gambar (aman bila gambar sudah absolut, mis. Blob). */
function absoluteSrc(src, base) {
  const value = String(src || '').trim();
  if (!value) return '';
  if (/^(?:https?:)?\/\//i.test(value)) return value;
  return base + value;
}

/** Gambar untuk pratinjau tautan: banner situs, kalau tidak ada pakai logo. */
function shareImage(settings, base) {
  const banner = String(settings.banner_image || '').trim();
  if (banner && imgExists(banner)) return absoluteSrc(banner, base);
  return base + (String(settings.logo || '').trim() || '/img/logo.png');
}


/* ------------------------- komponen kecil ------------------------- */

function titleBar(label, extra = '') {
  return (
    '<div class="gmr-box-content hentry gmr-archive clearfix">' +
    '<h2 class="page-title" itemprop="headline"><span>' + h(label) + '</span></h2>' + extra +
    '</div>'
  );
}

function card(post) {
  const text = stripTags(post.content) || post.excerpt || '';
  const cat = post.category_slug
    ? '<span class="cat-links"><a href="/category/' + u(post.category_slug) + '/" rel="category tag">' + h(post.category_name) + '</a></span>'
    : '';
  return (
    '<article class="gmr-smallthumb clearfix item-infinite has-post-thumbnail" itemscope itemtype="https://schema.org/CreativeWork">' +
    '<div class="gmr-box-content hentry gmr-archive clearfix">' +
    (imgExists(post.image)
      ? '<div class="content-thumbnail"><a href="/' + u(post.slug) + '/" title="' + h(post.title) + '">' +
        img(post.image, post.title, 150, 150, 'attachment-medium size-medium wp-post-image') +
        '</a></div>'
      : '') +
    '<div class="item-article">' +
    '<header class="entry-header"><h2 class="entry-title" itemprop="headline">' +
    '<a href="/' + u(post.slug) + '/" itemprop="url" title="' + h(post.title) + '" rel="bookmark">' + h(post.title) + '</a>' +
    '</h2></header>' +
    '<div class="entry-meta"><div class="gmr-metacontent">' + cat +
    '<span class="posted-on"><span class="byline">|</span><time class="entry-date published updated">' +
    h(formatDate(post.published_at)) + '</time></span></div></div>' +
    '<div class="entry-content entry-content-archive"><p>' + h(excerptFrom(text, 165)) +
    ' <a class="read-more" href="/' + u(post.slug) + '/" title="' + h(post.title) + '"></a></p></div>' +
    '</div></div></article>'
  );
}

function pagination(pager, base) {
  if (pager.pages <= 1) return '';
  const link = (n, label) => '<li><a href="' + u(base + 'page/' + n + '/') + '">' + label + '</a></li>';
  let out =
    (pager.next
      ? '<p><a class="view-more-button heading-text" href="' + u(base + 'page/' + pager.next + '/') +
        '" rel="next">Lihat Selengkapnya</a></p>'
      : '<p class="infinite-scroll-error">Tidak ada lagi halaman untuk dimuat.</p>') +
    '<div class="inf-pagination"><ul class="page-numbers">';
  if (pager.prev) out += link(pager.prev, '&laquo; Sebelumnya');
  for (let n = Math.max(1, pager.current - 2); n <= Math.min(pager.pages, pager.current + 2); n += 1) {
    out += n === pager.current
      ? '<li><span class="page-numbers current">' + n + '</span></li>'
      : link(n, String(n));
  }
  if (pager.next) out += link(pager.next, 'Berikutnya &raquo;');
  return out + '</ul></div>';
}

/* ------------------------- slider besar -------------------------- */

function bigSlider(posts) {
  if (!posts.length) return '';
  const items = posts
    .map((p) => {
      const cats = p.category_slug
        ? '<a href="/category/' + u(p.category_slug) + '/" rel="category tag">' + h(p.category_name) + '</a>'
        : '';
      return (
        '<div class="item gmr-slider-content">' +
        (imgExists(p.image)
          ? '<div class="other-content-thumbnail"><a href="/' + u(p.slug) + '/" title="' + h(p.title) + '">' +
            img(p.image, p.title, 750, 400, 'wp-post-image', true) +
            '</a></div>'
          : '') +
        '<div class="gmr-slide-title">' +
        '<div class="cat-links-bg">' + cats + '</div>' +
        '<a href="/' + u(p.slug) + '/" class="rp-title" title="' + h(p.title) + '">' + h(p.title) + '</a>' +
        '<div class="gmr-metacontent"><span class="posted-on">' + h(formatDate(p.published_at)) + '</span></div>' +
        '</div></div>'
      );
    })
    .join('');
  return (
    '<div class="clearfix gmr-modulehome"><div class="gmr-widget-carousel gmr-big-carousel owl-carousel owl-theme">' +
    items +
    '</div></div>'
  );
}

/* ----------------------- slider kecil (5) ------------------------ */

function miniSlider(posts) {
  if (!posts.length) return '';
  const items = posts
    .map(
      (p) =>
        '<div class="item gmr-slider-content">' +
        (imgExists(p.image)
          ? '<div class="other-content-thumbnail"><a href="/' + u(p.slug) + '/" title="' + h(p.title) + '">' +
            img(p.image, p.title, 300, 178, 'wp-post-image', true) + '</a></div>'
          : '') +
        '<div class="gmr-slide-title"><a href="/' + u(p.slug) + '/" class="rp-title" title="' + h(p.title) + '">' + h(p.title) + '</a></div>' +
        '</div>',
    )
    .join('');
  return (
    '<div class="clearfix gmr-element-carousel"><div class="gmr-owl-wrap">' +
    '<div class="gmr-owl-carousel owl-carousel owl-theme class-widgetslider">' + items + '</div>' +
    '</div></div>'
  );
}

/* --------------------------- beranda ----------------------------- */

export function renderHome(settings, categories, page = 1) {
  const per = Number(settings.posts_per_page) || 10;
  const sliderLimit = Number(settings.slider_limit) || 4;

  const sliderPosts = db.prepare(SELECT + " WHERE p.status = 'publish' ORDER BY p.published_at DESC LIMIT ?").all(sliderLimit);
  const total = db.prepare("SELECT COUNT(*) AS n FROM posts WHERE status = 'publish'").get().n;
  const pager = paginate(total, page, per);
  const posts = db.prepare(SELECT + " WHERE p.status = 'publish' ORDER BY p.published_at DESC LIMIT ? OFFSET ?").all(per, pager.offset);

  const top = categories.find((c) => c.slug === (settings.top_category || 'berita-terkini')) || null;

  return layout({
    settings,
    categories,
    title: page > 1 ? 'Halaman ' + page : '',
    description: settings.site_tagline,
    canonical: SITE_BASE(settings) + '/',
    ogImage: shareImage(settings, SITE_BASE(settings)),
    bodyClass: 'home blog',
    activeSlug: '',
    topContent: bigSlider(sliderPosts.slice(0, sliderLimit)) + miniSlider(sliderPosts.slice(0, 5)),
    content:
      titleBar(page > 1 ? 'Berita Utama - Halaman ' + page : top ? top.name : 'Berita Utama') +
      '<main id="main" class="site-main site-main-archive gmr-infinite-selector" role="main">' +
      '<div id="gmr-main-load">' + posts.map(card).join('') + '</div>' +
      pagination(pager, '/') + '</main>',
    belowContent: sliderWidget(settings, categories, settings.home_bottom_category || 'kicaumania'),
    sidebarLeft: sidebarLeft(settings),
    sidebarRight: sidebarRight(settings),
  });
}


/* --------------------------- kategori ---------------------------- */

export function renderCategory(settings, categories, category, page = 1) {
  const per = Number(settings.posts_per_page) || 10;
  const total = db
    .prepare("SELECT COUNT(*) AS n FROM posts WHERE status = 'publish' AND category_id = ?")
    .get(category.id).n;
  const pager = paginate(total, page, per);
  const posts = db
    .prepare(SELECT + " WHERE p.status = 'publish' AND p.category_id = ? ORDER BY p.published_at DESC LIMIT ? OFFSET ?")
    .all(category.id, per, pager.offset);

  const list = posts.length
    ? posts.map(card).join('')
    : '<div class="gmr-box-content"><p>Belum ada artikel pada kategori ini.</p></div>';

  let label = category.name;
  if (page > 1) label += ' - Halaman ' + page;

  return layout({
    settings,
    categories,
    title: label,
    description: category.description || settings.site_tagline,
    canonical: SITE_BASE(settings) + '/category/' + category.slug + '/',
    ogImage: shareImage(settings, SITE_BASE(settings)),
    bodyClass: 'archive category category-' + category.slug,
    activeSlug: category.slug,
    topContent: miniSlider(
      db
        .prepare(SELECT + " WHERE p.status = 'publish' AND p.category_id = ? ORDER BY p.published_at DESC LIMIT 5")
        .all(category.id),
    ),
    content:
      titleBar(label) +
      '<main id="main" class="site-main site-main-archive gmr-infinite-selector" role="main">' +
      '<div id="gmr-main-load">' + list + '</div>' +
      pagination(pager, '/category/' + category.slug + '/') +
      '</main>',
    sidebarLeft: sidebarLeft(settings),
    sidebarRight: sidebarRight(settings),
  });
}

/* -------------------------- pencarian ---------------------------- */

export function renderSearch(settings, categories, query, page = 1) {
  const per = Number(settings.posts_per_page) || 10;
  const like = '%' + query + '%';
  const total = query
    ? db.prepare("SELECT COUNT(*) AS n FROM posts WHERE status = 'publish' AND (title LIKE ? OR content LIKE ?)").get(like, like).n
    : 0;
  const pager = paginate(total, page, per);
  const posts = query
    ? db
        .prepare(SELECT + " WHERE p.status = 'publish' AND (p.title LIKE ? OR p.content LIKE ?) ORDER BY p.published_at DESC LIMIT ? OFFSET ?")
        .all(like, like, per, pager.offset)
    : [];

  const list = posts.length
    ? posts.map(card).join('')
    : '<div class="gmr-box-content"><p>Tidak ditemukan artikel untuk kata kunci <strong>' + h(query) + '</strong>.</p></div>';

  return layout({
    settings,
    categories,
    title: 'Pencarian: ' + query,
    description: settings.site_tagline,
    canonical: SITE_BASE(settings) + '/cari/?q=' + encodeURIComponent(query),
    ogImage: shareImage(settings, SITE_BASE(settings)),
    bodyClass: 'search search-results',
    activeSlug: '',
    content:
      titleBar('Hasil pencarian: ' + (query || '-')) +
      '<main id="main" class="site-main site-main-archive" role="main">' +
      '<div id="gmr-main-load">' + list + '</div>' +
      paginationQuery(pager, query) + '</main>',
    sidebarLeft: sidebarLeft(settings),
    sidebarRight: sidebarRight(settings),
  });
}

/* ---------------- widget slider kategori (bawah beranda) --------- */

function sliderWidget(settings, categories, slug) {
  const cat = categories.find((c) => c.slug === slug);
  if (!cat) return '';
  const posts = db
    .prepare(SELECT + " WHERE p.status = 'publish' AND p.category_id = ? ORDER BY p.published_at DESC LIMIT 30")
    .all(cat.id)
    .filter((p) => imgExists(p.image))
    .slice(0, 3);
  if (!posts.length) return '';
  return (
    '<div class="gmr-box-content item-infinite home-module"><div class="widget newkarma-widget-slider">' +
    '<h3 class="widget-title"><span>' + h(cat.name) +
    '<a href="/category/' + u(cat.slug) + '/" class="widget-url" title="' + h(cat.name) + '">' + ARROW + '</a>' +
    '</span></h3>' +
    '<div class="gmr-widget-slider-row">' +
    posts
      .map(
        (p) =>
          '<div class="gmr-widget-slider-item">' +
          (imgExists(p.image)
            ? '<div class="other-content-thumbnail"><a href="/' + u(p.slug) + '/" title="' + h(p.title) + '">' +
              img(p.image, p.title, 400, 267, 'wp-post-image') + '</a></div>'
            : '') +
          '<a class="gmr-widget-slider-title" href="/' + u(p.slug) + '/" title="' + h(p.title) + '">' + h(p.title) + '</a>' +
          '</div>',
      )
      .join('') +
    '</div></div></div>'
  );
}


function paginationQuery(pager, query) {
  if (pager.pages <= 1) return '';
  const enc = encodeURIComponent(query || '');
  const link = (n, label) => '<li><a href="/cari/?q=' + enc + '&amp;page=' + n + '">' + label + '</a></li>';
  let out = '<div class="inf-pagination"><ul class="page-numbers">';
  if (pager.prev) out += link(pager.prev, '&laquo; Sebelumnya');
  for (let n = Math.max(1, pager.current - 2); n <= Math.min(pager.pages, pager.current + 2); n += 1) {
    out += n === pager.current ? '<li><span class="page-numbers current">' + n + '</span></li>' : link(n, String(n));
  }
  if (pager.next) out += link(pager.next, 'Berikutnya &raquo;');
  return out + '</ul></div>';
}

/** Penanda versi pendek (6 karakter) dari teks apa pun — dipakai untuk cache-busting. */
function shortHash(text) {
  let hash = 0x811c9dc5;
  const value = String(text || '');
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36).padStart(6, '0').slice(-6);
}

/** URL untuk dibagikan: diberi penanda versi agar platform menarik ulang pratinjau. */
function shareUrl(url, version) {
  if (!url) return url;
  const token = shortHash(version || url);
  return url + (url.includes('?') ? '&' : '?') + 'v=' + token;
}

function shareIcons(url, title, version = '') {
  const e = encodeURIComponent;
  url = shareUrl(url, version);
  const targets = [
    ['facebook', 'https://www.facebook.com/sharer/sharer.php?u=' + e(url), 'Bagikan ke Facebook',
      '<path fill="currentColor" d="M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.77-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.45 2.89h-2.33v6.99A10 10 0 0 0 22 12Z"/>'],
    ['twitter', 'https://twitter.com/intent/tweet?url=' + e(url) + '&text=' + e(title), 'Bagikan ke X',
      '<path fill="currentColor" d="M18.9 2H22l-6.77 7.73L23 22h-6.9l-4.7-6.16L5.9 22H2.8l7.24-8.27L1.6 2h7.06l4.25 5.63L18.9 2Zm-1.2 18h1.9L7.4 3.9H5.36L17.7 20Z"/>'],
    ['telegram', 'https://t.me/share/url?url=' + e(url) + '&text=' + e(title), 'Bagikan ke Telegram',
      '<path fill="currentColor" d="M21.9 4.3 19 19.2c-.2 1-.8 1.2-1.6.8l-4.5-3.3-2.2 2.1c-.24.24-.44.44-.9.44l.33-4.6 8.3-7.5c.36-.32-.08-.5-.56-.18l-10.3 6.5-4.4-1.4c-.96-.3-.98-.96.2-1.42l17.3-6.7c.8-.3 1.5.18 1.24 1.4Z"/>'],
    ['whatsapp', 'https://api.whatsapp.com/send?text=' + e(title + ' ' + url), 'Bagikan ke WhatsApp',
      '<path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.05L2 22l5.1-1.33A10 10 0 1 0 12 2Zm5.8 14.16c-.24.68-1.4 1.3-1.93 1.35-.53.05-1.02.1-1.9-.24-1.07-.4-3.6-1.6-5.02-4.2-.5-.9-.9-1.95-.9-2.9 0-.95.5-1.42.68-1.62.18-.2.4-.25.55-.25h.4c.13 0 .3-.02.47.35.17.4.6 1.5.65 1.6.05.1.08.22.02.35-.06.13-.12.21-.24.35l-.34.4c-.1.1-.2.22-.08.44.12.22.55.9 1.18 1.46.8.72 1.48.95 1.7 1.05.2.1.34.08.47-.05.13-.13.55-.63.7-.85.14-.22.28-.18.47-.1.2.07 1.25.6 1.47.7.22.1.36.16.42.25.05.1.05.6-.2 1.28Z"/>'],
  ];
  const icons = targets
    .map(
      (t) =>
        '<li class="' + t[0] + '"><a href="' + u(t[1]) + '" rel="nofollow noopener" title="' + t[2] +
        '" aria-label="' + t[2] + '" target="_blank"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true">' +
        t[3] + '</svg></a></li>',
    )
    .join('');
  const copyBtn =
    '<button type="button" class="gmr-share-copy" data-share-url="' + u(url) +
    '" title="Salin tautan" aria-label="Salin tautan">Salin tautan</button>';
  return (
    '<div class="gmr-social-share-intop"><ul class="gmr-socialicon-share">' + icons + '</ul>' + copyBtn + '</div>'
  );
}

/** Breadcrumb mengikuti rantai kategori induk. */
function breadcrumbs(categories, post) {
  const chain = [];
  let cat = categories.find((c) => Number(c.id) === Number(post.category_id));
  let guard = 0;
  while (cat && guard < 5) {
    chain.unshift(cat);
    cat = cat.parent_id ? categories.find((c) => Number(c.id) === Number(cat.parent_id)) : null;
    guard += 1;
  }
  let out =
    '<span class="first-item"><a href="/"><span>Beranda</span></a></span>';
  chain.forEach((c, i) => {
    out +=
      '<span class="separator">/</span><span class="' + i + '-item"><a href="/category/' + u(c.slug) +
      '/"><span>' + h(c.name) + '</span></a></span>';
  });
  out += '<span class="last-item screen-reader-text"><span>' + h(post.title) + '</span></span>';
  return '<div class="breadcrumbs" itemscope itemtype="https://schema.org/BreadcrumbList">' + out + '</div>';
}

export function renderPostPage(settings, categories, post, related = [], adjacent = {}) {
  const base = siteBase(settings) || 'http://localhost:3000';
  const canonical = base + '/' + post.slug + '/';
  const description = excerptFrom(stripTags(post.content), 160);

  const chain = [];
  let cat = categories.find((c) => Number(c.id) === Number(post.category_id));
  let guard = 0;
  while (cat && guard < 5) {
    chain.unshift(cat);
    cat = cat.parent_id ? categories.find((c) => Number(c.id) === Number(cat.parent_id)) : null;
    guard += 1;
  }

  const catLinks = chain
    .slice()
    .reverse()
    .map((c) => '<a href="/category/' + u(c.slug) + '/" rel="category tag">' + h(c.name) + '</a>')
    .join(', ');

  const nav =
    adjacent && (adjacent.prev || adjacent.next)
      ? '<nav class="navigation post-navigation" aria-label="Pos"><h2 class="screen-reader-text">Navigasi pos</h2><div class="nav-links">' +
        (adjacent.prev
          ? '<div class="nav-previous"><a href="/' + u(adjacent.prev.slug) + '/" rel="prev"><span>Pos sebelumnya</span> ' + h(adjacent.prev.title) + '</a></div>'
          : '') +
        (adjacent.next
          ? '<div class="nav-next"><a href="/' + u(adjacent.next.slug) + '/" rel="next"><span>Pos berikutnya</span> ' + h(adjacent.next.title) + '</a></div>'
          : '') +
        '</div></nav>'
      : '';

  const relatedList = related.length
    ? '<div class="gmr-box-content-single"><div class="newkarma-core-related-post site-main gmr-single gmr-list-related">' +
      '<h3 class="widget-title"><span>Posting Terkait</span></h3><ul>' +
      related
        .map(
          (r) =>
            '<li><div class="newkarma-core-related-title"><a href="/' + u(r.slug) + '/" class="rp-title" title="' + h(r.title) + '">' + h(r.title) + '</a></div></li>',
        )
        .join('') +
      '</ul></div></div>'
    : '';

  const relatedThumbs = related.length
    ? '<div class="gmr-box-content-single"><div class="newkarma-core-related-post site-main gmr-single gmr-gallery-related">' +
      '<h3 class="widget-title"><span>Baca Juga</span></h3><ul>' +
      related
        .slice(0, 6)
        .map(
          (r) =>
            '<li>' +
            (imgExists(r.image)
              ? '<div class="other-content-thumbnail"><a href="/' + u(r.slug) + '/" title="' + h(r.title) + '">' +
                img(r.image, r.title, 300, 178, 'attachment-medium size-medium wp-post-image', true) + '</a></div>'
              : '') +
            '<div class="newkarma-core-related-title"><a href="/' + u(r.slug) + '/" class="rp-title" title="' + h(r.title) + '">' + h(r.title) + '</a></div></li>',
        )
        .join('') +
      '</ul></div></div>'
    : '';

  const body =
    '<main id="main" class="site-main-single" role="main">' +
    '<div class="gmr-list-table single-head-wrap">' + breadcrumbs(categories, post) + '</div>' +
    '<article id="post-' + post.id + '" class="post-' + post.id + ' post type-post status-publish format-standard has-post-thumbnail" itemscope itemtype="https://schema.org/CreativeWork">' +
    '<div class="site-main gmr-single hentry">' +
    '<div class="gmr-box-content-single">' +
    '<header class="entry-header"><h1 class="entry-title" itemprop="headline">' + h(post.title) + '</h1>' +
    '<div class="gmr-aftertitle-wrap"><div class="gmr-metacontent-single">' +
    '<div><span class="posted-on entry-author vcard">' + h(post.author_name || 'Redaksi') + '</span>' +
    '<span class="posted-on"><time class="entry-date published updated" datetime="' + u(post.published_at) + '">' + h(formatDate(post.published_at)) + '</time></span></div>' +
    '<div>' + (catLinks ? '<span class="cat-links">' + catLinks + '</span>' : '') +
    '<span class="view-single">' + formatNumber(post.views) + ' Dilihat</span></div>' +
    '</div>' + shareIcons(canonical, post.title, post.updated_at || post.published_at) + '</div></header></div>' +
    (imgExists(post.image)
      ? '<div class="gmr-featured-wrap"><figure class="gmr-attachment-img"><img src="' + u(post.image) +
        '" alt="' + h(post.image_alt || post.title) + '" width="1024" height="683" fetchpriority="high" decoding="async">' +
        (post.image_caption ? '<figcaption class="wp-caption-text">' + h(post.image_caption) + '</figcaption>' : '') + '</figure></div>'
      : '') +
    '<div class="gmr-box-content-single"><div class="row"><div class="col-md-sgl-c-no-r">' +
    '<div class="entry-content entry-content-single" itemprop="text">' + post.content + '</div>' +
    '<footer class="entry-footer">' +
    '<div class="gmr-cf-metacontent heading-text meta-content"><span>Writer: ' + h(post.author_name || 'Redaksi') + '</span>' +
    '<span>Editor: ' + h(settings.editor_name || 'Redaksi') + '</span></div>' +
    '<div class="wrap-social-single"><div class="social-text"><span>Share this:</span></div>' +
    shareIcons(canonical, post.title, post.updated_at || post.published_at) + '</div>' +
    nav +
    '</footer></div></div></div>' +
    '</div></article>' + relatedList + relatedThumbs + '</main>';

  return layoutAmp({
    settings,
    categories,
    title: post.title,
    description,
    canonical,
    ogImage: post.image && imgExists(post.image) ? absoluteSrc(post.image, base) : shareImage(settings, base),
    bodyClass: 'single single-post postid-' + post.id + ' single-format-standard',
    content: body,
    activeSlug: post.category_slug || '',
  });
}

export function renderPage(settings, categories, page) {
  return layoutAmp({
    settings,
    categories,
    title: page.title,
    description: excerptFrom(stripTags(page.content), 160),
    canonical: SITE_BASE(settings) + '/' + page.slug + '/',
    ogImage: shareImage(settings, SITE_BASE(settings)),
    bodyClass: 'page page-id-' + page.id,
    content:
      '<main id="main" class="site-main-single" role="main"><article class="type-page">' +
      '<div class="site-main gmr-single hentry"><div class="gmr-box-content-single">' +
      '<div class="row"><div class="col-md-sgl-c-no-r">' +
      '<header class="entry-header"><h1 class="entry-title">' + h(page.title) + '</h1></header>' +
      '<div class="entry-content entry-content-single">' + page.content + '</div>' +
      '</div></div></div></div></article></main>',
  });
}
