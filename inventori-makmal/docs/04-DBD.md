# DBD: Sistem Inventori Makmal

## 1. Overview
Bersih, tenang, senang dibaca di telefon sambil berdiri dalam stor. Utamakan angka dan status.

## 2. Brand Identity
Nama sementara: "Inventori Makmal". Logo: belum ada, guna teks. Nada: formal mesra, Bahasa Malaysia. Tarikh DD/MM/YYYY, zon masa Asia/Kuala_Lumpur.

## 3. Color Palette (cadangan)
| Peranan | Nama | Hex | Guna untuk |
|---|---|---|---|
| Primary | Teal makmal | #0F6E6E | butang utama, nav aktif, chart "tersedia" |
| Secondary | Biru kelabu | #3B5B7A | chart "dipinjam", pautan |
| Background | Kelabu cerah | #F4F6F7 | latar |
| Surface | Putih | #FFFFFF | kad, jadual, modal |
| Text | Dakwat | #14232B | teks utama |
| Muted | Kelabu | #52646D | caption |
| Success | Hijau | #15803D | OK, berjaya |
| Warning | Amber gelap | #B45309 | stok rendah, hampir luput |
| Danger | Merah | #B91C1C | luput, lewat, padam |

Status sentiasa ada label teks, bukan warna sahaja. Kontras perlu disemak semula masa QA (sasaran 4.5:1).

## 4. Typography
Inter (Google Fonts), fallback system-ui. H1 24px/700, H2 18px/600, body 15px/400, caption 13px, angka KPI 30px/700 dengan `tabular-nums`. Input 16px supaya iPhone tak auto zoom.

## 5. Spacing & Layout
Skala 4/8/16/24px. Lebar kandungan maksimum 1200px. Breakpoint: bawah 640px (telefon, 1 lajur, KPI 2x2), 640 hingga 1023px (tablet, 2 lajur), 1024px ke atas (sidebar, KPI 4 lajur, chart 2x2). Table stok di bawah chart.

## 6. UI Components
| Komponen | Spesifikasi |
|---|---|
| Butang | Tinggi min 44px, radius 8px. Primary teal; secondary outline; danger merah; disabled 50% |
| Borang | Label di atas, ralat merah di bawah field; kuantiti ada butang − dan + |
| Toggle Masuk/Keluar | Dua segmen besar, hijau "Masuk", merah "Keluar" |
| Jadual | Header kekal, carian, sort, 25 baris per halaman; telefon jadi kad |
| Kad KPI | Label, angka besar; kad amaran boleh ditekan |
| Chart | Legend di bawah, tooltip, label barang panjang dipendekkan; ada table sebagai alternatif |
| Badge status | OK (hijau), Stok rendah / Hampir luput (amber), Luput / Lewat / Rosak (merah), Tiada tarikh (kelabu) |
| Modal | Pengesahan untuk lupus, nyahaktif, reset PIN |
| Toast | Bawah skrin, 3 saat; ralat kekal sampai ditutup |
| Nav | Bottom nav di telefon, sidebar di desktop |

## 7. Ikon & Imej
Ikon inline SVG gaya outline (set Lucide). Tiada imej barang dalam versi 1.

## 8. Rujukan
Gambar senarai tulisan tangan client diguna untuk data awal sahaja. Tiada rujukan reka bentuk diberi.
