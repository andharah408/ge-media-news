#!/usr/bin/env node
/**
 * Membuat deploy/ge-media-php-app.zip dari folder php/.
 *
 * Yang disertakan: kode, aset tema, data/gemedianews.db (sumber impor), sql, tools.
 * Yang dikecualikan: config.php (rahasia), setup.lock, dan uploads/ (546 MB —
 * gambar dikirim terpisah sebagai ge-media-images-*.zip).
 *
 * Memakai 7-Zip bila tersedia, kalau tidak memakai Compress-Archive (PowerShell).
 */

import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const root = resolve(import.meta.dirname, '..');
const src = join(root, 'php');
const outDir = join(root, 'deploy');
const outFile = join(outDir, 'ge-media-php-app.zip');

if (!existsSync(src)) {
  console.error('Folder php/ tidak ditemukan.');
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });
if (existsSync(outFile)) rmSync(outFile);

const SEVEN_ZIP = [
  'C:/Program Files/7-Zip/7z.exe',
  'C:/Program Files (x86)/7-Zip/7z.exe',
].find((p) => existsSync(p));

const excludes = [
  '-xr!uploads', '-xr!config.php', '-x!setup.lock',
  '-x!probe.txt', '-x!err.log', '-xr!node_modules',
  '-x!router-dev.php', '-x!probe.php',
];

if (SEVEN_ZIP) {
  execFileSync(SEVEN_ZIP, ['a', '-tzip', '-mx=9', outFile, '.', ...excludes], {
    cwd: src,
    stdio: 'inherit',
  });
  // Folder uploads tetap ada (kosong) agar unggahan pertama berhasil.
  const keep = join(src, 'uploads', '.gitkeep');
  mkdirSync(join(src, 'uploads'), { recursive: true });
  if (!existsSync(keep)) writeFileSync(keep, '');
  execFileSync(SEVEN_ZIP, ['a', '-tzip', '-mx=9', outFile, 'uploads/.gitkeep'], {
    cwd: src,
    stdio: 'inherit',
  });
} else {
  // PowerShell: salin dulu tanpa berkas rahasia, lalu arsipkan.
  const staging = join(outDir, '.php-stage');
  rmSync(staging, { recursive: true, force: true });
  execFileSync('robocopy', [
    src, staging, '/E', '/NFL', '/NDL', '/NJH', '/NJS', '/NP',
    '/XD', 'uploads', 'node_modules', '/XF', 'config.php', 'setup.lock', 'probe.txt', 'err.log',
  ], { stdio: 'ignore' });
  execFileSync('powershell', ['-NoProfile', '-Command',
    `Compress-Archive -Path '${staging}\\*' -DestinationPath '${outFile}' -Force`], { stdio: 'inherit' });
  writeFileSync(join(staging, '.gitkeep'), '');
  rmSync(staging, { recursive: true, force: true });
}

const size = statSync(outFile).size;
console.log(`deploy/ge-media-php-app.zip  ${(size / 1024 / 1024).toFixed(2)} MB`);
