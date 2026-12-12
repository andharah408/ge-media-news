<?php
/**
 * Front controller: semua permintaan publik masuk ke sini.
 */

declare(strict_types=1);

require_once __DIR__ . '/lib/db.php';
require_once __DIR__ . '/lib/util.php';
require_once __DIR__ . '/lib/auth.php';
require_once __DIR__ . '/lib/data.php';
require_once __DIR__ . '/lib/posts.php';
require_once __DIR__ . '/lib/schema.php';
require_once __DIR__ . '/lib/render.php';
require_once __DIR__ . '/lib/widgets.php';
require_once __DIR__ . '/lib/pages.php';
require_once __DIR__ . '/lib/feeds.php';

/** Zona waktu situs. */
$tz = trim((string)(get_settings()['timezone'] ?? ''));
if ($tz !== '' && in_array($tz, timezone_identifiers_list(), true)) {
    date_default_timezone_set($tz);
} else {
    date_default_timezone_set('Asia/Jakarta');
}

/** Path permintaan relatif terhadap folder aplikasi. */
function ge_request_path(): string {
    $uri = (string)($_SERVER['REQUEST_URI'] ?? '/');
    $path = parse_url($uri, PHP_URL_PATH);
    if (!is_string($path) || $path === '') $path = '/';

    $script = str_replace('\\', '/', (string)($_SERVER['SCRIPT_NAME'] ?? '/index.php'));
    $dir = rtrim(dirname($script), '/');
    if ($dir !== '' && $dir !== '/' && str_starts_with($path, $dir)) {
        $path = substr($path, strlen($dir));
    }
    $path = '/' . ltrim($path, '/');
    return preg_replace('#/+#', '/', $path) ?: '/';
}

/** Awalan URL aplikasi (untuk pemasangan di subfolder). */
function ge_url_base(): string {
    $script = str_replace('\\', '/', (string)($_SERVER['SCRIPT_NAME'] ?? '/index.php'));
    $dir = rtrim(str_replace('\\', '/', dirname($script)), '/');
    if ($dir === '' || $dir === '.' || $dir === '/') return '';
    return $dir;
}

/** Kirim HTML dengan awalan URL yang benar. */
function ge_send(string $html, int $code = 200, string $type = 'text/html; charset=UTF-8'): void {
    http_response_code($code);
    header('Content-Type: ' . $type);
    header('X-Content-Type-Options: nosniff');
    if ($type === 'text/html; charset=UTF-8') header('Cache-Control: public, max-age=60');

    $base = ge_url_base();
    if ($base !== '') {
        $html = preg_replace('#(href|src|action)="/(?!/)#', '$1="' . $base . '/', $html);
        $html = preg_replace('#(content)="/(?!/)(?=uploads/|img/)#', '$1="' . $base . '/', $html);
    }
    echo $html;
    exit;
}

$path = ge_request_path();

/* --------------------------- kondisi database --------------------------- */

if (!db()) {
    if (is_file(GE_ROOT . '/setup.php')) {
        header('Location: ' . ge_url_base() . '/setup.php');
        exit;
    }
    ge_send('<!doctype html><meta charset="utf-8"><title>Database belum siap</title>'
        . '<div style="font-family:system-ui;max-width:640px;margin:60px auto;padding:0 20px">'
        . '<h1>Database belum tersambung</h1>'
        . '<p>Periksa berkas <code>config.php</code> lalu buka <code>/cek.php</code>.</p>'
        . '<pre style="background:#f4f4f4;padding:14px;overflow:auto;font-size:13px">' . h(ge_db_error()) . '</pre>'
        . '</div>', 500);
}

if (!ge_installed()) {
    if (is_file(GE_ROOT . '/setup.php')) {
        header('Location: ' . ge_url_base() . '/setup.php');
        exit;
    }
    ge_send('<!doctype html><meta charset="utf-8"><title>Belum terpasang</title>'
        . '<p style="font-family:system-ui;padding:40px">Tabel database belum dibuat.</p>', 500);
}

$settings = get_settings();
$categories = all_categories();
$user = current_user();

/* ------------------------------- routing ------------------------------- */

$segments = array_values(array_filter(explode('/', trim($path, '/')), static fn($s) => $s !== ''));
$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));

/* Admin ditangani berkas terpisah agar index tetap ringkas. */
if (($segments[0] ?? '') === 'admin') {
    require __DIR__ . '/lib/admin.php';
    ge_admin_router($segments, $settings, $categories, $user);
    exit;
}

/* RSS */
if ($path === '/feed' || $path === '/feed/' || $path === '/rss' || $path === '/rss/') {
    ge_send(render_feed($settings), 200, 'application/rss+xml; charset=UTF-8');
}

/* Sitemap */
if ($path === '/sitemap.xml') {
    ge_send(render_sitemap($settings, $categories), 200, 'application/xml; charset=UTF-8');
}

if ($path === '/robots.txt') {
    ge_send("User-agent: *\nAllow: /\nSitemap: " . site_base($settings) . "/sitemap.xml\n", 200, 'text/plain; charset=UTF-8');
}

/* Pencarian */
if ($path === '/cari' || $path === '/cari/') {
    $q = trim((string)($_GET['q'] ?? ''));
    if ($q === '') $q = trim((string)($_GET['s'] ?? ''));
    $page = max(1, to_int($_GET['page'] ?? 1, 1));
    ge_send(render_search($settings, $categories, $q, $page));
}

/* Beranda + /page/N */
if ($path === '/' || $path === '/index.php' || preg_match('#^/page/(\d+)/?$#', $path, $m)) {
    $page = isset($m[1]) ? max(1, (int)$m[1]) : 1;
    ge_send(render_home($settings, $categories, $page));
}

/* Kategori + /category/<slug>/page/N */
if (preg_match('#^/category/([^/]+)(?:/page/(\d+))?/?$#', $path, $m)) {
    $category = get_category_by_slug(urldecode($m[1]));
    if (!$category) {
        ge_send(render_missing($settings, $categories, 'Kategori tidak ditemukan.'), 404);
    }
    $page = isset($m[2]) ? max(1, (int)$m[2]) : 1;
    ge_send(render_category($settings, $categories, $category, $page));
}

/* Artikel / halaman statis: /<slug>/ */
if (count($segments) === 1) {
    $slug = urldecode($segments[0]);

    $post = post_by_slug($slug);
    if ($post) {
        add_view($post['id']);
        $related = related_posts($post['id'], $post['category_id'] ?? 0, 6);
        $adjacent = adjacent_posts($post);
        ge_send(render_post_page($settings, $categories, $post, $related, $adjacent));
    }

    $page = get_page_by_slug($slug);
    if ($page) ge_send(render_page($settings, $categories, $page));

    ge_send(render_missing($settings, $categories, 'Halaman yang Anda cari tidak tersedia.'), 404);
}

ge_send(render_missing($settings, $categories, 'Halaman yang Anda cari tidak tersedia.'), 404);
