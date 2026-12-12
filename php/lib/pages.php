<?php
/**
 * Markup halaman: beranda, kategori, pencarian, artikel, halaman statis.
 */

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/data.php';
require_once __DIR__ . '/posts.php';
require_once __DIR__ . '/render.php';
require_once __DIR__ . '/widgets.php';
require_once __DIR__ . '/util.php';

const GE_ARROW = '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" role="img" width="1em" height="1em" viewBox="0 0 24 24"><path fill="currentColor" d="M17 12v-.09a.88.88 0 0 0-.06-.28a.72.72 0 0 0-.11-.19a1 1 0 0 0-.09-.13l-2.86-3a1 1 0 0 0-1.45 1.38L13.66 11H8a1 1 0 0 0 0 2h5.59l-1.3 1.29a1 1 0 0 0 0 1.42a1 1 0 0 0 1.42 0l3-3a1 1 0 0 0 .21-.32A1 1 0 0 0 17 12Z"/><path fill="currentColor" d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm0 18a8 8 0 1 1 8-8a8 8 0 0 1-8 8Z"/></svg>';

/** Gambar untuk pratinjau tautan: banner situs, kalau tidak ada pakai logo. */
function share_image(array $settings, string $base): string {
    $banner = trim((string)($settings['banner_image'] ?? ''));
    if ($banner !== '' && image_exists($banner)) return absolute_src($banner, $base);
    return $base . (trim((string)($settings['logo'] ?? '')) ?: '/img/logo.png');
}

function title_bar(string $label, string $extra = ''): string {
    return '<div class="gmr-box-content hentry gmr-archive clearfix">'
        . '<h2 class="page-title" itemprop="headline"><span>' . h($label) . '</span></h2>' . $extra . '</div>';
}

/** Kartu artikel pada daftar arsip. */
function post_card(array $post): string {
    $text = strip_tags_text($post['content'] ?? '') ?: (string)($post['excerpt'] ?? '');
    $cat = !empty($post['category_slug'])
        ? '<span class="cat-links"><a href="/category/' . u($post['category_slug']) . '/" rel="category tag">'
          . h($post['category_name']) . '</a></span>'
        : '';

    return '<article class="gmr-smallthumb clearfix item-infinite has-post-thumbnail" itemscope itemtype="https://schema.org/CreativeWork">'
        . '<div class="gmr-box-content hentry gmr-archive clearfix">'
        . (image_exists($post['image'] ?? '')
            ? '<div class="content-thumbnail"><a href="/' . u($post['slug']) . '/" title="' . h($post['title']) . '">'
              . img($post['image'], $post['title'], 150, 150, 'attachment-medium size-medium wp-post-image')
              . '</a></div>'
            : '')
        . '<div class="item-article">'
        . '<header class="entry-header"><h2 class="entry-title" itemprop="headline">'
        . '<a href="/' . u($post['slug']) . '/" itemprop="url" title="' . h($post['title']) . '" rel="bookmark">' . h($post['title']) . '</a>'
        . '</h2></header>'
        . '<div class="entry-meta"><div class="gmr-metacontent">' . $cat
        . '<span class="posted-on"><span class="byline">|</span><time class="entry-date published updated">'
        . h(format_date($post['published_at'])) . '</time></span></div></div>'
        . '<div class="entry-content entry-content-archive"><p>' . h(excerpt_from($text, 165))
        . ' <a class="read-more" href="/' . u($post['slug']) . '/" title="' . h($post['title']) . '"></a></p></div>'
        . '</div></div></article>';
}

