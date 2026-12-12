<?php
/**
 * Panel admin: dasbor, artikel, kategori, halaman, pengaturan, pengguna.
 */

require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/data.php';
require_once __DIR__ . '/posts.php';
require_once __DIR__ . '/schema.php';
require_once __DIR__ . '/util.php';

/** Awalan folder aplikasi (bila dipasang di subfolder). */
function ge_prefix(): string {
    return function_exists('ge_url_base') ? ge_url_base() : '';
}

/** URL panel dengan awalan folder aplikasi. */
function ge_admin_url(string $path = ''): string {
    return ge_prefix() . '/admin/' . ltrim($path, '/');
}

function ge_redirect(string $url): void {
    header('Location: ' . $url);
    exit;
}

/** Kerangka halaman admin. */
function admin_layout(string $title, string $body, ?array $user, string $active = ''): void {
    $nav = [
        ['', 'Dasbor', 'admin'],
        ['posts', 'Artikel', 'author'],
        ['categories', 'Kategori', 'admin'],
        ['pages', 'Halaman', 'admin'],
        ['settings', 'Pengaturan', 'admin'],
        ['users', 'Pengguna', 'admin'],
    ];
    $role = (string)($user['role'] ?? '');
    $rank = ['author' => 1, 'editor' => 2, 'admin' => 3];
    $mine = $rank[$role] ?? 0;

    $menu = '';
    foreach ($nav as $item) {
        if (($rank[$item[2]] ?? 0) > $mine) continue;
        $cls = $active === $item[0] ? ' class="is-active"' : '';
        $menu .= '<a href="' . ge_admin_url($item[0]) . '"' . $cls . '>' . h($item[1]) . '</a>';
    }

    $flash = '';
    $msg = (string)($_GET['msg'] ?? '');
    if ($msg !== '') {
        $flash = '<div class="adm-flash">' . h($msg) . '</div>';
    }
    $suffix = '';

    $html = '<!DOCTYPE html>
<html lang="id"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>' . h($title) . ' - Panel Admin</title>
<link rel="stylesheet" href="' . ge_prefix() . '/css/admin.css?v=2">
</head><body class="adm-body">
<header class="adm-top">
  <div class="adm-brand"><a href="' . ge_admin_url('') . '">GE Media <span>Admin</span></a></div>
  <div class="adm-user">
    <span class="adm-name">' . h($user['display_name'] ?? $user['username'] ?? '') . '</span>
    <span class="adm-role">' . h($role) . '</span>
    <a class="adm-link" href="' . ge_prefix() . '/" target="_blank" rel="noopener">Lihat situs</a>
    <form method="post" action="' . ge_admin_url('logout') . '" class="adm-inline">'
        . '<input type="hidden" name="csrf" value="' . h(csrf_token($user)) . '">'
        . '<button type="submit" class="adm-btn adm-btn-ghost">Keluar</button></form>
  </div>
</header>
<nav class="adm-nav">' . $menu . '</nav>
<main class="adm-main">' . $flash . $body . '</main>
</body></html>';

    header('Content-Type: text/html; charset=UTF-8');
    header('Cache-Control: no-store');
    echo $html;
    exit;
}

function admin_field(string $label, string $html, string $hint = ''): string {
    return '<label class="adm-field"><span class="adm-label">' . h($label) . '</span>' . $html
        . ($hint !== '' ? '<span class="adm-hint">' . h($hint) . '</span>' : '') . '</label>';
}

function admin_input(string $name, $value = '', string $type = 'text', array $attrs = []): string {
    $a = '';
    foreach ($attrs as $k => $v) $a .= ' ' . $k . '="' . h($v) . '"';
    return '<input type="' . h($type) . '" name="' . h($name) . '" value="' . h($value) . '"' . $a . '>';
}

function admin_textarea(string $name, $value = '', int $rows = 6): string {
    return '<textarea name="' . h($name) . '" rows="' . $rows . '">' . h($value) . '</textarea>';
}

function admin_select(string $name, array $options, $selected): string {
    $out = '<select name="' . h($name) . '">';
    foreach ($options as $value => $label) {
        $out .= '<option value="' . h($value) . '"' . ((string)$value === (string)$selected ? ' selected' : '') . '>'
            . h($label) . '</option>';
    }
    return $out . '</select>';
}

function admin_category_options(array $categories, $selected, bool $allowEmpty = true): string {
    $opts = $allowEmpty ? ['' => '— Tanpa induk —'] : [];
    foreach ($categories as $c) {
        $prefix = empty($c['parent_id']) ? '' : '— ';
        $opts[(string)$c['id']] = $prefix . $c['name'];
    }
    return admin_select('category_id', $opts, $selected);
}

