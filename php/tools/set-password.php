<?php
/**
 * Atur ulang kata sandi pengguna dari baris perintah.
 *
 *   php tools/set-password.php admin SandiBaru123
 *
 * Hapus berkas ini dari server setelah dipakai.
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    echo 'Berkas ini hanya untuk baris perintah.';
    exit;
}

require_once dirname(__DIR__) . '/lib/db.php';
require_once dirname(__DIR__) . '/lib/util.php';
require_once dirname(__DIR__) . '/lib/auth.php';

$username = $argv[1] ?? '';
$password = $argv[2] ?? '';

if ($username === '' || $password === '') {
    fwrite(STDERR, "Pemakaian: php tools/set-password.php <username> <password>\n");
    exit(1);
}
if (strlen($password) < 6) {
    fwrite(STDERR, "Kata sandi minimal 6 karakter.\n");
    exit(1);
}

if (!db()) {
    fwrite(STDERR, "Database tidak tersambung: " . ge_db_error() . "\n");
    exit(1);
}

$user = one('SELECT id, username FROM users WHERE username = ?', [$username]);
if (!$user) {
    fwrite(STDERR, "Pengguna '$username' tidak ditemukan.\n");
    exit(1);
}

q('UPDATE users SET password_hash = ? WHERE id = ?', [hash_password($password), (int)$user['id']]);
try {
    q('DELETE FROM sessions WHERE user_id = ?', [(int)$user['id']]);
} catch (Throwable $e) {
    /* abaikan */
}

echo "Kata sandi '$username' diperbarui. Semua sesi lama dikeluarkan.\n";
