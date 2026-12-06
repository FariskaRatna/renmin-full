# Catatan sesi 2026-12-06: R5H39 KGB Subbagsumda

Sesi ini menuntaskan **R5H39 KGB** (Kenaikan Gaji Berkala) untuk Subbagsumda, dengan alur penuh: `/fitur` → `/rencana` → `/implementasi`
→ `/verifikasi` → `/review` → perbaikan review. Modul ini Express saja, memakai migrasi **081**. Rancangan (K1–K14, R1–R14), penyimpangan
(M1–M6), dan hasilnya ada di `docs/R5H39-SUMDA-KGB.md`. Berkas ini terpisah dari `CATATAN-SESI-2026-12-06.md` (R5H37, sesi lain di hari
yang sama), supaya branch yang ditumpuk tidak saling menimpa.

## Posisi sekarang

| Hal | Keadaan |
|---|---|
| Repo (`sdl-express`) | `main` = `2d467e7` (migrasi terakhir di `main`: **077**) |
| Branch kerja | `feat/r5h39-sumda-kgb`, **ditumpuk di atas `feat/r5h37-sumda-nrp-nip`** (keputusan pemilik, karena R5H37 belum di-merge). Tag lokal `pre-r5h39`. **19 commit R5H39 ditambah catatan ini, belum di-push** (`git push` diblokir hook) |
| Server produksi | **Tidak disentuh** sesi ini |
| Syarat deploy R5H39 | Didahului deploy R5H37 (078). ☑ **Izinkan migrasi database** (081: tabel `sdl_sumda_kgb` dan `sdl_sumda_kgb_riwayat`, permission `subbagsumda.kgb.read/manage/impor`, seed role). Rebuild `api-express` dan `frontend`. Rollback ke image sebelum R5H39 **aman** di atas skema 081; layar KGB menjadi "tidak tersedia", jadi frontend ikut di-rollback |
| Sebelum deploy (pemilik) | Kueri baca-saja produksi **R12**, yaitu sebaran isi kolom `kgb` Master (nilai yang tidak lolos format K6 tetap boleh selama tidak diubah) |
| Database laptop | Di migrasi **082**: 078 + 081 dari cabang ini, 080 + 082 dari Binfung. Runner tidak terganggu (`--migrate`: 0 diterapkan, 79 dilewati). Data [UJI] dipertahankan: satu KGB [UJI] untuk NRP `99010040` (TMT 2026-07-01), dua duplikat sudah diarsipkan, dan Master personel itu dikembalikan ke `tmt_kgb` 2028-07-01 / `kgb` 4 |
| Stack Docker | `api-express`, `frontend`, dan `harness` **dibangun dari branch ini** (2026-12-06 sore). Sesi Binfung harus membangun ulang dari branch-nya sebelum memakai stack |
| Uji yang sudah jalan | `npm test` lulus · `tsc` + `vite build` · verify r5h39 lulus (termasuk D1/D3) · regresi r5h27/28/32/33/34/36/37 + r6c lulus · `npm run verify` lulus (paritas email 16/16) · suite keamanan **38/38** (x18 baru) · browser Edge 1440/390 semua layar, ditambah cek pesan D1 |
| Uji yang BELUM jalan | Harness golden: **127/128 berubah** (tiga permission baru), rekam ulang oleh pemilik. Pembanding Excel R5H34 menunggu berkas pemilik |
| Sesi lain | R5H38 Binfung (worktree `D88/sdl-binfung`, migrasi 080 + 082, x17). Urutan merge: R5H37 (078), R5H15 (079), R5H38 (080/082), R5H39 (081) |
| Menunggu pemilik | Push dan PR (draf diberikan di sesi; base `feat/r5h37-sumda-nrp-nip`, atau `main` setelah R5H37 di-merge) · R12 · golden 127/128 · pembaruan angka CLAUDE.md (menunggu R5H38) |

## 1. Rancangan (`/fitur`, `/rencana`)

Sumber rancangan: `panduan/RAKAP DAFTAR KGB YANG SUDAH SELESAI - DUMMY.xlsx`, `DATABASE KGB, SL, UKP - DUMMY.xlsx`, dan
`panduan/notulen.txt` baris 17. Tidak ada mockup KGB.

Keputusan pemilik:
- **Satu menu KGB** dengan tab **Jadwal**, **Register KGB selesai**, dan **Rekap**; tab **Impor RAKAP** muncul untuk pemegang hak impor (K1).
- **Gaji diketik dari SK**, tanpa tabel gaji (K3).
- **Jenis KGB di Karier & Mutasi ditutup untuk data baru**; pengajuan lama tetap terbaca dan bisa diproses (K4).
- **Arti kolom Master:** `tmt_kgb` = TMT KGB berikutnya; `kgb` = MKG berikutnya atau `SUDAH MAKSIMAL` (K6).
- **Status Jadwal:** terlewat, jatuh tempo ≤ 90 hari, akan datang. Tanda menjelang pensiun bila TMT jatuh dalam 6 bulan terakhir
  sebelum pensiun (K7, T1 dari notulen).
