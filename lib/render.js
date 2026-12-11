// Layout + komponen dasar tampilan situs.
import { h, u, formatDateLong } from './util.js';
import { imageSize, imageMime } from './images.js';
import { getBase } from './base.js';

const MENU_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" role="img" width="1em" height="1em" viewBox="0 0 24 24"><path d="M4 6h16v2H4zm0 5h16v2H4zm0 5h16v2H4z" fill="currentColor"/></svg>';

export const SEARCH_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" role="img" width="1em" height="1em" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></g></svg>';

export const ARROW_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" role="img" width="1em" height="1em" viewBox="0 0 24 24"><path fill="currentColor" d="M17 12v-.09a.88.88 0 0 0-.06-.28a.72.72 0 0 0-.11-.19a1 1 0 0 0-.09-.13l-2.86-3a1 1 0 0 0-1.45 1.38L13.66 11H8a1 1 0 0 0 0 2h5.59l-1.3 1.29a1 1 0 0 0 0 1.42a1 1 0 0 0 1.42 0l3-3a1 1 0 0 0 .21-.32A1 1 0 0 0 17 12Z"/><path fill="currentColor" d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm0 18a8 8 0 1 1 8-8a8 8 0 0 1-8 8Z"/></svg>';

/** Meta gambar untuk pratinjau saat tautan dibagikan (WhatsApp, Facebook, X, dsb.). */
export function socialImageTags(ogImage, alt = '') {
  let src = String(ogImage || '').trim();

  // Scraper menolak URL relatif: lengkapi dengan domain permintaan bila perlu.
  if (src && !/^https?:\/\//i.test(src)) {
    const base = getBase();
    if (base) src = base + src;
  }

  if (!src) return '';
  const safe = h(src);
  const mime = imageMime(src);
  const dim = imageSize(src);
  let tags =
    '<meta property="og:image" content="' + safe + '">' +
    '<meta property="og:image:secure_url" content="' + safe + '">' +
    (mime ? '<meta property="og:image:type" content="' + mime + '">' : '') +
    '<meta name="twitter:image" content="' + safe + '">';
  if (dim && dim.width && dim.height) {
    tags +=
      '<meta property="og:image:width" content="' + dim.width + '">' +
      '<meta property="og:image:height" content="' + dim.height + '">';
  }
  if (alt) {
    tags +=
      '<meta property="og:image:alt" content="' + h(alt) + '">' +
      '<meta name="twitter:image:alt" content="' + h(alt) + '">';
  }
  return tags;
}

export function img(src, alt, width, height, cls, eager = false) {
  if (!src) return '';
  return (
    '<img src="' +
    u(src) +
    '" alt="' +
    h(alt || '') +
    '"' +
    (width ? ' width="' + width + '"' : '') +
    (height ? ' height="' + height + '"' : '') +
    (cls ? ' class="' + h(cls) + '"' : '') +
    (eager ? ' decoding="async">' : ' loading="lazy" decoding="async">')
  );
}

/** Susunan menu utama; bisa diubah dari Pengaturan atau lewat kategori. */
export function menuItems(categories, settings) {
  const raw = settings && settings.main_menu;
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length) return parsed;
    } catch {
      /* pakai susunan bawaan */
    }
  }
  const DEFAULT_SLUGS = ['news', 'kicaumania', 'kabupaten-bandung', 'sport', 'hiburan'];
  const bySlug = new Map(categories.map((c) => [c.slug, c]));
  const items = DEFAULT_SLUGS.filter((slug) => bySlug.has(slug)).map((slug) => {
    const cat = bySlug.get(slug);
    const kids = categories.filter((c) => Number(c.parent_id) === Number(cat.id));
    return {
      label: cat.name,
      slug: cat.slug,
      children: kids.map((k) => ({ label: k.name, slug: k.slug })),
    };
  });
  return items.length ? items : categories.filter((c) => !c.parent_id).map((c) => ({ label: c.name, slug: c.slug }));
}