/** Gambar unggahan dari form (atau kosong). */
function admin_handle_upload(string $field): ?string {
    if (empty($_FILES[$field]) || ($_FILES[$field]['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
        return null;
    }
    $file = $_FILES[$field];
    if (($file['error'] ?? 0) !== UPLOAD_ERR_OK) {
        throw new RuntimeException('Unggahan gagal (kode ' . (int)$file['error'] . ').');
    }
    if (($file['size'] ?? 0) > 8 * 1024 * 1024) {
        throw new RuntimeException('Ukuran gambar melebihi 8 MB.');
    }
    $ext = safe_extension((string)$file['name'], (string)($file['type'] ?? ''));
    if ($ext === '') throw new RuntimeException('Format gambar harus JPG, PNG, WEBP, atau GIF.');
    $saved = save_upload((string)$file['tmp_name'], '.' . $ext);
    return $saved['url'];
}

/* -------------------------------- login -------------------------------- */

function admin_login(array $settings, ?array $user): void {
    if ($user) ge_redirect(ge_admin_url(''));

    $error = '';
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
        $username = trim((string)($_POST['username'] ?? ''));
        $password = (string)($_POST['password'] ?? '');
        $row = null;
        try {
            $row = one('SELECT * FROM users WHERE username = ?', [$username]);
        } catch (Throwable $e) {
            $error = 'Database bermasalah: ' . $e->getMessage();
        }
        if (!$error) {
            if (!$row || !verify_password($password, (string)$row['password_hash'])) {
                $error = 'Nama pengguna atau kata sandi salah.';
                usleep(400000);
            } else {
                $token = create_session((int)$row['id']);
                set_session_cookie($token);
                ge_redirect(ge_admin_url(''));
            }
        }
    }

    $body = '<div class="adm-login">
  <h1>Masuk Panel Admin</h1>'
        . ($error !== '' ? '<div class="adm-flash adm-flash-err">' . h($error) . '</div>' : '')
        . '<form method="post" action="' . ge_admin_url('login') . '">
    ' . admin_field('Nama pengguna', admin_input('username', '', 'text', ['autofocus' => 'autofocus', 'autocomplete' => 'username', 'required' => 'required']))
        . admin_field('Kata sandi', admin_input('password', '', 'password', ['autocomplete' => 'current-password', 'required' => 'required']))
        . '<button type="submit" class="adm-btn adm-btn-primary">Masuk</button>
  </form>
  <p class="adm-hint">Lupa sandi? Atur ulang lewat <code>tools/set-password.php</code> di server.</p>
</div>';

    admin_layout('Masuk', $body, null);
}

/* ------------------------------- dasbor -------------------------------- */

function admin_dashboard(array $settings, ?array $user): void {
    $stats = [
        'Artikel terbit' => (int)(scalar("SELECT COUNT(*) FROM posts WHERE status = 'publish'") ?? 0),
        'Draf' => (int)(scalar("SELECT COUNT(*) FROM posts WHERE status <> 'publish'") ?? 0),
        'Kategori' => (int)(scalar('SELECT COUNT(*) FROM categories') ?? 0),
        'Total dibaca' => (int)(scalar('SELECT COALESCE(SUM(views),0) FROM posts') ?? 0),
    ];

    $cards = '';
    foreach ($stats as $label => $value) {
        $cards .= '<div class="adm-card"><span class="adm-card-num">' . format_number($value) . '</span>'
            . '<span class="adm-card-label">' . h($label) . '</span></div>';
    }

    $latest = all('SELECT p.id, p.title, p.status, p.views, p.published_at, c.name AS category_name
                     FROM posts p LEFT JOIN categories c ON c.id = p.category_id
                     ORDER BY p.published_at DESC LIMIT 10');
    $rows = '';
    foreach ($latest as $p) {
        $rows .= '<tr><td><a href="' . ge_admin_url('posts/' . (int)$p['id'] . '/edit') . '">' . h($p['title']) . '</a></td>'
            . '<td>' . h($p['category_name'] ?: '—') . '</td>'
            . '<td>' . h($p['status']) . '</td>'
            . '<td class="adm-num">' . format_number($p['views']) . '</td>'
            . '<td>' . h(format_date($p['published_at'])) . '</td></tr>';
    }

    $body = '<h1>Dasbor</h1><div class="adm-cards">' . $cards . '</div>'
        . '<div class="adm-panel"><h2>Artikel terbaru</h2>'
        . '<table class="adm-table"><thead><tr><th>Judul</th><th>Kategori</th><th>Status</th><th>Dibaca</th><th>Tanggal</th></tr></thead>'
        . '<tbody>' . ($rows ?: '<tr><td colspan="5">Belum ada artikel.</td></tr>') . '</tbody></table></div>'
        . '<div class="adm-panel"><h2>Aksi cepat</h2><p>'
        . '<a class="adm-btn adm-btn-primary" href="' . ge_admin_url('posts/new') . '">Tulis artikel baru</a> '
        . (is_admin($user) ? '<a class="adm-btn" href="' . ge_admin_url('settings') . '">Pengaturan situs</a> ' : '')
        . '<a class="adm-btn" href="/" target="_blank" rel="noopener">Buka situs</a></p></div>';

    admin_layout('Dasbor', $body, $user, '');
}

/* -------------------------------- artikel ------------------------------- */

function admin_posts(?array $user, ?string $flash = null): void {
    $page = max(1, to_int($_GET['page'] ?? 1, 1));
    $per = 20;
    $q = trim((string)($_GET['q'] ?? ''));
    $where = '';
    $params = [];
    if ($q !== '') {
        $where = 'WHERE p.title LIKE ?';
        $params[] = '%' . $q . '%';
    }
    $total = (int)(scalar('SELECT COUNT(*) FROM posts p ' . $where, $params) ?? 0);
    $pager = paginate($total, $page, $per);
    $rows = all('SELECT p.*, c.name AS category_name FROM posts p
                   LEFT JOIN categories c ON c.id = p.category_id ' . $where
        . ' ORDER BY p.published_at DESC LIMIT ' . $per . ' OFFSET ' . $pager['offset'], $params);

    $list = '';
    foreach ($rows as $p) {
        $list .= '<tr>
  <td><a href="' . ge_admin_url('posts/' . (int)$p['id'] . '/edit') . '"><strong>' . h($p['title']) . '</strong></a>
    <div class="adm-sub">/' . h($p['slug']) . '/</div></td>
  <td>' . h($p['category_name'] ?: '—') . '</td>
  <td><span class="adm-badge adm-badge-' . ($p['status'] === 'publish' ? 'ok' : 'draft') . '">' . h($p['status']) . '</span></td>
  <td>' . h($p['author_name'] ?: '—') . '</td>
  <td class="adm-num">' . format_number($p['views']) . '</td>
  <td>' . h(format_date($p['published_at'])) . '</td>
  <td class="adm-actions"><a href="' . ge_admin_url('posts/' . (int)$p['id'] . '/edit') . '">Ubah</a>
    <form method="post" action="' . ge_admin_url('posts/' . (int)$p['id'] . '/delete') . '" class="adm-inline" onsubmit="return confirm(\'Hapus artikel ini?\')">'
            . '<input type="hidden" name="csrf" value="' . h(csrf_token($user)) . '">'
            . '<button type="submit" class="adm-link-danger">Hapus</button></form></td>
</tr>';
    }

    $pagerHtml = '';
    if ($pager['pages'] > 1) {
        $pagerHtml = '<div class="adm-pager">';
        for ($i = 1; $i <= $pager['pages']; $i++) {
            if ($pager['pages'] > 12 && abs($i - $pager['current']) > 2 && $i !== 1 && $i !== $pager['pages']) continue;
            $url = ge_admin_url('posts') . '?page=' . $i . ($q !== '' ? '&q=' . rawurlencode($q) : '');
            $pagerHtml .= $i === $pager['current']
                ? '<span class="is-current">' . $i . '</span>'
                : '<a href="' . $url . '">' . $i . '</a>';
        }
        $pagerHtml .= '</div>';
    }

    $body = '<div class="adm-head"><h1>Artikel</h1>'
        . '<a class="adm-btn adm-btn-primary" href="' . ge_admin_url('posts/new') . '">Tulis baru</a></div>'
        . '<form class="adm-searchbar" method="get" action="' . ge_admin_url('posts') . '">'
        . '<input type="search" name="q" value="' . h($q) . '" placeholder="Cari judul artikel">'
        . '<button class="adm-btn" type="submit">Cari</button></form>'
        . '<div class="adm-panel"><table class="adm-table"><thead><tr><th>Judul</th><th>Kategori</th><th>Status</th>'
        . '<th>Penulis</th><th>Dibaca</th><th>Tanggal</th><th></th></tr></thead><tbody>'
        . ($list ?: '<tr><td colspan="7">Belum ada artikel.</td></tr>') . '</tbody></table>' . $pagerHtml . '</div>';

    admin_layout('Artikel', $body, $user, 'posts');
}

function admin_post_form(?array $user, array $categories, ?array $post = null): void {
    $isEdit = $post !== null;
    $val = static function (string $k, $default = '') use ($post) {
        return $post[$k] ?? $default;
    };
    $error = (string)($_GET['err'] ?? '');

    $body = '<div class="adm-head"><h1>' . ($isEdit ? 'Ubah artikel' : 'Artikel baru') . '</h1>'
        . ($isEdit ? '<a class="adm-btn" href="/' . h($post['slug']) . '/" target="_blank" rel="noopener">Lihat</a>' : '')
        . '</div>'
        . ($error !== '' ? '<div class="adm-flash adm-flash-err">' . h($error) . '</div>' : '')
        . '<form method="post" enctype="multipart/form-data" class="adm-form" action="'
        . ge_admin_url($isEdit ? 'posts/' . (int)$post['id'] . '/edit' : 'posts/new') . '">'
        . '<input type="hidden" name="csrf" value="' . h(csrf_token($user)) . '">'
        . '<div class="adm-grid">'
        . '<div class="adm-col-main">'
        . admin_field('Judul', admin_input('title', $val('title'), 'text', ['required' => 'required', 'class' => 'adm-input-lg']))
        . admin_field('Slug URL', admin_input('slug', $val('slug'), 'text', ['placeholder' => 'otomatis dari judul']))
        . admin_field('Ringkasan', admin_textarea('excerpt', $val('excerpt'), 3), 'Kosongkan untuk dibuat otomatis dari isi.')
        . admin_field('Isi artikel', admin_textarea('content', $val('content'), 18), 'HTML diperbolehkan.')
        . '</div><div class="adm-col-side">'
        . admin_field('Status', admin_select('status', ['publish' => 'Terbit', 'draft' => 'Draf'], $val('status', 'publish')))
        . admin_field('Kategori', admin_category_options($categories, $val('category_id')))
        . admin_field('Penulis', admin_input('author_name', $val('author_name', $user['display_name'] ?? 'Redaksi')))
        . admin_field('Tanggal terbit', admin_input('published_at', $val('published_at') ? date('Y-m-d\TH:i', to_ts($val('published_at'))) : date('Y-m-d\TH:i'), 'datetime-local'))
        . admin_field('Unggulan', admin_select('featured', ['0' => 'Tidak', '1' => 'Ya'], (string)$val('featured', '0')))
        . admin_field('Gambar utama', ($val('image') ? '<div class="adm-preview"><img src="' . u($val('image')) . '" alt=""></div>' : '')
            . admin_input('image', $val('image'), 'text', ['placeholder' => '/uploads/2026/12/foto.jpg']))
        . admin_field('Unggah gambar', '<input type="file" name="image_file" accept="image/*">', 'Maks 8 MB. Menggantikan isian di atas.')
        . admin_field('Alt gambar', admin_input('image_alt', $val('image_alt')))
        . '</div></div>'
        . '<div class="adm-form-actions"><button type="submit" class="adm-btn adm-btn-primary">Simpan</button>'
        . '<a class="adm-btn" href="' . ge_admin_url('posts') . '">Batal</a></div></form>';

    admin_layout($isEdit ? 'Ubah artikel' : 'Artikel baru', $body, $user, 'posts');
}

/* ------------------------------- kategori ------------------------------- */

function admin_categories(?array $user, array $categories): void {
    $editId = to_int($_GET['edit'] ?? 0, 0);
    $editing = $editId > 0 ? get_category($editId) : null;
    $error = (string)($_GET['err'] ?? '');

    $rows = '';
    foreach ($categories as $c) {
        $rows .= '<tr><td>' . (empty($c['parent_id']) ? '<strong>' . h($c['name']) . '</strong>' : '— ' . h($c['name'])) . '</td>'
            . '<td><code>' . h($c['slug']) . '</code></td>'
            . '<td class="adm-num">' . format_number($c['post_count'] ?? 0) . '</td>'
            . '<td class="adm-num">' . (int)$c['sort_order'] . '</td>'
            . '<td class="adm-actions"><a href="' . ge_admin_url('categories') . '?edit=' . (int)$c['id'] . '">Ubah</a>'
            . '<form method="post" action="' . ge_admin_url('categories/' . (int)$c['id'] . '/delete') . '" class="adm-inline"'
            . ' onsubmit="return confirm(\'Hapus kategori ini?\')"><input type="hidden" name="csrf" value="' . h(csrf_token($user)) . '">'
            . '<button type="submit" class="adm-link-danger">Hapus</button></form></td></tr>';
    }

    $form = '<form method="post" class="adm-form" action="' . ge_admin_url($editing ? 'categories/' . (int)$editing['id'] . '/edit' : 'categories') . '">'
        . '<input type="hidden" name="csrf" value="' . h(csrf_token($user)) . '">'
        . '<div class="adm-grid"><div class="adm-col-main">'
        . admin_field('Nama kategori', admin_input('name', $editing['name'] ?? '', 'text', ['required' => 'required']))
        . admin_field('Slug', admin_input('slug', $editing['slug'] ?? '', 'text', ['placeholder' => 'otomatis dari nama']))
        . admin_field('Deskripsi', admin_textarea('description', $editing['description'] ?? '', 3))
        . '</div><div class="adm-col-side">'
        . admin_field('Induk', admin_category_options(array_values(array_filter($categories, static fn($c) => (int)$c['id'] !== (int)($editing['id'] ?? 0))), $editing['parent_id'] ?? ''))
        . admin_field('Urutan', admin_input('sort_order', $editing['sort_order'] ?? '0', 'number'))
        . '</div></div>'
        . '<div class="adm-form-actions"><button class="adm-btn adm-btn-primary" type="submit">' . ($editing ? 'Simpan perubahan' : 'Tambah kategori') . '</button>'
        . ($editing ? '<a class="adm-btn" href="' . ge_admin_url('categories') . '">Batal</a>' : '') . '</div></form>';

    $body = '<h1>Kategori</h1>'
        . ($error !== '' ? '<div class="adm-flash adm-flash-err">' . h($error) . '</div>' : '')
        . '<div class="adm-panel"><table class="adm-table"><thead><tr><th>Nama</th><th>Slug</th><th>Artikel</th><th>Urutan</th><th></th></tr></thead>'
        . '<tbody>' . ($rows ?: '<tr><td colspan="5">Belum ada kategori.</td></tr>') . '</tbody></table></div>'
        . '<div class="adm-panel"><h2>' . ($editing ? 'Ubah kategori' : 'Kategori baru') . '</h2>' . $form . '</div>';

    admin_layout('Kategori', $body, $user, 'categories');
}

/* -------------------------------- halaman ------------------------------- */

function admin_pages(?array $user): void {
    $editId = to_int($_GET['edit'] ?? 0, 0);
    $editing = $editId > 0 ? one('SELECT * FROM pages WHERE id = ?', [$editId]) : null;
    $error = (string)($_GET['err'] ?? '');
    $rows = '';
    foreach (all('SELECT * FROM pages ORDER BY title') as $p) {
        $rows .= '<tr><td><strong>' . h($p['title']) . '</strong></td><td><code>' . h($p['slug']) . '</code></td>'
            . '<td>' . h($p['status']) . '</td><td class="adm-actions">'
            . '<a href="' . ge_admin_url('pages') . '?edit=' . (int)$p['id'] . '">Ubah</a>'
            . '<form method="post" action="' . ge_admin_url('pages/' . (int)$p['id'] . '/delete') . '" class="adm-inline"'
            . ' onsubmit="return confirm(\'Hapus halaman ini?\')"><input type="hidden" name="csrf" value="' . h(csrf_token($user)) . '">'
            . '<button type="submit" class="adm-link-danger">Hapus</button></form></td></tr>';
    }

    $form = '<form method="post" class="adm-form" action="' . ge_admin_url($editing ? 'pages/' . (int)$editing['id'] . '/edit' : 'pages') . '">'
        . '<input type="hidden" name="csrf" value="' . h(csrf_token($user)) . '">'
        . admin_field('Judul', admin_input('title', $editing['title'] ?? '', 'text', ['required' => 'required']))
        . admin_field('Slug', admin_input('slug', $editing['slug'] ?? '', 'text', ['placeholder' => 'otomatis dari judul']))
        . admin_field('Isi halaman', admin_textarea('content', $editing['content'] ?? '', 14), 'HTML diperbolehkan.')
        . admin_field('Status', admin_select('status', ['publish' => 'Terbit', 'draft' => 'Draf'], $editing['status'] ?? 'publish'))
        . '<div class="adm-form-actions"><button class="adm-btn adm-btn-primary" type="submit">' . ($editing ? 'Simpan' : 'Tambah halaman') . '</button>'
        . ($editing ? '<a class="adm-btn" href="' . ge_admin_url('pages') . '">Batal</a>' : '') . '</div></form>';

    $body = '<h1>Halaman</h1>'
        . ($error !== '' ? '<div class="adm-flash adm-flash-err">' . h($error) . '</div>' : '')
        . '<div class="adm-panel"><table class="adm-table"><thead><tr><th>Judul</th><th>Slug</th><th>Status</th><th></th></tr></thead>'
        . '<tbody>' . ($rows ?: '<tr><td colspan="4">Belum ada halaman.</td></tr>') . '</tbody></table></div>'
        . '<div class="adm-panel"><h2>' . ($editing ? 'Ubah halaman' : 'Halaman baru') . '</h2>' . $form . '</div>';

    admin_layout('Halaman', $body, $user, 'pages');
}

/* ------------------------------- pengaturan ----------------------------- */

function admin_settings(?array $user, array $settings): void {
    $error = (string)($_GET['err'] ?? '');

    $fields = [
        'site_name' => ['Nama situs', 'text'],
        'site_tagline' => ['Tagline', 'text'],
        'site_short' => ['Nama pendek', 'text'],
        'logo' => ['URL logo', 'text'],
        'footer_logo' => ['URL logo footer', 'text'],
        'banner_image' => ['URL banner header', 'text'],
        'footer_copyright' => ['Teks hak cipta', 'text'],
        'editor_name' => ['Nama editor', 'text'],
        'timezone' => ['Zona waktu', 'text'],
        'base_url' => ['Base URL situs', 'text'],
        'posts_per_page' => ['Artikel per halaman', 'number'],
        'popular_limit' => ['Jumlah artikel populer', 'number'],
        'slider_limit' => ['Jumlah slide beranda', 'number'],
        'sidebar_left_category' => ['Kategori sidebar kiri (slug)', 'text'],
        'sidebar_left_title' => ['Judul sidebar kiri', 'text'],
        'sidebar_right_category' => ['Kategori sidebar kanan (slug)', 'text'],
        'sidebar_right_title' => ['Judul sidebar kanan', 'text'],
        'home_bottom_category' => ['Kategori slider bawah beranda (slug)', 'text'],
        'social_facebook' => ['Facebook', 'text'],
        'social_twitter' => ['X / Twitter', 'text'],
        'social_instagram' => ['Instagram', 'text'],
        'social_telegram' => ['Telegram', 'text'],
        'social_youtube' => ['YouTube', 'text'],
    ];

    $inputs = '';
    foreach ($fields as $key => $meta) {
        $inputs .= admin_field($meta[0], admin_input($key, $settings[$key] ?? '', $meta[1]));
    }

    $previews = '';
    foreach (['logo' => 'Logo', 'banner_image' => 'Banner', 'footer_logo' => 'Logo footer'] as $key => $label) {
        $val = (string)($settings[$key] ?? '');
        if ($val !== '') {
            $previews .= '<div class="adm-preview-block"><span class="adm-hint">' . h($label) . '</span>'
                . '<div class="adm-preview"><img src="' . u($val) . '" alt="' . h($label) . '"></div></div>';
        }
    }

    $body = '<h1>Pengaturan situs</h1>'
        . ($error !== '' ? '<div class="adm-flash adm-flash-err">' . h($error) . '</div>' : '')
        . '<form method="post" enctype="multipart/form-data" class="adm-form" action="' . ge_admin_url('settings') . '">'
        . '<input type="hidden" name="csrf" value="' . h(csrf_token($user)) . '">'
        . '<div class="adm-panel"><h2>Identitas & tampilan</h2><div class="adm-grid-2">' . $inputs . '</div>'
        . '<h3>Unggah gambar</h3><div class="adm-grid-3">'
        . admin_field('Ganti logo', '<input type="file" name="logo_file" accept="image/*">')
        . admin_field('Ganti banner', '<input type="file" name="banner_file" accept="image/*">')
        . admin_field('Ganti logo footer', '<input type="file" name="footer_logo_file" accept="image/*">')
        . '</div><div class="adm-preview-row">' . $previews . '</div></div>'
        . '<div class="adm-form-actions"><button class="adm-btn adm-btn-primary" type="submit">Simpan pengaturan</button></div></form>';

    admin_layout('Pengaturan', $body, $user, 'settings');
}

/* -------------------------------- pengguna ------------------------------ */

function admin_users(?array $user): void {
    $editId = to_int($_GET['edit'] ?? 0, 0);
    $editing = $editId > 0 ? one('SELECT * FROM users WHERE id = ?', [$editId]) : null;
    $error = (string)($_GET['err'] ?? '');

    $rows = '';
    foreach (all('SELECT * FROM users ORDER BY id') as $u) {
        $rows .= '<tr><td><strong>' . h($u['username']) . '</strong><div class="adm-sub">' . h($u['display_name']) . '</div></td>'
            . '<td>' . h($u['email'] ?: '—') . '</td>'
            . '<td><span class="adm-badge">' . h($u['role']) . '</span></td>'
            . '<td class="adm-actions"><a href="' . ge_admin_url('users') . '?edit=' . (int)$u['id'] . '">Ubah</a>'
            . ((int)$u['id'] !== (int)$user['id']
                ? '<form method="post" action="' . ge_admin_url('users/' . (int)$u['id'] . '/delete') . '" class="adm-inline"'
                  . ' onsubmit="return confirm(\'Hapus pengguna ini?\')"><input type="hidden" name="csrf" value="' . h(csrf_token($user)) . '">'
                  . '<button type="submit" class="adm-link-danger">Hapus</button></form>'
                : '')
            . '</td></tr>';
    }

    $form = '<form method="post" class="adm-form" action="' . ge_admin_url($editing ? 'users/' . (int)$editing['id'] . '/edit' : 'users') . '">'
        . '<input type="hidden" name="csrf" value="' . h(csrf_token($user)) . '">'
        . '<div class="adm-grid"><div class="adm-col-main">'
        . admin_field('Nama pengguna', admin_input('username', $editing['username'] ?? '', 'text', ['required' => 'required']))
        . admin_field('Nama tampilan', admin_input('display_name', $editing['display_name'] ?? ''))
        . admin_field('Email', admin_input('email', $editing['email'] ?? '', 'email'))
        . '</div><div class="adm-col-side">'
        . admin_field('Peran', admin_select('role', ['admin' => 'Administrator', 'editor' => 'Editor', 'author' => 'Penulis'], $editing['role'] ?? 'author'))
        . admin_field('Kata sandi', admin_input('password', '', 'password', ['autocomplete' => 'new-password']),
            $editing ? 'Kosongkan bila tidak diubah.' : 'Minimal 6 karakter.')
        . '</div></div>'
        . '<div class="adm-form-actions"><button class="adm-btn adm-btn-primary" type="submit">' . ($editing ? 'Simpan' : 'Tambah pengguna') . '</button>'
        . ($editing ? '<a class="adm-btn" href="' . ge_admin_url('users') . '">Batal</a>' : '') . '</div></form>';

    $body = '<h1>Pengguna</h1>'
        . ($error !== '' ? '<div class="adm-flash adm-flash-err">' . h($error) . '</div>' : '')
        . '<div class="adm-panel"><table class="adm-table"><thead><tr><th>Nama pengguna</th><th>Email</th><th>Peran</th><th></th></tr></thead>'
        . '<tbody>' . $rows . '</tbody></table></div>'
        . '<div class="adm-panel"><h2>' . ($editing ? 'Ubah pengguna' : 'Pengguna baru') . '</h2>' . $form . '</div>';

    admin_layout('Pengguna', $body, $user, 'users');
}

/* -------------------------------- router -------------------------------- */

/** Titik masuk panel admin. Dipanggil dari index.php. */
function ge_admin_router(array $segments, array $settings, array $categories, ?array $user): void {
    $method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));

    // Path setelah /admin
    $rest = array_slice($segments, 1);
    $path = implode('/', $rest);

    // Login & logout tidak butuh sesi.
    if ($path === 'login') {
        admin_login($settings, $user);
        return;
    }
    if ($path === 'logout') {
        if ($method === 'POST' && verify_csrf($user, $_POST['csrf'] ?? '')) {
            destroy_session(current_token());
        }
        clear_session_cookie();
        ge_redirect(ge_admin_url('login'));
        return;
    }

    // Selain itu wajib masuk.
    if (!$user) {
        ge_redirect(ge_admin_url('login'));
        return;
    }

    // Verifikasi CSRF untuk semua POST.
    if ($method === 'POST' && !verify_csrf($user, $_POST['csrf'] ?? '')) {
        ge_redirect(ge_admin_url('') . '?msg=' . rawurlencode('Sesi kedaluwarsa, silakan coba lagi.'));
        return;
    }

    $isAdmin = is_admin($user);
    $denyAdminOnly = static function () use ($isAdmin) {
        if (!$isAdmin) {
            header('Location: ' . ge_admin_url('') . '?msg=' . rawurlencode('Halaman ini hanya untuk administrator.'));
            exit;
        }
    };

    /* ------------------------------- dasbor ------------------------------- */
    if ($path === '' || $path === '/') {
        admin_dashboard($settings, $user);
        return;
    }

    /* ------------------------------- artikel ------------------------------ */
    if ($path === 'posts') {
        admin_posts($user);
        return;
    }

    if ($path === 'posts/new') {
        if ($method === 'POST') {
            admin_post_save($user, $categories, null);
            return;
        }
        admin_post_form($user, $categories, null);
        return;
    }

    if (preg_match('#^posts/(\d+)/edit$#', $path, $m)) {
        $post = post_by_id((int)$m[1]);
        if (!$post) {
            ge_redirect(ge_admin_url('posts'));
            return;
        }
        if ($method === 'POST') {
            admin_post_save($user, $categories, $post);
            return;
        }
        admin_post_form($user, $categories, $post);
        return;
    }

    if (preg_match('#^posts/(\d+)/delete$#', $path, $m) && $method === 'POST') {
        try {
            q('DELETE FROM posts WHERE id = ?', [(int)$m[1]]);
        } catch (Throwable $e) {
            /* abaikan */
        }
        ge_redirect(ge_admin_url('posts') . '?msg=' . rawurlencode('Artikel dihapus.'));
        return;
    }

    /* ------------------------------ kategori ------------------------------ */
    if (str_starts_with($path, 'categories')) {
        $denyAdminOnly();
        if ($path === 'categories') {
            if ($method === 'POST') {
                admin_category_save($user, $categories, null);
                return;
            }
            admin_categories($user, $categories);
            return;
        }
        if (preg_match('#^categories/(\d+)/edit$#', $path, $m) && $method === 'POST') {
            admin_category_save($user, $categories, get_category((int)$m[1]));
            return;
        }
        if (preg_match('#^categories/(\d+)/delete$#', $path, $m) && $method === 'POST') {
            try {
                q('UPDATE posts SET category_id = NULL WHERE category_id = ?', [(int)$m[1]]);
                q('UPDATE categories SET parent_id = NULL WHERE parent_id = ?', [(int)$m[1]]);
                q('DELETE FROM categories WHERE id = ?', [(int)$m[1]]);
            } catch (Throwable $e) {
                /* abaikan */
            }
            ge_redirect(ge_admin_url('categories') . '?msg=' . rawurlencode('Kategori dihapus.'));
            return;
        }
        admin_categories($user, $categories);
        return;
    }

    /* ------------------------------- halaman ------------------------------ */
    if (str_starts_with($path, 'pages')) {
        $denyAdminOnly();
        if ($path === 'pages') {
            if ($method === 'POST') {
                admin_page_save($user, null);
                return;
            }
            admin_pages($user);
            return;
        }
        if (preg_match('#^pages/(\d+)/edit$#', $path, $m) && $method === 'POST') {
            admin_page_save($user, one('SELECT * FROM pages WHERE id = ?', [(int)$m[1]]));
            return;
        }
        if (preg_match('#^pages/(\d+)/delete$#', $path, $m) && $method === 'POST') {
            try {
                q('DELETE FROM pages WHERE id = ?', [(int)$m[1]]);
            } catch (Throwable $e) {
                /* abaikan */
            }
            ge_redirect(ge_admin_url('pages') . '?msg=' . rawurlencode('Halaman dihapus.'));
            return;
        }
        admin_pages($user);
        return;
    }

    /* ------------------------------ pengaturan ---------------------------- */
    if ($path === 'settings') {
        $denyAdminOnly();
        if ($method === 'POST') {
            admin_settings_save($user);
            return;
        }
        admin_settings($user, get_settings());
        return;
    }

    /* ------------------------------- pengguna ----------------------------- */
    if (str_starts_with($path, 'users')) {
        $denyAdminOnly();
        if ($path === 'users') {
            if ($method === 'POST') {
                admin_user_save($user, null);
                return;
            }
            admin_users($user);
            return;
        }
        if (preg_match('#^users/(\d+)/edit$#', $path, $m) && $method === 'POST') {
            admin_user_save($user, one('SELECT * FROM users WHERE id = ?', [(int)$m[1]]));
            return;
        }
        if (preg_match('#^users/(\d+)/delete$#', $path, $m) && $method === 'POST') {
            $id = (int)$m[1];
            if ($id !== (int)$user['id']) {
                try {
                    q('DELETE FROM sessions WHERE user_id = ?', [$id]);
                    q('DELETE FROM users WHERE id = ?', [$id]);
                } catch (Throwable $e) {
                    /* abaikan */
                }
            }
            ge_redirect(ge_admin_url('users') . '?msg=' . rawurlencode('Pengguna dihapus.'));
            return;
        }
        admin_users($user);
        return;
    }

    /* -------------------------------- unggah ------------------------------ */
    if ($path === 'upload' && $method === 'POST') {
        header('Content-Type: application/json');
        try {
            $url = admin_handle_upload('file');
            echo json_encode(['ok' => true, 'url' => $url]);
        } catch (Throwable $e) {
            http_response_code(400);
            echo json_encode(['ok' => false, 'error' => $e->getMessage()]);
        }
        exit;
    }

    ge_redirect(ge_admin_url(''));
}

