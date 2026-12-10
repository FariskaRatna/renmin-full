# R5H48 — Subbagbinfung: ABK (impor Rekapitulasi SI ABK)

Status: **/review selesai 2026-12-09 — perbaikan + merge `main` (R5H45, R5H46) lulus uji ulang; siap PR** (belum di-push; deploy butuh "Izinkan migrasi" 090 + 091). Rencana + K1–K15 disetujui pemilik ("lanjutkan ke /implementasi"). Worktree `D88/sdl-binfung`, branch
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

## Rencana Implementasi

Nomor: migrasi **091**, skenario **x27**, DEVIATIONS **C28**, tabel berkas R6C prefix **`bf-ab`**.

### 1. Backend dan rollback

Express saja: mount `v1.use('/subbagbinfung/abk', operational, createAbkRouter({ pool, config, files }))` di `src/app.js`
setelah SPIP. `infra/Caddyfile:25-31` sudah meneruskan `/api/*` ke Express; Caddyfile tidak berubah. Rollback = image Express
sebelumnya (bukan Go):

| Di-rollback | Data | API | Menu | Object storage |
|---|---|---|---|---|
| Backend + frontend | tabel `sdl_binfung_abk_*`, baris ledger 091, permission tetap (`verify()` hanya memeriksa MANIFEST image) | `/abk/*` → 404; registry tetap | menu ABK kembali ke register lama | objek `bf-ab/` tidak disentuh pembersih lama |
| Frontend saja | utuh | hidup, tidak dipanggil | register lama | — |
| Backend saja | utuh | `/abk/capabilities` 404 | halaman "Modul ABK tidak tersedia"; sumber dashboard ABK gagal, lainnya tampil | — |

### 2. Kontrak API (prefix `/api/v1/subbagbinfung/abk`, guard operasional)

Endpoint lama tidak berubah (`/subbagbinfung/registry` termasuk `kind=abk`, Engine B). Baru, dicatat di API-CONTRACT § R5H48:

| # | Method & path | Hak | Ringkas |
|---|---|---|---|
| E1 | `GET /capabilities` | — | `{canRead,canImpor,maksUkuran:5242880,maksKesatuan:300,ambang:0.9,toleransiPersentase:0.005,tipe:['xlsx']}` |
| E2 | `GET /impor?tahun=&ditarik=1&page=&size=` | read | snapshot: `{id,judul,sheet,periodeTeks,periodeAwal,periodeAkhir,tahun,jumlahBaris,jumlahKelompok,jumlahPeringatan,jumlahKurang90,total:{…},filename,size,createdAt,createdByName,ditarik…,version}` |
| E3 | `POST /impor?mode=pratinjau[&sheet=]` | read + impor | tanpa menulis apa pun; `{sidik,harap,berkas,sheet,sheets,judul,periode,total,jumlahDihitung,kelompok[subtotal],baris,kurang90,galat,peringatan,pembanding,kesatuanBaru,kesatuanHilang,duplikat,bisaDisimpan}` |
| E4 | `POST /impor?mode=simpan&sidik=&harap=[&sheet=]` | read + impor | berkas yang sama → 201 `{item}` |
| E5 | `GET /impor/:id` | read | `{item,ambang,kelompok:[{urut,nama,subtotal,baris:[…,kurang90]}],kurang90}`; snapshot dihapus tetap 200 |
| E6 | `GET /impor/:id/berkas` | read | Excel asli, attachment + nosniff + CSP sandbox + no-store; audit |
| E7 | `POST /impor/:id/hapus` | impor | `{alasan?,version}` → `{ok:true}` (soft) |

