// Basis URL per permintaan. Disetel oleh app.js agar canonical, feed, dan sitemap
// selalu memakai domain yang sedang diakses pengunjung.
let currentBase = '';

export function setBase(value) {
  currentBase = String(value || '').replace(/\/+$/, '');
}

export function getBase() {
  return currentBase;
}

/** Basis efektif: hasil permintaan, lalu env deploy, lalu pengaturan database. */
export function effectiveBase(settings) {
  if (currentBase) return currentBase;
  const fromEnv =
    process.env.GE_BASE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL : '') ||
    (process.env.VERCEL_URL ? 'https://' + process.env.VERCEL_URL : '');
  const raw = fromEnv || (settings && settings.base_url) || '';
  return String(raw).replace(/\/+$/, '');
}