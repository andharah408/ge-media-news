<?php
/**
 * Lapisan database: MySQL/MariaDB (utama) atau SQLite (cadangan).
 *
 * Konfigurasi diambil dari config.php di akar aplikasi. Bila belum ada atau belum
 * tersambung, variabel $GLOBALS['GE_DB_ERROR'] berisi pesan dan aplikasi menampilkan
 * halaman penjelas (atau mengarahkan ke /setup.php).
 */

declare(strict_types=1);

require_once __DIR__ . '/util.php';

if (!defined('GE_ROOT')) {
    define('GE_ROOT', dirname(__DIR__));
}

$GLOBALS['GE_DB_ERROR'] = '';
$GLOBALS['GE_DRIVER'] = '';
$GLOBALS['GE_PDO'] = null;

/** Baca (atau buat) konfigurasi. */
function ge_config(bool $reload = false): array {
    static $cfg = null;
    if ($cfg !== null && !$reload) return $cfg;

    $file = GE_ROOT . '/config.php';
    $cfg = [];
    if (is_file($file)) {
        /** @var array $cfg */
        $cfg = (function (string $p) {
            return include $p;
        })($file);
        if (!is_array($cfg)) $cfg = [];
    }
    return $cfg;
}

/** Path berkas konfigurasi. */
function ge_config_path(): string {
    return GE_ROOT . '/config.php';
}

/** Pilih berkas database SQLite terbaik yang tersedia (untuk cadangan & impor). */
function ge_sqlite_candidates(): array {
    $cfg = ge_config();
    $list = [];
    if (!empty($cfg['sqlite_path'])) $list[] = $cfg['sqlite_path'];
    $list[] = GE_ROOT . '/data/gemedianews.db';
    $list[] = GE_ROOT . '/data/gemedianews.sqlite';
    return $list;
}

/**
 * Sambung ke database. Mengembalikan PDO aktif atau null bila gagal.
 * Urutan percobaan MySQL: host tanpa port (socket) -> host:port -> socket kandidat.
 */
function ge_connect(?array $override = null): ?PDO {
    $cfg = $override ?: ge_config();
    $driver = strtolower((string)($cfg['driver'] ?? 'mysql'));

    if ($driver === 'sqlite') {
        $file = (string)($cfg['sqlite_path'] ?? (GE_ROOT . '/data/gemedianews.db'));
        try {
            $pdo = new PDO('sqlite:' . $file, null, null, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            ]);
            $pdo->exec('PRAGMA foreign_keys = ON');
            $GLOBALS['GE_DRIVER'] = 'sqlite';
            return $pdo;
        } catch (Throwable $e) {
            $GLOBALS['GE_DB_ERROR'] = 'SQLite: ' . $e->getMessage();
            return null;
        }
    }

    $host = trim((string)($cfg['db_host'] ?? 'localhost'));
    $name = (string)($cfg['db_name'] ?? '');
    $user = (string)($cfg['db_user'] ?? '');
    $pass = (string)($cfg['db_pass'] ?? '');
    $port = trim((string)($cfg['db_port'] ?? ''));
    $socket = trim((string)($cfg['db_socket'] ?? ''));
    $charset = 'utf8mb4';

    $candidates = [];
    // 1) Host apa adanya (socket Unix bila host=localhost dan port dikosongkan).
    $candidates[] = 'mysql:host=' . $host . ';dbname=' . $name . ';charset=' . $charset;
    // 2) Host + port eksplisit (TCP).
    if ($port !== '') {
        $candidates[] = 'mysql:host=' . $host . ';port=' . $port . ';dbname=' . $name . ';charset=' . $charset;
    }
    // 3) Socket eksplisit.
    if ($socket !== '') {
        $candidates[] = 'mysql:unix_socket=' . $socket . ';dbname=' . $name . ';charset=' . $charset;
    }
    // 4) Socket umum di shared hosting Linux.
    foreach ([
        '/var/lib/mysql/mysql.sock',
        '/var/run/mysqld/mysqld.sock',
        '/tmp/mysql.sock',
        '/run/mysqld/mysqld.sock',
    ] as $s) {
        $candidates[] = 'mysql:unix_socket=' . $s . ';dbname=' . $name . ';charset=' . $charset;
    }

    $attempts = [];
    foreach (array_unique($candidates) as $dsn) {
        try {
            $pdo = new PDO($dsn, $user, $pass, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
                PDO::ATTR_TIMEOUT => 8,
            ]);
            $GLOBALS['GE_DRIVER'] = 'mysql';
            $GLOBALS['GE_DB_ERROR'] = '';
            return $pdo;
        } catch (Throwable $e) {
            $attempts[] = $dsn . ' => ' . $e->getMessage();
        }
    }

    $GLOBALS['GE_DB_ERROR'] = 'Gagal tersambung ke MySQL. ' . implode(' | ', $attempts);
    return null;
}

/** PDO aktif (singleton). Null bila database tidak tersedia. */
function db(): ?PDO {
    if ($GLOBALS['GE_PDO'] instanceof PDO) return $GLOBALS['GE_PDO'];
    $pdo = ge_connect();
    $GLOBALS['GE_PDO'] = $pdo;
    return $pdo;
}

function ge_driver(): string {
    db();
    return $GLOBALS['GE_DRIVER'];
}

function ge_db_error(): string {
    db();
    return $GLOBALS['GE_DB_ERROR'];
}

/** Jalankan query dengan parameter; mengembalikan PDOStatement. */
function q(string $sql, array $params = []): PDOStatement {
    $pdo = db();
    if (!$pdo) throw new RuntimeException('Database tidak tersedia: ' . ge_db_error());
    $st = $pdo->prepare($sql);
    $st->execute($params);
    return $st;
}

/** Satu baris hasil (atau null). */
function one(string $sql, array $params = []): ?array {
    $row = q($sql, $params)->fetch();
    return $row === false ? null : $row;
}

/** Semua baris. */
function all(string $sql, array $params = []): array {
    return q($sql, $params)->fetchAll();
}

/** Satu nilai skalar. */
function scalar(string $sql, array $params = []) {
    $v = q($sql, $params)->fetchColumn();
    return $v === false ? null : $v;
}

/** ID baris terakhir yang disisipkan. */
function last_id(): int {
    return (int)db()->lastInsertId();
}

/** Waktu sekarang dalam format MySQL. */
function now_sql(): string {
    return date('Y-m-d H:i:s');
}

/** Ubah nilai tanggal apa pun ke format MySQL DATETIME. */
function sql_date($value): string {
    $ts = to_ts($value);
    return $ts === null ? date('Y-m-d H:i:s') : date('Y-m-d H:i:s', $ts);
}

/** Apakah tabel sudah ada (menentukan perlu setup atau tidak). */
function ge_installed(): bool {
    $pdo = db();
    if (!$pdo) return false;
    try {
        if (ge_driver() === 'mysql') {
            $n = (int)scalar("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'posts'");
        } else {
            $n = (int)scalar("SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='posts'");
        }
        return $n > 0;
    } catch (Throwable $e) {
        return false;
    }
}
