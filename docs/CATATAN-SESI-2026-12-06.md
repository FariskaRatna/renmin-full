# Catatan sesi 2026-12-05 s.d. 2026-12-06: R5H37 NRP dan NIP dipisah

Sesi ini menuntaskan **R5H37** untuk Subbagsumda: Master Personel menyimpan NRP (Polri) dan NIP (PNS) di dua kolom
terpisah, tepat satu terisi per personel. Alurnya penuh: `/fitur` → `/rencana` → `/implementasi` → `/verifikasi` →
`/review` → perbaikan review. Khusus Express, migrasi **078**. Rancangan (K1–K11, R1–R11), penyimpangan, dan hasilnya ada di
`docs/R5H37-SUMDA-NRP-NIP.md`.

## Posisi sekarang

| Hal | Keadaan |
|---|---|
| Repo (`sdl-express`) | `main` = `origin/main` = `2d467e7` (merge PR #13, R5H34; migrasi terakhir **077**) |
| Branch kerja | `feat/r5h37-sumda-nrp-nip` dari `main` (tag lokal `pre-r5h37`), **10 commit + catatan ini, belum di-push** (`git push` diblokir hook; pemilik yang push dan buka PR) |
| Server produksi | **Tidak disentuh** sesi ini |
| Syarat deploy R5H37 | ☑ **Izinkan migrasi database** (078: kolom `nip`, `nrp` boleh NULL, CHECK tepat satu, indeks unik NIP aktif, PNS dipindah ke `nip`). Rebuild `api-express` dan `frontend`. **Rollback ke image lama TIDAK aman** di atas skema 078 (PNS tampil `nrp: null`, PATCH PNS 400, impor lama menduplikasi PNS): jalur baku maju-perbaiki, darurat `BALIK_078` dalam satu transaksi psql (runbook di dokumen rilis § Rencana Implementasi 3) |
| Sebelum deploy (pemilik) | **R1** kueri hitungan produksi (jumlah PNS, nomor tidak standar, non-PNS 18 digit) dan **R2** gladi migrasi pada salinan backup produksi. Data laptop berisi 0 PNS, jadi jalur UPDATE 078 baru teruji lewat verify M (BEGIN…ROLLBACK) |
| Database laptop | Migrasi sampai **078**. Data [UJI] dan latihan utuh; ditambah 2 personel `[UJI] R5H37 …` (NRP `99279001`, NIP `992790150319870001`) untuk uji browser |
| Uji yang sudah jalan | `npm test` 32/32 · `tsc` + `vite build` · verify r5h37 **68 OK** · regresi r5h27 105, r5h28 65, r5h29 74, r5h30 117, r5h31 104, r5h32 143, r5h33 91, r5h34 104, r5h36 90 (0 gagal) · `npm run verify` **lulus** (exit 0) · suite keamanan **37/37** (x16 baru) · uji mutasi x16 (penjaga NIP dan pemeriksaan D1 dilepas → merah) · browser Edge 1440/390 |
| Uji yang BELUM jalan | Harness golden: butuh `seed-docs` (menghapus data latihan), menunggu izin pemilik. Tidak perlu direkam ulang: registry harness Sumda hanya `/subbagsumda/registry*` dan tidak ada permission baru |
| Sesi lain | R5H38 Binfung SOP di worktree `D88/sdl-binfung` (migrasi 080+); Docker dipakai bergantian. Urutan merge: R5H37 (078) → R5H15 (079) → R5H38 (080+) |
| Menunggu pemilik | Push + PR (draf diberikan di sesi); R1 + R2; jadwal deploy |

## 1. Rancangan (`/fitur`, `/rencana`)

- **Pilihan bebas** NRP atau NIP, tidak terikat Jenis (K3). NIP baru tepat 18 angka; NRP baru angka saja 8–18 digit (K4,
  R4); nomor lama yang tidak diubah boleh tetap tidak standar.
- **Impor** menerima kolom campur `NRP/NIP` (PNS → NIP) atau kolom `NRP` + `NIP` terpisah (K6, R6). Nomor yang sudah
  tersimpan di kolom lain = galat `nomor_beda_kolom`, bukan dipindah diam-diam (R7).
- **Tabel dan CSV** dua kolom `NRP;NIP` (K7, 10 laporan); modul lain menampilkan satu baris berlabel ("NIP …").
- **Animo tidak berubah** (K11): kecocokan tetap JOIN pada `nrp`, personel ber-NIP = `belum_di_master`.
- Planner mengoreksi klaim rollback "POST lama melanggar CHECK" (salah) → DEVIATIONS C17 T1.

## 2. Implementasi

- Migrasi 078 + penjaga `safety.js` (`R5H37_NOMOR_SQL`) + `balik-078.js` (`BALIK_078`, jalan darurat, tidak dipanggil runner).
- Backend: `personel.js`, `personel-normalisasi.js` (`modeNomor`, `nomorSel`), `personel-impor.js`, `ekspor.js`, dan
  9 modul lain (SELECT `p.nip`, pencarian `cariNomorSql`).
- Frontend: tombol pilih NRP | NIP + satu isian, tabel kolom NRP dan NIP, detail berlabel, pesan galat impor baru.
- **Menyimpang, disetujui pemilik:** data uji dibersihkan lewat **awalan angka** `9927<rilis>` (bulan 27 mustahil di NRP
  asli), bukan penanda nama. Verify r5h27–r5h33 dan skenario x1–x7, x13 diubah ke NRP angka.

## 3. Verifikasi (2026-12-06)

- Docker dinyalakan pemilik; stack berasal dari checkout ini, DB di 077 → `--migrate` menerapkan 078.
- Satu regresi: verify r5h33 kasus "berkas mentah" memakai NRP `992733M1` yang kini ditolak (K4). Diperbaiki di data uji
  (`a965006`), bukan di kode.
- `npm run verify` ternyata **lulus** (CLAUDE.md masih menyebutnya gagal → diperbarui, lihat § 5).

## 4. Review dan perbaikan

`migration-guard` dan `security-reviewer`: **tidak ada temuan wajib**. Dikerjakan atas keputusan pemilik (`9414508`):

- **D1 (pemilik: "tambah pemeriksaan formulir"):** POST/PATCH menolak nomor yang tersimpan di kolom lain milik personel
  aktif lain → 409 `nomor_beda_kolom` (respons hanya kode galat). Memindah nomor sendiri antarkolom tetap boleh. Tanpa
  indeks DB (R5 tetap): dua permintaan serentak masih bisa lolos — diterima, dicatat di dokumen rilis.
- **D2:** impor mengelompokkan nomor ganda dalam berkas per nomor tanpa jenis kolom (NIP di satu baris + NRP di baris lain
  = `nip_ganda`/`nrp_ganda`, 0 baru).
- **S3:** `cariNomorSql` mengembalikan potongan berkurung, supaya `AND ${boleh} AND ${cari}` tidak bisa melompati filter hak.

Catatan review yang belum dikerjakan (aman untuk sekarang):
- **C3:** impor tidak memeriksa nomor yang sama di kolom lain milik personel **terarsip**;
- **C4:** `BALIK_078` disalin manual ke psql — saran: teks siap tempel berawalan `BEGIN` atau CLI bertransaksi;
- **C5:** kueri klasifikasi impor kemungkinan memindai seluruh tabel (dibatasi `MAKS_BARIS`);
- 8 usulan skenario tambahan x16 (race dua POST NIP, impor oleh peran tanpa hak, pencarian NIP di modul lain, dst.);
- `docs/R5H15-RIWAYAT-VERSI-DOKUMEN.md` masih menyebut manifes Go yang sudah pensiun.

## 5. CLAUDE.md (disetujui pemilik, `3f09723`)

Keamanan 37/37 (x16 R5H37), 78 berkas migrasi, `npm run verify` lulus, dan paragraf pengecualian "skema satu sumber"
untuk SQL penjaga di `safety.js` dan `balik-*.js`.

## Langkah berikutnya

1. **Pemilik:** push `feat/r5h37-sumda-nrp-nip` dan buka PR ke `main` (draf di sesi, ditambah ringkasan D1/D2).
2. **Pemilik, sebelum deploy:** kueri R1 di produksi dan gladi migrasi R2 pada salinan backup. Deploy dengan ☑ Izinkan
   migrasi (078), di luar jam kerja.
3. Sesudah deploy: koreksi lewat formulir untuk non-PNS ber-NIP 18 digit yang tetap di NRP (K5).
4. Berurutan sesuai pesan pemilik: **KGB**, **Satyalancana**, lalu **nominatif bulanan + Keluar-Masuk + rekap per bagian**.
5. Harness golden kalau pemilik mengizinkan `seed-docs`.
6. Backlog kecil: C3/C4 R5H37, perbaikan generik `deploy.sh` (DEVIATIONS T2), dokumen R5H15 (manifes Go).
