<?php
/**
 * Router untuk server bawaan PHP (pengembangan lokal saja, tidak ikut zip deploy).
 *
 *   php -S 127.0.0.1:8099 -t . router-dev.php
 *
 * Di hosting produksi, .htaccess yang menangani URL cantik.
 */

$path = parse_url((string)($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH) ?: '/';
$file = __DIR__ . str_replace('/', DIRECTORY_SEPARATOR, rawurldecode($path));

if ($path !== '/' && is_file($file)) {
    return false; // biarkan server menyajikan berkas statis
}

require __DIR__ . '/index.php';
