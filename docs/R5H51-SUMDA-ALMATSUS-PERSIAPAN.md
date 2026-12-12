# R5H51 — Subbagsumda Belanja Modal Almatsus: paket dirampingkan + isian tahap Persiapan

Status: **bagian A dan B terimplementasi (2026-12-10), bagian C (Pemilihan) 2026-12-11** di `feat/r5h51-sumda-almatsus` (belum di-push): migrasi 094–099,
8 rute baru, `npm test` hijau, verify r5h51 62 OK, verify r5h36 99 OK, suite keamanan **51/51** (x30), frontend arah A
(`SumdaAlmatsusPersiapanR5H51.tsx`) dicoba di Edge 1440/390 dengan akun kelola dan baca-saja. Disetujui pemilik 2026-12-10
("oke deh aku setuju", termasuk U1–U5). Menunggu persetujuan tampilan, lalu /verifikasi + /review. Deploy butuh Izinkan migrasi 093–101.

### Menyimpang dari rencana

- M1: hanya `PATCH sph`, `PUT hps`, `PUT durasi`, dan `tahap-selesai` memakai `version` paket; `POST sph`, unggah berkas, dan `DELETE sph`
  tidak (pola dokumen R5H36: menambah/menghapus satu baris tidak menimpa isian orang lain). Paket tetap dikunci dan versinya naik.
- M2: SPH dihapus lunak, dan riwayat memakai peristiwa lama (`ubah`/`berkas_unggah`/`progres`), lihat DEVIATIONS C32.
- M3: SPH "lengkap" = minimal 3 SPH yang punya PDF; SPH tambahan tanpa PDF tidak membatalkan kelengkapan (konsisten dengan U1).
- M4: baris tahap selesai disimpan di tabel keempat `sdl_sumda_pengadaan_tahap_selesai` (siapa/kapan untuk lencana "Selesai").

Ruang kerja: **Pengadaan → Belanja Modal Almatsus (akun 532111)**, alur paket R5H36. R5H50 memisahkan menu ini dan
menjanjikan bahwa perubahan alur Almatsus menyusul dari pemilik; rilis ini adalah rangkaian pertamanya.

## A. Sudah selesai: paket dirampingkan (C31, migrasi 094)

- Halaman Paket Almatsus tanpa judul kecil/penjelasan modul, tanpa baris nomor/REN di kepala detail, tanpa
  "Informasi paket", tanpa tab Tahapan (diagram 5 langkah di Ringkasan dan tombol Update progres tetap).
- Referensi REN opsional; penanggung jawab dan penyedia tidak lagi diisi (data lama tetap tersimpan dan ikut CSV).

## B. Isian tahap Persiapan

### Kebutuhan (kata pemilik)

> "sewaktu kita pencet tahap tertentu, misalkan persiapan dibawahnya ada muncul semacam tabel yang memuat soal
> 1. sph (surat penawaran Harga) -> biasanya lebih dari satu (3 umumnya) -> free ditambah saja
> 2. dokumen spektek/spesifikasi teknis 3. hps (Harga perkiraan sendiri) 4. durasi pengadaan"

> "kayaknya aku mau yang A deh, untuk SPH dibuat tiga gitu isinya udah oke, tapi salah satu jadi pemenang belum tahu
> intinya dia list gitu, tapi bisa ga cuma 3 lho ya, bisa aja nanti nambah, terus yang spesifikasi teknis kayaknya
> cukup dokumen aja deh, untuk hps aku setuju, kayaknya ga perlu peringatan deh, itu nanti aja, lalu durasi
> pengadaannya dibuat untuk tanggal mulai-selesai saja, semua update ada versioningnya untuk dokumennya, kalau
> misalkan target 4 tadi ada progress barnya jadi 20%, nanti kamu tinggal estimasi jumlah progressnya setiap satu
> kelar, dan untuk tahap selanjutnya tidak bisa mulai kalau itu tidak dipencet selesai, cuma misal udah pencet
> selesai dia masih bisa tetep edit"

### Keputusan

