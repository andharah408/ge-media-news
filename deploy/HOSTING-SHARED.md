# Memasang di shared hosting (cPanel / file manager)

> **Memakai SmarterASP.NET (Windows/IIS)?** Ikuti panduan khusus
> [`SMARTERASP.md`](SMARTERASP.md) — di sana Node dijalankan lewat **iisnode**
> dan butuh `web.config` serta entry point `host.js`.

Panduan ini untuk hosting **shared / cPanel** yang menyediakan **Node.js**, bukan VPS.
Tidak perlu root, tidak perlu SSH (tapi kalau ada Terminal akan lebih mudah).

> **Syarat wajib:** hosting harus punya **Node.js 22.5 atau lebih baru**.
> Aplikasi memakai modul bawaan `node:sqlite`, yang baru ada sejak Node 22.5.
> Kalau panel hosting hanya menyediakan Node 18/20, minta support menaikkan versi,
> atau pakai hosting lain yang punya Node 22.

| Panel | Cara memasang |
| --- | --- |
| **cPanel** (Node.js Selector / "Setup Node.js App") | Paling umum, ikuti langkah di bawah |
| **CyberPanel / LiteSpeed** | Sama, cari menu "Node.js App" |
| **DirectAdmin** | Pasang lewat "Node.js Setup" bila ada |
| Tanpa dukungan Node sama sekali | Tidak bisa — butuh hosting lain |

---

## Berkas yang disiapkan

Semua ada di folder `deploy/`:

| Berkas | Isi | Ukuran |
| --- | --- | --- |
| `ge-media-app.zip` | kode aplikasi + `web.config` + `host.js` (IIS) + database 2.881 artikel + CSS/JS/logo + panduan | ±3 MB |
| `ge-media-images-1of3.zip` | gambar artikel (bagian 1) | ±48 MB |
| `ge-media-images-2of3.zip` | gambar artikel (bagian 2) | ±48 MB |
| `ge-media-images-3of3.zip` | gambar artikel (bagian 3) | ±48 MB |

Gambar dipecah tiga karena banyak file manager membatasi unggahan 50–100 MB per berkas.
Kalau hosting Anda mengizinkan file besar, ketiga bagian itu bisa digabung sebelum
diunggah (`zip -s 0 ge-media-images.zip --out gabung.zip` di Linux/macOS).

---

## Langkah 1 — Unggah dan ekstrak

1. Masuk **cPanel → File Manager**.
2. Buka folder rumah (biasanya `/home/NAMA-AKUN`), **bukan** `public_html`.
3. Unggah `ge-media-app.zip` ke sana, lalu klik kanan → **Extract**.
   Hasilnya folder `gemedianews/`.
4. Unggah ketiga `ge-media-images-*.zip` ke dalam `gemedianews/`, lalu ekstrak semuanya
   ke folder itu. Setelah selesai, pastikan gambar berada di
   `gemedianews/public/uploads/import/...` dan `gemedianews/public/uploads/2026/...`.
5. Hapus berkas zip setelah ekstrak supaya tidak menumpuk kuota.

Struktur akhir yang benar:

```
gemedianews/
├── app.js
├── server.js
├── package.json
├── data/gemedianews.db
├── lib/
├── public/
│   ├── css/  js/  img/  favicon.ico
│   └── uploads/        ← gambar hasil ekstrak zip images
├── scripts/check-env.mjs
└── deploy/
```

## Langkah 2 — Izinkan folder ditulis

Aplikasi menulis database dan gambar hasil unggahan admin. Lewat File Manager:

1. Klik kanan folder `data` → **Change Permissions** → centang `User: Read/Write`,
   `Group: Read/Write` → **0755** bila pemiliknya sama, atau **0775** bila perlu.
2. Lakukan hal yang sama untuk `public/uploads`.

Kalau tidak bisa, jalankan lewat Terminal cPanel:

```bash
cd ~/gemedianews
chmod -R u+rwX,g+rwX data public/uploads
```

## Langkah 3 — Buat aplikasi Node di cPanel

Buka **cPanel → Software → Setup Node.js App → Create Application**:

| Kolom | Isi |
| --- | --- |
| Node.js version | **22.x** (atau versi tertinggi yang tersedia) |
| Application mode | `Production` |
| Application root | `gemedianews` |
| Application URL | domain Anda (mis. `gemedianews.com`) |
| Application startup file | `server.js` |

Setelah dibuat, cPanel menampilkan daftar variabel lingkungan aplikasi. Tambahkan
(jika belum ada) satu per satu lewat **Add Variable**:

| Nama | Nilai |
| --- | --- |
| `ADMIN_USER` | `admin` |
| `ADMIN_PASSWORD` | kata sandi kuat pilihan Anda |

> Kedua variabel ini hanya dipakai saat tabel `users` masih kosong. Karena zip sudah
> berisi database dengan akun `admin` / `admin123`, **segera ganti kata sandinya**
> setelah bisa masuk (lihat langkah 5).

