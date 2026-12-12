# R5H50 — Subbagsumda Pengadaan: Belanja Rutin (RPD) + menu Belanja Modal Almatsus

Status: **backend + uji selesai (2026-12-10)** di `feat/r5h50-sumda-belanja-rutin` (tag `pre-r5h50`, belum di-push):
migrasi 093, 14 rute, `npm test` hijau, verify r5h50 lulus (105 OK), suite keamanan **50/50** (x29). Frontend arah A
(register tabel penuh, dipilih pemilik 2026-12-10) selesai: `SumdaBelanjaRutinR5H50.tsx`, blok dashboard, menu Almatsus/Belanja Rutin;
`npm run build` lulus; dicoba di Edge 1440/390 dengan Excel asli (17 item, 2 kategori dipilih manual) dan akun baca-saja.
Menunggu persetujuan tampilan pemilik, lalu /verifikasi + /review. Dokumen rilis disetujui ("oke deh aman"), rencana dan K-R1–K-R6 disetujui sesuai rekomendasi.

Ruang kerja: **Pengadaan** Subbagsumda (R5H35/R5H36). Rilis ini memecah ruang kerja itu menjadi dua menu kerja,
**Belanja Rutin** (baru) dan **Belanja Modal Almatsus** (alur paket R5H36 yang sudah ada), dengan satu dashboard
gabungan.

## Kebutuhan (kata pemilik)

> "jadi menunya tuh ada dua yaitu menu belanja rutin pengadaan (kayak ATK, sewa ataupun pemeliharaan), satunya menu
> belanja modal almatsus dimana dia baru masuk yang menu registrasi paket itu"

> "untuk sekarang lakukan perubahannya, soalnya rada kompleks yang proyek, untuk yang excel itu ada dua tapi kamu
> fokus ke yang atas buat yang acuan dari pengadaan rutin"

Acuan: `panduan/pengadaan/RPD_PENGADAAN_DENSUS_2027.xlsx`, sheet `RPD PENGADAAN 2027`, **tabel I**
"BELANJA RUTIN PENGADAAN (PEMELIHARAAN, SEWA, ATK, KONSUMSI/PERAWATAN TAHANAN & BAHAN)". Kolom:
NO · URAIAN PENGADAAN / BELANJA RUTIN · NO KONTRAK · VOLUME / SATUAN · PAGU RKAKL 2027 · NILAI KONTRAK ·
JAN … DES · TOTAL RPD · SISA PAGU, lalu baris SUBTOTAL. Isinya 17 item contoh: pemeliharaan gedung rutan/kantor,
pemeliharaan kendaraan R2/R4/R6, perawatan IT rutan, direction finder, PDAM, IT flat jaga tindak, perawatan senpi
genggam/bahu panjang, sewa mesin fotocopy, ATK, makan jaga tahanan, makan tahanan, dan perawatan tahanan.
Tabel II (Belanja Modal Almatsus, akun 532111) di berkas yang sama **bukan** acuan rilis ini.

Jawaban pemilik (2026-12-10):

1. Belanja Rutin dicatat sebagai **catatan sederhana tanpa tahapan**. Setelah Excel dibaca, bentuknya **RPD per item**.
2. Paket yang sudah ada **semuanya menjadi Belanja Modal Almatsus**.
3. **Dashboard gabungan** di beranda Pengadaan, menu kerja terpisah.
4. Alur Almatsus "rada kompleks". Perubahannya **menyusul** dari pemilik dan tidak masuk rilis ini.
5. Kolom bulan berisi **rencana dan realisasi**.
6. **SISA PAGU = Pagu − Total RPD.**
7. Data masuk lewat **impor Excel, tambah manual, dan edit manual**.
8. Kategori **mengikuti Excel**, lima kategori.
9. Hak sama dengan Pengadaan, ditambah **PDF kontrak** per item (opsional).
10. "oke deh aman": K7 (melebihi pagu cukup ditandai), K9 (impor ulang memperbarui item beruraian sama tanpa menimpa
    realisasi), dan K13 (hapus hanya bila realisasi 0) **disetujui**. Menu Almatsus = registrasi paket yang sama,
    **beda nama saja**.

## Keputusan

