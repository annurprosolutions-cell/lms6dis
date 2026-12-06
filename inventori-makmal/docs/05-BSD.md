# BSD: Sistem Inventori Makmal

## 1. Overview
Satu Google Spreadsheet private, dibaca dan ditulis hanya oleh Apps Script. Zon masa Asia/Kuala_Lumpur.

## 2. Data Model
```mermaid
erDiagram
  Users ||--o{ Sessions : ada
  Users ||--o{ Transactions : rekod
  Users ||--o{ Loans : rekod
  Items ||--o{ Units : mempunyai
  Items ||--o{ Transactions : bergerak
  Items ||--o{ Loans : dipinjam
  Units ||--o{ Transactions : terlibat
```

## 3. Sheet

### `Users` (F-01, F-10)
| Field | Jenis | Wajib | Unik | Default | Penerangan |
|---|---|---|---|---|---|
| user_id | text | ya | ya | - | ID login, huruf kecil |
| nama | text | ya | tidak | - | maks 80 |
| email | text | tidak | ya | - | untuk alert |
| role | enum | ya | tidak | STAF | ADMIN (R-01), STAF (R-02) |
| pin_hash | text | ya | tidak | - | SHA-256 |
| salt | text | ya | tidak | auto | unik per user |
| mesti_tukar_pin | bool | ya | tidak | TRUE | |
| gagal_login | number | ya | tidak | 0 | |
| kunci_hingga | datetime | tidak | tidak | - | |
| aktif | bool | ya | tidak | TRUE | |
| created_at | datetime | ya | tidak | now | |

### `Sessions` (F-01)
| Field | Jenis | Wajib | Penerangan |
|---|---|---|---|
| token_hash | text | ya | unik |
| user_id | text | ya | rujuk Users |
| expires_at | datetime | ya | +8 jam |
| created_at | datetime | ya | |

Sesi tamat dibuang setiap hari. Logout, reset PIN dan nyahaktif memadam sesi user.

### `Items` (F-02, F-03, F-04, F-05, F-06, F-07, F-08, F-11)
| Field | Jenis | Wajib | Default | Penerangan / Validasi |
|---|---|---|---|---|
| item_id | text | ya | auto | uuid |
| kod | text | ya | auto | BRG-001, unik; juga isi QR (F-11) |
| nama | text | ya | - | maks 120 |
| kategori | text | ya | - | mesti dalam senarai Settings |
| jenis | enum | ya | - | GUNA_HABIS, PINJAM, UNIT |
| ukuran | text | ya | unit | unit, set, kotak |
| qty_jumlah | integer | ya | 0 | >= 0 |
| qty_dipinjam | integer | ya | 0 | 0 hingga qty_jumlah |
| min_stok | integer | ya | 0 | 0 = tiada amaran |
| tarikh_kalibrasi | date | tidak | - | kalibrasi seterusnya |
| lokasi_rak | text | tidak | - | |
| nota | text | tidak | - | maks 500 |
| aktif | bool | ya | TRUE | nyahaktif, bukan padam |
| created_at, created_by, updated_at | datetime/text | ya | auto | |

Dikira, tidak disimpan: `tersedia = qty_jumlah - qty_dipinjam`. Untuk UNIT: `qty_jumlah` = unit berstatus AKTIF atau ROSAK; tersedia = unit AKTIF.

### `Units` (F-07, F-08, F-11)
| Field | Jenis | Wajib | Default | Penerangan |
|---|---|---|---|---|
| unit_id | text | ya | auto | uuid |
| item_id | text | ya | - | Items berjenis UNIT |
| kod_unit | text | ya | auto | FE-001, FA-001; unik |
| no_siri | text | tidak | - | |
| lokasi | text | tidak | - | |
| tarikh_luput | date | tidak | - | |
| tarikh_servis | date | tidak | - | servis/pemeriksaan seterusnya |
| status | enum | ya | AKTIF | AKTIF, ROSAK, LUPUS |
| nota | text | tidak | - | |
| updated_at, updated_by | datetime/text | ya | auto | |

### `Loans` (F-06, F-08)
| Field | Jenis | Wajib | Default | Penerangan |
|---|---|---|---|---|
| loan_id | text | ya | auto | |
| item_id | text | ya | - | jenis PINJAM |
| qty | integer | ya | - | 1 hingga tersedia |
| qty_baik, qty_rosak, qty_hilang | integer | ya | 0 | jumlah tak boleh lebih qty |
| peminjam_nama | text | ya | - | |
| peminjam_user_id | text | tidak | - | jika staf berdaftar |
| tarikh_pinjam | datetime | ya | now | |
| tarikh_jangka_pulang | date | ya | - | >= hari ini |
| tarikh_selesai | datetime | tidak | - | |
| tujuan | text | tidak | - | |
| status | enum | ya | TERBUKA | TERBUKA, SELESAI |
| created_by | text | ya | - | dari sesi |

### `Transactions` (F-02, F-05, F-06, F-07, F-09)
Append sahaja, tiada edit atau padam.

| Field | Jenis | Wajib | Penerangan |
|---|---|---|---|
| trx_id | text | ya | |
| request_id | text | ya | elak double submit |
| masa | datetime | ya | |
| item_id | text | ya | |
| unit_id | text | tidak | |
| loan_id | text | tidak | |
| jenis | enum | ya | BAKI_AWAL, MASUK, KELUAR, PINJAM, PULANG, UNIT_UBAH, PELARASAN |
| qty | integer | ya | positif; PELARASAN boleh negatif |
| baki_jumlah | integer | ya | qty_jumlah selepas transaksi |
| sebab | text | ya | |
| nota | text | tidak | |
| user_id | text | ya | dari sesi |