/* --------------------------- simpan: artikel ---------------------------- */

function admin_post_save(?array $user, array $categories, ?array $post): void {
    $isEdit = $post !== null;
    $back = ge_admin_url($isEdit ? 'posts/' . (int)$post['id'] . '/edit' : 'posts/new');

    $title = trim((string)($_POST['title'] ?? ''));
    if ($title === '') {
        ge_redirect($back . '?err=' . rawurlencode('Judul wajib diisi.'));
        return;
    }

    $slug = trim((string)($_POST['slug'] ?? ''));
    if ($slug === '') $slug = slugify($title);
    if ($slug === '') $slug = 'artikel-' . time();

    // Pastikan slug unik.
    $base = $slug;
    $i = 2;
    while (true) {
        $existing = one('SELECT id FROM posts WHERE slug = ?', [$slug]);
        if (!$existing || ($isEdit && (int)$existing['id'] === (int)$post['id'])) break;
        $slug = $base . '-' . $i++;
    }

    $content = (string)($_POST['content'] ?? '');
    $excerpt = trim((string)($_POST['excerpt'] ?? ''));
    if ($excerpt === '') $excerpt = excerpt_from($content, 220);

    $image = trim((string)($_POST['image'] ?? ''));
    try {
        $uploaded = admin_handle_upload('image_file');
        if ($uploaded) $image = $uploaded;
    } catch (Throwable $e) {
        ge_redirect($back . '?err=' . rawurlencode($e->getMessage()));
        return;
    }

    $publishedAt = trim((string)($_POST['published_at'] ?? ''));
    $publishedAt = $publishedAt !== '' ? sql_date(str_replace('T', ' ', $publishedAt) . ':00') : now_sql();

    $field = [
        'title' => $title,
        'slug' => $slug,
        'excerpt' => $excerpt,
        'content' => $content,
        'image' => $image,
        'image_alt' => trim((string)($_POST['image_alt'] ?? '')),
        'category_id' => to_int($_POST['category_id'] ?? 0, 0) ?: null,
        'author_name' => trim((string)($_POST['author_name'] ?? '')) ?: ($user['display_name'] ?? 'Redaksi'),
        'status' => ($_POST['status'] ?? 'publish') === 'draft' ? 'draft' : 'publish',
        'featured' => to_int($_POST['featured'] ?? 0, 0) ? 1 : 0,
        'published_at' => $publishedAt,
    ];

    try {
        if ($isEdit) {
            $field['updated_at'] = now_sql();
            $sets = implode(', ', array_map(static fn($k) => $k . ' = ?', array_keys($field)));
            $params = array_values($field);
            $params[] = (int)$post['id'];
            q('UPDATE posts SET ' . $sets . ' WHERE id = ?', $params);
        } else {
            $field['author_id'] = (int)$user['id'];
            $field['created_at'] = now_sql();
            $field['updated_at'] = now_sql();
            $cols = implode(', ', array_keys($field));
            $marks = implode(', ', array_fill(0, count($field), '?'));
            q('INSERT INTO posts (' . $cols . ') VALUES (' . $marks . ')', array_values($field));
        }
    } catch (Throwable $e) {
        ge_redirect($back . '?err=' . rawurlencode('Gagal menyimpan: ' . $e->getMessage()));
        return;
    }

    ge_redirect(ge_admin_url('posts') . '?msg=' . rawurlencode($isEdit ? 'Artikel diperbarui.' : 'Artikel ditambahkan.'));
}