| # | Hal | Keputusan | Sumber |
|---|---|---|---|
| K1 | Menu | Sidebar ruang kerja Pengadaan: **Dashboard** · grup **BELANJA MODAL ALMATSUS**: *Paket Almatsus* (`paket`), *Dokumen Paket* (`dokumen`) · grup **BELANJA RUTIN**: *RPD Belanja Rutin* (`rutin`) · grup **DUKUNGAN & LAPORAN**: *Laporan & Rekap*, *Persuratan & Arsip*. Id modul `paket`/`dokumen`/`rekap` tidak berubah, jadi tautan lama tetap jalan | Pemilik (1–3) |
| K2 | Belanja Modal | **Hanya ganti nama** (ditegaskan pemilik 2026-12-10). Registrasi paket, tahapan, dokumen, dan serah terima tetap. Tidak ada perubahan data atau alur. Tabel `sdl_sumda_pengadaan` **tidak** diberi kolom jenis belanja: semua paket = Belanja Modal Almatsus. Hanya judul, label, dan teks yang diganti (mis. "Registrasi paket Almatsus", deskripsi menyebut akun 532111) | Pemilik (2, 4) |
| K3 | Item rutin | Field: tahun anggaran · kategori · uraian (wajib) · no kontrak (opsional) · volume (angka ≥ 0, opsional) · satuan (teks, opsional, mis. `TAHUN`, `M2`, `UNIT`, `PUCUK`, `ORG`, `OH`) · pagu RKAKL (rupiah, bulat ≥ 0, wajib) · nilai kontrak (rupiah, opsional) · catatan. Urutan tampil = nomor urut per tahun (bisa diatur) | Excel |
| K4 | Kategori | `PEMELIHARAAN` Pemeliharaan · `SEWA` Sewa · `ATK` ATK · `KONSUMSI_TAHANAN` Konsumsi/Perawatan Tahanan · `BAHAN` Bahan. Daftar tetap di kode + CHECK di DB | Pemilik (8) |
| K5 | Bulan | Tiap item punya 12 bulan, dan tiap bulan menyimpan **rencana** dan **realisasi** (rupiah, bulat ≥ 0). Baris bulan yang kosong dianggap 0 | Pemilik (5) |
| K6 | Rumus | **Total RPD = Σ rencana Jan–Des. Sisa pagu = pagu − Total RPD.** Dihitung server, tidak disimpan. Ditampilkan juga *Total realisasi* dan *Penyerapan = Σ realisasi ÷ pagu* (usulan, sebagai pelengkap) | Pemilik (6); pelengkap = usulan |
| K7 | Sisa negatif | Total RPD > pagu **tidak ditolak** tetapi ditandai merah ("melebihi pagu"), karena Excel pun bisa begitu saat revisi. | Pemilik (10) |
| K8 | Impor | Unggah `.xlsx` seperti acuan. Parser mencari judul yang diawali `I. BELANJA RUTIN`, membaca baris sampai `SUBTOTAL`, dan **mengabaikan tabel II**. Tahun anggaran diambil dari judul (`T.A. 2027`) atau dipilih pengguna. Kolom bulan Excel diimpor sebagai **rencana**; realisasi diisi manual. Prosesnya dua langkah, **pratinjau → terapkan** (pola R5H48): pratinjau menampilkan tiap baris sebagai *baru* / *ubah* / *galat* beserta kategori tebakannya, dan pengguna boleh mengoreksi kategori sebelum menerapkan | Pemilik (7) |
| K9 | Pencocokan impor | baris dicocokkan ke item yang sudah ada berdasarkan **(tahun, uraian dinormalisasi)**. Item yang cocok diperbarui (no kontrak, volume/satuan, pagu, nilai kontrak, rencana bulanan); **realisasi tidak pernah ditimpa impor**. Item yang tidak ada di berkas tidak dihapus | Pemilik (10) |
| K10 | Tebakan kategori | Dari kata kunci uraian: `SEWA` → Sewa · `ATK` → ATK · `MAKAN`/`TAHANAN` → Konsumsi/Perawatan Tahanan · `PEMELIHARAAN`/`PERAWATAN` → Pemeliharaan · `BAHAN` → Bahan · selain itu wajib dipilih di pratinjau. Contoh: "PENGADAAN PERAWATAN TAHANAN" → Konsumsi/Perawatan Tahanan, karena aturan `TAHANAN` diperiksa sebelum `PERAWATAN` | Usulan |
| K11 | Volume Excel | Isi sel seperti `18.540 M2` atau `2.191 PUCUK` memakai titik sebagai pemisah ribuan, sedangkan `1.0 TAHUN` memakai titik desimal. Aturannya: pola `\d{1,3}(\.\d{3})+` = ribuan; selain itu desimal. Sisanya menjadi satuan. Hasil tafsiran tampil di pratinjau | Excel; aturan = usulan |
| K12 | Lampiran kontrak | Satu PDF kontrak per item (opsional), lewat helper bersama `lampiran.js`: maks 5 MB, disegel `SDL_EVIDENCE_KEY`, disimpan lewat `src/storage/files.js`. Tabel baru didaftarkan di `src/storage/tabel.js` supaya pembersih objek R6C mengenalnya | Pemilik (9) |
| K13 | Hapus | item boleh dihapus selama **seluruh realisasinya 0**. Kalau sudah ada realisasi, hapus ditolak `409`; nilainya dikoreksi saja | Pemilik (10) |
| K14 | Konkurensi | Item punya `version`. PATCH item dan simpan bulan wajib menyertakan `version`; kalau beda → `409 version_conflict` (pola R5H36) | Pola |
| K15 | Dashboard gabungan | Beranda Pengadaan menambah blok **Belanja Rutin T.A. berjalan**: pagu, total RPD, realisasi, sisa pagu, jumlah item melebihi pagu, dan batang rencana vs realisasi per bulan. Blok paket Almatsus yang sudah ada tetap, dengan judul "Belanja Modal Almatsus" | Pemilik (3) |
| K16 | Tampilan RPD | Tabel lebar seperti Excel: No · Uraian · Kategori · No kontrak · Volume/Satuan · Pagu · Nilai kontrak · Jan–Des · Total RPD · Sisa pagu, dengan baris **subtotal per kolom** dan kolom kiri tetap saat digulir horizontal. Sakelar tampilan **Rencana / Realisasi / Keduanya**. Filter: tahun, kategori, cari uraian. Ikuti `docs/DESIGN-BRIEF.md` | Excel |
| K17 | Ekspor | CSV dengan susunan kolom Excel, ditambah realisasi (helper `csv.js`, kebal formula) | Usulan |
| K18 | Riwayat | Semua buat/ubah/bulan/impor/hapus/lampiran tercatat di audit trail umum. Tidak ada tab riwayat per item (beda dengan paket) | Usulan |

## Alur

```
Pengadaan (Dashboard gabungan: Almatsus + Belanja Rutin)
├─ BELANJA MODAL ALMATSUS ── alur R5H36 tanpa perubahan (registrasi → tahap → dokumen → serah terima)
└─ BELANJA RUTIN (RPD per tahun anggaran)
     ├─ Impor Excel ─► pratinjau (baru/ubah/galat, koreksi kategori) ─► terapkan
     ├─ Tambah item manual
     └─ Item ─► edit data · isi rencana/realisasi Jan–Des · lampirkan PDF kontrak · hapus (bila realisasi 0)
```

## Backend yang melayani

**Express saja.** `infra/Caddyfile` meneruskan seluruh `/api/*` ke `api-express`; Go sudah pensiun (R6A).

## Endpoint baru / berubah

Endpoint baru ada di bawah `/api/v1/subbagsumda/pengadaan/rutin`, di balik `AuthorizeOperational`, dan non-GET wajib
CSRF. **Rute `/rutin` harus dipasang sebelum `/:id` paket.** Kalau tidak, `GET /pengadaan/rutin` tertangkap sebagai id
paket dan dijawab `400`.

| Metode | Jalur | Hak | Isi |
|---|---|---|---|
| GET | `/rutin?tahun=&kategori=&q=` | read | daftar item + 12 bulan + subtotal (satu tahun, tanpa paginasi; maks ±500 item/tahun) |
| GET | `/rutin/ringkasan?tahun=` | read | angka dashboard K15 |
| POST | `/rutin` | manage | tambah item |
| GET | `/rutin/:id` | read | detail item + bulan + metadata lampiran |
| PATCH | `/rutin/:id` | manage | ubah data item (K3), wajib `version` |
| PUT | `/rutin/:id/bulan` | manage | simpan 12 × {rencana, realisasi}, wajib `version` |
| DELETE | `/rutin/:id` | manage | K13 |
| POST | `/rutin/:id/kontrak` | manage | unggah/ganti PDF kontrak |
| GET | `/rutin/:id/kontrak` | read | unduh PDF (`Content-Disposition` aman) |
| DELETE | `/rutin/:id/kontrak` | manage | hapus lampiran |
| POST | `/rutin/impor/pratinjau` | manage | xlsx → hasil tafsiran, tanpa menulis |
| POST | `/rutin/impor/terapkan` | manage | xlsx + koreksi kategori → tulis dalam satu transaksi |
| GET | `/rutin/ekspor.csv?tahun=` | read | K17 |

Endpoint yang berubah: `GET /pengadaan/capabilities` menambah opsi `kategoriRutin` dan daftar tahun yang punya data.
Respons `GET /pengadaan/ringkasan` **tidak diubah**; ringkasan rutin punya endpoint sendiri, sehingga golden lama tetap
utuh. Semua dicatat di `apps/backend-express/docs/API-CONTRACT.md`.

## Migrasi 093 (perkiraan) `db/migrations/093_sumda_belanja_rutin.sql`

