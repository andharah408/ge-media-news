<?php
/**
 * Kerangka tampilan: header, footer, menu, meta pratinjau tautan.
 */

require_once __DIR__ . '/data.php';
require_once __DIR__ . '/util.php';

const GE_MENU_ICON = '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" role="img" width="1em" height="1em" viewBox="0 0 24 24"><path d="M4 6h16v2H4zm0 5h16v2H4zm0 5h16v2H4z" fill="currentColor"/></svg>';
const GE_SEARCH_ICON = '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" role="img" width="1em" height="1em" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></g></svg>';
const GE_ARROW_ICON = '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" role="img" width="1em" height="1em" viewBox="0 0 24 24"><path fill="currentColor" d="M17 12v-.09a.88.88 0 0 0-.06-.28a.72.72 0 0 0-.11-.19a1 1 0 0 0-.09-.13l-2.86-3a1 1 0 0 0-1.45 1.38L13.66 11H8a1 1 0 0 0 0 2h5.59l-1.3 1.29a1 1 0 0 0 0 1.42a1 1 0 0 0 1.42 0l3-3a1 1 0 0 0 .21-.32A1 1 0 0 0 17 12Z"/><path fill="currentColor" d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm0 18a8 8 0 1 1 8-8a8 8 0 0 1-8 8Z"/></svg>';

/** Basis URL situs: dari Pengaturan, kalau kosong ditebak dari permintaan. */
function site_base(?array $settings = null): string {
    $settings = $settings ?? get_settings();
    $raw = trim((string)($settings['base_url'] ?? ''));
    if ($raw === '') {
        $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
            || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https')
            || ((int)($_SERVER['SERVER_PORT'] ?? 0) === 443);
        $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
        // Buang port non-standar yang ditambahkan proxy agar canonical tetap bersih.
        $raw = ($https ? 'https://' : 'http://') . $host;
    }
    return rtrim($raw, '/');
}

/** Tag meta gambar untuk pratinjau WhatsApp / Facebook / X / Telegram. */
function social_image_tags($ogImage, string $alt = ''): string {
    $src = trim((string)$ogImage);
    if ($src !== '' && !preg_match('#^https?://#i', $src)) {
        $src = site_base() . '/' . ltrim($src, '/');
    }
    if ($src === '') return '';

    $safe = h($src);
    $mime = image_mime($src);
    $dim = image_size($src);

    $tags = '<meta property="og:image" content="' . $safe . '">'
        . '<meta property="og:image:secure_url" content="' . $safe . '">'
        . ($mime ? '<meta property="og:image:type" content="' . h($mime) . '">' : '')
        . '<meta name="twitter:image" content="' . $safe . '">';

    if ($dim && $dim['width'] > 0 && $dim['height'] > 0) {
        $tags .= '<meta property="og:image:width" content="' . $dim['width'] . '">'
            . '<meta property="og:image:height" content="' . $dim['height'] . '">';
    }
    if ($alt !== '') {
        $tags .= '<meta property="og:image:alt" content="' . h($alt) . '">'
            . '<meta name="twitter:image:alt" content="' . h($alt) . '">';
    }
    return $tags;
}

/** Tag <img> dengan atribut ukuran (mengurangi pergeseran layout). */
function img($src, $alt, $width = null, $height = null, $cls = '', bool $eager = false): string {
    if (!$src) return '';
    return '<img src="' . u($src) . '" alt="' . h($alt ?: '') . '"'
        . ($width ? ' width="' . (int)$width . '"' : '')
        . ($height ? ' height="' . (int)$height . '"' : '')
        . ($cls ? ' class="' . h($cls) . '"' : '')
        . ($eager ? ' decoding="async">' : ' loading="lazy" decoding="async">');
}

/** Susunan menu utama (dari Pengaturan atau kategori bawaan). */
function menu_items(array $categories, array $settings): array {
    $raw = trim((string)($settings['main_menu'] ?? ''));
    if ($raw !== '') {
        $parsed = json_decode($raw, true);
        if (is_array($parsed) && $parsed) return $parsed;
    }
    $defaults = ['news', 'kicaumania', 'kabupaten-bandung', 'sport', 'hiburan'];
    $bySlug = [];
    foreach ($categories as $c) $bySlug[(string)$c['slug']] = $c;

    $items = [];
    foreach ($defaults as $slug) {
        if (!isset($bySlug[$slug])) continue;
        $cat = $bySlug[$slug];
        $kids = [];
        foreach ($categories as $c) {
            if ((int)($c['parent_id'] ?? 0) === (int)$cat['id']) {
                $kids[] = ['label' => $c['name'], 'slug' => $c['slug']];
            }
        }
        $items[] = ['label' => $cat['name'], 'slug' => $cat['slug'], 'children' => $kids];
    }
    if ($items) return $items;

    $items = [];
    foreach ($categories as $c) {
        if (empty($c['parent_id'])) $items[] = ['label' => $c['name'], 'slug' => $c['slug']];
    }
    return $items;
}