Urutan E3/E4: guard → `need(read)`+`need(impor)` (403 sebelum body) → query strict (`mode,sheet,sidik,harap`) → (simpan) pra-cek
`batas_snapshot` 409 → `readSingleFile` (413 `file_too_large`, 400 `one_file_required`/`invalid_body`) → nama `.xlsx` →
(simpan) sha ≠ sidik 409 `berkas_berubah` → `tipeBerkasDariIsi` (makro/ActiveX/externalLinks/OLE → 400 `invalid_file_type`)
→ urai (400 `bukan_xlsx`/`sheet_tidak_ditemukan`/`kolom_wajib_hilang`/`kolom_ganda`, 413 `terlalu_banyak`) → pratinjau 200;
simpan: galat → 400 `berkas_bergalat`, kunci evidence → 503 → `simpanLampiran` (objek sebelum transaksi) → transaksi:
advisory lock, `sudah_diimpor` 409, batas ulang, `harap` dihitung ulang ≠ → 409 `pratinjau_kedaluwarsa`, INSERT + audit → 201.
E5–E7: id bukan UUID / tanpa hak → 404; E6 segel rusak → 503; E7 `sudah_ditarik`/`version_conflict` 409.

### 3. Migrasi 091 `db/migrations/091_binfung_abk.sql`

Aditif saja (CREATE TABLE/INDEX + INSERT permission/grant), tanpa ALTER/CASCADE/`UPDATE `/registry.

- **`sdl_binfung_abk_impor`**: judul, sheet, periode_teks, periode_awal/akhir (DATE), tahun (= tahun akhir, CHECK), total
  (kesatuan, beban_kerja NUMERIC(20,4), jumlah_waktu NUMERIC(20,4), jumlah_input INT, dsp INT, persentase NUMERIC(12,6) null ⇔
  dsp 0), jumlah_baris (1–1000), jumlah_kelompok, jumlah_peringatan, filename, size_bytes (≤ 5 MB), sha256 (hex 64), body
  (envelope SDL1) XOR storage_key, ditarik_*, created_by/at, version. UNIQUE storage_key; UNIQUE sha256 WHERE ditarik_at IS NULL
  (K4); index daftar (periode_akhir DESC, created_at DESC).
- **`sdl_binfung_abk_baris`**: impor_id (FK RESTRICT), urut, baris_excel, kelompok, kelompok_urut, nomor, kesatuan (1–150),
  beban_kerja, jumlah_waktu, jumlah_input, dsp, persentase (null ⇔ dsp 0); UNIQUE (impor_id, urut), UNIQUE (impor_id,
  lower(kesatuan)), index (impor_id, persentase).
