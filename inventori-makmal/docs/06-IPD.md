# IPD: Sistem Inventori Makmal

## 1. Overview
Bina ikut fasa, setiap fasa boleh dibuka dan diuji. Backend dahulu, kemudian skrin. Akhirnya ialah sistem penuh yang live.

## 2. Goals
F-01 hingga F-10 lulus kriteria PRD seksyen 7, live di Netlify, data awal disahkan client, admin dah ditraining.

## 3. Prasyarat
| Perkara | Siapa sediakan |
|---|---|
| Akaun Google | Client |
| Akaun GitHub dan Netlify | Client atau AnnurPro |
| Nama organisasi, logo (jika ada) | Client |
| Maksud PMT/PMD/PMA, butiran unit, minimum stok | Client |
| Senarai staf (nama, ID, email) | Client |

## 4. Fasa Pelaksanaan
Anggaran jam ialah jangkaan kasar.

| Fasa | Kerja | Feature | Hasil yang boleh diuji | Anggaran |
|---|---|---|---|---|
| 0 | Sheet, Apps Script, `setupSystem()`, repo | asas semua | 8 tab, 10 barang, 21 unit | 1 jam |
| 1 | Auth dan rangka UI | F-01 | Login ikut role | 3 jam |
| 2 | Inventori dan barang baharu | F-03, F-04 | Daftar dan cari barang | 3 jam |
| 3 | Stok, pinjam, unit | F-05, F-06, F-07 | Baki betul selepas transaksi | 5 jam |
| 4 | Dashboard, alert, sejarah | F-02, F-08, F-09 | Chart, email, CSV | 4 jam |
| 5 | Pengguna, tetapan, QA, deploy, serahan | F-10, semua | Sistem live | 4 jam |
| Add-on | Label QR | F-11 | Scan buka butiran barang | 2 jam |

## 5. Senarai Task

### Fasa 0
- [ ] 0.1 Tulis `Setup.gs` dengan `setupSystem()` ikut BSD seksyen 6 (asas semua feature)
- [ ] 0.2 Run `setupSystem()`, semak tab dan data seed
- [ ] 0.3 Cipta repo ikut struktur TRD seksyen 4, termasuk `netlify.toml`

### Fasa 1
- [ ] 1.1 Router `doPost`, semakan token dan role, sanitize, lock (F-01; BSD seksyen 4)
- [ ] 1.2 `Auth.gs`: login, logout, changePin, kunci akaun, `resetAdminPin()` (F-01)
- [ ] 1.3 S-01 dan navigasi ikut role (F-01; AFD, DBD)

### Fasa 2
- [ ] 2.1 listItems, getItem, S-03 dan S-04 (F-03)
- [ ] 2.2 saveItem, deactivateItem, S-05, jana unit untuk jenis UNIT, AuditLog (F-04)

### Fasa 3
- [ ] 3.1 stockMove dan S-06 (F-05)
- [ ] 3.2 createLoan, returnLoan, listLoans dan S-07, termasuk pulang sebahagian (F-06)
- [ ] 3.3 listUnits, saveUnit dan S-08, kira semula jumlah (F-07)

### Fasa 4
- [ ] 4.1 getDashboard dalam satu panggilan, S-02 dengan 4 KPI, 4 chart, amaran, table (F-02)
- [ ] 4.2 Logik amaran dan `dailyJob` email (F-08)
- [ ] 4.3 S-09 dengan tapisan dan export CSV (F-09)

### Fasa 5
- [ ] 5.1 S-10: pengguna, reset PIN, tetapan, audit (F-10)
- [ ] 5.2 `weeklyBackup` dan header keselamatan (TRD seksyen 6)
- [ ] 5.3 Ujian seksyen 6, betulkan bug, deploy production
- [ ] 5.4 Manual 2 muka surat dan training

### Add-on
- [ ] A.1 getQrData dan butang cetak QR di S-04 (F-11), hanya jika client setuju

