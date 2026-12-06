# AFD: Sistem Inventori Makmal

## 1. Overview
Pengguna login, terus nampak dashboard dengan amaran. Dari situ cari barang, rekod masuk/keluar atau pinjam/pulang. Admin tambah barang, unit dan pengguna.

## 2. Senarai Skrin
| ID | Skrin | Role | Feature | Tujuan | Data (rujuk BSD) |
|----|-------|------|---------|--------|------------------|
| S-01 | Login & tukar PIN | R-01, R-02 | F-01 | Masuk sistem | Users, Sessions |
| S-02 | Dashboard | R-01, R-02 | F-02, F-08 | Ringkasan | Items, Units, Loans, Transactions, Settings |
| S-03 | Senarai Inventori | R-01, R-02 | F-03 | Cari barang | Items |
| S-04 | Butiran Barang | R-01, R-02 | F-03, F-05, F-06, F-07, F-09, F-11 (add-on) | Maklumat dan tindakan | Items, Units, Loans, Transactions |
| S-05 | Barang Baharu / Edit | R-01 | F-04 | Urus barang | Items, Units |
| S-06 | Stok Masuk/Keluar | R-01, R-02 | F-05 | Tambah/tolak | Items, Transactions |
| S-07 | Pinjam & Pulang | R-01, R-02 | F-06 | Urus pinjaman | Items, Loans, Transactions |
| S-08 | Unit Berdaftar | R-01 (urus), R-02 (lihat) | F-07, F-08 | Track satu-satu | Units, Items |
| S-09 | Sejarah & Export | R-01, R-02 | F-09 | Log dan CSV | Transactions |
| S-10 | Pengguna & Tetapan | R-01 | F-10, F-08 | Urus akaun dan amaran | Users, Settings, AuditLog |

### Kandungan Dashboard (S-02)
| Komponen | Isi |
|---|---|
| 4 kad KPI | Jenis barang aktif; jumlah kuantiti; sedang dipinjam; bilangan amaran |
| Chart 1: stacked bar mendatar | Tersedia vs dipinjam setiap barang (UNIT: aktif vs rosak) |
| Chart 2: donut | Bilangan jenis barang ikut kategori (elak campur "unit" dengan "set") |
| Chart 3: bar bulanan | Stok masuk vs keluar, 6 bulan |
| Chart 4: donut | Status unit: OK, hampir luput, luput, tiada tarikh, rosak |
| Panel amaran | Stok rendah, luput/servis, kalibrasi, lewat pulang |
| Table stok | Kod, nama, kategori, jumlah, dipinjam, tersedia, status; carian dan sort |

## 3. Key User Journeys

### Login pertama (R-01, R-02)
1. Buka S-01, isi ID dan PIN sementara.
2. Server semak. Gagal: "ID atau PIN salah". 5 kali gagal: dikunci 15 minit.
3. Wajib set PIN baharu, kemudian ke S-02.

### Tambah/tolak stok (R-01, R-02)
1. S-02 > butang "Masuk/Keluar" > S-06.
2. Pilih barang bukan jenis UNIT, pilih Masuk atau Keluar, kuantiti, sebab.
   - Masuk: Belian, Sumbangan, Lain-lain
   - Keluar: Digunakan, Rosak, Hilang, Lain-lain
   - Admin sahaja: Lupus, Pelarasan
3. Sahkan. Server semak baki. Tak cukup: mesej ralat, tiada rekod dibuat.
4. Toast berjaya, baki baharu dipaparkan.

### Pinjam dan pulang (R-02)
1. S-07 tab Pinjam: pilih barang PINJAM, kuantiti, nama peminjam (default diri sendiri), tarikh jangka pulang, tujuan.
2. Sahkan. Tersedia berkurang.
3. Tab Pulang: pilih pinjaman terbuka, isi kuantiti baik, rosak, hilang.
4. Rosak/hilang ditolak daripada jumlah dan dilog. Baki belum pulang kekal terbuka.
5. R-02 boleh pulangkan pinjaman yang dia sendiri rekod atau pinjam; R-01 boleh semua.

### Barang baharu (R-01)
1. S-03 > "Barang Baharu" > S-05.
2. Isi nama, kategori, jenis, ukuran, kuantiti awal, minimum stok, tarikh kalibrasi (jika ada).
3. Jika nama sama wujud: amaran.
4. Jika jenis UNIT: sistem jana unit ikut kuantiti awal, admin lengkapkan di S-08.
5. Simpan, ke S-04.

### Urus unit (R-01)
1. S-08, tapis ikut barang atau status.
2. Edit no. siri, lokasi, tarikh luput, tarikh servis seterusnya, status.
3. "Tambah unit" menambah jumlah; status LUPUS menolak jumlah. Ini cara tambah/tolak untuk jenis UNIT.

### Pengguna (R-01)
1. S-10 > "Tambah pengguna", isi nama, ID, email, role.
2. PIN sementara dipaparkan sekali sahaja untuk diberi kepada staf.

## 4. App Flow Diagram
```mermaid
flowchart TD
  S01[S-01 Login] -->|gagal| S01
  S01 -->|berjaya| S02[S-02 Dashboard]
  S02 --> S03[S-03 Inventori]
  S02 --> S06[S-06 Masuk/Keluar]
  S02 --> S07[S-07 Pinjam/Pulang]
  S02 --> S08[S-08 Unit]
  S02 --> S09[S-09 Sejarah]
  S03 --> S04[S-04 Butiran]
  S04 --> S06
  S04 --> S07
  S04 --> S08
  S03 -->|admin| S05[S-05 Barang Baharu/Edit]
  S05 --> S04
  S02 -->|admin| S10[S-10 Pengguna/Tetapan]
  S02 -->|token tamat| S01
```

## 5. Navigasi
| Menu | R-01 | R-02 |
|---|---|---|
| Dashboard, Inventori, Masuk/Keluar, Pinjam, Unit, Sejarah | Ya | Ya |
| Barang Baharu, Pengguna & Tetapan | Ya | Tidak |

Telefon: bottom nav (Dashboard, Inventori, Masuk/Keluar, Pinjam, Lagi). Desktop: sidebar kiri.

## 6. Keadaan Khas
- Empty: "Belum ada rekod" dengan butang tindakan yang sesuai role.
- Loading: skeleton; butang simpan disabled semasa hantar.
- Ralat rangkaian: mesej dan butang "Cuba lagi" (guna `requestId` sama).
- Token tamat: kembali ke S-01 dengan mesej.
- Tiada kebenaran: "Anda tiada akses" (server pulangkan `FORBIDDEN`).
- Telefon: table jadi senarai kad.

## 7. Notifikasi & Automasi
| Bila | Apa | Kepada |
|---|---|---|
| Setiap hari sekitar 8.00 pagi, hanya jika ada amaran | Email ringkasan stok rendah, luput/servis, kalibrasi, lewat pulang | R-01 yang ada email |
| Setiap minggu | Backup Sheet | Folder Drive |
