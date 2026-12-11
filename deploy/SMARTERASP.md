# Memasang di SmarterASP.NET (Windows / IIS)

SmarterASP.NET adalah hosting **Windows + IIS**, bukan Linux. Aplikasi Node di sana
dijalankan lewat **iisnode**, dan ada beberapa hal yang wajib benar supaya tidak
muncul **502 Bad Gateway**.

---

## Ringkasan cepat

| Yang wajib | Nilai |
| --- | --- |
| Node.js | **22.5 atau lebih baru** (wajib, `node:sqlite`) |
| Entry point iisnode | **`host.js`** (bukan `server.js`) |
| `web.config` | **Wajib ada** di folder aplikasi |
| Jumlah proses | **1** (`nodeProcessCountPerApplication="1"`) |
| Env `HOST` | **Jangan diisi** |
| Folder tulis | `data\`, `public\uploads\`, `iisnode\` |

---

## 1. Naikkan versi Node

**Control Panel → Website → Node.js** (nama menu bisa **Node.js Version** atau
**Windows Hosting → Node.js**).

- Pilih **Node 22** atau lebih baru.
- Contoh lain yang lebih baru juga boleh (24).
- **Apply / Save**, lalu **Restart** website.

> Ini penyebab 502 nomor satu. Node 18/20 **tidak punya** modul `node:sqlite`;
> proses langsung mati saat start dan IIS melaporkan 502. Cek cepat lewat
> **File Manager → Terminal**:
> ```cmd
> node -v
> ```

---

## 2. Unggah berkas

1. **Control Panel → File Manager** → buka folder situs (`wwwroot` atau
   `\wwwroot\domain-anda`).
2. Unggah `ge-media-app.zip` (sudah berisi `web.config` + `host.js`) → klik kanan →
   **Extract**.
3. Pastikan di folder itu ada: `host.js`, `server.js`, `web.config`, `app.js`,
   `lib\`, `public\`, `data\`.
4. **Penting:** `web.config` ikut terunggah. Tanpa berkas ini IIS tidak
   mengenali aplikasi Node dan menjawab 404/502.

---

## 3. Izin folder (IIS AppPool)

Lewat **File Manager → klik kanan folder → Permissions**, beri **Modify** untuk
akun aplikasi (biasanya `IIS AppPool\<nama-pool>` atau akun hosting Anda):

| Folder | Izin |
| --- | --- |
| `data\` | Modify (database SQLite ditulis di sini) |
| `public\uploads\` | Modify (unggahan gambar) |
| `iisnode\` | Modify (log; dibuat otomatis bila belum ada) |

Bila tidak bisa mengubah izin dari File Manager, hubungi dukungan SmarterASP
dan sebutkan "folder data dan public/uploads butuh izin write untuk AppPool".

---

## 4. Pengaturan aplikasi

**Node.js** di panel SmarterASP:

| Isian | Nilai |
| --- | --- |
| Application root / Startup file | `host.js` |
| Port | (dikelola iisnode — jangan diisi) |
| Environment variables | kosongkan `HOST`; boleh isi `ADMIN_PASSWORD` |

Bila panel meminta **Startup File**, isi `host.js`. Kalau hanya menerima `server.js`,
tetap jalan: `server.js` juga membaca `PORT` dari iisnode (berupa named pipe),
hanya `web.config` perlu diubah `path` dan `url` dari `host.js` menjadi `server.js`.

### Kalau deploy gagal: “The build failed…”

Itu pesan dari panel hosting, bukan dari aplikasi. Penyebabnya langkah
`npm install` atau `npm run build` keluar dengan kode error.

1. **Node versi di panel harus 22.5+.** Node 18/20 tidak punya `node:sqlite`.
2. **Build Command** (bila ada kolomnya) → `npm run build`.
3. **Startup File** → `host.js`.
4. Buka log deploy dan cari baris **`BUILD GE MEDIA NEWS`** — di situ tertera
   bagian mana yang `GAGAL` (versi Node, berkas hilang, database tidak terbaca).

SmarterASP biasanya tidak memakai build step; cukup unggah zip dan ekstrak seperti
langkah 2. Kalau panel Anda berbasis **cPanel Git Version Control**, lihat
[`HOSTING-SHARED.md`](HOSTING-SHARED.md) bagian “Kalau deploy gagal”.

---

## 5. Uji

Buka `https://domain-anda/`. Bila muncul halaman **"Aplikasi tidak bisa dijalankan"**
atau **"Versi Node tidak didukung"**, itu penjelasan dari aplikasi (bukan 502) —
baca isinya, biasanya soal versi Node.

Bila tetap **502 Bad Gateway**:

1. Buka **`https://domain-anda/`** lalu tambahkan `/host.js` — bila muncul teks
   penjelas, berarti iisnode jalan dan masalahnya di berkas lain.
2. Lihat log:
   - `iisnode\<nomor>.log` (log permintaan iisnode)
   - `iisnode\stdout-<pid>.log` dan `stderr-<pid>.log`
   - **Control Panel → Website → Logs / Error Log**
3. Jalankan diagnosa dari **Terminal** SmarterASP:
   ```cmd
   cd \wwwroot
   node scripts\check-hosting.mjs
   ```
   Semua baris harus `OK`.

---

## 6. Perbedaan penting dibanding Linux

| Hal | Linux (VPS/cPanel) | SmarterASP (IIS) |
| --- | --- | --- |
| Cara Node dijalankan | proses sendiri / Passenger | **iisnode** di dalam IIS |
| `PORT` | angka (mis. 3000) | **named pipe** `\\.\pipe\...` |
| `HOST` | `0.0.0.0` | **tidak dipakai** (pipe, bukan TCP) |
| Restart | `systemctl restart` | tombol **Restart** di panel |
| Log | `journalctl` / `stderr.log` | folder **`iisnode\`** |
| Perintah | `node server.js` | otomatis lewat `web.config` |

Karena `PORT` berupa pipe, **jangan** mengisi env `PORT` sendiri di SmarterASP —
iisnode yang menentukan. `host.js` sudah menangani keduanya.

---

## 7. Mengganti kata sandi admin

**Cara 1 (lewat panel admin):** `/admin/` → **Pengguna** → **Ubah** → isi sandi baru.

**Cara 2 (Terminal):**

```cmd
cd \wwwroot
node scripts\set-password.mjs admin SandiBaru123
```

---

## 8. Catatan SQLite di IIS

- `nodeProcessCountPerApplication` **harus 1**. Bila IIS menjalankan beberapa proses,
  dua proses bisa menulis database bersamaan dan SQLite mengunci salah satunya
  (gejala: halaman 500 "database is locked").
- Database disimpan sebagai satu berkas `data\gemedianews.db`. Backup = unduh berkas
  itu, atau **Control Panel → Backup**.
- Gambar 546 MB sebaiknya diunggah bertahap; bila kuota hosting kecil, unggah
  `public\uploads\` secara bertahap dan gambar yang belum ada tidak ditampilkan
  (tidak muncul ikon rusak).
