# DBD: RuzPrompt LMS

## 1. Overview
Gelap dan kemas di hero dan skrin log masuk, terang dan senang baca di kawasan belajar. Emas untuk penekanan sahaja.

## 2. Brand Identity
RuzPrompt. Nada: mesra, praktikal. Pengguna: orang awam dan SME, kebanyakannya guna telefon (andaian). Logo: belum ada; sementara guna wordmark teks. (Cadangan warna, belum disahkan dengan brand guide.)

## 3. Color Palette (warna tema baru: `emas`, "Hitam emas")
| Peranan | Token CSS | Hex | Guna |
|---------|-----------|-----|------|
| Brand | `--brand` | #111111 | header, theme-color |
| Gold highlight | `--gold` (baru) | #D4AF37 | tajuk/garis atas latar gelap sahaja |
| Accent | `--accent` | #7A5C0F | butang utama (teks putih), pautan |
| Accent strong | `--accent-strong` | #5C450A | hover |
| Accent soft | `--accent-soft` | #F7EFD6 | lencana, sorotan |
| Background | `--app-bg` | #F5F2EA | latar app |
| Surface | `--surface` / `--surface-2` | #FFFFFF / #FBF9F4 | kad, jadual |
| Line | `--line` / `--line-strong` | #EAE4D4 / #D8CFB5 | sempadan |
| Text | `--ink` / `--ink-2` / `--ink-3` | #17140D / #5A5446 / #736C5D | teks |
| Gelap | `--night` / `--night-2` | #080705 / #14110A | hero, log masuk |
| Kad gelap | `--navy-card-a` / `--navy-card-b` | #2A2310 / #0D0B05 | kad atas latar gelap |
| Status | `--ok` / `--warn` / `--bad` | kekal templat | lulus, amaran, gagal |

Kontras (dikira): putih atas #7A5C0F 6.24:1, #D4AF37 atas #0D0D0D 9.24:1, #17140D atas #F5F2EA 16.43:1. **Jangan letak teks putih atas #D4AF37.**

Fail yang kena ubah: `public/gaya.css` (`:root[data-warna=emas]`), `src/lib/tetapan.js` (`WARNA` dan lalai `warna: 'emas'`), `BRAND_WARNA` di `public/app.js` dan `public/panel/panel.js`, label pilihan warna dalam `panel.js`, skrip `data-warna` dan `theme-color` dalam `index.html` serta `panel/index.html`, `manifest.webmanifest`, ikon (`tools/jana-ikon.mjs`), warna biru yang ditulis terus dalam `tema.css`/`gaya.css` pada hero dan log masuk (ganti melalui override dalam `gaya.css`).

## 4. Typography
Kekal templat: Inter (UI), Lora (tajuk serif), fallback system font. H1 30-40px, H2 22-26px, H3 18px, body 15-16px, caption 12-13px.

## 5. Spacing & Layout
Skala 4/8/12/16/24/32/48/72px. Lebar maksimum 1200px. Radius 10/14/20px. Utamakan 390px, kemudian tablet dan desktop.

## 6. UI Components
| Komponen | Spesifikasi |
|----------|-------------|
| Butang primary | latar accent, teks putih, tinggi minimum 44px |
| Butang secondary | latar putih, sempadan line-strong |
| Butang danger | `--bad`; untuk Padam akaun, perlu taip pengesahan |
| Input/borang | label di atas, mesej ralat di bawah medan |
| Jadual panel | header tetap, carian, skrol dalam kotak di telefon |
| Kad siri | thumbnail 16:9, kategori, progress bar |
| Kad soalan kuiz (S-08) | satu soalan satu kad, pilihan sebagai radio besar, bar "3/10 dijawab" |
| Keputusan kuiz | markah besar, lencana Lulus (`--ok`) atau Belum lulus (`--warn`), ikon + teks (bukan warna sahaja) |
| Editor soalan (S-22) | teks soalan, 2-5 pilihan, radio jawapan betul, huraian, butang naik/turun/buang |
| Sijil (S-09) | latar putih, bingkai hitam dan emas, sesuai cetak A4 landscape |

## 7. Ikon & Imej
Ikon SVG sedia ada. Ikon PWA baru: hitam dengan huruf/simbol emas. Gambar guru dan thumbnail dari Drive.

## 8. Rujukan
Tiada rujukan diberi. Susun atur ikut templat; hanya warna dan jenama diubah.
