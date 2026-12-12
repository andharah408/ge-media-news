<?php
/**
 * Pemasang: membuat tabel, akun admin, dan mengimpor artikel dari SQLite lama.
 * Berkas ini mengunci dirinya sendiri setelah pemasangan selesai.
 */

declare(strict_types=1);

require_once __DIR__ . '/lib/db.php';
require_once __DIR__ . '/lib/util.php';
require_once __DIR__ . '/lib/schema.php';
require_once __DIR__ . '/lib/auth.php';
require_once __DIR__ . '/lib/data.php';

header('Content-Type: text/html; charset=UTF-8');

const GE_LOCK = __DIR__ . '/setup.lock';

$log = [];
$errors = [];
$done = false;
$notice = '';

/** Tambah baris log. */
function step(string $text, bool $ok = true): void {
    $GLOBALS['log'][] = ['text' => $text, 'ok' => $ok];
}

$stage = (string)($_POST['stage'] ?? '');
$locked = is_file(GE_LOCK);
$configExists = is_file(__DIR__ . '/config.php');

/* ---------------------------- kunci pemasang ---------------------------- */

if ($locked) {
    $notice = 'Pemasang sudah dikunci. Hapus berkas setup.lock di server bila perlu memasang ulang.';
}

/* --------------------------- simpan konfigurasi ------------------------- */

if (!$locked && $stage === 'config' && ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    $cfg = [
        'driver' => 'mysql',
        'db_host' => trim((string)($_POST['db_host'] ?? 'localhost')) ?: 'localhost',
        'db_name' => trim((string)($_POST['db_name'] ?? '')),
        'db_user' => trim((string)($_POST['db_user'] ?? '')),
        'db_pass' => (string)($_POST['db_pass'] ?? ''),
        'db_port' => trim((string)($_POST['db_port'] ?? '')),
        'db_socket' => trim((string)($_POST['db_socket'] ?? '')),
        'sqlite_path' => trim((string)($_POST['sqlite_path'] ?? '')) ?: (__DIR__ . '/data/gemedianews.db'),
    ];

    $pdo = ge_connect($cfg);
    if (!$pdo) {
        $errors[] = 'Koneksi database gagal: ' . ge_db_error();
        $_POST['stage'] = '';
    } else {
        $export = "<?php\n// Dibuat otomatis oleh setup.php pada " . date('Y-m-d H:i:s') . "\nreturn "
            . var_export($cfg, true) . ";\n";
        if (@file_put_contents(__DIR__ . '/config.php', $export) === false) {
            $errors[] = 'config.php tidak bisa ditulis. Buat manual dari config.example.php.';
        } else {
            @chmod(__DIR__ . '/config.php', 0640);
            step('config.php dibuat.');
            $_POST['stage'] = 'install';
            $configExists = true;
            $stage = 'install';
        }
    }
}

/* ------------------------------- pemasangan ----------------------------- */