- **Usulan siklus berikutnya:** TMT + 2 tahun, MKG + 2. Tanda "sudah maksimal" dicentang petugas (K9).
- **Rekap:** per pangkat per tahun SK gaji (K12).
- **Impor RAKAP:** pencocokan lewat NRP atau NIP (K13).
- **Ekspor dan dashboard:** ekspor `kgb` dan `kgb-jadwal`, dua kartu dashboard (K14).

## 2. Implementasi

- **Migrasi 081:** dua tabel dan tiga permission. Operator, staf, dan Kasubbag Sumda mendapat ketiganya; Kabagrenmin hanya `read`.
- **Backend:**
  - modul baru: `kgb.js`, `kgb-impor.js`, `kgb-normalisasi.js`, `kgb-aturan.js`;
  - Karier menjawab 400 `jenis_ditutup`;
  - validasi `kgb` Master dan impor personel (`kgb_tidak_sah`);
  - dashboard dan ekspor (kini 16 modul).
- **Frontend:**
  - `SumdaKgbR5H39.tsx` berisi Jadwal, Register, detail dan riwayat, formulir catat/koreksi dengan "Perbarui Master Personel", serta Rekap;
  - `SumdaKgbImporR5H39.tsx`;
  - isian KGB di Master;
  - kartu dashboard dan modul Laporan.
- **Penyimpangan M1–M4**, tercatat di dokumen rilis:
  - versi personel hanya dijaga oleh `UPDATE … AND version`;
  - uji mutasi M2 tetap hijau (didokumentasikan);
  - id rusak menjawab 404;
  - `KETERANGAN` diterima dan TMT < 1970 ditolak.

## 3. Verifikasi

- **Putaran pertama** berjalan di stack dari checkout ini. Uji browser menemukan satu cacat: tombol "Catat selesai" muncul lagi untuk
  siklus berikutnya, sehingga tiga KGB tercatat ganda. Diperbaiki di `24040ac` (tombol hanya untuk status Terlewat/Jatuh tempo). Duplikatnya
  diarsipkan lewat UI dan Master dipulihkan.
- **Putaran kedua** dijalankan karena sesi Binfung sempat membangun stack dari R5H38. Ketiga image dibangun ulang dari sdl-express dan
  `--migrate` dijalankan (081 sudah ada). Semua gerbang di tabel atas diulang dan lulus.

## 4. Review dan perbaikan (`63fe702`, `052ba96`)

`migration-guard` tidak menemukan pelanggaran. `security-reviewer` mengajukan W1 dan D1–D4; pemilik memutuskan "perbaiki keempatnya,
D1 setuju".

- **W1:** sel PANGKAT impor RAKAP kini lewat `teks()`. Karakter kendali, NUL, bidi, dan zero-width menjadi galat baris.
- **D1 (pemilik memilih MKG ≥ 26):** `perbaruiMaster` ditolak bila:
  - TMT lebih tua dari Master → 409 `tmt_lebih_tua_dari_master`;
  - "sudah maksimal" dengan MKG < 26 → 400 `maksimal_terlalu_dini`;
  - TMT KGB baru lebih dari TMT + 3 tahun → 400 `master_terlalu_jauh`.

  Tanpa `perbaruiMaster`, KGB lama tetap bisa dicatat. Formulir di layar memeriksa hal yang sama. Celah yang ditutup: KGB fiktif ber-TMT
  1970 dengan "sudah maksimal" bisa menghapus personel dari Jadwal.
- **D2:** satu nomor yang dipakai dua personel aktif (NRP X = NIP Y) menjadi galat `nomor_ambigu`.
- **D3:** `harap` = hitungan ditambah jejak 16 hex (kunci baris baru dan `id:version` baris yang berubah atau sama). Koreksi register setelah
  pratinjau kini terdeteksi walau hitungannya sama.
- **D4:** pratinjau impor, register, dan rekap berjalan dalam transaksi `READ ONLY` dengan `statement_timeout`.
- **x18** sekarang juga menguji PATCH/DELETE tanpa CSRF.
- Kontrak API, dokumen rilis (M5, M6), dan catatan rollback sudah diperbarui.

## 5. Lain-lain

- Pemilik ingin disapa **"Kak Fariska"**, bukan "Bapak/Ibu".
- CLAUDE.md **belum** diperbarui. Pemilik menunggu R5H38 supaya angka skenario keamanan, jumlah berkas migrasi, dan jumlah tabel diubah sekali saja.

## Langkah berikutnya

1. **Pemilik:** push R5H37 lalu R5H39, dan buka PR. Base R5H39 adalah `feat/r5h37-sumda-nrp-nip`, atau `main` setelah R5H37 di-merge.
2. **Pemilik, sebelum deploy:** jalankan kueri R12 di produksi dan rekam ulang golden 127/128. Deploy R5H37 lalu R5H39, masing-masing dengan ☑ Izinkan migrasi.
3. Setelah R5H38 di-merge: perbarui angka di CLAUDE.md (usulan ada di bawah ringkasan sesi).
4. Fitur berikutnya: **Satyalancana**, lalu **nominatif bulanan + Keluar-Masuk + rekap per bagian**.
5. Backlog: pembanding Excel R5H34 (butuh berkas pemilik), C3/C4 R5H37, harness golden kalau `seed-docs` diizinkan.
