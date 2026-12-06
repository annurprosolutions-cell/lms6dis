# PRD: RuzPrompt LMS
Tarikh: 06/12/2026 | Versi: 1.0 | Pemilik: Dr. Ruz (RuzPrompt), annurprosolutions@gmail.com 1

## 1. Overview
RuzPrompt LMS ialah laman kelas dalam talian percuma untuk latihan AI dan SME. Orang awam yang ada akaun Gmail boleh daftar, tonton kuliah video, buka nota PDF, bertanya soalan, jawab kuiz dan dapat sijil. Sistem dibina atas templat skill `lms-percuma` (jangan tulis semula dari kosong), ditambah kuiz, tema hitam emas dan pembaikan privasi/keselamatan.

## 2. Masalah Semasa
(Andaian) Bahan latihan bertaburan di WhatsApp, YouTube dan Drive. Tiada rekod siapa dah habis belajar, tiada ujian kefahaman dan sijil dibuat manual.

## 3. Product Goal
1. Peserta baru boleh daftar dan mula tonton dalam masa kurang 2 minit.
2. Kemajuan, markah kuiz dan sijil direkod automatik, 0 kerja manual untuk keluarkan sijil.
3. Pemilik boleh tambah siri, kuliah dan kuiz sendiri tanpa sentuh kod.
4. Kos hosting RM0 pada pelan percuma Cloudflare, selagi dalam had harian.

## 4. Pengguna & Role
| ID | Role | Siapa | Apa yang mereka buat |
|----|------|-------|----------------------|
| R-01 | Pelawat | Orang awam belum log masuk | Lihat senarai siri, tonton kuliah pratonton, baca artikel |
| R-02 | Pelajar | Orang awam log masuk Google | Tonton, nota, soal jawab, lapor, kuiz, sijil, tebus kod kelas |
| R-03 | Guru | Pengajar yang admin tambah | Urus siri sendiri, kuiz, jawab soalan. Terbit perlu kelulusan |
| R-04 | Admin | annurprosolutions@gmail.com (dan admin tambahan) | Semua |

## 5. Features
Status "Templat" = dah ada dan diuji dalam templat. "Ubah" = ubah suai kecil. "Baru" = perlu dibina.

| ID | Feature | Penerangan | Role | Keutamaan | Status | Hasil dijangka |
|----|---------|-----------|------|-----------|--------|----------------|
| F-01 | Laman awam | Hero, senarai siri, penapis kategori, kuliah pratonton | R-01 | Wajib | Templat | Pelawat nampak kandungan sebelum daftar |
| F-02 | Daftar/log masuk Google | Sesi 30 hari, log keluar semua peranti | R-01, R-02 | Wajib | Templat | Tiada kata laluan disimpan |
| F-03 | Siri, kuliah, kategori | Draf/terbit, thumbnail Drive, susunan | R-03, R-04 | Wajib | Templat | Kandungan diurus dari panel |
| F-04 | Tonton dan khatam | YouTube (auto khatam) atau Drive (butang) | R-01, R-02 | Wajib | Templat | Kemajuan tersimpan |
| F-05 | Nota PDF dan rujukan | Pautan fail Drive, teks rujukan | R-02, R-03, R-04 | Wajib | Templat | Nota hanya untuk yang layak |
| F-06 | Soal jawab | Had 5 soalan sehari, nampak awam selepas dijawab | R-02, R-03, R-04 | Penting | Templat | Soalan dimoderasi |
| F-07 | Lapor kandungan | Pelajar lapor, admin urus status | R-02, R-04 | Penting | Ubah (label) | Aduan direkod |
| F-08 | Guru dan kelulusan | Admin tambah guru, lulus/tolak kandungan | R-03, R-04 | Penting | Templat | Tiada terbit tanpa semakan |
| F-09 | Urus pengguna | Cari, eksport CSV, sekat | R-04 | Penting | Templat | Admin tahu siapa daftar |
| F-10 | Tetapan laman | Nama, teks, penafian, privasi, profil guru | R-04 | Wajib | Templat | Teks diubah tanpa kod |
| F-11 | Artikel | Artikel awam untuk SEO | R-01, R-04 | Tambahan | Templat | Sedia bila perlu |
| F-12 | PWA | Pasang di telefon | R-01, R-02 | Penting | Templat | Ikon di skrin utama |
| F-13 | Kod kelas | Siri terhad untuk kumpulan: Umum, Peserta Kelas, Peserta Premium | R-02, R-04 | Wajib | Ubah (label, hidupkan) | Kelas tertutup tanpa bayaran dalam sistem |
| F-14 | Sijil | Sijil bercetak dengan kod; syarat: khatam semua kuliah DAN lulus kuiz (jika ada) | R-02, R-04 | Wajib | Ubah | Sijil automatik |
| F-15 | Bina kuiz | Satu kuiz setiap siri, soalan MCQ, markah lulus, kelulusan untuk guru | R-03, R-04 | Wajib | Baru | Kuiz dibina dari panel |
| F-16 | Jawab kuiz | Buka selepas khatam, disemak di server, had 5 cubaan sehari | R-02 | Wajib | Baru | Markah serta-merta |
| F-17 | Keputusan kuiz | Senarai markah setiap siri, eksport CSV | R-03, R-04 | Penting | Baru | Boleh buat laporan kelas |
| F-18 | Tema Hitam Emas | Jenama RuzPrompt, ikon, warna | R-01 hingga R-04 | Wajib | Baru (warna) | Rupa ikut jenama |
| F-19 | Padam akaun | Admin padam akaun dan data pelajar atas permintaan | R-04 | Penting | Baru | Janji di /privasi boleh ditunaikan |
| F-20 | Pengerasan keselamatan | Verify token Google (JWT) di server, security headers | semua | Penting | Baru | Sesuai untuk dibuka kepada awam |

