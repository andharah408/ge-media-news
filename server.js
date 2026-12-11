// Titik masuk aplikasi GE Media News (server lokal).
import http from 'node:http';
import { handleRequest } from './app.js';

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';

const server = http.createServer((req, res) => {
  handleRequest(req, res, PORT).catch((err) => {
    console.error('Gagal menangani permintaan:', err);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    res.end('Terjadi kesalahan pada server.');
  });
});

server.listen(PORT, HOST, () => {
  console.log('GE Media News berjalan di http://' + HOST + ':' + PORT);
});
