# R5H47 — Subbagbinfung: menu SPIP (data dukung per organisasi dan uraian)

Status: **/review selesai 2026-12-09 — tanpa temuan Wajib tersisa, siap PR** (belum di-push; deploy butuh "Izinkan migrasi"). Worktree `D88/sdl-binfung`,
branch `feat/r5h47-binfung-spip` (semula `feat/r5h46-binfung-spip`, diganti nama setelah D0), dibuat dari
`feat/r5h45-binfung-perkap-sop` 31ee086. Nomor final (D0, disetujui pemilik 2026-12-08): **R5H47 · migrasi 090 · skenario x26 ·
DEVIATIONS C27**; 089/x25/C26 milik R5H46 Kendaraan.

## Kebutuhan (kata pemilik)

> "selanjutnya kita beralih ke menu SPIP ya, jadi di menu SPIP itu ada pilih organisasinya (setiap bagian saja (bag, dit, atau
> profos), uraiannya 1.1 lalu tingkat dibawahnya (1, 2, 3), baru kemudian upload data dukungnya, lalu saat upload itu tambah field
> nama kegiatan sama klasifikasinya (undangan, sprin atau yang lain), terkait uraian itu nanti ada listnya sih cuma belum dapat
> sampai saat ini, nanti tinggal ditambahkan kalau misalkan aku udah dapat datanya"

Jawaban klarifikasi (2026-12-08):
1. Menu: "ganti nama menjadi SPIP saja, RB dihapus saja".
2. Per tahun penilaian: ya.
3. Hak: seperti Perkasatfung (Operator/Staf unggah; Kasubbag juga + kelola daftar organisasi dan uraian; Kabag baca; tanpa alur persetujuan).
4. Unggahan: klasifikasi daftar tetap, satu kegiatan boleh banyak berkas, berkas bisa diganti versinya.

## Keputusan

| # | Topik | Keputusan | Sumber |
|---|---|---|---|
| S1 | Menu | Menu "Reformasi Birokrasi & SPIP" diganti **"SPIP"** di posisi yang sama (di atas ABK). Register RB lama (`registry kind=rb`) **tidak lagi tampil**; datanya tetap di database, tidak dihapus. Alamat lama `/subbagbinfung/rb` dialihkan ke `/subbagbinfung/spip` | Pemilik (1) |
| S2 | Struktur | **Tahun → Organisasi → Uraian (kode mis. `1.1`) → Butir (nomor 1, 2, 3 di bawah uraian) → Kegiatan data dukung → Berkas** | Pemilik |
| S3 | Tahun | Data dukung dicatat per tahun penilaian (2000–2100). Tahun berikutnya mulai kosong; tahun lalu tetap terbaca | Pemilik (2) |
| S4 | Organisasi | Master **organisasi** di dalam menu SPIP: nama + jenis **Bag / Dit / Profos** + urutan. Satu daftar untuk semua tahun. Organisasi yang tidak dipakai lagi **dinonaktifkan** (tidak dihapus bila sudah punya data dukung) | Pemilik + usulan |
| S5 | Uraian dan butir | Master **uraian** (kode teks bebas mis. `1.1`, judul, urutan) dan **butir** per uraian (nomor 1, 2, 3 …, teks). Daftar awal **kosong**; diisi Kasubbag lewat aplikasi saat datanya sudah ada. Sama untuk semua organisasi dan semua tahun; uraian/butir yang tidak dipakai dinonaktifkan agar data tahun lalu tetap terbaca | Pemilik + usulan |
| S6 | Kegiatan data dukung | Satu **kegiatan** = tahun + organisasi + butir + **nama kegiatan** + **klasifikasi**. Satu butir boleh punya banyak kegiatan | Pemilik |
| S7 | Klasifikasi | Daftar tetap: **Undangan, Sprin, Notulen, Absen, Foto dokumentasi, Laporan, Lainnya** | Pemilik (4) |
| S8 | Berkas | Satu kegiatan boleh banyak berkas (PDF, JPG, PNG, DOCX/XLSX/PPTX tanpa makro; ≤ 10 MB), berkas bisa diganti versinya (versi lama tetap terunduh) dan dihapus lunak (ditarik). Pemeriksaan isi dan penyegelan sama dengan lampiran Perkasatfung; ikut object storage R6C (prefix baru) | Pemilik (4) + usulan |
| S9 | Status | **Tanpa** alur persetujuan atau pengesahan | Pemilik (3) |
| S10 | Hak akses | Permission baru `subbagbinfung.spip.read`, `.manage` (catat kegiatan dan berkas), `.master` (kelola organisasi, uraian, butir). Operator & Staf Subbagbinfung: read + manage; Kasubbagbinfung: read + manage + master; Kabagrenmin: read | Pemilik (3) |
| S11 | Riwayat dan audit | Riwayat per kegiatan (dibuat, diubah lama → baru, berkas ditambah/diganti/ditarik, kegiatan ditarik); audit `subbagbinfung.spip` tanpa teks bebas | Usulan (pola R5H38) |
| S12 | Tampilan | Halaman SPIP: pemilih tahun + organisasi di atas, lalu daftar uraian → butir (bisa dilipat) dengan jumlah kegiatan/berkas per butir; klik butir membuka daftar kegiatannya + tombol unggah. Tab terpisah **"Daftar uraian & organisasi"** hanya untuk pemegang `master` | Usulan (rinci di /rencana, ikut DESIGN-BRIEF) |

