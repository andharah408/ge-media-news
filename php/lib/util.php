<?php
/**
 * Utilitas umum: escape, teks, tanggal, angka, paginasi, slug.
 */

/** Escape HTML. */
function h($value): string {
    if ($value === null) return '';
    return htmlspecialchars((string)$value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** Escape untuk atribut URL (menolak skema berbahaya). */
function u($value): string {
    $v = trim((string)$value);
    if ($v === '') return '';
    if (preg_match('#^\s*(javascript|data|vbscript):#i', $v)) return '';
    return h($v);
}

/** Buang tag HTML, rapikan entitas & spasi. */
function strip_tags_text($html): string {
    $s = (string)$html;
    $s = preg_replace('#<script[\s\S]*?</script>#i', ' ', $s);
    $s = preg_replace('#<style[\s\S]*?</style>#i', ' ', $s);
    $s = preg_replace('#<[^>]+>#', ' ', $s);
    $s = html_entity_decode($s, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $s = str_replace("\xC2\xA0", ' ', $s);
    $s = preg_replace('/\s+/u', ' ', $s);
    return trim($s);
}

/** Ringkasan teks dengan batas kata. */
function excerpt_from($html, int $max = 220): string {
    $text = strip_tags_text($html);
    if (function_exists('mb_strlen') ? mb_strlen($text, 'UTF-8') <= $max : strlen($text) <= $max) {
        return $text;
    }
    $cut = function_exists('mb_substr') ? mb_substr($text, 0, $max, 'UTF-8') : substr($text, 0, $max);
    $space = strrpos($cut, ' ');
    if ($space !== false && $space > $max * 0.6) $cut = substr($cut, 0, $space);
    return rtrim($cut) . '...';
}

/** Slug: huruf kecil, tanda hubung, maks 90 karakter. */
function slugify($input): string {
    $s = (string)$input;
    if (class_exists('Normalizer')) {
        $n = Normalizer::normalize($s, Normalizer::FORM_KD);
        if ($n !== false) $s = $n;
    }
    $s = preg_replace('/[\x{0300}-\x{036f}]/u', '', $s);
    $s = function_exists('mb_strtolower') ? mb_strtolower($s, 'UTF-8') : strtolower($s);
    $s = str_replace(["'", '"', "\xE2\x80\x98", "\xE2\x80\x99", "\xE2\x80\x9C", "\xE2\x80\x9D"], '', $s);
    $s = preg_replace('/[^a-z0-9]+/', '-', $s);
    $s = trim($s, '-');
    return substr($s, 0, 90);
}

const BULAN_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

/** Ubah tanggal (ISO atau MySQL) menjadi timestamp lokal. */
function to_ts($value): ?int {
    if (!$value) return null;
    $v = trim((string)$value);
    if ($v === '') return null;
    if (preg_match('/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/', $v)) {
        $ts = strtotime(str_replace('T', ' ', substr($v, 0, 19)) . ' UTC');
        if ($ts !== false) return $ts;
    }
    $ts = strtotime($v);
    return $ts === false ? null : $ts;
}

/** 23 November 2026 */
function format_date($value): string {
    $ts = to_ts($value);
    if ($ts === null) return '';
    return date('j', $ts) . ' ' . BULAN_ID[(int)date('n', $ts) - 1] . ' ' . date('Y', $ts);
}

/** 23 November 2026, 14:05 */
function format_date_time($value): string {
    $ts = to_ts($value);
    if ($ts === null) return '';
    return date('j', $ts) . ' ' . BULAN_ID[(int)date('n', $ts) - 1] . ' ' . date('Y', $ts)
        . ', ' . date('H:i', $ts);
}

/** Senin, 23 November 2026 */
function format_date_long($value): string {
    $ts = to_ts($value);
    if ($ts === null) return '';
    return HARI_ID[(int)date('w', $ts)] . ', ' . format_date($value);
}

/** 2.881 */
function format_number($n): string {
    return number_format((float)$n, 0, ',', '.');
}

/** Batas halaman. */
function paginate(int $total, int $page, int $per): array {
    $pages = max(1, (int)ceil($total / max(1, $per)));
    $current = min(max(1, $page), $pages);
    return [
        'total' => $total,
        'per' => $per,
        'pages' => $pages,
        'current' => $current,
        'offset' => ($current - 1) * $per,
        'prev' => $current > 1 ? $current - 1 : 0,
        'next' => $current < $pages ? $current + 1 : 0,
    ];
}

function to_int($value, int $fallback = 0): int {
    if (is_int($value)) return $value;
    if (!is_string($value) && !is_numeric($value)) return $fallback;
    $v = (string)$value;
    if (!preg_match('/^-?\d+$/', trim($v))) return $fallback;
    return (int)$v;
}

/** Gabungkan domain + path gambar (aman bila sudah absolut). */
function absolute_src($src, string $base): string {
    $value = trim((string)$src);
    if ($value === '') return '';
    if (preg_match('#^(?:https?:)?//#i', $value)) return $value;
    return $base . $value;
}

/** Penanda versi 6 karakter untuk cache-busting tautan bagikan. */
function short_hash($text): string {
    $hash = 2166136261;
    $value = (string)$text;
    $len = strlen($value);
    for ($i = 0; $i < $len; $i++) {
        $hash ^= ord($value[$i]);
        $hash = ($hash * 16777619) & 0xFFFFFFFF;
    }
    $out = base_convert((string)$hash, 10, 36);
    return str_pad($out, 6, '0', STR_PAD_LEFT);
}

/** Tambahkan ?v= agar WhatsApp/FB/X menarik ulang pratinjau. */
function share_url($url, $version = ''): string {
    if (!$url) return $url;
    $token = short_hash($version !== '' ? $version : $url);
    return $url . (strpos($url, '?') !== false ? '&' : '?') . 'v=' . $token;
}