- `sdl_sumda_rutin_item`: `id uuid`, `tahun smallint`, `urut int`, `kategori varchar CHECK (5 nilai)`,
  `uraian text`, `no_kontrak text NULL`, `volume numeric(14,3) NULL`, `satuan varchar NULL`,
  `pagu numeric(18,0) CHECK ≥ 0`, `nilai_kontrak numeric(18,0) NULL CHECK ≥ 0`, `catatan text NULL`,
  kolom lampiran mengikuti pola tabel berkas (`body`/objek, `filename`, `size_bytes`, `sha256`), `version int`,
  `created_by/at`, `updated_by/at`. `UNIQUE (tahun, uraian_norm)` untuk K9.
- `sdl_sumda_rutin_bulan`: `item_id → item ON DELETE CASCADE`, `bulan smallint CHECK 1..12`,
  `rencana numeric(18,0) ≥ 0 DEFAULT 0`, `realisasi numeric(18,0) ≥ 0 DEFAULT 0`, `PRIMARY KEY (item_id, bulan)`.
- **Tanpa permission baru** (memakai `subbagsumda.pengadaan.read/manage`), jadi tidak ada perubahan role.
- Baris baru di `MANIFEST` runner, dan tabel lampiran baru di `src/storage/tabel.js`.

## Otorisasi

Memakai helper `permit()` Subbagsumda (`modules/subbagsumda/umum.js`), sama dengan R5H36. Pemeriksaannya:
`permission_key` dicocokkan dengan grant aktif unit `subbagsumda`, user aktif, `NOT must_change_password`, dan
Superadmin dikecualikan. Pemeriksaan itu terjadi di SQL. Engine A dan engine B tidak disentuh.

| Permission | Role | Hak |
|---|---|---|
| `subbagsumda.pengadaan.manage` | `br_op_subbagsumda`, `br_staf_subbagsumda`, `br_kasubbagsumda` | baca + semua mutasi rutin |
| `subbagsumda.pengadaan.read` | `br_kasubbagsumda`, `br_kabagrenmin` | baca, unduh, ekspor |

Data RPD tidak berklasifikasi `penting`; scope unit saja (sama dengan paket).

## Rencana uji

- **Verify** `verify/r5h50-sumda-belanja-rutin.js`: CRUD item, validasi field/kategori, simpan bulan + rumus Total
  RPD/Sisa pagu/subtotal, version conflict, hapus ditolak saat realisasi > 0, impor berkas acuan
  (17 item, tabel II diabaikan, volume `18.540` → 18540 dan `1.0` → 1, tebakan kategori), impor ulang = *ubah* tanpa
  menimpa realisasi, unggah/unduh PDF kontrak, ekspor CSV, dan ringkasan.
- **Regresi** `verify/r5h36-sumda-pengadaan.js` tetap lulus, golden pengadaan tidak berubah, dan rute `/rutin` tidak
  tertangkap `/:id`.
- **Suite keamanan** skenario baru **`x29_`** (`security/scenarios/r5h50.js`):
  Superadmin ditolak · read-only (`br_kabagrenmin`) tidak bisa mutasi/impor · user unit lain ditolak ·
  `must_change_password` ditolak · mutasi tanpa CSRF ditolak · impor berkas bukan xlsx / zip-bomb ditolak dengan
  anggaran inflate (`xlsx-baca.js`) · PDF palsu ditolak · ekspor CSV kebal formula (`=HYPERLINK` di uraian) ·
  unduh kontrak item yang tidak ada → 404 tanpa bocor.
- **Penjaga migrasi** `npm test` (MANIFEST + checksum).
- Uji browser: impor berkas acuan, edit satu bulan, cek subtotal dan dashboard gabungan.

## Di luar cakupan

- **Perubahan alur Belanja Modal Almatsus** (tunggu penjelasan pemilik), termasuk impor tabel II.
- Tautan otomatis ke pagu/DIPA/RPD Subbagren (mig 060/061). Subbagren menyimpan *dokumen* revisi RPD, bukan angka per
  item, jadi saat ini tidak ada data yang bisa ditautkan.
- Persetujuan Kasubbag atas RPD, revisi RPD bertingkat, dan riwayat versi per bulan.
- Ekspor ke `.xlsx` (CSV saja).
- Kategori yang bisa diatur sendiri di Master Data.

## Pertanyaan tersisa untuk pemilik

Tidak ada. Semuanya terjawab 2026-12-10 (jawaban 10).

## Rencana Implementasi

Disusun 2026-12-10 oleh subagent `planner`. Nomor: migrasi **093**, skenario keamanan **x29** (suite 49/49 → **50/50**),
DEVIATIONS **C30**, tabel berkas R6C `sdl_sumda_rutin_item` dengan prefix **`sd-rt`**. Cabang
`feat/r5h50-sumda-belanja-rutin` dari `main` 1cd6398. Tanpa permission baru, sehingga golden n:127/128 tidak berubah.
**Status: K-R1–K-R6 disetujui pemilik sesuai rekomendasi (2026-12-10, "lakukan /implementasi").**

### 0. Arsitektur: router terpisah di mount sendiri, `pengadaan.js` tidak disentuh

Router baru `createSumdaRutinRouter` di-mount di **`/subbagsumda/pengadaan/rutin`**, sebelum mount paket (`app.js:175`).
Dengan begitu `pengadaan.js`, verify r5h36, dan x15 tetap sah tanpa perubahan, dan respons paket byte-identik berkat
struktur kode. Express mencocokkan mount yang lebih spesifik lebih dulu, jadi `/rutin…` tidak pernah sampai ke `/:id`.
Router rutin **diakhiri `router.use(notFound)`** (`http/middleware.js:48`). Tanpa itu, path yang tidak dikenal jatuh ke
router paket: guard berjalan dua kali dan `PATCH /pengadaan/rutin` ditangkap `PATCH /:id`.

Modul dipecah tiga, mengikuti pola kendaraan (`kendaraan.js` + `-impor` + `-nilai`):
- `rutin-nilai.js`: konstanta, validasi, rumus SQL, dan fungsi murni (tafsir volume, rupiah, tebak kategori).
- `rutin-impor.js`: urai xlsx, pratinjau, dan terapkan.
- `pengadaan-rutin.js`: router.

### 1. Backend yang diubah: Express saja

`infra/Caddyfile:30-32` meneruskan **seluruh** `/api/*` ke `api-express:8080` dan tidak punya route ke Go. Go pensiun
sejak R6A (tag `pre-pensiun-go`). Perubahannya satu baris mount baru di `src/app.js`:
`v1.use('/subbagsumda/pengadaan/rutin', operational, createSumdaRutinRouter({ pool, config, files }))`.
Caddyfile, compose, `vite.config.ts`, dan tmpfs tidak berubah. Multipart, pembaca xlsx, dan pdf-lib bekerja di memori.

### 2. Kontrak API (`/api/v1/subbagsumda/pengadaan/rutin`, guard O, `Cache-Control: no-store`)

Aturan umum:
- Body strict: kunci asing → 400 `invalid_body`. Query strict: kunci asing → 400 `invalid_input`.
- `R` = `pengadaan.read` **atau** `.manage`. `M` = `.manage`.
- Rupiah dikirim sebagai **string digit** (`^\d{1,15}$`). `sisaPagu` boleh negatif (K7).
- Volume dikirim sebagai string desimal dengan paling banyak 3 angka di belakang koma.