if (!$locked && $stage === 'install' && $configExists) {
    $override = null;
    if (!empty($_POST['db_name'])) {
        $override = [
            'driver' => 'mysql',
            'db_host' => trim((string)($_POST['db_host'] ?? 'localhost')) ?: 'localhost',
            'db_name' => trim((string)($_POST['db_name'] ?? '')),
            'db_user' => trim((string)($_POST['db_user'] ?? '')),
            'db_pass' => (string)($_POST['db_pass'] ?? ''),
            'db_port' => trim((string)($_POST['db_port'] ?? '')),
            'db_socket' => trim((string)($_POST['db_socket'] ?? '')),
        ];
    }
    $pdo = ge_connect($override);
    if (!$pdo) {
        $errors[] = 'Koneksi database gagal: ' . ge_db_error();
    } else {
        $GLOBALS['GE_PDO'] = $pdo;
        $driver = $GLOBALS['GE_DRIVER'] ?: 'mysql';
        step('Tersambung ke ' . $driver . '.');

        $schemaErrors = ge_create_schema($driver);
        if ($schemaErrors) {
            foreach ($schemaErrors as $e) $errors[] = 'Tabel: ' . $e;
        } else {
            step('Tabel database dibuat/diperbarui.');
        }

        // Pengaturan bawaan.
        foreach (GE_DEFAULT_SETTINGS as $k => $v) {
            $exists = one('SELECT `key` FROM settings WHERE `key` = ?', [$k]);
            if (!$exists) {
                q('INSERT INTO settings (`key`, value) VALUES (?, ?)', [$k, $v]);
            }
        }
        step('Pengaturan bawaan disiapkan.');

        /* --------------------------- akun admin --------------------------- */

        $adminUser = trim((string)($_POST['admin_user'] ?? 'admin')) ?: 'admin';
        $adminPass = (string)($_POST['admin_pass'] ?? '');
        if ($adminPass === '') $adminPass = 'admin123';

        $userCount = (int)(scalar('SELECT COUNT(*) FROM users') ?? 0);
        if ($userCount === 0) {
            q('INSERT INTO users (username, display_name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
                $adminUser, 'Administrator', '', hash_password($adminPass), 'admin', now_sql(),
            ]);
            step('Akun admin dibuat: ' . $adminUser);
        } else {
            // Perbarui sandi admin yang ada bila diminta.
            if (!empty($_POST['reset_admin'])) {
                $first = one("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
                if ($first) {
                    q('UPDATE users SET password_hash = ? WHERE id = ?', [hash_password($adminPass), (int)$first['id']]);
                    step('Kata sandi admin diperbarui.');
                }
            } else {
                step('Akun sudah ada — dilewati.', true);
            }
        }

        /* ------------------------ impor dari SQLite ----------------------- */

        if (!empty($_POST['import_posts'])) {
            $sqliteFile = trim((string)($_POST['sqlite_file'] ?? '')) ?: (__DIR__ . '/data/gemedianews.db');
            if (!is_file($sqliteFile)) {
                step('Berkas SQLite tidak ditemukan: ' . $sqliteFile, false);
            } else {
                try {
                    $src = new PDO('sqlite:' . $sqliteFile, null, null, [
                        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                    ]);
                    $counts = ['categories' => 0, 'posts' => 0, 'pages' => 0, 'settings' => 0, 'users' => 0];

                    // Kategori
                    foreach ($src->query('SELECT * FROM categories') as $row) {
                        $exists = one('SELECT id FROM categories WHERE slug = ?', [$row['slug']]);
                        if ($exists) continue;
                        q('INSERT INTO categories (id, name, slug, parent_id, description, sort_order, created_at)
                           VALUES (?, ?, ?, ?, ?, ?, ?)', [
                            (int)$row['id'], $row['name'], $row['slug'], $row['parent_id'] ?: null,
                            $row['description'] ?? '', (int)($row['sort_order'] ?? 0), sql_date($row['created_at'] ?? null),
                        ]);
                        $counts['categories']++;
                    }

                    // Artikel
                    $has = (int)(scalar('SELECT COUNT(*) FROM posts') ?? 0);
                    if ($has === 0) {
                        $stmt = $src->query('SELECT * FROM posts ORDER BY id');
                        $insert = db()->prepare('INSERT INTO posts
                            (id, title, slug, excerpt, content, image, image_alt, category_id, author_id,
                             author_name, status, featured, views, published_at, created_at, updated_at, legacy_id)
                            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
                        $pdo->beginTransaction();
                        foreach ($stmt as $row) {
                            $insert->execute([
                                (int)$row['id'], $row['title'], $row['slug'], $row['excerpt'] ?? '',
                                $row['content'] ?? '', $row['image'] ?? '', $row['image_alt'] ?? '',
                                $row['category_id'] ?: null, $row['author_id'] ?: null,
                                $row['author_name'] ?? 'Redaksi', $row['status'] ?? 'publish',
                                (int)($row['featured'] ?? 0), (int)($row['views'] ?? 0),
                                sql_date($row['published_at'] ?? null), sql_date($row['created_at'] ?? null),
                                sql_date($row['updated_at'] ?? null), $row['legacy_id'] ?? null,
                            ]);
                            $counts['posts']++;
                        }
                        $pdo->commit();
                    } else {
                        step('Artikel dilewati: tabel posts sudah berisi data.', true);
                    }

                    // Halaman
                    $pageCount = (int)(scalar('SELECT COUNT(*) FROM pages') ?? 0);
                    if ($pageCount === 0) {
                        foreach ($src->query('SELECT * FROM pages') as $row) {
                            q('INSERT INTO pages (id, title, slug, content, status, updated_at) VALUES (?,?,?,?,?,?)', [
                                (int)$row['id'], $row['title'], $row['slug'], $row['content'] ?? '',
                                $row['status'] ?? 'publish', sql_date($row['updated_at'] ?? null),
                            ]);
                            $counts['pages']++;
                        }
                    }

                    // Pengaturan yang belum ada
                    foreach ($src->query('SELECT `key`, value FROM settings') as $row) {
                        $exists = one('SELECT `key` FROM settings WHERE `key` = ?', [$row['key']]);
                        if ($exists) continue;
                        q('INSERT INTO settings (`key`, value) VALUES (?, ?)', [$row['key'], $row['value']]);
                        $counts['settings']++;
                    }

                    step('Impor selesai: ' . $counts['posts'] . ' artikel, ' . $counts['categories']
                        . ' kategori, ' . $counts['pages'] . ' halaman.');
                } catch (Throwable $e) {
                    $errors[] = 'Impor gagal: ' . $e->getMessage();
                }
            }
        }

        if (!$errors) {
            @file_put_contents(GE_LOCK, 'Terpasang ' . date('Y-m-d H:i:s') . "\n");
            $done = true;
            step('Pemasangan selesai. Pemasang dikunci.');
        }
    }
}

