# R5H41 — Subbagbinfung: Dokumen Hukum

Status: **siap PR 2026-12-08: /review tanpa temuan wajib, D4–D6 diperbaiki, UI disetujui pemilik (dicoba langsung di Edge, termasuk membuka versi lama lewat Riwayat revisi); menunggu push/PR pemilik; D1–D3 menunggu keputusan** (lihat [Hasil review](#hasil-review-2026-12-08)) (lihat [Hasil verifikasi](#hasil-verifikasi-2026-12-08)). K1–K10
disetujui 2026-12-07; §10 R1–R11 disetujui pemilik 2026-12-08 ("oke lakukan /imple"). Worktree `D88/sdl-binfung`, branch
`feat/r5h41-binfung-dokumen-hukum`, bercabang dari `feat/r5h38b-perkasatfung-tabel` (R11) **sesudah main (R5H39 KGB, R5H40
Satyalancana) digabung ke sana**; tag `pre-r5h41` di titik cabang. Migrasi **084** (083 = R5H40, 079 dicadangkan R5H15).
Skenario keamanan **x20** (x19 = R5H40). DEVIATIONS **C21**. Belum di-push.

> **Sejak R5H43 (2026-12-08):** kode di dokumen ini dipindah ke cetakan bersama Dokumen Hukum dan Perpol. Nama berkas di
> bawah adalah nama saat R5H41: `dokumen-hukum.js` → `peraturan.js` (+ `dokumen-hukum.js` tinggal pengaturan),
> `dokumen-hukum-lampiran.js` / `pasangRuteLampiranDokumenHukum` → `peraturan-lampiran.js` / `pasangRuteLampiranPeraturan`,
> `test/binfung-dokumen-hukum-hak.test.js` → `test/binfung-peraturan-hak.test.js`, `BinfungDokumenHukumR5H41.tsx` →
> `BinfungPeraturan.tsx`. Perilaku tidak berubah. Lihat `docs/R5H43-BINFUNG-PERPOL.md`.

## Kebutuhan (kata pemilik)

> "selanjutnya, kita buat menu baru yaitu dokumen hukum, dimana isinya adalah judul, tentang, materi pokok peraturan,
> dan lampiran dokumennya"

Jawaban klarifikasi (2026-12-07):

1. Hak akses: **Subbagbinfung mengelola, semua membaca** — lalu, karena akun unit lain tidak bisa membuka ruang kerja
   Subbagbinfung, dipersempit: **"Hanya Binfung + Kabag dulu"**; akses unit lain menyusul.
2. Kolom: **"Cukup 4 kolom itu"** — judul, tentang, materi pokok, lampiran. Tanpa jenis peraturan, nomor/tahun terpisah,
   atau status berlaku (nomor/tahun ditulis di judul).
3. Lampiran: **beberapa berkas + versi** — bisa diganti lewat Edit, versi lama tetap tersimpan, ada Riwayat revisi (seperti
   Perkasatfung).
4. Materi pokok: **teks bebas, tanpa alur** — tidak ada status/pengesahan; hapus = disembunyikan (tetap tersimpan, ada
   riwayat). Tautan ke Perkasatfung di luar cakupan.

## Keputusan

| # | Hal | Keputusan | Sumber |
|---|---|---|---|
| K1 | Penempatan | Menu **Dokumen Hukum** di sidebar Subbagbinfung, tepat di bawah Perkasatfung. Alamat `/subbagbinfung/dokumen-hukum?id=<uuid>` (pola Perkasatfung/RouteR5H26). Lima menu Binfung lain tidak berubah | Pemilik (1) + usulan posisi |
| K2 | Hak | Permission baru **`subbagbinfung.dokumen_hukum.read`** dan **`subbagbinfung.dokumen_hukum.manage`**. `manage` → `br_op_subbagbinfung`, `br_staf_subbagbinfung`, `br_kasubbagbinfung`; `read` → `br_kasubbagbinfung`, `br_kabagrenmin`. `manage` juga memberi hak baca. Superadmin ditolak (guard operasional). Unit lain belum (menyusul, lihat Di luar cakupan) | Pemilik (1) |
| K3 | Data | **Judul** wajib, ≤ 300 karakter (mis. "Undang-Undang Nomor 2 Tahun 2002"). **Tentang** wajib, ≤ 500 karakter (mis. "Kepolisian Negara Republik Indonesia"). **Materi pokok peraturan** teks bebas multi-baris, opsional, ≤ 20.000 karakter (saran di form: satu pokok per baris). Tidak ada kolom lain; judul tidak dibuat unik (dua dokumen boleh berjudul sama) | Pemilik (2, 4); batas panjang & wajib/opsional = usulan |
| K4 | Lampiran | Beberapa berkas per dokumen; format **PDF dan Word (.docx)**, maks. **10 MB** per berkas, **10 berkas aktif / 30 total** (termasuk yang dihapus) per dokumen, **20 versi** per berkas. "Ganti" menambah versi baru; versi lama tidak pernah ditimpa/dihapus. Validasi isi berkas memakai pemeriksa R5H38 (`berkas-aman.js`: PDF tanpa bom dekompresi, Office tanpa makro/objek aktif/tautan eksternal), disegel dan disimpan lewat `src/storage/files.js` (DB atau RustFS) | Pemilik (3); format & batas = usulan mengikuti R5H38 |
| K5 | Tanpa alur | Tidak ada status, pengesahan, atau persetujuan: dokumen langsung tersimpan dan langsung terlihat oleh pembaca | Pemilik (4) |
| K6 | Hapus | **Hapus = disembunyikan** (soft: `dihapus_at/by` + alasan opsional), untuk dokumen maupun berkas. Hilang dari daftar, tetap tersimpan beserta semua versi berkasnya, terlihat lewat "Tampilkan yang dihapus" dan tercatat di riwayat. **Tidak ada hapus fisik** dan (rilis ini) tidak ada pulihkan | Pemilik (4); tanpa pulihkan = usulan |
| K7 | Riwayat | Setiap peristiwa (buat, ubah dengan nilai lama → baru, unggah/ganti/hapus berkas, hapus dokumen) dicatat di tabel `sdl_binfung_dokumen_hukum_riwayat` (hanya INSERT) + audit umum. Tombol **Riwayat revisi** di tabel menampilkan semua versi berkas dan catatan perubahan dokumen itu | Pemilik (3, 4) |
| K8 | Konkurensi | Semua mutasi dokumen memakai `version` (409 `version_conflict`). Kunci: dokumen `FOR UPDATE` lebih dulu, lalu berkas | Pola R5H38 |
| K9 | Tampilan | Pola R5H38b yang sudah disetujui pemilik: daftar berupa **tabel** (Judul · Tentang · Lampiran · Diubah · **Aksi**: Edit · Riwayat revisi · Hapus); **satu form** Tambah/Edit berisi keempat kolom sekaligus, termasuk bagian lampiran (pilih beberapa berkas, Ganti…, Hapus), dikirim saat Simpan. Klik judul membuka detail (judul, tentang, materi pokok utuh, daftar berkas dengan pratinjau PDF/unduh). Istilah "Hapus", bukan "Tarik" | Pemilik (permintaan R5H38b) |
| K10 | Daftar | Cari (judul, tentang, materi pokok; tidak mencari isi berkas) · urut terakhir diubah · paginasi server 10/25/50/100 | Usulan |

## Alur

```
Tambah Dokumen Hukum (judul, tentang, materi pokok, berkas…) ──► tersimpan, langsung terbaca
  ├─► Edit: ubah kolom, tambah berkas, Ganti… (versi baru), Hapus berkas (soft)
  ├─► Riwayat revisi: semua versi berkas + catatan perubahan
  └─► Hapus dokumen (soft) ──► hilang dari daftar; tetap ada lewat "Tampilkan yang dihapus"
```

Simpan form = POST/PATCH dokumen lalu operasi berkas satu per satu (pola R5H38b, tidak atomik; kegagalan per berkas
dilaporkan, yang berhasil tetap tersimpan).

## Backend yang melayani

Express saja (`apps/backend-express`). Sejak R6A Caddy meneruskan seluruh `/api/*` ke Express (`infra/Caddyfile`).
Modul baru `src/modules/subbagbinfung/dokumen-hukum.js` (+ `dokumen-hukum-lampiran.js`), dipasang di router Binfung di
samping Perkasatfung. Tidak ada kode Go.

## Endpoint baru

Semua di bawah `/api/v1/subbagbinfung/dokumen-hukum`, guard `AuthorizeOperational` (CSRF untuk non-GET).

| Metode | Jalur | Hak | Catatan |
|---|---|---|---|
| GET | `/capabilities` | login | `canRead`, `canManage`, batas K4, tipe berkas |
| GET | `/?q=&dihapus=1&page=&size=` | read | daftar + jumlah lampiran aktif |
| POST | `/` | manage | JSON `{judul, tentang, materiPokok?}` → 201 |
| GET | `/:id?dihapus=1` | read | detail + lampiran (versi terbaru); berkas yang dihapus hanya dengan `dihapus=1` |
| GET | `/:id/riwayat?page=&size=` | read | peristiwa K7 |
| PATCH | `/:id` | manage | parsial + `version` |
| POST | `/:id/hapus` | manage | `{alasan?, version}`; soft |
| POST | `/:id/lampiran` | manage | multipart satu berkas → 201 |
| POST | `/:id/lampiran/:lampId/versi` | manage | multipart, `catatan?` → versi baru |
| GET | `/:id/lampiran/:lampId/versi` | read | daftar versi |
| GET | `/:id/lampiran/:lampId/versi/:versi/berkas` | read | unduh (`Content-Disposition` aman) |
| POST | `/:id/lampiran/:lampId/hapus` | manage | `{alasan?}`; soft |

Dokumen yang sudah dihapus: semua mutasi → 409 `sudah_dihapus`. Batas berkas → 409 `batas_lampiran` / `batas_versi`
diputus **sebelum body dibaca** (pola S3 R5H38). Dicatat di `apps/backend-express/docs/API-CONTRACT.md`.

## Migrasi

`db/migrations/084_binfung_dokumen_hukum.sql` (berkas baru) + baris di `MANIFEST`; penjaga `npm test`.

- `sdl_binfung_dokumen_hukum`: `judul` VARCHAR(300) NOT NULL, `tentang` VARCHAR(500) NOT NULL, `materi_pokok` TEXT NULL
  (CHECK ≤ 20000), `dihapus_at/by/alasan` (CHECK berpasangan), `version`, kolom audit; indeks `(updated_at DESC) WHERE
  dihapus_at IS NULL`.
- `sdl_binfung_dokumen_hukum_lampiran`: `dokumen_id` FK RESTRICT, `dihapus_at/by/alasan`, kolom audit.
- `sdl_binfung_dokumen_hukum_lampiran_versi`: `lampiran_id` FK RESTRICT, `versi` 1..20 UNIQUE per lampiran, catatan,
  metadata + kolom berkas tersegel mengikuti `sdl_binfung_perkasatfung_lampiran_versi` (kompatibel R6C). Hanya INSERT.
- `sdl_binfung_dokumen_hukum_riwayat`: hanya INSERT.
- Tanpa `ON DELETE CASCADE`; tidak ada DELETE di kode.
- Seed permission K2 + grant role (pola 080), ditambah baris sama di `src/cli/seed-bagrenmin.js`.
- Tabel versi didaftarkan ke `src/storage/files.js` dan pembersih objek yatim (semua versi, termasuk yang dihapus,
  dihitung sebagai rujukan).
- Catatan urutan: 083 milik R5H40 belum di main; saat keduanya bergabung MANIFEST menjadi …082, 083, 084 (pola
  penggabungan 080/081/082 kemarin).

## Otorisasi

- **Bukan Engine A atau B.** `PERMIT_SQL` Binfung yang sudah ada (`modules/subbagbinfung/umum.js`): keanggotaan unit
  `subbagbinfung` + grant aktif + role aktif non-superadmin + permission, diputus **di SQL**. Kabagrenmin memegang
  keanggotaan keempat unit, jadi lolos untuk `read`.
- Satu unit pemilik, tanpa scope `own`/`assigned` dan tanpa klasifikasi: semua pemegang `read` melihat semua dokumen.
- Pemeriksaan "sudah dihapus" di bawah kunci `FOR UPDATE` pada setiap mutasi.
- Kepemilikan berantai: `lampId` ∈ `id`, `versi` ∈ `lampId`; rantai tak cocok = 404. Berkas diambil **setelah** query
  ber-RBAC mengembalikan baris; tanpa I/O object storage di dalam transaksi (R6C W2).
- Dampak golden: permission baru mengubah respons daftar permission/role → golden **direkam ulang oleh pemilik**.

## Frontend

- Halaman baru `BinfungDokumenHukumR5H41.tsx` (+ CSS), mengikuti `docs/DESIGN-BRIEF.md` dan pola R5H38b (K9).
- Komponen lampiran R5H38b (pilih berkas, baris berkas baru/lama, Ganti/Hapus, Riwayat revisi, baris versi) dipindah ke
  modul bersama agar dipakai kedua halaman tanpa salin-tempel — diputuskan di `/rencana`.
- `App.tsx`: modul `dokumen-hukum` di definisi unit Binfung + route; `SmartUnitDashboard` opsional (lihat Di luar
  cakupan).

## Rencana uji

- **`verify/r5h41-binfung-dokumen-hukum.js`**:
  - buat: judul/tentang wajib dan batas panjang → 400; materi pokok multi-baris tersimpan apa adanya, > 20.000 → 400;
    kunci asing di body → 400;
  - daftar: cari judul/tentang/materi pokok, paginasi, dokumen dihapus hanya dengan `dihapus=1`;
  - ubah parsial + riwayat nilai lama → baru; konflik `version` → 409;
  - berkas: PDF/DOCX unggah/unduh byte identik; JPG/DOCM/PDF palsu → 400; 11 MB → 409/413; berkas ke-11 aktif → 409
    sebelum body dibaca; ganti 3× → 3 versi, v1/v2 tetap terunduh identik; versi ke-21 → 409;
  - hapus berkas/dokumen → hilang dari tampilan utama, berkas tetap terunduh dengan `dihapus=1`; mutasi atas dokumen
    yang dihapus → 409; hapus dua kali → 409;
  - Kabagrenmin baca saja (mutasi 403); Superadmin 403; akun unit lain 403.
- **Suite keamanan `x20`** di `scripts/security-test-express.sh`: tanpa permission / unit lain ditolak di semua endpoint;
  mutasi tanpa CSRF; IDOR (`lampId`/`versi` milik dokumen lain); berkas berbahaya (polyglot, bom ObjStm, Office bermakro,
  tautan eksternal); nama berkas berbahaya di `Content-Disposition`; mode `s3` dengan RustFS sekali pakai.
- **Browser** (Edge, 1440 dan 390): op Binfung tambah dokumen + 2 berkas → edit + ganti → riwayat revisi → hapus →
  "Tampilkan yang dihapus"; Kabagrenmin baca saja; persetujuan UI pemilik.

## Di luar cakupan

- **Akses baca unit lain** (Urmin, Subbagren, Subbagsumda) dan menu di sidebar mereka — menyusul (pemilik: "Hanya Binfung
  + Kabag dulu"). Akan butuh predikat izin lintas unit atau menu bersama.
- Jenis peraturan, nomor/tahun terstruktur, status berlaku/dicabut, tanggal penetapan (pemilik: cukup 4 kolom).
- Tautan Dokumen Hukum ↔ field Rujukan Perkasatfung.
- Pencarian di dalam isi berkas (full-text PDF/Word), OCR.
- Pulihkan dokumen/berkas yang dihapus; hapus permanen.
- Alur persetujuan, pengesahan, TTD.
- Ekspor/laporan dan kartu dashboard Binfung.
- Format berkas selain PDF dan Word (JPG/PNG/Excel/PowerPoint).

## Rencana Implementasi

> **Keadaan sebenarnya (ditulis ulang saat review D6, 2026-12-08).** Rencana di bawah ditulis sebelum merge R5H39/R5H40
> ke branch ini. Tag `pre-r5h41` sudah memuat merge itu, jadi angka "MANIFEST berakhir 082", "x17 (37 skenario)", dan
> "target 38/38" sudah tidak berlaku: MANIFEST di branch ini `…081, 082, 083, 084`, x20 terdaftar sesudah x19, dan
> suite keamanan **41/41**. Teks rencana dibiarkan sebagai catatan keputusan.

Disusun 2026-12-07 (subagent `planner`). Branch `feat/r5h41-binfung-dokumen-hukum` dari `feat/r5h38b-perkasatfung-tabel`
(main + UI R5H38b, belum di-push); tag `pre-r5h41` di titik cabang. Di cabang ini MANIFEST berakhir `082` dan suite
keamanan x17 (37 skenario); R5H37 (078, x16), R5H39 (081, x18), R5H40 (083, x19) ada di branch lain, 079 dipesan R5H15.

### 1. Backend yang diubah

**Express saja.** `infra/Caddyfile:30–32` meneruskan seluruh `/api/*` ke `api-express:8080`; tidak ada route ke Go
(pensiun, tag `pre-pensiun-go`). Mount baru di `apps/backend-express/src/app.js` sesudah mount Perkasatfung (baris 124):
`v1.use('/subbagbinfung/dokumen-hukum', operational, createDokumenHukumRouter({ pool, config, files }))` — tidak
bertabrakan dengan `/subbagbinfung/registry` (`app.js:110`) atau `/subbagbinfung/perkasatfung`.

### 2. Dampak ke kontrak API

**Endpoint lama tidak berubah kodenya.** Hanya data `GET /admin/permissions` dan `GET /admin/roles` bertambah 2
permission + grant (§4). Endpoint baru dicatat di `apps/backend-express/docs/API-CONTRACT.md` § R5H41 (sesudah R5H38);
DEVIATIONS memakai **C21** (C19 = R5H39, C20 = R5H40 di branch lain).

Prefix `/api/v1/subbagbinfung/dokumen-hukum`, guard **O** (`AuthorizeOperational`; CSRF non-GET; Superadmin 403),
`no-store`, body strict → 400 `invalid_body`, query strict → 400 `invalid_input`, id non-UUID → 404, route literal
sebelum `/:id`. Hak: `R` = read **atau** manage, `M` = manage.

| Metode | Path | Hak | Body / respons ringkas | Galat khusus |
|---|---|---|---|---|
| GET | `/capabilities` | — | `{canRead,canManage,maksLampiran:10,maksLampiranTotal:30,maksVersi:20,maksUkuran:10485760,tipe:['pdf','docx'],maksJudul:300,maksTentang:500,maksMateri:20000}` | — |
| GET | `/?q=&dihapus=1&page=&size=` | R | `{items[{id,judul,tentang,jumlahLampiran,dihapus,dihapusAt,dihapusByName,dihapusAlasan,version,createdAt,createdByName,updatedAt,updatedByName}],total,page,size}`; `q` ≤ 100, ILIKE ter-escape di judul/tentang/materi; size ∈ {10,25,50,100}; urut `updated_at DESC, id`; tanpa `materiPokok` | 400 |
| POST | `/` | M | `{judul,tentang,materiPokok?}` → 201 `{item}` | 400 |
| GET | `/:id?dihapus=1` | R | `{item:{…, materiPokok}, lampiran[{id,dihapus,…,jumlahVersi,versiTerbaru:{versi,filename,tipe,size,catatan,uploadedAt,uploadedByName}}]}`; tanpa isi/`storage_key`/`sha256`; berkas dihapus hanya dengan `dihapus=1` (di WHERE); dokumen dihapus tetap 200 `dihapus:true` (R8) | 404 |
| GET | `/:id/riwayat?page=&size=` | R | `{items[{peristiwa,ringkasan,detail,lampiranId,oleh,pada}],total,page,size}` | 404 |
| PATCH | `/:id` | M | `{judul?,tentang?,materiPokok?,version}`; `materiPokok` null/'' = kosongkan; tanpa perubahan → 200 tanpa riwayat | 409 `version_conflict`, `sudah_dihapus` |
| POST | `/:id/hapus` | M | `{alasan?(≤500),version}` → `{ok:true}` (soft) | 409 `sudah_dihapus`, `version_conflict` |
| POST | `/:id/lampiran` | M | multipart `file` ≤ 10 MB + `catatan?` → 201 `{id,versi:1,tipe,sha256}` | 400 `invalid_file_type`/`one_file_required`/`invalid_body`; 413 `file_too_large`; 409 `batas_lampiran`/`sudah_dihapus` |
| POST | `/:id/lampiran/:lampId/versi` | M | multipart → 201 `{versi,tipe,sha256}` | sama + 409 `batas_versi` |
| GET | `/:id/lampiran/:lampId/versi` | R | `{items[{versi,filename,tipe,size,sha256,catatan,uploadedAt,uploadedByName}]}` | 404 |
| GET | `/:id/lampiran/:lampId/versi/:versi/berkas` | R | `:versi` = 1–20 atau `terbaru`; `application/octet-stream` + attachment + nosniff + CSP sandbox; audit `berkas.download` | 404; 503 `evidence_*`/`file_storage_unavailable` |
| POST | `/:id/lampiran/:lampId/hapus` | M | `{alasan?}` → `{ok:true}` | 409 `sudah_dihapus` |

Kode galat baru: `sudah_dihapus` (409); lainnya dipakai ulang dengan arti R5H38. Batas lampiran/versi diputus sebelum
body dibaca (11 MB ke dokumen penuh → 409, bukan 413). Audit `subject_type='subbagbinfung.dokumen_hukum'`, metadata
daftar putih `{versi,version,tipe}` (judul/tentang/materi/catatan tidak masuk audit). Mode s3: objek `bf-dh/`.

### 3. Rollback

**Realistis = image Express sebelumnya (`pre-r5h41`)**, aman tanpa restore: `verify()` hanya memeriksa berkas di
MANIFEST image (`src/migrations/index.js:234–245`), 084 murni aditif, frontend lama tanpa menu, path baru jatuh ke 404
teks (`http/middleware.js:47–49`) yang dibaca frontend baru sebagai `TidakTersedia` ("Modul … tidak tersedia", tanpa
crash). Data tetap; objek `bf-dh/` tidak dikenal pembersih lama sehingga tidak disentuh. `pg_dump -Fc` sebelum `--migrate`.

**Rollback ke Go tidak lagi mungkin**: Caddy tanpa route Go; aturan kontrak 6 melarang dua backend. Bila `pre-pensiun-go`
dijalankan: path ini 404 teks (akibat frontend sama), tabel baru tidak dibaca, 2 permission tampil tanpa endpoint, 084
aman ditinggal.

### 4. Migrasi `db/migrations/084_binfung_dokumen_hukum.sql`

**Lompatan 082 → 084 dan 084 sebelum 083 sah**: `load()` (`index.js:149–159`) hanya menuntut daftar berkas terurut =
MANIFEST; test tidak menuntut nomor berurutan (preseden 077→080, 080→082); `run()` memeriksa ledger per berkas, jadi 083
yang datang belakangan tetap diterapkan; 083 (Sumda) dan 084 (Binfung) independen. Merge dengan R5H40: konflik tekstual
kecil di MANIFEST, `security/index.js`, `safety.js` → `…078, 080, 081, 082, 083, 084`.

DDL (pola 080; tanpa ALTER, tanpa ON-UPDATE, tanpa `ON DELETE CASCADE`; deskripsi permission tanpa kata "update" karena
`safety.js:98`):

- **`sdl_binfung_dokumen_hukum`**: `id UUID` PK; `judul VARCHAR(300) NOT NULL CHECK (length(btrim) BETWEEN 3 AND 300)`;
  `tentang VARCHAR(500) NOT NULL CHECK (3..500)` (min 3 = R5); `materi_pokok TEXT NULL CHECK (NULL OR char_length
  BETWEEN 1 AND 20000)`; `dihapus_at`, `dihapus_by` FK RESTRICT, `dihapus_alasan VARCHAR(500) NOT NULL DEFAULT ''`, CHECK
  berpasangan; `created_by/updated_by`, `version ≥ 1`, `created_at/updated_at`; indeks parsial `(updated_at DESC, id) WHERE
  dihapus_at IS NULL` + indeks penuh untuk `dihapus=1`.
- **`…_lampiran`**: `dokumen_id` FK RESTRICT, `created_by/at`, `dihapus_at/by/alasan` + CHECK; indeks `(dokumen_id,
  created_at)` dan parsial aktif.
- **`…_lampiran_versi`**: `lampiran_id` FK RESTRICT; `versi SMALLINT 1..20`, `UNIQUE (lampiran_id, versi)`; `catatan
  VARCHAR(500) DEFAULT ''`, `filename VARCHAR(160)`, `tipe CHECK IN ('pdf','docx')`, `size_bytes 1..10485760`, `sha256
  CHAR(64)`, `body BYTEA` (CHECK envelope `SDL1`), `storage_key TEXT`, `payload_check (body IS NULL) <> (storage_key IS
  NULL)`, UNIQUE parsial `storage_key`; `uploaded_by/at`. Hanya INSERT.
- **`…_riwayat`**: `id BIGINT IDENTITY`; `dokumen_id` FK **RESTRICT** (080 memakai CASCADE karena hapus Konsep; di sini
  tidak ada hapus fisik); `lampiran_id` NULL RESTRICT; `peristiwa IN ('buat','ubah','hapus','lamp_tambah','lamp_versi',
  'lamp_hapus')`, `ringkasan VARCHAR(300)`, `detail JSONB` object, `oleh`, `pada`; indeks `(dokumen_id, id)`. Hanya INSERT.

Seed (pola `080:109–130`, `ON CONFLICT DO NOTHING`, JOIN `sdl_roles`): `subbagbinfung.dokumen_hukum.read`,
`subbagbinfung.dokumen_hukum.manage`; grant `br_op_subbagbinfung`, `br_staf_subbagbinfung`, `br_kasubbagbinfung` →
read+manage, `br_kabagrenmin` → read (7 baris, R4). Baris sama di `src/cli/seed-bagrenmin.js:64–67` (seed menuntut
permission ada di katalog, `:196–204`). Kabag lolos PERMIT Binfung lewat `KABAG_UNITS` (`:70`).

Penjaga & registri berkas: MANIFEST + `'sql/084_binfung_dokumen_hukum.sql'`; `safety.js` `FILE_TABLES_SESUDAH_074` +
`['sdl_binfung_dokumen_hukum_lampiran_versi','body']` di akhir; `src/storage/tabel.js` + `{ prefix: 'bf-dh', column:
'body', segel: 'evidence' }` di akhir (`test/storage.test.js:39` menuntut urutan sama; `bf-dh` cocok pola `tabel.js:42`
dan regex x10 `r6c.js:31`). `pembersih.js`/`files.js` tidak diubah (iterasi `FILE_TABLES`; baris versi tak pernah
dihapus → selalu dirujuk). `verify/r6c-object-storage.js:882` otomatis ikut. `test/migrations.test.js` + uji "R5H41 084":
pernyataan hanya CREATE TABLE/INDEX `SDL_BINFUNG_DOKUMEN_HUKUM*` + INSERT permission/role_permission; ada payload_check
dan storage_key_uq; tanpa CASCADE; tidak menyebut tabel Perkasatfung.

### 5. Otorisasi, konkurensi, berkas

**Bukan Engine A atau B.** `PERMIT_SQL` Binfung (`src/modules/subbagbinfung/umum.js:20–29`), seluruhnya di SQL:
keanggotaan unit `subbagbinfung`, grant aktif tak kedaluwarsa, role aktif non-superadmin, `permission_key`, akun aktif
dan `NOT must_change_password`. Tanpa scope/klasifikasi/visibilitas per baris (scope `assigned` op/staf sengaja diabaikan).

**Penyaringan berlapis di SQL**: `need()`/`needRead()` sebelum data dibaca, lalu predikat sama **diulang di `WHERE`**
daftar, detail, daftar versi, dan unduh: `AND ${permitPredikat('$a', "ANY($b::text[])")}` dengan `$b = [P.read,
P.manage]` (sah tanpa mengubah `umum.js`, T5). Tanpa penyaringan di JS. Unduh: tak ada baris → 404 tanpa GET ke RustFS;
isi diambil `bukaPdfDari` (`subbagsumda/lampiran.js:80`) setelah baris lolos.

**Kunci & rantai** (dalam `withTransaction`): (1) dokumen `FOR UPDATE` → 404 / 409 `sudah_dihapus` / 409
`version_conflict`; (2) lampiran `l.id=$lamp AND l.dokumen_id=$id FOR UPDATE OF l` (rantai salah → 404); versi selalu via
`v.lampiran_id=l.id AND l.dokumen_id=$id`; (3) hitung aktif/total atau `max(versi)` di bawah kunci, INSERT; UNIQUE versi
jaring terakhir → `version_conflict`; (4) `version+1, updated_at/by` dokumen pada setiap mutasi termasuk berkas (R3),
riwayat, audit. Hapus dokumen: `UPDATE … WHERE id AND version AND dihapus_at IS NULL`, `rowCount=0` → 409.

**Unggah** (pola `perkasatfung-lampiran.js:142–206`, R6C W2): `need(M)` sebelum body (403 mendahului 413) → `praCek` di
luar transaksi (ada, tidak dihapus, rantai, 10/30, `max(versi)<20`; 404/409 sebelum body) → `bacaBerkas`
(`readSingleFile` 10 MB + 64 KB, nama `/^[\p{L}\p{N} ._()\-,]{1,150}\.(pdf|docx)$/iu`, tipe dari **isi** lewat
`tipeBerkasDariIsi`: PDF magic + `%%EOF` + `pdfAmanDimuat` + tidak terenkripsi + ≥ 1 halaman; DOCX ZIP +
`word/document.xml` + `officeAman`; selain pdf/docx → 400; `sealEvidence`, kunci tak sah → 503) →
`simpanLampiran(store, …, s => withTransaction(...))` (objek di luar transaksi, `s.batalkan()` bila gagal).

### 6. Berkas yang dibuat/diubah (tidak ada Go)

| Path | Buat/Ubah | Isi |
|---|---|---|
| `db/migrations/084_binfung_dokumen_hukum.sql` | buat | §4 |
| `apps/backend-express/src/migrations/index.js` | ubah | MANIFEST 084 |
| `apps/backend-express/src/migrations/safety.js` | ubah | `FILE_TABLES_SESUDAH_074` + 1 |
| `apps/backend-express/src/storage/tabel.js` | ubah | `bf-dh` |
| `apps/backend-express/src/cli/seed-bagrenmin.js` | ubah | 2 permission × 4 role |
| `apps/backend-express/src/http/payload.js` | ubah | `BODY_LIMITS.BINFUNG_DOKUMEN: 131072` (T3/R7) |
| `apps/backend-express/src/modules/subbagbinfung/berkas-aman.js` | ubah | **pindah murni** `tipeDariIsi` + `INTI_OFFICE` dari `perkasatfung-lampiran.js:43–66` → `tipeBerkasDariIsi(blob, ext)` (R1) |
| `apps/backend-express/src/modules/subbagbinfung/perkasatfung-lampiran.js` | ubah | hanya impor; perilaku tetap |
| `apps/backend-express/src/modules/subbagbinfung/dokumen-hukum.js` | buat | `P`, batas, `makeHandle({…_versi_uq: 'version_conflict'})`, `kunciDok`, `riwayat`, `audit`, router (capabilities, daftar, buat, detail, riwayat, ubah, hapus) |
| `apps/backend-express/src/modules/subbagbinfung/dokumen-hukum-lampiran.js` | buat | `praCek`, `bacaBerkas` (pdf/docx), `kunciLampiran`, 5 rute lampiran |
| `apps/backend-express/src/app.js` | ubah | impor + mount |
| `apps/backend-express/test/migrations.test.js` | ubah | uji "R5H41 084" |
| `apps/backend-express/verify/r5h41-binfung-dokumen-hukum.js` | buat | §7.1 |
| `apps/backend-express/security/scenarios/r5h41.js` | buat | §7.2 |
| `apps/backend-express/security/index.js` | ubah | `['x20_r5h41_binfung_dokumen_hukum_guard', …]` sesudah x17 |
| `apps/frontend/src/BinfungBersama.tsx` | buat | komponen lampiran bersama (R2) |
| `apps/frontend/src/BinfungPerkasatfungR5H38.tsx` | ubah | impor dari `BinfungBersama.tsx`; perilaku tetap |
| `apps/frontend/src/BinfungDokumenHukumR5H41.tsx` (+ CSS bila perlu) | buat | tabel (Judul · Tentang · Lampiran · Diubah · Aksi: Edit · Riwayat revisi · Hapus), "Tampilkan yang dihapus", satu form Tambah/Edit, detail (materi utuh, pratinjau PDF via `LampiranPreviewR5F15`, DOCX unduh), dialog Riwayat revisi; `docs/DESIGN-BRIEF.md` |
| `apps/frontend/src/App.tsx` | ubah | modul `dokumen-hukum` sesudah Perkasatfung (baris 199) + cabang render (~675); `RouteR5H26.ts` tetap |
| `apps/backend-express/docs/API-CONTRACT.md`, `DEVIATIONS.md` (C21), `MIGRATION-PLAN.md`, `docs/R6C-OBJECT-STORAGE-RUSTFS.md`, dokumen ini | ubah | |

**Tidak diubah:** `SmartUnitDashboard.tsx`, `umum.js`, `files.js`, `pembersih.js`, `perkasatfung.js`, Caddyfile, compose,
`scripts/security-test-express.sh`. Angka CLAUDE.md hanya saat merge, dengan persetujuan pemilik.

**`BinfungBersama.tsx`** (preseden `SumdaBersama.tsx`): helper `TIPE`, `labelTipe`, `acceptTipe`, `extCocok`, `ukuran`,
`waktu`, `panjang`, `namaAman`, `usePagerServer`, `UKURAN`; komponen `Field`, `Kaki`, `PilihBerkas`, `BarisBerkasBaru`
(+ `BerkasBaru`, `keBerkasBaru`), `BarisVersi` (+ `Versi`, `Pratinjau`, `bisaPratinjau`), `DaftarPeristiwa` (prop
`labelField`; + `nilai`, `istilah`), `TarikDialog` (prop `kodeMuatUlang`). Kelas `sdl-r5h38__*` dipertahankan. Tetap milik
Perkasatfung: `FormTahap`, `TabelTahapan`, `RiwayatRevisi`, `SahkanDialog`, `StatusPerkasatfung`, `urutLampiran`.

### 7. Pengujian

**7.1 `verify/r5h41-binfung-dokumen-hukum.js`** (pola r5h38; aktor op, staf, kasubbag Binfung, kabagrenmin,
kasubbagsumda, superadmin; data `UJI-R5H41-`, dibersihkan riwayat → versi → lampiran → dokumen):

1. Capabilities per akun; Kabag `canRead` saja + mutasi 403; Superadmin dan kasubbagsumda 403.
2. Buat: kosong/301/501 → 400; materi multi-baris byte-identik; 20.000 karakter (termasuk 3-byte) diterima, 20.001 → 400;
   karakter kendali/U+202E → 400; kunci asing/`__proto__` → 400.
3. Daftar: `q` di judul/tentang/materi; `%`/`_` ter-escape; paginasi, size 7 → 400; urutan; dihapus hanya `dihapus=1`;
   `jumlahLampiran` aktif saja.
4. PATCH parsial + riwayat lama → baru; tanpa perubahan tanpa riwayat; version usang → 409.
5. Berkas: PDF/DOCX byte-identik; JPG, DOCX bermakro, PDF palsu, `.pdf.exe` → 400; 11 MB → 413; aktif ke-11 dan total
   ke-31 → 409 sebelum body; ganti 3× → v1..v4 tetap identik; versi ke-21 → 409; catatan tersimpan; field lain → 400.
6. Hapus berkas/dokumen: hilang dari tampilan utama, muncul dengan `dihapus=1`, tetap terunduh; mutasi atas dokumen
   dihapus → 409 `sudah_dihapus` tanpa perubahan DB; hapus dua kali → 409.
7. IDOR `lampId`/`versi` dokumen lain → 404.
8. Balapan hapus ‖ unggah versi (20 putaran) + invarian: tak ada versi dengan `uploaded_at` > `dihapus_at`.
9. Audit daftar putih; unduhan diaudit; 4xx tanpa audit.
10. Regresi Perkasatfung sesudah pemindahan `tipeBerkasDariIsi`.

**7.2 Skenario `x20_r5h41_binfung_dokumen_hukum_guard`** (`security/scenarios/r5h41.js`; role/akun/bucket
`sdl-sec-r5h41` dibuat sendiri): anonim 401; Superadmin 403; grant unit lain / tanpa keanggotaan / dicabut / kedaluwarsa,
role nonaktif, `must_change_password` → 403 di 12 endpoint; matriks read/manage; 403 sebelum 413; 409 batas sebelum 413;
CSRF/Origin JSON + multipart; bentuk strict; IDOR; berkas berbahaya (polyglot, bom ObjStm 80 MB, Office makro/OLE/
externalLinks/template jarak jauh, JPG); nama berbahaya di `Content-Disposition`; kunci evidence kosong → 503; mode s3
(`bf-dh/<uuid>`, tanpa GET objek untuk yang tak berhak, tanpa bocor storage_key/bucket/host, versi dihapus selamat dari
`sapuSekali` +25 jam); tanpa jejak sesudah penolakan. Uji mutasi manual (cabut `permitPredikat` di WHERE unduh, cabut
`praCek`, longgarkan tipe ke JPG) harus memerahkan x20. Target **38/38** di branch ini, 41/41 sesudah R5H37/39/40 bergabung.

**7.3 Regresi, harness, browser**: `npm test`, `node --check`; verify r5h38, r5h28–r5h36, r6c tetap hijau; suite
keamanan; `npm run build`. **Golden**: permission baru mengubah varian `superadmin` kasus **n:127** (`GET
/admin/permissions`) dan **n:128** (`GET /admin/roles`) (`harness/registry.js:355–359`) → direkam ulang **pemilik**
(bersama rekam ulang R5H38 bila belum). Path baru tidak masuk registry harness (pola R5H36/R5H38). Browser Edge 1440/390:
op Binfung tambah + 2 berkas → Edit + Ganti… → Riwayat revisi → Hapus berkas/dokumen → "Tampilkan yang dihapus"; Kabag
baca saja; **Perkasatfung diperiksa ulang** (komponen dipindah); persetujuan UI pemilik.

### 8. Temuan dari membaca kode

| # | Temuan | Lokasi | Akibat |
|---|---|---|---|
| T1 | Runner/test tidak menuntut nomor berurutan; `verify()` abaikan ledger di luar MANIFEST | `migrations/index.js:149–159, 234–245` | 082 → 084 sah; 084 sebelum 083 aman |
| T2 | `tipeDariIsi`/`bacaBerkas` privat di Perkasatfung (impor melingkar `MAKS_BERKAS`) | `perkasatfung-lampiran.js:14–19, 46–83` | → R1 |
| T3 | `BODY_LIMITS.SUMDA` 32 KB < materi 20.000 karakter UTF-8 (±80 KB) | `http/payload.js:113` | → konstanta 128 KB (R7) |
| T4 | Jalur baca Perkasatfung cek hak lewat query terpisah; `permitPredikat` hanya di WHERE sahkan | `perkasatfung.js:195–198, 229–231, 380`; `perkasatfung-lampiran.js:211–240` | R5H41 ulang predikat di WHERE (R9) |
| T5 | `permitPredikat` menyisipkan parameter permission tekstual | `umum.js:38` | `ANY($n::text[])` = read atau manage tanpa ubah `umum.js` |
| T6 | Penjaga menolak `UPDATE `, `DELETE FROM`, ALTER di luar daftar tinjau | `safety.js:98–155` | 084 hanya CREATE/INSERT |
| T7 | Registri berkas harus sama urutan dengan safety; pola prefix | `storage.test.js:39–43`, `tabel.js:42` | `bf-dh` di akhir keduanya |
| T8 | Pembersih iterasi `FILE_TABLES` | `pembersih.js:39–61` | Tak perlu diubah |
| T9 | Riwayat 080 pakai CASCADE | `080:98` | 084 RESTRICT; pembersih uji hapus riwayat dulu |
| T10 | Komponen lampiran R5H38b privat + teks khusus Perkasatfung | `BinfungPerkasatfungR5H38.tsx:341, 349, 665` | Diparameterkan (R2) |
| T11 | `detail` riwayat simpan lama/baru utuh | `perkasatfung.js:329, 337` | Perubahan materi bisa ±80 KB per baris → R6 |
| T12 | Riwayat revisi R5H38b panggil versi per lampiran | `BinfungPerkasatfungR5H38.tsx:728–730` | ≤ 30 panggilan paralel |
| T13 | Path tak dikenal → teks 404 | `middleware.js:47–49`; `SumdaBersama.tsx:41` | Rollback tanpa crash UI |
| T14 | Seed menuntut permission ada di katalog | `seed-bagrenmin.js:190–204` | 084 sebelum seed (urutan baku) |
| T15 | Daftar tanpa `materiPokok` | §2 | Form Edit memuat `GET /:id` dulu |
| T16 | Urutan skenario = array eksplisit | `security/index.js:53–97` | x20 sesudah x17 di sini |

### 9. Urutan kerja

| # | Commit | Gerbang |
|---|---|---|
| 0 | `docs(r5h41): rencana implementasi` + tag `pre-r5h41` | Pemilik setuju §10 |
| 1 | `feat(db): migrasi 084 dokumen hukum, registri berkas bf-dh, seed permission` | `npm test`; `--migrate` di DB sekali pakai |
| 2 | `refactor(subbagbinfung): tipeBerkasDariIsi ke berkas-aman.js tanpa perubahan perilaku` | x17 + verify r5h38 hijau; uji mutasi S1/S2 tetap merah bila dicabut |
| 3 | `feat(subbagbinfung): dokumen hukum (capabilities, daftar, buat, detail, ubah, hapus, riwayat)` + BODY_LIMITS + mount | `node --check`; verify 1–4, 6, 9 |
| 4 | `feat(subbagbinfung): lampiran PDF/DOCX berversi dokumen hukum` | verify 5–8, 10; verify r5h28–r5h38 + r6c |
| 5 | `test(subbagbinfung): verify r5h41 lengkap` | lulus penuh |
| 6 | `test(security): skenario x20 dokumen hukum` | 38/38; uji mutasi dicatat |
| 7 | `refactor(frontend): komponen lampiran Binfung ke BinfungBersama.tsx` | build; Perkasatfung dicek browser |
| 8 | `feat(frontend): menu Dokumen Hukum Subbagbinfung (R5H41)` | build; screenshot 1440/390; persetujuan UI |
| 9 | `docs(r5h41): kontrak API, DEVIATIONS C21, rencana migrasi, R6C` | `/verifikasi`, `/review` bersih |
| — | (pemilik) golden 127/128, angka CLAUDE.md, push/PR sesudah R5H38b, deploy | — |

Runbook deploy: `pg_dump -Fc` → build image (stage verify) → `--migrate` → ganti container → `scripts/server-check.sh
post` → smoke login → Kasubbagbinfung membuat satu Dokumen Hukum nyata dengan PDF, Kabag membukanya.

### 10. Risiko dan keputusan yang perlu disetujui pemilik

Risiko: (1) login/otorisasi tidak disentuh, hanya permission + grant baru — dibuktikan 21 skenario inti + x20 + smoke;
(2) pemindahan `tipeBerkasDariIsi` dan komponen frontend menyentuh Perkasatfung di produksi — pindah murni, x17/verify
r5h38, cek browser; (3) simpan form tidak atomik (pola R5H38b); (4) branch bertumpuk di R5H38b → PR menunggu R5H38b;
(5) konflik tekstual saat merge dengan R5H37/39/40; (6) golden 127/128 direkam ulang pemilik.

| # | Hal | Rekomendasi | Alternatif |
|---|---|---|---|
| R1 | Logika lampiran backend | **Rute ditulis terpisah** (`dokumen-hukum-lampiran.js`); hanya pemeriksa isi berkas yang **dipindah murni** ke `berkas-aman.js` (`tipeBerkasDariIsi`), sehingga kode paling rawan tetap satu sumber dan rute/SQL Perkasatfung tidak disentuh | (a) Generalisasi penuh — risiko regresi terbesar. (b) Salin `tipeDariIsi` — pengerasan berikutnya bisa lupa di salah satunya |
| R2 | Komponen lampiran frontend | Pindah ke `BinfungBersama.tsx` (biaya kecil karena R5H38b belum rilis) | Salin ke halaman baru |
| R3 | Mutasi berkas menaikkan `version` + `updated_at/by` dokumen | **Ya** (kolom Diubah dan urutan ikut perubahan berkas) | Tidak |
| R4 | Grant | 7 baris: op/staf juga `read` (pola 080, hak efektif sama) | 5 baris persis K2 |
| R5 | Panjang minimum judul/tentang | 3 karakter (pola 080) | 1 karakter |
| R6 | Riwayat perubahan materi pokok | Simpan lama → baru **utuh**, UI terlipat | Ringkasan saja ("Materi pokok diubah, N → M karakter") |
| R7 | Batas body JSON | `BODY_LIMITS.BINFUNG_DOKUMEN = 131072` | Batas materi per byte |
| R8 | Dokumen dihapus | `GET /:id` tetap 200 `dihapus:true`; `dihapus=1` di daftar = aktif + dihapus; mutasi 409 | Detail 404 tanpa `dihapus=1` |
| R9 | Penyaringan baca | Hak diulang di WHERE daftar/detail/versi/unduh; Perkasatfung disamakan di rilis terpisah | Ikuti Perkasatfung persis |
| R10 | Cakupan layar | Kartu dashboard Binfung dan deskripsi unit `App.tsx:197` tidak diubah | Tambah kartu (pastikan Kabag tak 403) |
| R11 | Dasar branch | Bertumpuk di `feat/r5h38b-perkasatfung-tabel`; R5H38b di-PR lebih dulu | Dari `main`, komponen disalin |

## Hasil implementasi (2026-12-08)

Commit di atas `pre-r5h41` (urutan §9): `docs(r5h41)` rencana → `feat(db)` 084 + registri `bf-dh` + seed → `refactor`
`tipeBerkasDariIsi` → `feat(subbagbinfung)` rute dokumen + berkas → `test` verify r5h41 → `test(security)` x20 → `refactor(frontend)`
`BinfungBersama.tsx` → `feat(frontend)` menu Dokumen Hukum → `docs(r5h41)` kontrak/C21/rencana migrasi/R6C.

**Menyimpang dari rencana** (kecil, tanpa beda perilaku yang disetujui):

1. **Langkah 3 dan 4 satu commit.** Router dokumen memasang rute berkas, jadi keduanya dipisah tidak bisa dijalankan sendiri.
2. **Rute berkas tanpa impor melingkar.** `dokumen-hukum-lampiran.js` menerima `P`, batas, `kunciDok`, `segarkan`, `riwayat`,
   `audit`, `hakBaca` lewat parameter (`pasangRuteLampiranDokumenHukum(router, {...})`), bukan impor balik seperti Perkasatfung.
3. **Kolom daftar "Berkas" berisi jumlah**, bukan nama berkas: endpoint daftar hanya membawa `jumlahLampiran` (§2). Nama dan
   versi berkas tampil di detail, form Edit, dan Riwayat revisi.
4. **`DaftarPeristiwa` mendapat prop opsional `lipat`** (R6 "UI terlipat"): nilai lama → baru materi pokok tampil di
   `<details>`. Perkasatfung tidak memakainya, tampilannya tetap.
5. **Belum diuji di database/browser** — lihat di bawah. `npm test` (37/37, termasuk "R5H41 084"), `node --check` semua berkas
   Express yang berubah, dan `tsc --noEmit` frontend sudah lulus.

**Masih harus dijalankan lewat /verifikasi** (butuh Docker Desktop hidup):

- `--migrate` 084 di DB sekali pakai, lalu di DB dev (izin pemilik; stack dev dipakai bersama sesi lain).
- `verify/r5h41-binfung-dokumen-hukum.js` (§7.1, termasuk regresi Perkasatfung bagian 10) + verify r5h38, r5h28–r5h36, r6c.
- `bash scripts/security-test-express.sh` → target **41/41** (x1–x19 + 21 inti + x20); uji mutasi manual §7.2 (cabut
  `hakBaca` di WHERE unduh, cabut `praCek`, longgarkan tipe ke JPG) harus memerahkan x20.
- `npm run build` frontend; browser Edge 1440/390: tambah dokumen + 2 berkas → Edit + Ganti… → Riwayat revisi → Hapus berkas/
  dokumen → "Tampilkan yang dihapus"; Kabag baca saja; **Perkasatfung dicek ulang** (komponen dipindah); persetujuan UI pemilik.
- Pemilik: golden 127/128, angka CLAUDE.md (tabel 141 → 145; migrasi 82 → 83 berkas, rentang sampai `084_*.sql`; suite 40/40 → 41/41, x1–x19 → x1–x20; "20 tabel berkas" → 23), push/PR sesudah R5H38b.

## Hasil verifikasi (2026-12-08)

| Gerbang | Hasil | Catatan |
|---|---|---|
| `npm test` (penjaga migrasi) | 40/40 lulus | termasuk "R5H41 084" dan 3 test baru hak baca berkas (M1); juga stage `verify` saat build image |
| `npm run build` frontend | lulus | hanya peringatan ukuran chunk (sudah ada sebelumnya) |
| `npm run verify` | lulus | paritas email 16/16 |
| `bash scripts/security-test-express.sh` | **41/41** | x20 hijau |
| Uji mutasi §7.2 | M1, M2, M3 merah (benar) | M2/M3 ditangkap x20. M1 (cabut `hakBaca` di WHERE unduh) tidak tertangkap x20 karena `needRead` sudah menolak lebih dulu. Ditutup oleh `test/binfung-dokumen-hukum-hak.test.js`: router sungguhan + pool tiruan, `needRead` dibuat lolos, lalu WHERE query versi/unduh diperiksa memuat `hakBaca($3,$4)` dengan aktor dan permission baca/kelola. Mutasi M1 diulang: 2 test unduh merah. Kode authz tidak diubah |
| Migrasi 084 di DB dev | diterapkan | aditif; izin pemilik |
| `verify/r5h41-binfung-dokumen-hukum.js` | 119 OK, 0 gagal | di stack dev, container R5H41 sementara |
| Regresi verify | semua lulus | r5h38 139 · r5h28 68 · r5h29 74 · r5h30 117 · r5h31 104 · r5h32 147 · r5h33 91 · r5h34 104 · r5h36 90 · r5h37 72 · r5h39 119 · r5h40 99 · r6c 224 |
| Harness golden | **tidak dijalankan** | stack milik sesi lain; perekaman ulang 127/128 tugas pemilik |
| Browser Edge 1440 | lulus | Kasubbagbinfung: daftar kosong → Tambah dengan 2 berkas (PDF + Word) → detail → Edit (ubah Tentang, Ganti PDF → v2 dengan catatan revisi, hapus Word) → "Tampilkan yang dihapus" di Berkas → Riwayat revisi (versi, lencana Dihapus, catatan perubahan) → Hapus dokumen dengan alasan → detail baca-saja → daftar dengan/tanpa "Tampilkan yang dihapus" |
| Browser Edge 390 | lulus | daftar, detail, form: halaman tidak melebar (scrollWidth 390); tabel bergulir di dalam kartu |
| Kabag (baca saja) | lulus | `canManage=false`; tanpa Tambah, Edit, Hapus; Riwayat revisi dan unduh tetap ada |
| Perkasatfung (komponen dipindah) | lulus | daftar, detail, Riwayat revisi tampil seperti sebelumnya |
| Catatan tampilan | kecil, tidak menghalangi | kolom nilai lama → baru di "Catatan perubahan" sempit sehingga teks pecah per kata (komponen bersama `DaftarPeristiwa`); footer `position: fixed` menumpuk di screenshot halaman penuh, perilaku seluruh aplikasi |
Data uji tertinggal di DB dev: `[UJI] Peraturan Kapolri Nomor 7 Tahun 2022` (dihapus) dan `[UJI] Undang-Undang Nomor 2 Tahun 2002` (aktif). Container frontend bersama sempat dibangun ulang oleh sesi lain (R5H42) di tengah uji; uji browser diulang setelah frontend R5H41 dipasang lagi. Sesudah verifikasi, api-express dan frontend dikembalikan ke image R5H42 milik sesi itu; image api R5H41 disimpan sebagai `sdl-r5h41-api`.

## Hasil review (2026-12-08)

`migration-guard` dan `security-reviewer`: **tidak ada temuan wajib**. 084 murni aditif, kontrak 12 endpoint cocok
dengan router, C21 ada, hak disaring di SQL, berkas lintas dokumen menghasilkan 404, hak dicek sebelum body multipart,
header unduh aman, tanpa sink XSS.

| Saran | Keputusan |
|---|---|
| D1 test M1 hanya memeriksa teks predikat (mutasi `AND`→`OR` atau predikat dilemahkan lolos); daftar/detail belum dicakup | menunggu pemilik (zona authz); usul: uji semantik di x20 dengan aktor tak berhak → 0 baris |
| D2 PDF berisi `/JavaScript`, `/Launch`, `/EmbeddedFile` diterima (sama dengan Perkasatfung) | menunggu pemilik (kebijakan bersama) |
| D3 hapus berkas tanpa `version` dokumen (sesuai kontrak `{alasan?}`) | menunggu pemilik |
| D4 `capabilities`, daftar versi, unduh tidak menolak query asing | **diperbaiki**: `cekQuery(req.query, [])` + 4 kasus x20 |
| D5 "migrasi 84 berkas" | **diperbaiki**: 83 berkas |
| D6 angka rencana usang | **diperbaiki**: catatan keadaan sebenarnya di awal Rencana Implementasi |

Deploy: wajib centang **"Izinkan migrasi database"** (berkas SQL baru 084). Merge dengan R5H42: MANIFEST 083 → 084 → 085,
x20 sebelum x21.