function main_menu(array $categories, string $activeSlug, array $settings): string {
    $out = '';
    foreach (menu_items($categories, $settings) as $item) {
        $kids = (isset($item['children']) && is_array($item['children'])) ? $item['children'] : [];
        $cls = 'menu-item menu-item-type-taxonomy menu-item-object-category'
            . ($kids ? ' menu-item-has-children' : '')
            . ($activeSlug === ($item['slug'] ?? '') ? ' current-menu-item' : '');
        $sub = '';
        if ($kids) {
            $sub = '<ul class="sub-menu">';
            foreach ($kids as $k) {
                $sub .= '<li class="menu-item"><a href="/category/' . u($k['slug']) . '/"><span>'
                    . h($k['label']) . '</span></a></li>';
            }
            $sub .= '</ul>';
        }
        $out .= '<li class="' . $cls . '"><a href="/category/' . u($item['slug'] ?? '') . '/"><span>'
            . h($item['label'] ?? '') . '</span></a>' . $sub . '</li>';
    }
    return $out;
}

function mobile_menu(array $categories, string $activeSlug, array $settings): string {
    $out = '';
    foreach (menu_items($categories, $settings) as $item) {
        $kids = (isset($item['children']) && is_array($item['children'])) ? $item['children'] : [];
        $active = $activeSlug === ($item['slug'] ?? '') ? ' current-menu-item' : '';
        $kidsHtml = '';
        if ($kids) {
            $kidsHtml = '<ul class="gmr-drawer-sub">';
            foreach ($kids as $k) {
                $kidsHtml .= '<li><a href="/category/' . u($k['slug']) . '/"'
                    . ($activeSlug === $k['slug'] ? ' class="is-active"' : '') . '>'
                    . h($k['label']) . '</a></li>';
            }
            $kidsHtml .= '</ul>';
        }
        $out .= '<li class="gmr-drawer-item' . $active . ($kids ? ' has-children' : '') . '">'
            . '<a href="/category/' . u($item['slug'] ?? '') . '/">' . h($item['label'] ?? '') . '</a>'
            . $kidsHtml . '</li>';
    }
    return $out;
}

