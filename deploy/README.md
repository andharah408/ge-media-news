# Memasang GE Media News ke VPS

> Memakai **shared hosting / cPanel** dengan Node.js (bukan VPS)? Ikuti
> [`HOSTING-SHARED.md`](HOSTING-SHARED.md) — di sana ada zip siap unggah lewat
> File Manager.
>
> Memakai **SmarterASP.NET** (Windows/IIS)? Ikuti [`SMARTERASP.md`](SMARTERASP.md)
> — butuh `web.config` dan entry point `host.js` (iisnode).

# Memasang GE Media News ke hosting

Aplikasi ini Node.js murni: satu proses, satu berkas SQLite, dan gambar di folder
`public/uploads`. Karena itu hosting yang cocok harus bisa menjalankan **Node.js 22.5+**
dan memberi **filesystem yang bisa ditulis**.

| Jenis hosting | Cocok? | Catatan |
| --- | --- | --- |
| **VPS** (Ubuntu/Debian) | **Disarankan** | Paling sederhana: Node + Nginx + SQLite di disk. |
| PaaS berdisk persisten (Railway, Render, Fly) | Bisa | Volume harus dipasang untuk DB **dan** gambar (lihat bagian bawah). |
| Shared hosting / cPanel | Tidak | Umumnya PHP saja, tanpa Node 22 dan tanpa tulis berkas. |
| Vercel | Untuk demo saja | Filesystem read-only; DB hanya bertahan selama instans hidup. |

Kebutuhan minimum VPS: **1 vCPU, 1 GB RAM, 25 GB disk**. Ukuran aplikasi: kode < 1 MB,
database 11 MB, gambar teroptimasi 148 MB.

---

## 1. Siapkan server

```bash
sudo apt update && sudo apt install -y nginx sqlite3 rsync ufw curl

# Node.js 22 (wajib: aplikasi memakai modul bawaan node:sqlite)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node -v        # pastikan 22.5 atau lebih
```

Buat pengguna sistem dan folder aplikasi:

```bash
sudo useradd -r -m -d /var/www/gemedianews -s /usr/sbin/nologin gemedianews
sudo mkdir -p /var/www/gemedianews
sudo chown gemedianews:www-data /var/www/gemedianews
```

## 2. Unggah aplikasi

Dari komputer pengembang (folder proyek ini):

```bash
rsync -av --delete \
  --exclude node_modules --exclude dist --exclude tmp --exclude build \
  --exclude '.env.local' --exclude '.vercel' \
  ./ user@SERVER:/var/www/gemedianews/
```

> Di Windows, `rsync` bisa dipakai lewat WSL/Git Bash. Alternatif tanpa rsync:
> `scp -r lib public scripts server.js app.js api package.json /var/www/gemedianews/`
> lalu kirim `data/` terpisah. Kalau memakai Git, clone langsung di server juga boleh.

Gambar: pakai versi **teroptimasi** (148 MB, bukan 546 MB asli):

```bash
rsync -av --delete build/uploads/ user@SERVER:/var/www/gemedianews/public/uploads/
```

Kalau database di server belum ada, `data/gemedianews.db` ikut terkirim pada rsync di atas.
`@vercel/blob` tidak dipakai di VPS, jadi `npm install` tidak perlu.

## 3. Izin berkas

```bash
sudo chown -R gemedianews:www-data /var/www/gemedianews
sudo chmod -R u+rwX,g+rX /var/www/gemedianews
sudo chmod -R g+w /var/www/gemedianews/data /var/www/gemedianews/public/uploads
```

## 4. Uji jalan manual

```bash
sudo -u gemedianews env PORT=3000 HOST=0.0.0.0 \
  ADMIN_USER=admin ADMIN_PASSWORD='SandiKuat123' \
  node --no-warnings server.js
```

Buka `http://IP-SERVER:3000`. `HOST` sengaja `0.0.0.0` agar bisa dijangkau dari
luar; dengan `127.0.0.1` proxy/hosting akan melaporkan 502.
`ADMIN_PASSWORD` hanya dipakai saat tabel `users` masih kosong.
Setelah jalan, hentikan dengan `Ctrl+C`.

