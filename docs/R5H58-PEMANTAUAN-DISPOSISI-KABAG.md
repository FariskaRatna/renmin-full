# R5H58 — Pemantauan disposisi & arahan (Kabagrenmin dan Kasubbag)

Status: **selesai dibangun dan diuji 2026-12-28; tampilan Kabag disetujui pemilik, tampilan Kasubbag dan Kaurmin menunggu
persetujuan, lalu `/review`** di `feat/r5h58-pemantauan-disposisi` (belum di-push). K1–K6 dan K10 diputuskan pemilik 2026-12-28; K7–K9
dan K11–K14 usulan yang disetujui bersama rencana.

## Kebutuhan (kata pemilik)

> "sepertinya kita mulai untuk mengerjakan bagian kabbagrenmin deh, dia kan yang mengatur disposisi dan arahan kan? […] lalu
> misalkan untuk kasubbag lain dia perannya kan melihat ya" — dilanjutkan "kerjakan untuk fitur nomor 1-4 ya" (2026-12-28).

| No | Kekurangan sekarang | Bukti |
|---|---|---|
| 1 | "Disposisi Berjalan/Terlambat" di dashboard Kabag menghitung disposisi berjenjang yang sengaja tidak dipakai (keputusan 2026-11-09), bukan disposisi Kabag | `executive/index.js` membaca `sdl_urmin_disposition_tasks` |
| 2 | Disposisi surat tidak pernah punya tenggat | `DisposisiSurat.tsx` mengirim `dueAt: null` |
| 3 | Tindak lanjut (R5H23) hanya terlihat setelah arahan dibuka satu per satu. Daftar Arahan juga menyaring keluar semua disposisi surat | `Directives.tsx:73` (`!x.incomingId`) |
| 4 | Kasubbag tidak tahu ada arahan yang langsung ditujukan ke staf atau Paur di unitnya | `GET /inbox` dan `GET /:id` hanya untuk penerima dan penerbit |

## Keputusan

| Kode | Topik | Keputusan | Oleh |
|---|---|---|---|
| K1 | Kapan dihitung sudah ditindaklanjuti | **Satu orang per tujuan cukup**: tiap jabatan/bagian/Paur yang dituju punya minimal satu laporan. Tidak ada status "Selesai" (R5H23 tetap) | Pemilik |
| K2 | Tenggat disposisi surat | **Wajib untuk Kilat**, opsional untuk Biasa | Pemilik |
| K3 | Yang dilihat Kasubbag | Isi arahan dan lampirannya, status terima, serta tindak lanjut dan berkasnya, **hanya untuk anggota unitnya**. Naskah surat tetap mengikuti aturan akses Urmin | Pemilik |
| K4 | Arahan Rahasia yang tidak ditujukan ke Kasubbag | **Tidak tampil sama sekali**: tidak ada di daftar, tidak ikut angka, dan dibuka langsung menghasilkan 404 | Pemilik |
| K5 | Hak Kasubbag | Baca saja: tidak bisa menerima atas nama staf, menulis tindak lanjut, mengubah, atau meneruskan | Pemilik |
| K6 | Angka dashboard | Bisa diklik ke daftar yang sudah tersaring | Pemilik |
| K7 | Isi laporan yang dihitung | Teks tidak kosong **atau** minimal satu berkas. Baris laporan kosong tidak dihitung | Usulan |
| K8 | Terlambat | Tenggat lewat **dan** masih ada tujuan yang belum punya laporan. Tanpa tenggat tidak pernah terlambat | Usulan |
| K9 | Arti Rahasia | Klasifikasi lembar disposisi `penting` **atau** surat tertautnya `penting`. Prioritas "Penting" pada arahan umum bukan Rahasia | Usulan |
| K10 | Kaurmin | **Berbeda dari Kasubbag**, karena semua surat masuk lewat Urmin, termasuk Rahasia. **Disposisi surat**: melihat lembar, tujuan, tenggat, status terima, dan status tindak lanjut untuk **semua unit, termasuk Rahasia**; isi laporan dan berkas unit lain tertutup. **Arahan umum**: sama dengan Kasubbag (K3–K5), hanya anggota Urmin | Pemilik |
| K11 | Melihat tidak meninggalkan status | Kasubbag yang melihat tidak mengubah `read_at` atau `acknowledged_at` staf | Usulan |
| K12 | Data lama | Disposisi Kilat lama tanpa tenggat dibiarkan dan tidak dihitung terlambat | Usulan |
| K13 | Bentuk tenggat | Tanggal dan jam, sama dengan form Arahan; tidak boleh lampau | Usulan |
| K14 | Laporan anggota Urmin atas disposisi surat | Kaurmin membaca isi laporan dan berkas anggota Urmin (K3), kecuali disposisinya Rahasia dan ia bukan penerima (K4): cukup lembar dan status | Usulan |