## Alur

```
SPIP ─► pilih Tahun (bawaan tahun berjalan) ─► pilih Organisasi (Bag … / Dit … / Profos)
     ─► Uraian 1.1 ─► Butir 1, 2, 3 …  (jumlah kegiatan & berkas per butir)
     ─► klik butir ─► daftar kegiatan ─► "Unggah data dukung": nama kegiatan + klasifikasi + berkas (boleh banyak)
                                     ─► ubah / ganti versi berkas / tarik berkas / tarik kegiatan, riwayat
Kasubbag ─► tab "Daftar uraian & organisasi": tambah/ubah/nonaktifkan organisasi, uraian, butir
```

## Backend yang melayani

Express saja (Go pensiun sejak R6A). `infra/Caddyfile` meneruskan seluruh `/api/*` ke `api-express`; tidak ada perubahan Caddyfile.

## Endpoint baru / berubah

Prefix baru `/api/v1/subbagbinfung/spip` (dirinci di /rencana dan dicatat di `apps/backend-express/docs/API-CONTRACT.md` § R5H47):

| Kelompok | Rute (perkiraan) | Hak |
|---|---|---|
| Capabilities | `GET /capabilities` (hak, klasifikasi, batas) | apa saja |
| Master | `GET/POST /organisasi`, `PATCH /organisasi/:id`; `GET/POST /uraian`, `PATCH /uraian/:id`; `POST /uraian/:id/butir`, `PATCH /butir/:id` | baca: read · ubah: master |
| Ringkasan | `GET /ringkasan?tahun=&organisasi=` (uraian → butir + jumlah kegiatan/berkas) | read |
| Kegiatan | `GET /kegiatan?tahun=&organisasi=&butir=`, `POST /kegiatan`, `GET/PATCH /kegiatan/:id`, `POST /kegiatan/:id/tarik`, `GET /kegiatan/:id/riwayat` | read / manage |
| Berkas | `POST /kegiatan/:id/berkas` (multipart), `POST …/berkas/:bid/versi`, `GET …/berkas/:bid/versi`, `GET …/berkas/:bid/versi/:n/berkas`, `POST …/berkas/:bid/tarik` | read / manage |

Endpoint lama tidak berubah. `GET /subbagbinfung/registry?kind=rb` tetap ada (hanya tidak dipakai menu); harness n:38–42 tidak terdampak.

## Migrasi 090 (perkiraan)

`db/migrations/090_binfung_spip.sql`, berkas baru + baris MANIFEST:
- Tabel baru: `sdl_binfung_spip_organisasi`, `sdl_binfung_spip_uraian`, `sdl_binfung_spip_butir`, `sdl_binfung_spip_kegiatan`,
  `sdl_binfung_spip_berkas`, `sdl_binfung_spip_berkas_versi`, `sdl_binfung_spip_riwayat` (± 7 tabel; angka CLAUDE.md berubah).
