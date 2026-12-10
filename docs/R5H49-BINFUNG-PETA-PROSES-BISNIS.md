# R5H49 — Subbagbinfung: Peta Proses Bisnis (unggah flowchart)

Status: **R5H49b /review selesai 2026-12-10 — W1 + D1–D6 diperbaiki; siap PR** (belum di-push). Deploy butuh "Izinkan migrasi" 090 + 091 + 092 (R5H49b tanpa migrasi).
`feat/r5h49-binfung-peta-proses`, dibuat dari `feat/r5h48-binfung-abk` 81b7923 (R5H47 SPIP + R5H48 ABK, belum di `main`;
menu Binfung di `App.tsx` diubah di sana).
Perkiraan: migrasi **092**, skenario keamanan **x28**, DEVIATIONS **C29** (089 = R5H46, 090 = R5H47, 091 = R5H48).

## Kebutuhan (kata pemilik)

> "oke, selanjutnya tambahkan menu baru bernama peta proses bisnis, jadi itu nanti kayak upload flowchart gitu, formatnya
> bisa pdf, png, jpg, atau webp, nah menu untuk uploadnya hanya judul sama filenya saja, nanti bentuk awalnya list baru pas
> dipencet muncul tuh gambarnya"

Jawaban pemilik (2026-12-10):

| Pertanyaan | Jawaban |
|---|---|
| Posisi menu | **Setelah SOP, sebelum SPIP** |
| Hak akses | **Seperti SPIP/ABK** — Operator, Staf, Kasubbagbinfung: lihat + unggah/ubah/hapus; Kabagrenmin: lihat |
| Perubahan | **Ganti berkas, versi lama tersimpan**; judul bisa diubah; hapus = disembunyikan (data tetap) |
| Tampilan | **Panel pratinjau + perbesar** — klik judul → gambar/PDF tampil besar, bisa diperbesar/geser, tombol unduh |

## Keputusan

| # | Hal | Keputusan | Sumber |
|---|---|---|---|
| P1 | Menu | "Peta Proses Bisnis" di Subbagbinfung, urutan: Dokumen Hukum → Perpol → Perkap → Perkasatfung → SOP → **Peta Proses Bisnis** → SPIP → ABK; ikon berbeda dari menu lain (keputusan R5H45) | Pemilik (1) |
| P2 | Isian | Hanya **judul** (3–300 karakter) dan **satu berkas**. Tanpa kategori, nomor, tanggal, atau unit | Pemilik |
| P3 | Format | **PDF, PNG, JPG, WEBP**; tipe diputus dari **isi** berkas (bukan ekstensi saja), cocok dengan ekstensi; PDF terenkripsi/berbahaya ditolak (pola `tipeBerkasDariIsi`). WEBP perlu pengenalan isi baru (lihat T1) | Pemilik + usulan |
| P4 | Ukuran | ≤ 10 MB per berkas (sama dengan lampiran Binfung lain) | Usulan |
| P5 | Versi | Satu peta = satu berkas berversi: "Ganti berkas" menambah versi baru, versi lama **tidak pernah ditimpa** dan bisa dilihat/diunduh di riwayat; ≤ 20 versi | Pemilik (3) |
| P6 | Hapus | Hapus = disembunyikan (soft) dengan alasan opsional; berkas dan versinya tetap tersimpan; "Tampilkan yang dihapus" | Pemilik (3) |
| P7 | Daftar | Tampilan awal: tabel **judul · format · versi · diubah (siapa, kapan)**, cari judul, urut terbaru diubah, paginasi | Pemilik |
| P8 | Pratinjau | Klik judul → panel/dialog besar: gambar (PNG/JPG/WEBP) dengan **perbesar/perkecil, geser, sesuaikan layar**; PDF lewat pratinjau PDF yang sudah ada; tombol **Unduh**. Berkas diambil sebagai blob lewat endpoint unduh yang sama (attachment + nosniff + CSP sandbox), lalu ditampilkan dari object URL — tidak ada endpoint "inline" | Pemilik (4) + usulan |
| P9 | Hak akses | Permission baru `subbagbinfung.peta_proses.read` / `.manage`; op/staf/kasubbag read + manage, kabagrenmin read | Pemilik (2) |
| P10 | Riwayat & audit | Riwayat per peta (buat, ubah judul, ganti berkas, hapus) dengan nilai lama → baru; audit `subbagbinfung.peta_proses.*` tanpa judul/nama berkas (daftar putih `versi`, `version`, `tipe`) | Usulan (pola R5H41/R5H47) |
| P11 | Penyimpanan | Berkas tersegel `SDL_EVIDENCE_KEY` (`body`) atau objek RustFS (`storage_key`), tabel berkas R6C baru (prefix mis. `bf-pb`) | Usulan (R6C) |