## Alur

### Kabagrenmin
1. Mendisposisi surat dan mengisi **Tenggat**. Bila derajatnya Kilat, tombol kirim tidak aktif sampai tenggat diisi; server juga menolak.
2. Dashboard menampilkan angka dari disposisi dan arahan yang ia terbitkan:
   - **Belum Diterima**: arahan yang masih punya penerima yang belum menekan Terima (P1);
   - **Belum Ditindaklanjuti**: arahan yang masih punya tujuan tanpa laporan (K1);
   - **Lewat Tenggat**: sesuai K8.
3. Mengeklik angka membuka daftar **Pemantauan** dengan saringan yang sama. Daftar memuat disposisi surat **dan** arahan umum.
4. Tiap baris menampilkan tujuan, "n dari m diterima", "n dari m tujuan ditindaklanjuti", dan tenggat. Baris membuka detail yang sudah ada.

### Kasubbag
1. Menu Disposisi mendapat tab **Arahan Unit**: arahan untuk anggota unitnya yang tidak ditujukan kepadanya sendiri.
2. Detail terbuka baca-saja, dan hanya memuat penerima serta laporan dari unitnya.
3. Arahan yang ia terima sendiri tetap berjalan seperti sekarang.

### Kaurmin
1. Tab **Seluruh Disposisi** yang sudah ada (sekarang hanya "Sudah Didisposisikan") dilengkapi tujuan, tenggat, "n dari m diterima", dan
   "n dari m tujuan ditindaklanjuti". Lembar disposisinya bisa dibuka baca-saja, termasuk untuk surat Rahasia.
2. Tab **Arahan Unit** berisi arahan umum untuk anggota Urmin, dengan aturan yang sama seperti Kasubbag.

Staf dan operator tidak mengalami perubahan.

## Backend yang melayani

**Express saja.** `infra/Caddyfile` meneruskan seluruh `/api/*` ke `api-express:8080` sejak R6A.

## Endpoint baru/berubah

Nama akhir ditetapkan di `/rencana`; semuanya dicatat di `API-CONTRACT.md` § R5H58.

| Endpoint | Perubahan |
|---|---|
| `GET /api/v1/leadership/directives/pemantauan?status=` | **Baru**, Kabag: disposisi dan arahan miliknya beserta hitungan per tujuan. Saringan `belum_diterima`, `belum_tindak_lanjut`, `terlambat` |
| `GET /api/v1/leadership/directives/unit` | **Baru**, Kasubbag: arahan untuk anggota unitnya (K3, K4). Kaurmin: arahan umum untuk anggota Urmin |
| `GET /api/v1/leadership/directives/disposisi-surat` | **Baru**, Kaurmin: disposisi surat semua unit, lembar dan status tanpa isi laporan (K10) |
| `GET /:id`, `/:id/attachments`, `/attachments/:fileID/download`, `/:id/tindak-lanjut`, `/:id/tindak-lanjut/berkas/:fid` | Kasubbag unit boleh membaca; penerima dan laporan disaring ke unitnya. Kaurmin boleh membaca `GET /:id` disposisi surat semua unit; laporan dan berkas mengikuti K10 dan K14. Bentuk respons penerbit dan penerima tidak berubah |
| `POST /api/v1/leadership/directives` | Disposisi surat berderajat Kilat tanpa `dueAt` → 400 `tenggat_wajib` |
| `GET /api/v1/executive/v2/overview` | Metrik disposisi dihitung dari arahan Kabag. Kunci `active_tasks` dan `overdue_tasks` diganti, sehingga golden 077 `kabagrenmin` perlu direkam ulang oleh pemilik |

Angka dashboard dan isi daftar memakai **satu definisi SQL yang sama**, supaya angka yang diklik selalu cocok dengan daftarnya.

## Migrasi

