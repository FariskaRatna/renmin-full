# Catatan sesi 2026-12-06 (R5H38): Perkasatfung Subbagbinfung

Sesi ini berjalan **paralel** dengan sesi Subbagsumda (R5H37/R5H39 di `D88/sdl-express`), di **worktree terpisah**
`D88/sdl-binfung`. Nama berkas diberi akhiran `-R5H38` karena `CATATAN-SESI-2026-12-06.md` sudah dipakai sesi R5H37 di
branch lain; nama yang sama akan bentrok (add/add) saat merge.

Alurnya penuh: `/fitur` → `/rencana` → `/implementasi` → `/verifikasi` → `/review` → perbaikan → uji browser. Semua
pekerjaan **khusus Express**, migrasi **080**. Rancangan, keputusan K1–K14 (+K4a) dan D1–D6, serta hasilnya ada di
`docs/R5H38-BINFUNG-PERKASATFUNG.md`.

## Posisi sekarang

| Hal | Keadaan |
|---|---|
| Repo / worktree | Worktree `D88/sdl-binfung`, branch `feat/r5h38-binfung-sop` dari `main` 2d467e7 (tag `pre-r5h38`), **21 commit, belum di-push** (pemilik yang push dan buka PR). Worktree dihapus setelah PR di-merge |
| Belum di-commit | Catatan ini |
| Server produksi | **Tidak disentuh** |
| Syarat deploy | ☑ **Izinkan migrasi database** (080: 5 tabel, 3 permission, grant ke role produksi: op/staf read+manage, Kasubbagbinfung +sahkan, Kabagrenmin read; 082: kolom `jenis` lampiran, `tipe` versi, batas 10 MB). Rebuild `api-express` dan `frontend`. Image lama tetap start di atas skema 080/082 (rollback aman; data Perkasatfung tetap ada, menu SOP kembali). Rollback ke image R5H38 sebelum K15–K20: lampiran rapat baru tersimpan `umum`, frontend lama mempratinjau non-PDF sebagai PDF, dan tahapan dengan > 10 lampiran aktif menolak unggahan (409) |
| Database dev laptop | Migrasi **078 + 080 + 082** (078 dari R5H37, 080 dan 082 diterapkan sesi ini; 081 R5H39 **belum**). Data uji browser sengaja dibiarkan: `[UJI] Tata Cara Pembinaan Fungsi Densus 88` (**Sah**) dan `[UJI] Tata Cara Pengelolaan Lampiran Rapat` (Konsep, 4 lampiran rapat ber-jenis) |
| Stack Docker dev | `api-express`, `frontend`, `harness` saat ini **dibangun dari branch Binfung**. Tidak dikembalikan: image lama sesi sebelah sudah hilang, dan build dari `sdl-express` sekarang menuntut 081 yang belum diterapkan. Sesi sebelah cukup build ulang + `--migrate` sendiri |
| Uji yang sudah jalan | build frontend; `npm test` 31/31; `npm run verify` lulus (paritas email 16/16, sebelum K15); suite keamanan **37/37** (x17 baru, uji mutasi 5/5 tertangkap); verify r5h38 **139/139** di DB dev; uji browser 1440/390 (termasuk jenis lampiran) |
| Uji yang BELUM jalan | Harness golden: **n:77** (`executive/v2/overview` tanpa `sop_draft`), **n:127/n:128** (permission + role) perlu direkam ulang oleh pemilik |
| Menunggu pemilik | Keputusan S4 (kuota penyimpanan); push + PR (draf di percakapan, termasuk migrasi 082); isian rinci per jenis tahapan (Rapat Pembahasan / Penyusunan Naskah); rekam ulang golden; persetujuan usulan CLAUDE.md di bawah |

## 1. Kebutuhan dan keputusan

- **Perkasatfung** menggantikan menu SOP Binfung (lingkup Densus, hierarki otomatis *Perkadensus*).
- **Identitas:**
  - nomor dan tahun opsional (teks bebas, diisi menjelang sah dari Stum);
  - tentang wajib;
  - rujukan berupa teks bebas multi-baris (Perpol, Perkap, UU, dan sebagainya).