| # | Keputusan | Sumber |
|---|---|---|
| K-P1 | Tampilan **arah A**: kartu tahap di Ringkasan bisa diklik; isian tahap terbuka di bawahnya sebagai lembar terbuka (tabel SPH + baris spektek, HPS, durasi) | pemilik |
| K-P2 | **SPH** = daftar bebas: penyedia, nomor surat, tanggal, nilai penawaran, PDF. Formulir awal menyiapkan 1 baris kosong (pemilik 2026-12-11: "satu dulu, jangan langsung 3"); bisa ditambah tanpa batas praktis (maks 50). **Tidak ada pemenang** untuk sekarang | pemilik |
| K-P3 | **Spesifikasi teknis** = satu dokumen PDF saja (tanpa nomor/tanggal) | pemilik |
| K-P4 | **HPS** = nilai rupiah + PDF; **tanpa** peringatan HPS > nilai paket / SPH > HPS (menyusul) | pemilik |
| K-P5 | **Durasi pengadaan** = tanggal mulai–selesai (selesai ≥ mulai); tidak terhubung ke Target penyelesaian paket | pemilik |
| K-P6 | **Versi dokumen**: setiap ganti PDF (SPH, spektek, HPS) membuat versi baru; versi lama tetap bisa diunduh, tidak pernah ditimpa | pemilik |
| K-P7 | **Progres otomatis** menggantikan Progres fisik manual: 5 tahap × 20%. Persiapan 4 butir × 5%. Tahap lain (belum punya butir) bernilai 20% saat ditandai selesai. Serah terima = 100% | pemilik (AskUser) |
| K-P8 | Tombol **"Tandai Persiapan selesai"** hanya aktif bila 4 butir lengkap; bila belum, tombol terkunci dengan daftar yang kurang | pemilik (AskUser) |
| K-P9 | **SPH lengkap** bila ≥ 3 SPH, masing-masing ber-PDF | pemilik (AskUser) + usulan PDF wajib |
| K-P10 | **Tahap maju hanya lewat "Tandai selesai"**; pilihan Tahap aktif dan Progres fisik dihapus dari Update progres (Status Berjalan/Tertunda/Dibatalkan + catatan tetap) | pemilik (AskUser) |
| K-P11 | Setelah tahap ditandai selesai, isiannya **tetap bisa diedit**; tahap tidak bisa "dibuka kembali" | pemilik |

### Usulan yang perlu disetujui pemilik

| # | Usulan | Alasan |
|---|---|---|
| U1 | Setelah Persiapan selesai, perubahan yang membuat butir **tidak lengkap lagi** ditolak (mis. menghapus SPH sampai tersisa 2, mengosongkan HPS). Mengganti isi/PDF tetap boleh | Tanpa ini paket bisa berada di tahap Pemilihan dengan Persiapan "belum lengkap", dan progres turun mundur |
| U2 | **Paket lama** (sebelum rilis ini): tahap sebelum tahap aktifnya dianggap sudah selesai. Progres fisik manual lama **tidak lagi ditampilkan**; diganti angka hitungan (mis. paket di tahap Kontrak = 40%). Paket lama di tahap Persiapan mulai dari 0% sampai butirnya diisi | Satu rumus untuk semua paket; tidak perlu migrasi yang mengubah data |
| U3 | Tahap **Pemilihan, Kontrak, Pelaksanaan** untuk sementara punya tombol "Tandai selesai" **tanpa syarat** (belum ada butir). Butirnya ditambahkan nanti seperti Persiapan | Supaya paket tetap bisa berjalan sampai serah terima |
| U4 | **Serah terima** mensyaratkan tahap Pelaksanaan sudah ditandai selesai (pengganti syarat "progres fisik 100%"); BAST ber-PDF tetap wajib | Syarat lama bergantung pada isian manual yang dihapus |
| U5 | Perubahan data (nilai HPS, tanggal durasi, isi baris SPH) **tidak** diberi versi; cukup tercatat di Riwayat paket (siapa, kapan, apa). Versi hanya untuk berkas PDF | "versioningnya untuk dokumennya" |

### Alur

```
Persiapan (tahap 0)                                     progres
  SPH ≥ 3, semua ber-PDF ............................... +5%
  Spesifikasi teknis (PDF) ............................. +5%
  HPS (nilai + PDF) .................................... +5%
  Durasi (mulai–selesai) ............................... +5%
  [Tandai Persiapan selesai]  → tahap 1  .............. = 20%
Pemilihan → [Tandai selesai] → tahap 2 ................ = 40%
Kontrak   → [Tandai selesai] → tahap 3 ................ = 60%
Pelaksanaan → [Tandai selesai] → siap serah terima .... = 80%
Serah terima (BAST + tanggal, alur lama) → Selesai .... = 100%
```

Status Tertunda/Dibatalkan tidak mengubah tahap; paket Dibatalkan tidak bisa ditandai selesai atau diubah isiannya
(sama seperti aturan R5H36 untuk dokumen). Rumus progres dihitung **di server** dari tahap + kelengkapan butir dan
ditulis ke kolom `fisik` pada setiap perubahan, sehingga dashboard, filter, rekap, dan CSV tetap bekerja.

