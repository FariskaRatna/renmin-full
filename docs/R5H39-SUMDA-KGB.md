# R5H39 — Subbagsumda: KGB (jadwal, register KGB selesai, rekap, impor RAKAP)

Status: **implementasi berjalan di branch `feat/r5h39-sumda-kgb` (2026-12-06), ditumpuk di atas `feat/r5h37-sumda-nrp-nip` (keputusan pemilik: R5H37 belum di-merge). K1–K14 dan R1–R14 disetujui pemilik 2026-12-06. Migrasi 081, skenario x18, DEVIATIONS C19.** Backend selesai 2026-12-06 (irisan 1–8): migrasi 081, `/api/v1/subbagsumda/kgb` (jadwal, register, rekap, impor RAKAP), Karier tanpa KGB baru, K6 Master + R6 impor, dashboard, ekspor `kgb`/`kgb-jadwal`; verify r5h39 112/112, regresi r5h27/28/32/33/34/36/37 hijau, keamanan 38/38 (x18), uji mutasi 3 dari 4 merah (lihat "Menyimpang dari rencana"). **Frontend (irisan 9)**: tab Jadwal disetujui pemilik 2026-12-06; Register, Rekap, Impor RAKAP, formulir catat/koreksi, Karier tanpa KGB baru, isian KGB Master (K6), kartu dashboard, dan dua modul ekspor dibangun 2026-12-06 (`tsc` + `vite build` lulus). /verifikasi 2026-12-06: `npm test` 33/33, keamanan 38/38, `npm run verify` lulus (paritas email 16/16), verify r5h39 + regresi r5h27/28/32/33/34/36/37 + r6c lulus, uji browser Edge 1440/390 semua layar lulus setelah satu perbaikan (tombol Catat selesai hanya untuk Terlewat/Jatuh tempo, 24040ac). **/review 2026-12-06**: W1 (PANGKAT impor lewat `teks()`), D1 (batas `perbaruiMaster`, pemilik: MKG ≥ 26 untuk sudah maksimal, maju ≤ 3 tahun, TMT tidak lebih tua dari Master), D2 (`nomor_ambigu`), D3 (`harap` + jejak 16 hex), D4 (READ ONLY + `statement_timeout` di pratinjau, register, rekap) diperbaiki; uji ditambah di verify r5h39 dan x18. Diverifikasi ulang 2026-12-06 di stack yang dibangun ulang dari branch ini (`--migrate`: 0 diterapkan, 081 sudah ada): `npm test` lulus, `vite build` lulus, keamanan 38/38, `npm run verify` lulus, verify r5h39 + regresi r5h27/28/32/33/34/36/37 + r6c lulus, cek browser pesan `maksimal_terlalu_dini` lulus. Belum: pembanding Excel R5H34 (butuh berkas pemilik), golden harness 127/128 (rekam ulang pemilik), kueri baca-saja produksi R12. Belum di-push. Bergantung pada **R5H37** (NRP/NIP dipisah, migrasi 078): register dan impor
mencocokkan personel PNS lewat NIP. Branch nanti: `feat/r5h39-sumda-kgb` dari `main` setelah R5H37 di-merge.
Khusus Express (satu-satunya backend sejak R6A). Migrasi: **nomor berikutnya saat implementasi** — 078 = R5H37,
079 = R5H15, 080 = R5H38 Binfung (worktree `sdl-binfung`); perkiraan **081**.

Sumber:
- `panduan/RAKAP DAFTAR KGB YANG SUDAH SELESAI - DUMMY.xlsx` — sheet `2025-2026` (2.857 baris, register KGB yang SK
  gajinya sudah terbit) dan sheet `REKAP KGB` (jumlah per pangkat per tahun, rumus `COUNTIFS`).
- `panduan/DATABASE KGB, SL, UKP - DUMMY.xlsx` sheet `DATA KGB DAN SL` — kolom `TMT KGB` dan `KGB`, sudah diimpor ke
  Master Personel sejak R5H33 (`tmt_kgb`, `kgb`, migrasi 075).
- Tidak ada mockup KGB (mockup hanya placeholder "Pelayanan kepegawaian … KGB").
- `panduan/notulen.txt` baris 17: "6 bulan sebelum pension, ditandai ada kenaikan gaji berkala setiap 2 tahun" (T1).

## Kebutuhan (kata pemilik)

> Urutan rilis sesudah R5H37: "KGB, Satyalancana, lalu nominatif bulanan + Keluar-Masuk + rekap per bagian"
> (`docs/CATATAN-SESI-2026-12-06.md`).

Jawaban pemilik 2026-12-06 atas pertanyaan `/fitur`:
- Isi modul: **jadwal + register + rekap** dalam satu menu KGB.
- KGB selesai **memajukan Master Personel otomatis, dikonfirmasi petugas**.
- Gaji lama dan baru **diketik dari SK**, tanpa tabel gaji.
- **Impor RAKAP**; jenis `KGB` di Karier & Mutasi **tidak dipakai lagi** untuk data baru.
- **Permission KGB baru**, nominal gaji terbuka untuk semua pemegang `kgb.read`.

## Kondisi sekarang (hasil analisis berkas dummy dan kode)

- **Master Personel** menyimpan **KGB berikutnya**, bukan KGB terakhir:
  - `tmt_kgb` = TMT KGB berikutnya (RAKAP kolom O "KGB BERIKUTNYA");
  - `kgb` = masa kerja golongan (MKG) pada KGB berikutnya (RAKAP kolom H + 2), atau teks `SUDAH MAKSIMAL`;
  - distribusi kedua berkas hampir identik (mis. TMT `01-03-2028`: 911 vs 929 baris).
  - UI sekarang hanya berlabel "TMT KGB" / "KGB" dan `kgb` teks bebas ≤ 20 (R5H33 K12).
- **Siklus 2 tahun:** 2.824 dari 2.857 baris RAKAP punya KGB berikutnya = TMT + 24 bulan; 16 baris 0 bulan, sisanya
  36/48/−12 bulan (tampak salah input). TMT selalu tanggal 1.
- **Register RAKAP, kolom:** NO · NAMA · TANGGAL LAHIR · NRP (16 baris berisi NIP PNS) · PANGKAT (`BRIPTU/II/B`, dengan
  golongan) · GAJI POKOK · GAJI TERBARU · KGB (`n TAHUN`, MKG) · TMT · KEP DARI · NOMOR KEP · TANGGAL KEP · TMT KEP
  (SK pangkat terakhir) · MASA KERJA GOLONGAN (`10 TAHUN 3 BULAN`, per TMT KEP) · KGB BERIKUTNYA (atau `SUDAH
  MAKSIMAL`) · BAGIAN · NO KEP GAJI · TGL KEP GAJI (SK KGB, kolektif per batch: 14 SK Feb 2025–Nov 2026) · WAKTU
  PENGAJUAN (`=DAYS(KGB berikutnya, TODAY())`) · KET (`NKRI 4`, `SUS 1`, `SIP 54.1`; 787 kosong).
- **Rekap Excel:** jumlah per pangkat per **tahun tanggal SK gaji**, kelompok PAMEN, PAMA, BINTARA, TAMTAMA, PEMBINA,
  PENATA, PENGATUR, JURU. Label pangkat PNS di rekap (`PENATA / III C`) tidak cocok dengan data (`PENATA/III/C`), jadi
  semua PNS terhitung 0; KOMBES 2026 diketik manual; total 2.844 ≠ 2.857. Rekap sistem **akan berbeda** dari Excel.
- **Kenaikan gaji** tidak berupa persentase tetap (3,2 % / 11,4 % / 14,9 % / 18,5 %) — mengikuti lompatan tabel gaji.
- **Karier & Mutasi (R5H28)** punya jenis `KGB` (alur Diajukan → Diproses → Disetujui → Selesai) yang tidak mengubah
  master (R5H28 K2), dibatasi CHECK `sdl_sumda_karier_kgb`.

## Keputusan

| # | Hal | Keputusan | Sumber |
|---|---|---|---|
| K1 | Isi modul | Satu menu **KGB** (ADMINISTRASI SDM) dengan tiga tab: **Jadwal** (dihitung dari Master), **Register KGB selesai**, **Rekap** | Pemilik |
| K2 | Efek ke Master | Mencatat KGB selesai **mengusulkan** `tmt_kgb` = TMT KGB berikutnya dan `kgb` = MKG berikutnya; petugas mengonfirmasi atau mengoreksi, lalu Master maju dalam transaksi yang sama (pola R5H28 K2, dijaga `version` personel). Bisa dilewati per catatan ("jangan ubah Master") | Pemilik |
| K3 | Gaji | Gaji pokok lama dan baru **diketik dari SK** (rupiah bulat). Tanpa tabel gaji. Gaji baru ≥ gaji lama | Pemilik |
| K4 | Impor dan Karier | Register diisi lewat **impor Excel RAKAP** (pratinjau → simpan, pola R5H33) dan input manual. Jenis `KGB` di Karier & Mutasi **ditutup untuk data baru**: POST/PATCH ke jenis KGB ditolak, pengajuan KGB lama tetap terbaca dan boleh diselesaikan/dibatalkan | Pemilik |
| K5 | Hak akses | Permission baru `subbagsumda.kgb.read`, `subbagsumda.kgb.manage`, `subbagsumda.kgb.impor`. Operator, staf, dan Kasubbag Sumda: ketiganya; Kabagrenmin: `read`. Nominal gaji **terbuka** bagi pemegang `read`; gaji tidak pernah masuk audit atau log. Superadmin dan `must_change_password` tetap ditolak | Pemilik |
| K6 | Arti kolom Master | `tmt_kgb` = **TMT KGB berikutnya**, `kgb` = **MKG pada KGB berikutnya** (angka tahun) atau `SUDAH MAKSIMAL`. Label UI diganti "TMT KGB berikutnya" / "MKG KGB berikutnya". Format `kgb` baru: angka 0–40 atau `SUDAH MAKSIMAL`; nilai lama lain boleh dipertahankan (pola R5H37 K4) | Pemilik (usulan disetujui 2026-12-06) |
| K7 | Jadwal: siapa dan kapan | Personel **Aktif** dengan `tmt_kgb` terisi dan `kgb` ≠ `SUDAH MAKSIMAL`. Status jadwal: **Terlewat** (TMT < hari ini, belum tercatat di register), **Jatuh tempo** (≤ **90 hari**), **Akan datang**. Saringan: status, bagian, pangkat, bulan TMT; cari nama/NRP/NIP. Personel tanpa TMT KGB tampil di saringan "Belum ada TMT" | Pemilik (usulan disetujui 2026-12-06; 90 hari meniru waktu pengajuan Excel) |
| K8 | Isi register | Per catatan: personel (FK) · **snapshot** nama, NRP/NIP, pangkat + golongan (`BRIPTU/II/B`, teks), bagian · TMT KGB · MKG (tahun) · gaji lama · gaji baru · SK pangkat dasar (KEP dari, nomor, tanggal, TMT, MKG teks) · KGB berikutnya (tanggal) **atau** tanda sudah maksimal · nomor dan tanggal SK gaji · keterangan (teks bebas, mis. `NKRI 4`) | Pemilik (usulan disetujui 2026-12-06) |
| K9 | Usulan KGB berikutnya | Form mengusulkan TMT + 2 tahun dan MKG + 2. Batas maksimal **tidak dihitung sistem**: petugas mencentang "Sudah maksimal" (Excel: KOMPOL MKG 32). TMT wajib tanggal 1 | Pemilik (usulan disetujui 2026-12-06) |
| K10 | Keunikan | Satu catatan aktif per (personel, TMT KGB). Ganda → 409 `duplicate_kgb` | Pemilik (usulan disetujui 2026-12-06) |
| K11 | Koreksi dan arsip | Catatan bisa dikoreksi (PATCH, ber-`version`) dan diarsipkan oleh pemegang `manage`. Koreksi dan arsip **tidak** memundurkan Master (petugas memperbaikinya lewat formulir personel); dialog arsip mengingatkannya | Pemilik (usulan disetujui 2026-12-06) |
| K12 | Rekap | Jumlah KGB selesai per pangkat per **tahun tanggal SK gaji** (sama dengan Excel), dikelompokkan PAMEN/PAMA/BINTARA/TAMTAMA (Polri) dan PEMBINA/PENATA/PENGATUR/JURU (PNS), tiga tahun berjalan (tahun lalu, tahun ini, tahun depan), ditambah baris TOTAL. Catatan tanpa tanggal SK gaji dihitung menurut tahun TMT | Pemilik (usulan disetujui 2026-12-06) |
| K13 | Impor RAKAP | Sheet bawaan `2025-2026` (atau pilih sheet). Personel dicocokkan lewat NRP **atau** NIP (R5H37; kolom `NRP` berisi 18 digit = NIP). Tidak cocok → galat `belum_di_master` (tidak disimpan). Catatan yang sudah ada (personel + TMT) → `sama`/`berubah` (perbarui). Tambah/perbarui, **bukan** ganti utuh. Impor **tidak** memajukan Master (Master sudah berisi KGB berikutnya dari DATA KGB DAN SL). Tanggal teks `dd-mm-yyyy` dan `20 MARET 2023` diterima; KGB BERIKUTNYA `SUDAH MAKSIMAL` → tanda maksimal; kolom `NO`, `TANGGAL LAHIR`, `WAKTU PENGAJUAN` diabaikan | Pemilik (usulan disetujui 2026-12-06) |
| K14 | Ekspor dan dashboard | Laporan: ekspor CSV **register KGB** dan **jadwal KGB** (butuh `laporan.export` **dan** `kgb.read`; netralisasi formula seperti modul lain). Dashboard SDM: kartu "KGB jatuh tempo 90 hari" dan "KGB terlewat" | Pemilik (usulan disetujui 2026-12-06) |