- CHECK: jenis organisasi `bag|dit|profos`, klasifikasi daftar tetap, tahun 2000–2100; unik: nama organisasi, kode uraian,
  (uraian, nomor butir). FK RESTRICT dari kegiatan ke organisasi/butir (master yang sudah dipakai tidak bisa dihapus).
- Tabel versi berkas didaftarkan ke object storage R6C (`storage/tabel.js` + `R6C_FILE_TABLES`/`FILE_TABLES_SESUDAH_074` di `safety.js`).
- Tiga permission + grant ke `br_op_subbagbinfung`, `br_staf_subbagbinfung`, `br_kasubbagbinfung`, `br_kabagrenmin`; seed ikut.
- Tanpa UPDATE/DELETE data lama; data registry `kind=rb` tidak disentuh. Daftar organisasi dan uraian **tidak** diisi migrasi.

## Otorisasi

Bukan engine A atau B: Binfung memakai `PERMIT_SQL`/`permitPredikat` (`subbagbinfung/umum.js`), sama seperti R5H38–R5H45.
- Setiap rute: `need(spip.read|manage|master)` di SQL; query baca mengulang hak baca di WHERE (pola R5H43 R9).
- Tidak ada scope per organisasi (semua pemegang hak SPIP melihat semua organisasi; organisasi bukan akun di sistem).
- Berkas: unduh menegakkan `spip.read` di query yang sama yang mengambil baris versi, sebelum object storage dan audit.
- Superadmin ditolak (guard operasional).

## Rencana uji

- **Verify** `verify/r5h47-binfung-spip.js` (prefix `UJI-R5H47-`): master (tambah/ubah/nonaktif organisasi, uraian, butir; unik;
  master terpakai tidak bisa dihapus); alur tahun → organisasi → butir → kegiatan + 3 berkas → ganti versi (versi lama
  byte-identik) → tarik berkas/kegiatan; ringkasan per butir; pemisahan per tahun dan organisasi; riwayat; audit tanpa teks bebas;
  Kabag baca saja; Operator mengubah master → 403.
- **Skenario keamanan x26**: guard (anonim, Superadmin, unit lain, tanpa keanggotaan unit, baca saja, must_change_password,
  CSRF/Origin) tanpa jejak; manage tanpa master → 403 di master; IDOR berkas/versi lintas kegiatan → 404; berkas berbahaya ditolak;
  body strict; pencabutan grant.
- **Penjaga migrasi** (`npm test`): manifes 090, CREATE TABLE baru, tanpa CASCADE.
- **Harness golden**: n:127/128 (`/admin/permissions`, `/admin/roles`) berubah lagi → rekam ulang.
- **Browser**: menu SPIP menggantikan RB & SPIP; alur unggah; tab master; 1440/390; persetujuan UI pemilik.

## Di luar cakupan

- Isi daftar uraian dan organisasi (menunggu data pemilik; diisi lewat aplikasi).
- Penilaian/skor SPIP, bobot, maturitas, atau rekap nilai.
- Alur persetujuan/verifikasi data dukung (S9).
- Akses langsung oleh Bag/Dit/Profos (mereka bukan pengguna sistem).
- Menghapus data register RB lama dari database (hanya disembunyikan dari menu).
- Impor massal uraian dari Excel (bisa jadi rilis lanjutan bila daftar uraiannya panjang).

## Rencana Implementasi

> **Prasyarat 0 — nomor bentrok.** Branch `feat/r5h47-sumda-kendaraan` (worktree `sdl-express`) sudah memakai
> R5H46, migrasi 089 (`089_sumda_kendaraan.sql`), DEVIATIONS C26, skenario x25, dan tabel berkas ke-25
> (`sdl-express/apps/backend-express/src/migrations/index.js:140`, `security/index.js:115-116`, `docs/DEVIATIONS.md:94`).
> Usulan: SPIP menjadi **R5H47 · 090 · C27 · x26 · tabel berkas ke-26**, diputuskan sebelum `--migrate` pertama
> (ledger dicatat per nama berkas). **Diputuskan pemilik 2026-12-08: R5H47 · 090 · C27 · x26**; nomor di bawah sudah diganti.

### 1. Backend dan rollback

