# AFD: RuzPrompt LMS

## 1. Overview
Pelawat tengok siri di laman awam, daftar dengan Google, tonton kuliah satu persatu, jawab kuiz selepas khatam, kemudian dapat sijil. Guru dan admin urus semuanya di `/panel/`.

## 2. Senarai Skrin
| ID | Skrin (laluan) | Role | Feature | Tujuan | Data (rujuk BSD) |
|----|----------------|------|---------|--------|------------------|
| S-01 | Laman awam (`#/`) | R-01 | F-01, F-12, F-18 | Tarik pelawat | course, subject, kategori, tetapan |
| S-02 | Log masuk (`#/masuk`) | R-01 | F-02, F-20 | Daftar/masuk | pengguna, sesi |
| S-03 | Dashboard (`#/` selepas masuk) | R-02 | F-04 | Sambung belajar | progress |
| S-04 | Kuliah saya (`#/kuliah`) | R-02 | F-04, F-13 | Semua siri dan kemajuan | course, progress |
| S-05 | Halaman siri (`#/course/<slug>`) | R-01, R-02 | F-03, F-04, F-13, F-14, F-16 | Senarai kuliah, butang kuiz dan sijil | course, subject, guru, kuiz, kuiz_cubaan, sijil |
| S-06 | Halaman kuliah (`#/subject/<id>`) | R-01, R-02 | F-04, F-05, F-06, F-07 | Tonton, nota, soalan, lapor | subject, nota, soalan, laporan, progress |
| S-07 | Akaun (`#/akaun`) | R-02 | F-02, F-13, F-14 | Guna kod, senarai sijil, log keluar | pengguna, kod_daftar, sijil |
| S-08 | Kuiz (`#/kuiz/<slug>`) BARU | R-02 | F-16 | Jawab dan nampak markah | kuiz, kuiz_cubaan |
| S-09 | Sijil (`/sijil/<kod>`) | R-01, R-02 | F-14 | Cetak dan sahkan | sijil, tetapan |
| S-10 | Privasi (`/privasi`) | semua | F-10, F-19 | Dasar privasi | tetapan |
| S-11 | Artikel (`/artikel`) | R-01 | F-11 | Bacaan awam | artikel |
| S-12 | Panel: Siri dan kuliah | R-03, R-04 | F-03, F-05, F-08 | Urus kandungan | course, subject, nota, semakan |
| S-13 | Panel: Kategori | R-04 | F-03 | Urus kategori | kategori |
| S-14 | Panel: Kelulusan | R-04 | F-08, F-15 | Lulus/tolak termasuk kuiz | semakan, course, subject, nota, kuiz |
| S-15 | Panel: Soal jawab | R-03, R-04 | F-06 | Jawab, sorok | soalan |
| S-16 | Panel: Laporan | R-04 | F-07 | Urus aduan | laporan |
| S-17 | Panel: Pengguna | R-04 | F-09, F-19 | Cari, sekat, CSV, padam | pengguna |
| S-18 | Panel: Pasukan | R-04 | F-08, F-10 | Guru, profil, admin tambahan | guru, admin_tambahan |
| S-19 | Panel: Kod kelas | R-04 | F-13 | Cipta kod | kod_daftar, kod_guna |
| S-20 | Panel: Artikel | R-04 | F-11 | Tulis artikel | artikel |
| S-21 | Panel: Tetapan laman | R-04 | F-10, F-13, F-14, F-18 | Teks, warna, suis ciri | tetapan |
| S-22 | Panel: Kuiz siri (`#/kuiz/<courseId>`) BARU | R-03, R-04 | F-15, F-17 | Editor soalan dan keputusan | kuiz, kuiz_cubaan, pengguna, semakan |

## 3. Key User Journeys
### Pelawat ke pelajar (R-01, R-02)
1. Buka S-01, tonton kuliah pratonton di S-06.
2. Tekan kuliah lain, dibawa ke S-02.
3. Log masuk Google. Gagal: "Log masuk gagal. Cuba lagi." Disekat: "Akaun ini telah disekat".
4. Kembali ke halaman asal.

### Belajar sampai sijil (R-02)
1. S-05: pilih kuliah, tonton di S-06. YouTube auto khatam; Drive tekan **Tandakan selesai**.
2. Semua khatam: S-05 papar butang **Jawab kuiz**.
3. S-08: jawab semua, tekan **Hantar**.
4. Tak lulus: papar markah dan baki cubaan hari ini. Lulus: papar markah, soalan betul/salah dan huraian.
5. S-05: tekan **Dapatkan sijil**, sahkan nama, buka S-09, cetak/simpan PDF.

### Tebus kod kelas (R-02)
1. S-07, masukkan kod. 2. Sah: golongan naik, siri terbuka. 3. Salah 5 kali sejam: disekat sementara.

### Guru bina siri dan kuiz (R-03)
1. S-12 cipta siri dan kuliah, hantar.
2. S-22 tambah soalan, pilih jawapan betul, markah lulus, tekan **Hantar untuk kelulusan**.
3. Admin luluskan di S-14. Ditolak: guru nampak catatan, betulkan, hantar semula.
4. S-22 tab Keputusan: lihat markah, eksport CSV.

### Admin padam akaun (R-04)
1. S-17 cari emel, **Urus**, **Padam akaun**.
2. Taip semula emel untuk sahkan. 3. Data dipadam; tak boleh undo dari panel.

## 4. App Flow Diagram
```mermaid
flowchart TD
  S01[S-01 Laman awam] --> S05[S-05 Siri]
  S05 --> S06[S-06 Kuliah]
  S06 -->|perlu log masuk| S02[S-02 Log masuk]
  S02 --> S03[S-03 Dashboard]
  S03 --> S04[S-04 Kuliah saya]
  S04 --> S05
  S05 -->|siri terkunci| S07[S-07 Akaun / kod]
  S05 -->|semua khatam| S08[S-08 Kuiz]
  S08 -->|gagal| S05
  S08 -->|lulus| S05
  S05 -->|layak| S09[S-09 Sijil]
```

## 5. Navigasi
| Role | Menu |
|------|------|
| R-01 | Utama, Artikel, Log masuk, Privasi |
| R-02 | Utama, Kuliah saya, Akaun |
| R-03 | Panel: Siri saya (S-12, S-22), Soal jawab |
| R-04 | Panel: Siri, Kategori, Kelulusan, Soal jawab, Laporan, Pengguna, Pasukan, Kod golongan, Artikel, Tetapan laman |

## 6. Keadaan Khas
| Skrin | Keadaan | Paparan |
|-------|---------|---------|
| S-01 | Tiada siri terbit | "Kandungan akan datang" |
| S-05 | Belum khatam | Butang kuiz dikunci: "Khatamkan semua kuliah dahulu" |
| S-06 | Video gagal | Mesej dan butang cuba lagi / Lapor |
| S-08 | Had 5 cubaan | "Cuba lagi esok" |
| S-08 | Kuiz diubah masa sedang jawab | "Kuiz telah dikemas kini", muat semula |
| S-08 | Kuiz dimatikan/tiada | 404 |
| S-22 | Tiada soalan | Butang **Tambah soalan** |
| Semua | Loading, tiada rangkaian, tiada kebenaran | Ikut corak templat |

## 7. Notifikasi & Automasi
Tiada emel/WhatsApp. Panel papar lencana bilangan menunggu (kelulusan, soalan, laporan).