Peraturan: MASUK dan KELUAR tidak dibenarkan untuk UNIT. KELUAR tak boleh lebih tersedia. Pulang rosak/hilang menghasilkan PULANG dan KELUAR. Carta bulanan kira MASUK dan KELUAR sahaja.

### `Settings` (F-08, F-10)
| key | value awal |
|---|---|
| nama_organisasi | Makmal |
| hari_amaran | 60 |
| email_alert_aktif | TRUE |
| kategori | PPE, Kecemasan, Hand Tools, Meter, Belum disahkan, Lain-lain |
| backup_folder_id | diisi oleh setup |

### `AuditLog` (F-04, F-10)
| Field | Jenis | Penerangan |
|---|---|---|
| masa | datetime | |
| user_id | text | |
| tindakan | text | contoh ITEM_EDIT, USER_RESET_PIN |
| rujukan | text | id terlibat |
| butiran | text | tanpa PIN atau token |

## 4. Access Control
| Sheet | R-01 Admin | R-02 Staf |
|---|---|---|
| Users | CRU (tiada hash dihantar ke frontend) | tukar PIN sendiri |
| Sessions | tiada akses terus | tiada akses terus |
| Items | CRU, nyahaktif | R |
| Units | CRU | R |
| Loans | CRU semua | C, R semua, U yang berkaitan dirinya |
| Transactions | C, R, export | C (melalui tindakan dibenarkan), R, export |
| Settings | RU | R (kategori, hari_amaran) |
| AuditLog | R | - |

### Semakan setiap action
| action | Role | Feature |
|---|---|---|
| login | tanpa token | F-01 |
| logout, changePin | R-01, R-02 | F-01 |
| getDashboard | R-01, R-02 | F-02, F-08 |
| listItems, getItem | R-01, R-02 | F-03 |
| saveItem, deactivateItem | R-01 | F-04 |
| stockMove | R-01, R-02; sebab Lupus/Pelarasan R-01 | F-05 |
| createLoan, returnLoan, listLoans | R-01, R-02; return ikut pemilikan | F-06 |
| listUnits | R-01, R-02 | F-07 |
| saveUnit | R-01 | F-07 |
| listTransactions, exportCsv | R-01, R-02 | F-09 |
| listUsers, saveUser, resetPin, saveSettings, listAudit | R-01 | F-10 |
| getQrData (add-on) | R-01 | F-11 |

Jika `mesti_tukar_pin` TRUE, server hanya benarkan `changePin` dan `logout`. CSV export juga disanitize daripada formula injection.

## 5. Storan Fail
Tiada upload fail. Backup disimpan dalam folder Drive `Inventori Makmal - Backup`, nama `backup-YYYY-MM-DD`, akses pemilik sahaja.

## 6. Setup Function: `setupSystem()`
Run SEKALI dari Apps Script editor.

1. Cipta tab dan header baris 1:
   - `Users`: user_id, nama, email, role, pin_hash, salt, mesti_tukar_pin, gagal_login, kunci_hingga, aktif, created_at
   - `Sessions`: token_hash, user_id, expires_at, created_at
   - `Items`: item_id, kod, nama, kategori, jenis, ukuran, qty_jumlah, qty_dipinjam, min_stok, tarikh_kalibrasi, lokasi_rak, nota, aktif, created_at, created_by, updated_at
   - `Units`: unit_id, item_id, kod_unit, no_siri, lokasi, tarikh_luput, tarikh_servis, status, nota, updated_at, updated_by
   - `Loans`: loan_id, item_id, qty, qty_baik, qty_rosak, qty_hilang, peminjam_nama, peminjam_user_id, tarikh_pinjam, tarikh_jangka_pulang, tarikh_selesai, tujuan, status, created_by
   - `Transactions`: trx_id, request_id, masa, item_id, unit_id, loan_id, jenis, qty, baki_jumlah, sebab, nota, user_id
   - `Settings`: key, value
   - `AuditLog`: masa, user_id, tindakan, rujukan, butiran
2. Jana pepper dalam `PropertiesService` jika belum ada.
3. Seed akaun `admin` dengan PIN sementara rawak, dipaparkan sekali dalam Execution log. Tiada PIN ditulis dalam code.
4. Seed `Settings`.
5. Seed 10 barang (jadual PRD seksyen 5) dengan transaksi BAKI_AWAL.
6. Seed 18 unit `FE-001` hingga `FE-018` (tarikh kosong) dan 3 unit `FA-001` hingga `FA-003` (tarikh_luput 30/09/2027).
7. Freeze header, dropdown validation untuk enum, format tarikh dd/MM/yyyy.
8. Cipta folder backup dan trigger: `dailyJob` (alert dan buang sesi tamat), `weeklyBackup`.

Idempotent: tab, seed dan trigger yang sudah wujud tidak dicipta semula atau dipadam.

## 7. Migrasi Data Sedia Ada
Data tulisan tangan dimasukkan melalui seed. Selepas setup, client buat kiraan fizikal, sahkan jumlah (terutama PMT = 9), dan admin betulkan melalui PELARASAN. Lengkapkan butiran unit di S-08.

## 8. Backup & Retention
Backup mingguan, simpan 8 salinan. Transaksi dan pinjaman disimpan 3 tahun (cadangan), kemudian diarkib.

## Andaian & Soalan Terbuka
Sama seperti PRD seksyen 8 dan 9.
