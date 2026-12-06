# TRD: RuzPrompt LMS

## 1. Overview
Satu Cloudflare Worker hidangkan fail statik (`public/`) dan API (`src/`). Data dalam Cloudflare D1. Log masuk Google. Video dari YouTube/Drive. JavaScript biasa, tiada build step. Satu deployment untuk satu pemilik.

## 2. Technical Goals
- Mesra telefon (390px ke atas), boleh dipasang sebagai PWA.
- Akses diputuskan di server.
- Kos RM0 pada pelan percuma.
- Tiada secret diperlukan; tiada SQL untuk pemilik.

## 3. Technology Stack
| Layer | Teknologi | Fungsi | Sebab |
|-------|-----------|--------|-------|
| Frontend | HTML/CSS/JS biasa | Laman pelajar dan panel | Dah ada dalam templat |
| Backend | Cloudflare Workers | API, log masuk, halaman server | Percuma, tak perlu server |
| Database | Cloudflare D1 (SQLite) | Semua rekod | Data berkongsi antara role; lebih sesuai daripada Sheets untuk LMS |
| Auth | Google Sign-In + kuki sesi | Pengesahan | Tak simpan password |
| Hosting | Workers static assets | Fail statik | Satu deploy |
| Video | YouTube Unlisted (utama), Drive | Main video | Percuma |
| Fail | Pautan Google Drive | Nota, gambar | Tak perlu R2 |
| Kod | GitHub (repo private) | Simpan dan deploy automatik | Push ke `main` terus deploy |

Default Apps Script + Sheets tak digunakan sebab templat D1 dah siap dan diuji.

## 4. Seni Bina
```mermaid
flowchart LR
  B[Pelayar / PWA] --> W[Cloudflare Worker]
  W --> A[Fail statik public/]
  W --> D[(D1)]
  W -->|kunci awam| G[Google]
  B --> Y[YouTube / Drive]
  GH[GitHub main] -->|deploy| W
```

## 5. Authentication & Authorization
- Butang Google hantar ID token ke `POST /auth/google` (JSON sahaja).
- Kuki `HttpOnly; Secure; SameSite=Lax`, 30 hari. D1 simpan SHA-256 token sahaja.
- Role disemak di server setiap request: `ADMIN_EMELS` (env), jadual `admin_tambahan`, `guru`; selain itu pelajar.
- Tiada reset password; akses ikut akaun Google.

## 6. Keselamatan
Sedia ada dalam templat: semakan akses di server, `video_id` hanya kepada yang layak, semakan Origin pada request yang ubah data, had harian soalan/laporan, had cubaan kod kelas, perlindungan suntikan formula pada CSV.

Ditambah (F-20):
1. **Verify ID token sendiri**: ganti panggilan `tokeninfo` dengan semakan tandatangan RS256 guna kunci awam Google (JWKS) melalui WebCrypto. Google nyatakan `tokeninfo` untuk debugging, bukan production. Semak `aud`, `iss`, `exp`, `email_verified`. Cache kunci ikut `Cache-Control`.
2. **Security headers**: `public/_headers` untuk fail statik, dan header sama pada respons Worker: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, CSP yang benarkan `accounts.google.com`, `fonts.googleapis.com`, `fonts.gstatic.com`, `www.youtube.com`, `www.youtube-nocookie.com`, `i.ytimg.com`, `drive.google.com` dan hos gambar Drive. Mula dengan `Content-Security-Policy-Report-Only`, uji, baru kuatkuasakan.

Kuiz: markah dikira di server; jawapan betul tak dihantar ke pelayar sebelum lulus; had cubaan dikuatkuasakan dalam satu pernyataan SQL.

PDPA: data disimpan ialah nama, emel, ID Google, kemajuan, soalan, laporan, markah, sijil. Emel hanya admin nampak. Guru nampak nama dan markah pelajar untuk siri sendiri, tanpa emel. Halaman sijil boleh dibuka sesiapa yang ada kod (papar nama dan tajuk siri). Padam akaun atas permintaan (F-19). `/privasi` dikemas kini untuk sebut markah kuiz.

Backup: tanpa R2, bergantung pada D1 Time Travel (7 hari pada pelan percuma) dan eksport manual. Sandaran harian automatik perlu R2.

## 7. Had & Kuota (disemak 06/12/2026 dari dokumentasi Cloudflare)
| Perkara | Pelan percuma |
|---------|---------------|
| Workers request | 100,000 sehari (fail statik percuma tanpa had) |
| CPU setiap request | 10 ms |
| D1 rows read / written | 5 juta / 100,000 sehari; query gagal bila lebih |
| D1 saiz satu database | 500 MB |
| D1 query setiap invocation | 50 |

Reset harian 00:00 UTC (08:00 waktu Malaysia). Had boleh berubah; semak di dashboard. Perlu diuji: semakan JWT muat dalam 10 ms CPU.

## 8. Integrasi
Google Sign-In, YouTube, Google Drive. Tiada payment gateway, emel atau WhatsApp.

## 9. Deployment & Environment
Akaun GitHub, Cloudflare dan Google Cloud milik pemilik. `wrangler.toml`: `name = "ruzprompt-lms"`, `database_name = "ruzprompt-lms"`, `database_id` (dari dashboard), `GOOGLE_CLIENT_ID`, `ADMIN_EMELS = "annurprosolutions@gmail.com"`. Ketiga-tiga nilai tu bukan rahsia.

## 10. Andaian & Soalan Terbuka
Andaian: tiada R2, tiada domain sendiri. Soalan terbuka: lihat PRD seksyen 9.
