<?php
/**
 * Pemeriksa mandiri: lingkungan server, sambungan database, dan tabel.
 * Hapus atau lindungi berkas ini setelah situs berjalan normal.
 */

declare(strict_types=1);

require_once __DIR__ . '/lib/db.php';
require_once __DIR__ . '/lib/util.php';
require_once __DIR__ . '/lib/schema.php';

header('Content-Type: text/html; charset=UTF-8');

$rows = [];
$add = static function (string $label, bool $ok, string $detail = '') use (&$rows) {
    $rows[] = ['label' => $label, 'ok' => $ok, 'detail' => $detail];
};

$add('Versi PHP', version_compare(PHP_VERSION, '8.0.0', '>='), PHP_VERSION);
foreach (['pdo', 'pdo_mysql', 'mbstring', 'json', 'openssl'] as $ext) {
    $add('Ekstensi ' . $ext, extension_loaded($ext), extension_loaded($ext) ? 'aktif' : 'tidak aktif');
}
$uploadDir = __DIR__ . '/uploads';
$add('Folder unggahan bisa ditulis', is_dir($uploadDir) && is_writable($uploadDir), $uploadDir);

$configured = is_file(__DIR__ . '/config.php');
$add('config.php ada', $configured, $configured ? 'ditemukan' : 'belum dibuat — salin dari config.example.php');

$pdoOk = false;
if ($configured) {
    $pdo = ge_connect();
    $pdoOk = $pdo !== null;
    $add('Sambungan database', $pdoOk, $pdoOk
        ? 'driver: ' . ($GLOBALS['GE_DRIVER'] ?: '?')
        : ge_db_error());
}

if ($pdoOk) {
    $GLOBALS['GE_PDO'] = null;
    $installed = ge_installed();
    $add('Tabel aplikasi', $installed, $installed ? 'posts ditemukan' : 'belum dibuat — buka /setup.php');

    if ($installed) {
        foreach (['posts' => 'Artikel', 'categories' => 'Kategori', 'pages' => 'Halaman', 'users' => 'Pengguna'] as $t => $label) {
            try {
                $n = (int)(scalar('SELECT COUNT(*) FROM ' . $t) ?? 0);
                $add('Jumlah ' . $label, $n > 0, format_number($n));
            } catch (Throwable $e) {
                $add('Jumlah ' . $label, false, $e->getMessage());
            }
        }
        try {
            $writable = true;
            q('UPDATE posts SET views = views WHERE id = (SELECT id FROM (SELECT MIN(id) AS id FROM posts) x)');
        } catch (Throwable $e) {
            $writable = false;
        }
        $add('Database bisa ditulis', $writable, $writable ? 'ok' : 'cek hak akses user database');
    }
}

$okCount = count(array_filter($rows, static fn($r) => $r['ok']));
$total = count($rows);
$allOk = $okCount === $total;

echo '<!doctype html><html lang="id"><head><meta charset="utf-8">'
    . '<meta name="viewport" content="width=device-width,initial-scale=1"><title>Pemeriksaan Sistem</title>'
    . '<style>body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f5f6f8;margin:0;padding:32px 16px;color:#1c1e21}'
    . '.wrap{max-width:820px;margin:0 auto}h1{font-size:22px;margin:0 0 4px}p.sub{color:#65676b;margin:0 0 22px;font-size:14px}'
    . '.table{background:#fff;border-radius:10px;box-shadow:0 1px 3px rgba(0,0,0,.08);overflow:hidden}'
    . '.row{display:flex;gap:12px;padding:11px 16px;border-bottom:1px solid #eef0f2;font-size:14px;align-items:flex-start}'
    . '.row:last-child{border-bottom:0}.row .n{flex:1}.row .d{flex:1.4;color:#65676b;font-family:ui-monospace,Consolas,monospace;font-size:12px;word-break:break-word}'
    . '.tag{font-size:11px;font-weight:700;padding:2px 8px;border-radius:20px;white-space:nowrap}'
    . '.ok{background:#e6f4ea;color:#137333}.bad{background:#fce8e6;color:#c5221f}'
    . '.sum{margin:18px 0;padding:14px 16px;border-radius:10px;font-size:14px;font-weight:600}'
    . '.sum.ok{background:#e6f4ea;color:#137333}.sum.bad{background:#fce8e6;color:#c5221f}'
    . 'a.btn{display:inline-block;margin-top:8px;background:#0b57d0;color:#fff;text-decoration:none;padding:9px 16px;border-radius:8px;font-size:14px}'
    . 'code{background:#f0f1f3;padding:1px 5px;border-radius:4px}</style></head><body><div class="wrap">'
    . '<h1>Pemeriksaan Sistem</h1><p class="sub">GE Media News — PHP ' . h(PHP_VERSION) . '</p>';

echo '<div class="sum ' . ($allOk ? 'ok' : 'bad') . '">'
    . ($allOk ? 'Semua pemeriksaan lulus.' : 'Ada ' . ($total - $okCount) . ' masalah yang perlu diperbaiki.')
    . '</div>';

echo '<div class="table">';
foreach ($rows as $r) {
    echo '<div class="row"><span class="n">' . h($r['label']) . '</span>'
        . '<span class="d">' . h($r['detail']) . '</span>'
        . '<span class="tag ' . ($r['ok'] ? 'ok' : 'bad') . '">' . ($r['ok'] ? 'OK' : 'GAGAL') . '</span></div>';
}
echo '</div>';

if ($pdoOk && !ge_installed()) {
    echo '<a class="btn" href="setup.php">Buka pemasang (setup.php)</a>';
} elseif ($pdoOk) {
    echo '<a class="btn" href="index.php">Buka situs</a>';
}

echo '<p style="font-size:12px;color:#8a8d91;margin-top:22px">Setelah semua normal, hapus <code>cek.php</code> dan <code>setup.php</code> dari server.</p>';
echo '</div></body></html>';
