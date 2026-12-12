# GE Media News — aplikasi mandiri

Klon situs **gemedianews.com** (WordPress + tema Newkarma) yang berjalan dengan Node.js
tanpa dependensi eksternal. Seluruh data artikel, kategori, dan gambar sudah diimpor dari
situs lama, jadi aplikasi ini bisa dipakai sebagai pengganti langsung.

## Kebutuhan

- **Node.js 22.5 atau lebih baru** (memakai modul bawaan `node:sqlite`).
- Tidak perlu `npm install`, tidak perlu database server, tidak perlu PHP.

## Menjalankan

```bash
npm start
```

Buka <http://127.0.0.1:3000>.

`HOST` bawaan `0.0.0.0` supaya bisa dijangkau dari luar (Docker, cPanel/Passenger,
Railway, Render). Bila diisi `127.0.0.1`, proxy di luar mesin tidak bisa terhubung
dan yang muncul adalah **502 Bad Gateway**.

**Windows / IIS (SmarterASP.NET):** aplikasi dijalankan **iisnode** lewat
`host.js` + `web.config`. Di sana `PORT` berupa named pipe, bukan port TCP, jadi
`server.js` tidak dipakai langsung. Lihat [`deploy/SMARTERASP.md`](deploy/SMARTERASP.md).

## Build (`npm run build`)

Panel hosting seperti **cPanel → Git Version Control**, Hostinger, atau Plesk
menjalankan `npm install` lalu `npm run build` sebelum deploy. Perintah itu sekarang
ada dan sengaja ringan — tidak mengompilasi apa pun, hanya memeriksa:

- versi Node (harus 22.5+),
- berkas wajib (`app.js`, `host.js`, `web.config`, `lib/`, `public/`),
- database `data/gemedianews.db` benar-benar berisi artikel,
- folder `data`, `public/uploads`, `tmp` bisa dibuat.

Keluarannya diawali baris **`BUILD GE MEDIA NEWS`**, sehingga log deploy langsung
menunjukkan bagian mana yang bermasalah. Secara bawaan build tetap selesai walau ada
masalah (agar berkas tetap tersalin); set `BUILD_STRICT=1` bila ingin build gagal keras.

Variabel lingkungan yang didukung:

| Variabel | Arti | Bawaan |
| --- | --- | --- |
| `PORT` | Port HTTP | `3000` |
| `HOST` | Alamat bind | `0.0.0.0` |
| `BUILD_STRICT` | `1` = build gagal keras bila ada masalah | (kosong) |
| `ADMIN_USER` | Username admin saat database pertama kali dibuat | `admin` |
| `ADMIN_PASSWORD` | Password admin saat database pertama kali dibuat | `admin123` |

> Ganti password bawaan sebelum dipakai publik. Password hanya dipakai saat pembuatan
> akun pertama; ubah `ADMIN_PASSWORD` lalu hapus baris pengguna di tabel `users` bila
> ingin mengatur ulang.

## Pratinjau tautan tidak muncul di WhatsApp/Telegram/X

Penyebab paling sering: `og:image` terisi `http://` padahal situs sudah `https://`
(mixed content). WA/TG/X lebih ketat; Facebook/Discord lebih longgar. Perbaikan:

1. Pastikan **Pengaturan → Alamat situs** = `https://domain-anda`.
2. Pasang ulang `ge-media-app.zip` versi terbaru (deteksi HTTPS otomatis diperbaiki).
3. Cek: `node scripts/check-share.mjs https://domain-anda/slug-artikel/`
4. Paksa refresh cache: WhatsApp → kirim ulang dengan `?v=2`;
   Telegram → `@WebpageBot`; Facebook → Sharing Debugger;
   X → Card Validator.

## Memasang ke hosting

Dua panduan, pilih sesuai jenis hosting:

- **Shared hosting / cPanel** → [`deploy/HOSTING-SHARED.md`](deploy/HOSTING-SHARED.md).
  Paket siap unggah lewat File Manager ada di folder `deploy/`:
  `ge-media-app.zip` (±3 MB) dan `ge-media-images-1of3..3of3.zip` (±48 MB per bagian).
- **VPS / server sendiri** → [`deploy/README.md`](deploy/README.md), dengan
  `deploy/gemedianews.service` (systemd) dan `deploy/nginx-gemedianews.conf`.

Periksa kesiapan server dan pratinjau tautan kapan saja dengan:

```bash
node scripts/check-env.mjs                              # Node, database, izin tulis, gambar
node scripts/check-share.mjs https://domain/slug-artikel/  # og:image pratinjau berita
```

Ringkasnya untuk VPS Ubuntu/Debian:

1. Pasang Node.js 22.5+ dan Nginx.
2. rsync proyek ke `/var/www/gemedianews` (buang `node_modules`, `dist`, `tmp`),
   lalu `build/uploads/` (gambar teroptimasi 148 MB) ke `public/uploads/`.
3. Jalankan sebagai layanan systemd, hadapkan ke Nginx, pasang SSL Certbot.
4. Masuk `/admin/` → Pengaturan → isi **Alamat situs** dengan domain `https://`.

Ubah kata sandi admin dari terminal bila perlu:

```bash
npm run passwd -- admin SandiBaru123
```

> Hosting bersama (cPanel) tidak bisa dipakai oleh **versi Node.js** ini karena butuh
> Node 22 dan proses yang menyala terus. Untuk cPanel / shared hosting, pakai
> **versi PHP + MySQL** di folder [`php/`](php/) — lihat [`deploy/PHP-MYSQL-HOSTING.md`](deploy/PHP-MYSQL-HOSTING.md).

