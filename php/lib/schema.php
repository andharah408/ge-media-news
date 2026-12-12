<?php
/**
 * Definisi skema tabel untuk MySQL/MariaDB dan SQLite.
 */

require_once __DIR__ . '/db.php';

/** Daftar pernyataan DDL sesuai driver aktif. */
function ge_schema_sql(string $driver): array {
    if ($driver === 'sqlite') {
        return [
            "CREATE TABLE IF NOT EXISTS settings (
                \"key\" TEXT PRIMARY KEY,
                value TEXT
            )",
            "CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE,
                display_name TEXT,
                email TEXT,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'author',
                created_at TEXT
            )",
            "CREATE TABLE IF NOT EXISTS categories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                slug TEXT NOT NULL UNIQUE,
                parent_id INTEGER,
                description TEXT,
                sort_order INTEGER NOT NULL DEFAULT 0,
                created_at TEXT
            )",
            "CREATE TABLE IF NOT EXISTS posts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                slug TEXT NOT NULL UNIQUE,
                excerpt TEXT,
                content TEXT,
                image TEXT,
                image_alt TEXT,
                category_id INTEGER,
                author_id INTEGER,
                author_name TEXT,
                status TEXT NOT NULL DEFAULT 'publish',
                featured INTEGER NOT NULL DEFAULT 0,
                views INTEGER NOT NULL DEFAULT 0,
                published_at TEXT,
                created_at TEXT,
                updated_at TEXT,
                legacy_id INTEGER
            )",
            "CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                created_at TEXT,
                expires_at TEXT
            )",
            "CREATE TABLE IF NOT EXISTS pages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                slug TEXT NOT NULL UNIQUE,
                content TEXT,
                status TEXT NOT NULL DEFAULT 'publish',
                updated_at TEXT
            )",
            "CREATE INDEX IF NOT EXISTS idx_posts_published ON posts (status, published_at)",
            "CREATE INDEX IF NOT EXISTS idx_posts_category ON posts (category_id, status)",
            "CREATE INDEX IF NOT EXISTS idx_posts_views ON posts (views)",
            "CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id)",
        ];
    }

    return [
        "CREATE TABLE IF NOT EXISTS settings (
            `key` VARCHAR(191) NOT NULL,
            value MEDIUMTEXT,
            PRIMARY KEY (`key`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS users (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            username VARCHAR(100) NOT NULL,
            display_name VARCHAR(191) DEFAULT NULL,
            email VARCHAR(191) DEFAULT NULL,
            password_hash VARCHAR(255) NOT NULL,
            role VARCHAR(20) NOT NULL DEFAULT 'author',
            created_at DATETIME DEFAULT NULL,
            PRIMARY KEY (id),
            UNIQUE KEY uniq_username (username)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS categories (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            name VARCHAR(191) NOT NULL,
            slug VARCHAR(191) NOT NULL,
            parent_id INT UNSIGNED DEFAULT NULL,
            description TEXT,
            sort_order INT NOT NULL DEFAULT 0,
            created_at DATETIME DEFAULT NULL,
            PRIMARY KEY (id),
            UNIQUE KEY uniq_slug (slug),
            KEY idx_parent (parent_id),
            KEY idx_sort (sort_order)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS posts (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            title VARCHAR(255) NOT NULL,
            slug VARCHAR(191) NOT NULL,
            excerpt TEXT,
            content LONGTEXT,
            image VARCHAR(500) DEFAULT NULL,
            image_alt VARCHAR(255) DEFAULT NULL,
            category_id INT UNSIGNED DEFAULT NULL,
            author_id INT UNSIGNED DEFAULT NULL,
            author_name VARCHAR(191) DEFAULT NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'publish',
            featured TINYINT(1) NOT NULL DEFAULT 0,
            views INT UNSIGNED NOT NULL DEFAULT 0,
            published_at DATETIME DEFAULT NULL,
            created_at DATETIME DEFAULT NULL,
            updated_at DATETIME DEFAULT NULL,
            legacy_id INT DEFAULT NULL,
            PRIMARY KEY (id),
            UNIQUE KEY uniq_post_slug (slug),
            KEY idx_status_published (status, published_at),
            KEY idx_category_status (category_id, status),
            KEY idx_views (views),
            KEY idx_legacy (legacy_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS sessions (
            token VARCHAR(64) NOT NULL,
            user_id INT UNSIGNED NOT NULL,
            created_at DATETIME DEFAULT NULL,
            expires_at DATETIME DEFAULT NULL,
            PRIMARY KEY (token),
            KEY idx_user (user_id),
            KEY idx_expires (expires_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS pages (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            title VARCHAR(255) NOT NULL,
            slug VARCHAR(191) NOT NULL,
            content LONGTEXT,
            status VARCHAR(20) NOT NULL DEFAULT 'publish',
            updated_at DATETIME DEFAULT NULL,
            PRIMARY KEY (id),
            UNIQUE KEY uniq_page_slug (slug)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
    ];
}

/** Jalankan semua DDL; mengembalikan daftar galat (kosong = sukses). */
function ge_create_schema(string $driver): array {
    $errors = [];
    foreach (ge_schema_sql($driver) as $sql) {
        try {
            q($sql);
        } catch (Throwable $e) {
            $errors[] = $e->getMessage();
        }
    }
    return $errors;
}