**Tidak ada yang direncanakan.** `due_at`, `section_key`, dan tabel tindak lanjut sudah ada. Kalau `/rencana` menemukan kebutuhan
indeks, nomornya 107.

## Otorisasi

- Modul ini tidak memakai Engine A/B, melainkan pemeriksaan jabatan sendiri (`isKabag`). R5H58 mengikuti pola itu; tidak ada permission
  baru dan kedua engine tidak disentuh.
- Guard router tetap `AuthorizeOperational`: Superadmin dan akun yang belum mengganti password ditolak.
- **Kabag**: hanya arahan yang ia terbitkan, selama masih memegang `br_kabagrenmin`.
- **Kasubbag**: grant aktif `br_kasubbagren`, `br_kasubbagsumda`, `br_kasubbagbinfung`, atau (untuk arahan umum) `br_ka_urmin`,
  ber-scope `unit`, di unit yang sama dengan unit penerima. Role dan unit aktif, dan ia anggota unit itu.
- **Kaurmin, disposisi surat**: grant aktif `br_ka_urmin` ber-scope `unit` di Urmin **dan** berhak membaca surat tertautnya di register
  (`urmin.surat_masuk.read`, Engine A). Jadi Rahasia hanya terbuka kalau batas klasifikasinya `penting`, sama dengan hak atas suratnya.
- Penyaringan unit dan Rahasia dilakukan **di SQL**. Arahan di luar hak menghasilkan 404, sama dengan arahan yang tidak ada.
- Semua rute tulis (`read`, `acknowledge`, tindak lanjut, berkas) tetap khusus penerima.

## Rencana uji

- **Verify `r5h58-pemantauan-disposisi.js`**: hitungan per tujuan (satu laporan cukup, laporan kosong tidak dihitung, berkas saja
  dihitung); batas tenggat; angka dashboard sama dengan jumlah baris daftar; Kilat tanpa tenggat 400; Biasa tanpa tenggat 201.
- **Skenario keamanan x36**:
  - Kasubbag unit lain, staf, dan operator tidak bisa membuka daftar atau detail unit;
  - arahan ke dua unit: Kasubbag hanya melihat penerima, laporan, dan berkas unitnya;
  - Rahasia: tidak ada di daftar, 404 di detail, lampiran, dan berkas, baik lewat lembar maupun lewat surat tertaut;
  - Kaurmin: lembar disposisi surat Rahasia unit lain terbuka, tetapi laporan dan berkasnya tidak; arahan umum unit lain dan arahan
    umum Rahasia tetap 404; dengan batas klasifikasi `biasa`, disposisi surat Rahasia 404;
  - Kasubbag dan Kaurmin ditolak di semua rute tulis; grant dicabut atau kedaluwarsa langsung menutup akses;
  - naskah surat tetap 404 bagi Kasubbag yang tidak berhak.
- **Regresi**: verify R5H1, R5H4, R5H5, R6C; `npm test`; `npm run verify`; suite keamanan; build frontend. Pemakaian `kilat` di
  `harness/registry.js` dan `verify/r5h1-flow.js` diperiksa terhadap aturan tenggat baru.
- **Browser**: demo Kabag dan Kasubbag untuk persetujuan tampilan, mengikuti `docs/DESIGN-BRIEF.md`.

## Di luar cakupan

- Disposisi berjenjang; Kasubbag tetap tidak bisa meneruskan ke staf.
- Status "Selesai" atau penilaian laporan oleh Kabag.
- Pengingat email atau notifikasi saat tenggat mendekat, dan perubahan tenggat setelah disposisi dikirim.
- Penghapusan kode atau tabel disposisi berjenjang lama.
- Perubahan role, grant, atau akun produksi.

## Rencana Implementasi

Disusun 2026-12-28 dari pembacaan kode; belum ada uji yang dijalankan. Path backend relatif ke `apps/backend-express/`, frontend ke
`apps/frontend/src/`.

### 1. Backend dan rollback

- **Express saja.** `infra/Caddyfile` meneruskan seluruh `/api/*` ke `api-express:8080`. Go pensiun dan tidak disentuh.
- **Rollback ke Go tidak berlaku lagi**; rollback nyata adalah image Express sebelumnya. Skema tidak berubah, jadi database aman. Pada
  image lama ketiga rute baru jatuh ke `/:id` dan menjawab 404, dan dashboard kembali ke kunci lama, sehingga **frontend wajib ikut
  mundur**. Arahan yang sudah bertenggat tetap terbaca.