/* --------------------------- simpan: kategori --------------------------- */

function admin_category_save(?array $user, array $categories, ?array $category): void {
    $isEdit = $category !== null;
    $back = ge_admin_url('categories') . ($isEdit ? '?edit=' . (int)$category['id'] : '');

    $name = trim((string)($_POST['name'] ?? ''));
    if ($name === '') {
        ge_redirect($back . '&err=' . rawurlencode('Nama kategori wajib diisi.'));
        return;
    }

    $slug = trim((string)($_POST['slug'] ?? ''));
    if ($slug === '') $slug = slugify($name);
    $base = $slug;
    $i = 2;
    while (true) {
        $existing = one('SELECT id FROM categories WHERE slug = ?', [$slug]);
        if (!$existing || ($isEdit && (int)$existing['id'] === (int)$category['id'])) break;
        $slug = $base . '-' . $i++;
    }

    $parentId = to_int($_POST['parent_id'] ?? 0, 0);
    if ($parentId === 0) $parentId = to_int($_POST['parent_id'] ?? 0, 0);
    // Form mengirim category_id? Tidak — kategori memakai parent_id.
    $parentId = to_int($_POST['parent_id'] ?? 0, 0);
    if ($isEdit && $parentId === (int)$category['id']) $parentId = 0;

    $field = [
        'name' => $name,
        'slug' => $slug,
        'parent_id' => $parentId ?: null,
        'description' => trim((string)($_POST['description'] ?? '')),
        'sort_order' => to_int($_POST['sort_order'] ?? 0, 0),
    ];

    try {
        if ($isEdit) {
            $sets = implode(', ', array_map(static fn($k) => $k . ' = ?', array_keys($field)));
            $params = array_values($field);
            $params[] = (int)$category['id'];
            q('UPDATE categories SET ' . $sets . ' WHERE id = ?', $params);
        } else {
            $field['created_at'] = now_sql();
            $cols = implode(', ', array_keys($field));
            $marks = implode(', ', array_fill(0, count($field), '?'));
            q('INSERT INTO categories (' . $cols . ') VALUES (' . $marks . ')', array_values($field));
        }
    } catch (Throwable $e) {
        ge_redirect($back . '?err=' . rawurlencode('Gagal menyimpan: ' . $e->getMessage()));
        return;
    }

    ge_redirect(ge_admin_url('categories') . '?msg=' . rawurlencode($isEdit ? 'Kategori diperbarui.' : 'Kategori ditambahkan.'));
}

