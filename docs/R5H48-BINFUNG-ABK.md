# R5H48 — Subbagbinfung: ABK (impor Rekapitulasi SI ABK)

Status: **/fitur selesai 2026-12-09, menunggu /rencana.** Belum ada kode. Worktree `D88/sdl-binfung`, branch
`feat/r5h48-binfung-abk`, dibuat dari `feat/r5h47-binfung-spip` 576fa10 (menu Binfung di `App.tsx` baru diubah di sana).
Perkiraan: migrasi **091**, skenario keamanan **x27**, DEVIATIONS **C28** (089/x25/C26 = R5H46 Kendaraan, 090/x26/C27 = R5H47 SPIP).

## Kebutuhan (kata pemilik)

> "oke, kita lanjut yang menu ABK, itu sistemnya import aja, kamu bisa sesuaikan dengan excelnya yang ada di data folder
> /panduan/binfung"

Contoh berkas: `panduan/binfung/(DUMMY) Rekapitulasi SI ABK_Nov2026.xlsx` (data dummy, di worktree `sdl-express`, tidak
di-commit). Isinya ekspor aplikasi **SI ABK Presisi**:

- Sheet **"Table 1"** — judul `SI ABK Presisi - Laporan | Rekap ABK 2026` (A1). Header baris 2: `NO · (nomor dalam kelompok) ·
  TANGGAL · KESATUAN · JUMLAH BEBAN KERJA · JUMLAH WAKTU · Jumlah penginputan Personil · DSP · PERSENTASE`.
  Baris 3 = total `DENSUS 88 AT POLRI`. Lalu baris judul kelompok (sel gabung A:I): `BAG DAN DIT` (12 kesatuan),
  `SATGASWIL TIPE A` (5), `SATGASWIL TIPE B` (15), `SATGASWIL TIPE C` (14) — total 46 kesatuan. Periode di kolom TANGGAL,
  mis. `2026/1 - 2026/11`. Persentase = penginputan ÷ DSP (pecahan, mis. 0.8696; bisa > 1, mis. DITINTEL 1.003).
  Jumlah waktu boleh desimal (162670.03).
- Sheet **"Table 2"** — `Rekap ABK 2025`, daftar "SUBSATKER YANG MASIH KURANG (DIBAWAH 90%)" yang disusun manual; kolomnya
  bergeser (kesatuan ada di kolom "Jumlah Beban Kerja") dan banyak baris sisa. **Tidak diimpor**: daftar < 90% dihitung aplikasi.
- Sheet "Sheet1" kosong.

Jawaban pemilik (2026-12-09):

| Pertanyaan | Jawaban |
|---|---|
| Impor berikutnya | **Simpan setiap impor** — setiap impor jadi snapshot terpisah (Okt, Nov, Des…) |
| Tampilan | **Rekap + daftar < 90%** — tabel per kelompok dengan total Densus 88, plus daftar otomatis kesatuan < 90% |
| Hak akses | **Seperti SPIP** — Operator, Staf, Kasubbagbinfung: lihat + impor; Kabagrenmin: lihat |
| Data ABK lama (register manual) | "hapus saja" → diperjelas: **hilang dari aplikasi saja**; baris lama tetap di database, tanpa migrasi penghapusan |

## Keputusan