- **Tahapan** fleksibel (batas teknis 200), dua jenis: **Rapat Pembahasan** dan **Penyusunan Naskah**. Isiannya masih kerangka: kolom `isian` JSONB diisi `{}` sampai pemilik menentukan field.
- **Status** Konsep → Dalam Proses → **Sah**:
  - Sah final dan tidak bisa dibuka lagi; aturan yang berubah dibuat sebagai Perkasatfung baru;
  - Sah mensyaratkan nomor, tahun, dan ≥ 1 tahapan aktif.
- **Hak:** hanya Kasubbagbinfung yang boleh mengesahkan (D2: permission ketiga `subbagbinfung.perkasatfung.sahkan`).
- **Tidak ada yang hilang:**
  - lampiran PDF berversi (≤ 20 versi);
  - tahapan dan lampiran hanya *ditarik*, tidak dihapus;
  - tab Riwayat mencatat nilai lama → baru.

## 2. Implementasi

- **Backend:**
  - `src/modules/subbagbinfung/{umum,perkasatfung,perkasatfung-lampiran}.js`, 16 rute di `/api/v1/subbagbinfung/perkasatfung`;
  - otorisasi memakai pola PERMIT_SQL Sumda dengan unit `subbagbinfung`, diputus di SQL;
  - sahkan mengulang predikat izin di WHERE UPDATE.
- **Berkas:** tabel berkas ke-22 (`bf-ps`), mendukung mode db/s3.
- **Frontend:**
  - `BinfungPerkasatfungR5H38.tsx` (daftar, detail, tahapan, unggah atau ganti berkas, sahkan dengan konfirmasi, riwayat);
  - alamat lama `/subbagbinfung/sop` dialihkan ke `perkasatfung`.
- **SOP lama** (arahan "hapus langsung"):
  - metrik dan flag `sop_draft` dihapus dari `GET /executive/v2/overview`;
  - set dropdown `sop-jenis`/`sop-status` dihapus;
  - registry SOP di backend tidak disentuh (`?kind=sop` tetap 200).
- **Dokumentasi:** `API-CONTRACT.md § R5H38`, `DEVIATIONS.md C18`, `MIGRATION-PLAN.md` (rentang migrasi sampai 080), `R6C-OBJECT-STORAGE-RUSTFS.md` (22 tabel).

## 3. Review dan perbaikan

`migration-guard` dan `security-reviewer` tidak menemukan masalah otorisasi. Perbaikan (`1e0f179`):

- **W1:** path `executive/v2/overview` di kontrak dan dokumen rilis salah tulis; sudah dibetulkan.
- **D1:** batas lampiran per tahapan sekarang **10 aktif dan 30 total termasuk yang ditarik** (sejak K20: 50 / 100). Tanpa batas total, siklus unggah-tarik bisa memenuhi disk. Sudah diuji mutasi.
- **D2:** `subject_id` audit dinormalkan huruf kecil di `audit()` Binfung.
- **D4:** deskripsi role seed Binfung diganti dari SOP ke Perkasatfung.
- **D3 dan D5** (helper multipart bersama) hanya dicatat di C18.

Risiko yang diterima pemilik:
- tidak ada maker-checker: Kasubbag bisa menyusun sekaligus mengesahkan;
- nilai lama di Riwayat tersimpan permanen dan terlihat oleh semua pembaca.

## 4. Verifikasi di DB dev dan uji browser

- **Migrasi:** `--migrate` menerapkan 080 (`applied 1, skipped 77`). Runner mengabaikan 078 yang tidak dikenal branch ini, jadi stack sesi sebelah tidak rusak.
- **verify r5h38:** 127/127. Satu kegagalan awal berasal dari skrip uji, yang mengirim nama tahapan 1 huruf sehingga ditolak 400 sebelum cek kepemilikan. Skripnya diperbaiki (`3f91b3e`).
- **Uji browser** dengan sesi yang disuntik lewat container harness; sesi dicabut sesudahnya:
  - **Kasubbagbinfung:** buat dokumen → tahapan Rapat Pembahasan → unggah v1 → ganti berkas v2 → isi nomor dan tahun → sahkan permanen → terkunci; Riwayat mencatat 6 peristiwa;
  - **Kabagrenmin:** hanya baca, tanpa tombol Buat/Ubah/Hapus/Sahkan;
  - **Lebar 390:** halaman tanpa overflow; tabel daftar digulir ke samping di dalam wadahnya.
