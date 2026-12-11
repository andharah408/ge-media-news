// Deteksi ketersediaan gambar.
// Lokal: cek filesystem. Serverless (Vercel): pakai manifest yang dibuat saat build,
// karena folder public tidak disertakan dalam bundel fungsi.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RUNTIME_TMP_UPLOADS = process.env.VERCEL === '1' ? path.join(os.tmpdir(), 'ge-media', 'uploads') : '';

// Folder aplikasi dihitung dari lokasi modul, bukan process.cwd(): pada shared
// hosting (Passenger/cPanel) cwd sering berbeda dari folder aplikasi.
const APP_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(APP_ROOT, 'public');
let manifest = null;

function loadManifest() {
  if (manifest) return manifest;
  const candidates = [
    path.join(APP_ROOT, 'dist', 'data', 'uploads-manifest.json'),
    path.join(APP_ROOT, 'data', 'uploads-manifest.json'),
    path.join(process.cwd(), 'dist', 'data', 'uploads-manifest.json'),
    path.join(process.cwd(), 'data', 'uploads-manifest.json'),
  ];
  for (const file of candidates) {
    try {
      if (fs.existsSync(file)) {
        manifest = new Set(JSON.parse(fs.readFileSync(file, 'utf8')));
        return manifest;
      }
    } catch {
      /* lanjut ke kandidat berikutnya */
    }
  }
  manifest = new Set();
  return manifest;
}

/** Apakah berkas gambar benar-benar ada (banyak gambar lama 404 di situs asal). */
export function imgExists(url) {
  if (!url) return false;
  const value = String(url);
  if (!value.startsWith('/uploads/')) return true;
  const rel = value.replace(/^\/uploads\//, '').replace(/\\/g, '/');

  // 1) Filesystem lokal.
  try {
    if (fs.existsSync(path.join(PUBLIC_DIR, 'uploads', rel))) return true;
  } catch {
    /* lanjut */
  }

  // 2) Unggahan baru panel admin di penyimpanan sementara instans (Vercel /tmp).
  if (RUNTIME_TMP_UPLOADS) {
    try {
      if (fs.existsSync(path.join(RUNTIME_TMP_UPLOADS, rel))) return true;
    } catch {
      /* abaikan */
    }
  }

  // 3) Manifest gambar hasil build. Di Vercel folder public tidak ikut dalam bundel
  //    fungsi, jadi manifest inilah sumber kebenaran untuk gambar bawaan.
  return loadManifest().has(rel);
}

/* ------------------------------------------------------------------ */
/* Ukuran gambar: dipakai untuk meta og:image (pratinjau saat dibagikan) */
/* ------------------------------------------------------------------ */

const sizeCache = new Map();
let sizesFile = null;

function loadSizes() {
  if (sizesFile) return sizesFile;
  const candidates = [
    path.join(APP_ROOT, 'dist', 'data', 'uploads-sizes.json'),
    path.join(APP_ROOT, 'data', 'uploads-sizes.json'),
    path.join(process.cwd(), 'dist', 'data', 'uploads-sizes.json'),
    path.join(process.cwd(), 'data', 'uploads-sizes.json'),
  ];
  for (const file of candidates) {
    try {
      if (fs.existsSync(file)) {
        sizesFile = JSON.parse(fs.readFileSync(file, 'utf8'));
        return sizesFile;
      }
    } catch {
      /* lanjut */
    }
  }
  sizesFile = {};
  return sizesFile;
}

/** Baca dimensi dari header berkas (JPEG/PNG/GIF/WebP) tanpa dependensi. */
export function readImageSize(buffer) {
  if (!buffer || buffer.length < 24) return null;

  // PNG: IHDR di offset 16 & 20 (big endian).
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }

  // GIF: lebar & tinggi little endian di offset 6 & 8.
  if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) {
    return { width: buffer.readUInt16LE(6), height: buffer.readUInt16LE(8) };
  }

  // WebP: VP8X (lossy+alpha) atau VP8 (lossy).
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
    const kind = buffer.toString('ascii', 12, 16);
    if (kind === 'VP8X') {
      const width = 1 + buffer.readUIntLE(24, 3);
      const height = 1 + buffer.readUIntLE(27, 3);
      return { width, height };
    }
    if (kind === 'VP8 ') {
      for (let i = 20; i + 9 < buffer.length; i += 1) {
        if (buffer[i] === 0x9d && buffer[i + 1] === 0x01 && buffer[i + 2] === 0x2a) {
          return { width: buffer.readUInt16LE(i + 3) & 0x3fff, height: buffer.readUInt16LE(i + 5) & 0x3fff };
        }
      }
    }
    return null;
  }

  // JPEG: cari penanda SOF (0xC0-0xCF kecuali C4/C8/CC).
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buffer.length) {
      if (buffer[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = buffer[offset + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2;
        continue;
      }
      const length = buffer.readUInt16BE(offset + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { width: buffer.readUInt16BE(offset + 7), height: buffer.readUInt16BE(offset + 5) };
      }
      offset += 2 + length;
    }
  }

  return null;
}

