// Penangan permintaan aplikasi, dipakai bersama oleh server lokal dan fungsi serverless.
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getSettings } from './lib/data.js';
import { persistDb } from './lib/db.js';
import { send, serveStatic, notFound } from './lib/http.js';
import { feedXml, sitemapXml } from './lib/feeds.js';
import { adminRoutes } from './lib/admin.js';
import { handlePublic } from './lib/site.js';
import { setBase } from './lib/base.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PUBLIC_DIR = path.join(__dirname, 'public');
export const VERCEL_RUNTIME = process.env.VERCEL === '1';
export const TMP_UPLOAD_DIR = VERCEL_RUNTIME ? path.join(os.tmpdir(), 'ge-media', 'uploads') : '';

/** Basis URL untuk feed, sitemap, dan canonical. */
export function resolveBase(req, port) {
  if (process.env.GE_BASE_URL) return String(process.env.GE_BASE_URL).replace(/\/+$/, '');

  // Domain yang benar-benar dipakai pengunjung (menghormati proxy Vercel/nginx/cPanel).
  const headers = (req && req.headers) || {};
  const forwarded = String(headers['x-forwarded-host'] || headers['x-original-host'] || '').split(',')[0].trim();
  const host = forwarded || String(headers.host || '').trim();
  if (host) {
    // Deteksi HTTPS: banyak panel (Passenger/CyberPanel) hanya meneruskan
    // X-Forwarded-Ssl atau X-Forwarded-Port tanpa X-Forwarded-Proto.
    // Tanpa ini, og:image menjadi http:// padahal situs https → WhatsApp,
    // Telegram, dan X menolak memuat gambar (mixed content).
    const protoHint =
      String(headers['x-forwarded-proto'] || '').split(',')[0].trim() ||
      (String(headers['x-forwarded-ssl'] || '').toLowerCase() === 'on' ? 'https' : '') ||
      (String(headers['x-arr-ssl'] || '').length > 0 ? 'https' : '');
    const portHint = Number(headers['x-forwarded-port'] || 0);
    const isLocal = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:|$)/i.test(host);
    const proto =
      protoHint ||
      (portHint === 443 || portHint === 8443 ? 'https' : '') ||
      // Hint kedua: beberapa panel menambahkan header ini.
      (String(headers['x-forwarded-protocol'] || '').toLowerCase().includes('https') ? 'https' : '') ||
      // Bila ragu: domain publik diasumsikan https, alamat lokal tetap http.
      (isLocal ? 'http' : 'https');
    return proto + '://' + host.replace(/\/+$/, '');
  }

  // Tanpa header Host (mis. build/CLI): pakai env deploy lalu pengaturan database.
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return 'https://' + String(process.env.VERCEL_PROJECT_PRODUCTION_URL).replace(/\/+$/, '');
  }
  if (process.env.VERCEL_URL) return 'https://' + String(process.env.VERCEL_URL).replace(/\/+$/, '');
  const settings = getSettings();
  if (settings.base_url) return String(settings.base_url).replace(/\/+$/, '');
  return 'http://localhost:' + port;
}

/**
 * Tangani satu permintaan HTTP. Mengembalikan true bila sudah dijawab.
 */
export async function handleRequest(req, res, port = 3000) {
  const parsed = new URL(req.url, 'http://localhost');
  let pathname;
  try {
    pathname = decodeURIComponent(parsed.pathname);
  } catch {
    pathname = parsed.pathname;
  }
  const route = pathname.replace(/\/+$/, '') || '/';
  const base = resolveBase(req, port);
  setBase(base);

  if (route === '/feed' || route === '/rss') {
    send(res, 200, feedXml(getSettings(), base), { 'Content-Type': 'application/rss+xml; charset=utf-8' });
    return true;
  }
  if (route === '/sitemap.xml') {
    send(res, 200, sitemapXml(base), { 'Content-Type': 'application/xml; charset=utf-8' });
    return true;
  }

  if (route === '/admin' || route.startsWith('/admin/')) {
    const wrote = req.method === 'POST' || req.method === 'DELETE' || req.method === 'PUT';
    let flush = null;
    if (wrote) {
      // Respons ditahan sebentar sampai database tersimpan ke Blob. Di Vercel fungsi
      // dibekukan begitu respons terkirim, sehingga pekerjaan setelahnya tidak pernah
      // selesai — artikel baru akan hilang. Menahan respons membuat unggahan tuntas.
      const end = res.end.bind(res);
      res.end = function (...args) {
        const saved = Promise.race([
          persistDb().catch((err) => {
            console.warn('Penyimpanan database gagal: ' + err.message);
            return false;
          }),
          new Promise((resolve) => setTimeout(() => resolve(false), 15000)),
        ]);
        flush = saved.then(() => end(...args));
        return res;
      };
    }
    await adminRoutes(req, res, route, parsed);
    if (flush) await flush;
    return true;
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    if (handlePublic(pathname, parsed.searchParams, res, port)) return true;
    if (pathname !== '/' && serveStatic(req, res, PUBLIC_DIR, pathname)) return true;
    // Gambar hasil unggahan di serverless disimpan di /tmp/ge-media/uploads.
    if (VERCEL_RUNTIME && pathname.startsWith('/uploads/') && TMP_UPLOAD_DIR) {
      if (serveStatic(req, res, TMP_UPLOAD_DIR, pathname)) return true;
    }
  }

  notFound(res);
  return true;
}