### Backend yang melayani

Express saja (`/api/*` → api-express sejak R6A). Modul `src/modules/subbagsumda/pengadaan.js` + berkas baru
`pengadaan-persiapan.js` yang dipasang di router yang sama.

### Endpoint baru/berubah (prefix `/api/v1/subbagsumda/pengadaan`)

| Metode | Path | Isi |
|---|---|---|
| GET | `/:id` | **berubah (aditif)**: tambah `persiapan: {sph[], spektek, hps, durasi, lengkap{…}, bisaSelesai}` |
| POST | `/:id/sph` | tambah SPH `{penyedia, nomor, tanggal, nilai}` |
| PATCH | `/:id/sph/:sphId` | ubah isi SPH (+ `version`) |
| DELETE | `/:id/sph/:sphId` | hapus SPH (tunduk U1) |
| POST | `/:id/berkas` | multipart PDF, `butir` ∈ {sph, spektek, hps} (+ `sphId` untuk sph) → versi baru |
| GET | `/:id/berkas/:berkasId` | unduh satu versi |
| PUT | `/:id/hps` | `{nilai, version}` |
| PUT | `/:id/durasi` | `{mulai, selesai, version}` |
| POST | `/:id/tahap-selesai` | `{tahap, version}`; `tahap` harus = tahap aktif; Persiapan wajib lengkap (409 `persiapan_belum_lengkap` + daftar) |
| POST | `/:id/progres` | **berubah**: kunci `tahap` dan `fisik` dihapus (dikirim → 400 `invalid_body`); hanya `status`, `catatan`, `version` |
| POST | `/:id/serah-terima` | **berubah**: syarat `fisik_belum_100` diganti `tahap_belum_selesai` (U4) |

Semua mutasi memakai `version` paket (409 `version_conflict`), mengunci baris paket lebih dulu, mencatat Riwayat dan
audit tanpa nama penyedia/nilai di metadata (pola R5H36).

### Migrasi

**095** `095_sumda_pengadaan_persiapan.sql`, hanya CREATE TABLE/INDEX (tanpa ALTER, tanpa UPDATE):
- `sdl_sumda_pengadaan_sph` (id, paket_id FK RESTRICT, penyedia 2–200, nomor 0–100, tanggal, nilai NUMERIC ≥ 0,
  urut, created/updated by/at).
- `sdl_sumda_pengadaan_persiapan` (paket_id PK FK RESTRICT, hps_nilai NULL, durasi_mulai/selesai NULL dengan CHECK
  selesai ≥ mulai dan keduanya terisi bersamaan).
- `sdl_sumda_pengadaan_berkas` (id, paket_id, butir CHECK ∈ {sph, spektek, hps}, sph_id FK NULL (wajib hanya untuk
  sph), versi ≥ 1, UNIQUE (paket_id, butir, sph_id, versi), filename, size_bytes, sha256, body/storage_key ala R6C).
- Didaftarkan di `src/storage/tabel.js` (prefix `sd-pb`, segel evidence) → 30 tabel berkas.
- Baris MANIFEST + test penjaga (pola 093).

### Otorisasi

Sama dengan R5H36: `subbagsumda.pengadaan.manage` untuk semua mutasi, `.read` (atau manage) untuk baca/unduh, lewat
PERMIT_SQL di `umum.js`. Tidak ada permission baru. Guard `AuthorizeOperational` (Superadmin ditolak, CSRF, strict
body). Berkas diambil hanya SETELAH query berhak mengembalikan baris (R6C).

### Tampilan (arah A)

- Diagram 5 langkah di tab Ringkasan menjadi tombol (`aria-pressed`); tahap aktif terpilih otomatis.
- Di bawahnya lembar tahap: judul + "x dari 4 lengkap" + progres; tabel SPH (Penyedia · No. surat · Tanggal · Nilai ·
  PDF · versi) dengan "+ Tambah SPH"; baris Spesifikasi teknis, HPS, Durasi dengan tombol Unggah/Ganti/Ubah; tautan
  "versi sebelumnya" per berkas.
- Tombol "Tandai Persiapan selesai" (terkunci + alasan bila belum lengkap); setelah selesai: lencana "Selesai
  · tanggal · oleh", isian tetap bisa diedit.
- Tahap lain: lembar kosong "Belum ada isian untuk tahap ini" + tombol Tandai selesai (U3).
- Pengguna baca-saja melihat semua, tanpa tombol ubah.
- Bar progres di daftar dan detail memakai angka hitungan; isian Progres fisik dan Tahap aktif dihapus dari
  Update progres.