function pagination(array $pager, string $base): string {
    if ($pager['pages'] <= 1) return '';
    $link = static fn(int $n, string $label) => '<li><a href="' . u($base . 'page/' . $n . '/') . '">' . $label . '</a></li>';

    $out = ($pager['next']
            ? '<p><a class="view-more-button heading-text" href="' . u($base . 'page/' . $pager['next'] . '/') . '" rel="next">Lihat Selengkapnya</a></p>'
            : '<p class="infinite-scroll-error">Tidak ada lagi halaman untuk dimuat.</p>')
        . '<div class="inf-pagination"><ul class="page-numbers">';

    if ($pager['prev']) $out .= $link($pager['prev'], '&laquo; Sebelumnya');
    $from = max(1, $pager['current'] - 2);
    $to = min($pager['pages'], $pager['current'] + 2);
    for ($n = $from; $n <= $to; $n++) {
        $out .= $n === $pager['current']
            ? '<li><span class="page-numbers current">' . $n . '</span></li>'
            : $link($n, (string)$n);
    }
    if ($pager['next']) $out .= $link($pager['next'], 'Berikutnya &raquo;');
    return $out . '</ul></div>';
}

function big_slider(array $posts): string {
    if (!$posts) return '';
    $items = '';
    foreach ($posts as $p) {
        $cats = !empty($p['category_slug'])
            ? '<a href="/category/' . u($p['category_slug']) . '/" rel="category tag">' . h($p['category_name']) . '</a>'
            : '';
        $items .= '<div class="item gmr-slider-content">'
            . (image_exists($p['image'] ?? '')
                ? '<div class="other-content-thumbnail"><a href="/' . u($p['slug']) . '/" title="' . h($p['title']) . '">'
                  . img($p['image'], $p['title'], 750, 400, 'wp-post-image', true) . '</a></div>'
                : '')
            . '<div class="gmr-slide-title"><div class="cat-links-bg">' . $cats . '</div>'
            . '<a href="/' . u($p['slug']) . '/" class="rp-title" title="' . h($p['title']) . '">' . h($p['title']) . '</a>'
            . '<div class="gmr-metacontent"><span class="posted-on">' . h(format_date($p['published_at'])) . '</span></div>'
            . '</div></div>';
    }
    return '<div class="clearfix gmr-modulehome"><div class="gmr-widget-carousel gmr-big-carousel owl-carousel owl-theme">'
        . $items . '</div></div>';
}

function mini_slider(array $posts): string {
    if (!$posts) return '';
    $items = '';
    foreach ($posts as $p) {
        $items .= '<div class="item gmr-slider-content">'
            . (image_exists($p['image'] ?? '')
                ? '<div class="other-content-thumbnail"><a href="/' . u($p['slug']) . '/" title="' . h($p['title']) . '">'
                  . img($p['image'], $p['title'], 300, 178, 'wp-post-image', true) . '</a></div>'
                : '')
            . '<div class="gmr-slide-title"><a href="/' . u($p['slug']) . '/" class="rp-title" title="' . h($p['title']) . '">'
            . h($p['title']) . '</a></div></div>';
    }
    return '<div class="clearfix gmr-element-carousel"><div class="gmr-owl-wrap">'
        . '<div class="gmr-owl-carousel owl-carousel owl-theme class-widgetslider">' . $items . '</div>'
        . '</div></div>';
}

/** Widget slider gambar (bawah beranda). */
function slider_widget(array $settings, array $categories, string $slug): string {
    $cat = null;
    foreach ($categories as $c) {
        if ((string)$c['slug'] === $slug) { $cat = $c; break; }
    }
    if (!$cat) return '';

    $posts = array_values(array_filter(category_posts($cat['id'], 30), static function ($p) {
        return image_exists($p['image'] ?? '');
    }));
    $posts = array_slice($posts, 0, 3);
    if (!$posts) return '';

    $items = '';
    foreach ($posts as $p) {
        $items .= '<div class="gmr-widget-slider-item">'
            . '<div class="other-content-thumbnail"><a href="/' . u($p['slug']) . '/" title="' . h($p['title']) . '">'
            . img($p['image'], $p['title'], 400, 267, 'wp-post-image') . '</a></div>'
            . '<a class="gmr-widget-slider-title" href="/' . u($p['slug']) . '/" title="' . h($p['title']) . '">'
            . h($p['title']) . '</a></div>';
    }

    return '<div class="gmr-box-content item-infinite home-module"><div class="widget newkarma-widget-slider">'
        . '<h3 class="widget-title"><span>' . h($cat['name'])
        . '<a href="/category/' . u($cat['slug']) . '/" class="widget-url" title="' . h($cat['name']) . '">' . GE_ARROW . '</a>'
        . '</span></h3>'
        . '<div class="gmr-widget-slider-row">' . $items . '</div></div></div>';
}