/* ------------------------------- tampilan ------------------------------- */

$pdo = db();
$driver = $GLOBALS['GE_DRIVER'] ?: '';
$dbError = ge_db_error();
$installed = $pdo ? ge_installed() : false;

echo '<!doctype html><html lang="id"><head><meta charset="utf-8">'
    . '<meta name="viewport" content="width=device-width,initial-scale=1"><title>Pemasang GE Media News</title>'
    . '<style>body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f5f6f8;margin:0;padding:32px 16px;color:#1c1e21;line-height:1.5}'
    . '.wrap{max-width:680px;margin:0 auto}.card{background:#fff;border-radius:12px;box-shadow:0 1px 4px rgba(0,0,0,.09);padding:26px;margin-bottom:18px}'
    . 'h1{font-size:22px;margin:0 0 6px}h2{font-size:16px;margin:0 0 14px;color:#333}p.sub{color:#65676b;font-size:14px;margin:0 0 20px}'
    . 'label{display:block;margin-bottom:12px;font-size:13px;font-weight:600;color:#3c4043}'
    . 'input[type=text],input[type=password],input[type=number]{width:100%;box-sizing:border-box;margin-top:5px;padding:9px 11px;border:1px solid #d0d3d6;border-radius:8px;font-size:14px;font-weight:400}'
    . 'input[type=checkbox]{margin-right:7px}'
    . 'button{background:#0b57d0;color:#fff;border:0;padding:11px 20px;border-radius:9px;font-size:14px;font-weight:600;cursor:pointer}'
    . 'button:hover{background:#0842a0}'
    . '.log{list-style:none;padding:0;margin:0 0 18px}.log li{padding:7px 0;border-bottom:1px solid #eef0f2;font-size:14px}'
    . '.log li:last-child{border-bottom:0}.log .no{color:#c5221f}'
    . '.err{background:#fce8e6;color:#c5221f;padding:12px 15px;border-radius:9px;font-size:14px;margin-bottom:14px}'
    . '.ok{background:#e6f4ea;color:#137333;padding:12px 15px;border-radius:9px;font-size:14px;margin-bottom:14px}'
    . '.hint{font-size:12.5px;color:#65676b;margin-top:-6px;margin-bottom:12px}'
    . 'a{color:#0b57d0}code{background:#f0f1f3;padding:1px 5px;border-radius:4px;font-size:12.5px}'
    . '.chk{font-size:13.5px;color:#3c4043;margin-bottom:14px;font-weight:600}</style></head><body><div class="wrap">';

echo '<div class="card"><h1>Pemasang GE Media News</h1><p class="sub">PHP ' . h(PHP_VERSION)
    . ' &middot; driver: ' . h($driver ?: 'belum tersambung')
    . ($installed ? ' &middot; tabel: <strong>siap</strong>' : ' &middot; tabel: belum ada') . '</p>';

if ($notice !== '') echo '<div class="err">' . h($notice) . '</div>';
foreach ($errors as $e) echo '<div class="err">' . h($e) . '</div>';

if ($log) {
    echo '<ul class="log">';
    foreach ($log as $row) {
        echo '<li class="' . ($row['ok'] ? '' : 'no') . '">' . h($row['text']) . '</li>';
    }
    echo '</ul>';
}

