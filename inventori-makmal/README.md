# Sistem Inventori Makmal

Sistem inventori untuk makmal: stok masuk/keluar, pinjam dan pulang, unit berdaftar (no. siri, luput, servis), amaran dan email harian, sejarah dengan export CSV, serta pengurusan pengguna ikut role (Admin, Staf).

- Frontend: HTML, CSS dan JavaScript biasa dalam `public/` (tiada build), di-host di Netlify.
- Backend: Google Apps Script dalam `apps-script/`, data dalam Google Sheet.
- Spesifikasi penuh: `docs/01-PRD.md` hingga `docs/06-IPD.md`.

## Mula di sini

| Dokumen | Untuk siapa |
|---|---|
| [PANDUAN-DEPLOY.md](PANDUAN-DEPLOY.md) | Orang yang pasang sistem (klik demi klik, 45 minit) |
| [MANUAL-PENGGUNA.md](MANUAL-PENGGUNA.md) | Staf dan admin (2 muka surat) |

Satu-satunya tetapan frontend ialah URL Web App dalam `public/js/config.js`.

## Struktur

```
apps-script/
  Code.gs          router doPost, utiliti Sheet, lock, cache
  Auth.gs          login, sesi 8 jam, kunci akaun, tukar/reset PIN, pengguna
  Inventory.gs     barang, stok, pinjaman, unit, dashboard, amaran, dailyJob, backup
  Setup.gs         setupSystem(): cipta tab, header, data awal, trigger (run sekali)
  appsscript.json  manifest (zon waktu Asia/Kuala_Lumpur, web app)
public/
  index.html
  css/styles.css
  js/config.js     URL Web App (isi selepas deploy)
  js/api.js        panggilan ke Apps Script, retry selamat (requestId sama)
  js/app.js        semua skrin (router hash, tiada innerHTML)
netlify.toml       publish folder public, header keselamatan dan CSP
test/              ujian automatik (tidak di-deploy)
```

## Fungsi yang boleh di-run dari editor Apps Script

| Fungsi | Bila |
|---|---|
| `setupSystem` | Sekali semasa pasang. Selamat di-run semula (tiada data pendua) |
| `resetAdminPin` | Admin lupa PIN |
| `backupSheet` | Backup serta-merta (backup automatik setiap Ahad, simpan 8 salinan) |
| `dailyJob` | Dijalankan trigger setiap pagi: email amaran dan buang sesi lama |

## Ujian (untuk developer)

Ujian guna runtime Apps Script palsu dalam Node.js, jadi tidak perlu akaun Google.

```bash
cd test
npm install            # sekali sahaja, untuk Playwright
npx playwright install chromium
npm test               # backend: 33 ujian
npm run test:e2e       # pelayar: 15 ujian (telefon 360px dan desktop, CSP sebenar)
```

Ujian e2e perlukan akses ke cdn.jsdelivr.net untuk Chart.js, atau set `CHARTJS_FILE=/laluan/chart.umd.min.js` (versi 4.5.1). Set `SHOT_DIR=/folder` untuk simpan screenshot.

## Add-on belum dibina

F-11 (label QR) hanya fungsi backend `getQrData` yang dimatikan (`ADDON_QR = false`). Butang cetak QR di frontend belum dibina, ikut IPD: dibina hanya jika client setuju.
