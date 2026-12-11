// Lapisan database: SQLite bawaan Node (node:sqlite), tanpa dependency eksternal.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
/** Cari berkas database di beberapa lokasi yang mungkin (lokal maupun bundel serverless). */
function resolveDbFile() {
  if (process.env.GE_DB) return process.env.GE_DB;
  const candidates = [
    path.join(DATA_DIR, 'gemedianews.db'),
    path.join(ROOT, 'dist', 'data', 'gemedianews.db'),
    path.join(process.cwd(), 'dist', 'data', 'gemedianews.db'),
    path.join(process.cwd(), 'data', 'gemedianews.db'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return candidates[0];
}

let DB_FILE = resolveDbFile();

// Serverless (Vercel): filesystem proyek read-only, tetapi /tmp dapat ditulis.
// Database disalin ke /tmp saat instans dingin, lalu dibuka secara writable supaya
// panel admin & unggahan gambar berfungsi di demo. Data bertahan selama instans hidup.
const VERCEL_RUNTIME = process.env.VERCEL === '1';
export const RUNTIME_TMP_DATA = VERCEL_RUNTIME ? path.join(os.tmpdir(), 'ge-media') : '';

// Penyimpanan tahan-lama di Vercel: berkas database disimpan di Vercel Blob (akses
// privat, hanya bisa dibaca dengan token), sehingga artikel yang dibuat lewat panel
// admin tidak hilang saat instans berganti atau situs di-deploy ulang. Tanpa token
// Blob, database hanya bertahan selama instans hidup.
const BLOB_TOKEN = process.env.BLOB_DB_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN || '';
const BLOB_DB_PATH = 'data/gemedianews.sqlite';

if (VERCEL_RUNTIME) {
  try {
    fs.mkdirSync(RUNTIME_TMP_DATA, { recursive: true });
    const target = path.join(RUNTIME_TMP_DATA, 'db.sqlite');
    if (!fs.existsSync(target)) {
      let restored = false;
      if (BLOB_TOKEN) {
        try {
          const { get } = await import('@vercel/blob');
          const result = await get(BLOB_DB_PATH, { access: 'private', token: BLOB_TOKEN, useCache: false });
          if (result) {
            const chunks = [];
            for await (const chunk of result.stream) chunks.push(Buffer.from(chunk));
            fs.writeFileSync(target, Buffer.concat(chunks));
            restored = true;
            console.log('Database dipulihkan dari penyimpanan Blob.');
          }
        } catch (err) {
          console.warn('Gagal memulihkan database dari Blob: ' + err.message);
        }
      }
      if (!restored) {
        fs.copyFileSync(DB_FILE, target);
        console.log('Database disalin dari bundel (belum ada simpanan Blob).');
      }
    }
    DB_FILE = target;
  } catch (err) {
    console.warn('Gagal menyiapkan /tmp, memakai mode read-only: ' + err.message);
  }
}

// Read-only hanya bila dipaksa lewat env DAN bukan di Vercel (yang memakai /tmp).
const READ_ONLY_FS = process.env.GE_READONLY === '1' && !VERCEL_RUNTIME;

if (!READ_ONLY_FS) {
  try {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  } catch {
    /* diabaikan: direktori sudah ada atau tidak bisa dibuat */
  }
}

/**
 * Simpan database ke Vercel Blob supaya tahan deploy & berganti instans.
 * Dipanggil setelah panel admin mengubah data. Tanpa token Blob: tidak melakukan apa-apa.
 */
// Unggahan dijalankan berurutan: setiap penulisan mendapat snapshot terbaru,
// dan tidak ada dua unggahan yang saling menimpa.
let chain = Promise.resolve(false);
export function persistDb() {
  if (!VERCEL_RUNTIME || READ_ONLY_FS || !BLOB_TOKEN) return Promise.resolve(false);
  chain = chain.then(uploadSnapshot, uploadSnapshot);
  return chain;
}
async function uploadSnapshot() {
  {
    const snapshot = path.join(RUNTIME_TMP_DATA || os.tmpdir(), 'db-snapshot-' + Date.now() + '.sqlite');
    try {
      // Database berjalan dalam mode WAL: tulisan terbaru belum tentu ada di berkas utama.
      // VACUUM INTO membuat salinan utuh dan konsisten (termasuk isi WAL) dalam satu langkah.
      try {
        fs.unlinkSync(snapshot);
      } catch {
        /* abaikan: belum ada snapshot sebelumnya */
      }
      db.exec("VACUUM INTO '" + snapshot.replace(/\\/g, '/').replace(/'/g, "''") + "'");
      const data = fs.readFileSync(snapshot);
      const { put } = await import('@vercel/blob');
      await put(BLOB_DB_PATH, data, {
        // Privat: hanya bisa dibaca dengan token — database berisi hash sandi admin.
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: true,
        token: BLOB_TOKEN,
        contentType: 'application/vnd.sqlite3',
        // Cache CDN minimal 1 menit; pemulihan selalu memakai useCache:false.
        cacheControlMaxAge: 60,
      });
      console.log('Database tersimpan ke Blob (' + Math.round(data.length / 1024) + ' KB).');
      return true;
    } catch (err) {
      console.warn('Gagal menyimpan database ke Blob: ' + (err && err.message));
      return false;
    } finally {
      try {
        fs.unlinkSync(snapshot);
      } catch {
        /* abaikan */
      }
    }
  }
}

export const db = new DatabaseSync(DB_FILE, { readOnly: READ_ONLY_FS });
export const ROOT_DIR = ROOT;
export const DB_PATH = DB_FILE;
export const IS_READ_ONLY = READ_ONLY_FS;

if (!READ_ONLY_FS) {
  db.exec('PRAGMA journal_mode = WAL;');
}
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE,
  display_name  TEXT NOT NULL DEFAULT '',
  email         TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'admin',
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS categories (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  slug        TEXT NOT NULL UNIQUE,
  parent_id   INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS posts (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  title        TEXT NOT NULL,
  slug         TEXT NOT NULL UNIQUE,
  excerpt      TEXT NOT NULL DEFAULT '',
  content      TEXT NOT NULL DEFAULT '',
  image        TEXT NOT NULL DEFAULT '',
  image_alt    TEXT NOT NULL DEFAULT '',
  category_id  INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  author_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  author_name  TEXT NOT NULL DEFAULT '',
  status       TEXT NOT NULL DEFAULT 'draft',
  featured     INTEGER NOT NULL DEFAULT 0,
  views        INTEGER NOT NULL DEFAULT 0,
  published_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now')),
  legacy_id    TEXT
);


CREATE TABLE IF NOT EXISTS pages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      TEXT NOT NULL,
  slug       TEXT NOT NULL UNIQUE,
  content    TEXT NOT NULL DEFAULT '',
  status     TEXT NOT NULL DEFAULT 'publish',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_posts_published ON posts(status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_category  ON posts(category_id, status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_views     ON posts(views DESC);
`);

// Migrasi ringan: pastikan kolom baru ada pada database lama.
function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    console.log(`Migrasi: kolom ${table}.${column} ditambahkan.`);
  }
}

if (!READ_ONLY_FS) {
  ensureColumn('posts', 'legacy_id', 'TEXT');
  db.exec(`
CREATE UNIQUE INDEX IF NOT EXISTS idx_posts_legacy ON posts(legacy_id) WHERE legacy_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_posts_slug ON posts(slug);
`);
}

export default db;