| # | Method & path | Hak | Ringkas |
|---|---|---|---|
| E1 | `GET /opsi` | — | `{canRead,canManage,canExport,kategori[5],tahun[],tahunBerjalan,maksItem:500,maksPdf}`. Tanpa R: `tahun:[]` |
| E2 | `GET /?tahun=&kategori=&q=` | R | `{tahun,items:[Item],subtotal,jumlah}`. Satu tahun, urut `urut, uraian_norm, id`. Subtotal mengikuti filter, dihitung SQL |
| E3 | `GET /ringkasan?tahun=` | R | K15: pagu, totalRpd, totalRealisasi, sisaPagu, penyerapan, jumlahItem, melebihiPagu, perBulan×12, perKategori |
| E4 | `GET /ekspor.csv?tahun=&kategori=&q=` | R | K17 |
| E5 | `POST /impor/pratinjau?tahun=&sheet=` | M | multipart `file` (.xlsx ≤ 5 MB), **tanpa menulis apa pun**. Respons memuat `sidik`, `harap`, ringkasan baru/ubah/sama/galat, baris beserta kategori tebakan, diff, dan peringatan |
| E6 | `POST /impor/terapkan?tahun=&sheet=&sidik=&harap=` | M | Berkas yang sama + field `koreksi` (JSON `{barisExcel: KATEGORI}`). Satu transaksi → `{baru,ubah,sama}` |
| E7 | `POST /` | M | Isian K3 + `urut?` → 201. Bulan 1–12 dibuat bernilai 0 dalam transaksi yang sama |
| E8 | `GET /:id` | R | Item + 12 bulan + metadata kontrak (tanpa `storage_key`) |
| E9 | `PATCH /:id` | M | Isian K3 (tanpa `tahun`) + `urut` + `version` |
| E10 | `PUT /:id/bulan` | M | `{version,bulan:[{bulan,rencana,realisasi}]}`, tepat 12 entri unik |
| E11 | `DELETE /:id?version=` | M | K13 → 409 `ada_realisasi` |
| E12 | `POST /:id/kontrak` | M | PDF ≤ 5 MB (`bacaPdf`), mengganti yang lama, version+1 |
| E13 | `GET /:id/kontrak` | R | `pasangHeaderUnduh` + audit. **`HEAD` → 405** tanpa query dan tanpa audit (pola R5H49b D2) |
| E14 | `DELETE /:id/kontrak` | M | Mengosongkan kolom berkas; objek yatim disapu pembersih R6C |

Bentuk `Item`: `{id,tahun,urut,kategori,kategoriLabel,uraian,noKontrak,volume,satuan,pagu,nilaiKontrak,catatan,
bulan[12],totalRpd,totalRealisasi,sisaPagu,melebihiPagu,penyerapan,kontrak|null,version,created*/updated*}`.
`penyerapan` = `round(100·Σrealisasi/NULLIF(pagu,0),2)` (null bila pagu 0).

Kode galat:
- **Baru:** `uraian_ganda`, `ada_realisasi`, `batas_item`, `tahun_wajib`, `kategori_wajib`, `tabel_rutin_tidak_ditemukan`,
  `kolom_wajib_hilang`, `kolom_ganda`, `berkas_berubah`, `pratinjau_kedaluwarsa`, `berkas_bergalat`, `method_not_allowed`.
- **Dipakai ulang:** `invalid_*`, `not_found`, `access_denied`, `version_conflict`, `bukan_xlsx`, `sheet_tidak_ditemukan`,
  `terlalu_banyak`, `file_too_large`, `one_file_required`, `invalid_file_type`, `evidence_*`, `file_storage_unavailable`,
  `database_unavailable`.

**Endpoint lama tidak ada yang berubah.** Ini menyimpang dari "Endpoint yang berubah" di atas; lihat K-R1. Opsi rutin
dipindah ke E1 `/rutin/opsi`, sehingga `GET /pengadaan/capabilities` tetap byte-identik dan tetap tanpa query data.
Golden sebenarnya tidak terdampak di kedua pilihan, karena `harness/registry.js` tidak memuat `/subbagsumda/pengadaan`
(T4). Semua ini dicatat sebagai § R5H50 di `apps/backend-express/docs/API-CONTRACT.md`.

### 3. Rollback

**Ke image Express sebelumnya (tag `pre-r5h50`):** aman tanpa restore. `verify()` hanya memeriksa MANIFEST miliknya,
sehingga 093 dan tabelnya dibiarkan (DROP terlarang). Perilaku di image lama:
- `GET /pengadaan/rutin` ditangkap `/:id` → 404 `not_found` (pemegang R) atau 403.
- Path yang lebih dalam → plain 404.
- Frontend baru menampilkan "Modul Belanja Rutin tidak tersedia", dan blok dashboard rutin gagal sendiri tanpa menutup
  modul paket (T6).
- Objek `sd-rt/` tidak dikenal pembersih lama, sehingga tidak dihapus.

**Ke Go: tidak didukung.** Caddy tidak punya route ke Go, dan aturan kontrak 6 melarang backend kedua atas DB yang sama.
Seandainya Go `pre-pensiun-go` dijalankan, seluruh `/subbagsumda/pengadaan/*` menjadi 404 karena prefix itu tidak pernah
ada di Go. Tabel rutin tidak tersentuh dan kembali terbaca saat Express dipulihkan.

### 4. Migrasi 093 `db/migrations/093_sumda_belanja_rutin.sql`

Aditif saja: CREATE TABLE/INDEX, tanpa ALTER, tanpa permission/grant, tanpa menyentuh tabel lama. FK ke `sdl_users`
memakai `ON DELETE RESTRICT`. Komentar tidak memuat kata "UPDATE " karena penjaga menolak substring itu (T11).