| # | Hal | Keputusan | Sumber |
|---|---|---|---|
| A1 | Sistem | Menu ABK **hanya impor** Excel SI ABK; tidak ada isian manual per kesatuan | Pemilik |
| A2 | Snapshot | Setiap impor yang disimpan = satu snapshot utuh (judul, periode, total, 46 baris) + berkas Excel aslinya. Snapshot tidak bisa diubah; salah impor → **hapus** snapshot (soft, tetap tercatat) lalu impor ulang | Pemilik (1) + usulan |
| A3 | Alur impor | Dua langkah seperti impor KGB/Animo: **Pratinjau** (baca, validasi, tampilkan hasil tanpa menyimpan) → **Simpan** (berkas yang sama, dicocokkan sidik SHA-256) | Usulan (pola R5H34/R5H39) |
| A4 | Pembacaan | Sheet dicari berdasarkan **header** (`KESATUAN`, `JUMLAH BEBAN KERJA`, …), bukan nama sheet atau huruf kolom; bawaan sheet pertama yang cocok ("Table 1"). Baris judul kelompok (teks di kolom NO tanpa angka) menjadi **kelompok** baris di bawahnya; baris `DENSUS 88 AT POLRI` = total | Usulan |
| A5 | Periode | Diambil dari kolom TANGGAL (`YYYY/M - YYYY/M`, juga bentuk `YYYY/M/DD - YYYY/M/DD`); tahun snapshot = tahun akhir periode. Periode berbeda antarbaris → galat | Usulan |
| A6 | Validasi | Angka wajib ≥ 0; penginputan dan DSP bilangan bulat; kesatuan tidak boleh ganda dalam satu berkas; persentase disimpan dari Excel dan **dicocokkan** dengan penginputan ÷ DSP (selisih > 0,005 → peringatan, bukan galat); total Densus dicocokkan dengan jumlah baris (selisih → peringatan) | Usulan |
| A7 | Daftar < 90% | Dihitung aplikasi dari persentase snapshot: kesatuan dengan persentase **< 0,90** (DSP 0 dikecualikan), diurutkan dari yang terendah. Ambang 90% tetap (konstanta) | Pemilik (2) + Excel "Table 2" |
| A8 | Tampilan | Pemilih snapshot (terbaru bawaan) → ringkasan total Densus 88 (beban kerja, waktu, penginputan/DSP, persentase) → tabel rekap per kelompok dengan subtotal kelompok → daftar < 90%. Riwayat impor (siapa, kapan, periode, berkas asli) | Pemilik (2) + usulan |
| A9 | Hak akses | Permission baru `subbagbinfung.abk.read` dan `subbagbinfung.abk.impor`. Op/Staf/Kasubbag: read + impor; Kabagrenmin: read | Pemilik (3) |
| A10 | Menu & data lama | Menu "Analisis Beban Kerja (ABK)" tetap di posisi paling bawah (keputusan R5H45), isinya diganti halaman impor. Register manual `kind=abk` tidak tampil lagi di aplikasi (komponen `BinfungR5C` tidak lagi dipakai menu ini); **datanya tetap**, endpoint `/subbagbinfung/registry` tidak berubah | Pemilik (4) |
| A11 | Berkas asli | Excel asli disimpan tersegel (pola berkas R6C, `body` XOR `storage_key`) dan bisa diunduh lagi dari riwayat impor; hanya `.xlsx` (tipe dari isi, tanpa makro), ≤ 5 MB | Usulan |
| A12 | Audit | `subbagbinfung.abk.impor` dan `.hapus`, `.berkas.download`; metadata hanya `tahun`, `jumlah` baris, `version` — tanpa nama kesatuan atau angka | Usulan (pola R5H47) |

## Alur

1. Operator membuka **Subbagbinfung → Analisis Beban Kerja (ABK)**. Tampil snapshot terbaru (bila ada).
2. **Impor Excel** → pilih berkas → **Pratinjau**: judul, periode, jumlah kesatuan per kelompok, total, galat (mis. angka
   tidak valid, kesatuan ganda) dan peringatan (persentase/total tidak cocok). Galat → tidak bisa disimpan.
3. **Simpan** → snapshot baru tersimpan beserta Excel aslinya; tampilan berpindah ke snapshot itu.
4. Pemilih snapshot menampilkan impor lain (urut terbaru). Snapshot yang salah bisa **dihapus** (alasan opsional); tetap
   tercatat di riwayat dan audit.
5. Kabagrenmin hanya melihat (tanpa tombol impor/hapus).

## Backend yang melayani

**Express saja.** `infra/Caddyfile` meneruskan seluruh `/api/*` ke `api-express` sejak R6A; backend Go pensiun. Rollback =
image Express sebelumnya (prefix baru → 404, data snapshot tetap).

## Endpoint baru / berubah

Prefix baru `/api/v1/subbagbinfung/abk` (dirinci di /rencana, dicatat di API-CONTRACT § R5H48):

| Method | Path | Hak | Ringkas |
|---|---|---|---|
| GET | `/capabilities` | — | `canRead`, `canImpor`, batas ukuran, ambang 90% |
| GET | `/impor?ditarik=1` | read | daftar snapshot (periode, tahun, jumlah kesatuan, total, pengimpor, waktu) |
| POST | `/impor?mode=pratinjau` | read + impor | multipart `file`; hasil baca tanpa menyimpan + `sidik` |
| POST | `/impor?mode=simpan&sidik=` | read + impor | multipart `file` yang sama → 201 snapshot |
| GET | `/impor/:id` | read | snapshot: total, baris per kelompok + subtotal, daftar < 90% |
| GET | `/impor/:id/berkas` | read | unduh Excel asli (attachment, nosniff) |
| POST | `/impor/:id/hapus` | impor | `{alasan?, version}` → snapshot ditarik |

