# Manual Ringkas: Sistem Inventori Makmal

Buka link sistem yang diberi admin (contoh `inventori-makmal-xxx.netlify.app`). Boleh guna telefon atau komputer. Di telefon, menu ada di bawah skrin; menu lain di bawah **Lagi**.

## Muka surat 1: Untuk semua staf

### Log masuk
1. Taip **ID pengguna** dan **PIN 6 digit** yang admin beri.
2. Kali pertama, sistem minta tukar PIN. Pilih PIN yang anda ingat tetapi bukan `111111`, `123456` atau tarikh lahir.
3. Sesi tamat selepas 8 jam. Login semula bila diminta.
4. PIN salah 5 kali, akaun dikunci 15 minit. Lupa PIN, minta admin **Reset PIN**.

### Dashboard
Paparan pertama selepas login: jumlah jenis barang, jumlah kuantiti, barang sedang dipinjam dan bilangan amaran. Kotak **Amaran** senaraikan perkara yang perlu tindakan: stok rendah, hampir luput, servis atau kalibrasi hampir tiba, dan pinjaman lewat. Klik amaran untuk buka barang itu.

### Cari barang (Inventori)
Taip kod, nama atau lokasi rak dalam kotak carian. Tapis ikut kategori, jenis atau status. Klik nama barang untuk lihat baki, unit, pinjaman dan sejarah.

### Stok masuk atau keluar (Masuk/Keluar)
Untuk barang **Guna habis** dan **Pinjam**.
1. Pilih **Barang**. Baki semasa dipaparkan.
2. Pilih **Masuk** (hijau) atau **Keluar** (merah).
3. Isi **Kuantiti** guna butang - dan + atau taip terus.
4. Pilih **Sebab**. Masuk: Belian, Sumbangan, Lain-lain. Keluar: Digunakan, Rosak, Hilang, Lain-lain. Jika pilih Lain-lain, nota wajib diisi.
5. Semak kotak "Jumlah selepas ini", kemudian tekan **Sahkan stok masuk** atau **Sahkan stok keluar**.

Sistem tidak benarkan keluar lebih daripada baki tersedia.

### Pinjam barang (Pinjam & Pulang > tab Pinjam)
1. Pilih **Barang** dan **Kuantiti**.
2. Peminjam: **Saya sendiri**, atau **Orang lain** dan taip nama penuh (contoh pelajar).
3. Pilih **Tarikh jangka pulang** (default 7 hari), isi **Tujuan** jika perlu.
4. Tekan **Sahkan pinjaman**.

### Pulang barang (tab Pulang)
1. Cari pinjaman, tekan **Pulang**.
2. Isi berapa **Baik**, **Rosak** dan **Hilang**. Boleh pulang sebahagian dahulu; baki kekal sebagai pinjaman terbuka.
3. Tekan **Sahkan pemulangan**. Barang rosak atau hilang ditolak daripada jumlah stok.

Pinjaman yang lepas tarikh jangka pulang akan muncul sebagai amaran **Lewat pulang**.

### Unit berdaftar dan sejarah
- **Unit**: senarai barang yang direkod satu-satu (contoh fire extinguisher FE-001) dengan no. siri, tarikh luput dan tarikh servis.
- **Sejarah**: pilih **Dari**, **Hingga**, barang dan jenis, tekan **Tapis**. **Muat turun CSV** untuk buka dalam Excel.

### Jika ada masalah
- "Tidak dapat sambung": semak internet, tekan **Cuba lagi**. Sistem tidak akan rekod dua kali walaupun anda tekan Cuba lagi.
- "Baki tersedia tidak cukup": orang lain mungkin baru ambil barang sama. Semak baki terkini.
- Lain-lain masalah, ambil screenshot dan hantar kepada admin.

---

## Muka surat 2: Untuk admin

Admin boleh buat semua kerja staf, ditambah perkara di bawah.

### Daftar barang baharu (Barang Baharu)
1. Isi **Nama barang** dan **Kategori**.
2. Pilih **Jenis**:
   - **Guna habis**: masuk dan keluar sahaja (glove, bahan kimia).
   - **Pinjam**: boleh dipinjam dan dipulangkan (helmet, meter).
   - **Unit**: setiap unit direkod berasingan (fire extinguisher). Sistem jana kod unit, contoh FE-001.
3. Isi **Ukuran** (unit, kotak, set), kuantiti awal dan **Minimum stok**. Amaran stok rendah muncul bila baki tersedia sama atau kurang daripada minimum stok. Isi 0 untuk matikan amaran.
4. Pilihan: **Tarikh kalibrasi seterusnya**, **Lokasi rak**, **Nota**.
5. Jika nama sama dengan barang sedia ada, sistem akan tanya dahulu sebelum simpan.

Untuk ubah barang, buka barang itu > **Edit**. Barang yang tidak digunakan lagi boleh **Nyahaktif** (rekod lama kekal).

### Pelarasan dan lupus stok
Di skrin Masuk/Keluar, admin ada sebab tambahan:
- **Pelarasan**: betulkan baki selepas kiraan fizikal.
- **Lupus**: buang barang yang dilupuskan secara rasmi.

### Urus unit (Unit)
Tekan **Edit** pada unit untuk isi no. siri, lokasi, tarikh luput, tarikh servis dan status. Status **Lupus** membuang unit daripada jumlah; sistem akan minta pengesahan. **Tambah unit** untuk unit baharu.

### Pengguna (Pengguna & Tetapan > Pengguna)
- **Tambah pengguna**: isi nama, ID, email (pilihan) dan Role. PIN sementara dipaparkan sekali sahaja; beri kepada staf secara peribadi.
- **Reset PIN**: bila staf lupa PIN atau akaun dikunci.
- **Nyahaktif**: bila staf berhenti. Rekod lama kekal.
- Admin yang ada email akan terima email ringkasan amaran setiap pagi.

### Tetapan
Nama organisasi, tempoh amaran (hari), email amaran harian dan senarai kategori. Kategori yang masih digunakan tidak boleh dibuang.

### Audit
Tab **Audit** rekod siapa buat apa: daftar barang, ubah barang, pelarasan, lupus, pengguna dan tetapan.

### Rutin bulanan (cadangan)
1. Kiraan fizikal stok, betulkan beza guna **Pelarasan**.
2. Muat turun CSV sejarah bulan lepas untuk simpanan.
3. Semak pinjaman terbuka dan pinjaman lewat.
4. Semak tab Audit.

### Lupa PIN admin
Buka Google Sheet > **Extensions** > **Apps Script** > fail **Auth** > pilih **resetAdminPin** > **Run**. PIN sementara baharu ada dalam Execution log.
