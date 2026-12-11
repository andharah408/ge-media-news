// Autentikasi admin: hash password scrypt + sesi cookie di tabel sessions.
import crypto from 'node:crypto';
import db, { IS_READ_ONLY } from './db.js';

const COOKIE_NAME = 'ge_session';
const SESSION_DAYS = 14;

export function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(plain), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(plain, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  try {
    const test = crypto.scryptSync(String(plain), salt, 64);
    return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), test);
  } catch {
    return false;
  }
}

// Demo read-only (mis. Vercel): sesi disimpan di memori proses karena database tidak bisa ditulis.
const memorySessions = new Map();

export function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString();
  if (IS_READ_ONLY) {
    memorySessions.set(token, { user_id: Number(userId), expires_at: expires });
    return { token, expires };
  }
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)')
    .run(token, userId, expires);
  return { token, expires };
}

export function destroySession(token) {
  if (!token) return;
  if (IS_READ_ONLY) {
    memorySessions.delete(token);
    return;
  }
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function parseCookies(header) {
  const out = {};
  String(header || '')
    .split(';')
    .forEach((part) => {
      const idx = part.indexOf('=');
      if (idx < 0) return;
      const key = part.slice(0, idx).trim();
      if (!key) return;
      out[key] = decodeURIComponent(part.slice(idx + 1).trim());
    });
  return out;
}

export function userFromRequest(req) {
  const token = parseCookies(req.headers?.cookie)[COOKIE_NAME];
  if (!token) return null;
  if (IS_READ_ONLY) {
    const session = memorySessions.get(token);
    if (!session || new Date(session.expires_at).getTime() < Date.now()) return null;
    const user = db
      .prepare('SELECT id, username, display_name, email, role FROM users WHERE id = ?')
      .get(session.user_id);
    return user ? { ...user, token } : null;
  }
  const row = db
    .prepare(
      `SELECT s.token, s.expires_at, u.id, u.username, u.display_name, u.email, u.role
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`,
    )
    .get(token);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    destroySession(token);
    return null;
  }
  return { ...row, token };
}

export function sessionCookie(token, expires, secure = false) {
  const maxAge = Math.max(0, Math.floor((new Date(expires).getTime() - Date.now()) / 1000));
  const bits = [
    `${COOKIE_NAME}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (secure) bits.push('Secure');
  return bits.join('; ');
}

export function clearCookie() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export const COOKIE = COOKIE_NAME;