## Alur

1. Operator membuka **Subbagbinfung → Peta Proses Bisnis**: daftar peta (judul, format, versi, diubah).
2. **Tambah peta** → isi judul, pilih satu berkas (PDF/PNG/JPG/WEBP) → simpan.
3. Klik judul → **pratinjau besar**: gambar bisa diperbesar/digeser; PDF tampil di penampil PDF; tombol Unduh.
4. **Edit**: ubah judul dan/atau **ganti berkas** (versi baru; versi lama tetap). **Riwayat**: daftar versi (pratinjau/unduh
   tiap versi) + catatan perubahan.
5. **Hapus**: peta disembunyikan; bisa dilihat lewat "Tampilkan yang dihapus".
6. Kabagrenmin hanya melihat dan mengunduh.

## Backend yang melayani

**Express saja.** `infra/Caddyfile` meneruskan seluruh `/api/*` ke `api-express` sejak R6A; backend Go pensiun. Rollback =
image Express sebelumnya (prefix baru → 404, data tetap).

## Endpoint baru / berubah

Prefix baru `/api/v1/subbagbinfung/peta-proses` (dirinci di /rencana, dicatat di API-CONTRACT § R5H49):

| Method | Path | Hak | Ringkas |
|---|---|---|---|
| GET | `/capabilities` | — | `canRead`, `canManage`, tipe, batas ukuran/versi |
| GET | `/?q=&dihapus=1&page=&size=` | read | daftar peta |
| POST | `/` | manage | multipart `judul` + `file` → 201 (peta + versi 1) |
| GET | `/:id?dihapus=1` | read | detail + versi terbaru |
| PATCH | `/:id` | manage | `{judul, version}` |
| POST | `/:id/versi` | manage | multipart `file` (+ `catatan?`) → versi baru |
| GET | `/:id/versi` | read | daftar versi |
| GET | `/:id/versi/:n/berkas` | read | unduh (`terbaru` atau 1–20): attachment + nosniff + CSP sandbox; audit |
| GET | `/:id/riwayat` | read | catatan perubahan |
| POST | `/:id/hapus` | manage | `{alasan?, version}` (soft) |

Endpoint lama **tidak berubah**. Pengenalan WEBP ditambahkan secara aditif di pemeriksa isi berkas (T1); bila dipasang di
pemeriksa bersama, menu Binfung lain tetap menolak WEBP karena daftar tipe per menu tidak berubah.

## Migrasi 092 (perkiraan)

`db/migrations/092_binfung_peta_proses.sql`, berkas baru + baris MANIFEST:

- `sdl_binfung_peta_proses` — judul, `dihapus_*`, `created/updated_*`, `version`.
- `sdl_binfung_peta_proses_versi` — `peta_id`, `versi` (1–20), `catatan`, `filename`, `tipe` ∈ {pdf, png, jpg, webp},
  `size_bytes` ≤ 10 MB, `sha256`, `body` (envelope SDL1) XOR `storage_key`, `uploaded_*`; UNIQUE (`peta_id`, `versi`).
- `sdl_binfung_peta_proses_riwayat` — peristiwa, ringkasan, detail, oleh, pada.
- Permission `subbagbinfung.peta_proses.read/.manage` + grant (op/staf/kasubbag read+manage, kabag read); seed sama.
- Tabel berkas R6C baru di `FILE_TABLES_SESUDAH_074` + `storage/tabel.js`.
- Aditif saja: tanpa ALTER, tanpa CASCADE, tanpa menyentuh tabel lain.

## Otorisasi

- **Bukan Engine A/B**: PERMIT_SQL Binfung (`subbagbinfung/umum.js`), diputus di SQL; hak baca (read ∨ manage) diulang di
  WHERE setiap query baca termasuk unduh (pola R5H41/R5H47). Tanpa scope per unit dan tanpa klasifikasi.
- Superadmin dan `must_change_password` ditolak (guard operasional + PERMIT_SQL). Hak diperiksa sebelum body unggahan dibaca.

## Rencana uji

- **`npm test`**: penjaga migrasi 092 (aditif, permission/grant persis, uji mutasi), registri berkas, unit test hak di WHERE
  (pool tiruan), unit test pengenalan WEBP (RIFF/WEBP sah; RIFF bukan WEBP, WEBP berekstensi .png, polyglot → ditolak).
- **Verify** `verify/r5h49-binfung-peta-proses.js`: capabilities per akun; tambah dengan PDF/PNG/JPG/WEBP; berkas tidak
  sesuai isi/ekstensi → 400; ganti berkas → versi 2, versi 1 byte-identik; ubah judul + riwayat lama → baru; hapus (soft) dan
  mutasi berikutnya 409; Kabag baca saja; audit tanpa judul/nama berkas; mode s3.