- Hanya Express. `infra/Caddyfile` meneruskan seluruh `/api/*` ke `api-express`; Caddyfile tidak berubah.
- Rollback = image Express sebelumnya (tag `pre-r5h47-spip`), bukan Go. `verify()` hanya memeriksa MANIFEST image itu
  (`src/migrations/index.js:249-260`), jadi image lama menyala di atas DB 090. Tabel dan permission SPIP tetap ada tapi
  tidak dipakai; `/spip/*` → 404; menu kembali "Reformasi Birokrasi & SPIP" bila frontend ikut di-rollback, atau halaman
  SPIP menampilkan "Modul SPIP tidak tersedia" bila hanya backend. Objek `bf-sp/` tidak dikenal pembersih lama → tidak
  disentuh. Ambil `pg_dump -Fc` sebelum `--migrate`; migrasi murni aditif.

### 2. Kontrak API (prefix `/api/v1/subbagbinfung/spip`)

Endpoint lama tidak berubah (registry `kind=rb`, `opsi-dropdown rb-status`). Hanya data `/admin/permissions` dan
`/admin/roles` bertambah. Dicatat di `API-CONTRACT.md` § R5H47 setelah § R5H45. Guard operasional, validasi strict
(kunci asing 400, id bukan UUID 404), body JSON ≤ 32 KB, `no-store`.
Hak: **R** = read ∨ manage · **M** = manage · **K** = master · **RK** = read ∨ manage ∨ master.

| # | Method | Path | Hak | Ringkas |
|---|---|---|---|---|
| 1 | GET | `/capabilities` | — | canRead/canManage/canMaster, 7 klasifikasi, jenis organisasi, tipe berkas, batas, tahun berjalan |
| 2 | GET | `/tahun` | R | tahun yang sudah punya kegiatan |
| 3 | GET | `/organisasi?nonaktif=1&tahun=` | RK | daftar organisasi (+ jumlahKegiatan bila `tahun`) |
| 4–6 | POST · PATCH `/:id` · DELETE `/:id?version=` | `/organisasi` | K | 409 `nama_sudah_dipakai`, `version_conflict`, `master_terpakai` |
| 7 | GET | `/uraian?nonaktif=1` | RK | uraian beserta butirnya, urut 1.2 sebelum 1.10 |
| 8–10 | POST · PATCH · DELETE | `/uraian` | K | 409 `kode_sudah_dipakai`, `master_terpakai` (bila punya butir) |
| 11 | POST | `/uraian/:id/butir` | K | 409 `nomor_sudah_dipakai`, `master_nonaktif` |
| 12–13 | PATCH · DELETE | `/butir/:id` | K | 409 `master_terpakai` (bila punya kegiatan) |
| 14 | GET | `/ringkasan?tahun=&organisasi=` | R | pohon uraian → butir dengan jumlah kegiatan/berkas (tanpa yang ditarik) |
| 15 | GET | `/kegiatan?tahun=&organisasi=&butir=&q=&ditarik=1&page=&size=` | R | daftar kegiatan |
| 16 | POST | `/kegiatan` | M | `{tahun,organisasiId,butirId,nama,klasifikasi}`; 409 `master_nonaktif`/`batas_kegiatan` |
| 17 | GET | `/kegiatan/:id?ditarik=1` | R | detail + berkas + versi terbaru |
| 18 | PATCH | `/kegiatan/:id` | M | ubah nama/klasifikasi, pindah butir/organisasi/tahun (D3) |
| 19 | POST | `/kegiatan/:id/tarik` | M | hapus lunak |
| 20 | GET | `/kegiatan/:id/riwayat` | R | buat/ubah/tarik/berkas_tambah/berkas_versi/berkas_tarik |
| 21 | POST | `/kegiatan/:id/berkas` | M | multipart `file` ≤ 10 MB + `catatan?`; pdf/jpg/png/docx/xlsx/pptx |
| 22 | POST | `/kegiatan/:id/berkas/:bid/versi` | M | versi baru; 409 `batas_versi` |
| 23 | GET | `/kegiatan/:id/berkas/:bid/versi` | R | daftar versi |
| 24 | GET | `/kegiatan/:id/berkas/:bid/versi/:n/berkas` | R | unduh (`:n` 1–20 atau `terbaru`), attachment + nosniff + CSP sandbox, audit |
| 25 | POST | `/kegiatan/:id/berkas/:bid/tarik` | M | hapus lunak berkas; versi tetap tersimpan |