export function mainMenu(categories, activeSlug, settings) {
  const items = menuItems(categories, settings);
  return items
    .map((item) => {
      const kids = Array.isArray(item.children) ? item.children : [];
      const cls = [
        'menu-item menu-item-type-taxonomy menu-item-object-category',
        kids.length ? 'menu-item-has-children' : '',
        activeSlug === item.slug ? 'current-menu-item' : '',
      ]
        .filter(Boolean)
        .join(' ');
      const sub = kids.length
        ? '<ul class="sub-menu">' +
          kids
            .map(
              (k) =>
                '<li class="menu-item menu-item-type-taxonomy menu-item-object-category"><a href="/category/' +
                u(k.slug) + '/"><span>' + h(k.label) + '</span></a></li>',
            )
            .join('') +
          '</ul>'
        : '';
      return (
        '<li class="' + cls + '"><a href="/category/' + u(item.slug) + '/"><span>' + h(item.label) + '</span></a>' +
        sub + '</li>'
      );
    })
    .join('');
}

/** Daftar menu untuk drawer mobile (top-level + submenu). */
export function mobileMenu(categories, activeSlug, settings) {
  const items = menuItems(categories, settings);
  return items
    .map((item) => {
      const kids = Array.isArray(item.children) ? item.children : [];
      const active = activeSlug === item.slug ? ' current-menu-item' : '';
      const kidsHtml = kids.length
        ? '<ul class="gmr-drawer-sub">' +
          kids
            .map(
              (k) =>
                '<li><a href="/category/' +
                u(k.slug) +
                '/"' +
                (activeSlug === k.slug ? ' class="is-active"' : '') +
                '>' +
                h(k.label) +
                '</a></li>',
            )
            .join('') +
          '</ul>'
        : '';
      return (
        '<li class="gmr-drawer-item' + active + (kids.length ? ' has-children' : '') + '">' +
        '<a href="/category/' + u(item.slug) + '/">' + h(item.label) + '</a>' +
        kidsHtml +
        '</li>'
      );
    })
    .join('');
}

/** Header situs (bar atas, logo + banner, menu utama, dan laci menu seluler). */
function siteHeader({ settings, categories = [], activeSlug = '' }) {
  const siteName = settings.site_name || 'GE Media News';
  const logo = settings.logo || '/img/logo.png';
  const banner = settings.banner_image || '';
  const menu = mainMenu(categories, activeSlug, settings);
  const mobile = mobileMenu(categories, activeSlug, settings);
  const today = formatDateLong(new Date().toISOString());

  return `<div class="gmr-topnavwrap clearfix">
  <div class="container-topnav">
    <div class="list-flex">
      <div class="row-flex gmr-table-date"><span class="gmr-top-date">${h(today)}</span></div>
      <div class="row-flex gmr-table-menu">
        <a id="gmr-topnavresponsive-menu" href="#menus" title="Menu" rel="nofollow" aria-label="Buka menu" aria-controls="gmr-drawer" aria-expanded="false">${MENU_ICON}</a>
        <nav id="site-navigation" class="gmr-topnavmenu pull-right" role="navigation">
          <ul id="primary-menu">
            <li class="menu-item"><a href="/">Beranda</a></li>
            <li class="menu-item"><a href="/tentang-kami/">Tentang Kami</a></li>
            <li class="menu-item"><a href="/pedoman-media-siber/">Pedoman Media Siber</a></li>
            <li class="menu-item"><a href="/admin/">Admin</a></li>
          </ul>
        </nav>
      </div>
      <div class="row-flex gmr-menu-mobile-wrap text-center only-mobile">
        <div class="gmr-logo"><a href="/" class="custom-logo-link" title="${h(siteName)}">${img(logo, siteName, 400, 63, '', true)}</a></div>
      </div>
      <div class="row-flex gmr-table-search last-row">
        <div class="gmr-search-btn"><a href="/cari/" title="Cari berita" aria-label="Cari berita">${SEARCH_ICON}</a></div>
        <div class="gmr-search">
          <form method="get" class="gmr-searchform searchform" action="/cari/">
            <input type="text" name="q" id="s" placeholder="Cari Berita" value="">
            <button type="submit" role="button" aria-label="Submit" class="gmr-search-submit">${SEARCH_ICON}</button>
          </form>
        </div>
      </div>
    </div>
  </div>
</div>

<div class="container">
  <div class="clearfix gmr-headwrapper">
    <div class="gmr-logo"><a href="/" class="custom-logo-link" title="${h(siteName)}">${img(logo, siteName, 400, 63, '', true)}</a></div>
    ${banner ? '<div class="newkarma-core-topbanner">' + img(banner, siteName, 1280, 330, '', true) + '</div>' : ''}
  </div>
</div>

<header id="masthead" class="site-header" role="banner">
  <div class="top-header">
    <div class="container">
      <div class="gmr-menuwrap clearfix">
        <nav id="site-navigation" class="gmr-mainmenu" role="navigation">
          <ul id="primary-menu" class="menu">${menu}</ul>
        </nav>
      </div>
    </div>
  </div>
</header>

<div class="gmr-drawer" id="gmr-drawer" hidden>
  <div class="gmr-drawer-backdrop" data-drawer-close></div>
  <div class="gmr-drawer-panel" role="dialog" aria-modal="true" aria-label="Menu utama">
    <div class="gmr-drawer-head">
      <span class="gmr-drawer-brand">${h(siteName)}</span>
      <button type="button" class="gmr-drawer-close" data-drawer-close aria-label="Tutup menu">
        <svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg>
      </button>
    </div>
    <form class="gmr-drawer-search" method="get" action="/cari/">
      <input type="search" name="q" placeholder="Cari berita" aria-label="Cari berita">
      <button type="submit" aria-label="Cari">${SEARCH_ICON}</button>
    </form>
    <nav class="gmr-drawer-nav" aria-label="Menu utama">
      <ul class="gmr-drawer-list">
        <li class="gmr-drawer-item"><a href="/">Beranda</a></li>
        ${mobile}
      </ul>
    </nav>
    <div class="gmr-drawer-foot">
      <a href="/tentang-kami/">Tentang Kami</a>
      <a href="/pedoman-media-siber/">Pedoman Media Siber</a>
      <a href="/kebijakan-privasi/">Kebijakan Privasi</a>
    </div>
  </div>
</div>`;
}

