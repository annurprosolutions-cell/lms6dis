# Panduan Deploy: Sistem Inventori Makmal

Panduan ini untuk orang bukan IT. Ikut turutan A sampai E. Anggaran masa: 45 minit.

Apa yang anda perlukan:

- Satu akaun Google (Gmail peribadi paling selamat; lihat nota di Bahagian F jika guna akaun sekolah/DELIMa)
- Satu akaun GitHub (percuma)
- Satu akaun Netlify (percuma, boleh daftar guna akaun GitHub)
- Fail `inventori-makmal.zip`, sudah di-unzip dalam komputer

Isi folder selepas unzip:

```
inventori-makmal/
  apps-script/      kod backend (Code.gs, Auth.gs, Inventory.gs, Setup.gs, appsscript.json)
  public/           laman web (yang Netlify paparkan)
  docs/             6 dokumen spesifikasi (PRD hingga IPD)
  test/             ujian automatik (untuk developer sahaja)
  netlify.toml      tetapan Netlify dan header keselamatan
  README.md, PANDUAN-DEPLOY.md, MANUAL-PENGGUNA.md
```

---

## A. Google Sheet dan Apps Script (backend)

### A1. Cipta Sheet

1. Buka **drive.google.com**.
2. Klik **New** > **Google Sheets** > **Blank spreadsheet**.
3. Klik nama "Untitled spreadsheet" di atas kiri, tukar kepada `Inventori Makmal DB`, tekan Enter.

### A2. Buka Apps Script

1. Dalam Sheet tadi, klik menu **Extensions** > **Apps Script**. Tab baharu akan terbuka.
2. Klik "Untitled project" di atas kiri, tukar kepada `Inventori Makmal`, klik **Rename**.

### A3. Papar fail appsscript.json

1. Di bar kiri, klik ikon gear **Project Settings**.
2. Tandakan kotak **Show "appsscript.json" manifest file in editor**.
3. Klik ikon `< >` **Editor** di bar kiri untuk kembali.

### A4. Paste 5 fail kod

Buka setiap fail dalam folder `apps-script/`: klik kanan fail > **Open with** > **Notepad** (Windows) atau **TextEdit** (Mac). Tekan Ctrl+A (Mac: Cmd+A) untuk pilih semua, kemudian Ctrl+C (Mac: Cmd+C) untuk salin. Tutup fail tanpa save.

| Fail dalam komputer | Fail dalam Apps Script | Cara |
|---|---|---|
| `Code.gs` | `Code.gs` (sudah wujud) | Klik `Code.gs`, padam semua isi, paste |
| `Auth.gs` | `Auth` | Klik **+** sebelah "Files" > **Script** > taip `Auth` > Enter, padam isi asal, paste |
| `Inventory.gs` | `Inventory` | Sama seperti di atas, nama `Inventory` |
| `Setup.gs` | `Setup` | Sama seperti di atas, nama `Setup` |
| `appsscript.json` | `appsscript.json` | Klik fail itu, padam semua isi, paste |

Tekan **Ctrl+S** (Mac: Cmd+S) atau ikon disket untuk save. Pastikan tiada titik merah atau mesej ralat.

Semakan: di **Project Settings**, Time zone sepatutnya tertulis `(GMT+08:00) Kuala Lumpur`. Kalau belum, pilih dari dropdown.

### A5. Run setupSystem (sekali sahaja)

1. Klik fail **Setup** di senarai kiri.
2. Di bar atas editor, ada dropdown nama function. Pilih **setupSystem**.
3. Klik **Run**.
4. Akan keluar "Authorization required". Klik **Review permissions** dan pilih akaun Google anda.
5. Akan keluar amaran "Google hasn't verified this app". Ini normal sebab anda sendiri pemilik script. Klik **Advanced** > **Go to Inventori Makmal (unsafe)**.
6. Jika ada senarai kotak kebenaran, klik **Select all**, kemudian **Continue** atau **Allow**.
7. Tunggu sehingga panel **Execution log** di bawah tunjuk `Execution completed`.

### A6. Salin PIN admin

Dalam Execution log, cari bahagian ini:

```
LOGIN ADMIN PERTAMA
  ID pengguna : admin
  PIN sementara: 123456   <- nombor sebenar lain
```

Salin PIN sementara itu dan simpan di tempat selamat. **PIN ini dipaparkan sekali sahaja.** Kalau terlepas, lihat Bahagian F "Lupa PIN admin".

Semakan di Sheet: patut ada 8 tab (Users, Sessions, Items, Units, Loans, Transactions, Settings, AuditLog). Tab Items ada 10 barang, tab Units ada 21 unit.

