// Ubah kata sandi pengguna lewat terminal.
// Cara pakai: node scripts/set-password.mjs <username> <kata-sandi-baru>
import fs from 'node:fs';
import path from 'node:path';
import db from '../lib/db.js';
import { hashPassword } from '../lib/auth.js';

const [username, password] = process.argv.slice(2);

if (!username || !password) {
  console.log('Cara pakai: node scripts/set-password.mjs <username> <kata-sandi-baru>');
  process.exit(1);
}

if (password.length < 8) {
  console.log('Kata sandi minimal 8 karakter.');
  process.exit(1);
}

const user = db.prepare('SELECT id, display_name, role FROM users WHERE username = ?').get(username);
if (!user) {
  console.log('Pengguna tidak ditemukan: ' + username);
  const all = db.prepare('SELECT username FROM users ORDER BY id').all();
  if (all.length) console.log('Pengguna yang ada: ' + all.map((u) => u.username).join(', '));
  process.exit(1);
}

db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(password), user.id);
db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);

console.log('Kata sandi diperbarui untuk ' + username + '. Semua sesi lamanya dicabut.');