## Alur

```
Master Personel (tmt_kgb, kgb = KGB berikutnya)
   │
   ├─► Tab Jadwal: Terlewat / Jatuh tempo ≤ 90 hari / Akan datang   (dihitung, tanpa tabel)
   │        │  tombol "Catat KGB selesai" pada baris
   │        ▼
   ├─► Formulir KGB selesai: TMT, MKG, gaji lama → baru, SK pangkat, SK gaji, keterangan
   │        │  usulan: KGB berikutnya = TMT + 2 th, MKG + 2  (atau ☑ Sudah maksimal)
   │        │  ☑ Perbarui Master Personel (bawaan: aktif)
   │        ▼
   │   satu transaksi: INSERT register + UPDATE personel (cek version) + audit tanpa nilai gaji
   │
   ├─► Tab Register: daftar, cari, saringan tahun SK/bagian/pangkat, detail, koreksi, arsip
   ├─► Impor RAKAP (pratinjau → simpan): hanya register, Master tidak berubah
   └─► Tab Rekap: per pangkat × tahun SK gaji (+ TOTAL); Laporan: CSV register & jadwal
```

Tidak ada alur status atau maker-checker: register mencatat SK yang **sudah terbit** (K4: proses pengajuan tidak lagi
dicatat di Karier).

## Backend yang melayani

Express (`apps/backend-express`), modul `src/modules/subbagsumda/` — berkas baru `kgb.js` (jadwal, register, rekap) dan
`kgb-impor.js` (impor RAKAP), memakai ulang `umum.js` (`permit`, `cariNomorSql`, `labelNomor` di frontend), pembaca XLSX
R5H33 (`src/http/xlsx.js`), dan `csv.js`. Caddyfile tidak berubah: seluruh `/api/*` sudah ke `api-express` sejak R6A.

## Endpoint baru / berubah

Semua di bawah `/api/v1/subbagsumda`, guard `AuthorizeOperational` (CSRF untuk non-GET, bukan Superadmin, bukan
`must_change_password`).

| Metode | Jalur | Hak | Isi |
|---|---|---|---|
| GET | `/kgb/jadwal` | `kgb.read` | Daftar personel per K7: `status` (`terlewat`\|`jatuh_tempo`\|`akan_datang`\|`belum_ada_tmt`), `bagian`, `pangkat`, `bulan`, `q`, halaman. Item: personel (+`nrp`,`nip`), `tmtKgb`, `mkg`, `sisaHari`, `status`, `sudahTercatat` |
| GET | `/kgb` | `kgb.read` | Register: `tahun` (SK gaji), `bagian`, `pangkat`, `q`, halaman |
| GET | `/kgb/:id` | `kgb.read` | Detail + riwayat perubahan (nama field saja) |
| POST | `/kgb` | `kgb.manage` | Catat KGB selesai (K8–K10) + `perbaruiMaster` {`tmtKgb`, `kgb`, `personelVersion`} opsional (K2). 409 `duplicate_kgb` / `version_conflict` |
| PATCH | `/kgb/:id` | `kgb.manage` | Koreksi (ber-`version`), tidak mengubah Master (K11) |
| DELETE | `/kgb/:id?version=` | `kgb.manage` | Arsip (soft delete) |
| GET | `/kgb/rekap` | `kgb.read` | K12 |
| POST | `/kgb/impor?mode=pratinjau\|simpan[&sheet=]` | `kgb.impor` + `kgb.read` | K13; `harap` (sidik berkas + jejak) seperti R5H33/R5H34 |
| GET | `/kgb/impor/contoh` | `kgb.impor` | Berkas contoh + sheet Petunjuk |
| GET | `/laporan/ekspor/kgb`, `/laporan/ekspor/kgb-jadwal` | `laporan.export` + `kgb.read` | K14 |
| GET | `/capabilities`, `/dashboard` | (ada) | **Aditif:** `canKgb*`, kartu K14 |
| GET/POST/PATCH | `/personel[/:id]` | (ada) | Validasi `kgb` K6 untuk nilai baru (kontrak berubah, dicatat) |
| POST, PATCH | `/karier[/:id]` | (ada) | **Berubah (K4):** jenis `KGB` untuk data baru → 400 `jenis_ditutup`; transisi status pengajuan KGB lama tetap boleh |

Semua perubahan dicatat di `apps/backend-express/docs/API-CONTRACT.md` § R5H39.

## Migrasi `0NN_sumda_kgb.sql` (perkiraan 081)

- Tabel baru **`sdl_sumda_kgb`**: `id` UUID, `personel_id` FK → `sdl_sumda_personel`, snapshot (`nama`, `nrp`, `nip`,
  `pangkat_golongan`, `bagian`), `tmt` DATE (CHECK tanggal 1), `mkg_tahun` SMALLINT 0–40, `gaji_lama`/`gaji_baru`
  BIGINT (CHECK 0 < lama ≤ baru ≤ 1.000.000.000), SK pangkat (`kep_dari`, `kep_nomor`, `kep_tanggal`, `kep_tmt`,
  `kep_mkg` teks), `berikutnya` DATE NULL + `sudah_maksimal` BOOLEAN (CHECK tepat satu terisi), `sk_gaji_nomor`,
  `sk_gaji_tanggal`, `keterangan`, `sumber` (`manual`\|`impor`), `version`, `created_*`/`updated_*`, `deleted_at`.
- Indeks unik `(personel_id, tmt) WHERE deleted_at IS NULL` (K10); indeks `sk_gaji_tanggal`, `tmt`.
- Tabel **`sdl_sumda_kgb_riwayat`** (nama field yang berubah, tanpa nilai), pola R5H36.
- Tiga permission + grant ke role BagRenmin yang **sudah ada** (pola 076), dan seed-bagrenmin Express ikut diperbarui.
- **Tidak** mengubah data Master atau Karier; tidak ada `UPDATE`/`DELETE` data lama. Penutupan jenis KGB di Karier
  (K4) di aplikasi, bukan CHECK baru (data lama tetap sah).
- Baris MANIFEST di `src/migrations/index.js`; penjaga `npm test`. Image lama tetap start di atas skema baru (hanya
  tabel/permission tambahan) → rollback image aman.

## Otorisasi

- **Bukan Engine A atau B.** Pola Subbagsumda: `permit(pool)` + `PERMIT_SQL` di `umum.js` mencocokkan
  `subbagsumda.kgb.*` lewat role aktif dan keanggotaan unit Subbagsumda **di SQL**. Satu unit pemilik, tanpa scope
  `own`/`assigned` dan tanpa klasifikasi; pemegang `read` melihat semua catatan.
- Jadwal membaca Master: butuh `kgb.read` saja (kolom yang ditampilkan sudah terbuka bagi pemegang `personel.read`;
  semua role yang diberi `kgb.read` juga memegang `personel.read`).
- Memperbarui Master dari form KGB (K2) cukup `kgb.manage`, **tidak** butuh `personel.update` (keputusan pemilik:
  KGB mengelola kolom KGB-nya sendiri) — hanya `tmt_kgb`, `kgb`, dan `version` yang boleh disentuh.
- Impor: `kgb.impor` **dan** `kgb.read` (pratinjau memperlihatkan data tersimpan — pelajaran review R5H34 D1).
- Data sensitif: gaji dan tanggal lahir **tidak** masuk audit, log, atau pesan galat; audit hanya nama field dan
  hitungan. Tanggal lahir dari RAKAP tidak disimpan (sudah di Master).
- **Dampak golden:** permission baru mengubah daftar permission/role → harness golden perlu **direkam ulang oleh
  pemilik** (`seed-docs`).

## Rencana uji

**Verify script baru `verify/r5h39-sumda-kgb.js`** (data uji berawalan angka `992739…`, pola R5H37):
- A. Jadwal: pengelompokan Terlewat/Jatuh tempo/Akan datang di batas 0 dan 90 hari; `SUDAH MAKSIMAL` dan non-Aktif
  tidak muncul; `belum_ada_tmt`; `sudahTercatat`; cari NRP dan NIP.
- B. Catat selesai: usulan +2 tahun/MKG + 2; Master maju dalam satu transaksi; `personelVersion` basi → 409 dan register
  **tidak** tersimpan; tanpa perbarui Master; sudah maksimal; TMT bukan tanggal 1 → 400; gaji baru < lama → 400;
  ganda → 409 `duplicate_kgb`; body strict.