```sql
CREATE TABLE sdl_sumda_rutin_item (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tahun SMALLINT NOT NULL CHECK (tahun BETWEEN 2000 AND 2100),
 urut INTEGER NOT NULL CHECK (urut BETWEEN 1 AND 9999),
 kategori VARCHAR(16) NOT NULL CHECK (kategori IN ('PEMELIHARAAN','SEWA','ATK','KONSUMSI_TAHANAN','BAHAN')),
 uraian VARCHAR(300) NOT NULL CHECK (length(uraian) BETWEEN 3 AND 300 AND uraian = btrim(uraian) AND uraian !~ '\s{2}'),
 uraian_norm VARCHAR(300) GENERATED ALWAYS AS (lower(uraian)) STORED,
 no_kontrak VARCHAR(100) NOT NULL DEFAULT '',
 volume NUMERIC(14,3) CHECK (volume IS NULL OR volume >= 0),
 satuan VARCHAR(20) NOT NULL DEFAULT '',
 pagu NUMERIC(18,0) NOT NULL CHECK (pagu >= 0 AND pagu < 1000000000000000),
 nilai_kontrak NUMERIC(18,0) CHECK (nilai_kontrak IS NULL OR (nilai_kontrak >= 0 AND nilai_kontrak < 1000000000000000)),
 catatan VARCHAR(1000) NOT NULL DEFAULT '',
 -- kontrak PDF opsional (pola 076 dokumen): body SDL1 XOR storage_key (R6C)
 filename VARCHAR(160), size_bytes INTEGER CHECK (size_bytes BETWEEN 1 AND 5242880), sha256 CHAR(64),
 body BYTEA CHECK (body IS NULL OR substring(body FROM 1 FOR 4) = decode('53444c31', 'hex')),
 storage_key TEXT, berkas_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT, berkas_at TIMESTAMPTZ,
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT sdl_sumda_rutin_item_uraian_uq UNIQUE (tahun, uraian_norm),
 CONSTRAINT sdl_sumda_rutin_item_berkas_check CHECK (<pola 076 baris 74-76>),
 CONSTRAINT sdl_sumda_rutin_item_payload_check CHECK (<pola 076 baris 77-79>)
);
CREATE INDEX sdl_sumda_rutin_item_urut_idx ON sdl_sumda_rutin_item(tahun, urut, uraian_norm);
CREATE UNIQUE INDEX sdl_sumda_rutin_item_storage_key_uq ON sdl_sumda_rutin_item(storage_key) WHERE storage_key IS NOT NULL;

CREATE TABLE sdl_sumda_rutin_bulan (
 item_id UUID NOT NULL REFERENCES sdl_sumda_rutin_item(id) ON DELETE CASCADE,
 bulan SMALLINT NOT NULL CHECK (bulan BETWEEN 1 AND 12),
 rencana NUMERIC(18,0) NOT NULL DEFAULT 0 CHECK (rencana >= 0 AND rencana < 1000000000000000),
 realisasi NUMERIC(18,0) NOT NULL DEFAULT 0 CHECK (realisasi >= 0 AND realisasi < 1000000000000000),
 PRIMARY KEY (item_id, bulan)
);
```

Keputusan rancangan:
- **`uraian_norm` dibuat sebagai kolom generated** supaya tidak bisa menyimpang dari `uraian`. Aplikasi merapikan spasi
  lebih dulu (`rapikanUraian`: `\p{Zs}` → spasi, spasi ganda → satu), dan CHECK menjamin hasilnya. Pencocokan K9 yang
  berwenang dilakukan di SQL.
- **`CASCADE` hanya pada `bulan → item`** (preseden 076 baris 89). K13 ditegakkan aplikasi di bawah kunci item.
- **Invarian:** setiap item punya tepat 12 baris bulan (`generate_series(1,12)` di transaksi pembuatan). Diuji di verify.

Berkas yang ikut diubah:
- `src/migrations/index.js`: MANIFEST.
- `safety.js`: `FILE_TABLES_SESUDAH_074` + `['sdl_sumda_rutin_item','body']`.
- `storage/tabel.js`: + `sdl_sumda_rutin_item: { prefix: 'sd-rt', column: 'body', segel: 'evidence' }`.
- `test/migrations.test.js`: uji 093, yaitu safety bersih, hanya CREATE `SDL_SUMDA_RUTIN_*`, rujukan hanya tabel rutin dan
  `sdl_users`, CASCADE tepat sekali, ada generated/UQ/payload check, serta uji negatif `ON UPDATE CASCADE` dan
  `ALTER TABLE sdl_sumda_pengadaan`.

Jangan menjalankan `--migrate` dengan nomor sementara di DB dev bersama. Bila rilis lain merge lebih dulu, nomor digeser.

### 5. Otorisasi, aturan, impor, ekspor

**Engine: bukan A, bukan B.** Modul memakai helper Subbagsumda `permit(pool).can/need` (`umum.js:94-100`) dengan
`PERMIT_SQL` (`umum.js:38-47`). Keputusan hak sepenuhnya diambil di SQL:

```sql
SELECT EXISTS(SELECT 1 FROM sdl_users u
  JOIN sdl_user_units uu ON uu.user_id=u.id AND uu.unit_key='subbagsumda'
  JOIN sdl_access_grants g ON g.user_id=u.id AND g.unit_key='subbagsumda'
       AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>now())
  JOIN sdl_roles r ON r.role_key=g.role_key AND r.is_active AND r.role_key<>'superadmin'
  JOIN sdl_role_permissions rp ON rp.role_key=g.role_key AND rp.permission_key=$2
 WHERE u.id::text=$1 AND u.is_active AND NOT u.must_change_password
   AND NOT EXISTS(SELECT 1 FROM sdl_user_roles sr WHERE sr.user_id=u.id AND sr.role_key='superadmin')) AS ok
```

Hak dan scope:
- Permission tetap `subbagsumda.pengadaan.read/.manage` (076). Manage: op/staf/Kasubbag. Read: op/staf/Kasubbag/Kabag
  (T3). Superadmin ditolak dua kali, oleh guard operasional dan oleh `PERMIT_SQL`.
- Scope = unit `subbagsumda`, tanpa klasifikasi. Hak diputus sebelum data dibaca. Semua filter dan agregat ada di
  `WHERE`/`GROUP BY` SQL, tidak di JS.
- Urutan per handler: `need` → id/query → body, sehingga 403 selalu mendahului 413.
- Unduh kontrak: `SELECT … WHERE id=$1 AND sha256 IS NOT NULL` → 404 tanpa GET objek.
- Tidak ada I/O object storage di dalam transaksi (R6C W2).

**Rumus (K6):** satu fragmen SQL `totalSql` (`LEFT JOIN LATERAL` dengan `array_agg`/`sum` rencana dan realisasi),
dipakai E2/E3/E4/E8. `sisa = pagu − total_rpd`, `melebihi = total_rpd > pagu`. Ringkasan dan ekspor dijalankan dalam
`REPEATABLE READ, READ ONLY` + `statement_timeout`.

**Konkurensi (K13/K14):**
- PATCH, PUT bulan, dan DELETE: `SELECT … FOR UPDATE` → cek version → 409 `version_conflict`.
- PUT bulan memakai `INSERT … ON CONFLICT (item_id,bulan) DO UPDATE` untuk 12 baris sekaligus.
- Hapus: `EXISTS(realisasi>0)` di bawah kunci → 409 `ada_realisasi`.
- Pembuatan item memegang `pg_advisory_xact_lock(hashtext('sdl_sumda_rutin'), tahun)` dengan batas ≤ 500 item per tahun.

**Impor (`rutin-impor.js`, pola `kendaraan-impor.js`):**
1. `need(M)` → query strict → `readSingleFile` (≤ 5 MB, .xlsx). Field multipart selain `koreksi` → 400.
2. `daftarSheet` + `bacaXlsx` berbagi satu `budget` inflate (anti zip-bomb), `maxBaris` 600. Sheet = `?sheet`, atau sheet
   pertama berawalan `RPD`, atau satu-satunya sheet. Selain itu 400 `sheet_tidak_ditemukan`.