- Permission `subbagbinfung.abk.read` ("Lihat rekap ABK Subbagbinfung"), `subbagbinfung.abk.impor` ("Impor rekap ABK dari Excel
  SI ABK dan hapus hasil impor"); grant op/staf/kasubbag read+impor, kabag read (7 pasangan).
- MANIFEST + `'sql/091_binfung_abk.sql'`; `FILE_TABLES_SESUDAH_074` + `storage/tabel.js` `sdl_binfung_abk_impor: { prefix: 'bf-ab' }`;
  seed sama; test 091 di `migrations.test.js` (pola 090: pernyataan/tabel yang boleh, 2 CREATE TABLE, larangan, permission/grant
  persis, uji mutasi, seed).

### 4. Otorisasi

PERMIT_SQL Binfung (`subbagbinfung/umum.js`), bukan Engine A/B; tanpa scope per kesatuan dan tanpa klasifikasi. Hak baca hanya
`abk.read` (`argHak = [actor, [P.read]]`), diulang di WHERE: E2 count + daftar; E3/E4 query duplikat & pembanding; E5 header lalu
baris (`JOIN impor … AND hakBaca`); E6 baris berkas sebelum object storage. E7 `need(impor)` + `FOR UPDATE`. Daftar < 90% dan
subtotal dihitung di JS dari baris yang sudah lolos hak (turunan data, bukan penyaringan hak). Audit daftar putih
`tahun, jumlah, version`; subject = id snapshot; pratinjau tidak diaudit.

### 5. Struktur kode

- `src/modules/subbagbinfung/abk-urai.js` — **fungsi murni**: `bacaBukuAbk(buf,{sheet})` (sheet dipilih berdasarkan header,
  ≤ 10 sheet; T1), `uraiAbk(rows,…)` → `{judul,periode,total,kelompok,baris,galat,peringatan}`, `daftarKurang90`, `subtotal`,
  `KOLOM_ABK` (judul ternormal; kolom tanpa judul di kanan NO = nomor). Baris: tanpa angka + satu teks = judul kelompok;
  `DENSUS 88 (AT POLRI)` = total; kesatuan terisi = data. Angka: sel angka atau teks `\d+([.,]\d+)?`; pola ribuan → galat
  `angka_ambigu`; negatif/bukan bulat/kosong/`#VALUE!` → galat; `#DIV/0!` pada DSP 0 → null. Rumus tidak pernah dievaluasi
  (hanya nilai cache); teks berawalan `= + @` → galat `teks_tidak_sah`. Periode `YYYY/M[/D] - YYYY/M[/D]`. Validasi sesuai A6
  (toleransi K2) + K3, K6. Nilai ke pg sebagai teks kanonik `::numeric`.
- `abk.js` (router E1, E2, E5–E7) + `abk-impor.js` (E3/E4, pola `kgb-impor.js`: pratinjau READ ONLY + timeout 10 s, INSERT via
  `unnest`). Dipakai ulang tanpa diubah: `xlsx-baca.js`, `personel-normalisasi.js` (`cariJudul`, `normJudul`), `berkas-aman.js`,
  `multipart.js`, `lampiran.js`, `storage/files.js`, `BODY_LIMITS.SUMDA_IMPOR`.
- Frontend `BinfungAbkR5H48.tsx/.css`: tab **Rekap** (pemilih snapshot per tahun → baris total Densus 88 → tabel per kelompok
  dengan subtotal → tabel "Kesatuan di bawah 90%", penanda emas tipis) dan **Riwayat impor** (unduh berkas asli, hapus);
  `ImporAbkDialog` (pilih → pratinjau dengan galat/peringatan/kesatuan baru-hilang/duplikat → simpan). Kabag tanpa tombol
  impor/hapus. `App.tsx`: menu `abk` merender `BinfungAbkR5H48` (posisi tetap paling bawah), import `BinfungR5C` dihapus (berkas
  tetap). `SmartUnitDashboard.tsx:36`: sumber ABK → `/abk/impor?size=100` (K8).

### 6. Berkas

Baru: migrasi 091; `abk.js`, `abk-impor.js`, `abk-urai.js`; `test/binfung-abk-urai.test.js`, `test/binfung-abk-hak.test.js`;
`verify/r5h48-binfung-abk.js`; `security/scenarios/r5h48.js`; `BinfungAbkR5H48.tsx/.css`. Diubah: `app.js`,
`migrations/index.js`, `safety.js`, `storage/tabel.js`, `seed-bagrenmin.js`, `migrations.test.js`, `security/index.js`,
API-CONTRACT, DEVIATIONS (C28), MIGRATION-PLAN, R2D5, `App.tsx`, `SmartUnitDashboard.tsx`, dokumen ini, CLAUDE.md (persetujuan
pemilik). Tidak disentuh: Go, Caddyfile/compose/vite, `xlsx-baca.js`/`multipart.js`/`payload.js`, `umum.js`, `berkas-aman.js`,
`unitwork/binfung.js` + registry, `BinfungR5C.tsx`, harness, migrasi 001–090.

### 7. Pengujian

- `npm test`: pengurai (header/sheet, kelompok 12/5/15/14, total, periode, angka, DSP 0, persentase > 1, toleransi, kesatuan
  ganda, formula, 301 baris → 413, deterministik, `daftarKurang90`, `subtotal`); hak (pool tiruan: `hakBaca` dengan `[abk.read]`
  di E2/E3/E5/E6; 403 tanpa query data/body); migrasi 091 + seed; registri berkas.
- `verify/r5h48-binfung-abk.js` A–M: capabilities; pratinjau tanpa jejak; simpan 201 (46 baris, 4 kelompok); `berkas_berubah`,
  `pratinjau_kedaluwarsa`, `sudah_diimpor`; snapshot kedua; subtotal & < 90%; berkas bergalat; hapus & impor ulang; unduh
  byte-identik; audit daftar putih; Kabag baca saja; batas 403-sebelum-413; s3 `bf-ab/`; registry lama tetap; sumber dashboard.
- x27: guard tanpa jejak (anonim, Superadmin + demo, unit lain, tanpa keanggotaan, permission Binfung lain); read tanpa impor →
  403 sebelum body; CSRF/Origin; strict; berkas berbahaya (polyglot, makro, externalLinks, zip terenkripsi/bom, DTD, relasi `../`,
  `<script>` sebagai teks, formula); id silang 404 tanpa audit unduh; CHECK DB; kunci evidence kosong 503; s3 + pembersih;
  balapan dua simpan → satu 201 satu 409; pencabutan. Suite 46/46 → **47/47**.
- Golden: hanya n:127/128 (2 permission + 7 grant) → rekam ulang sekali bersama 090. n:38–42 tidak terdampak.
- Browser 1440/390 dengan berkas DUMMY asli.

### 8. Urutan commit

1 docs rencana + C28 · 2 migrasi 091 + MANIFEST + registri + seed + test · 3 pengurai + test unit · 4 router + test hak ·
5 verify + x27 · 6 API-CONTRACT · 7 frontend + dashboard · 8 hasil /verifikasi (+ CLAUDE.md setelah disetujui).

### 9. Risiko dan keputusan pemilik

| # | Hal | Usulan |
|---|---|---|
| K1 | Batas | Berkas ≤ 5 MB; ≤ 300 kesatuan; ≤ 1000 baris; ≤ 20 kelompok; ≤ 10 sheet diperiksa |
| K2 | Toleransi cocok | Persentase ±0,005; total: kolom bulat persis, desimal ±0,01, persentase ±0,005 — semuanya **peringatan** |
| K3 | Skala persentase | Pecahan (0,8696); bila semua ≈ 100× hasil hitung (skala 0–100) → **galat** `skala_persentase`, tidak menebak |
| K4 | Impor duplikat | Berkas identik dengan snapshot aktif → ditolak 409 `sudah_diimpor`; setelah dihapus boleh diimpor ulang |
| K5 | Periode sama, berkas beda (koreksi) | Boleh, dengan peringatan `periode_sudah_ada`; yang lama dihapus manual |
| K6 | DSP 0 | Persentase null, dikecualikan dari < 90%, peringatan |
| K7 | Tahun | Tahun = tahun akhir periode; lintas tahun & judul beda → peringatan; pemilih snapshot dikelompokkan per tahun |
| K8 | Dashboard Binfung | Sumber ABK diganti snapshot impor (register lama tidak tampil lagi, sesuai A10) |
| K9 | Kesatuan baru/hilang | Ditampilkan di pratinjau sebagai informasi (bukan galat) dibanding snapshot terbaru |
| K10 | Hapus snapshot | Soft, oleh pemegang impor, alasan opsional, tanpa pulihkan; berkas asli tetap terunduh |
| K11 | Batas jumlah snapshot | 300 **aktif** dan 1000 total termasuk dihapus → 409 `batas_snapshot` (diubah /review D3) |
| K12 | Pembulatan | Persentase tampil 2 desimal; di daftar < 90% dipotong (bukan dibulatkan) agar 0,89996 tidak tampil "90,00%" |
| K13 | Baris tanpa kelompok / teks kaki | Kelompok kosong + peringatan; kelompok tanpa baris dibuang + peringatan |
| K14 | Selisih personel menuju 90% | **Tidak** dibuat (aturan bisnis baru) kecuali Kakak minta |
| K15 | Teks berawalan `= + @` | Galat `teks_tidak_sah` |

Risiko teknis: format sel ekspor SI ABK asli (T2) — **sudah dicek** dengan berkas DUMMY lewat `bacaXlsx` saat /fitur: 53 baris
terbaca, angka sebagai sel angka, persentase pecahan; tetap diuji ulang di verify. Konflik gabung dengan R5H46 (T6).

Temuan (masuk C28): T1 `xlsx-baca.js:96-97` sheet hanya dipilih menurut nama → pengurai mencoba ≤ 10 sheet; T2
`xlsx-baca.js:108-116` sel tanpa `r`/rumus tanpa cache dilewati; T3 `SmartUnitDashboard.tsx:36` dashboard masih membaca
registry; T4 `personel-normalisasi.js:47,53` pengurai Sumda dipakai ulang (HttpError sama); T5 `berkas-aman.js:131` externalLinks
ditolak → pesan UI; T6 `tabel.js:44`/`safety.js:52`/MANIFEST bersinggungan dengan R5H46 (urutan `deepEqual`); T7 CLAUDE.md belum
mencatat 090/091; T8 register lama Engine B vs modul baru PERMIT_SQL — jangan disatukan; T9 audit KGB memakai sidik sebagai
subject, ABK memakai id snapshot.

## Hasil implementasi (2026-12-09)

| Commit | Isi |
|---|---|
| e05ecd7 | migrasi 091, MANIFEST, `FILE_TABLES` + `storage/tabel.js` (`bf-ab`), seed, test 091 + seed |
| 99fb775 | `abk-urai.js` (pengurai murni) + `test/binfung-abk-urai.test.js` (8 test) + pembuat buku uji |
| 15b6af0 | `abk.js` + `abk-impor.js` (7 rute), mount `app.js`, `test/binfung-abk-hak.test.js` (uji mutasi: hakBaca dibuang dari unduh → merah) |
| 7dc89f8 | skenario keamanan x27; pembuat buku uji dipindah ke `src/` |
| ede99a4 | `verify/r5h48-binfung-abk.js` bagian A–M |
| fc63be0 | frontend `BinfungAbkR5H48.tsx/.css`, `App.tsx` (menu ABK), sumber dashboard |
| (docs) | API-CONTRACT § R5H48, DEVIATIONS C28, MIGRATION-PLAN, R2D5 x27, dokumen ini |

Gerbang saat /implementasi: `npm test` 149/149 · suite keamanan **47/47** (x27 lulus) · `npm run build` frontend lulus ·
pengurai atas berkas DUMMY asli: 46 kesatuan, 4 kelompok, total, 22 kesatuan < 90%, 4 peringatan `total_tidak_cocok` (data dummy).
Gerbang DB dev, golden, dan browser: lihat § /verifikasi.

## Menyimpang dari rencana

- **Pembuat buku uji** di `src/modules/subbagbinfung/abk-buku-contoh.js` (bukan `verify/`): `verify/` tidak ikut image
  security-test maupun stage `npm test`; hanya `src/` yang ada di ketiganya.
- **`canImpor` = read ∧ impor** di capabilities (impor butuh keduanya); hapus snapshot tetap hanya `abk.impor` (E7, rencana).
- **Kunci komponen frontend** per tab (`abk:<tab>`), pilihan snapshot lewat `?id=`; tab riwayat `/subbagbinfung/abk/riwayat`.
- **Persentase tampil dipotong dua desimal di semua tabel** (bukan hanya daftar < 90%, K12), agar baris bertanda < 90% tidak
  pernah tampil "90,00%".
- **`berkas-aman.js` diubah** (rencana: tidak disentuh), disetujui pemilik 2026-12-09 saat /verifikasi: ekspor SI ABK asli
  memuat `xl/printerSettings/printerSettings1.bin` dan ditolak larangan `.bin`. Hanya jalur persis
  `(xl|word|ppt)/printerSettings/printerSettingsN.bin` yang dikecualikan (berlaku untuk semua unggahan Binfung); makro, ActiveX,
  OLE, dan `.bin` lain tetap ditolak (`test/berkas-aman.test.js`, x27).

## /verifikasi (2026-12-09)

Izin pemilik: "lakukan /verifikasi ya". DB dev sudah 090 (container Kendaraan berjalan, image `sdl-r5h46-kendaraan-cadangan-*`);
cadangan `D88/_cadangan-db/sdl_root_dev-sebelum-091-r5h48-20261209.dump`; `--migrate` applied 1 (091), skipped 88.

| Gerbang | Hasil | Catatan |
|---|---|---|
| `npm test` | lulus 151/151 | + `berkas-aman.test.js` |
| `npm run verify` | lulus | paritas email 16/16 |
| verify R5H48 | **46/46** | 3 snapshot, semuanya objek `bf-ab/` |
| regresi verify R5H47 / R5H45 / R5H41 / R5H38 | 116 · 81 · 121 · 140 | diulang setelah perubahan `berkas-aman.js` |
| Suite keamanan | **47/47** | x27 lulus (+ printerSettings) |
| Build frontend | lulus | |
| Golden compare | 299/301 | beda hanya n:127/128 (permission ABK baru) → rekam ulang pemilik; DB dipulihkan sesudah `seed-docs` |
| Browser Edge 1440/390 | lulus setelah perbaikan | **berkas DUMMY asli** ditolak `invalid_file_type` (printerSettings) → diperbaiki 95dfac5; lalu pratinjau 46 kesatuan / 4 kelompok / total 91,86% / 22 < 90% / 4 peringatan total, simpan, rekap per kelompok + daftar < 90%. Gaya baris total/kelompok dirapikan d02d5ae |

## /review (2026-12-09)

`migration-guard` + `security-reviewer` atas `576fa10..HEAD`.

| # | Temuan | Tindakan |
|---|---|---|
| W1 (keamanan) | DoS: sampai 10 sheet dibaca ulang, anggaran inflate per panggilan → 12,25 s / permintaan (benchmark) | anggaran bersama 16 MB per permintaan, target ganda dicoba sekali, daftar sheet dari workbook.xml saja → 21 ms; x27 + test unit |
| W2 (kontrak) | Pengecualian printerSettings mengubah perilaku unggahan menu lain tanpa catatan API-CONTRACT | § R5H38, § R5H41, § R5H48 + tabel rollback + baris C28 |
| D1 | Nama sheet aneh → 503 / pratinjau "bisa disimpan" palsu | 400 `sheet_tidak_sah` |
| D2 | Hapus hanya `abk.impor` | read + impor (x27 + unit test) |
| D3 | Kuota menghitung yang dihapus → bisa dihabiskan | aktif ≤ 300, total ≤ 1000 |
| D5 | printerSettings bisa dipersempit | relasi wajib bertipe printerSettings, ≤ 64 KB |
| D6 | Verify Perpol belum diulang | dijalankan setelah merge `main` |
| D7 | `main` sudah berisi R5H45 + R5H46 | merge `main` ke branch (10 berkas konflik terpetakan) |
| D8 | Dokumen basi | dirapikan |
| D4 | `officeAman` tidak menolak koneksi data/`macrosheet` (celah lama) | rilis terpisah |

Sesudah perbaikan: `npm test` 153/153, suite keamanan 47/47.

**Sesudah merge `origin/main` (9a71aff; R5H45 PR #21 + R5H46 PR #22):** `npm test` 154/154 · suite keamanan **48/48** (x25 R5H46,
x26 R5H47, x27 R5H48) · build frontend lulus · DB dev (089/090/091, `--migrate` 0 diterapkan) dengan image gabungan: verify R5H48 46,
R5H47 116, R5H46 108, R5H45 81, R5H44 72, **R5H43 Perpol 121 (D6)**, R5H41 121, R5H38 140 — semua lulus; `npm run verify` 16/16.
Container dev dikembalikan ke image R5H46 Kendaraan; tidak ada data uji tertinggal.

