<?php
/**
 * Query artikel: daftar, pencarian, kategori, populer, terkait.
 */

require_once __DIR__ . '/db.php';

const GE_POST_SELECT = 'SELECT p.*, c.name AS category_name, c.slug AS category_slug
                        FROM posts p LEFT JOIN categories c ON c.id = p.category_id';

/** Daftar artikel dengan filter & paginasi. */
function list_posts(array $options = []): array {
    $page = max(1, (int)($options['page'] ?? 1));
    $per = max(1, (int)($options['per'] ?? 10));
    $status = $options['status'] ?? 'publish';

    $where = [];
    $params = [];

    if ($status !== null && $status !== '') {
        $where[] = 'p.status = ?';
        $params[] = $status;
    }

    $catIds = [];
    foreach ((array)($options['categoryIds'] ?? []) as $id) $catIds[] = to_int($id);
    if (isset($options['categoryId'])) $catIds[] = to_int($options['categoryId']);
    $catIds = array_values(array_filter($catIds, static fn($n) => $n > 0));
    if ($catIds) {
        $where[] = 'p.category_id IN (' . implode(',', array_fill(0, count($catIds), '?')) . ')';
        foreach ($catIds as $id) $params[] = $id;
    }

    $search = trim((string)($options['search'] ?? ''));
    if ($search !== '') {
        $where[] = '(p.title LIKE ? OR p.content LIKE ? OR p.excerpt LIKE ?)';
        $term = '%' . $search . '%';
        $params[] = $term;
        $params[] = $term;
        $params[] = $term;
    }

    if (isset($options['excludeId']) && $options['excludeId'] !== null && $options['excludeId'] !== '') {
        $where[] = 'p.id <> ?';
        $params[] = to_int($options['excludeId']);
    }

    $clause = $where ? 'WHERE ' . implode(' AND ', $where) : '';
    $order = (string)($options['orderBy'] ?? 'p.published_at DESC');
    if (!preg_match('/^[a-z_.]+( (ASC|DESC))?(, [a-z_.]+( (ASC|DESC))?)*$/i', $order)) {
        $order = 'p.published_at DESC';
    }

    $total = (int)(scalar('SELECT COUNT(*) FROM posts p ' . $clause, $params) ?? 0);
    $pager = paginate($total, $page, $per);

    $rows = all(
        GE_POST_SELECT . ' ' . $clause . ' ORDER BY ' . $order . ' LIMIT ' . $pager['per'] . ' OFFSET ' . $pager['offset'],
        $params
    );
    return ['rows' => $rows] + $pager;
}

function post_by_slug(string $slug): ?array {
    return one(
        GE_POST_SELECT . " WHERE p.slug = ? AND p.status = 'publish'",
        [$slug]
    );
}

function post_by_id($id): ?array {
    return one(GE_POST_SELECT . ' WHERE p.id = ?', [to_int($id)]);
}

/** Catat satu kunjungan (kegagalan tidak boleh memutus halaman). */
function add_view($id): void {
    try {
        q('UPDATE posts SET views = views + 1 WHERE id = ?', [to_int($id)]);
    } catch (Throwable $e) {
        /* abaikan */
    }
}

function latest_posts(int $limit = 10): array {
    return all(
        GE_POST_SELECT . " WHERE p.status = 'publish' ORDER BY p.published_at DESC LIMIT " . max(1, $limit)
    );
}

function popular_posts(int $limit = 8): array {
    return all(
        GE_POST_SELECT . " WHERE p.status = 'publish' ORDER BY p.views DESC, p.published_at DESC LIMIT " . max(1, $limit)
    );
}

function related_posts($postId, $categoryId, int $limit = 6): array {
    return all(
        GE_POST_SELECT . " WHERE p.status = 'publish' AND p.id <> ? AND p.category_id = ?
         ORDER BY p.published_at DESC LIMIT " . max(1, $limit),
        [to_int($postId), to_int($categoryId)]
    );
}

function category_posts($categoryId, int $limit = 5): array {
    return all(
        GE_POST_SELECT . " WHERE p.status = 'publish' AND p.category_id = ?
         ORDER BY p.published_at DESC LIMIT " . max(1, $limit),
        [to_int($categoryId)]
    );
}

/** Artikel sebelum & sesudah (navigasi). */
function adjacent_posts(array $post): array {
    $when = $post['published_at'];
    $prev = one(
        "SELECT title, slug FROM posts WHERE status = 'publish' AND published_at < ?
          ORDER BY published_at DESC LIMIT 1",
        [$when]
    );
    $next = one(
        "SELECT title, slug FROM posts WHERE status = 'publish' AND published_at > ?
          ORDER BY published_at ASC LIMIT 1",
        [$when]
    );
    return ['prev' => $prev, 'next' => $next];
}
