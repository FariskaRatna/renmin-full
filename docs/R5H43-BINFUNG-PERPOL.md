# R5H43 — Subbagbinfung: Perpol

Status: **/implementasi selesai 2026-12-08**: `npm test` 44/44, build frontend lulus, suite keamanan **42/42** (x20 + x22). Migrasi 086 diterapkan di DB dev (izin pemilik); verify r5h43 119 OK, r5h41 119 OK, r5h38 139 OK (0 gagal); browser Edge 1440: tambah Perpol dengan 2 berkas tampil benar. Menunggu pemilik mencoba UI, lalu /review. Worktree `D88/sdl-binfung`, branch
`feat/r5h41-binfung-dokumen-hukum` (atas permintaan pemilik: satu branch dengan Dokumen Hukum). Migrasi **086**
(085 = R5H42 UKP di branch lain), skenario keamanan **x22** (x21 = R5H42), DEVIATIONS **C23** (C22 = R5H42).

## Kebutuhan (kata pemilik)

> "buatkan untuk menu perpol yang sama kayak dokumen hukum, cuma itu untuk yang perpol" (2026-12-08)

Jawaban klarifikasi (2026-12-08):

1. Struktur: **tabel dan hak sendiri**; kode Dokumen Hukum dijadikan satu cetakan yang dipakai dua menu.
2. Isian: **sama persis** dengan Dokumen Hukum — Judul (nomor dan tahun di judul), Tentang, Materi pokok, Berkas PDF/Word
   berversi. Hak: Operator/Staf/Kasubbagbinfung kelola, Kabagrenmin baca.

## Keputusan

| # | Hal | Keputusan | Sumber |
|---|---|---|---|
| P1 | Penempatan | Menu **Perpol** di sidebar Subbagbinfung, tepat di bawah Dokumen Hukum. Alamat `/subbagbinfung/perpol?id=<uuid>` | Usulan |
| P2 | Hak | Permission baru **`subbagbinfung.perpol.read`** dan **`subbagbinfung.perpol.manage`**, dibagi persis seperti R5H41 K2 (manage → op/staf/kasubbagbinfung; read → keempat role termasuk `br_kabagrenmin`). Hak Dokumen Hukum TIDAK memberi akses Perpol, dan sebaliknya | Pemilik (1, 2) |
| P3 | Data dan perilaku | Sama dengan R5H41 K3–K10: batas teks, berkas (PDF/DOCX ≤ 10 MB, 10 aktif / 30 total, 20 versi), tanpa alur, hapus soft, riwayat, `version`, daftar/cari/paginasi | Pemilik (2) |
| P4 | Tabel | Empat tabel sendiri: `sdl_binfung_perpol`, `_lampiran`, `_lampiran_versi`, `_riwayat` — bentuk identik dengan 084. Registri berkas R6C prefix **`bf-pp`** | Pemilik (1) |
| P5 | Satu cetakan | Backend: `peraturan.js` + `peraturan-lampiran.js` (dari kode R5H41, diparameterkan: tabel, permission, subjek audit, label). `dokumen-hukum.js` dan `perpol.js` hanya pengaturan. Frontend: satu komponen dengan prop konfigurasi. Kontrak Dokumen Hukum tidak berubah | Pemilik (1) |
| P6 | Teks riwayat | "Perpol ditambahkan" / "Perpol dihapus" (Dokumen Hukum tetap "Dokumen hukum …") | Usulan |

## Endpoint baru

Semua di bawah `/api/v1/subbagbinfung/perpol`, guard `operational`. Dua belas rute identik dengan § R5H41 (capabilities,
daftar, tambah, detail, riwayat, ubah, hapus, lampiran, versi, daftar versi, unduh, hapus berkas); kode galat sama.
Body limit memakai `BODY_LIMITS.BINFUNG_DOKUMEN` (128 KB).

## Migrasi 086

`db/migrations/086_binfung_perpol.sql`: 4 tabel (salinan bentuk 084 dengan nama `perpol`), 2 permission, 7 grant
(`ON CONFLICT DO NOTHING`). Murni aditif. Di branch ini MANIFEST `…083, 084, 086`; saat R5H42 bergabung menjadi
`…083, 084, 085, 086` (runner tidak menuntut nomor berurutan, R5H41 T1).

## Rencana uji

- `npm test`: test 086 (aditif, tanpa CASCADE, tanpa menyentuh tabel lain) + test hak baca lapis kedua untuk Perpol.
- Verify `r5h43-binfung-perpol.js` (verify R5H41 diparameterkan, dijalankan untuk Perpol) + verify r5h41 tetap hijau.
- x22 (skenario x20 diparameterkan) + **pemisahan hak**: akun yang hanya punya hak Dokumen Hukum → 403 di Perpol, dan sebaliknya.
- Browser: menu Perpol di Edge 1440/390, Kabag baca saja, Dokumen Hukum tetap.

## Di luar cakupan

Sama dengan R5H41 (tautan ke Perkasatfung, akses unit lain, pulihkan dokumen). Saran review R5H41 D1–D3 berlaku juga
untuk Perpol dan menunggu keputusan yang sama.
