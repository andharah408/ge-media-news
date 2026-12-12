<?php
/**
 * Widget sidebar bergaya tema Newkarma.
 */

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/data.php';
require_once __DIR__ . '/render.php';
require_once __DIR__ . '/util.php';

const GE_WIDGET_ARROW = '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" role="img" width="1em" height="1em" viewBox="0 0 24 24"><path fill="currentColor" d="M17 12v-.09a.88.88 0 0 0-.06-.28a.72.72 0 0 0-.11-.19a1 1 0 0 0-.09-.13l-2.86-3a1 1 0 0 0-1.45 1.38L13.66 11H8a1 1 0 0 0 0 2h5.59l-1.3 1.29a1 1 0 0 0 0 1.42a1 1 0 0 0 1.42 0l3-3a1 1 0 0 0 .21-.32A1 1 0 0 0 17 12Z"/><path fill="currentColor" d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm0 18a8 8 0 1 1 8-8a8 8 0 0 1-8 8Z"/></svg>';

/** Widget daftar artikel: satu besar + sisanya kecil. */
function recent_posts_widget(string $title, string $link, array $posts): string {
    // Saring artikel yang gambarnya benar-benar ada agar tidak muncul ikon rusak.
    $posts = array_values(array_filter($posts, static function ($p) {
        return true;
    }));
    if (!$posts) return '';

    $first = array_shift($posts);
    $big = '';
    if ($first) {
        $big = '<li class="has-post-thumbnail clearfix">'
            . (image_exists($first['image'] ?? '')
                ? '<div class="content-big-thumbnail"><a href="/' . u($first['slug']) . '/" title="' . h($first['title']) . '">'
                  . img($first['image'], $first['title'], 300, 178, 'attachment-large size-large wp-post-image') . '</a></div>'
                : '')
            . '<div class="gmr-rp-big-content">'
            . '<a href="/' . u($first['slug']) . '/" class="rp-title" title="' . h($first['title']) . '">' . h($first['title']) . '</a>'
            . '<div class="gmr-metacontent"><div class="date-links">' . h(format_date($first['published_at'])) . '</div></div>'
            . '</div></li>';
    }

    $rows = '';
    foreach ($posts as $p) {
        $rows .= '<li class="has-post-thumbnail clearfix">'
            . (image_exists($p['image'] ?? '')
                ? '<div class="content-thumbnail"><a href="/' . u($p['slug']) . '/" title="' . h($p['title']) . '">'
                  . img($p['image'], $p['title'], 90, 90, 'attachment-thumbnail size-thumbnail wp-post-image') . '</a></div>'
                : '')
            . '<div class="gmr-rp-content">'
            . '<a href="/' . u($p['slug']) . '/" class="rp-title" title="' . h($p['title']) . '">' . h($p['title']) . '</a>'
            . '<div class="gmr-metacontent"><div class="date-links">' . h(format_date($p['published_at'])) . '</div></div>'
            . '</div></li>';
    }

    return '<div class="widget newkarma-widget-post">'
        . '<h3 class="widget-title"><span>' . h($title)
        . '<a href="' . u($link) . '" class="widget-url" title="' . h($title) . '" aria-label="' . h($title) . '">' . GE_WIDGET_ARROW . '</a>'
        . '</span></h3>'
        . '<div class="newkarma-rp-widget"><div class="newkarma-rp"><ul>' . $big . $rows . '</ul></div></div>'
        . '</div>';
}

/** Widget artikel terpopuler (berdasarkan jumlah dibaca). */
function popular_widget(string $title, array $posts): string {
    if (!$posts) return '';
    $items = '';
    foreach ($posts as $p) {
        $items .= '<li><a class="post-title" href="/' . u($p['slug']) . '/">' . h($p['title']) . '</a> '
            . '<span class="count">(' . format_number($p['views'] ?? 0) . ')</span></li>';
    }
    return '<div class="widget widget_post_views_counter_list_widget">'
        . '<h3 class="widget-title"><span>' . h($title) . '</span></h3><ol>' . $items . '</ol></div>';
}

/** Sidebar kiri: artikel satu kategori (mis. "Kab. Bandung"). */
function sidebar_left(array $settings): string {
    $slug = (string)($settings['sidebar_left_category'] ?: 'kabupaten-bandung');
    $cat = get_category_by_slug($slug);
    $posts = $cat ? category_posts($cat['id'], 6) : [];
    if (!$posts) $posts = latest_posts(6);

    return recent_posts_widget(
        (string)($settings['sidebar_left_title'] ?: ($cat['name'] ?? 'Berita')),
        '/category/' . ($cat['slug'] ?? $slug) . '/',
        $posts
    );
}

/** Sidebar kanan: kategori terbaru + daftar terpopuler. */
function sidebar_right(array $settings): string {
    $slug = (string)($settings['sidebar_right_category'] ?: 'otomotif');
    $cat = get_category_by_slug($slug);
    $posts = $cat ? category_posts($cat['id'], 6) : [];
    if (!$posts) $posts = latest_posts(6);

    $popular = popular_posts((int)($settings['popular_limit'] ?: 8));

    return recent_posts_widget(
        (string)($settings['sidebar_right_title'] ?: ($cat['name'] ?? 'Terbaru')),
        '/category/' . ($cat['slug'] ?? $slug) . '/',
        $posts
    ) . popular_widget('News Terpopuler', $popular);
}
