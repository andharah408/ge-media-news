<?php
/**
 * Autentikasi admin: kata sandi (bcrypt) + sesi ber-cookie.
 */

require_once __DIR__ . '/db.php';

const GE_COOKIE = 'ge_session';
const GE_SESSION_DAYS = 14;

/** Buat hash kata sandi. */
function hash_password(string $plain): string {
    return password_hash($plain, PASSWORD_DEFAULT);
}

/** Verifikasi kata sandi (mendukung hash bcrypt dan salt:scrypt versi Node). */
function verify_password(string $plain, string $stored): bool {
    if ($stored === '') return false;
    if (strpos($stored, ':') !== false && substr($stored, 0, 4) !== '$2y$') {
        // Format lama Node: "salt:scryptHex". Tidak bisa diverifikasi tanpa scrypt;
        // minta sandi diatur ulang lewat tools/set-password.php.
        return false;
    }
    return password_verify($plain, $stored);
}

/** Buat sesi baru; mengembalikan token. */
function create_session(int $userId): string {
    $token = bin2hex(random_bytes(32));
    $expires = date('Y-m-d H:i:s', time() + GE_SESSION_DAYS * 86400);
    q('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)', [$token, $userId, $expires]);
    return $token;
}

function destroy_session(string $token): void {
    if ($token === '') return;
    try {
        q('DELETE FROM sessions WHERE token = ?', [$token]);
    } catch (Throwable $e) {
        /* abaikan */
    }
}

/** Token sesi dari cookie. */
function current_token(): string {
    return isset($_COOKIE[GE_COOKIE]) ? (string)$_COOKIE[GE_COOKIE] : '';
}

/** Pengguna yang sedang masuk, atau null. */
function current_user(): ?array {
    static $cached = false;
    static $user = null;
    if ($cached) return $user;
    $cached = true;

    $token = current_token();
    if ($token === '' || !preg_match('/^[a-f0-9]{64}$/', $token)) return null;

    try {
        $row = one(
            'SELECT s.token, s.expires_at, u.id, u.username, u.display_name, u.email, u.role
               FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?',
            [$token]
        );
    } catch (Throwable $e) {
        return null;
    }
    if (!$row) return null;

    $ts = to_ts($row['expires_at']);
    if ($ts !== null && $ts < time()) {
        destroy_session($token);
        return null;
    }
    $row['token'] = $token;
    $user = $row;
    return $user;
}

function is_admin(?array $user): bool {
    return $user !== null && (($user['role'] ?? '') === 'admin');
}

/** Kirim cookie sesi (harus sebelum output). */
function set_session_cookie(string $token): void {
    $secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    setcookie(GE_COOKIE, $token, [
        'expires' => time() + GE_SESSION_DAYS * 86400,
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Lax',
        'secure' => $secure,
    ]);
}

function clear_session_cookie(): void {
    setcookie(GE_COOKIE, '', [
        'expires' => time() - 3600,
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

/** Rahasia CSRF (disimpan di settings, dibuat sekali). */
function csrf_secret(): string {
    $value = (string)(scalar("SELECT value FROM settings WHERE `key` = 'csrf_secret'") ?? '');
    if ($value !== '') return $value;
    $value = bin2hex(random_bytes(32));
    try {
        q("INSERT INTO settings (`key`, value) VALUES ('csrf_secret', ?) ON DUPLICATE KEY UPDATE value = VALUES(value)", [$value]);
    } catch (Throwable $e) {
        // SQLite / galat lain: pakai upsert manual.
        try {
            q("UPDATE settings SET value = ? WHERE `key` = 'csrf_secret'", [$value]);
            if ((scalar("SELECT COUNT(*) FROM settings WHERE `key` = 'csrf_secret'") ?? 0) == 0) {
                q("INSERT INTO settings (`key`, value) VALUES ('csrf_secret', ?)", [$value]);
            }
        } catch (Throwable $e2) {
            /* abaikan */
        }
    }
    return $value;
}

/** Token CSRF untuk pengguna aktif. */
function csrf_token(?array $user): string {
    if (!$user) return '';
    return substr(hash_hmac('sha256', $user['id'] . ':' . $user['token'], csrf_secret()), 0, 40);
}

function verify_csrf(?array $user, $token): bool {
    if (!$user || !is_string($token) || $token === '') return false;
    return hash_equals(csrf_token($user), $token);
}

/** Wajib administrator; kalau bukan, kirim 403. */
function require_admin(?array $user): void {
    if (!is_admin($user)) {
        http_response_code(403);
        echo '<!doctype html><meta charset="utf-8"><title>Akses ditolak</title>'
            . '<p style="font-family:system-ui;padding:30px;text-align:center">'
            . 'Halaman ini hanya untuk administrator. <a href="/admin/">Kembali ke dasbor</a></p>';
        exit;
    }
}