Rantai kepemilikan diperiksa di SQL (versi ∈ berkas ∈ kegiatan → selain itu 404). 403 mendahului 413; batas jumlah
diperiksa sebelum body dibaca dan diulang di bawah kunci. `version` kegiatan naik di setiap mutasi termasuk berkas.
Kode galat baru: `master_terpakai`, `master_nonaktif`, `nama_sudah_dipakai`, `kode_sudah_dipakai`, `batas_berkas`,
`batas_kegiatan`. Audit `subbagbinfung.spip.*` dengan metadata daftar putih (`tahun, klasifikasi, jenis, aktif, versi,
version, tipe`), tanpa nama/judul/teks/catatan/alasan. Object storage prefix `bf-sp/`.

### 3. Migrasi 090 `db/migrations/090_binfung_spip.sql`

Pola 084: hanya CREATE TABLE, CREATE INDEX, INSERT permission. Tanpa ALTER, tanpa CASCADE, FK `ON DELETE RESTRICT`,
tanpa `ON UPDATE` (penjaga menolak substring `UPDATE `), tanpa `;`/`--` di literal.

| Tabel | Inti |
|---|---|
| `sdl_binfung_spip_organisasi` | nama (2–150, unik case/spasi-insensitif), jenis ∈ bag/dit/profos, urutan, aktif, audit + version |
| `sdl_binfung_spip_uraian` | kode (1–20, unik), judul (3–500), urutan, aktif |
| `sdl_binfung_spip_butir` | uraian_id, nomor (1–999, unik per uraian), teks (3–1000), aktif |
| `sdl_binfung_spip_kegiatan` | tahun (2000–2100), organisasi_id, butir_id, nama (3–300), klasifikasi ∈ 7 kode, ditarik_* |
| `sdl_binfung_spip_berkas` | induk per kegiatan, ditarik_* |
| `sdl_binfung_spip_berkas_versi` | versi 1–20, tipe 6 jenis, ≤ 10 MB, sha256, `body` (envelope SDL1) XOR `storage_key` |
| `sdl_binfung_spip_riwayat` | peristiwa, ringkasan, detail JSONB, oleh, pada |

Permission `subbagbinfung.spip.read/.manage/.master`; grant: op/staf read+manage · kasubbag read+manage+master ·
kabagrenmin read. Master tidak diisi migrasi. Ikut berubah: MANIFEST; `FILE_TABLES_SESUDAH_074` di `safety.js` dan
`src/storage/tabel.js` (`bf-sp`, urutan sama — dijaga `test/storage.test.js:39`); test 090 di `migrations.test.js`
(pola pernyataan, tabel yang disebut, larangan CASCADE/registry/`UPDATE `, himpunan permission+grant persis, uji
mutasi); `src/cli/seed-bagrenmin.js` (grant yang sama).

### 4. Otorisasi

Bukan engine A/B: `PERMIT_SQL`/`permitPredikat` Binfung (`umum.js`) — keanggotaan unit subbagbinfung, grant aktif belum
kedaluwarsa, role non-superadmin, user aktif tanpa `must_change_password`, permission di role. Gerbang `need()`/
`needRead()` di setiap rute, lalu setiap query baca mengulang `hakBaca($a,$b)` di WHERE (daftar, ringkasan, detail,
riwayat, daftar versi, **unduh** — baris versi diambil lewat rantai versi ⋈ berkas ⋈ kegiatan + hak dalam satu query,
sebelum object storage dan audit). Mutasi: `need()` + `FOR UPDATE` dengan rantai kepemilikan. Tanpa scope per
organisasi (organisasi = data, bukan akun).

### 5. Struktur kode

- `src/modules/subbagbinfung/spip.js` — `createSpipRouter({pool, config, files})`, rute #1–#20; master DELETE dengan
  `NOT EXISTS` eksplisit di bawah kunci (karena `makeHandle` memetakan FK 23503 ke 400).
- `src/modules/subbagbinfung/spip-berkas.js` — rute #21–#25. **Tidak** memperumum `peraturan-lampiran.js` (tipe
  pdf/docx tertanam di `:31`, `:47`); memakai ulang `readSingleFile`, `tipeBerkasDariIsi`, `sealEvidence`,
  `simpanLampiran`, `bukaPdfDari`, `pasangHeaderUnduh`; 6 tipe mengikuti `perkasatfung-lampiran.js:43`; I/O object
  storage di luar transaksi.