### 2. Kontrak API

Dicatat di `docs/API-CONTRACT.md` § R5H58 (dan tabel §5.11, §5.12). Temuan perilaku lama dicatat sebagai **C39** di `docs/DEVIATIONS.md`
sebelum kode diubah.

**Endpoint baru** di `/api/v1/leadership/directives` (guard O, `no-store`):

| GET | Hak | Respons 200 |
|---|---|---|
| `/pemantauan?status=` | `isKabag`, selain itu 403 | `{items, jumlah:{semua, belumDiterima, belumTindakLanjut, terlambat}, limited}` |
| `/unit` | Pimpinan unit, selain itu 403 | `{items, limited}` |
| `/disposisi-surat` | Kaurmin, selain itu 403 | `{items, limited}` |

- `status`: kosong, `belum_diterima`, `belum_tindak_lanjut`, `terlambat`; selain itu 400 `invalid_request`.
- `items[]`: `{id, title, kind, priority, incomingId, nomorSurat, perihal, derajat, rahasia, dueAt, createdAt, tujuan:[{section, nama,
  penerima, diterima, ditindaklanjuti}], penerima, diterima, tujuanTotal, tujuanDitindaklanjuti, terlambat}`. Isi arahan, isi laporan, dan
  nama berkas tidak pernah ada di daftar. Pada `/unit`, semua angka hanya menghitung penerima di unit pemanggil.

**Endpoint lama:**

| Endpoint | Perubahan |
|---|---|
| `POST /` | `incomingId` + `sheet.derajat='kilat'` tanpa `dueAt` → 400 `tenggat_wajib` |
| `GET /:id` | Penerbit dan penerima: tidak berubah. Pembaca baru mendapat kunci tambahan `akses:"unit"\|"lembar"` dan `recipients[].tindakLanjut`. Untuk `unit`, `total/read/acknowledged` dihitung ulang dari unitnya; angka global di `LIST_SQL` akan membocorkan unit lain |
| `GET /:id/tindak-lanjut` | Bentuk sama, `bisaTulis:false`. Baris yang tertutup tidak dikirim sama sekali |
| `GET /:id/tindak-lanjut/berkas/:fid` | Di luar hak: 404 |
| `GET /:id/attachments`, `/attachments/:fileID/download` | Dibuka untuk hak unit, tidak untuk hak lembar saja |
| `GET /executive/v2/overview` | `active_tasks`, `overdue_tasks`, `unack`, `urgent_directives` diganti `belum_diterima`, `belum_tindak_lanjut`, `terlambat` (P2), dengan kunci tambahan `saringan`. `sourcesTotal` 9 → 8. Respons Superadmin tidak berubah |

### 3. Migrasi: tidak perlu

Berkas terakhir 106; `MANIFEST` tidak berubah. Kolom dan indeks yang dibutuhkan sudah ada: indeks penerbit dan penerima (031), arahan per
surat (035), `section_key` (040), `sheet` (041), laporan dan berkas (066). Query `/unit` dibuktikan dengan `EXPLAIN (ANALYZE)` di dev;
indeks 107 hanya dibuat bila terbukti perlu.

### 4. Otorisasi

Engine B tidak dipakai dan Engine A tidak diubah. Modul arahan tetap memakai pemeriksaan jabatan sendiri, dipusatkan di berkas baru
**`src/modules/directives/hak.js`**:

| Hak | Syarat | Yang terbuka |
|---|---|---|
| penerbit | penerbit arahan dan masih Kabag | semua (tetap) |
| penerima | ada di tabel penerima | semua (tetap) |
| lembar (Kaurmin) | disposisi surat + pimpinan Urmin + berhak membaca suratnya di register | lembar, semua penerima, status |
| unit | bukan Rahasia + ada penerima di unit yang dipimpin; untuk disposisi surat di Urmin, hak lembar juga wajib | arahan, lampiran, penerima dan laporan unitnya |

- **Pimpinan unit**: pasangan role–unit tetap, `scope='unit'`, grant aktif, role dan unit aktif, anggota unit, akun aktif, password sudah
  diganti, bukan Superadmin (pola `IS_KABAG_SQL`).