/** Footer situs: logo, tautan sosial, dan menu hak cipta. */
function siteFooter(settings) {
  const siteName = settings.site_name || 'GE Media News';

  return `<footer id="colophon" class="site-footer" role="contentinfo">
  <div class="container">
    <div class="clearfix footer-content">
      <div class="gmr-footer-logo pull-left">
        <a href="/" class="custom-footerlogo-link">${img(settings.footer_logo || '/img/logo-footer.png', siteName, 350, 56)}</a>
      </div>
      <ul class="footer-social-icon pull-right">
        <li><a href="${u(settings.social_facebook || '#')}" title="Facebook" class="facebook" target="_blank" rel="nofollow noopener">&nbsp;</a></li>
        <li><a href="${u(settings.social_twitter || '#')}" title="Twitter" class="twitter" target="_blank" rel="nofollow noopener">&nbsp;</a></li>
        <li><a href="${u(settings.social_instagram || '#')}" title="Instagram" class="instagram" target="_blank" rel="nofollow noopener">&nbsp;</a></li>
      </ul>
    </div>
    <span class="pull-left theme-copyright">${h(settings.footer_copyright || '© GE Media News')}</span>
    <ul id="copyright-menu" class="menu">
      <li class="menu-item"><a href="/pedoman-media-siber/">Pedoman Media Siber</a></li>
      <li class="menu-item"><a href="/tentang-kami/">Tentang Kami</a></li>
      <li class="menu-item"><a href="/kebijakan-privasi/">Kebijakan Privasi</a></li>
    </ul>
  </div>
</footer>`;
}