- `src/app.js` — mount `/subbagbinfung/spip` setelah perpol.
- Frontend `BinfungSpipR5H47.tsx` + `.css`: pemilih Tahun + Organisasi (optgroup Bag/Dit/Profos) di atas; tab
  **Data dukung** (tabel uraian → butir dengan jumlah, klik butir membuka panel kegiatan; dialog unggah: nama,
  klasifikasi, banyak berkas dengan status per berkas; ganti versi, hapus, ubah, riwayat) dan tab **Daftar uraian &
  organisasi** (hanya `canMaster`). Memakai ulang komponen `BinfungBersama.tsx`. Ikut DESIGN-BRIEF (tabel, angka tabular,
  aksen emas untuk terpilih, uji 1440/390).
- `App.tsx`: modul `rb` diganti `spip` (judul "SPIP", ikon target, posisi sama); `BinfungR5C` hanya `abk`; pengalihan
  `rb` dan `__rb` (`RouteR5H26.ts:92`) → `spip`. `SmartUnitDashboard.tsx:34`: sumber RB diganti kegiatan SPIP tahun berjalan.

### 6. Berkas

Baru: migrasi 090, `spip.js`, `spip-berkas.js`, `test/binfung-spip-hak.test.js`, `verify/r5h47-binfung-spip.js`,
`security/scenarios/r5h47.js`, `BinfungSpipR5H47.tsx/.css`. Diubah: `migrations/index.js`, `safety.js`,
`storage/tabel.js`, `app.js`, `seed-bagrenmin.js`, `migrations.test.js`, `security/index.js`, `App.tsx`,
`SmartUnitDashboard.tsx`, `API-CONTRACT.md`, `DEVIATIONS.md`, `MIGRATION-PLAN.md`, dokumen ini, `CLAUDE.md` (menunggu
pemilik). Tidak disentuh: Caddyfile, `unitwork/binfung.js`, `opsi-dropdown.js`, `BinfungR5C.tsx`, migrasi lama, golden.

### 7. Pengujian

- `npm test`: test 090, `storage.test.js`, `binfung-spip-hak.test.js` (pool tiruan: WHERE memuat `hakBaca` dengan
  `[spip.read, spip.manage]` di semua rute baca termasuk unduh; master mengecek `spip.master` sebelum query data).
- `verify/r5h47-binfung-spip.js` bagian A–M: capabilities per akun; master (ganda 409, Operator 403, urutan kode); alur
  lengkap 3 berkas + ganti versi (v1 byte-identik) + tarik; ringkasan per tahun/organisasi; master nonaktif; master
  terpakai; pindah kegiatan; batas; riwayat; audit daftar putih; Kabag baca saja; berkas makro/PDF terenkripsi 400;
  mode s3 (`bf-sp/…`).
- Skenario x26 (role terisolasi `br_r5h47_*`, snapshot tabel + audit): guard tanpa jejak; manage↔master terpisah; IDOR
  → 404 tanpa audit; berkas berbahaya; strict; 403/409 mendahului 413; pencabutan grant; CHECK DB di BEGIN…ROLLBACK.
- Golden: hanya n:127/n:128 berubah (3 permission + 8 grant); n:38–42 tidak terdampak (`harness/registry.js:172`,
  `harness/db.js:117`). Rekam ulang = tugas pemilik.
- Browser 1440/390: menu SPIP, pengalihan `/rb`, alur unggah, tab master hanya Kasubbag, Kabag baca saja, keadaan kosong.

### 8. Urutan commit

1. migrasi 090 + MANIFEST + safety + tabel.js + seed + test · 2. API master/ringkasan/kegiatan/riwayat ·
3. berkas berversi + test hak · 4. verify · 5. skenario keamanan · 6. frontend · 7. docs (CLAUDE.md setelah disetujui).

### 9. Risiko dan keputusan pemilik