/* ---------------------------- simpan: halaman --------------------------- */

function admin_page_save(?array $user, ?array $page): void {
    $isEdit = $page !== null;
    $back = ge_admin_url('pages') . ($isEdit ? '?edit=' . (int)$page['id'] : '');

    $title = trim((string)($_POST['title'] ?? ''));
    if ($title === '') {
        ge_redirect($back . '&err=' . rawurlencode('Judul wajib diisi.'));
        return;
    }

    $slug = trim((string)($_POST['slug'] ?? ''));
    if ($slug === '') $slug = slugify($title);
    $base = $slug;
    $i = 2;
    while (true) {
        $existing = one('SELECT id FROM pages WHERE slug = ?', [$slug]);
        if (!$existing || ($isEdit && (int)$existing['id'] === (int)$page['id'])) break;
        $slug = $base . '-' . $i++;
    }

    $field = [
        'title' => $title,
        'slug' => $slug,
        'content' => (string)($_POST['content'] ?? ''),
        'status' => ($_POST['status'] ?? 'publish') === 'draft' ? 'draft' : 'publish',
        'updated_at' => now_sql(),
    ];

    try {
        if ($isEdit) {
            $sets = implode(', ', array_map(static fn($k) => $k . ' = ?', array_keys($field)));
            $params = array_values($field);
            $params[] = (int)$page['id'];
            q('UPDATE pages SET ' . $sets . ' WHERE id = ?', $params);
        } else {
            $cols = implode(', ', array_keys($field));
            $marks = implode(', ', array_fill(0, count($field), '?'));
            q('INSERT INTO pages (' . $cols . ') VALUES (' . $marks . ')', array_values($field));
        }
    } catch (Throwable $e) {
        ge_redirect($back . '?err=' . rawurlencode('Gagal menyimpan: ' . $e->getMessage()));
        return;
    }

    ge_redirect(ge_admin_url('pages') . '?msg=' . rawurlencode($isEdit ? 'Halaman diperbarui.' : 'Halaman ditambahkan.'));
}