function site_header(array $settings, array $categories, string $activeSlug): string {
    $siteName = $settings['site_name'] ?: 'GE Media News';
    $logo = $settings['logo'] ?: '/img/logo.png';
    $banner = $settings['banner_image'] ?: '';
    $menu = main_menu($categories, $activeSlug, $settings);
    $mobile = mobile_menu($categories, $activeSlug, $settings);
    $today = format_date_long(date('Y-m-d H:i:s'));

    return '<div class="gmr-topnavwrap clearfix">
  <div class="container-topnav">
    <div class="list-flex">
      <div class="row-flex gmr-table-date"><span class="gmr-top-date">' . h($today) . '</span></div>
      <div class="row-flex gmr-table-menu">
        <a id="gmr-topnavresponsive-menu" href="#menus" title="Menu" rel="nofollow" aria-label="Buka menu" aria-controls="gmr-drawer" aria-expanded="false">' . GE_MENU_ICON . '</a>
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
        <div class="gmr-logo"><a href="/" class="custom-logo-link" title="' . h($siteName) . '">' . img($logo, $siteName, 400, 63, '', true) . '</a></div>
      </div>
      <div class="row-flex gmr-table-search last-row">
        <div class="gmr-search-btn"><a href="/cari/" title="Cari berita" aria-label="Cari berita">' . GE_SEARCH_ICON . '</a></div>
        <div class="gmr-search">
          <form method="get" class="gmr-searchform searchform" action="/cari/">
            <input type="text" name="q" id="s" placeholder="Cari Berita" value="">
            <button type="submit" role="button" aria-label="Submit" class="gmr-search-submit">' . GE_SEARCH_ICON . '</button>
          </form>
        </div>
      </div>
    </div>
  </div>
</div>

<div class="container">
  <div class="clearfix gmr-headwrapper">
    <div class="gmr-logo"><a href="/" class="custom-logo-link" title="' . h($siteName) . '">' . img($logo, $siteName, 400, 63, '', true) . '</a></div>
    ' . ($banner ? '<div class="newkarma-core-topbanner">' . img($banner, $siteName, 1280, 330, '', true) . '</div>' : '') . '
  </div>
</div>

<header id="masthead" class="site-header" role="banner">
  <div class="top-header">
    <div class="container">
      <div class="gmr-menuwrap clearfix">
        <nav id="site-navigation" class="gmr-mainmenu" role="navigation">
          <ul id="primary-menu" class="menu">' . $menu . '</ul>
        </nav>
      </div>
    </div>
  </div>
</header>

<div class="gmr-drawer" id="gmr-drawer" hidden>
  <div class="gmr-drawer-backdrop" data-drawer-close></div>
  <div class="gmr-drawer-panel" role="dialog" aria-modal="true" aria-label="Menu utama">
    <div class="gmr-drawer-head">
      <span class="gmr-drawer-brand">' . h($siteName) . '</span>
      <button type="button" class="gmr-drawer-close" data-drawer-close aria-label="Tutup menu">
        <svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg>
      </button>
    </div>
    <form class="gmr-drawer-search" method="get" action="/cari/">
      <input type="search" name="q" placeholder="Cari berita" aria-label="Cari berita">
      <button type="submit" aria-label="Cari">' . GE_SEARCH_ICON . '</button>
    </form>
    <nav class="gmr-drawer-nav" aria-label="Menu utama">
      <ul class="gmr-drawer-list">
        <li class="gmr-drawer-item"><a href="/">Beranda</a></li>
        ' . $mobile . '
      </ul>
    </nav>
    <div class="gmr-drawer-foot">
      <a href="/tentang-kami/">Tentang Kami</a>
      <a href="/pedoman-media-siber/">Pedoman Media Siber</a>
      <a href="/kebijakan-privasi/">Kebijakan Privasi</a>
    </div>
  </div>
</div>';
}

function site_footer(array $settings): string {
    $siteName = $settings['site_name'] ?: 'GE Media News';
    return '<footer id="colophon" class="site-footer" role="contentinfo">
  <div class="container">
    <div class="clearfix footer-content">
      <div class="gmr-footer-logo pull-left">
        <a href="/" class="custom-footerlogo-link">' . img($settings['footer_logo'] ?: '/img/logo-footer.png', $siteName, 350, 56) . '</a>
      </div>
      <ul class="footer-social-icon pull-right">
        <li><a href="' . u($settings['social_facebook'] ?: '#') . '" title="Facebook" class="facebook" target="_blank" rel="nofollow noopener">&nbsp;</a></li>
        <li><a href="' . u($settings['social_twitter'] ?: '#') . '" title="Twitter" class="twitter" target="_blank" rel="nofollow noopener">&nbsp;</a></li>
        <li><a href="' . u($settings['social_instagram'] ?: '#') . '" title="Instagram" class="instagram" target="_blank" rel="nofollow noopener">&nbsp;</a></li>
      </ul>
    </div>
    <span class="pull-left theme-copyright">' . h($settings['footer_copyright'] ?: '© GE Media News') . '</span>
    <ul id="copyright-menu" class="menu">
      <li class="menu-item"><a href="/pedoman-media-siber/">Pedoman Media Siber</a></li>
      <li class="menu-item"><a href="/tentang-kami/">Tentang Kami</a></li>
      <li class="menu-item"><a href="/kebijakan-privasi/">Kebijakan Privasi</a></li>
    </ul>
  </div>
</footer>';
}