- **Skenario keamanan x28**: guard (anonim, Superadmin, unit lain, tanpa keanggotaan, permission Binfung lain) tanpa jejak;
  read tanpa manage → 403 sebelum body; CSRF/Origin; strict; berkas berbahaya (SVG, HTML, polyglot, PDF terenkripsi/bom,
  WEBP palsu, nama berkas bidi); IDOR versi lintas peta → 404 tanpa audit unduh; header unduh; pencabutan grant.
- **Golden**: n:127/128 berubah (2 permission + grant) → rekam ulang pemilik.
- **Browser** 1440/390: daftar, tambah (4 format), pratinjau perbesar/geser, ganti berkas, riwayat, hapus, Kabag baca saja.

## Di luar cakupan

- Menggambar/mengedit flowchart di aplikasi, SVG/Visio/draw.io (SVG ditolak karena bisa memuat skrip).
- Kategori, unit pemilik, tanggal berlaku, atau tautan ke SOP/Perkap.
- Banyak berkas dalam satu peta (satu peta = satu berkas berversi).
- Persetujuan/pengesahan.

## Temuan awal

- **T1** `apps/backend-express/src/http/multipart.js:209-221` `detectFileType` hanya mengenali PDF/JPEG/PNG; `tipeBerkasDariIsi`
  (`subbagbinfung/berkas-aman.js`) belum punya WEBP. Perlu pengenal RIFF `....WEBP` (+ chunk VP8/VP8L/VP8X) secara aditif.
- **T2** Unduhan Binfung selalu `application/octet-stream` + attachment; pratinjau gambar dilakukan frontend dari blob
  (`fetch` → `URL.createObjectURL` dengan tipe yang diketahui dari metadata), bukan dengan melonggarkan header unduh.

## Rencana Implementasi

Nomor: migrasi **092**, skenario **x28**, DEVIATIONS **C29**, tabel berkas R6C `sdl_binfung_peta_proses_versi` prefix **`bf-pb`**.

### 0. Arsitektur: modul baru ringkas (bukan memperumum cetakan peraturan)

Modul baru `peta-proses.js` (pola `spip.js`/`abk.js`). R5H41/R5H43 (Dokumen Hukum, Perpol) tidak disentuh sehingga x20/x22,
verify, dan golden-nya tetap sah; API pas untuk satu peta = satu berkas berversi (tanpa tingkat "lampiran"), buat = satu POST
multipart. Memperumum `jenisPeraturan()` butuh percabangan di banyak titik dan menyentuh modul produksi.

### 1. Backend dan rollback

Express saja: mount `/subbagbinfung/peta-proses` di `src/app.js` sesudah SOP. Caddyfile/compose/vite tidak berubah. Rollback = image
sebelumnya: tabel, ledger 092, permission tetap; `/peta-proses/*` → 404; frontend baru + backend lama → "Modul Peta Proses Bisnis
tidak tersedia"; objek `bf-pb/` tidak disapu pembersih lama. Ke Go tidak didukung sejak R6A.

### 2. Kontrak API (`/api/v1/subbagbinfung/peta-proses`, guard operasional)

| # | Method & path | Hak | Ringkas |
|---|---|---|---|
| E1 | `GET /capabilities` | — | `{canRead,canManage,tipe:['pdf','png','jpg','webp'],maksUkuran,maksVersi:20,maksPeta:1000,maksJudul:300,maksPiksel}` |
| E2 | `GET /?q=&dihapus=1&page=&size=` | R | `{items:[Peta],total,page,size}` urut terbaru diubah; cari judul |
| E3 | `POST /` | M | multipart `judul` (3–300) + satu `file` → 201 `{item}` (v1) |
| E4 | `GET /:id` | R | `{item}`; peta dihapus tetap 200 `dihapus:true` (`?dihapus=1` dari /fitur dihapus, T10) |
| E5 | `PATCH /:id` | M | `{judul,version}` |
| E6 | `POST /:id/versi` | M | multipart `file` + `catatan?` → 201 `{versi,tipe,sha256,item}` |
| E7 | `GET /:id/versi` | R | daftar versi |
| E8 | `GET /:id/versi/:n/berkas` | R | `terbaru`/1–20; octet-stream + attachment + nosniff + CSP sandbox + no-store; audit |
| E9 | `GET /:id/riwayat` | R | catatan perubahan |
| E10 | `POST /:id/hapus` | M | `{alasan?,version}` (soft) |

