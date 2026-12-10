# R5H49 — Subbagbinfung: Peta Proses Bisnis (unggah flowchart)

Status: **/fitur selesai 2026-12-10, menunggu /rencana.** Belum ada kode. Worktree `D88/sdl-binfung`, branch
`feat/r5h49-binfung-peta-proses`, dibuat dari `feat/r5h48-binfung-abk` 81b7923 (R5H47 SPIP + R5H48 ABK, belum di `main`;
menu Binfung di `App.tsx` diubah di sana).
Perkiraan: migrasi **092**, skenario keamanan **x28**, DEVIATIONS **C29** (089 = R5H46, 090 = R5H47, 091 = R5H48).

## Kebutuhan (kata pemilik)

> "oke, selanjutnya tambahkan menu baru bernama peta proses bisnis, jadi itu nanti kayak upload flowchart gitu, formatnya
> bisa pdf, png, jpg, atau webp, nah menu untuk uploadnya hanya judul sama filenya saja, nanti bentuk awalnya list baru pas
> dipencet muncul tuh gambarnya"

Jawaban pemilik (2026-12-10):

| Pertanyaan | Jawaban |
|---|---|
| Posisi menu | **Setelah SOP, sebelum SPIP** |
| Hak akses | **Seperti SPIP/ABK** — Operator, Staf, Kasubbagbinfung: lihat + unggah/ubah/hapus; Kabagrenmin: lihat |
| Perubahan | **Ganti berkas, versi lama tersimpan**; judul bisa diubah; hapus = disembunyikan (data tetap) |
| Tampilan | **Panel pratinjau + perbesar** — klik judul → gambar/PDF tampil besar, bisa diperbesar/geser, tombol unduh |

## Keputusan

| # | Hal | Keputusan | Sumber |
|---|---|---|---|
| P1 | Menu | "Peta Proses Bisnis" di Subbagbinfung, urutan: Dokumen Hukum → Perpol → Perkap → Perkasatfung → SOP → **Peta Proses Bisnis** → SPIP → ABK; ikon berbeda dari menu lain (keputusan R5H45) | Pemilik (1) |
| P2 | Isian | Hanya **judul** (3–300 karakter) dan **satu berkas**. Tanpa kategori, nomor, tanggal, atau unit | Pemilik |
| P3 | Format | **PDF, PNG, JPG, WEBP**; tipe diputus dari **isi** berkas (bukan ekstensi saja), cocok dengan ekstensi; PDF terenkripsi/berbahaya ditolak (pola `tipeBerkasDariIsi`). WEBP perlu pengenalan isi baru (lihat T1) | Pemilik + usulan |
| P4 | Ukuran | ≤ 10 MB per berkas (sama dengan lampiran Binfung lain) | Usulan |
| P5 | Versi | Satu peta = satu berkas berversi: "Ganti berkas" menambah versi baru, versi lama **tidak pernah ditimpa** dan bisa dilihat/diunduh di riwayat; ≤ 20 versi | Pemilik (3) |
| P6 | Hapus | Hapus = disembunyikan (soft) dengan alasan opsional; berkas dan versinya tetap tersimpan; "Tampilkan yang dihapus" | Pemilik (3) |
| P7 | Daftar | Tampilan awal: tabel **judul · format · versi · diubah (siapa, kapan)**, cari judul, urut terbaru diubah, paginasi | Pemilik |
| P8 | Pratinjau | Klik judul → panel/dialog besar: gambar (PNG/JPG/WEBP) dengan **perbesar/perkecil, geser, sesuaikan layar**; PDF lewat pratinjau PDF yang sudah ada; tombol **Unduh**. Berkas diambil sebagai blob lewat endpoint unduh yang sama (attachment + nosniff + CSP sandbox), lalu ditampilkan dari object URL — tidak ada endpoint "inline" | Pemilik (4) + usulan |
| P9 | Hak akses | Permission baru `subbagbinfung.peta_proses.read` / `.manage`; op/staf/kasubbag read + manage, kabagrenmin read | Pemilik (2) |
| P10 | Riwayat & audit | Riwayat per peta (buat, ubah judul, ganti berkas, hapus) dengan nilai lama → baru; audit `subbagbinfung.peta_proses.*` tanpa judul/nama berkas (daftar putih `versi`, `version`, `tipe`) | Usulan (pola R5H41/R5H47) |
| P11 | Penyimpanan | Berkas tersegel `SDL_EVIDENCE_KEY` (`body`) atau objek RustFS (`storage_key`), tabel berkas R6C baru (prefix mis. `bf-pb`) | Usulan (R6C) |

## Alur

1. Operator membuka **Subbagbinfung → Peta Proses Bisnis**: daftar peta (judul, format, versi, diubah).
2. **Tambah peta** → isi judul, pilih satu berkas (PDF/PNG/JPG/WEBP) → simpan.
3. Klik judul → **pratinjau besar**: gambar bisa diperbesar/digeser; PDF tampil di penampil PDF; tombol Unduh.
4. **Edit**: ubah judul dan/atau **ganti berkas** (versi baru; versi lama tetap). **Riwayat**: daftar versi (pratinjau/unduh
   tiap versi) + catatan perubahan.
5. **Hapus**: peta disembunyikan; bisa dilihat lewat "Tampilkan yang dihapus".
6. Kabagrenmin hanya melihat dan mengunduh.

## Backend yang melayani

**Express saja.** `infra/Caddyfile` meneruskan seluruh `/api/*` ke `api-express` sejak R6A; backend Go pensiun. Rollback =
image Express sebelumnya (prefix baru → 404, data tetap).