/** Kepala dokumen (meta, CSS, ikon). */
function page_head(array $settings, string $title, string $description, string $canonical, string $ogImage, bool $article = false): string {
    $siteName = $settings['site_name'] ?: 'GE Media News';
    $fullTitle = $title !== '' ? $title . ' - ' . $siteName : $siteName;
    $desc = $description !== '' ? $description : (string)($settings['site_tagline'] ?? '');

    return '<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">
<title>' . h($fullTitle) . '</title>
<meta name="description" content="' . h($desc) . '">
' . ($canonical !== '' ? '<link rel="canonical" href="' . h($canonical) . '">' : '') . '
<meta property="og:locale" content="id_ID">
<meta property="og:site_name" content="' . h($siteName) . '">
<meta property="og:type" content="' . ($article ? 'article' : 'website') . '">
<meta property="og:title" content="' . h($title !== '' ? $title : $fullTitle) . '">
<meta property="og:description" content="' . h($desc) . '">
' . ($canonical !== '' ? '<meta property="og:url" content="' . h($canonical) . '">' : '') . '
' . social_image_tags($ogImage, $title !== '' ? $title : $siteName) . '
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="' . h($title !== '' ? $title : $fullTitle) . '">
<meta name="twitter:description" content="' . h($desc) . '">
<link rel="alternate" type="application/rss+xml" title="' . h($siteName) . ' Feed" href="/feed/">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/jpeg" href="/img/site-icon-32.jpg" sizes="32x32">
<link rel="icon" type="image/jpeg" href="/img/site-icon-192.jpg" sizes="192x192">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.jpg">
<meta name="msapplication-TileImage" content="/img/site-icon-192.jpg">';
}

/** Kerangka halaman penuh (header, kolom, footer). */
function layout(array $opts): string {
    $settings = $opts['settings'] ?? get_settings();
    $categories = $opts['categories'] ?? [];
    $title = (string)($opts['title'] ?? '');
    $description = (string)($opts['description'] ?? '');
    $canonical = (string)($opts['canonical'] ?? '');
    $ogImage = (string)($opts['ogImage'] ?? '');
    $bodyClass = (string)($opts['bodyClass'] ?? '');
    $content = (string)($opts['content'] ?? '');
    $topContent = (string)($opts['topContent'] ?? '');
    $belowContent = (string)($opts['belowContent'] ?? '');
    $sidebarLeft = (string)($opts['sidebarLeft'] ?? '');
    $sidebarRight = (string)($opts['sidebarRight'] ?? '');
    $activeSlug = (string)($opts['activeSlug'] ?? '');
    $amp = !empty($opts['amp']);

    $inner = '';
    if ($amp) {
        $inner = '<div id="primary" class="content-area col-md-content">' . $content . '</div>';
    } else {
        $inner = '<div id="primary" class="content-area col-md-content">' . $topContent;
        if ($sidebarLeft !== '' || $content !== '') {
            $inner .= '<div class="row">';
            if ($sidebarLeft !== '') {
                $inner .= '<aside id="secondary" class="widget-area col-md-sb-l pos-sticky" role="complementary">' . $sidebarLeft . '</aside>';
            }
            $inner .= '<div class="col-md-content-c">' . $content . '</div></div>';
        }
        $inner .= $belowContent . '</div>';
        if ($sidebarRight !== '') {
            $inner .= '<aside id="secondary-r" class="widget-area col-md-sb-r pos-sticky" role="complementary">' . $sidebarRight . '</aside>';
        }
    }

    return '<!DOCTYPE html>
<html lang="id">
<head>
' . page_head($settings, $title, $description, $canonical, $ogImage, $amp) . '
' . ($amp ? '' : '<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Open+Sans:ital,wght@0,300..700;1,300..700&family=Quicksand:wght@300..700&display=swap" rel="stylesheet">') . '
<link rel="stylesheet" href="/css/core.css?v=1">
<link rel="stylesheet" href="/css/theme.css?v=1">
' . ($amp ? '' : '<link rel="stylesheet" href="/css/pvc.css?v=1">') . '
<link rel="stylesheet" href="/css/inline.css?v=1">
<link rel="stylesheet" href="/css/app.css?v=4">
<link rel="stylesheet" href="/css/polish.css?v=1">
</head>
<body class="' . ($amp ? 'amp-view ' : 'gmr-theme ') . h($bodyClass) . '">

<a class="skip-link screen-reader-text" href="#main">Lewati ke konten</a>

' . site_header($settings, $categories, $activeSlug) . '

<div class="site inner-wrap" id="site-container">
  <div id="content" class="gmr-content">
    <div class="container">
      <div class="row">
        ' . $inner . '
      </div>
    </div>
  </div>
</div>

' . site_footer($settings) . '

<div class="gmr-ontop gmr-hide" id="gmr-ontop" title="Ke atas">' . GE_ARROW_ICON . '</div>
<script src="/js/app.js?v=3" defer></script>
</body>
</html>';
}

/** Kerangka gaya artikel (kolom sempit terpusat). */
function layout_amp(array $opts): string {
    $opts['amp'] = true;
    return layout($opts);
}
