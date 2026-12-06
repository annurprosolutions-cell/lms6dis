# BSD: RuzPrompt LMS

## 1. Overview
Cloudflare D1. Templat sudah ada 18 jadual (versi skema 1 hingga 4). Projek ini tambah 2 jadual (versi 5).

## 2. Data Model
```mermaid
erDiagram
  kategori ||--o{ course : mengumpul
  course ||--o{ subject : ada
  course ||--o| kuiz : ada
  kuiz ||--o{ kuiz_cubaan : dijawab
  pengguna ||--o{ kuiz_cubaan : buat
  pengguna ||--o{ progress : rekod
  subject ||--o{ progress : dikhatam
  subject ||--o{ nota : ada
  subject ||--o{ soalan : ditanya
  subject ||--o{ laporan : dilapor
  pengguna ||--o{ sesi : ada
  pengguna ||--o{ sijil : terima
  kod_daftar ||--o{ kod_guna : ditebus
```

## 3. Jadual
### 3.1 Sedia ada (definisi penuh: `src/skema.js`; jangan sunting langkah lama)
| Jadual | Lajur utama | Feature |
|--------|-------------|---------|
| tetapan | kunci, nilai | F-10, F-13, F-14, F-18 |
| pengguna | emel, google_sub, nama, peranan, golongan, golongan_tamat, disekat | F-02, F-09, F-13, F-19 |
| sesi | token_hash, pengguna_id, tamat_pada | F-02, F-20 |
| course | tajuk, slug, huraian, status, golongan, guru_emel, kategori_id, thumbnail | F-01, F-03, F-13 |
| subject | course_id, tajuk, video_sumber, video_id, pratonton, status, rujukan, thumbnail | F-01, F-03, F-04, F-05 |
| kategori | nama, slug, urutan | F-01, F-03 |
| progress | pengguna_id, subject_id, selesai_pada | F-04 |
| nota | subject_id, nama, sumber, drive_id, status | F-05 |
| soalan | subject_id, pengguna_id, teks, jawapan, tersembunyi | F-06 |
| laporan | subject_id, soalan_id, pengguna_id, sebab, catatan, status | F-07 |
| guru | emel, nama, kelayakan, institusi, bio, gambar | F-08, F-10 |
| admin_tambahan | emel, ditambah_oleh | F-08 |
| semakan | jenis, sasaran_id, course_id, guru_emel, perubahan | F-08, F-15 |
| artikel | slug, tajuk, isi, status | F-11 |
| kod_daftar | kod, golongan, bulan_akses, had_guna, tamat_pada, aktif | F-13 |
| kod_guna | kod_id, pengguna_id | F-13 |
| kod_cubaan | pengguna_id, masa | F-13 |
| sijil | kod, pengguna_id, course_id, nama, tajuk_course, guru | F-14 |

Kunci golongan dalam database kekal `awam`, `pelajar`, `ahli`; hanya label jadi Umum, Peserta Kelas, Peserta Premium.
Sebab laporan `kebencian-takfir` kekal sebagai kunci; label jadi "Kandungan tidak sesuai".

### 3.2 `kuiz` (BARU. F-15, F-16)
| Field | Jenis | Wajib | Unik | Default | Penerangan |
|-------|-------|-------|------|---------|------------|
| id | INTEGER | ya | ya | auto | PK |
| course_id | INTEGER ref course | ya | ya | - | satu kuiz setiap siri |
| tajuk | TEXT | ya | tidak | - | 1-120 aksara |
| markah_lulus | INTEGER | ya | tidak | 70 | 1-100 |
| soalan | TEXT (JSON) | ya | tidak | '[]' | 1-30 item untuk terbit: `{teks, pilihan[2..5], jawapan(index), huraian?}` |
| status | TEXT | ya | tidak | 'draf' | draf, menunggu, terbit |
| versi | INTEGER | ya | tidak | 1 | naik setiap kali kuiz terbit berubah |
| catatan_semakan | TEXT | tidak | tidak | - | sebab ditolak |
| dicipta_pada, dikemas_kini_pada | TEXT ISO | ya | tidak | now | UTC |

Soalan disimpan sebagai JSON dalam satu baris supaya simpan kuiz tak cecah had 50 query. Had badan request 50,000 aksara.

### 3.3 `kuiz_cubaan` (BARU. F-14, F-16, F-17)
| Field | Jenis | Wajib | Default | Penerangan |
|-------|-------|-------|---------|------------|
| id | INTEGER | ya | auto | PK |
| kuiz_id | INTEGER ref kuiz | ya | - | |
| pengguna_id | INTEGER ref pengguna | ya | - | |
| kuiz_versi | INTEGER | ya | - | versi yang dijawab |
| jawapan | TEXT (JSON) | ya | - | index pilihan |
| bil_betul, bil_soalan | INTEGER | ya | - | |
| markah | INTEGER | ya | - | bundarkan ke bawah, 0-100 |
| lulus | INTEGER | ya | 0 | 1 jika markah >= markah_lulus |
| dihantar_pada | TEXT ISO | ya | now | |

Index: `(pengguna_id, kuiz_id, dihantar_pada)`, `(kuiz_id)`.