- C. Koreksi/arsip tidak memundurkan Master; riwayat hanya nama field.
- D. Rekap: per pangkat × tahun SK, kelompok Polri/PNS, TOTAL; catatan tanpa SK pakai tahun TMT; arsip tidak dihitung.
- E. Impor RAKAP: berkas sintetis bergaya `2025-2026` (judul baris 1, tanggal teks `dd-mm-yyyy` dan `20 MARET 2023`,
  `SUDAH MAKSIMAL`, NIP di kolom NRP, personel tidak ada → `belum_di_master`, baris ganda, `harap` basi → 409); impor
  tidak mengubah Master.
- F. Karier: POST jenis KGB → 400 `jenis_ditutup`; pengajuan KGB lama tetap bisa diselesaikan.
- G. Ekspor CSV register/jadwal: judul, netralisasi formula; dashboard dan capabilities aditif.
- Regresi: verify r5h27, r5h28, r5h32, r5h33, r5h37.

**Skenario keamanan baru `x17_r5h39_sumda_kgb_guard`** (`security/scenarios/r5h39.js`):
- matriks hak: Superadmin, `must_change_password`, tanpa CSRF, Kabagrenmin (read saja) → 403 untuk POST/PATCH/DELETE/
  impor; pemegang `kgb.impor` tanpa `kgb.read` → 403 pratinjau; hak dicek **sebelum** body/berkas diurai;
- POST dengan `perbaruiMaster` tidak bisa menyentuh kolom personel selain `tmt_kgb`/`kgb` (kunci asing → 400);
- audit dan log tanpa nominal gaji maupun tanggal lahir;
- CSV: nomor SK/keterangan berawalan formula dinetralkan;
- berkas impor jahat (XML bom, zip besar) ditolak linear (pola x13);
- pencarian `q` `%`/`_` tidak membuka seluruh daftar.

Uji mutasi x17 (lepas cek hak impor → merah). Browser Edge 1440/390 untuk tiga tab, formulir, dan impor (satu halaman
disetujui pemilik dulu, sesuai `docs/DESIGN-BRIEF.md`).

## Di luar cakupan

- Tabel gaji pokok dan perhitungan gaji otomatis (K3); perhitungan batas MKG maksimal (K9).
- Alur pengajuan KGB (usulan → proses → SK) dan maker-checker; pembuatan/cetak SK KGB.
- Pengingat email/notifikasi KGB (dashboard dan tab Jadwal saja).
- Mengimpor ulang kolom KGB Master dari RAKAP (Master tetap dari DATA KGB DAN SL, R5H33).
- Memindahkan pengajuan KGB lama di Karier ke register.
- Satyalancana, nominatif bulanan, Keluar-Masuk, rekap per bagian (rilis berikutnya).
- Golongan PNS/Polri sebagai master data terpisah (golongan dicatat sebagai teks snapshot di register).

## Temuan dan pertanyaan terbuka

| # | Hal | Keterangan |
|---|---|---|
| T1 | Notulen baris 17 | **Terjawab:** berkas ada (tidak di-commit). "6 bulan sebelum pension, ditandai ada kenaikan gaji berkala setiap 2 tahun" → siklus 2 tahun (sesuai data) + tanda di Jadwal untuk personel yang menjelang pensiun; tafsiran rinci di Rencana Implementasi |
| T2 | Arti kolom KET | `NKRI 2–10`, `SUS 1–2`, `SIP 54.1`: disimpan sebagai teks bebas (K8). Bila ini gelombang/angkatan yang perlu disaring, jadi master data di rilis lain |
| T3 | Data RAKAP tidak rapi | 33 baris selisih TMT → berikutnya ≠ 24 bulan; `BRIPKA/II/A` (golongan keliru); "KEPOLRI" salah ketik. Impor menyimpan apa adanya (tanpa koreksi) dan pratinjau menandai selisih ≠ 24 bulan sebagai **peringatan**, bukan galat |
| T4 | Rekap berbeda dari Excel | Lihat Kondisi sekarang; pengguna perlu diberi tahu bahwa angka sistem lebih lengkap (PNS ikut terhitung) |

## Rencana Implementasi

> Disusun 2026-12-06 dari checkout `feat/r5h37-sumda-nrp-nip` (d2ffa72). Implementasi dimulai setelah R5H37 di-merge ke `main`.
> Nomor baris di bawah mengacu ke checkout itu. Nomor migrasi, skenario keamanan, dan entri DEVIATIONS ditulis "berikutnya
> saat implementasi", karena R5H38 (worktree `sdl-binfung`) sudah memesan 080, **x17**, dan kemungkinan C18.

### 0. Temuan dari membaca kode (T5–T22; T1–T4 ada di atas)

| # | Temuan | Bukti | Akibat pada rancangan |
|---|---|---|---|
| T5 | Tidak ada endpoint `/subbagsumda/capabilities` bersama. Tiap modul punya capabilities sendiri | `personel.js:259`, `karier.js:191`, `pengadaan.js:240`, `laporan.js:169–176` | Capabilities KGB dibuat di **`GET /kgb/capabilities`** (baru). `laporan/capabilities.modul` bertambah dua kunci. `personel/capabilities` tidak berubah |
| T6 | `hakModul` di Laporan hanya memetakan tiga permission. Verify menghitung tepat 14 modul ekspor | `laporan.js:171`, `verify/r5h32…:307`, `verify/r5h34…:357` | Tambahkan `subbagsumda.kgb.read` ke `hakModul`; tanpa itu `modul.kgb` selalu `false` (pelajaran R5H36 T7). Hitungan verify 14 → 16 |
| T7 | Aturan ekspor R5H32 K41 melarang teks bebas di CSV | `ekspor.js:19–20` | Kolom `KET` (`NKRI 4`) adalah teks bebas. Perlu keputusan **R7** |
| T8 | **x17 sudah dipesan R5H38** | `sdl-binfung/docs/R5H38-…md:5, :378` | Skenario R5H39 = **`x18_r5h39_sumda_kgb_guard`** (atau nomor berikutnya). Rancangan di atas menyebut x17 |
| T9 | Pembaca XLSX ada di `src/http/xlsx-baca.js` (`bacaXlsx`). `src/http/xlsx.js` adalah pembuat berkas (`buildXlsx`) | `personel-impor.js:6–7` | Impor memakai `bacaXlsx`; berkas contoh memakai `buildXlsx` |
| T10 | Parser R5H33/R5H37 sudah mencakup format RAKAP. `tanggalSel` menerima `dd-mm-yyyy` dan `20 MARET 2023`. `cariJudul` berparameter. `pangkatPolri` hanya membaca teks sebelum `/` (`BRIPTU/II/B` → `BRIPTU`; `BRIPKA/II/A` yang golongannya keliru tetap terbaca). `pangkatPns` mencocokkan nama dengan golongan (`PENATA/III/C` → `III/c`) | `personel-normalisasi.js:34, 67–84, 116, 134–158` | `kgb-normalisasi.js` memakai ulang semuanya; tidak ada parser baru untuk tanggal, nomor, atau pangkat |
| T11 | Master pangkat Polri sudah punya `rank_group` (Tamtama/Bintara/Perwira Pertama/Perwira Menengah/Perwira Tinggi). Golongan PNS berbentuk `I/a`…`IV/e` | `021_polri_rank_master.sql:6, 11–32`, `umum.js:35–36` | Rekap tidak perlu mengurai teks `pangkat_golongan`. Register menyimpan **`jenis` + `pangkat_kode`** di samping teks snapshot K8 (**R8**). PATI tidak ada di Excel: baris PATI tampil hanya bila datanya ada |
| T12 | `kgb` Master sekarang teks bebas ≤ 20, baik di formulir maupun impor. Verify mengimpor angka `8` → `'8'` | `personel.js:159`, `personel-normalisasi.js:24, 240`, `verify/r5h33…:69, 193` | Validasi K6 dipasang di `validasi()` dengan pengecualian nilai lama (pola R5H37, `personel.js:175–176`). Untuk impor R5H33 perlu keputusan **R6** |
| T13 | Selesai karier sudah mencatat `subbagsumda.personel.update` dengan `fields` tanpa nilai, dan memeriksa `personelVersion` → 409 `personel_berubah` | `karier.js:373, 381–385, 401` | K2 meniru pola ini persis: audit `{fields:['tmtKgb','kgb'], version}`. Kode galat: **R3** |
| T14 | Karier mengunci baris karier dulu, lalu personel, untuk menghindari deadlock dengan indeks unik + FK | `karier.js:32–33, 362` | POST KGB mengunci personel lebih dulu (`FOR NO KEY UPDATE` bila Master ikut maju, `FOR SHARE` bila tidak), baru INSERT register. Dua POST ganda berurutan, yang kedua mendapat 23505 → 409 `duplicate_kgb` |
| T15 | `makeHandle` mengubah 23514/23503 menjadi 400 `invalid_input` tanpa mencatat log. Detail galat pg memuat isi baris yang gagal (termasuk gaji) | `umum.js:73–91` | Validasi gaji di JS sebelum SQL. Handler KGB **tidak boleh** `console.error(error)` |
| T16 | Badan JSON dibaca `rawBody` (dengan batas ukuran) sebelum handler; `need()` dipanggil sebelum `parsePayload`. Untuk multipart, `need()` dipanggil sebelum `readSingleFile` | `personel.js:255, 312–314`, `personel-impor.js:245–255` | "Hak sebelum body diurai" berarti sebelum parse/validasi (JSON) dan sebelum berkas dibaca (impor) |
| T17 | Jenis `KGB` dipakai sebagai jenis "generik" di banyak uji lama | `verify/r5h28…:102, 125–133, 156, 179, 192–200, 238, 243`, `security/scenarios/r5h28.js:84, 111, 219–236`, `verify/r5h37…:158` | Uji ini **harus diubah** (lihat §8). Pengajuan KGB lama dibuat lewat SQL untuk menguji transisi K4 |
| T18 | `kgb.manage` memajukan Master tanpa `personel.update` (K5/K2). Di seed, ketiga role pemegang `kgb.manage` juga memegang `personel.update` | `seed-bagrenmin.js:61–63` | Dalam praktik tidak ada eskalasi hak. Kolom yang bisa disentuh dibatasi di SQL: hanya `tmt_kgb`, `kgb`, `version`, `updated_*` |
| T19 | Operator dan staf tidak memegang `laporan.export` | `seed-bagrenmin.js:61–62` | Ekspor KGB (K14) hanya tersedia untuk Kasubbag dan Kabagrenmin, sama dengan modul lain |
| T20 | Arti `sudahTercatat`. Setelah Master maju, baris personel di Jadwal menunjuk KGB **berikutnya**, jadi KGB yang baru dicatat memang hilang dari Jadwal. Kalau "jangan ubah Master" dipilih, baris tetap di TMT lama dan sudah ada di register | `sdl_sumda_personel.tmt_kgb` (075:21) | `sudahTercatat` = ada register aktif dengan `(personel_id, tmt = p.tmt_kgb)`. Baris seperti ini **tidak** boleh dihitung Terlewat. Usulan status kelima `tercatat`: **R2** |
| T21 | Runner menerapkan berkas yang belum tercatat menurut urutan nama, tanpa memeriksa celah nomor. `load()` menuntut isi folder sama persis dengan MANIFEST | `src/migrations/index.js:146–156, 190–211` | 081 boleh masuk sebelum 079/080. Saat R5H38 di-merge, baris MANIFEST disusun ulang secara berurutan |
| T22 | Golden harness 127 (`/admin/permissions`) dan 128 (`/admin/roles`) varian superadmin memuat daftar permission. Path `/subbagsumda/kgb` tidak ada di registry harness | `harness/registry.js:355–359`, `docs/R5H36…:207–214` | Hanya golden 127/128 superadmin yang berubah. **Perekaman ulang dilakukan pemilik** |