**NPM Install boleh dijalankan** — aplikasi hanya punya satu dependensi opsional
(`@vercel/blob`, dipakai bila memakai Vercel Blob; di hosting biasa tidak dipakai).
Kalau panel menjalankan `npm install`/`npm ci` otomatis, biarkan saja.

**Kalau panel punya kolom “Build Command”, isi `npm run build`.** Perintah itu sudah
ada di `package.json` dan sengaja ringan (tidak mengompilasi apa pun) — ia hanya
memeriksa berkas wajib, database, dan izin folder, lalu melaporkan hasilnya di log.

### Kalau deploy gagal dengan “The build failed. Check your build command and dependencies, then retry.”

Pesan itu berasal dari **panel hosting**, bukan dari aplikasi — artinya langkah
`npm install` atau `npm run build` keluar dengan kode error. Urutan pemeriksaan:

1. **Node versi di panel** → harus **22.5+**. Node 18/20 tidak punya `node:sqlite`,
   sehingga build/runtime gagal. Ini penyebab paling sering.
2. **Kolom Build Command** → isi **`npm run build`** (jangan `node scripts/prepare-deploy.js`;
   skrip itu khusus Vercel).
3. **Kolom Start Command / Startup File** → `server.js` (Linux/cPanel) atau
   `host.js` (Windows/IIS).
4. **Ulangi deploy.** Kalau masih gagal, buka log di
   `~/.cpanel/logs/*-deploy-NAMA-APP.log` (atau menu **Deploy Log** di panel) dan
   cari baris **`BUILD GE MEDIA NEWS`** — di situ tertulis bagian mana yang `GAGAL`.

Untuk memaksa build gagal keras (supaya panel tidak meneruskan deploy aplikasi yang
belum siap), tambahkan variabel lingkungan `BUILD_STRICT=1`.

## Langkah 4 — Restart dan uji

1. Klik **Restart** pada aplikasi Node yang baru dibuat.
2. Buka `https://domain-anda/` — beranda harus tampil dengan gambar.
3. Kalau ada menu **Terminal** di cPanel, jalankan pemeriksaan:
   ```bash
   cd ~/gemedianews && node scripts/check-env.mjs
   ```
   Keluarannya menyebut versi Node, ketersediaan `node:sqlite`, jumlah artikel,
   dan izin tulis folder. Semua harus `OK`.

### Kalau muncul **502 Bad Gateway**

502 berarti proxy hosting **tidak berhasil menghubungi aplikasi Node** — bukan
kesalahan kode halaman. Urutan pemeriksaan:

1. **Jalankan diagnosa** (cPanel → Terminal):
   ```bash
   cd ~/gemedianews && node scripts/check-hosting.mjs
   ```
   Setiap baris `GAGAL` adalah penyebabnya. Paling sering:
   - **Versi Node di bawah 22.5** → cPanel: **Setup Node.js App** →
     **Node.js version** → pilih **22** atau lebih baru → **Save** → **Restart**.
     Node lama tidak punya modul `node:sqlite`, jadi proses langsung mati.
   - **`HOST` diisi `127.0.0.1`** padahal aplikasi dijalankan di container →
     aplikasi tidak bisa dijangkau proxy. **Hapus env `HOST`** (versi terbaru
     otomatis memakai `0.0.0.0`).
   - **`PORT` tidak cocok** → samakan dengan port yang diminta panel hosting.
2. **Setelah naik versi Node / ubah env → klik Restart.** Perubahan env tidak
   berlaku tanpa restart.
3. **Lihat log**: `stderr.log`, `passenger.log`, atau **Errors** di cPanel.
   Aplikasi sekarang mencetak ringkasan saat start (PID, folder, PORT, HOST,
   platform) — bila baris itu tidak muncul, aplikasi memang belum/tidak jalan.

### Kalau halaman error 500/503

- `Error: Cannot find module 'node:sqlite'` → versi Node masih di bawah 22.5.
- `SQLITE_CANTOPEN` / `readonly database` → izin folder `data` belum benar (langkah 2).
- Aplikasi kini menampilkan halaman penjelas (bukan layar putih) bila Node terlalu
  lama atau database tidak terbaca.

## Langkah 5 — Setelah situs hidup

1. Masuk `https://domain-anda/admin/` dengan `admin` / `admin123`.
2. **Pengguna → Ubah** admin → ganti kata sandi.
3. **Pengaturan situs** → isi **Alamat situs** = `https://domain-anda`
   (dipakai untuk canonical, sitemap, dan feed).
4. Periksa **Logo situs**, **Logo footer**, **Banner atas** — semuanya bisa diunggah
   dengan pratinjau.