3. Cari sel berawalan `I. BELANJA RUTIN`. Judul kolom = baris berikutnya yang memuat URAIAN dan PAGU. Kolom dipetakan
   **menurut teks judul**, bukan huruf kolom. Wajib ada uraian, pagu, dan 12 bulan.
4. Baris data dibaca sampai `SUBTOTAL`/`JUMLAH`/`TOTAL` **atau** sampai sel berawalan `II.`, sehingga tabel II tidak pernah
   dibaca. Baris tanpa uraian dilewati. Teks melewati `teks()`, jadi karakter kendali/bidi menjadi galat baris.
5. Tahun = `?tahun`, atau dari judul `/T\.?\s*A\.?\s*(\d{4})/`. Bila keduanya beda → peringatan.
6. Nilai:
   - Rupiah numerik harus bulat. Teks `^\d{1,3}(\.\d{3})*$` juga diterima. Bulan kosong = 0. Pagu kosong = galat.
   - Volume (K11): `^(\d{1,3}(?:\.\d{3})+)\s*(.*)$` dibaca sebagai ribuan, selain itu desimal; sisanya menjadi satuan.
   - Cek silang total RPD dan sisa pagu Excel → peringatan saja.
7. Tebak kategori: aturan berurutan `SEWA`, `ATK`, `MAKAN|TAHANAN`, `PEMELIHARAAN|PERAWATAN`, `BAHAN` (kata utuh). Bila tidak
   ada yang cocok → `null`, dan kategori wajib dikoreksi sebelum terapkan.
8. Klasifikasi di SQL (`uraian_norm = ANY($2)`, saat terapkan dengan `FOR UPDATE`): ganda di berkas → galat · `baru` ·
   `ubah` (diff per kolom) · `sama`.
9. Terapkan:
   - `sidik` beda → 409 `berkas_berubah`. `harap` dihitung ulang; bila beda → 409 `pratinjau_kedaluwarsa`.
   - `koreksi` strict, hanya untuk baris `baru`.
   - Item `ubah`: SET no kontrak/volume/satuan/pagu/nilai kontrak (K-R3) + `rencana=EXCLUDED.rencana`. **Kolom realisasi
     tidak pernah ada di daftar SET.**
   - Kategori, uraian, catatan, dan urut item lama tetap. Item yang tidak ada di berkas tidak dihapus.
10. Berkas Excel tidak disimpan; hanya `sidik` yang masuk audit.

**Ekspor (K17):**
- Kolom: NO; URAIAN; KATEGORI; NO KONTRAK; VOLUME; SATUAN; PAGU; NILAI KONTRAK; JAN…DES (rencana); TOTAL RPD; SISA PAGU;
  REALISASI JAN…DES; TOTAL REALISASI; PENYERAPAN %; lalu baris SUBTOTAL.
- `berkasCsv` kebal formula. Audit ditulis lebih dulu.
- Rupiah dikirim ke `sel()` sebagai **`BigInt`**, karena string `"-1500000"` akan diberi awalan `'` (T15).

**Audit:**
- `subject_type='subbagsumda.pengadaan.rutin'`.
- Event: `create`, `update`, `bulan`, `delete`, `impor`, `impor_create`, `impor_update`, `kontrak.add/.delete/.download`,
  `export`.
- Metadata hanya daftar putih `{tahun,kategori,version,jumlah,baru,ubah,sama}`: tanpa uraian dan tanpa rupiah.
- Respons 4xx tidak meninggalkan audit.

### 6. Berkas

**Express — baru:** `db/migrations/093_sumda_belanja_rutin.sql`, `src/modules/subbagsumda/rutin-nilai.js`,
`rutin-impor.js`, `pengadaan-rutin.js`, `test/sumda-rutin-nilai.test.js`, `test/sumda-rutin-hak.test.js`,
`verify/r5h50-sumda-belanja-rutin.js`, `security/scenarios/r5h50.js`. Fixture xlsx dibangun lewat `buildXlsx` di dalam
script, bukan berkas biner.

**Express — diubah:** `src/app.js` (import + mount), `src/migrations/index.js`, `safety.js`, `src/storage/tabel.js`,
`test/migrations.test.js`, `security/index.js` (`x29_r5h50_sumda_belanja_rutin_guard`).

**Express — tidak disentuh:** `pengadaan.js`, `umum.js`, `lampiran.js`, `csv.js`, `xlsx-baca.js`, `files.js`,
`pembersih.js`, seed, `security-test-express.sh`, harness, migrasi 001–092.

**Frontend** (DESIGN-BRIEF: wireframe 2–3 arah lebih dulu, screenshot 1440/390, kritik sendiri):
- **Baru `SumdaBelanjaRutinR5H50.tsx` + `SumdaR5H50.css`:**
  - Halaman RPD:
    - toolbar: tahun, kategori, cari, sakelar Rencana/Realisasi/Keduanya, Ekspor, Impor, Tambah;
    - tabel lebar dengan kolom No + Uraian sticky dan angka tabular;
    - subtotal di `<tfoot>`;
    - sisa negatif merah **bersama teks** "melebihi pagu";
    - dialog item: data, 12 bulan, PDF kontrak, hapus.
  - Dialog Impor: pilih berkas → pratinjau (ringkasan, kategori per baris baru, diff, peringatan) → Terapkan.
  - `BlokBelanjaRutin` untuk dashboard dengan penanganan galat sendiri (T6).
- **Diubah `SumdaPengadaanR5H36.tsx`** (label saja, K2):
  - subjudul "Belanja Modal Almatsus" + `<BlokBelanjaRutin/>` di dashboard;
  - "Registrasi paket Almatsus";
  - "← Kembali ke Paket Almatsus";
  - teks menyebut akun 532111.
- **Diubah `App.tsx`:**
  - deskripsi ruang Pengadaan dan `modules` + `'rutin'`; komentar usang `:78` dibereskan;
  - `paket` → "Paket Almatsus", `dokumen` → "Dokumen Paket", modul baru `rutin` "RPD Belanja Rutin";
  - sidebar `[['RINGKASAN',[]],['BELANJA MODAL ALMATSUS',['paket','dokumen']],['BELANJA RUTIN',['rutin']],['DUKUNGAN & LAPORAN',['rekap','arsip']]]`
    (tombol Dashboard hanya dirender di grup pertama, T7);
  - cabang render baru untuk `rutin`.

**Docs:** `API-CONTRACT.md` § R5H50, `DEVIATIONS.md` C30, `MIGRATION-PLAN.md`, `docs/R2D5-SECURITY-TESTS.md` (x29),
`docs/R6C-OBJECT-STORAGE-RUSTFS.md` (`sd-rt`), dan dokumen ini. Angka di CLAUDE.md menunggu persetujuan pemilik.

### 7. Pengujian

**`npm test`:**
- Uji migrasi 093 + registri (`storage.test.js`).
- `sumda-rutin-nilai.test.js`:
  - `tafsirVolume`: `18.540 M2`→18540, `2.191 PUCUK`→2191, `1.0 TAHUN`→1, `1.000 ORG`→1000, `2,5 OH`→2.5, galat untuk
    `-1`/`1e5`/`18.54.0`;
  - `rupiahSel`;
  - `tebakKategori` untuk 17 uraian acuan;
  - `rapikanUraian`;
  - deteksi tabel I berhenti di SUBTOTAL dan di `II.`.