`Peta = {id,judul,berkas:{versi,filename,tipe,tipeLabel,size,catatan,uploadedAt,uploadedByName},dihapus…,version,created…,updated…}`.
Urutan: guard → hak SQL **sebelum body** → id/query strict → (E3) batas peta 409 / (E6) peta ada, tidak dihapus, versi < 20 →
body (413, `one_file_required`, field strict) → judul → nama berkas → tipe dari isi → `gambarAman` → segel → simpan objek
sebelum transaksi → transaksi (kunci, cek ulang, INSERT, riwayat, audit). Kode: 400 `invalid_input/invalid_body/invalid_file_type/
one_file_required`, 403, 404, 409 `version_conflict/sudah_dihapus/batas_peta/batas_versi`, 413, 503.

### 3. Migrasi 092 `db/migrations/092_binfung_peta_proses.sql`

Aditif (CREATE TABLE/INDEX + INSERT permission/grant), FK RESTRICT, tanpa ALTER/CASCADE/`UPDATE `/registry.
- `sdl_binfung_peta_proses`: judul (3–300), `dihapus_*`, created/updated, version; index daftar aktif.
- `sdl_binfung_peta_proses_versi`: peta_id, versi 1–20, catatan ≤ 500, filename, tipe ∈ {pdf,png,jpg,webp}, size ≤ 10 MB (K1),
  sha256 hex, body (SDL1) XOR storage_key; UNIQUE (peta_id, versi); UNIQUE storage_key.
- `sdl_binfung_peta_proses_riwayat`: peristiwa ∈ {buat,ubah,versi,hapus}, ringkasan, detail JSONB, oleh, pada.
- Permission `subbagbinfung.peta_proses.read/.manage`; 7 grant (op/staf/kasubbag R+M, kabag R); seed sama.
- MANIFEST + `'sql/092_binfung_peta_proses.sql'`; `FILE_TABLES_SESUDAH_074` + `storage/tabel.js` (`bf-pb`, urutan sama); test 092
  (pola 090/091) + test seed.

### 4. Otorisasi

PERMIT_SQL Binfung (bukan Engine A/B), tanpa scope/klasifikasi. `hakBaca` (read ∨ manage) diulang di WHERE: E2 (count + daftar),
E4, E7, E8 (sebelum object storage; rantai peta→versi di WHERE, IDOR = 404 tanpa audit), E9 (kedua query). Mutasi: `need(manage)`
sebelum body + `FOR UPDATE`. Audit `subbagbinfung.peta_proses.*` metadata `versi, version, tipe`; setiap pratinjau = satu unduhan
teraudit (disengaja).

### 5. Struktur kode

- **Backend** `peta-proses.js` (±350–400 baris) memakai ulang `umum.js`, `peraturan.js` (`cekQuery`, `bacaDihapus`), `lampiran.js`,
  `sealEvidence`, `readSingleFile` tanpa mengubahnya.
- **WEBP** hanya di `berkas-aman.js` (aditif): `webpSah(buf)` murni — RIFF/WEBP, panjang RIFF = ukuran−8 (tanpa byte buntut),
  chunk ditelusuri sampai tepat ujung (≤ 16), VP8/VP8L/VP8X divalidasi, animasi dan chunk asing ditolak; `tipeBerkasDariIsi` dapat
  cabang `webp` + penjaga tipe Office (T3). `gambarAman(blob,tipe)` pakai `sharp` yang sudah ada: format cocok, 1 halaman, sisi
  ≤ 16384, piksel ≤ batas (K10), bukan polyglot ZIP — hanya dipakai menu ini. **`detectFileType` tidak disentuh** (T2: membuka
  WEBP di `/unit-work`). Menu Binfung lain tetap menolak WEBP (regex nama per menu).
- **Frontend** `BinfungPetaProsesR5H49.tsx/.css` (daftar Judul · Format · Versi · Diubah · Aksi; cari; tampilkan dihapus; form
  judul + berkas; edit = ubah judul + ganti berkas + catatan versi; riwayat; hapus) + `PenampilGambarR5H49.tsx/.css` (blob → object
  URL bertipe metadata; perbesar/perkecil tombol & roda, geser pointer, cubit di HP, sesuaikan layar/100%, keyboard, Esc, fokus
  terperangkap, Unduh dari object URL tanpa fetch kedua). PDF memakai `LampiranPreviewR5F15` (K8). `BinfungBersama.tsx` +`webp`
  di `TIPE`. `App.tsx`: ikon baru `flow`, modul `peta-proses` sesudah SOP, cabang render, deskripsi unit. Dashboard tidak diubah (K11).

### 6. Berkas

