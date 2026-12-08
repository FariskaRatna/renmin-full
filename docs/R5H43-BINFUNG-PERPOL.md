# R5H43 — Subbagbinfung: Perpol

Status: **/implementasi selesai 2026-12-08**: `npm test` 44/44, build frontend lulus, suite keamanan **42/42** (x20 + x22). Migrasi 086 diterapkan di DB dev (izin pemilik); verify r5h43 119 OK, r5h41 119 OK, r5h38 139 OK (0 gagal); browser Edge 1440: tambah Perpol dengan 2 berkas tampil benar. UI disetujui pemilik. /review tanpa temuan wajib; S1, S2, M1–M5 diperbaiki (suite 42/42, verify r5h43 dan r5h41 121 OK). Siap PR; R5H41 D1–D3 menunggu keputusan pemilik. Worktree `D88/sdl-binfung`, branch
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

## Deploy dan rollback

- **Wajib centang "Izinkan migrasi database"** saat deploy: berkas SQL baru 086 (bersama 084 R5H41), keduanya aditif.
  Backup DB dibuat otomatis (`docs/CICD.md`).
- **Rollback:** image sebelum R5H43 tetap start di atas skema 086 (`verify()` hanya memeriksa berkas di MANIFEST image itu;
  baris ledger 086 diabaikan). Data Perpol tetap; `/subbagbinfung/perpol` jatuh ke 404 dan frontend baru menampilkan "Modul
  Perpol tidak tersedia"; objek `bf-pp/` tidak dikenal pembersih lama sehingga tidak disentuh. `pg_dump -Fc` sebelum `--migrate`.
- Merge dengan R5H42: MANIFEST `…083, 084, 085, 086`; skenario x20 → x21 → x22; DEVIATIONS C21 → C22 → C23.

## Hasil review (2026-12-08)

`migration-guard` dan `security-reviewer`: **tidak ada temuan wajib**. Refactor ke cetakan terbukti tidak mengubah perilaku
Dokumen Hukum (diff kode lama vs cetakan hanya nama tabel → `${T}` dan pemindahan helper ke closure). Nama tabel hanya dari
konstanta tervalidasi; semua rute Perpol memakai hak Perpol; objek `bf-pp` tidak tertukar (`files.js` memeriksa prefix).

| Saran | Keputusan |
|---|---|
| S1 x22 belum menguji jalur mutasi/berkas dengan id menu lain | **diperbaiki**: 28 percobaan lintas menu (detail, riwayat, ubah, hapus, unggah, versi, unduh, hapus berkas; juga berkas menu lain di bawah dokumen sendiri) → 404, kedua menu tanpa jejak |
| S2 unit test tidak memeriksa permission yang dicek `needRead` | **diperbaiki**: assert permission ∈ hak menu itu; uji mutasi (needRead memakai hak Dokumen Hukum) memerahkan 3 test Perpol |
| M5 teks riwayat per menu belum diuji | **diperbaiki**: verify memeriksa "<label> ditambahkan" dan "<label> dihapus" |
| M1–M4 rujukan nama lama, rentang migrasi, catatan deploy | **diperbaiki** (DEVIATIONS C21, catatan di dokumen R5H41, MIGRATION-PLAN, bagian ini) |
| R5H41 D1–D3 | berlaku juga untuk Perpol; menunggu keputusan pemilik |