### 3.4 Peraturan business
- Boleh jawab bila: log masuk, golongan layak, `kuiz_aktif = ya`, kuiz terbit, semua kuliah terbit dalam siri khatam.
- Had 5 cubaan sehari (hari Malaysia), disemak dalam satu `INSERT ... SELECT ... WHERE count < 5`.
- Sijil: semua kuliah khatam, dan jika siri ada kuiz terbit serta `kuiz_aktif = ya`, ada sekurang-kurangnya satu cubaan lulus. Sijil lama tak ditarik balik.
- Ubahan guru pada kuiz terbit masuk `semakan` (jenis `kuiz`); versi lama kekal sehingga diluluskan.
- Padam siri turut padam `kuiz` dan `kuiz_cubaan` (ubah `padamCourse` dalam `src/repo.js`).

### 3.5 Tetapan baru/diubah (`src/lib/tetapan.js`)
| Kunci | Default | Nota |
|-------|---------|------|
| kuiz_aktif | 'tidak' | dimatikan = API kuiz pulang 404 |
| sijil_aktif, kod_aktif | 'tidak' | dihidupkan di S-21 |
| warna | 'emas' | F-18 |

### 3.6 API baru
| Laluan | Role | Fungsi |
|--------|------|--------|
| GET `/api/course/<slug>/kuiz` | R-02 | soalan dan pilihan sahaja |
| POST `/api/course/<slug>/kuiz` `{versi, jawapan}` | R-02 | markah; per soalan dan huraian hanya jika lulus. 409 belum khatam / versi berubah, 429 had |
| GET/PUT/DELETE `/api/admin/course/<id>/kuiz` | R-03 (siri sendiri), R-04 | urus kuiz |
| GET `/api/admin/course/<id>/kuiz/keputusan` dan `/eksport` | R-03 (siri sendiri), R-04 | markah; CSV dengan perlindungan formula |
| DELETE `/api/admin/pengguna/<id>` `{sahkan_emel}` | R-04 | padam akaun (F-19) |

### 3.7 Padam akaun (F-19)
Dalam satu `db.batch`: laporan yang merujuk soalan pengguna, kemudian `laporan`, `soalan`, `progress`, `sijil`, `kuiz_cubaan`, `kod_guna`, `kod_cubaan`, `sesi`, `pengguna`. Tak boleh padam admin utama, diri sendiri, atau guru/admin tambahan yang belum dibuang daripada Pasukan. Salinan dalam Time Travel luput selepas 7 hari.

## 4. Access Control
C=cipta, R=baca, U=ubah, D=padam. "sendiri" = rekod atau siri sendiri.

| Table | R-01 Pelawat | R-02 Pelajar | R-03 Guru | R-04 Admin |
|-------|--------------|--------------|-----------|------------|
| course, subject, nota | R terbit (nota tidak; video pratonton) | R terbit ikut golongan | CRU sendiri (terbit perlu lulus) | CRUD |
| kategori | R | R | R | CRUD |
| pengguna | - | R/U sendiri (terhad) | - | R U D |
| sesi | C (log masuk) | D sendiri | D sendiri | D |
| progress | - | CR sendiri | - | D (padam akaun) |
| soalan | R dijawab pada pratonton | CR, D sendiri belum dijawab | R U siri sendiri | CRUD |
| laporan | - | C | - | R U |
| kuiz | - | R terbit tanpa jawapan | CRUD siri sendiri (terbit perlu lulus) | CRUD |
| kuiz_cubaan | - | CR sendiri | R siri sendiri (tanpa emel) | R D |
| sijil | R satu melalui kod | CR sendiri | - | R D |
| kod_daftar, kod_guna | - | tebus sahaja | - | CRUD |
| kod_cubaan | - | dicatat server | - | D |
| guru | R profil tanpa emel | R profil | R | CRUD |
| admin_tambahan | - | - | - | admin utama sahaja |
| semakan | - | - | C R sendiri | R D |
| artikel | R terbit | R terbit | - | CRUD |
| tetapan | R nilai awam | R nilai awam | - | R U |

Semua semakan dibuat dalam `src/worker.js`, `src/pelajar-api.js`, `src/admin-api.js`. Semua SQL dalam `src/repo.js`; setiap kaedah baru ditambah juga dalam `test/repo-palsu.js`. Laluan admin `course` sedia dibenarkan untuk guru, jadi sub-laluan kuiz **wajib** semak pemilikan siri.

## 5. Storan Fail
Google Drive (nota, gambar), perkongsian "Anyone with the link". Sesiapa yang ada pautan boleh buka di luar laman, jadi jangan letak bahan sulit. R2 tak digunakan.

## 6. Setup
Pangkalan data pasang sendiri pada request pertama (`pastikanSkema` dalam `src/skema.js`). Ini ganti `setupSystem()`: pemilik tak perlu run apa-apa atau tulis SQL. Tambah satu tatasusunan baru di hujung `LANGKAH`:
- `CREATE TABLE IF NOT EXISTS kuiz (...)`
- `CREATE TABLE IF NOT EXISTS kuiz_cubaan (...)`
- dua index di atas

Tiada data seed. Selamat dijalankan semula.

## 7. Migrasi Data
Tiada (projek baru).

## 8. Backup & Retention
Time Travel 7 hari. Seminggu sekali: eksport CSV pengguna dan keputusan kuiz. Sebelum deploy versi skema baru, catat masa untuk restore point. Data disimpan selagi akaun wujud.