## Endpoint baru / berubah

Prefix baru `/api/v1/subbagbinfung/peta-proses` (dirinci di /rencana, dicatat di API-CONTRACT § R5H49):

| Method | Path | Hak | Ringkas |
|---|---|---|---|
| GET | `/capabilities` | — | `canRead`, `canManage`, tipe, batas ukuran/versi |
| GET | `/?q=&dihapus=1&page=&size=` | read | daftar peta |
| POST | `/` | manage | multipart `judul` + `file` → 201 (peta + versi 1) |
| GET | `/:id?dihapus=1` | read | detail + versi terbaru |
| PATCH | `/:id` | manage | `{judul, version}` |
| POST | `/:id/versi` | manage | multipart `file` (+ `catatan?`) → versi baru |
| GET | `/:id/versi` | read | daftar versi |
| GET | `/:id/versi/:n/berkas` | read | unduh (`terbaru` atau 1–20): attachment + nosniff + CSP sandbox; audit |
| GET | `/:id/riwayat` | read | catatan perubahan |
| POST | `/:id/hapus` | manage | `{alasan?, version}` (soft) |

Endpoint lama **tidak berubah**. Pengenalan WEBP ditambahkan secara aditif di pemeriksa isi berkas (T1); bila dipasang di
pemeriksa bersama, menu Binfung lain tetap menolak WEBP karena daftar tipe per menu tidak berubah.

## Migrasi 092 (perkiraan)

`db/migrations/092_binfung_peta_proses.sql`, berkas baru + baris MANIFEST:

- `sdl_binfung_peta_proses` — judul, `dihapus_*`, `created/updated_*`, `version`.
- `sdl_binfung_peta_proses_versi` — `peta_id`, `versi` (1–20), `catatan`, `filename`, `tipe` ∈ {pdf, png, jpg, webp},
  `size_bytes` ≤ 10 MB, `sha256`, `body` (envelope SDL1) XOR `storage_key`, `uploaded_*`; UNIQUE (`peta_id`, `versi`).
- `sdl_binfung_peta_proses_riwayat` — peristiwa, ringkasan, detail, oleh, pada.
- Permission `subbagbinfung.peta_proses.read/.manage` + grant (op/staf/kasubbag read+manage, kabag read); seed sama.
- Tabel berkas R6C baru di `FILE_TABLES_SESUDAH_074` + `storage/tabel.js`.
- Aditif saja: tanpa ALTER, tanpa CASCADE, tanpa menyentuh tabel lain.

## Otorisasi

- **Bukan Engine A/B**: PERMIT_SQL Binfung (`subbagbinfung/umum.js`), diputus di SQL; hak baca (read ∨ manage) diulang di
  WHERE setiap query baca termasuk unduh (pola R5H41/R5H47). Tanpa scope per unit dan tanpa klasifikasi.
- Superadmin dan `must_change_password` ditolak (guard operasional + PERMIT_SQL). Hak diperiksa sebelum body unggahan dibaca.

## Rencana uji

- **`npm test`**: penjaga migrasi 092 (aditif, permission/grant persis, uji mutasi), registri berkas, unit test hak di WHERE
  (pool tiruan), unit test pengenalan WEBP (RIFF/WEBP sah; RIFF bukan WEBP, WEBP berekstensi .png, polyglot → ditolak).
- **Verify** `verify/r5h49-binfung-peta-proses.js`: capabilities per akun; tambah dengan PDF/PNG/JPG/WEBP; berkas tidak
  sesuai isi/ekstensi → 400; ganti berkas → versi 2, versi 1 byte-identik; ubah judul + riwayat lama → baru; hapus (soft) dan
  mutasi berikutnya 409; Kabag baca saja; audit tanpa judul/nama berkas; mode s3.
- **Skenario keamanan x28**: guard (anonim, Superadmin, unit lain, tanpa keanggotaan, permission Binfung lain) tanpa jejak;
  read tanpa manage → 403 sebelum body; CSRF/Origin; strict; berkas berbahaya (SVG, HTML, polyglot, PDF terenkripsi/bom,
  WEBP palsu, nama berkas bidi); IDOR versi lintas peta → 404 tanpa audit unduh; header unduh; pencabutan grant.
- **Golden**: n:127/128 berubah (2 permission + grant) → rekam ulang pemilik.
- **Browser** 1440/390: daftar, tambah (4 format), pratinjau perbesar/geser, ganti berkas, riwayat, hapus, Kabag baca saja.

## Di luar cakupan

- Menggambar/mengedit flowchart di aplikasi, SVG/Visio/draw.io (SVG ditolak karena bisa memuat skrip).
- Kategori, unit pemilik, tanggal berlaku, atau tautan ke SOP/Perkap.
- Banyak berkas dalam satu peta (satu peta = satu berkas berversi).
- Persetujuan/pengesahan.

## Temuan awal

- **T1** `apps/backend-express/src/http/multipart.js:209-221` `detectFileType` hanya mengenali PDF/JPEG/PNG; `tipeBerkasDariIsi`
  (`subbagbinfung/berkas-aman.js`) belum punya WEBP. Perlu pengenal RIFF `....WEBP` (+ chunk VP8/VP8L/VP8X) secara aditif.
- **T2** Unduhan Binfung selalu `application/octet-stream` + attachment; pratinjau gambar dilakukan frontend dari blob
  (`fetch` → `URL.createObjectURL` dengan tipe yang diketahui dari metadata), bukan dengan melonggarkan header unduh.
