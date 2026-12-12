<?php
/**
 * RSS feed dan sitemap.xml.
 */

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/data.php';
require_once __DIR__ . '/posts.php';
require_once __DIR__ . '/render.php';
require_once __DIR__ . '/util.php';

function render_feed(array $settings): string {
    $siteName = $settings['site_name'] ?: 'GE Media News';
    $base = site_base($settings);
    $posts = latest_posts(30);

    $items = '';
    foreach ($posts as $p) {
        $link = $base . '/' . $p['slug'] . '/';
        $desc = excerpt_from(strip_tags_text($p['content'] ?? ''), 300);
        $items .= "\n  <item>\n"
            . '    <title>' . htmlspecialchars($p['title'], ENT_XML1 | ENT_QUOTES, 'UTF-8') . "</title>\n"
            . '    <link>' . htmlspecialchars($link, ENT_XML1 | ENT_QUOTES, 'UTF-8') . "</link>\n"
            . '    <guid isPermaLink="true">' . htmlspecialchars($link, ENT_XML1 | ENT_QUOTES, 'UTF-8') . "</guid>\n"
            . '    <pubDate>' . date('D, d M Y H:i:s', to_ts($p['published_at']) ?? time()) . " +0700</pubDate>\n"
            . '    <description>' . htmlspecialchars($desc, ENT_XML1 | ENT_QUOTES, 'UTF-8') . "</description>\n"
            . (!empty($p['category_name'])
                ? '    <category>' . htmlspecialchars($p['category_name'], ENT_XML1 | ENT_QUOTES, 'UTF-8') . "</category>\n"
                : '')
            . (!empty($p['image']) && image_exists($p['image'])
                ? '    <enclosure url="' . htmlspecialchars(absolute_src($p['image'], $base), ENT_XML1 | ENT_QUOTES, 'UTF-8')
                  . '" type="' . h(image_mime($p['image']) ?: 'image/jpeg') . '" length="0" />' . "\n"
                : '')
            . "  </item>";
    }

    return '<?xml version="1.0" encoding="UTF-8"?>' . "\n"
        . '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">' . "\n<channel>\n"
        . '  <title>' . htmlspecialchars($siteName, ENT_XML1 | ENT_QUOTES, 'UTF-8') . "</title>\n"
        . '  <link>' . htmlspecialchars($base . '/', ENT_XML1 | ENT_QUOTES, 'UTF-8') . "</link>\n"
        . '  <description>' . htmlspecialchars((string)($settings['site_tagline'] ?? ''), ENT_XML1 | ENT_QUOTES, 'UTF-8') . "</description>\n"
        . "  <language>id-ID</language>\n"
        . '  <lastBuildDate>' . date('D, d M Y H:i:s') . " +0700</lastBuildDate>\n"
        . '  <atom:link href="' . htmlspecialchars($base . '/feed/', ENT_XML1 | ENT_QUOTES, 'UTF-8') . '" rel="self" type="application/rss+xml" />'
        . $items . "\n</channel>\n</rss>\n";
}

function render_sitemap(array $settings, array $categories): string {
    $base = site_base($settings);
    $xml = '<?xml version="1.0" encoding="UTF-8"?>' . "\n"
        . '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";

    $url = static function (string $loc, $modified = null, string $freq = 'daily', string $priority = '0.5') use ($base) {
        $ts = to_ts($modified);
        return '  <url><loc>' . htmlspecialchars($base . $loc, ENT_XML1 | ENT_QUOTES, 'UTF-8') . '</loc>'
            . ($ts ? '<lastmod>' . date('Y-m-d', $ts) . '</lastmod>' : '')
            . '<changefreq>' . $freq . '</changefreq><priority>' . $priority . '</priority></url>' . "\n";
    };

    $xml .= $url('/', date('Y-m-d H:i:s'), 'hourly', '1.0');

    foreach ($categories as $c) {
        if ((int)($c['post_count'] ?? 0) > 0) {
            $xml .= $url('/category/' . $c['slug'] . '/', $c['created_at'] ?? null, 'daily', '0.7');
        }
    }

    try {
        foreach (all("SELECT slug, updated_at, published_at FROM posts WHERE status = 'publish' ORDER BY published_at DESC LIMIT 50000") as $p) {
            $xml .= $url('/' . $p['slug'] . '/', $p['updated_at'] ?: $p['published_at'], 'weekly', '0.8');
        }
    } catch (Throwable $e) {
        /* abaikan */
    }

    foreach (['tentang-kami', 'pedoman-media-siber', 'kebijakan-privasi'] as $slug) {
        if (get_page_by_slug($slug)) $xml .= $url('/' . $slug . '/', null, 'monthly', '0.4');
    }

    return $xml . '</urlset>' . "\n";
}