### A7. Deploy sebagai Web App

1. Klik butang biru **Deploy** (atas kanan) > **New deployment**.
2. Klik ikon gear sebelah "Select type" > pilih **Web app**.
3. Isi:
   - Description: `v1`
   - Execute as: **Me (email anda)**
   - Who has access: **Anyone**
4. Klik **Deploy**. Jika diminta kebenaran sekali lagi, ulang langkah A5 nombor 4 hingga 6.
5. Salin **Web app URL**. Ia bermula `https://script.google.com/` dan berakhir dengan `/exec`.
6. Klik **Done**.

Ujian cepat: buka URL itu dalam tab baharu. Anda patut nampak teks seperti:
`{"ok":true,"data":{"sistem":"Inventori Makmal","mesej":"API berjalan. Sistem menggunakan POST."}}`

Kalau keluar halaman login Google atau "access denied", ulang A7 dan pastikan Who has access = **Anyone** (bukan "Anyone with Google account").

---

## B. GitHub (simpan kod)

### B1. Cipta repo

1. Buka **github.com**, log masuk.
2. Klik **+** (atas kanan) > **New repository**.
3. Repository name: `inventori-makmal`. Pilih **Private**. Jangan tanda apa-apa kotak lain.
4. Klik **Create repository**.

### B2. Upload fail

1. Di halaman repo kosong itu, klik pautan **uploading an existing file**.
2. Dalam komputer, buka folder `inventori-makmal` (yang di-unzip). Pilih **semua isi di dalamnya**: folder `apps-script`, `docs`, `public`, `test` dan fail `netlify.toml`, `README.md`, `PANDUAN-DEPLOY.md`, `MANUAL-PENGGUNA.md`.
3. Drag semuanya ke kotak upload GitHub. Tunggu semua fail siap dimuat naik.
4. Klik **Commit changes**.

Semakan penting: di halaman utama repo, fail `netlify.toml` dan folder `public` mesti nampak terus di senarai teratas. Kalau semuanya masuk dalam satu folder `inventori-makmal/`, padam repo dan ulang B1 dengan drag isi folder, bukan folder itu sendiri.

### B3. Masukkan URL Apps Script

1. Dalam repo, klik folder **public** > **js** > fail **config.js**.
2. Klik ikon pensel **Edit this file** (atas kanan fail).
3. Cari baris `API_URL: ''`. Letak kursor di antara dua tanda petik `''`, kemudian paste URL dari A7.
   Hasilnya: `API_URL: 'https://script.google.com/macros/s/AKfy.../exec'`
4. Klik **Commit changes...** > **Commit changes**.

Jangan padam tanda petik atau koma. Jangan letak PIN, password atau ID Sheet dalam fail ini.

---

## C. Netlify (laman web live)

1. Buka **app.netlify.com**, daftar atau log masuk (pilih "Sign up with GitHub" paling mudah).
2. Klik **Add new project** > **Import an existing project** > **GitHub**. (Label butang mungkin berbeza sikit.)
3. Jika diminta, benarkan Netlify akses repo. Pilih **Only select repositories** > `inventori-makmal` > **Install** atau **Save**.
4. Pilih repo `inventori-makmal`.
5. Tetapan build:
   - Branch to deploy: `main`
   - Base directory: biarkan kosong
   - Build command: biarkan kosong
   - Publish directory: `public` (biasanya sudah terisi sendiri)
6. Klik **Deploy**. Tunggu status jadi **Published** (biasanya kurang 1 minit).
7. Klik link yang diberi (contoh `nama-rawak-123.netlify.app`).

Pilihan: tukar nama link. Pergi **Project configuration** > **Change project name**, contoh `inventori-makmal-smkcontoh`. Link jadi `inventori-makmal-smkcontoh.netlify.app`.

---

## D. Login pertama dan tetapan awal

1. Buka link Netlify. Taip ID `admin` dan PIN sementara dari A6.
2. Sistem akan minta tukar PIN. Pilih 6 digit baharu. PIN mudah seperti `111111` atau `123456` akan ditolak.
3. Klik **Pengguna & Tetapan** > tab **Tetapan**:
   - **Nama organisasi**, contoh `Makmal Sains SMK Contoh`
   - **Tempoh amaran (hari)**: berapa hari awal amaran luput, servis dan kalibrasi muncul (cadangan 60)
   - Kotak **Hantar email ringkasan amaran setiap pagi**: tanda jika mahu email
   - **Kategori barang**: tambah atau buang ikut keperluan
   - Klik **Simpan tetapan**
