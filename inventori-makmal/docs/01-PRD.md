# PRD: Sistem Inventori Makmal

Tarikh: 06/12/2026 | Versi: 1.0 | Pemilik: Client makmal (nama perlu disahkan) | Developer: AnnurPro Solutions

## 1. Overview
Web app ringkas untuk satu stor makmal. Admin dan staf boleh tengok stok, tambah dan tolak barang, pinjam dan pulang, serta pantau unit yang ada tarikh luput atau servis. Dashboard tunjuk chart dan table. Frontend di Netlify (code di GitHub), backend Google Apps Script, database Google Sheet.

## 2. Masalah Semasa
Senarai barang ditulis tangan. Tiada rekod siapa ambil, bila, dan sebab. Tarikh luput (contoh first aid box 30/09/2027) senang terlepas pandang.

## 3. Product Goal
- Baki semua barang boleh disemak bila-bila masa dalam bawah 1 minit.
- 100% pergerakan barang ada rekod nama, tarikh dan sebab.
- Amaran luput, servis atau kalibrasi muncul sekurang-kurangnya 60 hari awal.
- Rekod satu transaksi di telefon siap dalam bawah 30 saat.

## 4. Pengguna & Role
| ID | Role | Siapa | Apa yang mereka perlu buat |
|----|------|-------|----------------------------|
| R-01 | Admin | Penyelia / penjaga stor | Semua fungsi, urus barang, unit, pengguna, tetapan |
| R-02 | Staf | Staf makmal | Lihat stok, stok masuk/keluar, pinjam dan pulang |

## 5. Features
| ID | Feature | Penerangan | Role | Keutamaan | Hasil yang dijangka |
|----|---------|-----------|------|-----------|---------------------|
| F-01 | Login | ID pengguna + PIN 6 digit, semakan role di server | R-01, R-02 | Wajib | Hanya pengguna berdaftar boleh masuk |
| F-02 | Dashboard | Kad KPI, 4 chart, table stok | R-01, R-02 | Wajib | Gambaran stok sekali pandang |
| F-03 | Senarai inventori | Cari, tapis kategori/jenis, butiran barang | R-01, R-02 | Wajib | Barang senang dicari |
| F-04 | Barang baharu & edit | Daftar, kemas kini, nyahaktif barang | R-01 | Wajib | Barang baharu masuk tanpa sentuh Sheet |
| F-05 | Stok masuk/keluar | Tambah dan tolak kuantiti dengan sebab | R-01, R-02 | Wajib | Baki auto dikira, ada log |
| F-06 | Pinjam & pulang | Rekod pinjaman, tarikh pulang, keadaan | R-01, R-02 | Wajib | Tahu barang di tangan siapa |
| F-07 | Unit berdaftar | Track satu-satu: no. siri, lokasi, luput/servis, status | R-01 (urus), R-02 (lihat) | Wajib | Setiap fire extinguisher dan first aid box ada rekod sendiri |
| F-08 | Alert | Stok rendah, luput, servis, kalibrasi, lewat pulang; email ringkasan harian | R-01, R-02 | Penting | Isu dikesan awal |
| F-09 | Sejarah & export | Log transaksi, tapis ikut tarikh, export CSV | R-01, R-02 | Penting | Senang buat laporan dan audit |
| F-10 | Urus pengguna & tetapan | Tambah staf, reset PIN, nyahaktif, set tempoh amaran | R-01 | Wajib | Admin urus sendiri |
| F-11 | Label QR | Cetak QR per barang/unit, scan terus ke butiran | R-01 | Tambahan | Add-on |

### Jenis barang
| Jenis | Cara kira | Contoh |
|---|---|---|
| `GUNA_HABIS` | Masuk dan keluar sahaja | Untuk barang baharu seperti glove atau bahan guna habis |
| `PINJAM` | Masuk/keluar + pinjam/pulang | Safety helmet, goggle, spanner, TDS meter, pH tester |
| `UNIT` | Setiap unit direkod satu-satu | Fire extinguisher, first aid box |

### Data awal
| Kod | Barang | Qty | Ukuran | Kategori | Jenis |
|---|---|---|---|---|---|
| BRG-001 | Safety helmet | 30 | unit | PPE | PINJAM |
| BRG-002 | Safety goggle | 22 | unit | PPE | PINJAM |
| BRG-003 | Fire extinguisher | 18 | unit | Kecemasan | UNIT |
| BRG-004 | Combination spanner | 2 | set | Hand Tools | PINJAM |
| BRG-005 | First aid box (luput 30/09/2027) | 3 | unit | Kecemasan | UNIT |
| BRG-006 | TDS meter | 1 | unit | Meter | PINJAM |
| BRG-007 | pH tester (pocket size) | 1 | unit | Meter | PINJAM |
| BRG-008 | PMT | 9 | unit | Belum disahkan | PINJAM |
| BRG-009 | PMD | 1 | unit | Belum disahkan | PINJAM |
| BRG-010 | PMA | 1 | unit | Belum disahkan | PINJAM |

## 6. Di Luar Skop
Banyak stor/lokasi, pembelian dan purchase order, kos aset dan susut nilai, kelulusan pinjaman berperingkat, mode offline, app native, upload gambar barang.

## 7. Kriteria Penerimaan
| Feature | Dianggap siap bila |
|---|---|
| F-01 | Login ikut role; 5 PIN salah mengunci akaun 15 minit; panggilan API tanpa token ditolak |
| F-02 | Angka KPI, chart dan table sama dengan data dalam Sheet selepas refresh |
| F-03 | Carian dan tapisan berfungsi di telefon tanpa skrol mendatar |
| F-04 | Admin daftar barang baharu dan terus muncul di dashboard; staf ditolak di server |
| F-05 | Tolak melebihi baki tersedia ditolak; setiap tindakan ada log |
| F-06 | Pinjam 5 helmet mengurangkan tersedia sebanyak 5; pulang sebahagian dikira betul |
| F-07 | 18 fire extinguisher dan 3 first aid box wujud sebagai unit berasingan; tukar status mengemas kini jumlah |
| F-08 | First aid box muncul dalam amaran bila baki hari kurang daripada tetapan |
| F-09 | Export CSV ikut julat tarikh boleh dibuka di Excel |
| F-10 | Admin boleh tambah staf dan reset PIN |

## 8. Andaian
1. PMT, PMD, PMA direkod ikut nama itu dahulu, jenis `PINJAM`; boleh diubah admin selagi belum ada transaksi pinjaman terbuka.
2. Kuantiti PMT dibaca sebagai 9 daripada tulisan tangan.
3. Ketiga-tiga first aid box luput pada 30/09/2027.
4. Staf boleh rekod stok masuk dan keluar. Pelupusan, pelarasan, barang baharu dan unit hanya admin.
5. Staf boleh pinjam dan pulang sendiri tanpa kelulusan admin.
6. Bawah 20 pengguna dan bawah 500 jenis barang.
7. Tiada logo atau warna client; palette dalam DBD ialah cadangan.

## 9. Soalan Terbuka
1. Maksud penuh PMT, PMD, PMA dan kategori masing-masing?
2. No. siri, lokasi, tarikh luput/servis setiap fire extinguisher?
3. Pelajar atau orang luar boleh jadi peminjam? (Reka bentuk sekarang benarkan nama ditaip, direkod oleh staf.)
4. Nama organisasi, logo, deadline dan budget?
5. Minimum stok setiap barang?

## 10. Changelog
| Tarikh | Perubahan |
|--------|-----------|
| 06/12/2026 | Versi 1.0 |
