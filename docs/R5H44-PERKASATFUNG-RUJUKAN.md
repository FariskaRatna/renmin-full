# R5H44 — Subbagbinfung: Rujukan Perkasatfung multi-entri

Status: **/review selesai, siap PR 2026-12-08** (pemilik menyetujui semua usulan R1–R17). /review: tanpa temuan wajib pada
kode; W1 (branch tertinggal) diselesaikan dengan merge `origin/main` 21cc9c3 (R5H42); D1–D6 + C1 diperbaiki (J6 dan riwayat
satu baris per simpan disahkan pemilik). Setelah merge: `npm test` 60/60, `npm run verify` lulus, build frontend lulus, suite
keamanan **44/44** (x21 R5H42, x23 diperluas); verify r5h44 · r5h38 · r5h41 · r5h43 di stack dev lulus semua (0 gagal). Uji
browser oleh pemilik, nama opsi "+ Tambahkan "…" · diketik sendiri". Migrasi 087 sudah ada di DB dev; container dev
dikembalikan ke image R5H42. **Belum:** harness golden (tugas pemilik). Angka CLAUDE.md sudah diperbarui (86 SQL, 152 tabel, 44/44). Lihat
[Hasil implementasi](#hasil-implementasi-2026-12-08). Worktree `D88/sdl-binfung`, branch `feat/r5h44-perkasatfung-rujukan`
dari `main` 2a3f695, lalu digabung dengan `origin/main` 21cc9c3. Migrasi **087** (085 = R5H42, 086 = R5H43), skenario keamanan **x23** (x21 = R5H42,
x22 = R5H43), DEVIATIONS **C24** (C22 = R5H42, C23 = R5H43).

## Kebutuhan (kata pemilik)

> "terkait rujukan itu bisa ditambah-tambah, jadi ada button tambah rujukan, terus dia bisa dua isian, manual diketik
> atau mengambil dari rujukan parpol, perkap, maupun dari dokumen hukumnya, nah secara ui/ux kamu bisa bantu menyajikan
> yang nyamannya gimana" (2026-12-08)

> "untuk perkap nanti dulu, tapi kalau misalkan orang yang mau buat ga tahu apakah itu termasuk dokumen hukum atau perpol
> gimana? gimana kalau pilihannya disederhanakan ke pilih sama ketik manual aja, atau gimana secara penamaan yang ga bikin
> bingung serta tidak ribet juga" (2026-12-08)

Jawaban klarifikasi (2026-12-08): usulan "satu kotak cari" disetujui ("baik, lanjut ke /fitur"); riwayat rinci dan
penanda "judul di arsip sudah berubah" disetujui; "Dirujuk oleh" di halaman Perpol/Dokumen Hukum **tidak** dibuat.

Ini menggantikan R5H38 K4a (rujukan = satu teks bebas, tidak tertaut).

## Keputusan

| # | Hal | Keputusan | Sumber |
|---|---|---|---|
| J1 | Bentuk | Rujukan = **daftar berurutan**, 0–30 butir. Tiap butir salah satu dari: **dari arsip** (Perpol atau Dokumen Hukum) atau **diketik sendiri** (teks satu baris, 1–500 karakter) | Pemilik |
| J2 | Cara mengisi | **Satu kotak** "Tambah rujukan: ketik nomor, tahun, atau judul…". Hasil pencarian dari Perpol dan Dokumen Hukum tampil bersama dengan label kecil asalnya; pilihan terakhir selalu *"+ Tambahkan "…" · diketik sendiri"* (Enter tanpa memilih hasil = pilihan ini; nama diganti dari *"Pakai "…" apa adanya"* atas permintaan pemilik 2026-12-08 karena terdengar janggal). Pengisi tidak pernah harus menentukan jenis sumber | Pemilik |
| J3 | Istilah | "dari arsip" / "diketik sendiri". Nama menu (Perpol, Dokumen Hukum) hanya keterangan, bukan pilihan | Pemilik |
| J4 | Salinan + tautan | Saat dipilih, server **menyalin judul dan tentang** sumber ke butir rujukan, dan menyimpan tautan (id) ke sumbernya. Detail Perkasatfung selalu menampilkan salinan itu | Pemilik |
| J5 | Sumber berubah | Bila judul/tentang di arsip kini berbeda dari salinan → keterangan kecil **"judul di arsip sudah berubah"**; selama belum Sah pengisi bisa memilih ulang. Bila sumber dihapus → **"sumber sudah dihapus"**. Kedua keterangan dan tautan "buka" hanya untuk pembaca yang punya hak baca menu sumber | Pemilik (2) |
| J6 | Pembaca tanpa hak sumber | Melihat salinan judul (sama seperti teks yang diketik), **tanpa** tautan, tanpa id sumber, tanpa keterangan berubah/dihapus. Salinan tetap terlihat oleh semua pembaca Perkasatfung, termasuk setelah sumbernya dihapus, dan tidak bisa dihapus dari Riwayat | Pemilik (2026-12-08, setelah /review D1) |
| J7 | Data lama | Teks rujukan yang sudah ada **dipecah per baris** (baris kosong dibuang, spasi tepi dirapikan) menjadi butir "diketik sendiri". Baris ke-30 dan seterusnya digabung ke butir ke-30 (dipisah baris baru) sehingga tidak ada yang hilang. Butir lama boleh > 500 karakter (asal ≤ 4000) dan tetap tersimpan; batas 500 berlaku untuk isian baru | Pemilik (pecah per baris) + usulan (sisa baris) |
| J8 | Terkunci | Daftar rujukan tidak bisa diubah saat status **Sah** (409), sama dengan identitas | Pemilik |
| J9 | Riwayat | **Satu baris riwayat per simpan** (diubah dari "satu baris per butir" setelah /review D4, agar satu simpan tidak menulis sampai 61 baris): **"Rujukan dihapus: A · ditambahkan: B; C · urutan diubah"**; satu perubahan tetap **"Rujukan ditambahkan: <judul/teks>"** / **"Rujukan dihapus: <…>"**; hanya urutan → **"Urutan rujukan diubah"**. Ringkasan dipotong ≤ 300 karakter; `detail` memuat daftar lama dan baru lengkap | Pemilik (1); bentuk satu baris: pemilik 2026-12-08 |
| J10 | Siapa | Mengubah rujukan dan mencari arsip: pemegang `subbagbinfung.perkasatfung.manage` (Op/Staf/Kasubbagbinfung). Kabagrenmin baca saja. Hasil cari dan butir yang boleh dipilih **dibatasi hak baca menu sumber** milik pengisi | Usulan (mengikuti R5H38 dan R5H41/43) |
| J11 | Ganda | Sumber arsip yang sama tidak boleh muncul dua kali di satu daftar (400 `rujukan_ganda`). Teks ketik tidak dicek ganda | Usulan |
| J12 | Kolom lama | Kolom `rujukan` (TEXT) **tidak dihapus**. Setiap simpan menulis ulang kolom itu sebagai teks satu butir per baris, supaya image lama yang di-rollback tetap menampilkan rujukan terkini | Usulan |
| J13 | Perkap | Belum ada menunya; Perkap diketik sendiri dulu. Bila menu Perkap dibuat nanti, ia ditambahkan sebagai sumber ketiga di kotak yang sama (perlu migrasi kecil: kolom dan CHECK baru) | Pemilik |

## Alur

```
Formulir Buat/Ubah identitas (Konsep / Proses)
  ┌ Rujukan ──────────────────────────────────────────────┐
  │ 1. Perpol No. 3 Tahun 2024 tentang …   dari arsip · Perpol      ↑ ↓ ✕
  │ 2. Perkap No. 14 Tahun 2018 …          diketik sendiri          ↑ ↓ ✕
  │ [ Tambah rujukan: ketik nomor, tahun, atau judul… ]
  │     Ditemukan di arsip
  │       UU No. 2 Tahun 2002 tentang …            Dokumen Hukum
  │     + Tambahkan "uu 2 2002" · diketik sendiri
  └──────────────────────────────────────────────────────┘
        │ Simpan (satu permintaan, seluruh daftar)
        ▼
  Server: cek hak + status ≠ Sah + version → salin judul/tentang dari sumber yang boleh dibaca
          → ganti daftar → tulis ulang kolom teks lama → riwayat satu baris per simpan → version+1
        │
        ▼
  Detail: daftar bernomor; "buka ↗" + keterangan berubah/dihapus hanya bila pembaca punya hak baca sumber
  Sah ──► daftar terkunci
```

Kotak cari: minimal 2 karakter, jeda ketik ±250 ms, paling banyak 10 hasil per sumber, butir yang sudah ada ditandai
"✓ Sudah ditambahkan". Komponen combobox ARIA (`role="combobox"`, `aria-activedescendant`, panah atas/bawah, Enter,
Esc), sesuai `docs/DESIGN-BRIEF.md`.

## Backend yang melayani

Express saja (`infra/Caddyfile`: sejak R6A seluruh `/api/*` → `api-express:8080`). Modul
`apps/backend-express/src/modules/subbagbinfung/perkasatfung.js`; bagian rujukan di berkas baru
`perkasatfung-rujukan.js` di folder yang sama.

## Endpoint baru / berubah

Semua di bawah `/api/v1/subbagbinfung/perkasatfung`, guard `operational` (CSRF untuk non-GET).

| Metode | Jalur | Hak | Isi | Catatan |
|---|---|---|---|---|
| GET | `/rujukan/cari?q=` | manage | `q` 2–100 karakter | **Baru.** `{items:[{sumber:'perpol'\|'dokumen_hukum', sumberLabel, id, judul, tentang}]}`; tiap sumber hanya bila pengisi punya hak baca menu itu (diputus di SQL); dokumen terhapus tidak ikut; ≤ 10 per sumber |
| PUT | `/:id/rujukan` | manage | `{rujukan:[{sumber:'perpol'\|'dokumen_hukum', id} \| {teks}], version}` | **Baru.** Ganti seluruh daftar. Sah → 409 `perkasatfung_sah` (kode yang sudah ada); version basi → 409 `version_conflict`; > 30 butir atau teks 1–500 dilanggar → 400; sumber tidak ada / terhapus / tidak boleh dibaca → 400 `rujukan_tidak_ditemukan` (satu kode untuk ketiganya, tidak membocorkan keberadaan); sumber ganda → 400 `rujukan_ganda`. Tanpa perubahan → 200 tanpa riwayat dan tanpa menaikkan version |
| POST | `/` | manage | `rujukan` kini **array** (bentuk sama dengan PUT), opsional | **Berubah.** String lama → 400 `invalid_input` |
| PATCH | `/:id` | manage | kunci `rujukan` **tidak diterima lagi** → 400 | **Berubah.** Rujukan hanya lewat PUT |
| GET | `/:id` | read | `rujukan` kini **array**: `{urutan, sumber:'teks'\|'perpol'\|'dokumen_hukum', sumberLabel, teks, judul, tentang, tautan?:{id}, berubah?, sumberDihapus?}` | **Berubah.** `tautan`/`berubah`/`sumberDihapus` hanya ada bila pembaca punya hak baca menu sumber |
| GET | `/` | read | `rujukan` di daftar diganti `jumlahRujukan` (angka) | **Berubah** |

Perubahan bentuk `rujukan` dicatat di `apps/backend-express/docs/API-CONTRACT.md` § R5H44 dan DEVIATIONS C24. Satu-satunya
klien adalah frontend di repo ini, yang ikut diperbarui di rilis yang sama.

## Migrasi 087

`db/migrations/087_binfung_perkasatfung_rujukan.sql` (aditif):

```
sdl_binfung_perkasatfung_rujukan
  id UUID PK · perkasatfung_id UUID NOT NULL → perkasatfung (RESTRICT)
  urutan SMALLINT 1–30, UNIQUE (perkasatfung_id, urutan)
  sumber VARCHAR(16) CHECK IN ('teks','perpol','dokumen_hukum')
  teks VARCHAR(4000)                   -- hanya sumber 'teks'
  perpol_id UUID → sdl_binfung_perpol (RESTRICT)
  dokumen_hukum_id UUID → sdl_binfung_dokumen_hukum (RESTRICT)
  judul_salin VARCHAR(300), tentang_salin VARCHAR(500)   -- salinan saat dipilih (J4)
  created_by UUID NOT NULL → sdl_users (RESTRICT), created_at TIMESTAMPTZ
  CHECK: sumber menentukan kolom mana yang terisi (tepat satu dari teks/perpol_id/dokumen_hukum_id; salinan wajib untuk arsip)
  UNIQUE parsial: (perkasatfung_id, perpol_id) dan (perkasatfung_id, dokumen_hukum_id)   -- J11
```

Lalu `INSERT … SELECT` dari `regexp_split_to_table(rujukan, '\r?\n') WITH ORDINALITY` untuk data lama (J7), `created_by`
= `updated_by` dokumen. Tidak ada permission baru (memakai `perkasatfung.read/manage`, `perpol.read/manage`,
`dokumen_hukum.read/manage`). Tidak mengubah tabel lama; CHECK `peristiwa` riwayat tidak diubah (J9 memakai peristiwa
`ubah`). Baris MANIFEST `…084, 086, 087`.

Daftar rujukan diganti dengan hapus-lalu-tulis di dalam satu transaksi (bukan soft): riwayat J9 menyimpan isi lama di
`detail`, sejalan dengan K14 "riwayat hanya ditambah". Hapus fisik Konsep (R5H38 D1) ikut menghapus butir rujukannya.

## Otorisasi

PERMIT_SQL Binfung (`permitPredikat`, `umum.js`; bukan Engine A maupun B, lihat R4), diputus di SQL sebelum data dibaca:

- Cari dan PUT/POST: `subbagbinfung.perkasatfung.manage`.
- Setiap sumber arsip, baik di hasil cari, saat menyalin (PUT/POST), maupun saat menentukan `tautan`/`berubah`/`sumberDihapus`
  di detail: predikat hak baca menu sumber (`subbagbinfung.perpol.read` ∨ `.manage`, `subbagbinfung.dokumen_hukum.read` ∨
  `.manage`) dievaluasi **di dalam query yang sama** dengan pembacaan sumber, memakai `hakBaca` yang sudah diekspor oleh
  `dokumen-hukum.js`/`perpol.js`.
- GET detail: `perkasatfung.read` ∨ `.manage` (tidak berubah). Salinan judul tampil ke semua pembaca Perkasatfung (J6).
- Audit (`sdl_audit_events`) tetap tanpa teks bebas: hanya `{jumlah, sumber:{teks,perpol,dokumen_hukum}}`.

## Rencana uji

- **`npm test`**: test 087 (aditif, tanpa CASCADE, CHECK per sumber, pemecahan data lama termasuk > 30 baris dan baris
  kosong) + test unit validasi body PUT.
- **Verify** `verify/r5h44-perkasatfung-rujukan.js`: cari lintas sumber; PUT tambah/hapus/urutkan; tanpa perubahan →
  tanpa riwayat; riwayat satu baris per simpan; salinan tetap saat sumber diubah dan `berubah=true`; sumber dihapus →
  `sumberDihapus=true`; batas 30/500; ganda; Sah → 409; kolom teks lama ikut tertulis; POST dengan array; PATCH
  menolak `rujukan`. Verify r5h38 (139) diperbarui untuk bentuk baru dan tetap hijau.
- **Keamanan x23**:
  1. tanpa `perkasatfung.manage` (Kabagrenmin) → 403 di cari dan PUT;
  2. CSRF hilang di PUT → 403;
  3. akun dengan `perkasatfung.manage` **tanpa** `perpol.read`: cari tidak mengembalikan Perpol, dan PUT dengan id
     Perpol yang sah → 400 `rujukan_tidak_ditemukan` (tidak ada salinan judul yang bocor ke DB);
  4. pembaca Perkasatfung tanpa hak sumber: detail tanpa `tautan`/`berubah`/`sumberDihapus`;
  5. id sumber yang dihapus atau tidak ada → kode yang sama dengan (3);
  6. Sah → 409;
  7. superadmin → 403.
- **Browser** Edge 1440/390: isi lewat kotak cari dan ketik sendiri, keyboard saja, urutkan, simpan, lihat riwayat,
  ubah judul Perpol lalu lihat keterangan "berubah", Kabagrenmin baca saja, data lama terpecah per baris.

## Di luar cakupan

- Menu **Perkap** (J13; menyusul).
- "Dirujuk oleh" di halaman Perpol/Dokumen Hukum (keputusan pemilik 3).
- Menyegarkan salinan otomatis saat sumber berubah (pengisi memilih ulang secara manual, J5).
- Rujukan pada **tahapan** atau lampiran berjenis "Rujukan" (unggah berkas, R5H38 K15–K20) — tidak berubah.
- Sumber lain (UU/UUD sebagai menu tersendiri) — tetap diketik sendiri atau lewat Dokumen Hukum.

## Deploy dan rollback

- **Wajib centang "Izinkan migrasi database"**: berkas SQL baru 087 (aditif + salin data lama). Backup DB otomatis.
- **Rollback:** image sebelum R5H44 tetap start di atas skema 087 (`verify()` hanya memeriksa MANIFEST image itu). Karena
  J12, kolom `rujukan` lama selalu berisi daftar terkini sebagai teks, jadi image lama menampilkannya apa adanya; tautan
  ke arsip tidak terlihat di sana. Bila image lama menyimpan rujukan, tabel baru menjadi basi — catat di runbook:
  setelah maju lagi, jalankan ulang pemecahan dari kolom teks hanya bila diperlukan (keputusan saat itu).
- Merge dengan R5H42: MANIFEST `…083, 084, 085, 086, 087`; skenario x21 → x22 → x23; DEVIATIONS C22 → C23 → C24.

## Rencana Implementasi

Disusun 2026-12-08 (subagent planner, dari membaca kode; belum ada yang dijalankan). J1–J13 tidak diubah. Keputusan
R1–R17 di akhir bagian ini menunggu pemilik.

### 1. Backend yang melayani

**Express saja.** `infra/Caddyfile` baris 25–31 meneruskan seluruh `/api/*` ke `api-express:8080`; Go pensiun sejak R6A
dan tidak punya Perkasatfung. Router sudah terpasang (`src/app.js:128`). Bagian rujukan di berkas baru
`subbagbinfung/perkasatfung-rujukan.js` dengan pola `pasangRuteRujukan(router, deps)` seperti `perkasatfung-lampiran.js`.
Sumber arsip memakai `JENIS` (`T`, `P`, `argHak`) dari `perpol.js`/`dokumen-hukum.js` dan `hakBaca` dari `peraturan.js`;
nama tabel selalu konstanta. `GET /rujukan/cari` tidak bentrok dengan `GET /:id`, tetap didaftarkan lebih dulu.

### 2. Dampak kontrak API

Sejak R6A endpoint boleh berubah asal dicatat di `API-CONTRACT.md` dan diuji (CLAUDE.md, Aturan kontrak 1); klien satu-
satunya adalah frontend repo ini, yang berubah di rilis yang sama. Dicatat di § R5H44 baru + catatan di § R5H38:

| Endpoint | Sebelum | Sesudah |
|---|---|---|
| `GET /` | item memuat `rujukan` (string) | `rujukan` dibuang, ganti `jumlahRujukan` |
| `GET /:id` + semua `{item}` (POST/PATCH/sahkan/PUT) | `rujukan` string | `rujukan` array `[{id, urutan, sumber, sumberLabel, teks, judul, tentang, tautan?:{id}, berubah?, sumberDihapus?}]` + `jumlahRujukan` |
| `POST /` | `rujukan?` string ≤ 4000 | `rujukan?` array; string → 400 `invalid_input` |
| `PATCH /:id` | menerima `rujukan` | kunci `rujukan` → 400 `invalid_body` (kunci asing) |
| `GET /capabilities` | — | tambahan `maksRujukan:30`, `maksTeksRujukan:500` |
| **Baru** `GET /rujukan/cari?q=` | — | manage; `{items:[{sumber, sumberLabel, id, judul, tentang}]}` |
| **Baru** `PUT /:id/rujukan` | — | manage; `{rujukan:[…], version}` → `{item}` |

Kode galat baru `rujukan_tidak_ditemukan`, `rujukan_ganda` (indeks unik parsial dipetakan lewat `makeHandle`). Audit baru
`subbagbinfung.perkasatfung.rujukan.update`, metadata hanya hitungan (`jumlah`, `sumber`).
**Harness golden tidak terdampak:** `harness/registry.js` hanya mencakup `/subbagbinfung/registry` (n:38–42); tidak ada
permission baru, jadi golden 127/128 juga tetap.

### 3. Rollback

Rollback ke Go tidak mungkin dan tidak relevan. Rollback = image Express **dan** frontend produksi terakhir sebelum R5H44 (sesudah merge R5H42: `main` 21cc9c3 atau image yang sedang jalan saat deploy; review D6);
frontend baru di atas backend lama (atau sebaliknya) rusak. Skema 087 tetap (`verify()` hanya memeriksa MANIFEST image
itu). Di image lama: baca memakai kolom teks J12 (terkini); PATCH/POST lama hanya menulis kolom teks sehingga tabel butir
basi; DELETE Konsep yang punya butir gagal FK RESTRICT → 400 (tidak ada data hilang). Maju lagi: runbook psql manual
memecah ulang dokumen yang diubah selama rollback (R14).

### 4. Migrasi 087

`db/migrations/087_binfung_perkasatfung_rujukan.sql`, aditif (CREATE TABLE/INDEX + satu `INSERT … SELECT`), tanpa ALTER,
tanpa permission, tanpa kata "UPDATE ":

- Tabel `sdl_binfung_perkasatfung_rujukan` (kolom sesuai § Migrasi 087 di atas), CHECK `…_bentuk_check` per sumber
  (tepat satu dari teks/perpol_id/dokumen_hukum_id; salinan wajib untuk arsip, kosong untuk teks), UNIQUE
  `(perkasatfung_id, urutan)`, indeks unik parsial per sumber (J11), indeks `perpol_id`/`dokumen_hukum_id`.
- Data lama (J7): `regexp_split_to_table(rujukan, E'\r\n|\r|\n') WITH ORDINALITY`, buang baris kosong, `row_number`,
  `LEAST(n,30)` + `GROUP BY` + `string_agg(… ORDER BY n)` menggabungkan baris ≥ 30 ke butir 30. Hasil ≤ 4000 karena
  kolom asal ≤ 4000. Dokumen Sah ikut dipecah (hanya representasi).
- MANIFEST: `'sql/087_binfung_perkasatfung_rujukan.sql'` setelah 086. `safety.js` tidak berubah (tabel tanpa berkas,
  tidak masuk `FILE_TABLES_SESUDAH_074`; tanpa ALTER).
- `test/migrations.test.js` "R5H44 087": tanpa isu safety; pernyataan hanya CREATE/INDEX/INSERT tabel ini; tabel yang
  disebut terbatas; tanpa CASCADE dan tanpa permission; constraint/indeks ada; INSERT memuat pemecah baris.
- Uji pemecahan data lama butuh Postgres → dipindah ke x23 (R5).

### 5. Otorisasi

PERMIT_SQL Binfung (`permit`/`permitPredikat` di `umum.js`, `hakBaca` di `peraturan.js`): keanggotaan unit + grant unit
aktif + role non-superadmin + `permission_key`, tanpa scope/klasifikasi. Kode menyatakannya bukan Engine A maupun B
(dokumen ini semula menulis "Engine B" — dikoreksi, R4). Tanpa permission baru.

Bukti penyaringan di SQL (`hakBaca` dengan `argHak` milik sumbernya):
1. **Cari:** dua sub-SELECT `UNION ALL` (≤ 10 per sumber), `WHERE d.dihapus_at IS NULL AND hakBaca(...)` + predikat
   token. Tanpa hak Perpol → nol baris Perpol dari DB.
2. **Salin (PUT/POST):** `SELECT … WHERE d.id = ANY($1) AND d.dihapus_at IS NULL AND hakBaca(...) ORDER BY d.id FOR SHARE OF d`;
   jumlah kurang → 400 `rujukan_tidak_ditemukan` (tidak ada / terhapus / tidak berhak = satu kode).
3. **Detail:** CTE `hak` menghitung `pp`/`dh`; `LEFT JOIN sumber ON hak.pp AND s.id = r.perpol_id`; `tautan`/`berubah`/
   `sumberDihapus` lewat `CASE WHEN hak.…` sehingga id sumber tidak pernah keluar dari DB bagi pembaca tanpa hak.
4. Lapis pertama tetap `need(req, P.manage)` / `needRead(req)`.

Penjaga statis: `test/binfung-perkasatfung-rujukan-hak.test.js` (pool tiruan) memastikan ketiga query memuat predikat hak
milik masing-masing sumber.

Urutan kunci PUT: `kunciDok` (FOR UPDATE Perkasatfung; Sah/version → 409) → sumber `FOR SHARE` urut id → baca daftar
lama → diff (tanpa perubahan: selesai tanpa menulis) → hapus + tulis ulang butir (butir yang dipertahankan memakai id/
pembuat/waktu aslinya) → UPDATE Perkasatfung (kolom teks J12, version+1) → riwayat satu baris per simpan → audit. Tanpa risiko deadlock:
modul Perpol/Dokumen Hukum tidak pernah mengunci Perkasatfung. POST: salin sumber → INSERT dokumen → INSERT butir.
DELETE Konsep: hapus butir dulu (FK RESTRICT).

### 6. Berkas

**Baru:** `db/migrations/087_…sql`; `src/modules/subbagbinfung/perkasatfung-rujukan.js` (validator murni, resolve sumber,
muat rujukan, teks J12, diff J9, rute); `test/perkasatfung-rujukan.test.js`; `test/binfung-perkasatfung-rujukan-hak.test.js`;
`verify/r5h44-perkasatfung-rujukan.js`; `security/scenarios/r5h44.js` (x23); `apps/frontend/src/BinfungRujukanR5H44.tsx`
(combobox ARIA, pola `SearchSelectR5H8.tsx`, data dari server dengan jeda 250 ms + AbortController).

**Diubah:** `perkasatfung.js` (KOLOM/mapDok/ambilDok + rujukan, FIELD_POST/FIELD_PATCH, POST, DELETE, audit, handle,
capabilities, body limit R7, pasang rute); `src/migrations/index.js`; `test/migrations.test.js`;
`verify/r5h38-binfung-perkasatfung.js` (bentuk array, batas baru, bersihkan butir); `verify/r5h41-binfung-dokumen-hukum.js`
(pembersih menghapus butir yang merujuk dokumen UJI); `security/scenarios/r5h38.js` x17 (POST array, batas, body > 128 KB,
tabel butir di hitung jejak, PUT ikut "Sah mengunci"); `security/index.js` (x23); `BinfungPerkasatfungR5H38.tsx` (tipe,
detail, form, riwayat, pesan galat); `App.tsx` (`onBukaArsip` ke menu sumber); API-CONTRACT, DEVIATIONS C24, MIGRATION-PLAN,
dokumen ini. `CLAUDE.md` (jumlah migrasi, x23) menunggu izin pemilik.

### 7. Langkah (satu commit per langkah)

1. `docs(subbagbinfung): kontrak R5H44 dan C24` (sebelum kode).
2. `feat(subbagbinfung): migrasi 087 rujukan perkasatfung` + MANIFEST + test → `npm test`.
3. `feat(subbagbinfung): rujukan perkasatfung multi-entri` + dua test murni + penyesuaian x17 dan verify r5h38/r5h41
   (satu commit agar tidak ada commit dengan suite merah) → `node --check`, `npm test`.
4. `test(subbagbinfung): verify r5h44`.
5. `test(subbagbinfung): skenario keamanan x23`.
6. `feat(frontend): kotak rujukan Perkasatfung` → `npm run build`, DESIGN-BRIEF.
7. `docs(subbagbinfung): R5H44 selesai`.

### 8. Pengujian

- **`npm test`:** test 087; validator (0/30/31 butir, teks 1/500/501, multi-baris/karakter kendali, kunci asing,
  `__proto__`, sumber asing, id bukan UUID, ganda); diff; teks J12 + pemotongan (R1); hak di WHERE.
- **Verify r5h44** (dev DB, dokumen UJI-R5H44): konsistensi data lama 087; cari lintas sumber (label, ≤ 10, terhapus tidak
  ikut, "uu 2 2002" per token, `q` < 2 / > 100 → 400); PUT tambah/hapus/urutkan; riwayat persis J9; tanpa perubahan →
  tanpa riwayat dan version tetap; salinan tetap + `berubah` setelah PATCH Perpol; pilih ulang memperbarui salinan;
  `sumberDihapus`; batas; ganda; Sah/version → 409; kolom teks lama ikut; POST array / string → 400; PATCH `rujukan` → 400;
  DELETE Konsep dengan butir; audit tanpa teks bebas; Kabagrenmin 403. Verify r5h38 tetap hijau.
- **x23** (Postgres ephemeral; role uji `ps_kelola`, `ps_kelola_pp`, `ps_baca`): (1) read saja → 403 cari/PUT; (2) CSRF/
  Origin asing → 403; (3) manage tanpa perpol.read: cari tanpa Perpol, PUT id Perpol sah → 400 tanpa jejak dan tanpa
  salinan judul di DB; (4) pembaca tanpa hak sumber: tanpa `tautan`/`berubah`/`sumberDihapus`, respons tanpa UUID sumber;
  (5) id tidak ada / terhapus / tabel lain → kode yang sama; (6) Sah → 409 tanpa jejak; (7) superadmin → 403; (8) butir
  milik dokumen lain (IDOR) → 400; (9) grant unit lain → 403; (10) pemecahan 087 di `BEGIN … ROLLBACK` (baris kosong, CRLF,
  CR, spasi tepi, 35 baris → 30 butir).
- **Harness golden:** tidak terdampak, tidak perlu rekam ulang.
- **Browser** Edge 1440/390 sesuai rencana uji + simpan identitas dan rujukan dari satu formulir, "buka ↗" ke menu sumber.

### 9. Risiko dan keputusan untuk pemilik

| # | Hal | Usulan |
|---|---|---|
| R1 | Kolom lama (J12) dibatasi 4000 karakter oleh CHECK 080 (tidak bisa diubah: safety.js melarang ALTER), sedangkan daftar penuh bisa > 24.000 karakter | Teks J12 dipotong 3999 + "…" — kolom itu hanya untuk rollback |
| R2 | Pengisi tanpa hak sumber tidak menerima id sumber (J6), dan butir lama > 500 / multi-baris tidak lolos validasi teks → tidak bisa menyimpan ulang | Body PUT menerima juga `{butir:<id>}` = "pertahankan butir ini apa adanya"; GET memberi `id` per butir; kepemilikan dicek di SQL |
| R3 | Arti "memilih ulang" (J5) | `{butir}` = salinan dipertahankan; `{sumber,id}` = salinan diambil baru (perlu hak); riwayat "dihapus" + "ditambahkan" |
| R4 | Istilah engine | Koreksi teks: PERMIT_SQL Binfung, bukan Engine B (sudah diterapkan di dokumen ini) |
| R5 | Uji pemecahan data lama butuh DB | Dipindah dari `npm test` ke x23 + cek di verify |
| R6 | FK `perkasatfung_id` RESTRICT → DELETE Konsep di image lama saat rollback → 400 | Tetap RESTRICT, terima degradasi itu |
| R7 | Batas body 32 KB tidak cukup (30 × 500 karakter UTF-8 ±46 KB) | POST/PUT memakai `BINFUNG_DOKUMEN` 128 KB yang sudah ada |
| R8 | Formulir Ubah = PATCH identitas lalu PUT rujukan (tidak atomik) | (a) berurutan dalam satu tombol Simpan, pesan jelas bila rujukan gagal |
| R9 | "uu 2 2002" tidak cocok sebagai frasa utuh | Cari per kata (≤ 8 kata, semua harus cocok) di judul + tentang |
| R10 | Riwayat 30 butir × daftar lengkap bisa besar | `detail` = teks bernomor lama/baru (bentuk riwayat lama) |
| R11 | Format butir arsip di kolom teks | `<judul> tentang <tentang>`, satu baris per butir |
| R12 | Riwayat saat Buat | "Perkasatfung dibuat" + satu baris "Rujukan ditambahkan: A; B; …" (review D4) |
| R13 | Pembaca tanpa hak sumber tetap melihat asal "dari arsip · Perpol" | Diterima (hanya label, tanpa id/tautan) |
| R14 | Maju lagi setelah rollback | Runbook psql pemecahan ulang per dokumen, manual |
| R15 | `FOR SHARE` sumber membuat PATCH Perpol menunggu sebentar | Diterima; urutan kunci dicatat di komentar |
| R16 | Merge dengan R5H42 | MANIFEST `…084, 085, 086, 087`; x21 → x22 → x23; C22 → C23 → C24 |
| R17 | Perapian J7 hanya spasi/tab/CR tepi | Diterima |

## Hasil implementasi (2026-12-08)

Commit di `feat/r5h44-perkasatfung-rujukan` (belum di-push): `595af53` dokumen + kontrak + C24 · `2be9211` migrasi 087 ·
`b43fa11` backend (`perkasatfung-rujukan.js`, `perkasatfung.js`, dua test murni, penyesuaian verify r5h38/r5h41 + x17) ·
`672dd36` perbaikan nama constraint 087 · `9dc832e` verify r5h44 · `bcebf09` x23 · `69e8957` frontend
(`BinfungRujukanR5H44.tsx/.css`, `BinfungPerkasatfungR5H38.tsx`, `App.tsx`).

| Gerbang | Hasil |
|---|---|
| `npm test` (apps/backend-express) | 58/58 (test 087, validator/diff/kolom lama, hak di WHERE dengan pool tiruan) |
| `npm run build` (apps/frontend) | lulus |
| Suite keamanan Express | **43/43** (x23 baru; x17 dengan bentuk rujukan array, PUT di daftar "Sah mengunci", batas body 128 KB) |
| Verify r5h44 / r5h38 / r5h41 / r5h43 di stack dev | **belum** — DB dev perlu migrasi 087 dan container R5H44 (izin pemilik) |
| Harness golden | tidak terdampak (tanpa kasus Perkasatfung, tanpa permission baru) |
| Browser Edge 1440/390 | **belum** |

### Menyimpang dari rencana

- **Nama constraint 087** `…_sumber_check` → `…_bentuk_check`: Postgres sudah memberi nama `…_sumber_check` pada CHECK kolom
  `sumber`, sehingga 087 gagal diterapkan. Ditemukan suite keamanan sebelum 087 diterapkan di DB mana pun dan sebelum
  di-push; berkas diperbaiki dalam commit terpisah (`672dd36`). Begitu 087 diterapkan di DB dev, berkas ini beku.
- **Batas body** 128 KB hanya untuk POST `/` dan PUT `/:id/rujukan`; PATCH identitas dan rute tahapan tetap 32 KB (tidak
  membawa rujukan). x17 menambah uji "body tahapan > 32 KB".
- **Riwayat saat Buat:** satu baris "Rujukan ditambahkan: A; B; …" dengan `detail.rujukan` (`lama` = null). Catatan lama "tanpa `detail`" tidak sesuai kode (review C1); kini diselaraskan.
- **Formulir:** butir yang judul arsipnya berubah punya tautan "pakai judul terbaru" (pilih ulang J5 tanpa mencari lagi);
  salinan baru diambil server saat disimpan. Bila PATCH identitas berhasil tetapi PUT rujukan gagal, formulir tetap terbuka
  dengan pesan "Identitas sudah tersimpan, tetapi rujukan belum" dan Simpan memakai version terbaru (R8a).
- Kolom `jumlah`/`sumber` juga masuk audit `create` bila Buat membawa rujukan.