/* -------------------------- simpan: pengaturan -------------------------- */

function admin_settings_save(?array $user): void {
    $back = ge_admin_url('settings');

    $keys = [
        'site_name', 'site_tagline', 'site_short', 'logo', 'footer_logo', 'banner_image',
        'footer_copyright', 'editor_name', 'timezone', 'base_url', 'posts_per_page',
        'popular_limit', 'slider_limit', 'sidebar_left_category', 'sidebar_left_title',
        'sidebar_right_category', 'sidebar_right_title', 'home_bottom_category',
        'social_facebook', 'social_twitter', 'social_instagram', 'social_telegram', 'social_youtube',
    ];

    $map = [];
    foreach ($keys as $k) {
        if (array_key_exists($k, $_POST)) $map[$k] = trim((string)$_POST[$k]);
    }

    // Unggahan gambar: logo, banner, logo footer.
    foreach (['logo' => 'logo_file', 'banner_image' => 'banner_file', 'footer_logo' => 'footer_logo_file'] as $key => $field) {
        try {
            $url = admin_handle_upload($field);
            if ($url) $map[$key] = $url;
        } catch (Throwable $e) {
            ge_redirect($back . '?err=' . rawurlencode($e->getMessage()));
            return;
        }
    }

    set_settings($map);
    ge_redirect($back . '?msg=' . rawurlencode('Pengaturan disimpan.'));
}