### 1. Backend yang diubah

- **Hanya Express.** `infra/Caddyfile:30–32` meneruskan seluruh `/api/*` ke `api-express:8080`; Caddyfile tidak berubah.
- Router baru dipasang di `src/app.js` setelah baris 145:
  `v1.use('/subbagsumda/kgb', operational, createSumdaKgbRouter({ pool }))`.
  Mount spesifik ini meniru R5H27 (`app.js:122–127`) dan memakai guard `AuthorizeOperational`.
- Go sudah pensiun (`apps/backend/PENSIUN.md`, tag `pre-pensiun-go`) dan tidak mengenal tabel Sumda. Go tidak boleh jalan di atas DB ini (aturan kontrak 6). Pertanyaan "bila prefix di-rollback ke Go" kini dijawab §3.

### 2. Dampak kontrak API

**Endpoint baru** (Express saja, `/api/v1/subbagsumda/kgb`). Urutan route: `capabilities`, `jadwal`, `rekap`, `impor/contoh`, `impor` dideklarasikan **sebelum** `/:id`.

| Metode | Jalur | Hak (dicek sebelum parse) | Respons / galat |
|---|---|---|---|
| GET | `/kgb/capabilities` | — | `{canRead, canManage, canImport: read∧impor, canExport: laporan.export∧read, ambangHari: 90, bulanPensiun: 6}` |
| GET | `/kgb/jadwal?status=&bagian=&pangkat=&bulan=YYYY-MM&tanda=menjelang_pensiun&q=&page=&size=` | read | `{ringkas:{terlewat,jatuh_tempo,akan_datang,tercatat,belum_ada_tmt}, items, total, page, size}`. Kunci query lain → 400 |
| GET | `/kgb?tahun=&bagian=&pangkat=&q=&page=&size=` | read | Register, urut `coalesce(sk_gaji_tanggal,tmt) DESC` |
| GET | `/kgb/:id` | read | `{item, personel:{tmtKgb,kgb,version}, riwayat:[{peristiwa,fields,masterMaju,oleh,pada}]}` |
| POST | `/kgb` | manage | 201 `{item, master}`. 409 `duplicate_kgb`/`personel_berubah`/`master_lebih_baru`/`personel_terarsip`; 400 `invalid_body`/`invalid_input`/`invalid_rank` |
| PATCH | `/kgb/:id` | manage | Badan penuh + `version` (tanpa `personelId`, tanpa `perbaruiMaster`) → 200. 409 `version_conflict`/`duplicate_kgb` |
| DELETE | `/kgb/:id?version=` | manage | 204 (arsip) |
| GET | `/kgb/rekap?tahun=` | read | Lihat §6.4 |
| GET | `/kgb/impor/contoh` | impor | `.xlsx` sheet `2025-2026` (judul saja) + `Petunjuk` |
| POST | `/kgb/impor?mode=pratinjau\|simpan[&sheet=&sidik=&harap=]` | read **dan** impor | Pola R5H33: 409 `berkas_berubah`/`pratinjau_kedaluwarsa`, 413, 400 `sheet_tidak_ditemukan`/`kolom_wajib_hilang`/`kolom_ganda`/`bukan_xlsx` |

**Endpoint lama yang berubah:**

| Endpoint | Perubahan | Kompatibel mundur? |
|---|---|---|
| POST/PATCH `/personel[/:id]` | Nilai `kgb` baru wajib `''`, angka 0–40, atau `SUDAH MAKSIMAL` (diterima beda huruf, disimpan kanonik). Nilai lama yang tidak diubah tetap boleh | Tidak untuk nilai baru di luar format (400 `invalid_input`) |
| POST `/personel/impor` | Hanya bila **R6** disetujui: `kgb` dinormalkan, galat baris baru `kgb_tidak_sah` | Aditif (kode galat baru) |
| POST `/karier` jenis `KGB` | 400 `jenis_ditutup` | **Tidak** (disengaja, K4) |
| PATCH `/karier/:id` atas pengajuan KGB | 400 `jenis_ditutup` (K4 apa adanya; **R10**) | **Tidak** |
| POST `/karier/:id/aksi` atas KGB lama | Tidak berubah (`proses`/`setujui`/`tolak`/`batalkan`/`selesai`) | Ya |
| GET `/karier/capabilities` | + `jenisTerbuka: ['UKP','MUTASI','PENYESUAIAN_JABATAN']` | Aditif |
| GET `/dashboard` | `totals.kgbJatuhTempo90`, `totals.kgbTerlewat`; bernilai `null` tanpa `kgb.read` | Aditif |
| GET `/laporan/capabilities`, `/laporan/ekspor/:modul` | Modul `kgb` dan `kgb-jadwal`; hak `laporan.export` + `kgb.read` | Aditif |
| GET `/admin/permissions`, `/admin/roles` | Data: +3 permission, +10 grant | Golden 127/128 |

**Dokumen kontrak:**
- `API-CONTRACT.md`: § R5H39 baru, plus penanda `**+R5H39:**` di § R5H27 (validasi `kgb`, dashboard), § R5H28 (`jenis_ditutup`, `jenisTerbuka`), § R5H32 (dua modul ekspor), dan § R5H33 (bila R6 disetujui).
- `DEVIATIONS.md`: entri **C18** (atau nomor berikutnya) berisi T5–T22, ditulis **sebelum kode** (aturan kontrak 3).

### 3. Rollback

Jalankan image Express sebelumnya (R5H37 atau R5H38) di atas skema 081.

- `verify()` (`index.js:231–241`) hanya memeriksa entri MANIFEST milik image itu, jadi image lama menyala tanpa protes.
- Apa yang terjadi di image lama:
  - path `/kgb*` menjadi 404 dan tabel `sdl_sumda_kgb*` tidak dibaca;
  - menu KGB di frontend gagal memuat (frontend juga dikembalikan bersama image);
  - Karier menerima jenis KGB lagi, sehingga pengajuan KGB baru bisa muncul selama jendela rollback (tidak berbahaya: tidak menyentuh Master);
  - `kgb` Master kembali teks bebas ≤ 20;
  - permission baru tetap tampil di `/admin/permissions` tanpa endpoint yang memakainya.
- **Tidak ada data yang hilang atau rusak.** Nilai Master yang sudah dimajukan lewat KGB tetap sah; skema hanya bertambah.
- **Tidak perlu migrasi balik**, dan DROP tabel tidak dianjurkan (menghapus register).
- `deploy.sh` trap (`:142–165`, R5H37 T2) mengembalikan image tanpa mengembalikan DB. Untuk rilis ini perilaku itu aman.
- Rekomendasi: maju-perbaiki sebagai jalur baku; rollback image hanya sebagai darurat.

### 4. Migrasi `db/migrations/0NN_sumda_kgb.sql` (nomor berikutnya saat implementasi, perkiraan 081)

```sql
-- R5H39 (2026-12-xx): Subbagsumda KGB — register KGB selesai. Dokumen docs/R5H39-SUMDA-KGB.md. EXPRESS SAJA.
-- HANYA tabel baru + 3 permission + grant ke role yang SUDAH ADA (pola 076). Master Personel dan Karier TIDAK diubah:
-- arti tmt_kgb/kgb (K6) dan penutupan jenis KGB (K4) ditegakkan aplikasi; data lama tetap sah.
-- Penjaga safety.js menolak substring "UPDATE ": FK tanpa klausa ON-UPDATE, deskripsi permission tanpa kata itu.
CREATE TABLE sdl_sumda_kgb (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 personel_id UUID NOT NULL REFERENCES sdl_sumda_personel(id) ON DELETE RESTRICT,
 -- snapshot saat dicatat (K8)
 nama VARCHAR(200) NOT NULL CHECK (length(btrim(nama)) BETWEEN 3 AND 200),
 nrp VARCHAR(64), nip VARCHAR(64),
 jenis VARCHAR(8) NOT NULL CHECK (jenis IN ('Polri','PNS')),
 pangkat_kode VARCHAR(16) NOT NULL CHECK (length(btrim(pangkat_kode)) BETWEEN 3 AND 16),   -- R8: kode Polri / golongan PNS
 pangkat_golongan VARCHAR(40) NOT NULL CHECK (length(btrim(pangkat_golongan)) BETWEEN 2 AND 40), -- teks SK, mis. BRIPTU/II/B
 bagian VARCHAR(200) NOT NULL DEFAULT '',
 tmt DATE NOT NULL CHECK (extract(day FROM tmt) = 1 AND tmt BETWEEN DATE '1970-01-01' AND DATE '2100-12-01'),
 mkg_tahun SMALLINT NOT NULL CHECK (mkg_tahun BETWEEN 0 AND 40),
 gaji_lama BIGINT NOT NULL,
 gaji_baru BIGINT NOT NULL,
 kep_dari VARCHAR(100) NOT NULL DEFAULT '', kep_nomor VARCHAR(100) NOT NULL DEFAULT '',
 kep_tanggal DATE, kep_tmt DATE, kep_mkg VARCHAR(40) NOT NULL DEFAULT '',
 berikutnya DATE,
 sudah_maksimal BOOLEAN NOT NULL DEFAULT FALSE,
 sk_gaji_nomor VARCHAR(100) NOT NULL DEFAULT '', sk_gaji_tanggal DATE,
 keterangan VARCHAR(100) NOT NULL DEFAULT '',
 sumber VARCHAR(6) NOT NULL CHECK (sumber IN ('manual','impor')),
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 deleted_at TIMESTAMPTZ,
 CONSTRAINT sdl_sumda_kgb_nomor_check CHECK ((nrp IS NULL) <> (nip IS NULL)),
 CONSTRAINT sdl_sumda_kgb_gaji_check CHECK (gaji_lama > 0 AND gaji_lama <= gaji_baru AND gaji_baru <= 1000000000),
 CONSTRAINT sdl_sumda_kgb_berikutnya_check CHECK ((berikutnya IS NULL) = sudah_maksimal)
);
CREATE UNIQUE INDEX sdl_sumda_kgb_aktif_uq ON sdl_sumda_kgb(personel_id, tmt) WHERE deleted_at IS NULL;   -- K10
CREATE INDEX sdl_sumda_kgb_tahun_idx ON sdl_sumda_kgb((coalesce(sk_gaji_tanggal, tmt))) WHERE deleted_at IS NULL; -- K12
CREATE INDEX sdl_sumda_kgb_tmt_idx ON sdl_sumda_kgb(tmt DESC) WHERE deleted_at IS NULL;

-- Riwayat: NAMA field saja, tanpa nilai (gaji tidak pernah masuk riwayat/audit, K5).
CREATE TABLE sdl_sumda_kgb_riwayat (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 kgb_id UUID NOT NULL REFERENCES sdl_sumda_kgb(id) ON DELETE RESTRICT,
 peristiwa VARCHAR(8) NOT NULL CHECK (peristiwa IN ('catat','impor','koreksi','arsip')),
 fields TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(fields) <= 30 AND array_position(fields, NULL) IS NULL),
 master_maju BOOLEAN NOT NULL DEFAULT FALSE,
 oleh UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 pada TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sdl_sumda_kgb_riwayat_idx ON sdl_sumda_kgb_riwayat(kgb_id, id);

INSERT INTO sdl_permissions(permission_key, description) VALUES
 ('subbagsumda.kgb.read', 'Lihat jadwal, register, dan rekap KGB Subbagsumda'),
 ('subbagsumda.kgb.manage', 'Catat, koreksi, dan arsipkan KGB selesai; memajukan kolom KGB Master Personel'),
 ('subbagsumda.kgb.impor', 'Impor Excel RAKAP KGB selesai Subbagsumda')
ON CONFLICT (permission_key) DO NOTHING;

INSERT INTO sdl_role_permissions(role_key, permission_key)
SELECT r.role_key, p.permission_key FROM sdl_roles r JOIN (VALUES
  ('br_op_subbagsumda','subbagsumda.kgb.read'), ('br_op_subbagsumda','subbagsumda.kgb.manage'), ('br_op_subbagsumda','subbagsumda.kgb.impor'),
  ('br_staf_subbagsumda','subbagsumda.kgb.read'), ('br_staf_subbagsumda','subbagsumda.kgb.manage'), ('br_staf_subbagsumda','subbagsumda.kgb.impor'),
  ('br_kasubbagsumda','subbagsumda.kgb.read'), ('br_kasubbagsumda','subbagsumda.kgb.manage'), ('br_kasubbagsumda','subbagsumda.kgb.impor'),
  ('br_kabagrenmin','subbagsumda.kgb.read')
) AS p(role_key, permission_key) ON p.role_key = r.role_key
ON CONFLICT (role_key, permission_key) DO NOTHING;
```

