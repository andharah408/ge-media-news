// Fungsi serverless Vercel: satu handler untuk seluruh rute.
import { handleRequest } from '../app.js';

export const config = { runtime: 'nodejs' };

export default async function handler(req, res) {
  try {
    await handleRequest(req, res, 3000);
  } catch (err) {
    console.error('Kesalahan saat menangani permintaan:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(
        '<!doctype html><meta charset="utf-8"><title>Kesalahan</title>' +
          '<p>Terjadi kesalahan pada server demo.</p><p><a href="/">Kembali ke beranda</a></p>',
      );
      return;
    }
    res.end();
  }
}