/* --------------------------- simpan: pengguna --------------------------- */

function admin_user_save(?array $user, ?array $row): void {
    $isEdit = $row !== null;
    $back = ge_admin_url('users') . ($isEdit ? '?edit=' . (int)$row['id'] : '');

    $username = trim((string)($_POST['username'] ?? ''));
    if ($username === '' || !preg_match('/^[A-Za-z0-9._-]{3,60}$/', $username)) {
        ge_redirect($back . '&err=' . rawurlencode('Nama pengguna 3-60 karakter (huruf, angka, titik, garis bawah, strip).'));
        return;
    }

    $existing = one('SELECT id FROM users WHERE username = ?', [$username]);
    if ($existing && (!$isEdit || (int)$existing['id'] !== (int)$row['id'])) {
        ge_redirect($back . '&err=' . rawurlencode('Nama pengguna sudah dipakai.'));
        return;
    }

    $role = (string)($_POST['role'] ?? 'author');
    if (!in_array($role, ['admin', 'editor', 'author'], true)) $role = 'author';

    $password = (string)($_POST['password'] ?? '');
    if (!$isEdit && strlen($password) < 6) {
        ge_redirect($back . '&err=' . rawurlencode('Kata sandi minimal 6 karakter.'));
        return;
    }

    $field = [
        'username' => $username,
        'display_name' => trim((string)($_POST['display_name'] ?? '')) ?: $username,
        'email' => trim((string)($_POST['email'] ?? '')),
        'role' => $role,
    ];
    if ($password !== '') $field['password_hash'] = hash_password($password);

    try {
        if ($isEdit) {
            $sets = implode(', ', array_map(static fn($k) => $k . ' = ?', array_keys($field)));
            $params = array_values($field);
            $params[] = (int)$row['id'];
            q('UPDATE users SET ' . $sets . ' WHERE id = ?', $params);
        } else {
            $field['created_at'] = now_sql();
            $cols = implode(', ', array_keys($field));
            $marks = implode(', ', array_fill(0, count($field), '?'));
            q('INSERT INTO users (' . $cols . ') VALUES (' . $marks . ')', array_values($field));
        }
    } catch (Throwable $e) {
        ge_redirect($back . '?err=' . rawurlencode('Gagal menyimpan: ' . $e->getMessage()));
        return;
    }

    ge_redirect(ge_admin_url('users') . '?msg=' . rawurlencode($isEdit ? 'Pengguna diperbarui.' : 'Pengguna ditambahkan.'));
}