| # | Hal | Usulan |
|---|---|---|
| **D0** | Nomor bentrok dengan R5H46 Kendaraan | SPIP → **R5H47 · 090 · C27 · x26 · tabel berkas ke-26**, kecuali SPIP di-merge lebih dulu |
| D1 | Hapus permanen master | Hanya bila belum pernah dipakai; yang terpakai hanya bisa dinonaktifkan (409 `master_terpakai`) |
| D2 | Batas | Per kegiatan 20 berkas aktif / 60 total, 20 versi, 10 MB; ≤ 200 kegiatan per (tahun, organisasi, butir); master ≤ 200 organisasi, ≤ 500 uraian, ≤ 100 butir per uraian |
| D3 | Pindah kegiatan ke butir/organisasi/tahun lain | Boleh, hanya ke master aktif, tercatat di riwayat, berkas ikut pindah |
| D4 | Ringkasan menghitung yang ditarik? | Tidak |
| D5 | `/subbagbinfung/rb` dan dashboard | Dialihkan ke `/spip`; sumber dashboard diganti kegiatan SPIP tahun berjalan; data RB tetap |
| D6 | Pilihan `rb-status` di Master Data, tile portal "SPIP & Data Dukung" | Dibiarkan di rilis ini |
| D7 | Ubah teks uraian/butir yang sudah dipakai | Boleh, dengan peringatan di UI; sejarah teks tidak disimpan |
| D8 | Klasifikasi "Lainnya" tanpa keterangan | Cukup nama kegiatan |
| R1 | Unggah multi-berkas tidak atomik | Status per berkas + unggah ulang dari detail |
| R2 | Hak hilang di WHERE unduh | Dijaga unit test + x26 |
| R3 | Konflik merge dengan Kendaraan (MANIFEST, FILE_TABLES, security/index, seed, DEVIATIONS, CLAUDE.md) | Rebase setelah salah satu di-merge; uji ulang penuh |

Temuan lain: CASCADE tidak ada di `FORBIDDEN` (`safety.js:132`) sehingga test 090 wajib melarangnya sendiri; sisa label
"RB & SPIP" juga ada di `MasterDataR5G12.tsx:138`, `unitwork/opsi-dropdown.js:31`, `PortalV3R5F21.tsx:108`.

## Hasil implementasi (2026-12-08)

| Commit | Isi |
|---|---|
| 4a166b0 | migrasi 090 (7 tabel, 3 permission, 8 grant), MANIFEST, `FILE_TABLES_SESUDAH_074` + `storage/tabel.js` (`bf-sp`), seed, test 090 + test seed |
| 054bae8 | `spip.js` + `spip-berkas.js` (25 rute), mount di `app.js`, `test/binfung-spip-hak.test.js` (9 test; uji mutasi: `hakBaca` dibuang dari unduh → merah) |
| ef21360 | `verify/r5h47-binfung-spip.js` bagian A–M |
| 25af4d6 | skenario keamanan x26 + perbaikan temuan x26 (tahun teks di body) |
| d6b812f | frontend `BinfungSpipR5H47.tsx/.css`, menu SPIP di `App.tsx`, pengalihan `/rb`, sumber dashboard |
| (docs) | API-CONTRACT § R5H47, DEVIATIONS C27, MIGRATION-PLAN, R2D5 x26, dokumen ini |

Gerbang yang sudah dijalankan: `npm test` 132/132 · suite keamanan **46/46** (x26 lulus) · `npm run build` frontend lulus.
Gerbang DB dev, golden, dan browser: lihat § /verifikasi (semua lulus; golden n:127/128 menunggu rekam ulang pemilik).

## Menyimpang dari rencana

- **Nomor** (D0): R5H47 · 090 · x26 · C27; berkas `BinfungSpipR5H47.*`, `verify/r5h47-*`, `security/scenarios/r5h47.js`.
- **Alamat**: `/subbagbinfung/spip/<tahun>?id=<organisasi>` (tab = tahun, recordID = organisasi; router hanya punya `tab` dan
  `recordID`); tab master `/subbagbinfung/spip/master`. Akun yang hanya memegang `spip.master` langsung melihat tab master.