Baru: migrasi 092, `peta-proses.js`, `test/binfung-peta-proses-hak.test.js`, `test/berkas-webp.test.js`,
`verify/r5h49-binfung-peta-proses.js`, `security/scenarios/r5h49.js`, `BinfungPetaProsesR5H49.tsx/.css`,
`PenampilGambarR5H49.tsx/.css`. Diubah: `app.js`, MANIFEST, `safety.js`, `storage/tabel.js`, seed, `berkas-aman.js` (aditif),
`multipart.js` (aditif, hanya bila R3), `migrations.test.js`, `security/index.js`, API-CONTRACT, DEVIATIONS C29, MIGRATION-PLAN,
R2D5, `App.tsx`, `BinfungBersama.tsx`, dokumen ini, CLAUDE.md (persetujuan pemilik). Tidak disentuh: Go, Caddyfile/compose/vite,
`detectFileType` + pemanggilnya, modul peraturan/SPIP/ABK/Perkasatfung, `umum.js`, `lampiran.js`, `LampiranPreviewR5F15.tsx`,
`SmartUnitDashboard.tsx`, harness, migrasi 001–091.

### 7. Pengujian

- `npm test`: migrasi 092 + seed; registri; `berkas-webp.test.js` (lossy/lossless/VP8X diterima; WAVE, panjang palsu, buntut ZIP,
  animasi, chunk asing, dll. ditolak; **regresi `detectFileType(webp) === ''`**; `gambarAman`); hak di WHERE (pool tiruan).
- `verify/r5h49` A–N: capabilities; tambah 5 varian; validasi judul; isi tidak cocok (PNG.webp, SVG, HTML, PDF terenkripsi, polyglot,
  animasi, terlalu besar); ganti berkas byte-identik; ubah judul + riwayat; cari/urut/paginasi; hapus soft; batas versi sebelum body;
  audit; Kabag baca saja; s3 `bf-pb/`; **regresi: Dokumen Hukum/SPIP menolak .webp, `/unit-work` menolak WEBP**.
- x28: guard tanpa jejak; read vs manage (403 sebelum body); CSRF/Origin; strict; berkas berbahaya; IDOR; header unduh; batas +
  balapan; peta dihapus; CHECK DB; kunci evidence kosong; s3; pencabutan. Suite 48/48 → **49/49**.
- Golden: n:127/128 (2 permission + 7 grant), rekam ulang sekali bersama 090/091.
- Browser 1440/390: daftar, 4 format, penampil (tombol/roda/geser/cubit/keyboard/Esc), PDF, ganti berkas, riwayat, hapus, Kabag, menu & ikon.

### 8. Urutan commit

rencana + C29 · migrasi 092 + registri + seed + test · pengenal WEBP + test · router + mount + test hak · verify + x28 ·
API-CONTRACT/R2D5/MIGRATION-PLAN · frontend · hasil /verifikasi (+ CLAUDE.md setelah disetujui).

### 9. Risiko dan keputusan pemilik

| # | Hal | Usulan |
|---|---|---|
| K1 | Batas ukuran berkas | **10 MB** (sama dengan lampiran Binfung); diputus sebelum migrasi karena tertanam di CHECK |
| K2 | Jumlah peta | ≤ 1000 total (termasuk dihapus) |
| K3 | Versi | ≤ 20 per peta |
| K4 | Pencarian | judul saja, tanpa membedakan huruf besar |
| K5 | Urutan daftar | terbaru diubah dulu |
| K6 | Ganti versi dengan format berbeda | **boleh** (PDF → PNG); kolom Format mengikuti versi terbaru |
| K7 | Catatan versi | opsional saat ganti berkas saja |
| K8 | Pratinjau PDF | penampil PDF yang sudah ada (gulir halaman, tanpa perbesar); Unduh di baris tabel |
| K9 | WEBP | statis (lossy/lossless/transparan) diterima; **animasi ditolak** |
| K10 | Dimensi gambar | ≤ 40 megapiksel dan sisi ≤ 16.384 px (A2 300 dpi ≈ 35 MP) |
| K11 | Dashboard Binfung | tidak ikut (Dokumen Hukum/Perpol juga tidak tampil) |
| K12 | Judul sama | diizinkan |
| K13 | Pulihkan peta terhapus | di luar cakupan |
| K14 | Ikon menu | ikon baru "bagan alir" |
| R3 | Field multipart ganda (`judul` dua kali; pembaca menyimpan yang pertama diam-diam) | tolak 400 lewat hitungan field aditif di `multipart.js` |
| R1/R2 | WEBP membuka menu lain / gambar berbahaya | hanya di `berkas-aman.js` + regex per menu; `webpSah` ketat + `sharp` header + tolak ZIP; unduhan tetap aman |
| R4 | Edit gagal sebagian (judul tersimpan, berkas gagal) | toast + muat ulang (pola peraturan) |
| R5 | Setiap pratinjau tercatat sebagai unduhan | disengaja, dicatat di kontrak |

### 10. Temuan (masuk C29)

