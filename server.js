// Titik masuk aplikasi GE Media News (server lokal & hosting Node.js).
//
// Catatan untuk hosting (cPanel/Passenger, Docker, Railway, Render, Fly):
// proxy meneruskan permintaan ke PORT yang diberikan lewat variabel lingkungan.
// Bila HOST tidak diisi, server mendengarkan di semua antarmuka (0.0.0.0) supaya
// proxy tidak mendapat "502 Bad Gateway" karena koneksi ditolak.
import http from 'node:http';
import os from 'node:os';

const PORT = Number(process.env.PORT) || 3000;

// 127.0.0.1 hanya bisa dijangkau dari mesin yang sama. Banyak panel hosting
// menjalankan aplikasi di container/proses terpisah, sehingga wajib 0.0.0.0.
// Bisa dipaksa lewat HOST=127.0.0.1 bila memang diinginkan.
const HOST = process.env.HOST || '0.0.0.0';

/* ------------------------- penjaga proses ------------------------- */

// Tanpa ini, satu kesalahan tak tertangani mematikan proses dan proxy
// langsung melaporkan 502. Kesalahan dicatat, proses tetap hidup.
process.on('uncaughtException', (err) => {
  console.error('Kesalahan tak tertangani:', err && err.stack ? err.stack : err);
});
process.on('unhandledRejection', (reason) => {
  console.error('Promise ditolak tanpa penangan:', reason && reason.stack ? reason.stack : reason);
});

/* ------------------------ versi Node cukup? ----------------------- */

/** Node 22.5+ wajib karena aplikasi memakai modul bawaan node:sqlite. */
const [major, minor] = process.versions.node.split('.').map(Number);
const NODE_OK = major > 22 || (major === 22 && minor >= 5);

/** Halaman penjelas bila aplikasi tidak bisa dijalankan. */
function fallbackServer(reason) {
  const server = http.createServer((req, res) => {
    res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(
      '<!doctype html><html lang="id"><head><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width,initial-scale=1">' +
        '<title>Server belum siap</title><style>' +
        'body{font-family:system-ui,"Segoe UI",sans-serif;background:#0b1220;color:#e6edf7;' +
        'margin:0;display:grid;place-items:center;min-height:100vh;padding:24px}' +
        'div{max-width:640px;background:#111c30;border:1px solid #22304a;border-radius:14px;padding:26px 28px}' +
        'h1{font-size:19px;margin:0 0 10px;color:#f87171}p{line-height:1.65;font-size:14.5px;color:#c7d6e8}' +
        'code{background:#0b1220;padding:1px 6px;border-radius:5px;color:#93c5fd}</style></head><body><div>' +
        '<h1>Aplikasi tidak bisa dijalankan</h1><p>' + reason + '</p>' +
        '<p>Versi Node saat ini: <code>' + process.version + '</code> (dibutuhkan 22.5 atau lebih baru).</p>' +
        '</div></body></html>',
    );
  });
  server.listen(PORT, HOST, () => {
    console.log('Mode penjelas aktif di http://' + HOST + ':' + PORT + ' — ' + reason.replace(/<[^>]*>/g, ''));
  });
}

if (!NODE_OK) {
  fallbackServer(
    'Hosting menjalankan Node versi lama. Aplikasi ini memakai modul bawaan <code>node:sqlite</code> ' +
      'yang baru tersedia sejak Node 22.5, sehingga proses berhenti dan proxy menampilkan ' +
      '<b>502 Bad Gateway</b>. Naikkan versi Node lewat panel hosting ' +
      '(cPanel: <b>Setup Node.js App &rarr; Node.js version</b>) ke 22 atau lebih baru.',
  );
} else {
  startApp();
}

async function startApp() {
  let handleRequest;
  try {
    ({ handleRequest } = await import('./app.js'));
  } catch (err) {
    console.error('Gagal memuat aplikasi:', err && err.stack ? err.stack : err);
    fallbackServer(
      'Aplikasi gagal dimuat: <code>' +
        String((err && err.message) || err).replace(/[<>&]/g, '') +
        '</code>. Periksa <code>data/gemedianews.db</code> dan izin folder <code>data</code>.',
    );
    return;
  }

  const server = http.createServer((req, res) => {
    handleRequest(req, res, PORT).catch((err) => {
      console.error('Gagal menangani permintaan:', err && err.stack ? err.stack : err);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      }
      res.end('Terjadi kesalahan pada server.');
    });
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error('PORT ' + PORT + ' sudah dipakai proses lain. Hentikan proses lama atau ganti PORT.');
    } else if (err.code === 'EACCES') {
      console.error('Tidak punya izin memakai PORT ' + PORT + '. Gunakan port di atas 1024.');
    } else {
      console.error('Server gagal berjalan:', err && err.message);
    }
    process.exit(1);
  });

  server.listen(PORT, HOST, () => {
    const addr = server.address();
    const shown = addr && typeof addr === 'object' ? addr.address + ':' + addr.port : HOST + ':' + PORT;
    console.log('GE Media News berjalan di http://' + shown + ' (node ' + process.version + ')');

    // Ringkasan saat start: memudahkan melihat penyebab bila proxy melaporkan 502.
    console.log('  PID       : ' + process.pid);
    console.log('  Folder    : ' + process.cwd());
    console.log('  PORT env  : ' + (process.env.PORT || '(tidak diisi, pakai 3000)'));
    console.log('  HOST env  : ' + (process.env.HOST || '(tidak diisi, pakai 0.0.0.0)'));
    console.log('  Platform  : ' + (process.env.VERCEL === '1' ? 'Vercel' : os.platform() + ' ' + os.arch()));
  });

  // Tutup dengan rapi supaya port cepat bebas saat restart (mencegah
  // EADDRINUSE setelah deploy ulang, yang juga berujung 502).
  // iisnode di SmarterASP mengirim SIGINT/SIGTERM setiap kali proses didaur ulang.
  // Bila koneksi keep-alive dibiarkan terbuka, server.close() menunggu selamanya:
  // proses lama menahan port/pipe dan proxy IIS melaporkan 502. Karena itu semua
  // koneksi dipaksa berakhir setelah tenggang singkat.
  let stopping = false;
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGQUIT']) {
    process.on(signal, () => {
      if (stopping) return;
      stopping = true;
      console.log('Menerima ' + signal + ', menutup server...');

      const force = setTimeout(() => process.exit(0), 3000);
      force.unref();

      server.close(() => process.exit(0));
      // Akhiri koneksi yang masih menggantung (keep-alive) agar close() selesai.
      if (typeof server.closeAllConnections === 'function') {
        server.closeAllConnections();
      } else if (typeof server.closeIdleConnections === 'function') {
        server.closeIdleConnections();
      }
    });
  }
}
