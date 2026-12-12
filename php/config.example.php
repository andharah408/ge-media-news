<?php
/**
 * Konfigurasi aplikasi. Salin berkas ini menjadi config.php lalu isi datanya.
 * config.php tidak boleh ikut di-commit / dibagikan.
 */

return [
    // 'mysql' (disarankan) atau 'sqlite'
    'driver' => 'mysql',

    // ---- MySQL / MariaDB ----
    'db_host' => 'localhost',
    'db_name' => 'gemedia',
    'db_user' => 'gemedia',
    'db_pass' => 'kata-sandi-database',
    // Kosongkan db_port agar koneksi lewat socket (paling aman di shared hosting).
    'db_port' => '',
    // Isi hanya bila hosting memakai socket khusus, contoh: /var/lib/mysql/mysql.sock
    'db_socket' => '',

    // ---- SQLite (cadangan) ----
    'sqlite_path' => __DIR__ . '/data/gemedianews.db',
];