/* ------------------------------ beranda ------------------------------ */

function render_home(array $settings, array $categories, int $page = 1): string {
    $per = (int)($settings['posts_per_page'] ?: 10);
    if ($per < 1) $per = 10;
    $sliderLimit = (int)($settings['slider_limit'] ?: 4);
    if ($sliderLimit < 1) $sliderLimit = 4;

    $sliderPosts = latest_posts($sliderLimit);
    $total = (int)(scalar("SELECT COUNT(*) FROM posts WHERE status = 'publish'") ?? 0);
    $pager = paginate($total, $page, $per);
    $posts = all(
        GE_POST_SELECT . " WHERE p.status = 'publish' ORDER BY p.published_at DESC LIMIT " . $per . ' OFFSET ' . $pager['offset']
    );

    $topSlug = (string)($settings['top_category'] ?? 'berita-terkini');
    $top = null;
    foreach ($categories as $c) {
        if ((string)$c['slug'] === $topSlug) { $top = $c; break; }
    }

    $list = '';
    foreach ($posts as $p) $list .= post_card($p);

    return layout([
        'settings' => $settings,
        'categories' => $categories,
        'title' => $page > 1 ? 'Halaman ' . $page : '',
        'description' => (string)($settings['site_tagline'] ?? ''),
        'canonical' => site_base($settings) . '/',
        'ogImage' => share_image($settings, site_base($settings)),
        'bodyClass' => 'home blog',
        'topContent' => big_slider(array_slice($sliderPosts, 0, $sliderLimit)) . mini_slider(array_slice($sliderPosts, 0, 5)),
        'content' => title_bar($page > 1 ? 'Berita Utama - Halaman ' . $page : ($top['name'] ?? 'Berita Utama'))
            . '<main id="main" class="site-main site-main-archive gmr-infinite-selector" role="main">'
            . '<div id="gmr-main-load">' . $list . '</div>'
            . pagination($pager, '/') . '</main>',
        'belowContent' => slider_widget($settings, $categories, (string)($settings['home_bottom_category'] ?: 'kicaumania')),
        'sidebarLeft' => sidebar_left($settings),
        'sidebarRight' => sidebar_right($settings),
    ]);
}

/* ------------------------------ kategori ----------------------------- */

function render_category(array $settings, array $categories, array $category, int $page = 1): string {
    $per = (int)($settings['posts_per_page'] ?: 10);
    if ($per < 1) $per = 10;

    $total = (int)(scalar("SELECT COUNT(*) FROM posts WHERE status = 'publish' AND category_id = ?", [$category['id']]) ?? 0);
    $pager = paginate($total, $page, $per);
    $posts = category_posts_page($category['id'], $per, $pager['offset']);

    $list = '';
    foreach ($posts as $p) $list .= post_card($p);
    if ($list === '') $list = '<div class="gmr-box-content"><p>Belum ada artikel pada kategori ini.</p></div>';

    $label = (string)$category['name'];
    if ($page > 1) $label .= ' - Halaman ' . $page;

    return layout([
        'settings' => $settings,
        'categories' => $categories,
        'title' => $label,
        'description' => (string)($category['description'] ?: ($settings['site_tagline'] ?? '')),
        'canonical' => site_base($settings) . '/category/' . $category['slug'] . '/',
        'ogImage' => share_image($settings, site_base($settings)),
        'bodyClass' => 'archive category category-' . $category['slug'],
        'activeSlug' => (string)$category['slug'],
        'topContent' => mini_slider(category_posts($category['id'], 5)),
        'content' => title_bar($label)
            . '<main id="main" class="site-main site-main-archive gmr-infinite-selector" role="main">'
            . '<div id="gmr-main-load">' . $list . '</div>'
            . pagination($pager, '/category/' . $category['slug'] . '/') . '</main>',
        'sidebarLeft' => sidebar_left($settings),
        'sidebarRight' => sidebar_right($settings),
    ]);
}