## 6. Pelan Testing
| Ujian | Cara | Lulus bila |
|---|---|---|
| Login setiap role | Login admin dan staf | Menu betul |
| Brute force | PIN salah 5 kali | Dikunci 15 minit |
| Akses tanpa kebenaran | Panggil saveItem dengan token staf; panggil getDashboard tanpa token | Ditolak server |
| Stok berlebihan | Keluar lebih daripada tersedia | Ditolak, baki kekal |
| Serentak | Dua telefon tolak barang sama | Baki tepat |
| Double submit | Hantar requestId sama dua kali | Satu rekod sahaja |
| Pulang sebahagian | Pinjam 5, pulang 3 baik 1 rosak | Baki pinjaman 1, jumlah kurang 1 |
| Formula injection | Nama barang bermula `=` | Disimpan sebagai teks |
| Alert | Set tarikh luput 10 hari lagi | Muncul di dashboard dan email |
| Mobile | Telefon 360px | Tiada skrol mendatar |
| Setup ulang | Run `setupSystem()` kali kedua | Tiada data pendua |

## 7. Deployment (langkah asas)

### A. Database dan backend
1. Buka drive.google.com > New > Google Sheets. Namakan `Inventori Makmal DB`.
2. Menu Extensions > Apps Script.
3. Cipta fail `Code`, `Auth`, `Inventory`, `Setup`, paste code, tekan Save.
4. Project Settings: set time zone Asia/Kuala_Lumpur.
5. Pilih function `setupSystem` di bahagian atas, tekan Run, beri permission.
6. Buka Execution log, salin PIN sementara admin.
7. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone. Tekan Deploy.
8. Salin URL yang hujungnya `/exec`.

### B. GitHub
1. github.com > New repository > `inventori-makmal`, pilih Private.
2. Paste URL tadi dalam `public/js/config.js`.
3. Add file > Upload files, drag semua folder, tekan Commit.

### C. Netlify
1. app.netlify.com > Add new project > Import from GitHub (label butang mungkin berbeza sikit).
2. Pilih repo. Build command kosongkan. Publish directory: `public`.
3. Tekan Deploy, buka link, login sebagai `admin`, tukar PIN.
4. Untuk ubahan seterusnya, test di branch `dev` dahulu, baru merge ke `main` (jimat credit).

### D. Bila ubah code Apps Script
Deploy > Manage deployments > ikon pensel > Version: New version > Deploy. URL kekal sama.

## 8. Milestone (cadangan, deadline client belum diberi)
| Milestone | Tarikh sasaran | Pemilik | Status |
|---|---|---|---|
| Client sahkan dokumen dan soalan terbuka | 09/12/2026 | Client | Belum |
| Fasa 0 hingga 2 | 12/12/2026 | AnnurPro | Belum |
| Fasa 3 dan 4 | 16/12/2026 | AnnurPro | Belum |
| Fasa 5, live dan training | 20/12/2026 | AnnurPro + Client | Belum |

## 9. Serahan & Revisi
Serahan: link sistem, repo, Sheet, manual ringkas, satu sesi training. Cadangan 2 pusingan revisi dalam skop PRD. Add-on: F-11 dan semua perkara di PRD seksyen 6.

## 10. Risiko
| Risiko | Cara kurangkan |
|---|---|
| Butiran unit lambat diberi | Live dengan tarikh kosong, label "Tiada tarikh" |
| Kiraan awal tak tepat | Kiraan fizikal sebelum go-live |
| Credit Netlify habis | Kurangkan production deploy, pantau usage |
| Apps Script lambat | Satu panggilan untuk dashboard, cache singkat |
| Staf lupa rekod | Borang pendek, semakan fizikal bulanan |

## Arahan untuk AI coding tool
> Baca 01-PRD.md hingga 06-IPD.md. Bina sistem mengikut IPD, mulakan dengan Fasa 0. Selepas setiap fasa, berhenti, ringkaskan apa yang siap dan cara untuk test, dan tunggu saya sahkan sebelum sambung fasa seterusnya. Jangan ubah skop atau skema tanpa tanya. Pengguna bukan orang IT, jadi beri langkah klik demi klik.
