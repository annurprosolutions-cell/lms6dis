# IPD: RuzPrompt LMS

## 1. Overview
Hidupkan templat dahulu (laman live awal), kemudian tambah jenama, keselamatan, kuiz dan sijil. Satu fasa, test, sahkan, baru sambung.

## 2. Goals
Laman live, pelajar bukan admin boleh daftar, belajar, lulus kuiz dan cetak sijil di telefon.

## 3. Prasyarat (disediakan pemilik)
Akaun GitHub (repo private kosong, contoh `ruzprompt-lms`), akaun Cloudflare, Google annurprosolutions@gmail.com, Claude Code di web disambung ke repo, sekurang-kurangnya 1 video YouTube Unlisted, 1 PDF di Drive, 5 soalan contoh.

## 4. Fasa Pelaksanaan (anggaran, termasuk QA)
| Fasa | Kerja | Feature | Boleh diuji | Anggaran |
|------|-------|---------|-------------|----------|
| 0 | Salin templat, tukar nama, npm test | - | Semua unit test lulus | 1 jam |
| 1 | D1, Google OAuth, deploy | F-01 hingga F-12 | Laman live, admin boleh masuk | 2 jam |
| 2 | Tema, jenama, label | F-18, F-07, F-13 | Rupa hitam emas | 2-3 jam |
| 3 | Keselamatan dan privasi | F-19, F-20 | Log masuk, header, padam akaun | 3-4 jam |
| 4 | Kuiz | F-15, F-16, F-17 | Guru bina, pelajar jawab | 6-8 jam |
| 5 | Sijil dan kod kelas | F-13, F-14 | Khatam + lulus keluar sijil | 2 jam |
| 6 | Test penuh, Google Production, serah | semua | Sistem dibuka kepada awam | 3 jam |

## 5. Task
### Fasa 0
- [ ] 0.1 Salin `assets/templat/` skill `lms-percuma` ke root repo; buat `.gitignore` (`node_modules/`, `.wrangler/`, `.dev.vars`)
- [ ] 0.2 `node tools/tukar-nama.mjs "RuzPrompt" "RuzPrompt" "ruzprompt-lms"`
- [ ] 0.3 `npm install`, `npm test`, `npm run test:d1`

### Fasa 1 (pandu satu langkah satu mesej, ikut `references/panduan-pemasangan.md`)
- [ ] 1.1 Cipta D1 `ruzprompt-lms`, isi `database_id` (setup database automatik, BSD 6)
- [ ] 1.2 Google OAuth Client ID; isi `GOOGLE_CLIENT_ID`, `ADMIN_EMELS`
- [ ] 1.3 `node tools/semak-konfig.mjs`, push, import repo di Cloudflare, tambah alamat `workers.dev` di Authorized JavaScript origins
- [ ] 1.4 Uji S-01, S-02, S-12: cipta kategori, siri, kuliah, nota (F-01, F-02, F-03, F-04, F-05)
- [ ] 1.5 Uji S-03 hingga S-07, S-13 hingga S-18, S-20: soal jawab, lapor, guru, pengguna, tetapan, artikel (F-06, F-07, F-08, F-09, F-10, F-11); pasang PWA (F-12)

### Fasa 2
- [ ] 2.1 Warna `emas` di semua fail dalam DBD 3; jadikan lalai (F-18)
- [ ] 2.2 Ikon baru, teks hero dan footer, penafian, emel hubungan (F-10, F-18)
- [ ] 2.3 Label golongan (F-13) dan label sebab laporan (F-07); kemas kini ujian berkaitan
- [ ] 2.4 Naikkan `VERSI` dalam `public/sw.js`; screenshot 390px

### Fasa 3
- [ ] 3.1 Verify JWT dalam `src/lib/google.js` ikut TRD 6; ujian token sah, `aud` salah, luput, tandatangan rosak (F-20)
- [ ] 3.2 `public/_headers` + header Worker; CSP Report-Only dahulu, kemudian kuatkuasa (F-20)
- [ ] 3.3 Padam akaun: repo, API, S-17, ujian (F-19, BSD 3.7)
- [ ] 3.4 Kemas kini teks `/privasi` (S-10) dan `KEMASKINI_PRIVASI` (F-19, F-10)