/** Artikel satu kategori dengan limit & offset (untuk paginasi). */
function category_posts_page($categoryId, int $limit, int $offset): array {
    return all(
        GE_POST_SELECT . " WHERE p.status = 'publish' AND p.category_id = ?
         ORDER BY p.published_at DESC LIMIT " . max(1, $limit) . ' OFFSET ' . max(0, $offset),
        [to_int($categoryId)]
    );
}

/* ------------------------------ pencarian ---------------------------- */

function render_search(array $settings, array $categories, string $query, int $page = 1): string {
    $per = (int)($settings['posts_per_page'] ?: 10);
    if ($per < 1) $per = 10;

    $total = 0;
    $pager = paginate(0, 1, $per);
    $posts = [];
    if ($query !== '') {
        $like = '%' . $query . '%';
        $total = (int)(scalar(
            "SELECT COUNT(*) FROM posts WHERE status = 'publish' AND (title LIKE ? OR content LIKE ?)",
            [$like, $like]
        ) ?? 0);
        $pager = paginate($total, $page, $per);
        $posts = all(
            GE_POST_SELECT . " WHERE p.status = 'publish' AND (p.title LIKE ? OR p.content LIKE ?)
             ORDER BY p.published_at DESC LIMIT " . $per . ' OFFSET ' . $pager['offset'],
            [$like, $like]
        );
    }

    $list = '';
    foreach ($posts as $p) $list .= post_card($p);
    if ($list === '') {
        $list = '<div class="gmr-box-content"><p>Tidak ditemukan artikel untuk kata kunci <strong>'
            . h($query) . '</strong>.</p></div>';
    }

    return layout([
        'settings' => $settings,
        'categories' => $categories,
        'title' => 'Pencarian: ' . $query,
        'description' => (string)($settings['site_tagline'] ?? ''),
        'canonical' => site_base($settings) . '/cari/?q=' . rawurlencode($query),
        'ogImage' => share_image($settings, site_base($settings)),
        'bodyClass' => 'search search-results',
        'content' => title_bar('Hasil pencarian: ' . ($query !== '' ? $query : '-'))
            . '<main id="main" class="site-main site-main-archive" role="main">'
            . '<div id="gmr-main-load">' . $list . '</div>'
            . pagination_query($pager, $query) . '</main>',
        'sidebarLeft' => sidebar_left($settings),
        'sidebarRight' => sidebar_right($settings),
    ]);
}

function pagination_query(array $pager, string $query): string {
    if ($pager['pages'] <= 1) return '';
    $enc = rawurlencode($query);
    $link = static fn(int $n, string $label) => '<li><a href="/cari/?q=' . $enc . '&amp;page=' . $n . '">' . $label . '</a></li>';

    $out = '<div class="inf-pagination"><ul class="page-numbers">';
    if ($pager['prev']) $out .= $link($pager['prev'], '&laquo; Sebelumnya');
    $from = max(1, $pager['current'] - 2);
    $to = min($pager['pages'], $pager['current'] + 2);
    for ($n = $from; $n <= $to; $n++) {
        $out .= $n === $pager['current']
            ? '<li><span class="page-numbers current">' . $n . '</span></li>'
            : $link($n, (string)$n);
    }
    if ($pager['next']) $out .= $link($pager['next'], 'Berikutnya &raquo;');
    return $out . '</ul></div>';
}

/* -------------------------------- artikel ---------------------------- */

