<?php
/**
 * Akses data: pengaturan situs, kategori, halaman, gambar, statistik.
 */

require_once __DIR__ . '/db.php';

const GE_DEFAULT_SETTINGS = [
    'site_name' => 'GE Media News',
    'site_tagline' => 'news, hobies, events, community',
    'site_short' => 'GEMEDIANEWS',
    'logo' => '/img/logo.png',
    'footer_logo' => '/img/logo-footer.png',
    'banner_image' => '/img/banner.jpg',
    'footer_copyright' => '© 2023 GE Media News',
    'posts_per_page' => '10',
    'popular_limit' => '8',
    'slider_limit' => '6',
    'sidebar_left_category' => 'kabupaten-bandung',
    'sidebar_left_title' => 'Kab. Bandung',
    'sidebar_right_category' => 'otomotif',
    'sidebar_right_title' => 'Otomatif Terbaru',
    'home_bottom_category' => 'kicaumania',
    'editor_name' => 'Redaksi',
    'base_url' => '',
    'main_menu' => '',
    'social_facebook' => '',
    'social_twitter' => '',
    'social_instagram' => '',
    'social_telegram' => '',
    'social_youtube' => '',
];

/** Semua pengaturan (bawaan + database). */
function get_settings(): array {
    static $cache = null;
    if ($cache !== null) return $cache;
    $out = GE_DEFAULT_SETTINGS;
    try {
        foreach (all('SELECT `key`, value FROM settings') as $row) {
            $k = (string)$row['key'];
            $v = (string)$row['value'];
            if ($v !== '' || !array_key_exists($k, $out)) $out[$k] = $v;
        }
    } catch (Throwable $e) {
        /* database belum siap: pakai bawaan */
    }
    $cache = $out;
    return $out;
}

function get_setting(string $key): string {
    $s = get_settings();
    return (string)($s[$key] ?? '');
}

function set_setting(string $key, $value): void {
    $v = (string)$value;
    try {
        q('UPDATE settings SET value = ? WHERE `key` = ?', [$v, $key]);
        if ((int)(scalar('SELECT COUNT(*) FROM settings WHERE `key` = ?', [$key]) ?? 0) === 0) {
            q('INSERT INTO settings (`key`, value) VALUES (?, ?)', [$key, $v]);
        }
    } catch (Throwable $e) {
        /* abaikan */
    }
}

/** Simpan banyak pengaturan sekaligus. */
function set_settings(array $map): void {
    foreach ($map as $k => $v) set_setting((string)$k, $v);
}

/** Semua kategori + jumlah artikel terbit + induk. */
function all_categories(): array {
    try {
        return all(
            "SELECT c.*, p.slug AS parent_slug, p.name AS parent_name,
                    (SELECT COUNT(*) FROM posts x WHERE x.category_id = c.id AND x.status = 'publish') AS post_count
             FROM categories c LEFT JOIN categories p ON p.id = c.parent_id
             ORDER BY c.parent_id IS NOT NULL, c.parent_id, c.sort_order, c.name"
        );
    } catch (Throwable $e) {
        return [];
    }
}

function get_category_by_slug(string $slug): ?array {
    return one('SELECT * FROM categories WHERE slug = ?', [$slug]);
}

function get_category($id): ?array {
    return one('SELECT * FROM categories WHERE id = ?', [to_int($id)]);
}

function get_page_by_slug(string $slug): ?array {
    return one("SELECT * FROM pages WHERE slug = ? AND status = 'publish'", [$slug]);
}

/* ------------------------------- gambar ------------------------------- */

/** Folder unggahan (uploads di akar aplikasi). */
function uploads_dir(): string {
    $main = GE_ROOT . '/uploads';
    if (is_dir($main)) return $main;
    return GE_ROOT . '/public/uploads';
}

/** Apakah gambar benar-benar ada (agar tidak tampil ikon rusak). */
function image_exists($src): bool {
    $value = trim((string)$src);
    if ($value === '') return false;
    if (preg_match('#^https?://#i', $value)) return true;
    $rel = ltrim($value, '/');
    if ($rel === '') return false;
    $base = basename($rel);
    foreach ([
        GE_ROOT . '/public/' . $rel,
        GE_ROOT . '/uploads/' . $rel,
        uploads_dir() . '/' . $base,
        GE_ROOT . '/public/uploads/' . $base,
    ] as $file) {
        if (is_file($file)) return true;
    }
    return false;
}

/** Ukuran gambar (w, h) dibaca dari header berkas — untuk og:image:width/height. */
function image_size($src): ?array {
    $value = trim((string)$src);
    if ($value === '') return null;
    $rel = ltrim(preg_replace('#^https?://[^/]+#i', '', $value), '/');
    $files = [GE_ROOT . '/public/' . $rel, GE_ROOT . '/uploads/' . $rel, uploads_dir() . '/' . basename($rel)];
    foreach ($files as $file) {
        if (!is_file($file)) continue;
        $info = @getimagesize($file);
        if ($info && $info[0] > 0 && $info[1] > 0) {
            return ['width' => (int)$info[0], 'height' => (int)$info[1]];
        }
        return null;
    }
    return null;
}

/** MIME gambar dari ekstensi. */
function image_mime($src): string {
    $ext = strtolower(pathinfo(parse_url((string)$src, PHP_URL_PATH) ?: '', PATHINFO_EXTENSION));
    $map = ['jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png',
        'gif' => 'image/gif', 'webp' => 'image/webp', 'svg' => 'image/svg+xml'];
    return $map[$ext] ?? '';
}

/** Simpan gambar unggahan ke uploads/<tahun>/<bulan>/<acak>.<ext>. */
function save_upload(string $tmpPath, string $extension): array {
    $year = date('Y');
    $month = date('m');
    $dir = uploads_dir() . '/' . $year . '/' . $month;
    if (!is_dir($dir) && !@mkdir($dir, 0755, true) && !is_dir($dir)) {
        throw new RuntimeException('Folder unggahan tidak bisa dibuat: ' . $dir);
    }
    $name = bin2hex(random_bytes(10)) . $extension;
    $target = $dir . '/' . $name;
    $moved = is_uploaded_file($tmpPath) ? move_uploaded_file($tmpPath, $target) : rename($tmpPath, $target);
    if (!$moved) throw new RuntimeException('Gambar gagal disimpan.');
    @chmod($target, 0644);
    return ['url' => '/uploads/' . $year . '/' . $month . '/' . $name, 'path' => $target];
}

/** Ekstensi aman dari nama/tipe berkas. */
function safe_extension(string $filename, string $contentType): string {
    $ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
    $allowed = ['jpg' => 'jpg', 'jpeg' => 'jpg', 'png' => 'png', 'webp' => 'webp', 'gif' => 'gif'];
    if (isset($allowed[$ext])) return $allowed[$ext];
    $byType = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif'];
    return $byType[strtolower(trim($contentType))] ?? '';
}