### Fasa 4
- [ ] 4.1 Skema versi 5 (BSD 6); `src/lib/kuiz.js` (validasi, kira markah); repo + repo-palsu
- [ ] 4.2 API admin + kelulusan jenis `kuiz` + semakan pemilikan guru (F-15, S-14, S-22)
- [ ] 4.3 Editor kuiz di panel (F-15, S-22)
- [ ] 4.4 API pelajar, had cubaan, skrin S-08, butang di S-05; suis `kuiz_aktif` (F-16)
- [ ] 4.5 Tab keputusan + CSV (F-17)
- [ ] 4.6 Padam siri dan padam akaun termasuk data kuiz; ujian unit, D1, e2e

### Fasa 5
- [ ] 5.1 Syarat sijil tambah lulus kuiz, di server dan S-05 (F-14)
- [ ] 5.2 Reka bentuk sijil hitam emas; isi penandatangan (F-14, S-09)
- [ ] 5.3 Hidupkan Sijil, Kod kelas, Kuiz di S-21; cipta kod ujian di S-19 (F-13)

### Fasa 6
- [ ] 6.1 Jalankan Pelan Testing
- [ ] 6.2 Google: **Publish app** ke Production, daftar alamat `/privasi` di Branding
- [ ] 6.3 Serah ringkasan satu muka (alamat, panel, cara tambah kuliah/kuiz/kod)

## 6. Pelan Testing
| Ujian | Cara | Lulus bila |
|-------|------|-----------|
| Unit dan D1 | `npm test`, `npm run test:d1` | semua lulus |
| Aliran pelayar | `npm run test:e2e` | semua lulus |
| Login tiap role | akaun admin, guru, pelajar | menu betul |
| Akses tanpa kebenaran | pelajar panggil `/api/admin/*`; guru A buka kuiz guru B | 403/404 |
| Kuiz curang | periksa Network sebelum hantar; hantar kali ke-6 | tiada jawapan betul; 429 |
| Sijil curang | POST sijil tanpa lulus | 409 |
| Padam akaun | padam akaun ujian | tiada rekod tinggal; admin tak boleh dipadam |
| Mobile | telefon sebenar, video Drive juga | tiada skrol mendatar |
| Security | skill `pentest-checklist` selepas live | tiada isu high |

## 7. Deployment
1. Claude push ke `main`.
2. Cloudflare deploy sendiri; buka **Workers & Pages**, pilih `ruzprompt-lms`, pastikan **Success**.
3. Buka laman, tekan Ctrl+Shift+R (telefon: tutup dan buka semula).
4. Kalau gagal, salin beberapa baris akhir log kepada Claude.

## 8. Milestone
| Milestone | Tarikh sasaran | Pemilik | Status |
|-----------|----------------|---------|--------|
| M1 Laman live (Fasa 0-1) | belum ditetapkan | Dr. Ruz + Claude | belum |
| M2 Jenama + keselamatan (Fasa 2-3) | belum ditetapkan | Claude | belum |
| M3 Kuiz + sijil (Fasa 4-5) | belum ditetapkan | Claude | belum |
| M4 Dibuka kepada awam (Fasa 6) | belum ditetapkan | Dr. Ruz | belum |

## 9. Serahan & Revisi
Repo, alamat laman dan panel, ringkasan guna. Revisi: satu pusingan rupa/teks selepas Fasa 6. Add-on: item dalam PRD 6.

## 10. Risiko
| Risiko | Cara kurangkan |
|--------|----------------|
| Tersangkut di Google OAuth | satu langkah satu mesej, screenshot |
| Google masih Testing | task 6.2 wajib |
| CSP sekat log masuk atau video | Report-Only dahulu, uji |
| Had harian D1 | pantau dashboard |
| Perubahan skema rosakkan data | hanya tambah langkah baru, test D1 |
| Video Unlisted tersebar | jangan guna untuk bahan eksklusif |

---
## Arahan untuk AI coding tool (copy-paste)
> Baca 01-PRD.md hingga 06-IPD.md. Guna skill `lms-percuma` (templat dalam `assets/templat/`; jangan tulis semula dari kosong). Bina ikut IPD, mula Fasa 0 dan Fasa 1. Pandu saya satu langkah satu mesej sebab saya bukan orang IT. Jangan minta password atau kunci rahsia dalam chat. Selepas setiap fasa, berhenti, ringkaskan apa yang siap dan cara test, tunggu saya sahkan. Jangan ubah skop atau skema tanpa tanya, dan jangan sunting langkah skema lama.