/** Tombol bagikan; URL diberi penanda versi (?v=) agar pratinjau ditarik ulang. */
function share_icons(string $url, string $title, string $version = ''): string {
    $url = share_url($url, $version);
    $targets = [
        ['facebook', 'https://www.facebook.com/sharer/sharer.php?u=' . rawurlencode($url), 'Bagikan ke Facebook',
            '<path fill="currentColor" d="M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.77-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.45 2.89h-2.33v6.99A10 10 0 0 0 22 12Z"/>'],
        ['twitter', 'https://twitter.com/intent/tweet?url=' . rawurlencode($url) . '&text=' . rawurlencode($title), 'Bagikan ke X',
            '<path fill="currentColor" d="M18.9 2H22l-6.77 7.73L23 22h-6.9l-4.7-6.16L5.9 22H2.8l7.24-8.27L1.6 2h7.06l4.25 5.63L18.9 2Zm-1.2 18h1.9L7.4 3.9H5.36L17.7 20Z"/>'],
        ['telegram', 'https://t.me/share/url?url=' . rawurlencode($url) . '&text=' . rawurlencode($title), 'Bagikan ke Telegram',
            '<path fill="currentColor" d="M21.9 4.3 19 19.2c-.2 1-.8 1.2-1.6.8l-4.5-3.3-2.2 2.1c-.24.24-.44.44-.9.44l.33-4.6 8.3-7.5c.36-.32-.08-.5-.56-.18l-10.3 6.5-4.4-1.4c-.96-.3-.98-.96.2-1.42l17.3-6.7c.8-.3 1.5.18 1.24 1.4Z"/>'],
        ['whatsapp', 'https://api.whatsapp.com/send?text=' . rawurlencode($title . ' ' . $url), 'Bagikan ke WhatsApp',
            '<path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.05L2 22l5.1-1.33A10 10 0 1 0 12 2Zm5.8 14.16c-.24.68-1.4 1.3-1.93 1.35-.53.05-1.02.1-1.9-.24-1.07-.4-3.6-1.6-5.02-4.2-.5-.9-.9-1.95-.9-2.9 0-.95.5-1.42.68-1.62.18-.2.4-.25.55-.25h.4c.13 0 .3-.02.47.35.17.4.6 1.5.65 1.6.05.1.08.22.02.35-.06.13-.12.21-.24.35l-.34.4c-.1.1-.2.22-.08.44.12.22.55.9 1.18 1.46.8.72 1.48.95 1.7 1.05.2.1.34.08.47-.05.13-.13.55-.63.7-.85.14-.22.28-.18.47-.1.2.07 1.25.6 1.47.7.22.1.36.16.42.25.05.1.05.6-.2 1.28Z"/>'],
    ];

    $icons = '';
    foreach ($targets as $t) {
        $icons .= '<li class="' . $t[0] . '"><a href="' . u($t[1]) . '" rel="nofollow noopener" title="' . $t[2]
            . '" aria-label="' . $t[2] . '" target="_blank"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true">'
            . $t[3] . '</svg></a></li>';
    }

    return '<div class="gmr-social-share-intop"><ul class="gmr-socialicon-share">' . $icons . '</ul>'
        . '<button type="button" class="gmr-share-copy" data-share-url="' . u($url)
        . '" title="Salin tautan" aria-label="Salin tautan">Salin tautan</button></div>';
}

/** Rantai kategori induk untuk breadcrumb. */
function category_chain(array $categories, array $post): array {
    $chain = [];
    $catId = (int)($post['category_id'] ?? 0);
    $guard = 0;
    while ($catId > 0 && $guard < 5) {
        $found = null;
        foreach ($categories as $c) {
            if ((int)$c['id'] === $catId) { $found = $c; break; }
        }
        if (!$found) break;
        array_unshift($chain, $found);
        $catId = (int)($found['parent_id'] ?? 0);
        $guard++;
    }
    return $chain;
}

function breadcrumbs(array $categories, array $post): string {
    $out = '<span class="first-item"><a href="/"><span>Beranda</span></a></span>';
    foreach (category_chain($categories, $post) as $i => $c) {
        $out .= '<span class="separator">/</span><span class="' . $i . '-item"><a href="/category/'
            . u($c['slug']) . '/"><span>' . h($c['name']) . '</span></a></span>';
    }
    $out .= '<span class="last-item screen-reader-text"><span>' . h($post['title']) . '</span></span>';
    return '<div class="breadcrumbs" itemscope itemtype="https://schema.org/BreadcrumbList">' . $out . '</div>';
}

