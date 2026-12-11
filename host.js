// Titik masuk khusus IIS (SmarterASP.NET), dijalankan oleh iisnode.
//
// Bedanya dengan server.js:
//   - iisnode memberi PORT berisi NAMED PIPE (\\.\pipe\...), bukan nomor port.
//     Mendengarkan di 0.0.0.0 seperti server.js TIDAK berlaku di sini.
//   - Modul ini hanya meneruskan PORT/HOST dari iisnode ke server.js apa adanya.
//
// IIS mengarahkan permintaan ke berkas ini lewat web.config.
import http from 'node:http';
import os from 'node:os';

/* --------------------- penjaga proses (wajib di IIS) --------------------- */

// Bila satu permintaan melempar error tak tertangani, proses mati dan iisnode
// menjawab 502 Bad Gateway untuk semua permintaan berikutnya.
process.on('uncaughtException', (err) => {
  console.error('Kesalahan tak tertangani:', err && err.stack ? err.stack : err);
});
process.on('unhandledRejection', (reason) => {
  console.error('Promise ditolak tanpa penangan:', reason && reason.stack ? reason.stack : reason);
});

/* --------------------------- versi Node -------------------------------- */

const [major, minor] = process.versions.node.split('.').map(Number);
const NODE_OK = major > 22 || (major === 22 && minor >= 5);

/** Halaman penjelas di dalam iframe iisnode (devErrorsEnabled). */
const page = (title, detail) =>
  '<!doctype html><html lang="id"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + title + '</title><style>' +
  'body{font-family:system-ui,"Segoe UI",sans-serif;background:#0b1220;color:#e6edf7;margin:0;' +
  'display:grid;place-items:center;min-height:100vh;padding:24px}' +
  'div{max-width:680px;background:#111c30;border:1px solid #22304a;border-radius:14px;padding:26px 28px}' +
  'h1{font-size:19px;margin:0 0 10px;color:#f87171}p{line-height:1.7;font-size:14.5px;color:#c7d6e8}' +
  'code{background:#0b1220;padding:1px 6px;border-radius:5px;color:#93c5fd}' +
  'li{line-height:1.8;color:#c7d6e8}</style></head><body><div>' +
  '<h1>' + title + '</h1>' + detail + '</div></body></html>';

/* ------------------------------ jalankan ------------------------------- */

if (!NODE_OK) {
  const detail = page(
    'Versi Node tidak didukung',
    '<p>Hosting menjalankan <code>' + process.version + '</code>, sedangkan aplikasi ini ' +
      'memakai modul bawaan <code>node:sqlite</code> yang baru ada sejak <b>Node 22.5</b>.</p>' +
      '<p>Perbaikan di SmarterASP.NET:</p><ol>' +
      '<li>Masuk panel <b>Control Panel &rarr; Website &rarr; Node.js</b> (atau <b>Windows Hosting &rarr; Node.js Version</b>).</li>' +
      '<li>Pilih versi <b>Node 22</b> atau lebih baru.</li>' +
      '<li>Klik <b>Apply</b> / <b>Save</b>, lalu <b>Restart</b> website.</li>' +
      '</ol><p>Bila pilihan Node 22 belum ada, hubungi dukungan SmarterASP untuk mengaktifkannya.</p>',
  );

  // Tetap dengarkan PORT dari iisnode supaya halaman penjelas ini yang tampil,
  // bukan 502 Bad Gateway tanpa keterangan.
  const port = process.env.PORT;
  if (port) {
    const srv = http.createServer((req, res) => {
      res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(detail.replace('<!doctype html>', '<!doctype html><!-- ge-node-version -->'));
    });
    srv.on('error', () => process.exit(0));
    srv.listen(port, () => console.log('Mode penjelas: Node ' + process.version + ' terlalu lama.'));
  } else {
    console.error('Node ' + process.version + ' terlalu lama; butuh 22.5+.');
    process.exit(1);
  }
} else {
  startApp();
}

async function startApp() {
  let handleRequest;
  try {
    ({ handleRequest } = await import('./app.js'));
  } catch (err) {
    const message = String((err && err.message) || err);
    console.error('Gagal memuat aplikasi:', err && err.stack ? err.stack : err);
    const port = process.env.PORT;
    if (port) {
      const srv = http.createServer((req, res) => {
        res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(page('Aplikasi gagal dimuat',
          '<p><code>' + message.replace(/[<>&]/g, '') + '</code></p>' +
          '<p>Periksa: berkas <code>data/gemedianews.db</code> ada, dan folder <code>data</code> ' +
          'serta <code>public/uploads</code> punya izin tulis (IIS AppPool\\<b>akun-hosting</b>).</p>'));
      });
      srv.on('error', () => process.exit(1));
      srv.listen(port);
    }
    return;
  }

  // PORT dari iisnode berupa named pipe (\\.\pipe\xxxx). Tanpa PORT, pakai TCP 3000.
  const port = process.env.PORT || 3000;
  const isPipe = typeof port === 'string' && isNaN(Number(port));

  const server = http.createServer((req, res) => {
    handleRequest(req, res, 3000).catch((err) => {
      console.error('Gagal menangani permintaan:', err && err.stack ? err.stack : err);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      }
      res.end('Terjadi kesalahan pada server.');
    });
  });

  server.on('error', (err) => {
    console.error('Server gagal berjalan:', err && err.message);
    process.exit(1);
  });

  server.listen(port, () => {
    console.log('GE Media News berjalan di ' + (isPipe ? 'named pipe iisnode' : 'http://0.0.0.0:' + port));
    console.log('  PID      : ' + process.pid);
    console.log('  Folder   : ' + process.cwd());
    console.log('  Node     : ' + process.version);
    console.log('  iisnode  : ' + (isPipe ? 'ya (Windows/IIS)' : 'tidak'));
    console.log('  Platform : ' + os.platform() + ' ' + os.arch());
  });

  // iisnode mendaur ulang proses (idle timeout / restart). Bila koneksi
  // keep-alive dibiarkan terbuka, server.close() menunggu selamanya dan IIS
  // melaporkan 502. Semua koneksi dipaksa berakhir.
  let stopping = false;
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGQUIT']) {
    process.on(signal, () => {
      if (stopping) return;
      stopping = true;
      console.log('Menerima ' + signal + ', menutup server...');
      const force = setTimeout(() => process.exit(0), 3000);
      force.unref();
      server.close(() => process.exit(0));
      if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    });
  }
}
