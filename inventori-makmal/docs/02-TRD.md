# TRD: Sistem Inventori Makmal

## 1. Overview
Static web app (satu halaman) di Netlify, ambil data melalui `fetch` kepada Google Apps Script Web App. Apps Script ialah satu-satunya pintu ke Google Sheet. Sheet kekal private dan tidak pernah di-"Publish to Web". Semua pengiraan stok dan semakan role dibuat di server.

## 2. Technical Goals
- Mobile-first, berfungsi di Chrome, Safari dan Edge terkini.
- Dashboard siap load dalam sekitar 5 saat (Apps Script ada cold start).
- Sokong sekitar 20 pengguna tanpa transaksi bertindih.
- Kos hosting sasaran RM0.

## 3. Technology Stack
| Layer | Teknologi | Fungsi | Sebab dipilih |
|---|---|---|---|
| Frontend | Vanilla HTML/CSS/JS, Chart.js (CDN, versi dikunci) | UI dan chart | Tiada build step |
| Backend | Google Apps Script (Web App) | API, logik, auth | Percuma, terus sambung Sheet |
| Database | Google Sheets | Simpan data | Cukup untuk skala ini, client boleh semak |
| Auth | ID + PIN, hash SHA-256 + salt + pepper, session token | Login dan role | Tak perlu servis tambahan |
| Hosting | Netlify (sambung GitHub) | Hos frontend, HTTPS | Auto deploy |
| Notifikasi | MailApp + time trigger | Email ringkasan harian | Terbina dalam |

## 4. Seni Bina
```mermaid
flowchart LR
  U[Browser telefon/PC] -->|HTTPS| N[Netlify: static files]
  U -->|POST JSON + token| A[Apps Script Web App]
  A --> S[(Google Sheet private)]
  T[Time trigger harian] --> A
  A --> E[Email admin]
  G[GitHub repo] -->|auto deploy| N
```

Struktur repo:
```
inventori-makmal/
  netlify.toml
  public/
    index.html
    css/styles.css
    js/config.js    (URL web app sahaja)
    js/api.js
    js/app.js
  apps-script/
    Code.gs  Auth.gs  Inventory.gs  Setup.gs
  docs/
```

### Kontrak API
- Semua panggilan guna `POST` dengan body `{action, token, requestId, data}`.
- Header `Content-Type: text/plain;charset=utf-8` untuk elak CORS preflight yang Apps Script tak layan.
- Respons: `{ok:true, data}` atau `{ok:false, error, code}`.
- Web app deploy sebagai "Execute as: Me", "Who has access: Anyone". Sebab itu setiap action selain `login` wajib semak token.

## 5. Authentication & Authorization
- Login: `user_id` + PIN 6 digit.
- PIN disimpan sebagai SHA-256(PIN + salt unik per user + pepper dalam `PropertiesService`).
- 5 percubaan gagal: akaun dikunci 15 minit.
- Token: `Utilities.getUuid()`; server simpan hash token dalam tab `Sessions`; tempoh 8 jam.
- Frontend simpan token dalam `sessionStorage`.
- Setiap action semak token, status akaun aktif dan role (matriks dalam BSD seksyen 4). Role diambil dari server, bukan dari request.
- Admin awal dan staf baharu dapat PIN sementara rawak, wajib tukar masa login pertama.
- Lupa PIN: admin reset di S-10. Kalau admin sendiri terlupa, run `resetAdminPin()` dalam Apps Script editor.

## 6. Keselamatan
- Tiada password, key atau Sheet ID dalam frontend. `config.js` hanya URL web app.
- Validasi di server: jenis data, julat kuantiti (integer 1 hingga 10000), enum, panjang teks.
- Nilai teks bermula `=`, `+`, `-`, `@` diberi prefix `'` sebelum tulis ke Sheet.
- Paparan data guna `textContent`, bukan `innerHTML`.
- `LockService` pada semua operasi tulis; `requestId` unik elak double submit.
- Header Netlify: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, dan Content-Security-Policy yang benarkan CDN Chart.js, `script.google.com` dan `script.googleusercontent.com`.
- Repo GitHub disyorkan private.

### PDPA
| Data | Siapa boleh baca | Tujuan | Simpan |
|---|---|---|---|
| Nama staf, email | R-01; nama sahaja kepada R-02 dalam log | Akaun dan notifikasi | Selagi aktif |
| Nama peminjam | R-01, R-02 | Jejak pinjaman | 3 tahun (cadangan, perlu disahkan client) |

Tiada IC, telefon atau alamat dikumpul. Notis ringkas dipaparkan di S-01.

### Backup
`backupSheet()` salin spreadsheet ke folder Drive backup setiap minggu, simpan 8 salinan terakhir.

## 7. Had & Kuota Platform
| Perkara | Had | Kesan |
|---|---|---|
| Netlify Free | 300 credit sebulan; production deploy 15 credit (disemak 06/12/2026) | Test di branch deploy, kurangkan push ke `main`. Traffic juga guna credit |
| Netlify bila credit habis | Perlu disahkan di halaman billing | Pantau penggunaan |
| Apps Script masa run | Sekitar 6 minit setiap execution (perlu disahkan) | Cukup untuk skala ini |
| MailApp akaun Gmail biasa | Sekitar 100 penerima sehari (perlu disahkan) | Satu email ringkasan sehari sahaja |
| Google Sheets | Prestasi turun bila log puluhan ribu baris | Arkib `Transactions` setiap tahun bila perlu |

## 8. Integrasi
Google Drive (backup), MailApp (alert). Tiada payment gateway atau WhatsApp API.

## 9. Deployment & Environment
- Netlify: publish directory `public`, tiada build command. `main` = production, `dev` = branch deploy.
- Apps Script: deploy web app; update guna "Manage deployments > Edit > New version" supaya URL kekal.
- `dev` disyorkan guna salinan Sheet dan web app ujian supaya data sebenar tak terusik.
- Pemilik akaun GitHub, Netlify dan Google disyorkan atas nama client (perlu disahkan sebelum serahan).

## 10. Andaian & Soalan Terbuka
- Client ada akaun Google. Akaun Gmail atau Workspace perlu disahkan; sesetengah Workspace sekat akses "Anyone".
- Domain: subdomain `netlify.app` percuma kecuali client ada domain.