function render_post_page(array $settings, array $categories, array $post, array $related = [], array $adjacent = []): string {
    $base = site_base($settings) ?: 'http://localhost';
    $canonical = $base . '/' . $post['slug'] . '/';
    $description = excerpt_from(strip_tags_text($post['content'] ?? ''), 160);

    $chain = category_chain($categories, $post);
    $catLinks = [];
    foreach (array_reverse($chain) as $c) {
        $catLinks[] = '<a href="/category/' . u($c['slug']) . '/" rel="category tag">' . h($c['name']) . '</a>';
    }
    $catLinks = implode(', ', $catLinks);

    $nav = '';
    if (!empty($adjacent['prev']) || !empty($adjacent['next'])) {
        $nav = '<nav class="navigation post-navigation" aria-label="Pos"><h2 class="screen-reader-text">Navigasi pos</h2><div class="nav-links">';
        if (!empty($adjacent['prev'])) {
            $nav .= '<div class="nav-previous"><a href="/' . u($adjacent['prev']['slug']) . '/" rel="prev"><span>Pos sebelumnya</span> '
                . h($adjacent['prev']['title']) . '</a></div>';
        }
        if (!empty($adjacent['next'])) {
            $nav .= '<div class="nav-next"><a href="/' . u($adjacent['next']['slug']) . '/" rel="next"><span>Pos berikutnya</span> '
                . h($adjacent['next']['title']) . '</a></div>';
        }
        $nav .= '</div></nav>';
    }

    $relatedList = '';
    $relatedThumbs = '';
    if ($related) {
        $items = '';
        foreach ($related as $r) {
            $items .= '<li><div class="newkarma-core-related-title"><a href="/' . u($r['slug'])
                . '/" class="rp-title" title="' . h($r['title']) . '">' . h($r['title']) . '</a></div></li>';
        }
        $relatedList = '<div class="gmr-box-content-single"><div class="newkarma-core-related-post site-main gmr-single gmr-list-related">'
            . '<h3 class="widget-title"><span>Posting Terkait</span></h3><ul>' . $items . '</ul></div></div>';

        $thumbItems = '';
        foreach (array_slice($related, 0, 6) as $r) {
            $thumbItems .= '<li>'
                . (image_exists($r['image'] ?? '')
                    ? '<div class="other-content-thumbnail"><a href="/' . u($r['slug']) . '/" title="' . h($r['title']) . '">'
                      . img($r['image'], $r['title'], 300, 178, 'attachment-medium size-medium wp-post-image', true) . '</a></div>'
                    : '')
                . '<div class="newkarma-core-related-title"><a href="/' . u($r['slug'])
                . '/" class="rp-title" title="' . h($r['title']) . '">' . h($r['title']) . '</a></div></li>';
        }
        $relatedThumbs = '<div class="gmr-box-content-single"><div class="newkarma-core-related-post site-main gmr-single gmr-gallery-related">'
            . '<h3 class="widget-title"><span>Baca Juga</span></h3><ul>' . $thumbItems . '</ul></div></div>';
    }

    $version = (string)($post['updated_at'] ?? $post['published_at'] ?? '');

    $body = '<main id="main" class="site-main-single" role="main">'
        . '<div class="gmr-list-table single-head-wrap">' . breadcrumbs($categories, $post) . '</div>'
        . '<article id="post-' . (int)$post['id'] . '" class="post-' . (int)$post['id']
        . ' post type-post status-publish format-standard has-post-thumbnail" itemscope itemtype="https://schema.org/CreativeWork">'
        . '<div class="site-main gmr-single hentry"><div class="gmr-box-content-single">'
        . '<header class="entry-header"><h1 class="entry-title" itemprop="headline">' . h($post['title']) . '</h1>'
        . '<div class="gmr-aftertitle-wrap"><div class="gmr-metacontent-single">'
        . '<div><span class="posted-on entry-author vcard">' . h($post['author_name'] ?: 'Redaksi') . '</span>'
        . '<span class="posted-on"><time class="entry-date published updated" datetime="' . u($post['published_at'])
        . '">' . h(format_date($post['published_at'])) . '</time></span></div>'
        . '<div>' . ($catLinks !== '' ? '<span class="cat-links">' . $catLinks . '</span>' : '')
        . '<span class="view-single">' . format_number($post['views'] ?? 0) . ' Dilihat</span></div>'
        . '</div>' . share_icons($canonical, $post['title'], $version) . '</div></header></div>'
        . (image_exists($post['image'] ?? '')
            ? '<div class="gmr-featured-wrap"><figure class="gmr-attachment-img"><img src="' . u($post['image'])
              . '" alt="' . h($post['image_alt'] ?: $post['title']) . '" width="1024" height="683" fetchpriority="high" decoding="async">'
              . (!empty($post['image_caption']) ? '<figcaption class="wp-caption-text">' . h($post['image_caption']) . '</figcaption>' : '')
              . '</figure></div>'
            : '')
        . '<div class="gmr-box-content-single"><div class="row"><div class="col-md-sgl-c-no-r">'
        . '<div class="entry-content entry-content-single" itemprop="text">' . $post['content'] . '</div>'
        . '<footer class="entry-footer">'
        . '<div class="gmr-cf-metacontent heading-text meta-content"><span>Writer: ' . h($post['author_name'] ?: 'Redaksi') . '</span>'
        . '<span>Editor: ' . h($settings['editor_name'] ?: 'Redaksi') . '</span></div>'
        . '<div class="wrap-social-single"><div class="social-text"><span>Share this:</span></div>'
        . share_icons($canonical, $post['title'], $version) . '</div>'
        . $nav . '</footer></div></div></div>'
        . '</div></article>' . $relatedList . $relatedThumbs . '</main>';

    return layout([
        'settings' => $settings,
        'categories' => $categories,
        'title' => (string)$post['title'],
        'description' => $description,
        'canonical' => $canonical,
        'ogImage' => !empty($post['image']) && image_exists($post['image'])
            ? absolute_src($post['image'], $base)
            : share_image($settings, $base),
        'bodyClass' => 'single single-post postid-' . (int)$post['id'] . ' single-format-standard',
        'content' => $body,
        'activeSlug' => (string)($post['category_slug'] ?? ''),
        'amp' => true,
    ]);
}