if ($done) {
    echo '<div class="ok"><strong>Berhasil.</strong> Pemasang sudah dikunci.</div>'
        . '<p><a href="index.php">Buka situs</a> &middot; <a href="admin/login">Masuk panel admin</a></p>'
        . '<p class="hint">Segera ganti kata sandi admin dan hapus <code>setup.php</code> dari server.</p>';
    echo '</div></body></html>';
    exit;
}

if ($locked) {
    echo '<p>Pemasang terkunci.</p><p><a href="index.php">Buka situs</a></p>';
    if ($installed) {
        echo '<p class="hint">Bila perlu memasang ulang, hapus berkas <code>setup.lock</code>.</p>';
    }
    echo '</div></body></html>';
    exit;
}

if (!$configExists || ($pdo && !$installed)) {
    /* Form konfigurasi database. */
    echo '<form method="post"><input type="hidden" name="stage" value="config">'
        . '<h2>1. Sambungan database</h2>'
        . '<p class="hint">Buat database MySQL di cPanel (MySQL&reg; Databases), lalu buat pengguna dan beri hak akses penuh ke database tersebut.</p>'
        . '<label>Host<input type="text" name="db_host" value="' . h($_POST['db_host'] ?? 'localhost') . '" required></label>'
        . '<label>Nama database<input type="text" name="db_name" value="' . h($_POST['db_name'] ?? '') . '" placeholder="cpuser_gemedia" required></label>'
        . '<label>Pengguna database<input type="text" name="db_user" value="' . h($_POST['db_user'] ?? '') . '" placeholder="cpuser_gemedia" required></label>'
        . '<label>Kata sandi database<input type="password" name="db_pass" value="' . h($_POST['db_pass'] ?? '') . '"></label>'
        . '<label>Port (kosongkan)<input type="text" name="db_port" value="' . h($_POST['db_port'] ?? '') . '" placeholder=""></label>'
        . '<label>Socket (opsional)<input type="text" name="db_socket" value="' . h($_POST['db_socket'] ?? '') . '" placeholder="/var/lib/mysql/mysql.sock"></label>'
        . '<p style="margin-top:18px"><button type="submit">Uji &amp; simpan</button></p></form>';
} else {
    /* Form pemasangan. */
    $sqlitePath = __DIR__ . '/data/gemedianews.db';
    $hasSqlite = is_file($sqlitePath);
    $sqliteCount = 0;
    if ($hasSqlite) {
        try {
            $s = new PDO('sqlite:' . $sqlitePath);
            $sqliteCount = (int)$s->query('SELECT COUNT(*) FROM posts')->fetchColumn();
        } catch (Throwable $e) {
            $sqliteCount = 0;
        }
    }

    echo '<form method="post"><input type="hidden" name="stage" value="install">'
        . '<h2>2. Akun administrator</h2>'
        . '<label>Nama pengguna<input type="text" name="admin_user" value="' . h($_POST['admin_user'] ?? 'admin') . '" required></label>'
        . '<label>Kata sandi<input type="password" name="admin_pass" value="" placeholder="admin123"></label>'
        . '<p class="hint">Ganti kata sandi ini setelah pemasangan selesai.</p>'
        . '<label class="chk"><input type="checkbox" name="reset_admin" value="1"> Atur ulang sandi admin yang sudah ada</label>'
        . '<h2 style="margin-top:22px">3. Impor data lama (opsional)</h2>';

    if ($hasSqlite) {
        echo '<label class="chk"><input type="checkbox" name="import_posts" value="1" checked> Impor '
            . format_number($sqliteCount) . ' artikel dari <code>data/gemedianews.db</code></label>'
            . '<label>Lokasi berkas SQLite<input type="text" name="sqlite_file" value="' . h($sqlitePath) . '"></label>';
    } else {
        echo '<p class="hint">Berkas <code>data/gemedianews.db</code> tidak ditemukan, impor dilewati.</p>'
            . '<label class="chk"><input type="checkbox" name="import_posts" value="1"> Coba impor dari berkas SQLite</label>'
            . '<label>Lokasi berkas SQLite<input type="text" name="sqlite_file" value="" placeholder="/home/user/gemedianews.db"></label>';
    }

    echo '<p style="margin-top:18px"><button type="submit">Pasang sekarang</button></p></form>';
}

echo '</div></body></html>';