**Penjaga dan pendaftaran:**
- **Penjaga:** semua pernyataan adalah CREATE TABLE/INDEX atau INSERT … DO NOTHING, sehingga **tidak ada pengecualian baru** di `safety.js` (`REVIEWED_STATEMENTS`/`REVIEWED_ALTERS` tetap). Pola ini sama dengan 076, yang lolos tanpa entri.
- **MANIFEST** (`src/migrations/index.js:46–125`): tambah `'sql/0NN_sumda_kgb.sql'` setelah entri terakhir yang ada saat implementasi.
- **`test/migrations.test.js`:** uji baru mengikuti pola `:158–184`:
  - hanya `CREATE TABLE SDL_SUMDA_KGB…`, `CREATE (UNIQUE )?INDEX SDL_SUMDA_KGB…`, `INSERT INTO SDL_PERMISSIONS`, dan `INSERT INTO SDL_ROLE_PERMISSIONS`;
  - nama tabel yang disebut hanya `SDL_SUMDA_KGB*`, `SDL_SUMDA_PERSONEL`, `SDL_USERS`, `SDL_PERMISSIONS`, `SDL_ROLES`, `SDL_ROLE_PERMISSIONS`;
  - `SDL_SUMDA_KGB_GAJI_CHECK` dan `SDL_SUMDA_KGB_AKTIF_UQ` ada;
  - `ALTER TABLE sdl_sumda_personel …` dan `ALTER TABLE sdl_sumda_karier …` ditolak untuk berkas ini;
  - `ON UPDATE CASCADE` ditolak.
- **Seed:** `src/cli/seed-bagrenmin.js:61, 62, 63` mendapat ketiga permission; `:67` (Kabagrenmin) mendapat `kgb.read`. Batas `rosterValid()` tetap 13/13.
- Tabel bertambah 2. Angka di CLAUDE.md hanya diperbarui dengan persetujuan pemilik.

### 5. Otorisasi

- **Bukan Engine A (access/policy) dan bukan Engine B (`unitwork.permit`).** Pola Subbagsumda dipakai: `permit(pool).can/need` dengan `PERMIT_SQL` (`umum.js:38–47`).
  - Grant unit `subbagsumda` aktif, tidak dicabut, belum kedaluwarsa (`:41–42`).
  - Role aktif dan bukan superadmin (`:43`); permission persis (`:44`).
  - User aktif dan `NOT must_change_password` (`:45`); bukan pemegang role superadmin (`:46`).
  - Tanpa scope `own`/`assigned` dan tanpa klasifikasi.

| Role | kgb.read | kgb.manage | kgb.impor | laporan.export (sudah ada) |
|---|---|---|---|---|
| br_op_subbagsumda | ✓ | ✓ | ✓ | — |
| br_staf_subbagsumda | ✓ | ✓ | ✓ | — |
| br_kasubbagsumda | ✓ | ✓ | ✓ | ✓ |
| br_kabagrenmin | ✓ | — | — | ✓ |
| Superadmin / `must_change_password` | ditolak `PERMIT_SQL` + guard | | | |

- **Penyaringan di SQL.** Hak diputuskan satu `SELECT EXISTS` sebelum query data. Register tidak punya penyaringan per baris (K5: pemegang `read` melihat semua). Filter (status, bagian, pangkat, tahun, `q` lewat `cariNomorSql`, `umum.js:177`, berkurung) ditempel dengan `AND` di WHERE dan tidak pernah disaring setelah SELECT. Untuk `q`, `%`/`_`/`\` di-escape (pola `personel.js:292`).
- **Hak sebelum isi.** `need()` adalah pernyataan pertama di setiap handler, sebelum `body()`/`teks()`/`idParam()`. Untuk impor: `need(read)` dan `need(impor)` sebelum `readSingleFile` (T16).
- **K2 di SQL.** `UPDATE sdl_sumda_personel SET tmt_kgb=$3, kgb=$4, updated_by=$5, updated_at=now(), version=version+1 WHERE id=$1 AND version=$2 AND deleted_at IS NULL`. Daftar kolom adalah konstanta di kode. `perbaruiMaster` hanya menerima kunci `tmtKgb`, `kgb`, `personelVersion`; kunci lain → 400 `invalid_input`.
- **Data sensitif.** Audit `subbagsumda.kgb.{create,update,archive,impor}` hanya membawa kunci daftar putih `{fields, version, sumber, masterMaju, baru, berubah, sama, galat, baris}`. Gaji, tanggal lahir, nomor SK, dan keterangan tidak pernah masuk audit, log, maupun badan galat (galat impor hanya `{baris, nrp, nomorJenis, kode, kolom}`). Tanggal lahir RAKAP tidak dipetakan sama sekali. Jadwal tidak memilih `tanggal_lahir`.

### 6. Rancangan modul

**6.1 `src/modules/subbagsumda/kgb.js`**
- Konstanta:
  - `P = {read, manage, impor}`;
  - `STATUS_JADWAL = ['terlewat','jatuh_tempo','akan_datang','tercatat','belum_ada_tmt']`;
  - `AMBANG_HARI = 90`, `BULAN_PENSIUN = 6`;
  - `KGB_MAKS = 'SUDAH MAKSIMAL'`, `KGB_RE = /^(?:[0-9]|[1-3][0-9]|40)$/`;
  - `handle = makeHandle({ sdl_sumda_kgb_aktif_uq: 'duplicate_kgb' })`.
- Ekspor bersama (satu-satunya rumus, pola `tahapSql`, `personel.js:77`): `statusKgbSql(alias='p', hari=HARI_INI)`, `TERCATAT_SQL`, `MENJELANG_PENSIUN_SQL`, `KGB_MAKS_SQL`, `jadwalSql(where)`, `kelompokSql()`, `normalKgb(v)`. Semuanya dipakai jadwal, dashboard, dan ekspor.

```sql
-- inti jadwal (K7 + T20 + tanda notulen-17, R1)
SELECT p.id::text, p.nrp, p.nip, p.nama, p.jenis, p.pangkat, coalesce(rm.short_name,p.pangkat) AS pangkat_label,
       p.unit_kerja, p.tmt_kgb::text AS tmt_kgb, p.kgb, p.tanggal_pensiun::text AS tanggal_pensiun, p.version,
       (p.tmt_kgb - HARI_INI) AS sisa_hari,
       EXISTS(SELECT 1 FROM sdl_sumda_kgb k WHERE k.personel_id=p.id AND k.tmt=p.tmt_kgb AND k.deleted_at IS NULL) AS tercatat,
       (p.tmt_kgb IS NOT NULL AND p.tanggal_pensiun IS NOT NULL
          AND p.tmt_kgb >= (p.tanggal_pensiun - interval '6 months')::date) AS menjelang_pensiun,
       (p.tmt_kgb IS NOT NULL AND p.tanggal_pensiun IS NOT NULL AND p.tmt_kgb > p.tanggal_pensiun) AS setelah_pensiun,
       CASE WHEN p.tmt_kgb IS NULL THEN 'belum_ada_tmt'
            WHEN EXISTS(...) THEN 'tercatat'
            WHEN p.tmt_kgb < HARI_INI THEN 'terlewat'
            WHEN p.tmt_kgb - HARI_INI <= 90 THEN 'jatuh_tempo' ELSE 'akan_datang' END AS status
  FROM sdl_sumda_personel p LEFT JOIN sdl_polri_rank_master rm ON p.jenis IS DISTINCT FROM 'PNS' AND rm.code=p.pangkat
 WHERE p.deleted_at IS NULL AND p.status='Aktif'
   AND upper(regexp_replace(btrim(p.kgb),'\s+',' ','g')) <> 'SUDAH MAKSIMAL'
   AND <filter: status (ekspresi CASE yang sama), unit_kerja=, pangkat/short_name=, to_char(tmt_kgb,'YYYY-MM')=, menjelang_pensiun, q>
 ORDER BY (status='tercatat'), p.tmt_kgb NULLS LAST, lower(p.nama), p.id LIMIT/OFFSET