## 6. Di Luar Skop
Bayaran/yuran/langganan (kalau perlu, projek lain guna skill `lms`), tugasan muat naik, kehadiran, soalan esei atau markah manual, bank soalan rawak, had masa kuiz, emel/WhatsApp automatik, muat naik video terus ke laman, aplikasi Play Store/App Store.

## 7. Kriteria Penerimaan
| Feature | Siap bila |
|---------|-----------|
| F-01 | Pelawat boleh tonton 1 kuliah pratonton di telefon |
| F-02 | Akaun Gmail bukan admin boleh daftar selepas Google di Production |
| F-03 | Admin cipta kategori, siri, kuliah dan terbit tanpa ralat |
| F-04 | Video YouTube tamat, kuliah ditanda khatam sendiri |
| F-05 | Pelawat tak boleh buka nota; pelajar layak boleh |
| F-10 | Tukar nama dan penafian di panel, laman berubah |
| F-13 | Siri "Peserta Kelas" tak boleh ditonton tanpa kod sah |
| F-14 | Butang sijil hanya jalan bila khatam dan lulus kuiz; cuba terus melalui API ditolak |
| F-15 | Kuiz guru tak muncul kepada pelajar sebelum admin luluskan |
| F-16 | Jawapan betul tak wujud dalam respons API sebelum hantar; cubaan ke-6 hari sama ditolak |
| F-18 | Semua skrin hitam emas, teks boleh dibaca pada lebar 390px |

## 8. Andaian
1. Nama laman "RuzPrompt", nama pendek "RuzPrompt", nama Worker `ruzprompt-lms`.
2. Kuiz satu setiap siri, MCQ satu jawapan betul, maksimum 30 soalan, markah lulus lalai 70%.
3. Pelajar kena khatam semua kuliah dalam siri sebelum jawab kuiz.
4. Sijil ditandatangani "Dr. Ruz (Ts. Ruzbihan Bakhtiar)", jawatan "Pengasas, RuzPrompt".
5. Nama golongan: Umum, Peserta Kelas, Peserta Premium.
6. F-19 dan F-20 tak diminta secara terus; ditambah sebab jurang dalam templat. Boleh buang.
7. Tiada R2 (tak perlu daftar kad). Nota guna pautan Drive.
8. Alamat awal `workers.dev`, belum domain sendiri.

## 9. Soalan Terbuka
1. Ada deadline pelancaran?
2. Nak domain sendiri (contoh subdomain di bawah domain AnnurPro)?
3. Ada logo RuzPrompt (PNG)? Muat naik logo di panel perlu R2; tanpa R2, logo kena dimasukkan sebagai fail ikon dalam kod.
4. Siapa guru lain selain Dr. Ruz, kalau ada?

## 10. Changelog
| Tarikh | Perubahan |
|--------|-----------|
| 06/12/2026 | Versi 1.0 |