5. Buat akun penulis lewat **Pengguna → Tambah pengguna**.
6. Pasang SSL: cPanel biasanya punya **SSL/TLS Status → Run AutoSSL** (Let's Encrypt
   gratis). Setelah aktif, pastikan alamat situs memakai `https://`.

## Pratinjau gambar saat tautan dibagikan (WhatsApp/Telegram/X)

> **Penyebab paling umum pratinjau kosong di WhatsApp, Telegram, dan X
> (padahal Facebook/Discord muncul):** `og:image` terisi `http://` padahal
> situs Anda `https://`. Ketiga platform itu lebih ketat menolak "mixed content"
> (gambar http di halaman https). Ge Media News sekarang mendeteksi HTTPS otomatis
> lewat banyak header proxy; **pastikan juga** di **Pengaturan situs → Alamat situs**
> Anda isi `https://domain-anda`.

Setelah memastikan hal di atas, cek dengan:

```bash
cd ~/gemedianews
node scripts/check-share.mjs https://domain-anda/slug-artikel/
```

Skrip itu akan menyebut bila ada tag `og:image` yang relatif, http, atau gambar 404.
Hasil "Pratinjau siap" berarti meta sudah benar; sisanya tinggal cache di sisi
platform. Paksa muat ulang cache lama:

- **WhatsApp**: kirim ulang tautan dengan `?v=2` di belakangnya; atau hapus chat
  lalu kirim lagi.
- **Telegram**: kirim ulang dengan `?v=2`; atau gunakan `@WebpageBot` (kirim link,
  bot akan menarik ulang pratinjau).
- **Facebook/Instagram**: <https://developers.facebook.com/tools/debug/> →
  tempel link → **Scrape Again** (ulang 2×).
- **X/Twitter**: <https://cards-dev.twitter.com/validator>.

## Pratinjau gambar saat tautan dibagikan (WhatsApp/Facebook)

Setiap artikel sudah mengeluarkan `og:image` lengkap beserta lebar/tinggi, jenis berkas,
dan `twitter:image`. Untuk memeriksanya di hosting:

```bash
cd ~/gemedianews
node scripts/check-share.mjs https://domain-anda/slug-artikel/
```

Skrip itu mengunduh halaman dan gambar pratinjau, lalu melaporkan kalau ada yang kurang
(URL relatif, gambar 404, ukuran terlalu kecil, dsb.).

Bila hasilnya sudah "Pratinjau siap" tapi WhatsApp/Facebook masih menampilkan tanpa gambar,
itu cache lama di server mereka. Paksa muat ulang:

- Facebook & WhatsApp: buka <https://developers.facebook.com/tools/debug/>, tempel tautan,
  klik **Scrape Again** (ulangi dua kali).
- Telegram: kirim ulang tautan dengan `?v=2` di belakangnya.
- X/Twitter: <https://cards-dev.twitter.com/validator>.

Catatan: gambar pratinjau memakai domain yang **sedang diakses**, jadi pastikan
**Pengaturan → Alamat situs** sudah diisi `https://domain-anda` dan situs dibuka lewat
domain itu, bukan lewat IP atau URL sementara hosting.

## Langkah 6 — Backup

Di **cPanel → File Manager**, unduh `gemedianews/data/gemedianews.db` secara berkala
(misalnya seminggu sekali) **saat aplikasi sedang berhenti/restart**, atau gunakan
**phpMyAdmin**-nya SQLite bila tersedia. Simpan juga folder `public/uploads`.

Cara paling aman lewat Terminal cPanel:

```bash
cd ~/gemedianews
sqlite3 data/gemedianews.db ".backup 'backup-$(date +%F).db'"
```

Lalu unduh berkas `backup-YYYY-MM-DD.db` itu.

---

## Kalau file manager menolak unggahan besar

- Unggah lewat **FTP/SFTP** (FileZilla) memakai akun FTP cPanel — tidak ada batas 50 MB.
- Atau unggah gambar jauh lebih sedikit: cukup zip kecil per tahun, lalu isi
  `public/uploads` bertahap. Gambar yang tidak ada akan otomatis dilewati oleh
  aplikasi (tidak muncul thumbnail rusak).

## Membatasi kuota gambar

Total gambar teroptimasi ±142 MB. Bila kuota hosting kecil, bisa dibuang sebagian:

- Pertahankan hanya gambar yang dipakai artikel terbaru; gambar lama yang hilang tidak
  merusak tampilan karena aplikasi memeriksa keberadaan berkas sebelum menampilkannya.
- Kompres ulang dengan skrip `scripts/optimize_images.py` (butuh Python + Pillow di
  komputer sendiri, bukan di hosting).

## Ringkasan perintah bila Terminal tersedia

```bash
cd ~/gemedianews
node scripts/check-env.mjs      # pastikan semua OK
npm run passwd -- admin SandiBaru123   # ganti sandi admin
touch tmp/restart.txt           # Passenger: minta restart aplikasi
```