```

- **Item jadwal:**
  - `{personel:{id,nrp,nip,nama,jenis,pangkatLabel,bagian,version}, tmtKgb, mkg, sisaHari, status, sudahTercatat, menjelangPensiun, setelahPensiun, tanggalPensiun}`;
  - `usulan:{tmt: tmtKgb, mkg: kgb angka|null, berikutnya: tmtKgb+2 th, mkgBerikutnya: mkg+2}`. Formulir tidak menghitung sendiri: TMT dan MKG register = nilai Master (Master berisi KGB yang sedang dicatat), usulan Master = +2.
  - `ringkas` dihitung dengan `count(*) FILTER` dari CTE yang sama tanpa filter status.
- **`POST /kgb` → `catat()`.** Urutan pemeriksaan:
  1. `need(manage)`.
  2. `body(req, FIELD_KGB)`, dengan kunci: `personelId`, `pangkatGolongan`, `bagian`, `tmt`, `mkg`, `gajiLama`, `gajiBaru`, `kepDari`, `kepNomor`, `kepTanggal`, `kepTmt`, `kepMkg`, `berikutnya`, `sudahMaksimal`, `skGajiNomor`, `skGajiTanggal`, `keterangan`, `perbaruiMaster`.
  3. Validasi isian:
     - `tmt` tanggal 1;
     - `mkg` bilangan bulat 0–40;
     - gaji bilangan bulat aman, `0 < lama ≤ baru ≤ 1e9` (selain itu 400 `invalid_input`);
     - `sudahMaksimal` ⇔ `berikutnya` kosong;
     - `berikutnya` tanggal 1 dan > `tmt` (hanya input manual);
     - teks lewat `teks()`, `keterangan` sebaris ≤ 100.
  4. Validasi `perbaruiMaster`:
     - objek strict;
     - `kgb` lolos `normalKgb`;
     - bila maksimal, `kgb` wajib `SUDAH MAKSIMAL` dan `tmtKgb` wajib `''` (**R5**: `tmt_kgb` tidak disentuh);
     - selain itu `tmtKgb` tanggal 1 dan > `tmt`.
  5. Transaksi:
     1. `SELECT … FROM sdl_sumda_personel WHERE id=$1 FOR NO KEY UPDATE` (atau `FOR SHARE` tanpa `perbaruiMaster`). Tidak ada → 404; terarsip → 409 `personel_terarsip`. Status tidak dibatasi (**R13**).
     2. Pangkat dari `pangkatGolongan` lewat `pangkatPolri`/`pangkatPns` dengan jenis Master; tidak cocok → 400 `invalid_rank`. Snapshot nama/nrp/nip/jenis diambil dari Master.
     3. Bila `perbaruiMaster`:
        - `personelVersion ≠ version` → 409 `personel_berubah` (**R3**);
        - `p.tmt_kgb > tmtKgb baru` → 409 `master_lebih_baru` (**R4**);
        - jalankan UPDATE §5.
     4. `INSERT sdl_sumda_kgb`.
     5. Riwayat `catat` (`master_maju`).
     6. Audit `subbagsumda.kgb.create` `{sumber:'manual', masterMaju}`.
     7. Bila Master maju: audit `subbagsumda.personel.update` `{fields:['tmtKgb','kgb'], version}` (T13, tampil di Aktivitas dashboard). Nilai yang berbeda dari usulan +2 dicatat `fields` + `dikoreksi` di riwayat, tanpa nilai.
  6. Respons 201 `{item, master: {tmtKgb, kgb, version} | null}`.
- **`PATCH /:id`.** Badan penuh tanpa `personelId`/`perbaruiMaster`, ditambah `version`. Ambil `FOR UPDATE`; version beda → 409. Hitung `fields` yang berubah (nama saja), UPDATE `version+1`, riwayat `koreksi`, audit. Master tidak pernah disentuh (K11).
- **`DELETE /:id?version=`.** Isi `deleted_at`, `version+1`, riwayat `arsip`, audit. Respons 204 dengan `Cache-Control: no-store`.

**6.2 Rekap (`GET /kgb/rekap?tahun=`, K12).** `tahun` adalah tahun tengah, bawaannya tahun ini WIB; kolom = `tahun-1, tahun, tahun+1`.

```sql
SELECT k.jenis, k.pangkat_kode, coalesce(rm.short_name,k.pangkat_kode) AS label, rm.sort_order,
       CASE WHEN k.jenis='PNS' THEN CASE split_part(k.pangkat_kode,'/',1) WHEN 'IV' THEN 'PEMBINA' WHEN 'III' THEN 'PENATA'
                                     WHEN 'II' THEN 'PENGATUR' ELSE 'JURU' END
            ELSE CASE rm.rank_group WHEN 'Perwira Tinggi' THEN 'PATI' WHEN 'Perwira Menengah' THEN 'PAMEN'
                                    WHEN 'Perwira Pertama' THEN 'PAMA' WHEN 'Bintara' THEN 'BINTARA' ELSE 'TAMTAMA' END END AS kelompok,
       extract(year FROM coalesce(k.sk_gaji_tanggal,k.tmt))::int AS tahun, count(*)::int AS n
  FROM sdl_sumda_kgb k LEFT JOIN sdl_polri_rank_master rm ON k.jenis='Polri' AND rm.code=k.pangkat_kode
 WHERE k.deleted_at IS NULL AND coalesce(k.sk_gaji_tanggal,k.tmt) >= make_date($1-1,1,1) AND coalesce(k.sk_gaji_tanggal,k.tmt) < make_date($1+2,1,1)
 GROUP BY 1,2,3,4,5,6