- **T2** `unitwork/work.js:499-503` menerima tipe apa pun dari `detectFileType` (`multipart.js:209-221`) → WEBP tidak dipasang di sana.
- **T3** `berkas-aman.js:214-217` ekstensi tak dikenal jatuh ke cabang Office → penjaga eksplisit (tanpa perubahan perilaku).
- **T4** `peraturan.js:250-255` riwayat Dokumen Hukum/Perpol tidak mengulang `hakBaca` di WHERE (SPIP sudah diperbaiki) → rilis terpisah.
- **T5** `LampiranPreviewR5F15.tsx:8` hanya mengenal jpg/png dari nama, tanpa perbesar/Unduh → penampil gambar baru.
- **T6** `BinfungBersama.tsx:140` `bisaPratinjau` hanya PDF dan dipakai menu lain → tidak diubah.
- **T7** `SmartUnitDashboard.tsx:30-38` dashboard Binfung tanpa Dokumen Hukum/Perpol → preseden K11.
- **T8** `App.tsx:210-211` komentar masih "RB & SPIP", deskripsi unit belum memuat menu baru.
- **T9** `sharp` sudah dependensi (`package.json:34`, `subbagren/budget.js:164-169`) → tanpa pustaka baru.
- **T10** `GET /:id?dihapus=1` tidak bermakna → dihapus dari kontrak.

## Hasil implementasi (2026-12-10)

| Commit | Isi |
|---|---|
| 482790f | migrasi 092, MANIFEST, registri berkas `bf-pb`, seed, test 092 + seed |
| f66d04c | `webpSah`, `gambarAman`, `ekorZip`, penjaga T3 di `berkas-aman.js`; `jumlahField` di `readSingleFile`; `test/berkas-webp.test.js` |
| 14995c6 | `peta-proses.js` (10 rute), mount `app.js`, `test/binfung-peta-proses-hak.test.js` (uji mutasi: hakBaca dibuang dari unduh → merah) |
| 85126ec | skenario keamanan x28 |
| 45ed549 | `verify/r5h49-binfung-peta-proses.js` A–N |
| (frontend) | `BinfungPetaProsesR5H49.tsx/.css`, `PenampilGambarR5H49.tsx/.css`, `App.tsx` (menu sesudah SOP, ikon `flow`), `BinfungBersama.tsx` (+webp) |
| (docs) | API-CONTRACT § R5H49, DEVIATIONS C29, MIGRATION-PLAN, R2D5 x28, dokumen ini |

Gerbang: `npm test` 164/164 · suite keamanan **49/49** (x28 lulus) · `npm run build` frontend lulus.
Gerbang DB dev, golden, dan browser: lihat § /verifikasi.

## Menyimpang dari rencana

- **Polyglot ZIP tempelan**: `zipNames` hanya mengenali ZIP berheader di awal; gambar + ZIP di ekor lolos. Ditambahkan `ekorZip`
  (EOCD berakhir tepat di ujung berkas) untuk WEBP dan `gambarAman` (ditemukan oleh test unit).
- **Nama berkas ber-CRLF** ditolak lebih awal oleh pengurai multipart (400 `one_file_required`, bukan `invalid_file_type`).
- **Edit**: judul tersimpan walau ganti berkas gagal (R4) — toast menjelaskan, daftar dimuat ulang.

## /verifikasi (2026-12-10)

Izin pemilik: "oke lakukan /verifikasi ya". Cadangan `D88/_cadangan-db/sdl_root_dev-sebelum-092-r5h49-20261210.dump`; `--migrate`
applied 1 (092), skipped 90. Stack dev memakai image R5H49 (`sdl-r5h49-api/frontend`), yang memuat seluruh fitur sebelumnya.

| Gerbang | Hasil | Catatan |
|---|---|---|
| `npm test` | lulus 164/164 | |
| `npm run verify` | lulus | paritas email 16/16 |
| verify R5H49 | **51/51** | mode s3: objek `bf-pb/`; regresi Dokumen Hukum menolak `.webp`. Perbaikan script (versi pengisi tanpa `storage_key`, unik di s3) |
| regresi verify R5H48 / R5H47 / R5H43 / R5H41 / R5H38 | 46 · 116 · 121 · 121 · 140 | lulus (pemeriksa berkas bersama diubah aditif) |
| Suite keamanan | **49/49** | x28 lulus |
| Build frontend | lulus | |
| Golden compare | 299/301 | beda hanya n:127/128 (permission baru) → rekam ulang pemilik; DB dipulihkan sesudah `seed-docs` |
| Browser Edge 1440/390 | lulus | tambah PNG + WEBP lewat UI; daftar; penampil gambar: sesuaikan layar 74% → perbesar 115% + geser; 390: penampil layar penuh, sesuaikan 24% |

## /review (2026-12-10)

`migration-guard` + `security-reviewer` atas `81b7923..HEAD`: tanpa temuan Wajib.