## Versi PHP + MySQL (untuk cPanel / shared hosting)

Port lengkap aplikasi ke PHP 8 + MySQL/MariaDB ada di folder [`php/`](php/):

- Sama fitur: beranda, kategori, artikel, pencarian, halaman statis, RSS, sitemap,
  tag `og:image` lengkap, panel admin (3 peran), unggah gambar.
- **Tanpa Node, tanpa container, tanpa proses yang menyala terus** — berkas tersimpan
  permanen di disk, artikel & kata sandi bertahan saat deploy ulang.
- Pasang lewat `setup.php` (buat tabel + admin + impor 2.881 artikel), periksa dengan
  `cek.php`, unggah `deploy/ge-media-php-app.zip` lewat File Manager.

Panduan: [`deploy/PHP-MYSQL-HOSTING.md`](deploy/PHP-MYSQL-HOSTING.md).

## Panel admin

Buka <http://127.0.0.1:3000/admin/>. Fitur:

- **Dasbor** — ringkasan artikel terbit, draf, kategori, dan jumlah dibaca.
- **Artikel** — daftar dengan pencarian, filter status, tambah/edit/hapus, ubah status
  terbit, unggah gambar, dan pengaturan kategori.
- **Kategori** — tambah, ubah, hapus, termasuk kategori bersarang.
- **Halaman** — halaman statis (Tentang Kami, Pedoman Media Siber, Kebijakan Privasi).
- **Pengaturan** — nama situs, tagline, logo, banner, kategori sidebar kiri/kanan,
  jumlah artikel per halaman, dan tautan sosial.

Setiap formulir dilindungi token CSRF dan sesi ber-cookie `HttpOnly`.

## Isi data dari situs lama

```bash
npm run import              # artikel + kategori (tanpa gambar)
npm run import:images       # unduh semua gambar ke public/uploads
npm run seed:pages          # halaman statis
```

Impor bersifat idempoten: artikel yang sudah ada dikenali lewat `legacy_id`, jadi skrip
aman dijalankan berulang kali untuk menyusul artikel baru di situs lama.

Opsi tambahan:

```bash
node --no-warnings scripts/import.js --limit 100 --images
node --no-warnings scripts/import-images.js --concurrency 10
```

## Struktur

```
server.js              titik masuk HTTP
lib/http.js            utilitas HTTP, static file, parser body
lib/site.js            rute publik (beranda, kategori, pencarian, artikel, halaman)
lib/pages.js           markup beranda, arsip, artikel, halaman statis
lib/render.js          kerangka halaman (layout lebar & gaya AMP)
lib/widgets.js         widget sidebar (artikel terbaru, terpopuler)
lib/admin.js           panel admin lengkap
lib/db.js              skema SQLite
lib/data.js            pengaturan & kategori
lib/posts.js           kueri artikel
lib/feeds.js           RSS feed + sitemap
public/css             core.css, theme.css (tema Newkarma asli), inline.css, app.css
public/img             logo, logo footer, banner
public/uploads/import  gambar artikel hasil impor
data/gemedianews.db    database SQLite
scripts/               impor konten, impor gambar, seed halaman, reset database
```

## Rute publik

| Rute | Isi |
| --- | --- |
| `/` | Beranda: slider besar, slider mini, kabar satu kategori, daftar berita utama |
| `/page/2/` | Halaman berikutnya pada beranda |
| `/category/<slug>/` | Arsip kategori (mendukung `/page/2/`) |
| `/cari/?q=kata` | Hasil pencarian |
| `/<slug>/` | Artikel |
| `/tentang-kami/`, `/pedoman-media-siber/`, `/kebijakan-privasi/` | Halaman statis |
| `/feed/` | RSS 2.0 |
| `/sitemap.xml` | Sitemap |
| `/admin/` | Panel admin |

## Tampilan

- Beranda dan arsip memakai kerangka tiga kolom tema Newkarma asli (CSS tema dipakai
  ulang), lengkap dengan slider besar, slider tiga panel, sidebar kiri, dan sidebar kanan.
- Halaman artikel mengikuti tampilan AMP situs lama: kolom sempit terpusat, judul biru,
  breadcrumb kategori, tombol berbagi, gambar utama, lalu artikel terkait.
- Navigasi mobile memakai tombol menu di halaman artikel dan tombol ke atas di semua
  halaman.

## Reset database

```bash
npm run reset
```

Perintah ini tidak menghapus apa pun secara permanen: database lama diganti nama menjadi
`data/gemedianews.db.bak-<waktu>`, sehingga bisa dipulihkan bila perlu.

## Pemeriksaan cepat

```bash
node --no-warnings scripts/check.js
```

Skrip ini memanggil beranda, halaman kedua, arsip kategori, pencarian, tiga halaman statis,
feed, sitemap, berkas CSS/JS/gambar, halaman login, dan satu artikel, lalu melaporkan
rute yang bermasalah.

## Catatan tentang gambar

Gambar artikel diunduh dari situs lama ke `public/uploads/import/`. Sebagian gambar lama
(mayoritas unggahan 2023) sudah hilang di situs asal sehingga mengembalikan 404; jumlahnya
tercatat saat `npm run import:images` dijalankan. Templat otomatis melewatkan gambar yang
berkasnya tidak ada, jadi tidak ada ikon gambar rusak di halaman.

| Kondisi data | Jumlah |
| --- | --- |
| Artikel | 2.880 |
| Kategori | 17 |
| Halaman statis | 3 |
| Gambar terunduh | 2.077 |
| Gambar hilang di situs asal | 755 |