- **Pengalihan `/rb`** dipasang di `navigate()` (alamat yang diketik juga lewat sana), menangkap `rb` dan `__rb`.
- **Kode galat `batas_master`** untuk batas jumlah organisasi/uraian/butir (D2; rencana tidak menamai kodenya).
- **Grant 8 baris**, bukan 7 (rencana salah hitung).
- **`tahun` di body JSON wajib number**; query tetap teks 4 digit (temuan x26). Filter id di query bukan UUID → 400.
- **Kode uraian** dibatasi huruf/angka/titik/strip/garis miring tanpa spasi; urut numerik hanya bila tiap bagian ≤ 6 digit.
- **UI riwayat**: label "Hapus" dipakai untuk tarik (istilah pemilik 2026-12-07); server tetap `ditarik`.

## /verifikasi (2026-12-09)

Pemilik mengizinkan migrasi DB dev + tukar container ("oke lakukan ya dan /verifikasi juga"). DB dev saat itu sudah 089
(R5H46 Kendaraan, container Kendaraan berjalan); cadangan `D88/_cadangan-db/sdl_root_dev-sebelum-090-r5h47-20261209.dump`,
image Kendaraan ditandai `sdl-r5h46-kendaraan-cadangan-{api,frontend}`. `--migrate`: applied 1 (090), skipped 87.

| Gerbang | Hasil | Catatan |
|---|---|---|
| `npm test` | lulus 132/132 | penjaga migrasi 090 + seed + test hak SPIP |
| `npm run verify` | lulus | paritas email 16/16 |
| verify R5H47 | **116/116** | mode s3 dev: 44 versi berkas, semuanya objek `bf-sp/` tanpa body |
| verify regresi R5H45 / R5H41 / R5H38 | 81/81 · 121/121 · 140/140 | |
| Suite keamanan | **46/46** | x26 lulus |
| Build frontend | lulus | |
| Golden compare | 299/301 cocok | beda hanya n:127/128 (permission SPIP + Kendaraan yang sudah ada di DB dev) → rekam ulang tugas pemilik; 130 kasus mutasi dilewati. DB dipulihkan dari cadangan sesudah 090 setelah `seed-docs` |
| Browser Edge 1440/390 | lulus setelah perbaikan | unggah PDF+JPG lewat UI, `/subbagbinfung/rb` → `/spip`, menu urut Perkap/SOP/SPIP/ABK. Perbaikan eed6bda: kolom aksi terpotong di 1440, judul uraian huruf kapital, tombol Tutup ganda di 390 |

## /review (2026-12-09)

`migration-guard` + `security-reviewer` atas `31ee086..HEAD`. Tidak ada pelanggaran aturan migrasi/kontrak dan tidak ada temuan
keamanan Wajib.

| # | Temuan | Tindakan |
|---|---|---|
| W1 | Judul C25 di DEVIATIONS tertimpa entri C27 (isi C25 terbaca sebagai C27); tabel ringkasan tanpa C27 | diperbaiki |
| D1 | Query riwayat hanya mengandalkan `ambilKegiatan`, tidak mengulang hak di WHERE | `hakBaca` di kedua query + unit test |
| D2 | Pemegang `spip.master` saja menerima `jumlahKegiatan` (data dukung) lewat `GET /organisasi?tahun=` | dibungkus `CASE WHEN hakBaca(read/manage)` + unit test + x26 |
| D3 | Audit berkas/unduh tanpa id berkas | `metadata.berkas` (UUID) di 4 event + x26 |
| D4 | Tidak ada uji balapan | x26: batas berkas/versi/kegiatan/organisasi paralel, hapus organisasi ‖ kegiatan baru (3×), nonaktifkan butir ‖ kegiatan baru, pindah ke organisasi tidak ada / butir di uraian nonaktif |
| D5 | Bentuk item belum di API-CONTRACT | ditambahkan |
| D6 | "7 grant", status basi di dokumen ini | dirapikan |
| D7 | Angka CLAUDE.md | ditunda sampai R5H46 + R5H47 di main (persetujuan pemilik) |

Catatan dibiarkan: field multipart bernama kunci prototipe lolos (bawaan `src/http/multipart.js:74`, semua modul, rilis
terpisah); "Hapus" tidak menyembunyikan dari pembaca (rancangan); JSON body diparse sebelum hak (413 sebelum 403, pola modul
lain). Sesudah perbaikan: `npm test` 134/134, suite keamanan 46/46, verify R5H47 116/116 di DB dev (image API dibangun ulang).