Endpoint lama **tidak berubah**: `/subbagbinfung/registry` (termasuk `kind=abk`) tetap ada untuk data lama; hanya frontend
yang berhenti memakainya untuk menu ABK.

## Migrasi 091 (perkiraan)

`db/migrations/091_binfung_abk.sql`, berkas baru + baris MANIFEST (089 milik R5H46, 090 milik R5H47):

- `sdl_binfung_abk_impor` — snapshot: judul, periode (teks + bulan awal/akhir), tahun, total Densus (beban kerja, waktu,
  penginputan, DSP, persentase), jumlah baris, berkas asli (`filename`, `sha256`, `size_bytes`, `body` tersegel XOR
  `storage_key`), `ditarik_*`, `created_by/at`, `version`.
- `sdl_binfung_abk_baris` — per kesatuan: `impor_id`, `urut`, `kelompok`, `nomor`, `kesatuan`, `beban_kerja`
  (NUMERIC), `jumlah_waktu` (NUMERIC), `jumlah_input` (INTEGER), `dsp` (INTEGER), `persentase` (NUMERIC), UNIQUE
  (`impor_id`, lower(`kesatuan`)).
- Permission `subbagbinfung.abk.read/.impor` + grant ke role BagRenmin (op/staf/kasubbag read+impor, kabag read); seed sama.
- Tabel berkas baru di registri R6C (`FILE_TABLES_SESUDAH_074` + `storage/tabel.js`, prefix mis. `bf-ab`).
- Tanpa ALTER, tanpa CASCADE, tanpa menyentuh `sdl_binfung_registry`.

## Otorisasi

- **Bukan Engine A/B**: PERMIT_SQL Binfung (`subbagbinfung/umum.js`), diputus di SQL; hak baca diulang di WHERE setiap
  query baca termasuk unduh berkas asli (pola R5H47).
- Permission: `subbagbinfung.abk.read` (lihat), `subbagbinfung.abk.impor` (pratinjau/simpan/hapus; pratinjau dan simpan juga
  butuh read, pola KGB). Tanpa scope per kesatuan dan tanpa klasifikasi.
- Superadmin ditolak (guard operasional + PERMIT_SQL); `must_change_password` ditolak.

## Rencana uji

- **`npm test`**: penjaga migrasi 091 (aditif, permission/grant persis, uji mutasi), registri berkas, **unit test pengurai**
  Excel (header dicari, kelompok, total, periode, persentase/total tidak cocok → peringatan, kesatuan ganda/angka rusak →
  galat), unit test hak di WHERE (pool tiruan).
- **Verify** `verify/r5h48-binfung-abk.js` (prefix uji, Excel sintetis berbentuk SI ABK): pratinjau tanpa jejak; simpan
  → 46 baris + 4 kelompok + total; sidik berubah → 409; dua impor = dua snapshot; daftar < 90% benar dan terurut;
  subtotal kelompok; hapus snapshot (tetap di `ditarik=1`); unduh berkas asli byte-identik; Kabag baca saja; audit tanpa
  angka/nama; mode s3 (`bf-ab/`).
- **Skenario keamanan x27**: guard (anonim, Superadmin, unit lain, tanpa keanggotaan, permission Binfung lain), read tanpa
  impor → 403 sebelum body dibaca, CSRF/Origin, strict query/multipart, berkas berbahaya (bukan xlsx, xlsm/makro, zip bom,
  XML jahat, formula `=` di sel tidak dieksekusi/ditampilkan sebagai teks), id silang → 404, pencabutan grant.
- **Golden**: n:127/128 berubah (2 permission + grant baru) → rekam ulang pemilik. n:38–42 tidak terdampak.
- **Browser** 1440/390: impor contoh DUMMY, rekap per kelompok, daftar < 90%, Kabag baca saja.

## Di luar cakupan

- Isian/ubah manual angka ABK per kesatuan; impor sheet "Table 2".
- Perbandingan antar-snapshot atau antar-tahun (grafik tren) — pemilik memilih "rekap + daftar < 90%".
- Menghapus data register ABK lama dari database (pemilik: hilang dari aplikasi saja).
- Sumber dashboard Binfung untuk ABK (masih menunjuk registry lama) — dibahas di /rencana.
- Ekspor kembali ke Excel/PDF.
