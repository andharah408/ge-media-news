// Utilitas HTTP: body parser, cookie, response JSON/HTML, static file.
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { h } from './util.js';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

export function mimeFor(file) {
  return MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
}

export function send(res, status, body, headers = {}) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body), 'utf8');
  res.writeHead(status, {
    'Content-Length': buf.length,
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(buf);
}

export function html(res, status, bodyEP) {
  send(res, status, bodyEP, { 'Content-Type': 'text/html; charset=utf-8' });
}

export function json(res, status, data) {
  send(res, status, JSON.stringify(data), { 'Content-Type': 'application/json; charset=utf-8' });
}

export function redirect(res, location, status = 302) {
  res.writeHead(status, { Location: location });
  res.end();
}

export async function readBody(req, limit = 5 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('Body terlalu besar'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export async function readForm(req) {
  const raw = await readBody(req);
  const out = {};
  new URLSearchParams(raw).forEach((value, key) => {
    out[key] = value;
  });
  return out;
}

export async function readJson(req) {
  const raw = await readBody(req);
  if (!raw) return {};
  return JSON.parse(raw);
}

/** Sajikan file statis dari public/ dengan proteksi path traversal. */
export function serveStatic(req, res, rootDir, pathname) {
  const decoded = decodeURIComponent(pathname);
  const rel = path.posix.normalize(decoded).replace(/^(\.\.[/\\])+/, '');
  const file = path.join(rootDir, rel);
  const rootWithSep = rootDir.endsWith(path.sep) ? rootDir : rootDir + path.sep;
  if (!file.startsWith(rootWithSep)) {
    send(res, 403, 'Forbidden');
    return true;
  }

  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return false;
  }
  if (!stat.isFile()) return false;

  const ext = path.extname(file).toLowerCase();
  const immutable = decoded.startsWith('/uploads/') || decoded.startsWith('/img/');
  const etag = 'W/"' + stat.size + '-' + Math.floor(stat.mtimeMs) + '"';
  const cache = immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=3600';

  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, { ETag: etag, 'Cache-Control': cache });
    res.end();
    return true;
  }

  res.writeHead(200, {
    'Content-Type': mimeFor(file),
    'Content-Length': stat.size,
    'Cache-Control': cache,
    ETag: etag,
  });
  // Di serverless, objek respons bukan stream Node sehingga pipe() tidak tersedia.
  if (typeof res.pipe === 'function') {
    fs.createReadStream(file).pipe(res);
  } else {
    res.end(fs.readFileSync(file));
  }
  return true;
}

export function notFound(res) {
  html(
    res,
    404,
    '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>404 - Halaman tidak ditemukan</title>' +
      '<link rel="stylesheet" href="/css/app.css"></head><body style="padding:40px;text-align:center">' +
      '<h1>404</h1><p>Halaman yang Anda cari tidak ditemukan.</p><p><a href="/">&laquo; Kembali ke beranda</a></p></body></html>',
  );
}

export function escapeAttr(value) {
  return h(value);
}

/** Parser multipart/form-data tanpa dependensi.
 * Mengembalikan { fields: {nama: nilai}, files: [{name, filename, contentType, data}] }. */
export async function readMultipart(req, limit = 20 * 1024 * 1024) {
  const contentType = String(req.headers['content-type'] || '');
  const match = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
  if (!match) throw new Error('Content-Type multipart tidak valid');

  const boundary = Buffer.from('--' + (match[1] || match[2]).trim());
  const chunks = [];
  let size = 0;
  await new Promise((resolve, reject) => {
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('Unggahan terlalu besar (maksimal ' + Math.round(limit / 1048576) + ' MB)'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', resolve);
    req.on('error', reject);
  });

  const body = Buffer.concat(chunks);
  const fields = {};
  const files = [];

  // Cari bagian-bagian antara pembatas boundary.
  let pos = body.indexOf(boundary);
  while (pos !== -1) {
    const next = body.indexOf(boundary, pos + boundary.length);
    if (next === -1) break;
    const part = body.subarray(pos + boundary.length + 2, next - 2); // +2 CRLF, -2 CRLF sebelum boundary
    const headerEnd = part.indexOf(String.fromCharCode(13,10,13,10));
    if (headerEnd > 0) {
      const headerBlock = part.subarray(0, headerEnd).toString('utf8');
      const data = part.subarray(headerEnd + 4);
      const nameMatch = headerBlock.match(/name="([^"]*)"/i);
      const fileMatch = headerBlock.match(/filename="([^"]*)"/i);
      const typeMatch = headerBlock.match(/content-type:\s*([^\r\n]+)/i);
      const name = nameMatch ? nameMatch[1] : '';
      if (fileMatch && fileMatch[1]) {
        files.push({
          name,
          filename: fileMatch[1],
          contentType: typeMatch ? typeMatch[1].trim() : 'application/octet-stream',
          data,
        });
      } else if (name) {
        fields[name] = data.toString('utf8');
      }
    }
    pos = next;
  }

  return { fields, files };
}

/** Ekstensi aman dari nama berkas unggahan. */
export function safeExtension(filename, contentType) {
  const ext = path.extname(String(filename || '')).toLowerCase();
  const allowed = {
    '.jpg': '.jpg',
    '.jpeg': '.jpg',
    '.png': '.png',
    '.webp': '.webp',
    '.gif': '.gif',
  };
  if (allowed[ext]) return allowed[ext];
  const byType = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif',
  };
  return byType[String(contentType || '').toLowerCase()] || '';
}

/** Simpan berkas unggahan ke uploads/<tahun>/<bulan>/ dengan nama acak. */
export function saveUpload(data, extension, uploadRoot) {
  const now = new Date();
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const dir = path.join(uploadRoot, year, month);
  fs.mkdirSync(dir, { recursive: true });
  const name = crypto.randomBytes(10).toString('hex') + (extension || '.jpg');
  fs.writeFileSync(path.join(dir, name), data);
  return '/uploads/' + year + '/' + month + '/' + name;
}