- **Unit penerima** mengikuti `section_key`; bila kosong, unit utama orangnya.
- **Hak register Kaurmin**: padanan SQL dari Engine A untuk `urmin.surat_masuk.read`; Rahasia (lembar atau surat) menuntut
  `classification_limit='penting'`. Kesetaraannya dengan `access/policy.js` diuji.
- **Bukti penyaringan di SQL**: predikat hak ada di `WHERE` setiap query, sebelum `LIMIT 500`; bila terpotong, `limited:true`. Daftar
  laporan dan unduhan berkas juga disaring di SQL, sehingga nama berkas unit lain tidak pernah terambil.
- **Rute tulis tidak berubah**: `bolehTulis`, `/read`, dan `/acknowledge` tetap khusus penerima.
- Rute statis baru didaftarkan sebelum `/:id`.

**Hitungan** di berkas baru `src/modules/directives/pemantauan.js`, dipakai bersama oleh daftar dan dashboard:
- Tujuan = `section_key`, atau orangnya bila dipilih per orang. Laporan dihitung bila teksnya tidak kosong atau ada berkas (K7).
- Satuan ketiga angka adalah **arahan** (P1), sehingga angka dashboard selalu sama dengan jumlah baris (sampai 500).

**Perbaikan `awaiting_leader`** ("Menunggu Arahan Kabag"): metrik ini hanya melihat distribusi naskah. `handOverLetter` melewati penerima
yang tidak berhak atas naskah, jadi surat yang sudah didisposisi bisa tetap terhitung menunggu. Ditambah syarat belum ada arahan untuk
surat itu, sejalan dengan status register.

### 5. Berkas dan urutan

Branch `feat/r5h58-pemantauan-disposisi`; satu langkah satu commit.

| Langkah | Berkas |
|---|---|
| 1. Dokumen | dokumen ini, `docs/DEVIATIONS.md` (C39), `docs/API-CONTRACT.md` |
| 2. Hak baca dan hitungan | baru: `directives/hak.js`, `directives/pemantauan.js`, `test/directives-hak.test.js` |
| 3. Daftar dan rute baca | `directives/index.js`, `attachments.js`, `tindak-lanjut.js` |
| 4. Tenggat wajib Kilat | `directives/index.js`; `sections.js` bila P3 disetujui |
| 5. Dashboard | `executive/index.js` |
| 6. Uji | `verify/r5h58-pemantauan-disposisi.js`, `security/scenarios/r5h58.js`, `security/index.js`, `package.json` |
| 7. Layar Kabag | `disposisi/DisposisiSurat.tsx` (tenggat), `pimpinan/ExecutiveDecision.tsx`, `app/menu.ts`, `app/Route.ts`, `app/App.tsx`; baru: `pimpinan/arahan/PemantauanArahan.tsx`. **Berhenti untuk persetujuan tampilan** |
| 8. Layar Kasubbag dan Kaurmin | baru: `disposisi/ArahanUnit.tsx`, `disposisi/DialogPantauArahan.tsx`; `disposisi/SeluruhDisposisi.tsx`, `disposisi/TindakLanjut.tsx`, `app/konten/*`, `app/KepalaKerja.tsx`, `app/App.tsx`, `app/Route.ts` |
| 9. Penutup | `docs/PETA-BERKAS-FRONTEND.md`, catatan sesi |

Dialog baca-saja dibuat baru karena dialog lama otomatis mengirim status baca dan menerima surat (melanggar K11). Tab baru disaring per
role, dan `/disposisi-surat` hanya dipanggil untuk Kaurmin, sehingga layar staf dan operator tidak berubah.

### 6. Pengujian

- **`npm test`**: semua tujuan terpetakan ke unit, pasangan role–unit lengkap, aturan Kilat.
- **Verify r5h58** (tambahan atas "Rencana uji"): angka dashboard = `jumlah` = jumlah baris untuk ketiga status; kesetaraan hak register
  dengan Engine A; `awaiting_leader`; respons penerbit dan penerima tidak mendapat kunci baru; membaca tidak mengubah status staf.
- **Keamanan x36** (tambahan): total global dan nama berkas unit lain tidak bocor; lembar Rahasia atas surat biasa tetap Rahasia; role
  Kasubbag di unit yang salah ditolak; Kaurmin tanpa hak register 404; `LIMIT` tidak menyembunyikan baris yang sah.