> Lupa kata sandi? Dari server:
> `sudo -u gemedianews npm run passwd -- admin SandiBaru123`

## 5. Jalankan sebagai layanan (systemd)

```bash
sudo cp deploy/gemedianews.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now gemedianews
systemctl status gemedianews --no-pager
```

Log: `journalctl -u gemedianews -f`.

## 6. Nginx sebagai muka depan

```bash
sudo cp deploy/nginx-gemedianews.conf /etc/nginx/sites-available/gemedianews
sudo ln -s /etc/nginx/sites-available/gemedianews /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nano /etc/nginx/sites-available/gemedianews     # ganti domain
sudo nginx -t && sudo systemctl reload nginx
```

Konfigurasi itu sudah:

- meneruskan `X-Forwarded-Proto`/`X-Forwarded-Host` (dipakai canonical dan feed),
- menaikkan batas unggahan ke 20 MB,
- melayani `/uploads/` langsung dari disk (Node tidak terbebani gambar),
- mematikan cache untuk `/admin`.

## 7. Domain, SSL, firewall

Arahkan record A domain ke IP server, lalu:

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d gemedianews.com -d www.gemedianews.com

sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
```

Certbot menambahkan pengalihan HTTP→HTTPS otomatis.

## 8. Setelah online

1. Masuk `/admin/` → **Pengaturan situs** → isi **Alamat situs** = `https://domain-anda`
   (dipakai canonical, sitemap, dan feed).
2. Periksa **Logo situs**, **Logo footer**, **Banner atas** — semuanya bisa diunggah
   dengan pratinjau.
3. **Pengguna** → ubah kata sandi `admin`, lalu buat akun penulis.
4. Hapus akun demo lain bila ada.

## 9. Backup harian

SQLite harus dibackup lewat `.backup`, bukan `cp` (ada berkas WAL). Tambahkan ke
`crontab -e` milik root:

```cron
0 2 * * * sqlite3 /var/www/gemedianews/data/gemedianews.db ".backup '/var/backups/ge-$(date +\%F).db'" && rsync -a --delete /var/www/gemedianews/public/uploads/ /var/backups/ge-uploads/
30 3 * * * find /var/backups -name 'ge-*.db' -mtime +14 -delete
```

Salin `/var/backups/` ke tempat lain (S3, Backblaze, atau komputer sendiri) minimal
seminggu sekali.

---

## Kalau memakai PaaS (Railway / Render / Fly)

PaaS mengganti filesystem setiap deploy, jadi DB dan gambar harus di **volume persisten**:

1. Tambahkan volume, misalnya dipasang di `/data`.
2. Variabel lingkungan: `GE_DB=/data/gemedianews.db`, `PORT` sesuai platform.
   `HOST` bawaan sekarang `0.0.0.0` — jangan diisi `127.0.0.1` di container,
   karena proxy di luar container tidak akan bisa terhubung (502 Bad Gateway).
3. Salin `gemedianews.db` ke `/data/` sekali (lewat shell platform).
4. Arahkan folder unggahan ke volume:
   ```bash
   ln -s /data/uploads public/uploads
   ```
   lalu salin isi `build/uploads/` ke `/data/uploads/`.
5. Start command: `npm start`. Pilih runtime Node 22.

Tanpa langkah 4, gambar hasil unggahan admin akan hilang setiap deploy.

## Catatan skala

- SQLite hanya aman untuk **satu proses penulis**. Jangan jalankan dua instans pada
  berkas DB yang sama.
- Untuk pembaca sangat ramai, pasang Cloudflare di depan; mode SSL **Full (strict)**,
  dan buat aturan cache bypass untuk `/admin*`.
- Kalau nanti butuh multi-server, migrasikan `lib/db.js` ke Turso (SQLite terdistribusi)
  atau Postgres, dan pindahkan gambar ke object storage (S3/R2/Blob).