| # | Temuan | Tindakan |
|---|---|---|
| D1 | `ekorZip` dilewati dengan 1 byte tempelan (PNG/JPG + ZIP + `x`, PNG + HTML di ekor lolos) | `pngStruktur`/`jpgStruktur`: berkas harus berakhir tepat di `IEND`/`EOI` |
| D2 | APNG lolos (sharp tidak melaporkan halaman PNG) | chunk `acTL/fcTL/fdAT` ditolak |
| D3 | Muatan bebas di metadata (PNG `tEXt` berisi `%PDF`) | metadata + 4 KB pertama bebas penanda berkas/markup lain; flag VP8X harus cocok, ALPH hanya dengan VP8 |
| D4 | Kuota menghitung peta dihapus | aktif ≤ 1000, total ≤ 3000 |
| D5 | Field ke-21 dibuang diam-diam | `readSingleFile` menandai `kelebihan` (aditif) → 400 `invalid_body` |
| D6 | Kontrak belum mencatat 409 PATCH/hapus dan kuota | API-CONTRACT § R5H49 dilengkapi |
| D7 | Kasus uji kurang | x28: field ganda, berkas di field lain, 21 field, sisi 16385, > 40 MP, WEBP chunk raksasa, polyglot ekor/metadata, APNG; test unit |

Catatan dibiarkan: PNG 40 MP berukuran kecil lolos (K10) dan berat dipratinjau di HP; `sharp` sebaiknya dipin (rilis terpisah);
pemegang baca melihat peta terhapus (konsisten dengan menu peraturan). Sesudah perbaikan: `npm test` 165/165, suite keamanan 49/49, verify R5H49 51/51 + R5H47 116 + R5H41 121 di DB dev (image API dibangun ulang), `npm run verify` lulus.

## Tambahan: Peta Proses Bisnis di beranda (R5H49b, sebelum rilis)

### Kebutuhan (kata pemilik, 2026-12-10)

> "sebelum rilis ke prod, sekalian aja dibagian menu peta bisnis itu buatin di beranda, samping kiri kalender, cuma dia buat lihat
> aja, jadi biar divisi lain bisa lihat, tapi buat nambahinnya tetap dari menu subbagbinfung"

| # | Pertanyaan | Jawaban pemilik |
|---|---|---|
| B1 | Siapa yang melihat | **Semua akun operasional** BagRenmin (keempat unit + Kabagrenmin), tanpa hak khusus; Superadmin tidak |
| B2 | Isi | Daftar lengkap baca-saja (cari, paginasi) → klik → pratinjau besar |
| B3 | Unduh | **Boleh lihat dan unduh**; tercatat di audit |
| B4 | Tata letak | **Ralat pemilik:** bukan kotak di bawah, tetapi **tombol baru di baris "Unit & Layanan"** (URMIN · SUBBAGREN · SUBBAGSUMDA · SUBBAGBINFUNG · SPIP · **PETA PROSES** · KALENDER), di kiri KALENDER |

### Rencana

- **Hak akses — jalur baca baru, bukan perluasan hak Subbagbinfung.** PERMIT_SQL Binfung menuntut keanggotaan unit
  `subbagbinfung`, jadi divisi lain tidak bisa memakai rute `/subbagbinfung/peta-proses`. Dibuat prefix baca-saja
  **`/api/v1/beranda/peta-proses`** di belakang guard operasional (Superadmin, `must_change_password`, akun nonaktif ditolak).
  Predikat SQL **`hakBeranda`** (peta-proses.js) diperiksa di gerbang dan diulang di WHERE setiap query: pengguna aktif, bukan
  Superadmin, tanpa `must_change_password`, dan punya **minimal satu grant aktif** (belum dicabut/kedaluwarsa, role aktif
  non-superadmin) **di unit aktif yang ia ikuti**. Tidak menuntut permission apa pun. Tanpa permission baru → **tanpa migrasi**,
  golden tidak berubah. Menambah/mengubah/menghapus tetap hanya lewat menu Subbagbinfung.
- **Endpoint (GET saja):**
  - `GET /api/v1/beranda/peta-proses?q=&page=&size=` → `{items:[{id,judul,berkas:{versi,tipe,tipeLabel,size,filename},updatedAt}],total,page,size,maksUkuran}`;
    **hanya peta yang tidak dihapus**, urut terbaru diubah; tanpa nama pengunggah, alasan hapus, riwayat, atau versi lama.
  - `GET /api/v1/beranda/peta-proses/:id/berkas` → versi **terbaru** saja, header unduh sama (octet-stream + attachment + nosniff +
    CSP sandbox + no-store); peta dihapus / id tak dikenal → 404 sebelum object storage; audit
    `subbagbinfung.peta_proses.beranda.download` (metadata `versi`).