- Deskripsi dobel di halaman daftar dihapus (`a779b1a`).

## 5. Tambahan: jenis lampiran Rapat Pembahasan (K15–K20, migrasi 082)

Kata pemilik: lampiran rapat ada **Sprin, Undangan, Materi, Absen, Foto dokumentasi, Notulen, Rujukan**. Foto boleh PDF
atau gambar, Rujukan berkas jenis apa saja, tidak ada yang wajib, semua jenis boleh banyak berkas, dan Penyusunan Naskah
boleh Word juga.

- **Keputusan:**
  - "apa saja" dibatasi ke PDF/JPG/PNG/DOCX/XLSX/PPTX; Office bermakro dan program ditolak;
  - Sprin/Undangan/Absen/Notulen/Foto = PDF/JPG/PNG;
  - Naskah = PDF/DOCX;
  - batas 10 MB per berkas, 50 aktif / 100 total per tahapan;
  - pratinjau hanya PDF.
- **Migrasi 082**, bukan edit 080: ADD COLUMN ber-DEFAULT + pelebaran CHECK ukuran, terdaftar di penjaga (`REVIEWED_ALTERS` dan `REVIEWED_STATEMENTS`).
- **Backend:**
  - pembaca berkas sendiri (`bacaBerkas`), tipe diputus dari isi;
  - jenis dan tipe ditolak sebelum objek disimpan;
  - versi mewarisi jenis lampirannya;
  - unduhan selalu octet-stream + attachment.
- **UI:** daftar periksa 7 jenis per rapat, label jenis per berkas, pilih jenis di dialog unggah.
- **Commit:** `21b7b5f`, `a739945`, `3e406b1`, + dokumen.
- **/review K15–K20:** W1/W2 (kontrak), S1 (bom ObjStm PDF ditolak sebelum pdf-lib, `berkas-aman.js`), S2 (konten aktif
  Office), S3 (batas dipra-cek sebelum body), S5 (angka usang) diperbaiki di `084fdcf` + dokumen; suite keamanan 37/37,
  mutasi S1/S2/S3 tertangkap. **S4** (kuota penyimpanan) menunggu pemilik. Modul lain dengan pola sama (`bacaPdf` Sumda,
  `pdf-sign.js`, `tindak-lanjut.js`) dicatat di DEVIATIONS C18, tidak diubah.

## Langkah berikutnya

1. **Pemilik:** putuskan S4, lalu push `feat/r5h38-binfung-sop` dan buka PR ke `main` (draf di percakapan, migrasi 080 + 082),
   deploy dengan ☑ Izinkan migrasi. verify r5h38 diulang di DB dev setelah sesi Sumda selesai memakai stack.
2. **Urutan merge dengan R5H37/R5H39** (`sdl-express`):
   - akan bentrok di `security/index.js` (x16/x17), MANIFEST (`078`, `080`, `081`, `082` disusun berurutan), `safety.js`, dan CLAUDE.md;
   - urutan penerapan 078/080/081 di produksi tidak saling bergantung.
3. **Pemilik:** rekam ulang golden n:77, n:127, dan n:128 setelah merge.
4. **Sesi Sumda:** build ulang `api-express`/`frontend` dari `sdl-express` dan jalankan `--migrate` (081) sebelum uji berikutnya.
5. **Pemilik:** tentukan field isian untuk tiap jenis tahapan. Itu rilis lanjutan R5H38; migrasi tidak perlu karena `isian` sudah JSONB.
6. Setelah PR di-merge: hapus worktree `D88/sdl-binfung` (`git worktree remove`).