### Rencana uji

- `npm test`: test penjaga 095 (hanya CREATE, FK RESTRICT, tidak menyentuh tabel lain).
- `verify/r5h51-sumda-almatsus-persiapan.js`: tambah/ubah/hapus SPH; versi berkas naik dan versi lama terunduh; HPS dan
  durasi (selesai < mulai → 400); hitungan progres 0→5→…→20%; tahap-selesai ditolak saat belum lengkap dan saat
  `tahap` ≠ tahap aktif; edit setelah selesai boleh, U1 ditolak; progres tanpa tahap/fisik; serah terima syarat baru;
  paket lama (U2).
- `verify/r5h36-*`: disesuaikan dengan Update progres baru dan syarat serah terima.
- Suite keamanan: skenario **x30** (guard tanpa jejak, matriks manage/read/unit lain, CSRF/strict, berkas non-PDF dan
  berkas paket lain lewat id silang → 404, balapan tahap-selesai ganda, evidence key kosong → 503); x15 disesuaikan.
- Harness golden: pengadaan tidak ada di registry harness → tidak terdampak (compare 2026-12-12: 299 cocok, 2 beda lama n:127/128).

### Di luar cakupan

Pemenang SPH, peringatan HPS, butir tahap Pelaksanaan, keterkaitan durasi dengan Target
penyelesaian, membuka kembali tahap yang sudah selesai, RPD per bulan Almatsus, item per paket, integrasi Logistik.

## Bagian C — isian tahap Pemilihan (pemilik 2026-12-11)

Permintaan: "untuk proses pemilihan ada dokumen kualifikasi, dokumen penawaran, kamu bisa sesuaikan ya". Diputuskan Claude
mengikuti pola Persiapan (tunggu koreksi pemilik):

- **K-C1** Dua butir, masing-masing **satu PDF berversi** (seperti spesifikasi teknis): dokumen kualifikasi (`kualif`) dan dokumen
  penawaran (`tawar`), disimpan di `sdl_sumda_pengadaan_berkas`. Migrasi **096** hanya memperlebar CHECK `butir`.
- **K-C2** "Tandai Pemilihan selesai" hanya jika kedua dokumen ada → selain itu 409 `pemilihan_belum_lengkap` `{kurang}`
  (menggantikan U3 untuk tahap Pemilihan; Kontrak/Pelaksanaan tetap tanpa syarat).
- **K-C3** Progres saat tahap Pemilihan aktif: 20 + 10 per dokumen (selesai = 40%).
- **K-C4** Dokumen Pemilihan baru boleh diunggah setelah Persiapan ditandai selesai → 409 `tahap_belum_dimulai`. Setelah Pemilihan
  selesai PDF tetap bisa diganti (versi baru, K-P11). Tidak ada kunci seperti U1 karena dokumen tidak bisa dihapus.
- **K-C5** Detail paket menambah `pemilihan: {kualifikasi{versi}, penawaran{versi}, lengkap{kualif,tawar}, jumlahLengkap, jumlahButir:2, bisaSelesai}`.
- Uji: `npm test` 187/187 (penjaga 096), verify r5h51 73 OK, verify r5h36 99 OK, keamanan 51/51 (x30 diperluas: dokumen sebelum
  tahapnya 409 tanpa jejak, baca-saja/unit lain 403, belum lengkap 409); Edge 1440/390 tanpa geser halaman.

### Bagian C2 — dokumen Pemilihan berupa daftar (pemilik 2026-12-11)

"kasih aja form tambah dokumen gitu, bisa lebih dari satu juga, soalnya kayaknya itu cuma upload aja". Mengganti K-C1 dan K-C5:

- **K-C6** Tiap unggahan `kualif`/`tawar` adalah **dokumen tersendiri** (bukan versi). Form "Tambah dokumen": jenis, keterangan
  opsional (≤ 200, mis. nama penyedia), PDF. Jumlah bebas (batas 200 berkas per paket tetap).
- **K-C7** Dokumen bisa **dihapus lunak** (`DELETE /:id/berkas/:berkasId`, hanya kualif/tawar; butir Persiapan → 409); PDF tetap
  tersimpan dan terunduh (riwayat/audit). Setelah Pemilihan selesai, hapus yang membuat satu jenis kosong → 409 `pemilihan_terkunci`.