- **Frontend:** di baris **"Unit & Layanan"** beranda (`PortalV3R5F21.tsx`, `.sdlv3__launch`) ditambah tombol **PETA PROSES**
  ("Proses bisnis", ikon `flow`) di antara SPIP dan KALENDER; grid 6 → 7 kolom di layar lebar (≤ 980 px tetap 3 kolom, baris
  berikutnya). Seperti SPIP, tombol nonaktif untuk Superadmin. Klik → halaman baca-saja di dalam portal: pencarian judul, daftar
  (judul, format, ukuran, tanggal), paginasi, klik baris → pratinjau besar (penampil gambar perbesar/geser atau penampil PDF) + Unduh.
  Tidak ada tombol tambah/ubah/hapus; teks kecil "Pengelolaan di menu Subbagbinfung". Bagian bawah beranda dan halaman menu
  Subbagbinfung tidak berubah.
- **Pengujian:** unit test (predikat beranda di WHERE kedua rute, tanpa hak tambahan); x28 diperluas — akun unit lain bisa melihat &
  mengunduh, Superadmin/`must_change_password`/tanpa grant aktif/grant dicabut → 403, peta dihapus tidak tampil & tidak terunduh
  (404 tanpa audit), versi lama tidak terjangkau, respons tanpa nama pengunggah/kunci objek; verify r5h49 bagian O (akun Subbagsumda);
  browser 1440/390.
- **Kontrak & dokumen:** API-CONTRACT § R5H49 (sub-bagian beranda), DEVIATIONS C29.
- **Risiko:** semua akun operasional dapat melihat seluruh peta aktif (keputusan B1); pembatasan per unit di luar cakupan.

### Hasil R5H49b (2026-12-10)

- Backend `createPetaProsesBerandaRouter` (peta-proses.js) di `/api/v1/beranda/peta-proses`; frontend tombol **PETA PROSES** (ikon
  flow) di antara SPIP dan KALENDER + `PetaProsesBerandaR5H49.tsx` (cari, daftar, Lihat/Unduh, pratinjau perbesar/geser atau PDF).
- `npm test` 170/170 (test baru `beranda-peta-proses-hak.test.js`), suite keamanan **49/49** (x28 bagian 12: Urmin tanpa hak peta bisa
  lihat/unduh, peta dihapus/versi lama 404 tanpa audit, menu Subbagbinfung tetap 403, mutasi tanpa jejak, anonim 401, Superadmin/tanpa
  grant/grant di unit lain/`must_change_password`/role nonaktif/grant dicabut 403), verify R5H49 **58/58** (bagian O: Kasubbagsumda),
  `npm run build` frontend lulus.
- Browser Edge sebagai Kasubbagsumda: 1440 (7 tombol sebaris, daftar, pratinjau PNG) dan 390 (3 kolom, kartu daftar). Konsol hanya galat
  lama (avatar 404, executive 403).
- Tanpa migrasi, tanpa permission baru; golden tidak berubah oleh R5H49b.

### /review R5H49b (2026-12-10)

| # | Temuan | Tindakan |
|---|---|---|
| W1 | Blok kontrak R5H49b terselip di tengah butir R5H49 (terbaca memakai PERMIT_SQL Binfung + mengubah golden) | blok dipindah ke sesudah butir "Golden" |
| D1 | `hakBeranda` tidak mengecek unit aktif | `JOIN sdl_org_units ou … AND ou.is_active` |
| D2 | `HEAD` unduh membuka berkas + menulis audit | 405 `method_not_allowed` (`Allow: GET`) sebelum query |
| D3 | Predikat tidak menuntut permission | dibiarkan sesuai B1; dicatat di kontrak + C29 |
| D4 | Kontrak kurang: rollback, kode galat, id bukan UUID, pratinjau = unduhan | API-CONTRACT dilengkapi |
| D5 | Dokumen rencana menyebut `PERMIT_BERANDA` / "unit mana pun" | diselaraskan (`hakBeranda`, unit aktif yang diikuti, `maksUkuran`) |
| D6 | Kasus uji kurang | x28 bagian 12: HEAD 405 tanpa audit, `%`/`_` bukan wildcard, q/page/size tidak sah 400, versi terbaru (daftar, byte, audit), Superadmin ber-grant ditolak predikat + mode demo, grant ber-role superadmin, kedaluwarsa, unit nonaktif, akun nonaktif (401), PUT/DELETE/POST tepat 404, header CSP sandbox + no-store; test unit 404 dikunci + HEAD |

Sesudah perbaikan: `npm test` 171/171, suite keamanan 49/49, verify R5H49 58/58 di DB dev (image API dibangun ulang), `npm run verify` lulus.