/** Kerangka halaman penuh (header, kolom, footer). */
export function layout(opts) {
  const {
    settings,
    categories = [],
    title = '',
    description = '',
    canonical = '',
    ogImage = '',
    bodyClass = '',
    content = '',
    topContent = '',
    belowContent = '',
    sidebarLeft = '',
    sidebarRight = '',
    activeSlug = '',
  } = opts;

  const siteName = settings.site_name || 'GE Media News';
  const fullTitle = title ? title + ' - ' + siteName : siteName;
  const desc = description || settings.site_tagline || '';

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">
<title>${h(fullTitle)}</title>
<meta name="description" content="${h(desc)}">
${canonical ? '<link rel="canonical" href="' + h(canonical) + '">' : ''}
<meta property="og:locale" content="id_ID">
<meta property="og:site_name" content="${h(siteName)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${h(fullTitle)}">
<meta property="og:description" content="${h(desc)}">
${canonical ? '<meta property="og:url" content="' + h(canonical) + '">' : ''}
${socialImageTags(ogImage, siteName)}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${h(fullTitle)}">
<meta name="twitter:description" content="${h(desc)}">
<link rel="alternate" type="application/rss+xml" title="${h(siteName)} Feed" href="/feed/">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/jpeg" href="/img/site-icon-32.jpg" sizes="32x32">
<link rel="icon" type="image/jpeg" href="/img/site-icon-192.jpg" sizes="192x192">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.jpg">
<meta name="msapplication-TileImage" content="/img/site-icon-192.jpg">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Open+Sans:ital,wght@0,300..700;1,300..700&family=Quicksand:wght@300..700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/core.css?v=1">
<link rel="stylesheet" href="/css/theme.css?v=1">
<link rel="stylesheet" href="/css/pvc.css?v=1">
<link rel="stylesheet" href="/css/inline.css?v=1">
<link rel="stylesheet" href="/css/app.css?v=4">
<link rel="stylesheet" href="/css/polish.css?v=1">
</head>
<body class="gmr-theme ${h(bodyClass)}">

<a class="skip-link screen-reader-text" href="#main">Lewati ke konten</a>

${siteHeader({ settings, categories, activeSlug })}

<div class="site inner-wrap" id="site-container">
  <div id="content" class="gmr-content">
    <div class="container">
      <div class="row">
        <div id="primary" class="content-area col-md-content">
          ${topContent}
          ${
            sidebarLeft || content
              ? '<div class="row">' +
                (sidebarLeft
                  ? '<aside id="secondary" class="widget-area col-md-sb-l pos-sticky" role="complementary">' + sidebarLeft + '</aside>'
                  : '') +
                '<div class="col-md-content-c">' + content + '</div>' +
                '</div>'
              : ''
          }
          ${belowContent}
        </div>
        ${
          sidebarRight
            ? '<aside id="secondary-r" class="widget-area col-md-sb-r pos-sticky" role="complementary">' + sidebarRight + '</aside>'
            : ''
        }
      </div>
    </div>
  </div>
</div>

${siteFooter(settings)}

<div class="gmr-ontop gmr-hide" id="gmr-ontop" title="Ke atas">${ARROW_ICON}</div>
<script src="/js/app.js?v=3" defer></script>
</body>
</html>`;
}

/** Kerangka halaman gaya AMP (artikel & halaman statis): kolom sempit terpusat. */
export function layoutAmp(opts) {
  const {
    settings,
    categories = [],
    title = '',
    description = '',
    canonical = '',
    ogImage = '',
    bodyClass = '',
    content = '',
    activeSlug = '',
  } = opts;

  const siteName = settings.site_name || 'GE Media News';
  const fullTitle = title ? title + ' - ' + siteName : siteName;
  const desc = description || settings.site_tagline || '';

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">
<title>${h(fullTitle)}</title>
<meta name="description" content="${h(desc)}">
${canonical ? '<link rel="canonical" href="' + h(canonical) + '">' : ''}
<meta property="og:locale" content="id_ID">
<meta property="og:site_name" content="${h(siteName)}">
<meta property="og:type" content="article">
<meta property="og:title" content="${h(title || fullTitle)}">
<meta property="og:description" content="${h(desc)}">
${canonical ? '<meta property="og:url" content="' + h(canonical) + '">' : ''}
${socialImageTags(ogImage, title || siteName)}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${h(title || fullTitle)}">
<meta name="twitter:description" content="${h(desc)}">
<link rel="alternate" type="application/rss+xml" title="${h(siteName)} Feed" href="/feed/">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/jpeg" href="/img/site-icon-32.jpg" sizes="32x32">
<link rel="icon" type="image/jpeg" href="/img/site-icon-192.jpg" sizes="192x192">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.jpg">
<meta name="msapplication-TileImage" content="/img/site-icon-192.jpg">
<link rel="stylesheet" href="/css/core.css?v=1">
<link rel="stylesheet" href="/css/theme.css?v=1">
<link rel="stylesheet" href="/css/inline.css?v=1">
<link rel="stylesheet" href="/css/app.css?v=4">
<link rel="stylesheet" href="/css/polish.css?v=1">
</head>
<body class="amp-view ${h(bodyClass)}">
<a class="skip-link screen-reader-text" href="#main">Lewati ke konten</a>

${siteHeader({ settings, categories, activeSlug })}

<div class="site inner-wrap" id="site-container">
  <div id="content" class="gmr-content">
    <div class="container">
      <div class="row">
        <div id="primary" class="content-area col-md-content">
          ${content}
        </div>
      </div>
    </div>
  </div>
</div>

${siteFooter(settings)}

<div class="gmr-ontop gmr-hide" id="gmr-ontop" title="Ke atas">${ARROW_ICON}</div>
<script src="/js/app.js?v=3" defer></script>
</body>
</html>`;
}