4. Tab **Pengguna** > **Tambah pengguna** untuk setiap staf. Isi Nama penuh, ID pengguna (contoh `siti`), Email (pilihan) dan Role (Staf atau Admin). Klik **Cipta akaun**.
5. PIN sementara staf dipaparkan **sekali sahaja**. Salin dan beri kepada staf secara peribadi (bukan dalam group WhatsApp).
6. Semak data awal di **Inventori**. Kemas kini kuantiti ikut kiraan fizikal. Barang PMT, PMD dan PMA berada dalam kategori "Belum disahkan": betulkan kategori dan nama apabila maksudnya disahkan.

Sistem sudah live.

---

## E. Bila perlu ubah kod

### E1. Kod Apps Script (backend)

1. Buka Sheet > **Extensions** > **Apps Script**, paste kod baharu, tekan **Save**.
2. Klik **Deploy** > **Manage deployments**.
3. Klik ikon pensel (Edit) > Version: **New version** > **Deploy**.

URL kekal sama, jadi `config.js` tidak perlu diubah. Jangan guna **New deployment** untuk kemas kini biasa sebab ia mencipta URL baharu.

### E2. Kod laman web (frontend)

Edit fail dalam GitHub (ikon pensel) dan commit. Netlify akan deploy semula secara automatik dalam seminit.

Setiap production deploy menggunakan kuota (credit) akaun Netlify. Kumpulkan beberapa perubahan dan commit sekali, jangan commit satu-satu baris. Untuk perubahan besar, developer boleh guna branch `dev` dan Deploy Preview dahulu, baru merge ke `main`.

---

## F. Masalah biasa

| Masalah | Sebab biasa | Cara betulkan |
|---|---|---|
| Kotak kuning "Tetapan belum lengkap" di halaman login | URL dalam `config.js` kosong atau salah | Ulang B3. URL mesti berakhir dengan `/exec`, bukan `/dev` |
| "Tidak dapat sambung ke server" | Web app belum deploy dengan akses Anyone | Ulang A7. Uji URL /exec dalam pelayar |
| Pilihan **Anyone** tiada semasa deploy | Akaun sekolah/organisasi (Google Workspace) disekat oleh admin domain | Guna akaun Gmail peribadi untuk Sheet dan Apps Script, ulang dari A1 |
| Lupa PIN admin | - | Apps Script > fail **Auth** > dropdown pilih **resetAdminPin** > **Run**. PIN sementara baharu dalam Execution log |
| Staf lupa PIN | - | Admin: Pengguna & Tetapan > Pengguna > **Reset PIN** pada nama staf |
| Akaun dikunci | PIN salah 5 kali | Tunggu 15 minit, atau admin buat Reset PIN |
| Tiada email amaran | Kotak email di Tetapan tidak ditanda, admin tiada email, atau memang tiada amaran hari itu | Tanda kotak di Tetapan. Semak email admin di tab Pengguna. Apps Script > ikon jam **Triggers** mesti ada `dailyJob` |
| Tab Sheet terpadam tidak sengaja | - | Run `setupSystem` sekali lagi. Ia hanya cipta yang hilang, tiada data pendua |
| Selepas ubah kod Apps Script, sistem masih guna versi lama | Belum buat New version | Ulang E1 |

Nota untuk akaun Workspace: URL web app untuk akaun sekolah/organisasi berbentuk `https://script.google.com/a/macros/<domain>/s/.../exec`. Sistem terima bentuk ini, tetapi admin domain mungkin tidak benarkan akses "Anyone". Akaun Gmail peribadi paling kurang masalah.

---

## G. Rutin dan keselamatan

- **Backup automatik** setiap Ahad sekitar 2 pagi ke folder Google Drive `Inventori Makmal - Backup`. Sistem simpan 8 salinan terakhir. Untuk backup serta-merta: Apps Script > fail **Inventory** > pilih **backupSheet** > **Run**.
- **Email amaran** dihantar setiap pagi sekitar 8 pagi jika ada stok rendah, luput, servis, kalibrasi atau pinjaman lewat.
- **Jangan edit Sheet terus** untuk kerja harian. Guna sistem supaya baki dikira betul dan setiap tindakan masuk Audit. Jangan tukar nama tab atau header.
- **Jangan share** Sheet dan projek Apps Script kepada orang lain. Staf hanya perlukan link Netlify dan ID/PIN masing-masing.
- Sesi login tamat selepas 8 jam. Staf perlu login semula.
- Semak tab **Audit** sekali-sekala untuk lihat siapa ubah apa.