- **Golden**: 077 `kabagrenmin` berubah dan direkam ulang oleh pemilik. 077 `superadmin` dan rute arahan lain seharusnya tetap;
  perbedaan di sana berarti regresi. Kasus kilat yang ada hanya memakai `priority`, jadi tidak terkena aturan baru.
- **Regresi**: verify R5H1, R5H4, R5H5, R6C; `npm run verify`; suite keamanan penuh (sekarang 56, target 57/57); build frontend.

### 7. Risiko

1. **Tujuan yang tumpang tindih bisa hilang dari hitungan.** Tiap orang dicatat sekali, di pilihan pertama. Kalau Kabag memilih
   "Subbagsumda" lalu "Paur Log", semua anggota Paur Log tercatat di Subbagsumda, sehingga Paur Log tidak dihitung. Lihat P3. Data lama
   tidak bisa dipulihkan.
2. **"Terlambat" di Tugas Saya berbeda artinya** (tenggat lewat dan belum diterima). Dibiarkan, karena layar staf tidak berubah.
3. **Kabag berganti**: Pemantauan pejabat baru mulai kosong, karena haknya hanya atas arahan yang ia terbitkan.
4. **Seluruh Disposisi** tetap terbatas pada 200 surat terbaru; dicatat di C39, tidak diperbaiki di sini.
5. **Aturan Kilat** hanya membaca derajat di lembar. Klien API yang mengirim surat tanpa lembar lolos; layar selalu mengirim lembar.
6. **Staf yang pindah unit** tetap terlihat oleh Kasubbag unit tujuan semula, untuk arahan lama.

### Perlu persetujuan pemilik

| No | Pertanyaan | Rekomendasi |
|---|---|---|
| P1 | Angka "Belum Diterima" menghitung penerima atau arahan? Bagian Alur menyebut penerima, tetapi angka juga harus sama dengan jumlah baris daftar | **Arahan** yang masih punya penerima belum menerima; "n dari m diterima" tampil di tiap baris |
| P2 | Kartu lama "Arahan Belum Diterima" dan "Arahan Melewati Tenggat" ikut diganti? | **Ya**, supaya tidak ada dua definisi berdampingan |
| P3 | Saat tujuan tumpang tindih, orang dicatat di tujuan yang lebih khusus (jabatan, lalu Paur, baru bagian)? | **Ya**, untuk arahan baru. Mengubah aturan "pilihan pertama" R5H4 |

## Hasil (2026-12-28)

- `npm test` dan build frontend lulus; suite keamanan **57/57** (x36); verify R5H58, R5H1, R5H4, R5H5, R6C dan `npm run verify` lulus.
- Harness golden dijalankan di salinan database sekali pakai, karena `seed-docs` mengosongkan tabel dokumen. Dibanding `main`, yang berubah
  hanya kasus 077 `kabagrenmin` (direncanakan; direkam ulang pemilik). Golden sudah berbeda di 9 kasus pada `main` sendiri.
- Kecepatan pada 20.000 arahan (60.000 penerima): `/unit` 0,26 detik, daftar Pemantauan 0,26 detik, hitungannya 0,40 detik,
  `/disposisi-surat` 0,01 detik. Indeks 107 tidak dibuat.
- `verify/r5h5-flow.js` diperbarui: arsip disposisi otomatis sudah mati sejak R5H9, jadi yang diuji kini arsip lama. Skrip juga membuat
  arahan ujinya sendiri.
- **Review 2026-12-28**: tidak ada temuan wajib. Diperbaiki: isi arahan tidak lagi dikirim lewat hak lembar; nomor surat balasan Rahasia
  hanya untuk penerbit dan penerima; peringatan 500 baris di Seluruh Disposisi; lampiran arahan untuk anggota Urmin tampil bagi Kaurmin.
- Catatan yang dibiarkan: arahan umum tidak bisa ditandai Rahasia (K9), jadi arahan per orang, termasuk yang lama, terbaca Kasubbag unit
  utama orang itu saat ini. Aturan Kilat membaca derajat di lembar.
- Setelah deploy, tab browser lama perlu dimuat ulang: versi lama tidak bisa mengirim disposisi Kilat.
- Kaurmin yang juga penerima melihat lembarnya baca-saja di Seluruh Disposisi; menerima dan melapor tetap dari Tugas Saya.