/** Dimensi gambar dari URL /uploads/... (juga URL absolut), null bila tak diketahui. */
export function imageSize(url) {
  if (!url) return null;
  let value = String(url).trim();

  // URL absolut (mis. https://situs.com/uploads/...) → ambil path-nya saja.
  if (!value.startsWith('/uploads/') && !value.startsWith('/img/')) {
    const match = value.match(/^(?:https?:)?\/\/[^/]+(\/(?:uploads|img)\/.*)$/i);
    if (!match) return null;
    value = match[1];
  }

  const isImg = value.startsWith('/img/');
  const rel = value.replace(/^\/(?:uploads|img)\//, '').replace(/\\/g, '/');
  if (sizeCache.has(rel)) return sizeCache.get(rel);

  let result = null;

  // 1) Berkas lokal (public/uploads lebih dulu, lalu build/uploads teroptimasi).
  const roots = isImg
    ? [path.join(PUBLIC_DIR, 'img')]
    : [
        path.join(PUBLIC_DIR, 'uploads'),
        path.join(APP_ROOT, 'build', 'uploads'),
        path.join(process.cwd(), 'build', 'uploads'),
        process.env.VERCEL === '1' ? path.join(os.tmpdir(), 'ge-media', 'uploads') : '',
      ].filter(Boolean);

  for (const root of roots) {
    try {
      const file = path.join(root, rel);
      if (fs.existsSync(file)) {
        const fd = fs.openSync(file, 'r');
        const head = Buffer.alloc(4096);
        const read = fs.readSync(fd, head, 0, head.length, 0);
        fs.closeSync(fd);
        result = readImageSize(head.subarray(0, read));
        if (result) break;
      }
    } catch {
      /* lanjut ke sumber berikutnya */
    }
  }

  // 2) Manifest ukuran hasil build (hanya untuk /uploads/, untuk serverless tanpa folder public).
  if (!result && !isImg) {
    const sizes = loadSizes();
    const entry = sizes[rel];
    if (Array.isArray(entry) && entry.length === 2) {
      result = { width: Number(entry[0]), height: Number(entry[1]) };
    } else if (entry && typeof entry === 'object') {
      result = { width: Number(entry.width), height: Number(entry.height) };
    }
  }

  // 3) Ekstrak dimensi dari nama berkas (mis. abc-1600x1099.jpg) — berguna untuk
  //    gambar hasil unggahan admin yang disimpan ke Blob tanpa manifest build.
  if (!result) {
    const base = rel.replace(/^.*\//, '');
    const m = base.match(/-(\d+)x(\d+)\.[a-z0-9]+$/i);
    if (m) result = { width: Number(m[1]), height: Number(m[2]) };
  }

  sizeCache.set(rel, result);
  return result;
}

/** Jenis MIME gambar dari ekstensi URL. */
export function imageMime(url) {
  const ext = String(url || '').toLowerCase().replace(/[?#].*$/, '').split('.').pop();
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'jpeg' || ext === 'jpg') return 'image/jpeg';
  return '';
}