function render_page(array $settings, array $categories, array $page): string {
    return layout([
        'settings' => $settings,
        'categories' => $categories,
        'title' => (string)$page['title'],
        'description' => excerpt_from(strip_tags_text($page['content'] ?? ''), 160),
        'canonical' => site_base($settings) . '/' . $page['slug'] . '/',
        'ogImage' => share_image($settings, site_base($settings)),
        'bodyClass' => 'page page-id-' . (int)$page['id'],
        'content' => '<main id="main" class="site-main-single" role="main"><article class="type-page">'
            . '<div class="site-main gmr-single hentry"><div class="gmr-box-content-single">'
            . '<div class="row"><div class="col-md-sgl-c-no-r">'
            . '<header class="entry-header"><h1 class="entry-title">' . h($page['title']) . '</h1></header>'
            . '<div class="entry-content entry-content-single">' . $page['content'] . '</div>'
            . '</div></div></div></div></article></main>',
        'amp' => true,
    ]);
}

/** Halaman 404 bergaya situs. */
function render_missing(array $settings, array $categories, string $message): string {
    $body = '<main id="main" class="site-main-single" role="main">'
        . '<div class="site-main gmr-single hentry"><div class="gmr-box-content-single">'
        . '<h1 class="entry-title">Tidak ditemukan</h1>'
        . '<div class="entry-content entry-content-single"><p>' . $message . '</p>'
        . '<p><a class="btn" href="/">Kembali ke beranda</a></p></div>'
        . '</div></div></main>';
    return layout([
        'settings' => $settings,
        'categories' => $categories,
        'title' => 'Tidak ditemukan',
        'content' => $body,
    ]);
}
