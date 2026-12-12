# GE Media News — PHP 8 + MySQL di Shared Hosting (cPanel)

Panduan memasang aplikasi di hosting biasa: tanpa Node, tanpa container, tanpa proses yang harus menyala terus.

**Isi paket:** `ge-media-php-app.zip`
**Kebutuhan:** PHP 8.0+ (8.2 disarankan), MySQL/MariaDB, Apache dengan `mod_rewrite` (standar cPanel).

---

## 1. Unggah berkas

1. Masuk **cPanel → File Manager**.
2. Buka folder `public_html` (atau subfolder, mis. `public_html/berita`).
3. Klik **Upload**, pilih `ge-media-php-app.zip`.
4. Klik kanan berkas zip → **Extract** → Extract.
5. Hapus zip setelah selesai (tidak wajib).

Setelah ekstrak, `public_html` berisi `index.php`, `.htaccess`, `lib/`, `css/`, `js/`, `img/`, `uploads/`, `data/`, `setup.php`, `cek.php`.

## 2. Buat database MySQL

1. **cPanel → MySQL® Databases**.
2. *Create New Database*: mis. `gemedia` → nama lengkap jadi `cpuser_gemedia`. Catat.
3. *Add New User*: mis. `gemedia` + kata sandi kuat. Catat.
4. *Add User To Database* → pilih database → centang **ALL PRIVILEGES** → Make Changes.

## 3. Jalankan pemasang

Buka `https://domainanda.com/setup.php`

- **Langkah 1** — isi host (`localhost`), nama database, pengguna, kata sandi. Port dan socket **dikosongkan**. Klik **Uji & simpan**.
- **Langkah 2** — nama pengguna admin dan kata sandi (bawaan `admin` / `admin123`). **Ganti setelah masuk.**
- **Langkah 3** — centang **Impor … artikel dari `data/gemedianews.db`** untuk memindahkan 2.881 artikel lama ke MySQL.

Klik **Pasang sekarang**. Selesai → pemasang mengunci dirinya (`setup.lock`).

## 4. Periksa & amankan

- Buka `https://domainanda.com/cek.php` → semua baris harus **OK**.
- Masuk `https://domainanda.com/admin/login` → ganti kata sandi lewat menu **Pengguna**.
- **Hapus** `setup.php` dan `cek.php` dari server (File Manager → Delete).
- Pastikan `config.php` tidak bisa diakses dari browser (`.htaccess` sudah memblokir).

## 5. Gambar

Halaman artikel menunjuk gambar ke `/uploads/<tahun>/<bulan>/<berkas>`.

- Paket ini sudah berisi `data/gemedianews.db` (artikel + tautan gambar).
- Unggah isi folder gambar dari `ge-media-images-1of3.zip` … `3of3.zip` ke `public_html/uploads/` dengan struktur yang sama (`2026/…`).
- Gambar yang belum diunggah tidak ditampilkan (tidak ada ikon rusak), artikel tetap tampil.

## 6. Struktur folder

```
public_html/
├── index.php            # semua permintaan publik
├── .htaccess            # URL cantik + blokir berkas sensitif
├── config.php           # dibuat pemasang (jangan di-commit)
├── setup.php            # pemasang — hapus setelah selesai
├── cek.php              # diagnostik — hapus setelah selesai
├── lib/                 # kode aplikasi
├── css/ js/ img/        # aset tema
├── uploads/             # gambar artikel (bisa ditulis)
├── data/gemedianews.db  # sumber impor (SQLite)
├── sql/install-mysql.sql
└── tools/set-password.php
```

---

## Mengatur ulang kata sandi tanpa panel

Bila lupa sandi dan tidak bisa masuk:

1. cPanel → **Terminal** (atau SSH):
   ```
   cd ~/public_html && php tools/set-password.php admin SandiBaru123
   ```
2. Tanpa Terminal: buka menu **Pengguna** dari akun admin lain, atau jalankan `setup.php` lagi setelah menghapus `setup.lock` (centang *Atur ulang sandi admin*).

## Memasang di subfolder

Ekstrak ke `public_html/berita/`, lalu buka `https://domainanda.com/berita/setup.php`.
Semua tautan mengikuti folder otomatis. Bila tetap salah, isi **Pengaturan → Base URL situs** dengan `https://domainanda.com/berita`.

## Kalau database gagal tersambung

`cek.php` menampilkan pesan asli dari server. Yang paling sering:

| Pesan | Penyebab | Solusi |
|---|---|---|
| `Access denied for user` | pengguna/sandi salah, atau belum diberi hak ke database | ulangi langkah *Add User To Database* |
| `Unknown database` | nama database salah | pakai nama lengkap `cpuser_gemedia` |
| `No such file or directory` (2002) | server butuh socket, bukan TCP | kosongkan **Port**, isi **Socket** dari `cek.php` hosting (biasanya `/var/lib/mysql/mysql.sock`) |
| `Connection refused` | host bukan `localhost` | coba `127.0.0.1`, atau host dari penyedia |

`lib/db.php` otomatis mencoba beberapa cara koneksi (host tanpa port → host+port → socket umum) sebelum menyerah.

## Cadangan (backup)

- **Database:** cPanel → phpMyAdmin → pilih database → Export → Go. Simpan `.sql` berkala.
- **Gambar:** unduh folder `uploads/` lewat File Manager.
- **Berkas:** `config.php` berisi kredensial, simpan terpisah.

## Keamanan

- Ganti `admin` / `admin123` segera.
- Hapus `setup.php`, `cek.php`, `tools/set-password.php` setelah selesai.
- Jangan bagikan `config.php`.
- Peran **editor** dan **penulis** tidak bisa membuka Kategori, Halaman, Pengaturan, dan Pengguna — menu itu disembunyikan dan URL-nya diblokir.
