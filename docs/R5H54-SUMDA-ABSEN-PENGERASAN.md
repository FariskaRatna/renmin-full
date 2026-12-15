# R5H54 — Pengerasan Absen Subbagsumda (tindak lanjut review R5H53)

Status: **`/implementasi` selesai (2026-12-15)** di branch `feat/r5h54-sumda-absen-pengerasan` (dari `main` 60faca4); belum di-push.
`npm test` 239/239, suite keamanan 53/53 (x32 diperluas), verify r5h52 + r5h53 lulus, build frontend lulus. Tanpa migrasi,
tanpa permission baru, tanpa rute baru. Deviasi: **C35**.

## Kebutuhan (kata pemilik)

> "oke deh kerjakan yang kamu sarankan dan pengerasan absen tersebut" (2026-12-15)

Tiga temuan `/review` R5H53 yang ditunda (lihat DEVIATIONS C34 dan laporan review):

| Kode | Temuan review R5H53 | Keputusan |
|---|---|---|
| D3 | Impor Excel R5H52 bisa membuat bagian / nama singkat yang bentrok dengan alias bagian lain, melewati `cekAlias` | **K1** Bagian BARU dari berkas yang namanya sama dengan alias bagian lain = **peringatan** `nama_bagian_alias`: bagian tetap dibuat dan impor tetap bisa disimpan (pemilik 2026-12-15: "intinya sih waktu impor excel yang sekarang tuh bisa masuk"); rekap memasukkan tujuan ganda ke `tujuanGanda`. Nama singkat (nama sheet) yang sama dengan alias bagian lain **tidak dipakai** + peringatan `nama_singkat_alias` — sama dengan perlakuan `nama_singkat_dipakai` yang sudah ada. Alias milik bagian itu sendiri bukan bentrok. |
| D4 | Unduhan xlsx (arsip bisa 40.000 baris × 2 + 5 rekap) disusun sinkron dan bisa diulang siapa pun yang punya `absen.read` | **K2** Jatah per proses untuk `/unduh` (R5H52) dan `/rekap/unduh` (R5H53): satu unduhan per aktor, maks **2** serentak. Sibuk → **429 `try_later`** + `Retry-After: 5`, tanpa query/audit. Diperiksa sesudah hak + validasi. Cache berkas arsip tidak dibuat (cukup jatah; arsip jarang diunduh). |
| D5 | Skenario keamanan yang disarankan reviewer | **K3** x32 diperluas (lihat Rencana uji). Jatah 429 diuji di unit test karena pengaturan waktu HTTP di suite tidak deterministik. |

K2–K3 adalah rekomendasi pelaksana yang disetujui bersama perintah di atas. K1 semula galat (impor berhenti), lalu diubah menjadi
peringatan atas permintaan pemilik 2026-12-15 agar impor Excel yang sekarang tetap masuk.

## Backend yang melayani

Express saja (`/api/v1/subbagsumda/absen/*`). Go pensiun sejak R6A.

## Endpoint berubah

Tidak ada endpoint baru. Perubahan perilaku (dicatat di API-CONTRACT § R5H52 impor dan § R5H53):

- `POST /absen/impor` — peringatan baru `nama_bagian_alias` dan `nama_singkat_alias`; tidak ada galat baru, jadi berkas yang
  sebelumnya bisa disimpan tetap bisa disimpan. Bentuk respons tidak berubah.
- `GET /absen/unduh`, `GET /absen/rekap/unduh` — 429 `try_later` di luar jatah.

## Migrasi

Tidak ada.

## Otorisasi

Tidak berubah: `subbagsumda.absen.read` / `.manage` (+ `subbagsumda.personel.update` untuk impor simpan) lewat `permit()`/`PERMIT_SQL`.
Jatah unduhan berlaku SESUDAH hak, jadi 403 tetap 403.

## Berkas

| Berkas | Perubahan |
|---|---|
| `apps/backend-express/src/modules/subbagsumda/absen-impor.js` | `klasifikasi` membaca `alias`; peringatan alias (D3) |
| `apps/backend-express/src/modules/subbagsumda/absen-baca.js` | `jatahUnduh`, `MAKS_UNDUH` (D4) |
| `apps/backend-express/src/modules/subbagsumda/absen.js`, `absen-arsip.js` | unduhan dibungkus `jatahUnduh` |
| `apps/backend-express/test/sumda-absen-impor-alias.test.js` | baru — 3 uji D3 (merah tanpa perbaikan) |
| `apps/backend-express/test/sumda-absen-unduh.test.js` | baru — 2 uji D4 (merah bila jatah dimatikan) |
| `apps/backend-express/security/scenarios/r5h53.js` | x32 diperluas (D5) |
| `apps/frontend/src/SumdaAbsenImporR5H52.tsx`, `SumdaAbsenGalat.ts` | pesan `nama_bagian_alias`, `nama_singkat_alias`, `try_later` |
| `apps/backend-express/docs/API-CONTRACT.md`, `DEVIATIONS.md` (C35, C34 R2), `docs/R2D5-SECURITY-TESTS.md` | dokumentasi |

## Rencana uji

- Unit: `sumda-absen-impor-alias.test.js` (bentrok nama/nama singkat, beda huruf/spasi, alias sendiri, tanpa alias = perilaku
  lama); `sumda-absen-unduh.test.js` (aktor sama → 429, aktor ke-3 → 429, 400/403 tetap lebih dulu, tanpa query, jatah dilepas
  sesudah gagal). Keduanya diuji mutasi.
- x32 tambahan: `alias_ganda` tiga arah tanpa bocor nama/detail pg; nama bagian `=HYPERLINK(…)` tetap `inlineStr` di xlsx; PUT DSP
  serentak (200 + 409, versi +1); tutup ulang serentak (201 + 409, satu aktif, baris arsip +1 versi); versi arsip tak ada → 404 di
  tiga rute; HEAD rute baca lain tanpa audit export.
- Regresi: verify r5h52 + r5h53 di DB dev (lulus); harness golden tidak terdampak (tidak ada kasus absen).

## Di luar cakupan

Cache berkas arsip; pembatasan unduhan modul lain; trigger kekekalan arsip di DB (Catatan review R5H53); Absen tahap 3.