```

Respons: `{tahun:[t-1,t,t+1], kelompok:[{kode, baris:[{pangkatKode,label,perTahun:[n,n,n],total}], subtotal}], total:{perTahun,total}, tanpaSkGaji: n}`. Urutan kelompok: PATI (hanya bila ada), PAMEN, PAMA, BINTARA, TAMTAMA, PEMBINA, PENATA, PENGATUR, JURU. Di dalam kelompok, pangkat diurutkan `sort_order DESC` atau golongan menurun.

**6.3 `src/modules/subbagsumda/kgb-impor.js` + `kgb-normalisasi.js` (fungsi murni, K13).**
- `KOLOM_KGB`:
  - `NAMA`→`nama`, `NRP`/`NRP/NIP`→`nomor`, `NIP`→`nip`, `PANGKAT`→`pangkat`;
  - `GAJI POKOK`→`gajiLama`, `GAJI TERBARU`→`gajiBaru`, `KGB`→`mkg`, `TMT`→`tmt`;
  - `KEP DARI`, `NOMOR KEP`, `TANGGAL KEP`, `TMT KEP`, `MASA KERJA GOLONGAN`;
  - `KGB BERIKUTNYA`→`berikutnya`, `BAGIAN`, `NO KEP GAJI`→`skGajiNomor`, `TGL KEP GAJI`→`skGajiTanggal`, `KET`→`keterangan`.
- Diabaikan: `NO`, `TANGGAL LAHIR`, `WAKTU PENGAJUAN` (sel rumus `=DAYS` tidak dibaca).
- Wajib: `nama`, `nomor|nip`, `pangkat`, `tmt`, `mkg`, `gajiLama`, `gajiBaru`, `berikutnya`.
- Sheet bawaan `2025-2026`. Judul dicari di 10 baris pertama, jadi judul berkas di baris 1 dilewati (`cariJudul`, T10).
- **Aturan per baris** (galat → baris tidak disimpan):
  - nomor: `nomorSel` (sel angka > 15 digit → `nrp_tidak_sah`, pelajaran R5H37 T4);
  - tanggal: `tanggalSel` (`tanggal_tidak_sah`);
  - `tmt` harus tanggal 1, selain itu `tmt_bukan_tanggal_1`;
  - `mkg`: `^\d{1,2}( ?(TAHUN|THN|TH))?$` atau sel angka, 0–40, selain itu `mkg_tidak_sah`;
  - gaji: sel angka bulat, atau teks `Rp 3.123.400` dengan pemisah titik; selain itu `gaji_tidak_sah`. `baru < lama` → `gaji_turun`;
  - `KGB BERIKUTNYA` = `SUDAH MAKSIMAL` (tanpa beda huruf/spasi) → `sudahMaksimal`, `berikutnya=null`;
  - pangkat: `pangkat_tidak_dikenal`;
  - teks: `teksSel` (`teks_terlalu_panjang`).
- **Pencocokan personel (satu query, bukan per baris):**
  - `SELECT … FROM sdl_sumda_personel WHERE lower(btrim(nrp)) = ANY($1) OR lower(btrim(nip)) = ANY($1)`. NIP di kolom `NRP` ikut cocok (K13);
  - tidak ada → `belum_di_master`; hanya ada yang terarsip → `personel_terarsip`;
  - jenis dari pangkat berkas ≠ jenis Master → `jenis_tidak_konsisten` (**R9**).
- **Klasifikasi:**
  - kunci `(personel_id, tmt)`; ganda di berkas → semua barisnya `kgb_ganda` (pola K9);
  - kunci baru → `baru`; ada dengan isi sama → `sama`; beda → `berubah` (sel kosong tidak menghapus, pola K30).
- **Peringatan** (bukan galat, T3): `selisih_bukan_24_bulan` (`{baris, bulan}`) bila `berikutnya − tmt ≠ 24` bulan.
- **Pratinjau:** `{sidik, harap:'baru.berubah.sama.galat', sheet, sheets, kolom, ringkasan, galat[≤1000], peringatan[≤1000], perubahan[≤50]}`.
- **Simpan** (satu transaksi, `statement_timeout 10s`):
  - `pg_advisory_xact_lock(hashtext('sdl_sumda_kgb_impor'))`, klasifikasi ulang dengan `FOR UPDATE` atas register yang cocok;
  - `harap` beda → 409 `pratinjau_kedaluwarsa`;
  - INSERT `unnest` (`sumber='impor'`), UPDATE ber-`version`; jumlah baris beda → 409;
  - riwayat `impor` per baris (nama field);
  - satu audit `subbagsumda.kgb.impor` `{baru,berubah,sama,galat,baris}`.
  - **Master tidak disentuh.**
- Tanpa baris sah saat simpan → 400 `tidak_ada_baris_sah`.

**6.4 Perubahan modul lama**
- `personel.js` (`validasi`, `:140–191`): `v.kgb = normalKgb(teks(b.kgb,0,20))`. Bila tidak `''`, tidak lolos `KGB_RE`/`SUDAH MAKSIMAL`, dan `≠ lama?.kgb` → 400 `invalid_input`. Dashboard (`:524–546`) mendapat `kgbJatuhTempo90` dan `kgbTerlewat` = `(await can(req.actor,'subbagsumda.kgb.read')) ? n : null` (pola `:536–541`), dihitung dari `statusKgbSql`.
- `karier.js`:
  - `JENIS_TERBUKA = ['UKP','MUTASI','PENYESUAIAN_JABATAN']`;
  - POST setelah `pilihan()` (`:230`): `jenis==='KGB'` → 400 `jenis_ditutup`;
  - PATCH setelah `kunci()` (`:286`): `k.jenis==='KGB'` → 400 `jenis_ditutup`;
  - `/aksi` dan `selesai()` (`:369, 391`) tidak berubah;
  - `capabilities` + `jenisTerbuka`;
  - `JENIS_KARIER` (filter GET, ekspor) tetap memuat `KGB`.
- `ekspor.js`: modul `kgb` (hak `kgb.read`, filter `{tahun:'tahun'}`) dan `kgb-jadwal` (hak `kgb.read`, filter `{status: STATUS_JADWAL, tanda:['menjelang_pensiun']}`).
  - Header `kgb`: `NRP;NIP;Nama;Pangkat/Golongan;Bagian;TMT;MKG;Gaji lama;Gaji baru;KGB berikutnya;Nomor SK gaji;Tanggal SK gaji;Keterangan*;Sumber`. *Kolom Keterangan bergantung **R7**.
  - Header `kgb-jadwal`: `NRP;NIP;Nama;Pangkat;Bagian;TMT KGB berikutnya;MKG;Sisa hari;Status;Menjelang pensiun`.
  - Netralisasi formula lewat `berkasCsv` yang ada.
- `laporan.js:170–171`: `P.kgb` + `hakModul['subbagsumda.kgb.read']`.

### 7. Berkas dibuat / diubah

**Migrasi dan penjaga:**
- **baru** `db/migrations/0NN_sumda_kgb.sql`;
- `src/migrations/index.js` (MANIFEST);
- `test/migrations.test.js`;
- `src/cli/seed-bagrenmin.js`.

**Express (`apps/backend-express/src/`):**
- **baru** `modules/subbagsumda/kgb.js`, `kgb-impor.js`, `kgb-normalisasi.js`;
- `app.js` (mount);
- `modules/subbagsumda/personel.js` (K6, dashboard), `karier.js` (K4), `ekspor.js`, `laporan.js`.

**Frontend (`apps/frontend/src/`, ikut `docs/DESIGN-BRIEF.md`: tabel bukan kartu, angka tabular rata kanan, rupiah `Intl` tanpa desimal, satu halaman disetujui dulu):**
- **baru** `SumdaKgbR5H39.tsx`:
  - tab Jadwal | Register | Rekap; tabel Jadwal dengan chip status dan tanda "Menjelang pensiun";
  - laci formulir "Catat KGB selesai", diisi otomatis dari `usulan` dengan centang "Sudah maksimal" dan "Perbarui Master Personel" (bawaan aktif);
  - pesan 409 `personel_berubah`/`master_lebih_baru`/`duplicate_kgb`;
  - detail dengan riwayat; dialog arsip berisi pengingat K11; tabel rekap ber-subtotal.
- **baru** `SumdaKgbImporR5H39.tsx` (pola `SumdaAnimoImporR5H34.tsx`/`SumdaPersonelImporR5H33.tsx`: pratinjau, galat, peringatan, simpan).
- `App.tsx`:
  - modul `{id:'kgb',title:'KGB',…}` di daftar Sumda (`:179–195`);
  - `sumdaSubs` sdm (`:70`);
  - sidebar ADMINISTRASI SDM (`:624`) `['karier','kgb','ukp',…]`;
  - cabang render dekat `:659`;
  - deskripsi Karier (`:182`) tanpa KGB.
- `SumdaKarierR5H28.tsx`: opsi KGB (`:39`) disembunyikan untuk pengajuan baru; label/tampilan KGB lama tetap (`:43, 45, 303, 372, 383`).
- `SumdaPersonelR5H27.tsx`:
  - label K6 di `:428–429, 613–614`: input MKG angka + centang "Sudah maksimal", hint "format lama, boleh dipertahankan";
  - dua kartu dashboard (disembunyikan bila `null`).
- `SumdaPersonelImporR5H33.tsx` (`:66, 68`, label; galat `kgb_tidak_sah` bila R6), `SumdaLaporanR5H32.tsx` (dua modul ekspor), `SumdaBersama.tsx` (pakai ulang `labelNomor`; tanpa perubahan bila cukup).

**Verify (`apps/backend-express/verify/`):**
- **baru** `r5h39-sumda-kgb.js`;
- diubah: `r5h28-sumda-karier.js`, `r5h37-sumda-nrp-nip.js:158`, `r5h32-…:307`, `r5h34-…:357` (14 → 16 modul).

**Security (`apps/backend-express/security/`):**
- **baru** `scenarios/r5h39.js`;
- `index.js` (registrasi setelah x16/x17);
- `scenarios/r5h28.js` (T17).

**Dokumen:**
- `apps/backend-express/docs/API-CONTRACT.md` § R5H39, `DEVIATIONS.md` C18;
- `MIGRATION-PLAN.md` "LANJUT DARI SINI" (`:10–16`, daftar domain + migrasi);
- dokumen ini (status, hasil);
- `docs/R2D5-SECURITY-TESTS.md`; CLAUDE.md (angka berkas/tabel/suite) hanya dengan persetujuan pemilik.

### 8. Pengujian

**`verify/r5h39-sumda-kgb.js`.** Data uji: `awalanUji('39')` = `992739…` (`verify/sumda-nomor-uji.js:9–14`) dan penanda nama `[UJI-R5H39]`. Pembersihan berurutan: `sdl_sumda_kgb_riwayat` → `sdl_sumda_kgb` → audit `subject_type IN ('subbagsumda.kgb','subbagsumda.personel')` milik id uji → personel (`sqlNomorUji`). FK RESTRICT mewajibkan register dihapus dulu. Tanggal batas dihitung dari `HARI_INI` di SQL; `tmt_kgb` Master diatur lewat SQL, karena formulir tidak mewajibkan tanggal 1.

- **A. Jadwal.**
  - TMT = hari ini → `jatuh_tempo`; +90 → `jatuh_tempo`; +91 → `akan_datang`; −1 → `terlewat`.
  - `SUDAH MAKSIMAL` (juga `sudah  maksimal`) dan personel `Tidak aktif`/terarsip tidak muncul; tanpa TMT → `belum_ada_tmt`.
  - Ada register `(personel, tmt_kgb)` → `tercatat`, bukan `terlewat`.
  - `ringkas` cocok dengan hitungan; saringan status/bagian/pangkat/bulan/tanda.
  - `q` menemukan NRP dan NIP; `q=%` tidak membuka seluruh daftar; kunci query asing → 400.
  - Tanda notulen-17: TMT 5 bulan sebelum pensiun → `menjelangPensiun`; 7 bulan → tidak; TMT > pensiun → `setelahPensiun`.
  - `usulan` = +2 tahun / MKG+2.
- **B. Catat selesai.**
  - Dengan `perbaruiMaster`: register 201, Master `tmt_kgb`/`kgb` maju, `version+1`, audit `personel.update` `fields=['tmtKgb','kgb']` tanpa nilai, Jadwal kini menunjuk KGB berikutnya.
  - `personelVersion` basi → 409 dan register **tidak** tersimpan (cek baris); `tmtKgb` lebih lama dari Master → 409 `master_lebih_baru`.
  - Tanpa `perbaruiMaster`: Master tetap, Jadwal `tercatat`.
  - Sudah maksimal: `berikutnya` null, Master `kgb='SUDAH MAKSIMAL'`, personel hilang dari Jadwal.
  - Ditolak 400: TMT bukan tanggal 1; gaji baru < lama; gaji 0 atau > 1e9 atau pecahan; MKG 41.
  - Lainnya: pangkat tak dikenal → `invalid_rank`; ganda → 409 `duplicate_kgb`; kunci asing di badan atau di `perbaruiMaster` (`status`, `nama`, `__proto__`) → 400; personel terarsip → 409.
- **C. Koreksi dan arsip.** PATCH ber-version (basi → 409), `fields` riwayat berisi nama saja, Master tidak berubah. Arsip → 204, hilang dari daftar dan rekap, `(personel,tmt)` boleh dicatat lagi.
- **D. Rekap.** Kelompok Polri dari `rank_group`, PNS dari golongan; tahun SK gaji vs tahun TMT bila SK kosong; tiga tahun + TOTAL + subtotal; arsip tidak dihitung; parameter `tahun` di luar 1950–2100 → 400.
- **E. Impor RAKAP** (berkas sintetis `buildXlsx`, sheet `2025-2026`, judul di baris 2 setelah baris judul laporan):
  - format: tanggal teks `01-03-2026` dan `20 MARET 2023`, sel serial; `KGB` = `8 TAHUN`; gaji teks `Rp 3.123.400`;
  - nomor dan pencocokan: NIP 18 digit (teks) di kolom `NRP` cocok dengan personel ber-NIP; NIP sel angka → `nrp_tidak_sah`; personel tidak ada → `belum_di_master`; terarsip → `personel_terarsip`;
  - galat baris lain: `SUDAH MAKSIMAL`, baris ganda → `kgb_ganda`, `jenis_tidak_konsisten`, `tmt_bukan_tanggal_1`, `gaji_turun`;
  - peringatan selisih 36 bulan (bukan galat);
  - pratinjau tidak menulis apa pun;
  - simpan: `sidik` beda → 409 `berkas_berubah`; `harap` basi → 409 `pratinjau_kedaluwarsa`; impor ulang → `sama`; sel berubah → `berubah`;
  - **Master tidak berubah** (version personel tetap); berkas contoh memuat sheet `Petunjuk`.
- **F. Karier K4.** POST KGB → 400 `jenis_ditutup`. Pengajuan KGB lama (disisipkan lewat SQL beserta riwayat) masih bisa `proses` → `setujui` (approver lain) → `selesai` tanpa `terapkan` dan `batalkan`. PATCH KGB lama → 400 `jenis_ditutup`. `jenisTerbuka` tanpa KGB; GET `?jenis=KGB` tetap 200.
- **G. Ekspor, dashboard, capabilities.**
  - CSV `kgb`/`kgb-jadwal`: judul persis, nilai PNS di kolom NIP, sel `=1+1` dinetralkan, audit ekspor tanpa nilai;
  - operator (tanpa `laporan.export`) → 403;
  - `laporan/capabilities.modul` 16 kunci; dashboard `kgb*` angka untuk Kasubbag dan `null` untuk role tanpa `kgb.read`; `/kgb/capabilities` per role.
- **H. Personel K6.** `kgb` `12` dan `sudah maksimal` (→ kanonik) diterima; `12 TAHUN` dan `41` → 400; nilai lama `8 TH` dipertahankan saat PATCH field lain; diganti ke `9 TH` → 400.

**Regresi:** `npm test`; verify r5h27, r5h28 (setelah diubah), r5h32, r5h33, r5h34, r5h36, r5h37, r6c; pembanding Excel R5H34.

**Skenario keamanan `x18_r5h39_sumda_kgb_guard`** (`security/scenarios/r5h39.js`, nomor berikutnya setelah R5H38). DB uji tidak punya role `br_*` (R5H38 T7), jadi skenario membuat role sendiri dengan `env.createRole`/`grantPermissions` (pola `r5h36.js:38–46`): `br_r5h39_penuh` [R,M,I], `br_r5h39_baca` [R], `br_r5h39_kelola` [M], `br_r5h39_impor` [I].
1. Guard: anonim 401; Superadmin (biasa dan app demo) 403 untuk semua metode termasuk GET dan impor; `must_change_password` 403; tanpa CSRF 403; grant unit lain → 403 dan capabilities semua `false`.
2. Matriks: `baca` POST/PATCH/DELETE/impor 403; `kelola` tanpa read → GET 403; `impor` tanpa read → pratinjau 403 **sebelum berkas dibaca** (badan multipart rusak tetap 403, bukan 400); `kelola` tanpa `personel.update` bisa memajukan Master (K5) tetapi hanya dua kolom (kolom lain di `perbaruiMaster` → 400, `nama`/`status` Master tetap).
3. Pencabutan: grant kedaluwarsa, role nonaktif, grant dicabut → 403.
4. Data sensitif: setelah catat, impor, koreksi, dan arsip, `sdl_audit_events.metadata` dan `sdl_sumda_kgb_riwayat` tidak memuat angka gaji, tanggal lahir, nomor SK, atau keterangan. Badan galat impor tanpa nilai gaji. Respons 503/400 tanpa detail baris pg.
5. Masukan jahat: CSV formula di `skGajiNomor`/`keterangan` (disisipkan lewat SQL) dinetralkan; XML bom, zip besar, dan sheet raksasa ditolak secara linear (pola x13, `security/xlsx-uji.js`); `q` `%`/`_`; zero-width dan U+202E di `keterangan` → 400; UUID palsu → 404.
6. Karier: POST KGB → 400 untuk semua role.

**Uji mutasi** (dicatat di dokumen hasil): hapus `need(P.read)` dari impor, hapus `need(P.manage)` dari POST, lepas `AND version=$2` dari UPDATE Master, ganti whitelist audit dengan `meta` utuh. Masing-masing harus membuat x18 merah (dan B/C verify untuk yang kedua dan ketiga).

**x3 (`security/scenarios/r5h28.js`) disesuaikan:**
- `isi()` bawaan menjadi `PENYESUAIAN_JABATAN`;
- uji "KGB tidak menerima terapkan" (`:217–222`) memakai pengajuan KGB lama sisipan SQL, karena `isi('KGB')` sekarang 400 (tambah asersi itu);
- `:225–241` memakai jenis terbuka.

**verify r5h28:** `baru(…,'KGB')` diganti jenis terbuka; blok `:125–129` menjadi "KGB lama (SQL) selesai → master tetap, diterapkan {}".

**Golden harness:** hanya `harness/golden/admin/127__…__superadmin.json` dan `128__…__superadmin.json` (+3 permission, +10 grant). **Direkam ulang oleh pemilik** (`seed-docs` menghapus data latihan).

**Browser (Edge 1440/390):** tab Jadwal lebih dulu untuk disetujui pemilik; lalu formulir catat (dengan Master maju dan tanpa), Register + detail + arsip, Rekap, impor (pratinjau dengan galat dan peringatan), Karier tanpa opsi KGB, formulir Personel K6, dan kartu dashboard.

### 9. Urutan kerja (satu irisan tuntas: route → authz → handler → test)

| # | Irisan | Gerbang |
|---|---|---|
| 0 | R5H37 di-merge → branch `feat/r5h39-sumda-kgb` dari `main`, tag `pre-r5h39`. Pemilik menjawab R1–R14 dan menjalankan kueri R12. DEVIATIONS C18 ditulis | Keputusan tercatat di dokumen ini |
| 1 | Migrasi + uji penjaga + MANIFEST + seed | `npm test` hijau; `--migrate` lokal; `seed` memasang grant |
| 2 | Kerangka router + `capabilities` + Jadwal (baca saja) | verify A + G (capabilities); x18 bagian 1 |
| 3 | Register: POST (+ K2 Master), GET, detail, PATCH, DELETE | verify B, C; x18 bagian 2–4; uji mutasi dua butir |
| 4 | Rekap | verify D |
| 5 | Impor RAKAP (normalisasi murni dulu, lalu route) | verify E; x18 bagian 5 |
| 6 | Personel K6 + Karier K4 + penyesuaian r5h28/x3/r5h37 | verify F, H; regresi r5h27, r5h28, r5h33, r5h37; suite x3 hijau |
| 7 | Dashboard + Laporan/ekspor | verify G; regresi r5h32, r5h34 (16 modul) |
| 8 | Keamanan lengkap + uji mutasi | `security-test-express.sh` hijau semua (38/38 bila R5H38 sudah masuk) |
| 9 | Frontend: tab Jadwal → screenshot → **disetujui pemilik** → tab lain, impor, Karier, Personel | `npm run build`; uji browser |
| 10 | Dokumen (API-CONTRACT, DEVIATIONS, MIGRATION-PLAN, R2D5, dokumen ini) → `/verifikasi` → `/review` → golden 127/128 oleh pemilik | `/review` bersih |

### 10. Risiko dan keputusan yang perlu disetujui pemilik

| # | Hal | Rekomendasi |
|---|---|---|
| **R1** | **Tafsiran notulen baris 17** ("6 bulan sebelum pensiun, ditandai ada KGB setiap 2 tahun") | Di Jadwal tampil tanda **"KGB menjelang pensiun"** bila TMT KGB berikutnya jatuh dalam **6 bulan terakhir sebelum tanggal pensiun** (`tmt_kgb ≥ tanggal_pensiun − 6 bulan`). Tujuannya agar SK KGB terakhir terbit tepat waktu dan gaji pokok terbaru terbawa ke pensiun. Bila `tmt_kgb > tanggal_pensiun`, tanda **"Pensiun sebelum TMT"**: KGB itu tidak akan jatuh, tetapi baris tetap tampil dan tidak disembunyikan. Siklus 2 tahun sudah menjadi usulan bawaan (K9). Ada saringan `tanda=menjelang_pensiun`. Alternatif: tandai semua personel yang pensiun ≤ 6 bulan dari **hari ini**. Itu lebih sederhana, tetapi tidak terkait KGB |
| R2 | Status Jadwal kelima `tercatat` (KGB sudah ada di register tetapi Master belum maju) | Setujui. Tanpa ini baris "jangan ubah Master" terhitung **Terlewat** palsu (T20). Perbaikan Master lewat formulir personel |
| R3 | Kode 409 untuk `personelVersion` basi | `personel_berubah` (sama dengan Karier `karier.js:373`), bukan `version_conflict` yang dipakai untuk version register |
| R4 | Mencatat KGB lama tidak boleh memundurkan Master | 409 `master_lebih_baru` bila `tmtKgb` usulan ≤ `tmt_kgb` Master |
| R5 | "Sudah maksimal" ke Master | `kgb='SUDAH MAKSIMAL'`, `tmt_kgb` **tidak disentuh** (tidak ada informasi yang dihapus; Jadwal mengecualikan lewat `kgb`) |
| R6 | K6 pada impor Master Personel (R5H33) | Normalisasi `8`/`8 TAHUN` → `8` dan varian `SUDAH MAKSIMAL` → kanonik. Selain itu galat baris `kgb_tidak_sah`, **kecuali** nilainya sama dengan yang tersimpan. Alternatif: impor dibiarkan teks bebas (K6 hanya untuk formulir) |
| R7 | Kolom Keterangan (`NKRI 4`) di CSV register, bertentangan dengan R5H32 K41 | Ikutkan (kode pendek ≤ 100 karakter sebaris, dinetralkan) dan catat sebagai pengecualian K41 di DEVIATIONS. Alternatif: tidak diekspor |
| R8 | Register menyimpan `jenis` + `pangkat_kode` selain teks `pangkat_golongan` (K8) | Setujui: rekap memakai master pangkat (`rank_group`), bukan mengurai teks. Kelompok PATI ditambahkan bila datanya ada |
| R9 | Impor: jenis dari pangkat berkas ≠ jenis Master | Galat baris `jenis_tidak_konsisten`, supaya NRP yang tertukar tidak tercatat ke orang lain |
| R10 | PATCH pengajuan KGB lama berstatus Diajukan | 400 `jenis_ditutup` (K4 apa adanya). Pengajuan seperti itu hanya bisa diproses atau dibatalkan |
| R11 | Penomoran bersama R5H38 | Migrasi 081, skenario **x18**, DEVIATIONS **C18/C19**: nomor berikutnya saat implementasi. Konflik MANIFEST saat R5H38 masuk diselesaikan dengan menyusun urutan (T21) |
| R12 | Kueri produksi hanya baca sebelum deploy | Wajib. `BEGIN READ ONLY;` lalu: distribusi `kgb` (`SELECT kgb, count(*) FROM sdl_sumda_personel WHERE deleted_at IS NULL GROUP BY 1 ORDER BY 2 DESC`), jumlah nilai di luar K6, `tmt_kgb` yang bukan tanggal 1, varian `SUDAH MAKSIMAL`, dan pengajuan Karier KGB yang masih terbuka (`status IN ('Diajukan','Diproses','Disetujui')`). Ditutup `ROLLBACK;` |
| R13 | Mencatat KGB untuk personel `Tidak aktif` | Boleh (riwayat), kecuali personel terarsip. Jadwal tetap hanya untuk yang Aktif |
| R14 | Nominal gaji di pratinjau impor (`perubahan`) | Ditampilkan, karena pratinjau menuntut `kgb.read` (K5). Tetap tidak masuk audit/log |

**Risiko lain:**
- **Golden 127/128 berubah.** Perekaman ulang adalah pekerjaan pemilik.
- **Rekap berbeda dari Excel** (T4). Halaman Rekap memuat catatan "PNS ikut terhitung; angka Excel tidak".
- **Data RAKAP yang tidak rapi** (T3) disimpan apa adanya dan hanya diberi peringatan, jadi beberapa `berikutnya` tidak sama dengan Master. Jadwal tetap bersumber dari Master (K7).
- **Uji lama bergantung pada jenis KGB** (T17). Bila tidak diubah di irisan 6, x3 dan verify r5h28 merah.

## Menyimpang dari rencana

| # | Rencana | Yang dikerjakan | Alasan |
|---|---|---|---|
| M1 | POST memeriksa `p.version !== personelVersion` di JS lalu `UPDATE … AND version=$2` | Pemeriksaan JS dihapus; `UPDATE … AND version=$2` satu-satunya penjaga (`rowCount` 0 → 409 `personel_berubah`, transaksi batal) | Uji mutasi "lepas `AND version=$2`" tetap hijau selama pemeriksaan JS ada. Perilaku API sama; x18 kini menguji versi basi tanpa sisa |
| M2 | Uji mutasi "ganti whitelist audit dengan `meta` utuh" harus membuat x18 merah | Tetap hijau; tidak diakali | Tidak ada pemanggil `auditKgb` yang mengirim nilai sensitif, jadi daftar putih adalah lapisan kedua. x18 tetap memeriksa audit/riwayat tanpa gaji, SK, keterangan |
| M3 | `GET /kgb/:id` dengan id bukan UUID → 400 | 404 | `idParam` Sumda yang dipakai semua modul menjawab 404 (tidak membedakan id rusak dan id tidak ada) |
| M5 | `harap` = `baru.berubah.sama.galat` | + `.<jejak16hex>` (SHA-256 kunci baris baru dan `id:version` baris yang diubah/sama) | Review D3: hitungan sama tidak menjamin isi register sama; pola R5H34 |
| M6 | `perbaruiMaster` tanpa batas selain versi | Batas D1 (409 `tmt_lebih_tua_dari_master`, 400 `maksimal_terlalu_dini` bila MKG < 26, 400 `master_terlalu_jauh` bila > TMT + 3 tahun) | Review D1, disetujui pemilik 2026-12-06: KGB fiktif ber-TMT lama bisa menghapus personel dari Jadwal |
| M4 | Normalisasi RAKAP: kolom `KET` | `KET` dan `KETERANGAN` diterima; TMT < 1970 → `tanggal_tidak_sah` | Selaras CHECK 081 (tanpa itu satu baris lama membatalkan seluruh simpan dengan 400) |