- **K-C8** Syarat selesai dan progres tetap: minimal satu dokumen per jenis; 10% per jenis yang ada.
- Migrasi **097**: `ADD COLUMN keterangan, dihapus_at, dihapus_by` pada `sdl_sumda_pengadaan_berkas` (nullable, tanpa ubah data).
- Detail: `pemilihan.dokumen[] {id,jenis,keterangan,filename,size,uploadedAt,uploadedByName,versi}` urut waktu unggah.
- Uji: `npm test` 188/188, verify r5h51 83 OK, r5h36 99 OK, keamanan 51/51 (x30: hapus dokumen anonim 401, Superadmin/unit lain/
  baca-saja 403, tanpa CSRF 403, IDOR antar-paket 404, butir Persiapan 409, terkunci 409 — semua tanpa jejak); Edge 1440/390.

## Bagian D — isian tahap Kontrak / Pesanan (pemilik 2026-12-11)

Permintaan: dokumen kontrak, tanggal kontrak, nilai kontrak, sisa pagu, termin pembayaran ("jumlah otomatis saat mengisi persen, dan
tanggal, pilihan jumlah termin, hanya mengisi persen"), addendum kontrak opsional (bisa lebih dari satu) — "nanti kamu sesuaikan".
Diputuskan Claude (tunggu koreksi pemilik):

- **K-D1** Empat butir wajib, 5% masing-masing saat tahap Kontrak aktif (selesai = 60%): dokumen kontrak (PDF berversi, butir `kontrak`),
  tanggal, nilai, termin lengkap. Nomor kontrak opsional (tambahan Claude).
- **K-D2** Termin: pilih jumlah 1–12 (form membagi rata, bisa disesuaikan), isi persen (maks. 2 desimal) + tanggal. Rupiah dihitung,
  dibulatkan ke bawah; bila total 100% sisa pembulatan ke termin terakhir. Simpan boleh sebagian (total ≤ 100%); lengkap = total
  tepat 100% dan semua bertanggal. `PUT /termin` mengganti seluruh daftar.
- **K-D3** Sisa pagu = nilai paket − nilai kontrak berlaku; dihitung, tidak disimpan; boleh negatif (ditampilkan merah, tanpa blokir).
- **K-D4** Addendum: nomor, tanggal (wajib), uraian, nilai kontrak baru (opsional), PDF berversi (butir `adendum` + `adendumId`).
  Bisa ditambah/diubah/dihapus lunak; maks. 20.
- **K-D5** Nilai berlaku = nilai addendum terakhir (urut tanggal) yang mengisi nilai baru; selain itu nilai kontrak. Rupiah termin dan
  sisa pagu ikut nilai berlaku.
- **K-D6** Semua isian Kontrak baru boleh setelah Pemilihan selesai (409 `tahap_belum_dimulai`). "Tandai Kontrak selesai" wajib empat
  butir → 409 `kontrak_belum_lengkap` `{kurang}` (menggantikan U3 untuk Kontrak; Pelaksanaan tetap tanpa syarat).
- **K-D7** Setelah Kontrak selesai isian tetap bisa diubah, tetapi tanggal/nilai tidak boleh dikosongkan dan termin harus tetap 100% →
  409 `kontrak_terkunci`.
- **K-C3** (pemilik 2026-12-12: "di semua yang dokumen ada aksi hapus sama upload ulangnya") Dokumen Pemilihan bisa diganti PDF-nya
  (field `gantiId` pada `POST /:id/berkas` → versi baru dokumen yang sama, `induk_id` migrasi **099**) dan diubah keterangannya
  (`PATCH /:id/berkas/:berkasId`). Jenis dokumen tidak bisa diubah (hapus lalu tambah). Hapus dokumen menghapus lunak semua versinya.
  Ganti PDF dan ubah keterangan tetap boleh setelah Pemilihan selesai.
- **K-P-hapus** (pemilik 2026-12-12) PDF spesifikasi teknis dan PDF HPS bisa dihapus selama Persiapan masih aktif
  (`DELETE /:id/spektek`, `/:id/hps/dokumen`): semua versi dihapus lunak, tetap tersimpan di riwayat; "Ganti PDF" tetap membuat
  versi baru. Setelah Persiapan selesai → 409 `persiapan_terkunci` dan tombolnya tidak ditampilkan. Tanpa migrasi.
- **K-D7b** (pemilik 2026-12-12) Isian Kontrak bisa dihapus selama tahap Kontrak masih aktif: data kontrak (nomor/tanggal/nilai),
  PDF kontrak (semua versi, hapus lunak), dan seluruh termin — `DELETE /:id/kontrak`, `/:id/kontrak/dokumen`, `/:id/termin`.
  Setelah Kontrak selesai hapus ditolak 409 `kontrak_terkunci` (K-D7) dan tombolnya tidak ditampilkan. Tanpa migrasi.
- **K-D8** Migrasi **098**: CHECK butir berkas diperlebar (`kontrak`, `adendum`), tabel `sdl_sumda_pengadaan_kontrak`, `_termin`,
  `_adendum` (FK RESTRICT), `ADD COLUMN adendum_id` pada tabel berkas. Kode: `src/modules/subbagsumda/pengadaan-kontrak.js`.
- Uji: `npm test` 189/189, verify r5h51 121 OK, r5h36 99 OK, keamanan 51/51 (x30: guard 5 rute Kontrak anonim/Superadmin/unit lain/
  tanpa unit/baca-saja/tanpa CSRF tanpa jejak, IDOR addendum antar-paket 404, tahap 409, belum lengkap 409, terkunci 409);
  Edge 1440/390 (isi lewat form: PDF, data, 3 termin, addendum dengan nilai baru → 60%).
- Uji K-D7b + K-P-hapus + K-C3 (2026-12-12): `npm test` 190/190, verify r5h51 170 OK, r5h36 99 OK, keamanan 51/51 (x30: guard 8 rute Kontrak termasuk 3 rute hapus + 2 rute hapus PDF Persiapan + ganti PDF/ubah keterangan Pemilihan dengan IDOR, hapus setelah selesai 409 tanpa jejak).

## Bagian E — isian tahap Pelaksanaan (pemilik 2026-12-12)

Permintaan: kick off meeting (paparan, dokumentasi kegiatan); rapat pengendalian kontrak (paparan, dokumentasi) — bisa lebih dari
satu kali; termin pembayaran — "jumlah termin diambil otomatis dari termin di kontrak (sekaligus nilainya juga), jadi yang diupload
cuma dokumen bast, format bisa bebas" — "kamu bisa bantu sesuaikan". Diputuskan Claude (tunggu koreksi pemilik):

- **K-E1** Tiga butir wajib: kick off (satu per paket), minimal satu rapat pengendalian, BAST untuk semua termin Kontrak. Sebuah rapat
  lengkap bila punya minimal satu paparan **dan** satu dokumentasi. "Tandai Pelaksanaan selesai" wajib ketiganya → 409
  `pelaksanaan_belum_lengkap` `{kurang:[kickoff,pengendalian,bast]}` (menggantikan "Pelaksanaan tanpa syarat" di K-D6).
- **K-E2** Progres saat Pelaksanaan aktif = 60 + 5 (kick off lengkap) + 5 (ada rapat pengendalian lengkap) + 0–10 sebanding termin
  yang ber-BAST (dibulatkan ke bawah); semua lengkap = 80%, sama dengan "selesai = 80%".
- **K-E3** Rapat: tanggal (wajib), uraian (opsional, ≤ 500). Rapat pengendalian dinomori "Rapat ke-n" menurut tanggal; maks. 24.
  Bisa diubah dan dihapus lunak (berkasnya ikut dihapus lunak, tetap terunduh).
- **K-E4** Berkas Pelaksanaan bebas format: PDF, JPG, PNG, DOCX, XLSX, PPTX, maks. 10 MB, tipe diperiksa dari isi (PDF sah tanpa
  kata sandi, Office tanpa makro) — berlaku untuk paparan, dokumentasi, dan BAST. PDF/gambar dipratinjau, Office diunduh.
- **K-E5** Paparan/dokumentasi: banyak berkas per rapat (maks. 40 per rapat); tiap berkas bisa diganti (versi baru, `gantiId`) dan
  dihapus (semua versi, lunak).
- **K-E6** Termin dan nilainya dibaca langsung dari Kontrak (tidak disalin), jadi ikut addendum. BAST satu dokumen berversi per termin
  (unggah ulang = versi baru, maks. 20 per termin). Mengurangi jumlah termin di Kontrak padahal termin yang hilang ber-BAST → 409
  `termin_ber_bast`.
- **K-E7** Setelah Pelaksanaan selesai isian tetap bisa ditambah/diganti, tetapi tidak boleh membuat butir jadi tidak lengkap → 409
  `pelaksanaan_terkunci` (hapus BAST/rapat/berkas terakhir ditolak); tombol hapus disembunyikan bila pasti ditolak.
- **K-E8** Migrasi **100**: CHECK butir berkas diperlebar (`paparan`, `dokumentasi`, `bast`), tabel `sdl_sumda_pengadaan_rapat`
  (kick off unik per paket lewat indeks parsial), `ADD COLUMN rapat_id`, `termin_ke`. Migrasi **101**: kolom `butir` VARCHAR(8) → (16)
  (`dokumentasi` 11 huruf) dan batas ukuran 5 → 10 MB; butir lama tetap 5 MB di kode. Kode: `src/modules/subbagsumda/pengadaan-pelaksanaan.js`.
- **K-E5b** (pemilik 2026-12-12: "aksi hapus buat keseluruhannya aja, samping icon edit") Tampilan: per berkas hanya ikon unggah
  (ganti = versi baru), BAST per termin hanya unggah/ganti; hapus hanya untuk rapat secara keseluruhan, di samping ikon ubah. Rute
  `DELETE /:id/pelaksanaan/berkas/:id` dan `/bast/:ke` tetap ada dan teruji, tetapi tidak dipakai tampilan.
- **K-E5c** (pemilik 2026-12-12: "`design/referensi.png` … jadikan acuan, lebih proporsional") Lembar Pelaksanaan berupa tiga kartu
  bernomor (01–03) dengan pil status di kanan; berkas tampil sebagai baris abu-abu berikon jenis + lencana versi + ikon unggah; rapat
  punya tombol bergaris "Edit" dan ikon hapus di sampingnya (K-E5b); tabel termin penuh selebar kartu dengan kepala abu-abu.
- **K-UI-kartu** (pemilik 2026-12-12: "yang lain bisa dibuat begitu") Gaya kartu K-E5c dipakai juga di Persiapan (4 kartu; SPH tabel
  selebar kartu + "Tambah SPH"; spektek/HPS baris berkas dengan Ganti/Hapus PDF; nilai HPS dan durasi dengan tombol Edit), Pemilihan
  (kartu kualifikasi dan penawaran; tiap dokumen baris berkas + keterangan, aksi ganti/ubah/hapus tetap; "Tambah …" langsung memilih
  jenisnya), dan Kontrak (dokumen, tanggal & nilai dengan Edit + hapus, termin tabel selebar kartu + "Edit termin", addendum berupa
  blok seperti rapat dengan pil "Opsional"). Aksi dan aturan hapus tiap tahap tidak berubah. Tanpa perubahan backend.
- **K-E9** Tab "Hasil & Serah Terima" (R5H36) tidak berubah; BAST serah terima akhir tetap dicatat di sana. BAST per termin di
  Pelaksanaan adalah BAST pembayaran.
- Uji (2026-12-12): `npm test` 192/192, verify r5h51 224 OK, r5h36 99 OK, keamanan 51/51 (x30 bagian 4d: guard 6 rute anonim/Superadmin/
  unit lain/tanpa unit/baca-saja/tanpa CSRF tanpa jejak, unggah > 10 MB ditolak 403 lebih dulu, IDOR rapat/berkas/gantiId antar-paket 404,
  HTML/PDF-bernama-.png ditolak, belum lengkap 409, terkunci 409); Edge 1440/390 (catat rapat lewat dialog + foto, pratinjau PNG).

## Bagian F — tahap Serah Terima (pemilik 2026-12-12)

Permintaan: "serah terima cukup upload dokumen bast doang ternyata, habis itu selesai". Diputuskan Claude (tunggu koreksi pemilik):

- **K-F1** Satu butir: BAST serah terima, satu dokumen berversi (unggah ulang = versi baru), bebas format seperti Pelaksanaan (PDF, JPG,
  PNG, DOCX, XLSX, PPTX ≤ 10 MB, tipe dari isi). Tidak ada hapus (cukup unggah ulang). `POST /:id/serah-terima/berkas`.
- **K-F2** "Tandai Serah Terima selesai" (`POST /:id/tahap-selesai {tahap:4}`) wajib BAST → 409 `serah_terima_belum_lengkap {kurang:[bast]}`;
  menutup paket: Selesai, 100%, tanggal serah terima = hari ini WIB. Tidak ada isian tanggal/catatan lagi.
- **K-F3** Progres tahap 4: 80%, 90% setelah BAST diunggah, 100% setelah ditandai selesai.
- **K-F4** Paket lama yang BAST-nya ada di tab Dokumen (jenis "Serah terima" ber-PDF) dianggap sudah ber-BAST. `POST /:id/serah-terima`
  (R5H36, dengan tanggal + catatan) tetap ada di API untuk kompatibilitas, tetapi tombolnya di tab "Hasil & Serah Terima" diganti
  petunjuk ke tahap Serah Terima.
- **K-F5** Tanpa migrasi: BAST serah terima = baris berkas butir `bast` dengan `termin_ke` NULL (BAST termin selalu ber-`termin_ke`).
  Tahap 4 tidak dicatat di `sdl_sumda_pengadaan_tahap_selesai` (CHECK 0–3); tanda selesainya = status Selesai.
- **K-UI** Lembar Serah Terima satu kartu (gaya K-E5c); stepper "Aktif · 0/1".
- Uji (2026-12-12): verify r5h51 241 OK, r5h36 99 OK (progres tahap 4 dengan BAST lama 90%), keamanan 51/51 (x30 bagian 4e: guard unggah
  BAST + tandai selesai untuk anonim/Superadmin/unit lain/tanpa unit/baca-saja/tanpa CSRF tanpa jejak, HTML ditolak, belum lengkap 409);
  Edge 1440/390 (unggah BAST → 90% → tandai selesai → Selesai).

## Bagian G — dokumen bisa lebih dari satu (pemilik 2026-12-12)

Permintaan: "itu cuma satu doang? gabisa lebih dari satu? oh iya untuk yang dokumen-dokumen lainnya itu bisa lebih dari satu ya".
Diputuskan Claude (tunggu koreksi pemilik):

- **K-G1** Spesifikasi teknis, PDF HPS, dokumen kontrak, BAST per termin, dan BAST serah terima berupa daftar dokumen seperti dokumen
  Pemilihan (C3): "+ Tambah …" (boleh pilih beberapa berkas sekaligus) = dokumen baru; "Ganti berkas" = versi baru dokumen itu. Tanpa migrasi
  (memakai `induk_id` 099).
- **K-G2** Hapus per dokumen (ikon tong sampah) untuk spektek/HPS/kontrak selama tahapnya aktif; setelah tahap ditandai selesai, dokumen
  boleh dihapus selama masih ada dokumen lain di butir itu (dokumen terakhir terkunci). BAST termin dan BAST serah terima tetap tanpa hapus
  (aturan pemilik K-E5b: cukup unggah/ganti).
- **K-G3** SPH dan addendum tetap satu PDF per entri (tiap SPH/addendum sudah berupa daftar; PDF-nya bisa diganti). Kabari pemilik bila ingin
  lampiran tambahan per SPH/addendum.
- **K-G4** Kolom Aksi tabel termin: "+" = tambah BAST untuk termin itu; ganti per dokumen di baris berkasnya.
- Uji (2026-12-12): verify r5h51 257 OK, r5h36 99 OK, keamanan 51/51 (x30: ganti/hapus spektek lintas paket 404, guard hapus tanpa jejak);
  Edge 1440/390 (tambah 2 spektek sekaligus → 3 dokumen → hapus satu → 2; termin, serah terima 2 dokumen, kontrak; lebar 390 tanpa geser).

### Review 2026-12-12 (tanpa temuan Wajib)

- **D1** batas berkas rapat juga 500 per paket, termasuk rapat/berkas yang sudah dihapus (siklus buat–unggah–hapus rapat tidak lagi tanpa batas).
- **D2** suite keamanan x30 menguji `persiapan_terkunci` (spektek/HPS terakhir) dan `kontrak_terkunci` lewat hapus per dokumen.
- **C2** audit menyimpan `termin`, `ganti`, `lewat`. **D3–D6** dokumen kontrak, rollback F/G, R2D5 diperbarui.
- Dibiarkan atas keputusan pemilik: **C1** berkas yang sudah dihapus tetap bisa diunduh lewat id-nya ("tetap tersimpan di riwayat");
  **C3** paket Selesai tetap bisa ditambah/diganti berkasnya.

## Menu Pengadaan (pemilik 2026-12-12)

"menu dokumen paket hapus saja karena kan kita cuma ada dua, terus ga usah ada nama belanja modal almatsus dan belanja rutin, langsung aja nama
menunya belanja rutin pengadaan dan belanja modal almatsus":

- Sidebar Pengadaan: RINGKASAN (Dashboard) · MENU UTAMA (**Belanja Rutin Pengadaan**, **Belanja Modal Almatsus**) · DUKUNGAN & LAPORAN.
  Judul grup "BELANJA MODAL ALMATSUS" dan "BELANJA RUTIN" dihapus; "Paket Almatsus" → Belanja Modal Almatsus, "RPD Belanja Rutin" →
  Belanja Rutin Pengadaan (juga judul blok dan tautan di dashboard).
- Menu **Dokumen Paket** (register lintas paket) dihapus dari frontend; URL lamanya jatuh ke dashboard Pengadaan. API `GET /pengadaan/dokumen`
  dan tab **Dokumen** di detail paket (dokumen R5H36, termasuk BAST lama) tetap ada.