- `sumda-rutin-hak.test.js`:
  - setiap rute memanggil `PERMIT_SQL` sebelum query data;
  - unduh 404 tanpa `store.ambil`;
  - HEAD → 405;
  - uji mutasi: `need(M)` dibuang dari terapkan → merah.

**`verify/r5h50-sumda-belanja-rutin.js`** (data `UJI-R5H50-`, tahun uji 2099):
- **A. Hak:** opsi per akun; Kabag GET 200, mutasi 403; Superadmin dan kaurmin 403.
- **B. Rute:**
  - `GET /pengadaan/rutin` → daftar, bukan `/:id`;
  - `/rutin/opsi`, `/ringkasan`, `/ekspor.csv`, `/impor/pratinjau` tidak tertangkap `/:id`;
  - `PATCH /pengadaan/rutin` dan `GET /rutin/x/y/z` → 404;
  - paket lama tetap 200.
- **C. CRUD dan validasi K3:** termasuk uraian ganda per tahun (beda huruf besar/kecil tetap ganda) dan tahun lain boleh.
- **D. Bulan dan rumus:** 11 entri, bulan ganda, atau bulan 13 → 400; Total RPD, sisa, subtotal berfilter, penyerapan;
  sisa negatif → `melebihiPagu`; invarian 12 baris.
- **E. K14:** version usang → 409.
- **F. K13:** realisasi 1 → 409; realisasi 0 → terhapus beserta bulannya.
- **G. Impor berkas acuan:**
  - fixture meniru susunan asli: judul tergabung A1:T1, tabel I A3:T3, kolom baris 4, data 5–21, SUBTOTAL 22, tabel II
    dari 24; volume sebagai **teks**;
  - 17 baris `baru`; tabel II diabaikan; tahun 2027;
  - volume dan tebakan kategori benar;
  - baris tanpa tebakan memblokir terapkan sampai dikoreksi.
- **H. Impor ulang (K9):** realisasi manual tetap byte-identik; pagu dan rencana berubah; item yang tidak ada di berkas
  tetap ada; berkas identik → semua `sama`.
- **I. Impor galat:** bukan zip, sheet tidak ada, tanpa tabel I, kolom bulan hilang, ganda di berkas, sidik/harap usang,
  koreksi asing, field ganda.
- **J. Kontrak PDF:** unggah/unduh byte-identik, ganti, hapus, non-PDF/terenkripsi/terlalu besar, HEAD 405.
- **K. Ekspor CSV:** BOM, kolom, subtotal, `=HYPERLINK` dinetralkan, sisa negatif tanpa `'`.
- **L. Ringkasan:** angka cocok dengan agregasi acuan; tahun default sesuai K-R2.
- **M. Audit:** setiap event tercatat; metadata hanya daftar putih; 4xx tanpa audit.
- **N. Mode s3:** objek `sd-rt/<uuid>`, tanpa `storage_key` di respons.
- **O. Regresi:** verify r5h36 (90/90) dan r6c lulus tanpa diubah.

**Skenario keamanan `x29_r5h50_sumda_belanja_rutin_guard`:**
- **Guard tanpa jejak** di E1–E14: anonim 401; 403 untuk Superadmin (termasuk demo), tanpa unit, grant unit lain/dicabut/
  kedaluwarsa, role nonaktif, `must_change_password`. Jumlah baris item, bulan, dan audit tidak berubah.
- **Matriks hak:** Kabag (read) → 403 semua mutasi dan pratinjau; 6 MB dari Kabag → **403, bukan 413**; manage tanpa read
  boleh membaca.
- **CSRF/Origin:** JSON dan multipart.
- **Strict:** field dan query asing, `__proto__`, kendali/bidi.
- **Impor berbahaya** (`xlsx-uji.js`): zip bom jujur/berbohong, terenkripsi, rels `../`, entity tak sah → `bukan_xlsx`;
  10.000 baris → 413; judul > 64 kolom → 400. Semuanya tanpa jejak.
- **Integritas impor:** `harap` usang → 409. Uji mutasi: realisasi ditambahkan ke SET → merah.
- **K13 + K14:** hapus item beralisasi → 409; balapan PUT bulan ‖ DELETE 20 putaran tidak pernah menghapus item yang punya
  realisasi.
- **Kontrak:** PDF palsu/polyglot/terenkripsi; nama berkas jahat; 404 tanpa GET objek; HEAD 405 tanpa audit; kunci
  evidence kosong → 503.
- **CSV:** `= + - @` dan padanan lebar penuh dinetralkan.
- **s3:** pemanggil tanpa hak tidak memicu GET objek; tidak ada kunci atau host di respons.
- **Regresi rute:** `/pengadaan/rutin` → daftar.
- Hasil yang diharapkan: **50/50**.

**Golden harness:** golden lama tidak berubah, karena tidak ada permission baru dan `pengadaan.js` tidak disentuh.
Pengadaan memang di luar `harness/registry.js` (T4). Bila pemilik ingin endpoint baru masuk harness, pendaftaran dan
perekaman adalah pekerjaan manusia; `compare` harus tetap sama dengan dasar sebelum rilis.

**Browser** (Edge HTTPS, 1440/390, akun op/Kasubbag/Kabag):
- menu;
- impor berkas acuan **asli**, koreksi kategori, terapkan;
- edit bulan, cek subtotal dan sisa merah;
- PDF kontrak, CSV dibuka di Excel;
- dashboard gabungan;
- Kabag hanya baca;
- tautan paket lama tetap jalan;
- **persetujuan UI pemilik**.

### 8. Urutan commit

| # | Commit | Gerbang |
|---|---|---|
| 0 | `docs(subbagsumda): R5H50 rencana + DEVIATIONS C30` | K-R1–K-R6 dijawab |
| 1 | `feat(subbagsumda): R5H50 migrasi 093 + registri sd-rt + test` | `npm test`; `--migrate` di DB sekali pakai |
| 2 | `feat(subbagsumda): R5H50 rutin-nilai + test` | `npm test` |
| 3 | `feat(subbagsumda): R5H50 router rutin (opsi, daftar, ringkasan, CRUD, bulan, kontrak, ekspor) + mount + test hak` | `node --check`; verify A–F, J–O |
| 4 | `feat(subbagsumda): R5H50 impor RPD pratinjau → terapkan` | verify G–I |
| 5 | `test(subbagsumda): R5H50 verify lengkap` | verify, r5h36, r6c lulus |
| 6 | `test(security): R5H50 skenario x29` | 50/50 + uji mutasi |
| 7 | `docs(subbagsumda): R5H50 API-CONTRACT, R2D5, MIGRATION-PLAN, R6C` | — |
| 8 | `feat(frontend): R5H50 menu Almatsus/Belanja Rutin, halaman RPD, blok dashboard` | wireframe disetujui; `npm run build`; screenshot |
| 9 | `docs(subbagsumda): R5H50 hasil /verifikasi` | /verifikasi, /review |

Runbook deploy:
1. `pg_dump -Fc`, lalu build.
2. `--migrate` dengan **"Izinkan migrasi 093"** (bersama 090–092 bila belum).
3. `server-check.sh post`, lalu smoke test.
4. Kasubbag mengimpor RPD 2027 asli lewat pratinjau.

### 9. Risiko dan keputusan pemilik

| # | Hal | Usulan |
|---|---|---|
| **K-R1** | Opsi rutin di `capabilities` atau endpoint baru | **`GET /rutin/opsi`**: kontrak lama tetap beku |
| **K-R2** | Tahun di dashboard: RPD yang diisi sekarang (Desember 2026) adalah **2027** | Tahun berjalan **bila punya data**; bila tidak, tahun **terbaru** yang punya data. Ada pilihan tahun |
| **K-R3** | Sel kosong saat impor ulang | No kontrak/volume/nilai kontrak kosong **tidak menghapus** nilai tersimpan. Bulan kosong = 0 dan **menimpa rencana** (Excel = sumber rencana). Pagu kosong = galat |
| **K-R4** | Volume berupa angka berformat, bukan teks | **Selesai (2026-12-10):** berkas acuan diperiksa; sel D berupa **teks** (`t="s"`, mis. `"18.540 M2"`). Tafsir teks K11 cukup dan `xlsx-baca.js` tidak diubah |
| **K-R5** | Urutan dan kategori saat impor | Item baru: `urut` = NO Excel. Item lama: urut dan kategori **tidak diubah** impor |
| **K-R6** | Batas | ≤ 500 item/tahun · rupiah < 10^15 · tahun 2000–2100 · `tahun` item tidak bisa diubah lewat PATCH · Excel impor tidak disimpan |

Risiko:
1. **R1, format xlsx acuan:** **terjawab 2026-12-10**:
   - sheet `RPD PENGADAAN 2027`;
   - judul `I. BELANJA RUTIN…` di A3 (tergabung A3:T3);
   - judul kolom satu baris di baris 4 (A–T, bulan `JAN`…`DES`, `MEI`, `AGS`);
   - data baris 5–21 tanpa subjudul; SUBTOTAL di baris 22 (tergabung A22:D22);
   - tabel II mulai A24;
   - NO, pagu, dan bulan numerik; volume teks; sel bulan item kosong (bukan 0).
2. **R2, salah impor massal tanpa undo:** pratinjau wajib, diff, sidik/harap, realisasi tidak pernah ditimpa, audit per item.
3. **R3, `lower()` bergantung collation** untuk huruf non-ASCII: data acuan ASCII kapital; verify C memakai satu uraian
   beraksen.
4. **R4, login dan otorisasi tidak tersentuh:** guard, `PERMIT_SQL`, dan permission tetap; 21 skenario inti + x15 + x29.

### 10. Temuan dari membaca kode (masuk C30)

| # | Temuan | Lokasi | Akibat |
|---|---|---|---|
| T1 | `GET /pengadaan/rutin` saat ini dijawab **404 `not_found`** atau 403, **bukan 400** seperti tertulis di atas | `pengadaan.js:361-363`, `umum.js:152-155` | Dikoreksi di kontrak |
| T2 | Mount spesifik lebih aman daripada menyisipkan rute sebelum `/:id`; wajib `notFound` di ujung | `app.js:149-175`, `pengadaan.js:386` | Bagian 0 |
| T3 | 076 memberi `read` juga ke op/staf; tabel Otorisasi di atas hanya menyebut Kasubbag/Kabag | `076:105-117` | Tanpa dampak; dikoreksi |
| T4 | Harness tidak memuat `/subbagsumda/pengadaan`; capabilities dijaga verify r5h36 dan x15 | `verify/r5h36:77-83` | K-R1 |
| T5 | `bacaXlsx` tidak membaca format angka | `xlsx-baca.js:124-144` | Tidak relevan, volume berupa teks (K-R4) |
| T6 | 404 non-JSON → `TidakTersedia` → menutup seluruh modul Pengadaan | `SumdaPengadaanR5H36.tsx:111,139` | Blok rutin menangani galatnya sendiri |
| T7 | Tombol Dashboard sidebar hanya dirender di grup pertama | `App.tsx:656` | Grup `RINGKASAN` kosong |
| T8 | Komentar "Pengadaan belum punya modul" usang | `App.tsx:78,82` | Diperbaiki |
| T9 | Unduh R5H36 menerima `HEAD`, sehingga audit unduh tertulis tanpa isi terkirim | `pengadaan.js:520-530` | Rilis terpisah; rutin memakai 405 |
| T10 | Uji 092 melarang `CASCADE`; 093 butuh tepat satu | `test/migrations.test.js:480` | Uji 093 khusus |
| T11 | Penjaga menolak substring `UPDATE ` termasuk di komentar | `safety.js:136` | Komentar ditulis hati-hati |
| T12 | Impor Sumda tidak menyimpan berkas dan hanya membuka entri tertentu | `kendaraan-impor.js:424-431` | Pola sama |
| T13 | Prefix `sd-rt` sah dan tidak bertabrakan | `tabel.js:54` | — |
| T14 | `pg` mengembalikan `numeric` sebagai string | `db.js` | Agregat dihitung di SQL |
| T15 | `sel()` CSV memberi awalan `'` pada string berawalan `-` | `csv.js:13,21-24` | Rupiah dikirim sebagai `BigInt` |

## Menyimpang dari rencana

Penyimpangan kecil, semuanya tidak mengubah keputusan K/K-R; dicatat juga di DEVIATIONS C30.

| # | Rencana | Kenyataan | Alasan |
|---|---|---|---|
| M1 | Router dan impor dua commit | Satu commit (20a8920) | Router memasang rute impor; terpisah, commit pertama tidak lulus test hak |
| M2 | Kode galat kolom judul | Tambahan `kolom_terlalu_banyak` (> 64 kolom judul) | Batas kerja pemindai judul; ditolak 400 sebelum membaca baris |
| M3 | `HEAD /:id/kontrak` → 405 | 405 hanya bila token CSRF terkirim; tanpa CSRF guard operasional menjawab 403 lebih dulu | Guard memperlakukan HEAD sebagai mutasi (perilaku lama, aman); keduanya tanpa audit |
| M4 | Verify memakai tahun 2099 | Tahun 2098 (manual), 2099 (impor), 2097 (sekali pakai) | Agar bagian manual dan impor tidak saling mengganggu; dibersihkan di awal dan akhir |
| M6 | Kolom kontrak di tabel | Kolom "PDF" (penanda ada berkas) di samping "No. kontrak" | Nama "Kontrak" rancu dengan nomor kontrak saat uji tampilan |
| M5 | Nama berkas `../a.pdf` ditolak | busboy memangkas path → tersimpan `a.pdf` (201) | `preservePath=false` di pengurai multipart bersama; hasilnya aman, diuji x29 |

