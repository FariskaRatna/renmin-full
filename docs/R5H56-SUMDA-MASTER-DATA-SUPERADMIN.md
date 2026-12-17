# R5H56 — Subbagsumda: daftar pilihan Master Personel dikelola Superadmin

Status: **`/fitur` selesai (2026-12-15)** di branch `feat/r5h56-sumda-master-data-superadmin` (dari `main` de6d215, sesudah
R5H55 di-merge lewat PR #29). K1–K4 diputuskan pemilik 2026-12-15. **Belum ada kode.** Berikutnya: `/rencana`, yang juga harus
menjawab R1–R6.
**`/implementasi` selesai (2026-12-17):** K5–K7 (dengan koreksi) dan K9–K13 disetujui pemilik 2026-12-17 sesuai rekomendasi.
Migrasi 105, Master Data lima set + K11/K12, formulir, impor, verify `r5h56-sumda-master-data-personel.js`, x34 (55/55), dan
frontend sudah di-commit (belum di-push). `/verifikasi` lulus dan `/review` selesai 2026-12-17 (tanpa temuan Wajib); perbaikan
S1–S3 + M1–M2 disetujui pemilik dan sudah dikerjakan (lihat § Hasil review). Berikutnya: persetujuan UI pemilik, lalu PR.
Deploy butuh centang **"Izinkan migrasi"** (105).
**`/rencana` disusun 2026-12-17** (bagian "Rencana Implementasi" di bawah): menunggu persetujuan pemilik untuk K5–K7 dan
usulan baru K9–K13. Temuan T1: kolom `agama` terkunci CHECK enam nilai, jadi migrasi 105 tidak bisa tanpa ALTER (K10).

## Kebutuhan (kata pemilik)

> "gimana kalau misalkan yang bentuknya tuh list gitu tuh bisa ditambahkan sendiri nantinya di superadmin, jadi data-data yang
> sifatnya pilihan tuh bisa ditambah maupun dihapus tapi disisi super admin saja? itu mungkin ga sih?" (2026-12-15)

**Pemicu:** uji coba impor penuh berkas panduan pada 2026-12-15 (salinan dummy dengan NRP unik) menolak **14 PNS**. Penyebabnya,
kolom PANGKAT PERTAMA berisi `CAPEG`, nilai yang tidak dikenal aplikasi. Galatnya `pangkat_tidak_dikenal`, dari
`personel-normalisasi.js` `pangkatPns()`. Dari 15 PNS di berkas `DATABASE KGB, SL, UKP - DUMMY.xlsx`, 14 bernilai `CAPEG`.

## Yang sudah ada (titik berangkat)

- **Master Data Superadmin** (R5G12): `GET/POST/PATCH/DELETE /api/v1/admin/master/:set` di `modules/unitwork/master-data.js`,
  di belakang `requireRoleEditor` (Superadmin + `identity.roles.manage`). UI-nya di `MasterDataR5G12.tsx`, dengan grup
  "Subbagsumda" yang sudah memuat **Jabatan Personel** (`sumda-jabatan`) dan **Bagian Personel** (`sumda-bagian`).
- Isi daftar disimpan di tabel `sdl_opsi_dropdown` (migrasi 047): `set_key`, `code` (`^[A-Z][A-Z0-9_]{1,23}$`), `name`
  (2–120 karakter, unik per set tanpa membedakan huruf). Data personel menyimpan **NAMA** pilihan, bukan kodenya.
- Pilihan yang masih dipakai **tidak bisa dihapus**. `opsiDropdownInUse()` memeriksa kolom personel yang belum dihapus.
- Operator membaca daftar lewat `GET /api/v1/subbagsumda/opsi-dropdown/` (guard operasional) dan tidak bisa mengubahnya.
- Impor Master Personel (R5H33) **sudah** menambahkan Jabatan/Bagian baru ke daftar secara otomatis dan melaporkannya sebagai
  `masterBaru` (uji coba 2026-12-15: 1.016 jabatan + 45 bagian).
- Preseden: `master-data.js` sengaja **tidak** memuat derajat dan klasifikasi surat, karena keduanya ikut menentukan aturan dan
  hak akses.

## Inventarisasi daftar pilihan Subbagsumda

Dibagi dua: daftar yang hanya label (aman dikelola Superadmin) dan daftar yang punya aturan di kode (tetap di kode, berubah
lewat rilis).

| Daftar | Tempat sekarang | Dipakai untuk hitungan/aturan? | Golongan |
|---|---|---|---|
| Jabatan, Bagian personel | `sdl_opsi_dropdown` (sudah di Master Data) | Tidak (Absen memakai formasi sendiri) | Label, **sudah ada** |
| **Pangkat pertama** | Divalidasi ke pangkat Polri / golongan PNS (`cekPangkat`, `pangkatPns`) | **Tidak**: hanya disimpan, ditampilkan, dan diekspor. Satyalancana memakai **TMT** pangkat pertama, bukan nilainya | Label |
| **Agama** | Konstanta `AGAMA` (`personel.js:64`) + alias impor (`personel-normalisasi.js:170`) | Tidak | Label |
| **Dikpol pertama, Dikbang akhir, Dikum** | Teks bebas (maks 100/100/60 karakter) | Dikbang dibaca **aturan UKP** (`SESPIMMEN`, `PKN TK II`, …) sebagai teks | Label (lihat R4) |
| Pangkat Polri (22) | `sdl_polri_rank_master` (migrasi 021) | **Ya**: urutan, kelompok PATI/PAMEN/…, rekap Absen, UKP, KGB, Animo | Aturan, tetap di kode |
| Golongan PNS | `GOLONGAN_PNS` (`umum.js:35`) | **Ya**: urutan, rekap, KGB | Aturan |
| Status personel (Aktif/Tidak aktif) | `STATUS` (`personel.js:60`) | **Ya**: Absen, pensiun, semua "Aktif" | Aturan |
| Jenis Keluar-Masuk, status Sprin | `JENIS_KM`, `STATUS_SPRIN` (`absen-tahap3.js`) | **Ya**: ringkasan, tindak lanjut, kelompok | Aturan |
| Status alur (cuti, karier, kinerja, kesejahteraan, pengadaan) | Konstanta per modul | **Ya**: transisi status | Aturan |
| Kategori aset, jenis diklat, kategori kompetensi, jenis cuti, jenis layanan, BBM, jenis lampiran | Konstanta per modul | Sebagian tidak | Label, **rilis berikutnya** (K1) |

## Keputusan

| Kode | Topik | Keputusan | Oleh |
|---|---|---|---|
| K1 | Cakupan R5H56 | **Hanya daftar Master Personel**: Pangkat pertama tambahan (awal: `CAPEG`), Agama, Dikpol pertama, Dikbang akhir, Dikum. Daftar label Logistik, Pengadaan, Cuti, Diklat, dan lainnya menyusul di rilis lain | Pemilik 2026-12-15 |
| K2 | `CAPEG` | Daftar baru **"Pangkat pertama tambahan"** yang dikelola Superadmin, isi awal `CAPEG`. Berlaku **hanya** untuk kolom Pangkat pertama: tidak bisa dipakai sebagai pangkat sekarang, dan tidak ikut urutan atau rekap pangkat. Pangkat Polri dan golongan PNS yang sah tetap diterima seperti sekarang | Pemilik 2026-12-15 |
| K3 | Hapus pilihan yang masih dipakai | **Ditolak** (409 `in_use`), sama seperti Master Data yang sudah ada | Pemilik 2026-12-15 |
| K4 | Nilai impor yang belum ada di daftar | **Ditambahkan otomatis** ke daftar dan dilaporkan di ringkasan impor, sama seperti Jabatan/Bagian sekarang (`masterBaru`) | Pemilik 2026-12-15 |
| K5 | Siapa yang boleh mengubah | Hanya **Superadmin + `identity.roles.manage`**, lewat guard `requireRoleEditor` yang sudah ada. Operator hanya membaca. Tidak ada permission baru | Usulan (pola R5G12) |
| K6 | Daftar yang punya aturan | Pangkat Polri, golongan PNS, status personel, jenis Keluar-Masuk, status Sprin, dan status alur **tetap di kode**, sesuai tabel inventarisasi | Usulan (preseden derajat/klasifikasi) |
| K7 | Isi awal daftar | Agama: 6 nilai yang sekarang. Pangkat pertama tambahan: `CAPEG`. Dikpol/Dikbang/Dikum: **nilai unik dari data personel yang ada**, dirapikan spasinya, pola migrasi 075 untuk Jabatan/Bagian | Usulan |
| K8 | Audit | Memakai audit Master Data yang sudah ada (`master_data.*`): kode, set, versi. Tanpa isi lain | Usulan |

## Alur

```
Superadmin ── Master Data ▸ Subbagsumda ──► tambah / ubah nama / hapus pilihan
                                           │   (hapus ditolak bila masih dipakai personel — K3)
                                           ▼
                                    sdl_opsi_dropdown (set sumda-*)
                                           │
Operator ── Master Personel (formulir) ◄───┤  dropdown hanya dari daftar
         ── Impor Excel Master ────────────┘  nilai baru → masuk daftar otomatis + dilaporkan (K4)
```

## Backend yang melayani

Express saja: Caddy meneruskan seluruh `/api/*` ke `api-express` (R6A, `infra/Caddyfile:25-31`). Go sudah pensiun.

## Endpoint baru/berubah

**Tidak ada rute baru.** Lima set baru didaftarkan ke `OPSI_DROPDOWN` (`unitwork/opsi-dropdown.js`), sehingga otomatis tersedia
di rute yang sudah ada:

| Set (usulan nama) | Kolom personel | Isi awal |
|---|---|---|
| `sumda-pangkat-pertama` | `pangkat_pertama` (hanya nilai tambahan; pangkat sah tetap dari kode) | `CAPEG` |
| `sumda-agama` | `agama` | Islam, Kristen, Katolik, Hindu, Buddha, Konghucu |
| `sumda-dikpol` | `dikpol_pertama` | nilai unik dari data |
| `sumda-dikbang` | `dikbang_akhir` | nilai unik dari data |
| `sumda-dikum` | `dikum` | nilai unik dari data |

- `GET/POST/PATCH/DELETE /api/v1/admin/master/:set` menerima lima set baru (Superadmin).
- `GET /api/v1/subbagsumda/opsi-dropdown/` ikut mengembalikan lima set baru (operator, baca saja).
- **Berubah:** `POST`/`PATCH /api/v1/subbagsumda/personel` memvalidasi kelima kolom terhadap daftar (R2). `POST
  /subbagsumda/personel/impor` menambahkan nilai baru ke daftar (K4), dengan `masterBaru` diperluas dari `{jabatan, bagian}` ke
  tujuh kunci. Perubahan ini harus dicatat di `API-CONTRACT.md` (§ R5H33 / § R5H56).
- Frontend: `MasterDataR5G12.tsx` mendapat lima baris di grup Subbagsumda. Formulir Master Personel memakai dropdown untuk
  kelima kolom itu.

## Migrasi

**`105_sumda_master_data_personel.sql`** (baris MANIFEST baru). Isinya hanya `INSERT INTO sdl_opsi_dropdown … ON CONFLICT DO
NOTHING`: isi awal K7, kode deterministik dengan pola 075 (`PP`/`AG`/`DP`/`DB`/`DK` + 12 hex `md5(lower(nama))`), nilai >120
karakter dilewati. **Tanpa** ALTER, tanpa tabel baru, tanpa permission. Rollback image: set baru tidak dibaca kode lama
(diam); data personel tidak berubah.

## Otorisasi

- **Bukan engine A maupun B.** Tulis Master Data = guard `AuthorizeRoleEditor` (`requireRoleEditor`): Superadmin +
  `identity.roles.manage` + CSRF + `NOT must_change_password`. Tidak berubah.
- Baca daftar oleh operator = guard `AuthorizeOperational` di `/subbagsumda/opsi-dropdown`. Tidak berubah. Superadmin tetap
  ditolak di rute operasional.
- Validasi personel dan impor tetap di bawah `need()` Sumda (`personel.update` dan seterusnya). Tidak ada permission atau scope
  baru.
- Isi daftar **bukan data sensitif** (nama agama, nama pendidikan). Data agama per personel tetap hanya dipilih di detail
  (R5H33 K12/K40), tidak berubah.

## Rencana uji

- **Verify baru** `verify/r5h56-sumda-master-data-personel.js`:
  - Superadmin menambah, mengubah, dan menghapus pilihan di kelima set.
  - Hapus pilihan yang masih dipakai → 409.
  - Operator: `GET opsi-dropdown` memuat set baru; `POST /admin/master/sumda-agama` → 403.
  - Formulir personel dengan nilai di luar daftar → 400. Dengan `CAPEG` sebagai pangkat pertama PNS → 201. `CAPEG` sebagai
    pangkat sekarang → 400.
  - Impor berkas sintetis yang memuat `CAPEG` dan Dikbang baru → masuk, `masterBaru` melaporkan nilai baru.
  - Ulangi uji coba 2026-12-15: 14 baris `CAPEG` kini masuk.
- **Regresi:** verify r5h33, r5h34, r5h37, r5h39, r5h40, r5h42 (UKP membaca Dikbang), dan `sumda-master-uji.js`. Belum ada verify khusus Master Data R5G12; pemeriksaannya masuk ke verify R5H56.
- **Suite keamanan:** skenario **x34**:
  - semua aktor operasional, kabag, dan anon → 403/401 di tulis Master Data untuk set baru;
  - Superadmin dengan `must_change_password` → 403;
  - tanpa CSRF → 403;
  - kode/nama berbahaya (kendali, bidi, >120, koma untuk set multi) → 400;
  - hapus saat dipakai → 409;
  - impor dari akun R saja → 403 sebelum body dibaca.
- `npm test`: penjaga migrasi 105 (hanya INSERT ke `sdl_opsi_dropdown`, set_key sesuai daftar).
- Golden harness: golden Master Data hanya untuk set `jenis-surat` (`harness/golden/admin-master/149__*`), jadi set baru
  diperkirakan **tidak** mengubah golden. Dipastikan di `/rencana`; rekam ulang tetap tugas pemilik.

## Pertanyaan untuk `/rencana` (R)

- **R1. K4 untuk Agama dan Pangkat pertama tambahan.** Penambahan otomatis membuat salah ketik (`ISLM`, `CAPEG.`) langsung
  menjadi pilihan baru. Usulan: alias yang sudah ada di kode tetap dipakai (`PROTESTAN` → Kristen, dan seterusnya), dan
  penambahan otomatis hanya berlaku untuk Dikpol/Dikbang/Dikum. Nilai tak dikenal untuk Agama dan Pangkat pertama tetap galat,
  kecuali pemilik memilih ikut otomatis.
- **R2. Data lama di luar daftar.** Personel yang nilainya tidak ada di daftar, misalnya Dikum >120 karakter yang dilewati
  migrasi: PATCH tanpa mengubah kolom itu tetap diterima (pola `pangkatPertamaTetap`). Mengubahnya ke nilai di luar daftar →
  400.
- **R3. Pangkat pertama tambahan untuk Polri.** `CAPEG` khusus PNS. Usulan: daftar tambahan berlaku untuk PNS saja; Polri tetap
  `sdl_polri_rank_master`.
- **R4. Dikbang dan aturan UKP.** UKP mencocokkan teks Dikbang (`SESPIMMEN`, `PKN TK II`, `SESKO AD`, …). Kalau Superadmin
  mengganti nama pilihan, data personel ikut berubah atau tidak? Usulan: ganti nama **tidak** menyentuh data personel (pola
  047). Aturan UKP tetap di kode, dan halaman Master Data memberi catatan bahwa nama Dikbang dibaca aturan UKP.
- **R5. Batas panjang.** Dikum di personel maks 60 karakter, sedangkan nama pilihan maks 120. Usulan: validasi set
  `sumda-dikum` maks 60.
- **R6. Golden harness.** Pastikan tidak ada kasus golden yang membaca semua set sekaligus (lihat Rencana uji).

## Di luar cakupan

- Daftar label di luar Master Personel: kategori aset, jenis diklat, kategori kompetensi, jenis cuti, jenis layanan
  kesejahteraan, BBM, jenis lampiran, dan lainnya (K1, rilis berikutnya).
- Mengelola daftar yang punya aturan lewat UI: pangkat Polri, golongan PNS, status personel, jenis Keluar-Masuk, status Sprin,
  status alur (K6).
- Menonaktifkan pilihan tanpa menghapus. Mengganti nama pilihan sekaligus memperbarui data personel.
- Log aktivitas per user (diajukan lalu dibatalkan pemilik 2026-12-15).
- Arti status "NKRI" di Absen.

---

## Rencana Implementasi

Status: **`/rencana` (2026-12-17), menunggu persetujuan pemilik** untuk K5–K7 (konfirmasi dengan koreksi) dan K9–K13 (baru, § 9).
Belum ada kode. Deviasi **C37**; migrasi **105**; skenario keamanan **x34**.

### 0. Temuan saat membaca kode (koreksi dokumen `/fitur`, dicatat di DEVIATIONS C37 sebelum kode)

| Kode | Temuan | Bukti | Akibat pada rencana |
|---|---|---|---|
| T1 | Kolom `agama` terkunci `CHECK (agama ~ '^(\|Islam\|Kristen\|Katolik\|Hindu\|Buddha\|Konghucu)$')` dan `VARCHAR(12)` | `075_sumda_personel_notulen.sql:13` | "Tanpa ALTER" tidak mungkin untuk Agama: menambah agama lewat Master Data hanya akan jadi ilusi (preseden derajat, `master-data.js:17-23`). Migrasi 105 harus melepas CHECK itu (K10) |
| T2 | `master-data.js` **tidak menulis audit sama sekali**, untuk set mana pun. Tabel `sdl_opsi_dropdown` juga tidak punya versi | `master-data.js:171-267`; `047:28-36` | Premis K8 keliru → diganti K12 |
| T3 | Kode 409 hapus-saat-dipakai adalah **`code_in_use`**, bukan `in_use` | `master-data.js:251` | Teks K3 dan rencana uji disesuaikan |
| T4 | Jabatan/Bagian **sudah bisa ditulis operator** ber-hak U lewat `POST/PATCH/DELETE /subbagsumda/personel/opsi/:set` (R5H33 K27) | `personel-opsi.js:22-25, 60-100`; `personel.js:315` | "Operator tidak bisa mengubah" hanya benar untuk lima set baru. `SET_OPSI` **tidak** diperluas (K5) |
| T5 | `readBody` Master Data hanya merapatkan spasi dan memeriksa panjang/koma; karakter kendali, bidi (U+202E), dan zero-width **diterima** | `master-data.js:105-126` | Harapan x34 "nama berbahaya → 400" butuh perubahan kode (K11) |
| T6 | Formulir Master Personel membaca **`GET /subbagsumda/personel/opsi`**, bukan `/subbagsumda/opsi-dropdown/` (yang kedua hanya untuk formulir registry lama) | `SumdaPersonelR5H27.tsx:130`; `OpsiDropdownR5H8.ts:33` | Pilihan baru dikirim aditif lewat `/personel/opsi` |
| T7 | Pola seed 075 `regexp_replace(btrim(x),'\s+',' ')` menyisakan spasi depan bila nilai diawali tab atau baris baru | `075:60-61` | 105 memakai `btrim(regexp_replace(x,'\s+',' ','g'))` |
| T8 | Lebar kolom personel lebih sempit dari `name` 120: `pangkat_pertama` 40, `agama` 12, `dikpol_pertama` 100, `dikbang_akhir` 100, `dikum` 60 | `075:13-20` | Batas nama per set (R5) |
| T9 | Aturan UKP juga membaca **Dikum**, bukan hanya Dikbang: `jenjangDikum` = awalan `S1/S2/S3` | `ukp-aturan.js:50-53`, `ukp.js:59-73,129-141` | R4 berlaku juga untuk `sumda-dikum` |
| T10 | Bentuk `masterBaru` berbeda: pratinjau berisi larik nama, simpan berisi hitungan | `personel-impor.js:277` vs `:163-170` | Kunci baru mengikuti dua bentuk itu |
| T11 | Bug laten: impor dengan Jabatan/Bagian 1 karakter (mis. `-`) masuk `masterBaru`, lalu INSERT melanggar `CHECK length 2..120` → **seluruh simpan 400 `invalid_input`** | `personel-impor.js:133-138, 167-169`; `umum.js:87` | Untuk Dik* sangat mungkin (sel `-` di Excel) → K13 |
| T12 | Golden harness hanya merekam 142 endpoint Go; untuk Master Data hanya `jenis-surat` (`harness/golden/admin-master/149–152__*`). `opsi-dropdown` dan `/subbagsumda/personel*` tidak ada di `harness/registry.js` | `harness/registry.js:159-169` | R6: golden tidak berubah |

### 1. Backend yang diubah

**Express saja** (`apps/backend-express`). `infra/Caddyfile:30-32` meneruskan seluruh `/api/*` ke `api-express:8080` sejak R6A.
Tidak ada upstream lain, dan `apps/backend/` (Go) tidak dibangun maupun dijalankan. `apps/frontend` ikut berubah (§ 6).

### 2. Dampak kontrak API

Tidak ada rute baru, dan tidak ada rute yang dihapus atau berganti path. Semua perubahan dicatat di `API-CONTRACT.md` § R5H56
(disisipkan sebelum § R5H55) dan dirujuk dari § R5H33.

| Endpoint | Perubahan | Jenis |
|---|---|---|
| `GET/POST/PATCH/DELETE /api/v1/admin/master/:set` | Lima set baru: `sumda-pangkat-pertama`, `sumda-agama`, `sumda-dikpol`, `sumda-dikbang`, `sumda-dikum`. Batas nama per set 40/40/100/100/60, selebihnya 400 `invalid_name`. Hapus saat dipakai personel belum terarsip → 409 `code_in_use`. **K11:** nama berkarakter kendali/format tak terlihat → 400 `invalid_name` untuk **semua** set. **K12:** audit `master_data.*` | Aditif + validasi lebih ketat (K11) |
| `GET /api/v1/subbagsumda/opsi-dropdown/` | Lima kunci baru di objek respons | Aditif |
| `GET /api/v1/subbagsumda/personel/opsi` | Kunci baru `pangkatPertamaTambahan`, `agama`, `dikpol`, `dikbang`, `dikum`, masing-masing `[{code,name}]` (Agama dan Pangkat urut `seq`, Dik* urut `lower(name)`). `filter.agama` kini dari daftar DB (bentuk tetap `string[]`) | Aditif |
| `POST`/`PATCH /api/v1/subbagsumda/personel[/:id]` | `agama`, `dikpolPertama`, `dikbangAkhir`, `dikum` wajib nama dari daftar (tanpa beda huruf besar/kecil → disimpan nama kanonik), kosong, atau **sama persis dengan nilai lama** (R2); selebihnya 400 `pilihan_tidak_dikenal`. Untuk `agama` ini menggantikan enumerasi peka huruf + 400 `invalid_input` di § R5H33. `pangkatPertama` PNS: golongan **atau** nama dari `sumda-pangkat-pertama`; Polri tidak berubah (R3); selebihnya tetap 400 `invalid_rank`. `CAPEG` sebagai `pangkat` → 400 `invalid_rank` (tidak berubah) | Validasi berubah |
| `POST /api/v1/subbagsumda/personel/impor` | `masterBaru` bertambah `dikpol`, `dikbang`, `dikum` (pratinjau berupa larik nama, simpan berupa hitungan). **K9:** pratinjau bertambah `peringatan:[{baris,nrp,nomorJenis,kode,kolom}]` (≤ 1.000) dan `ringkasan.peringatan`; simpan bertambah `peringatan` (angka). **`harap` tetap 4 angka.** Baris dengan Agama atau Pangkat pertama tak dikenal tidak lagi galat (K9) | Aditif + galat → peringatan |
| `GET /api/v1/subbagsumda/personel/impor/contoh` | Teks sheet Petunjuk (AGAMA, PANGKAT PERTAMA, DIK*) | Isi berkas |

### 3. Rollback

- **Ke Go: tidak relevan.** Go pensiun sejak R6A (tag `pre-pensiun-go`), dan Caddy tidak lagi punya jalur ke Go. Go juga tidak
  pernah mengenal `sdl_opsi_dropdown` (047) maupun kolom Master Personel 075.
- **Ke image Express sebelum R5H56** di atas skema 105: start normal, karena `verify()` hanya memeriksa manifest milik image itu
  sendiri (`migrations/index.js:281-292`).
  - Lima set di DB diam: `/admin/master/sumda-agama` → 404, tidak muncul di `opsi-dropdown`.
  - Data personel tidak berubah oleh 105.
  - Personel ber-`CAPEG` tetap bisa di-PATCH selama nilainya tidak diubah (`pangkatPertamaTetap`).
  - Impor lama kembali menolak `CAPEG` (galat).
  - **Personel dengan agama baru** (ditambahkan sesudah deploy) tidak bisa di-PATCH lewat image lama sampai agamanya diganti ke
    salah satu dari enam.
  - CHECK agama tidak dipasang ulang otomatis (tanpa `balik-105.js`); memasang ulang hanya bisa bila semua nilai termasuk enam itu.
  - Frontend wajib ikut di-rollback.
- **Deploy** frontend dan backend bersamaan sesudah `--migrate` (butuh "Izinkan migrasi"). Frontend lama di atas backend baru akan
  mengirim Dik* teks bebas → 400 `pilihan_tidak_dikenal`.

### 4. Migrasi `105_sumda_master_data_personel.sql`

```sql
-- R5H56: daftar pilihan Master Personel dikelola Superadmin. EXPRESS SAJA. Data personel TIDAK diubah (tanpa UPDATE/DELETE),
-- tanpa tabel/permission baru.
-- 1. [DITINJAU] K10: CHECK enam agama (075) diganti batas bentuk; 12 -> 40 (memperlebar varchar = tanpa rewrite).
ALTER TABLE sdl_sumda_personel DROP CONSTRAINT sdl_sumda_personel_agama_check, ALTER COLUMN agama TYPE VARCHAR(40),
  ADD CONSTRAINT sdl_sumda_personel_agama_check CHECK (agama = '' OR length(btrim(agama)) BETWEEN 2 AND 40);

-- 2. Isian tetap K7 (urutan VALUES = urutan seq).
INSERT INTO sdl_opsi_dropdown(set_key, code, name) VALUES
 ('sumda-agama', 'AG' || upper(substr(md5('islam'), 1, 12)), 'Islam'),
 ... Kristen, Katolik, Hindu, Buddha, Konghucu ...,
 ('sumda-pangkat-pertama', 'PP' || upper(substr(md5('capeg'), 1, 12)), 'CAPEG')
ON CONFLICT DO NOTHING;

-- 3. Dik*: nilai unik personel belum terarsip (tiga INSERT serupa: DP/dikpol_pertama/100, DB/dikbang_akhir/100, DK/dikum/60).
INSERT INTO sdl_opsi_dropdown(set_key, code, name)
SELECT DISTINCT ON (lower(n)) 'sumda-dikpol', 'DP' || upper(substr(md5(lower(n)), 1, 12)), n
  FROM (SELECT btrim(regexp_replace(dikpol_pertama, '\s+', ' ', 'g')) AS n FROM sdl_sumda_personel WHERE deleted_at IS NULL) s
 WHERE length(n) BETWEEN 2 AND 100 AND n ~ '[[:alnum:]]' AND n !~ '[[:cntrl:]]'
   AND n !~ '[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]'
 ORDER BY lower(n), n
ON CONFLICT DO NOTHING;
```

Seed aman untuk data apa pun:
- `DISTINCT ON (lower(n))` mencegah bentrok di dalam satu INSERT; `ON CONFLICT DO NOTHING` tanpa target juga menangkap indeks unik
  ekspresi `(set_key, lower(name))`.
- Panjang disaring sampai batas kolom (≤ 120, jadi CHECK `047:31` tidak pernah dilanggar).
- Nilai tanpa huruf/angka (`-`, `--`, `..`) dan nilai berkarakter kendali/format tidak masuk daftar; tetap tersimpan di personel
  sebagai "nilai lama" (R2).
- Tabrakan 12 hex md5 (sekitar 2⁻⁴⁸) hanya membuat satu nilai terlewat, juga menjadi nilai lama.
- `ALTER` memegang ACCESS EXCLUSIVE sebentar dan memindai CHECK atas ribuan baris (milidetik), di dalam transaksi runner.

Penjaga:
- `src/migrations/index.js` `MANIFEST`: komentar R5H56 + `'sql/105_sumda_master_data_personel.sql',`.
- `src/migrations/safety.js`: `R5H56_SQL` (ALTER persis), `R5H56_STATEMENTS`, entri `REVIEWED_STATEMENTS[...105...]` (pola 101).
- `test/migrations.test.js`, test `R5H56 105`: `migrationSafetyIssue = ''`; pernyataan pertama = ALTER yang ditinjau; sisanya
  `INSERT INTO SDL_OPSI_DROPDOWN(...)`; himpunan `set_key` = lima set `OPSI_DROPDOWN` baru; batas panjang seed = `nameMax`; agama =
  enam nama berurutan; tanpa `UPDATE|DELETE FROM|CASCADE|SDL_PERMISSIONS`; kasus negatif (DROP CONSTRAINT saja, `TYPE TEXT`,
  `UPDATE sdl_sumda_personel`, `DELETE FROM sdl_opsi_dropdown`) ditolak.

**Pratinjau produksi (kueri baca-saja, dijalankan pemilik sebelum deploy):** jumlah nilai unik dan 30 nilai teratas per kolom
Dik*, untuk menangkap nilai sampah (`TIDAK ADA`, `BELUM`) yang akan masuk daftar dan tidak bisa dihapus selama dipakai (K3).

### 5. Otorisasi

- **Bukan Engine A maupun Engine B.**
- Tulis Master Data: `AuthorizeRoleEditor` (`requireRoleEditor`, `app.js:115`) — Superadmin + `identity.roles.manage` +
  `NOT must_change_password` diputus di SQL (`guards.js:66-77`), ditambah CSRF/Origin. Tidak berubah.
- Baca oleh operator: `/subbagsumda/opsi-dropdown/` memakai `AuthorizeOperational` (`app.js:131`); `/subbagsumda/personel/opsi`,
  validasi formulir, dan impor memakai `need()` Sumda = `PERMIT_SQL` (`umum.js:38-47`): grant aktif unit `subbagsumda` + permission
  role, Superadmin dikecualikan di SQL. Impor tetap R∧C∧U **sebelum** body dibaca.
- **Tidak ada permission atau scope baru** (K5). Lima set baru **tidak** masuk `SET_OPSI`, jadi operator tidak bisa menulisnya.
- **Penyaringan:** isi daftar global per set, bukan data per unit; setiap query memuat `set_key=$n` di WHERE
  (`master-data.js:150,187,221,255`); cek "masih dipakai" adalah `EXISTS` di SQL (`opsi-dropdown.js:39-43`).
- Agama per personel tetap hanya di detail (`KOLOM_DETAIL`). Peringatan impor dan audit **tidak** memuat nilai agama.

### 6. Berkas dibuat/diubah

**Express**
- `src/modules/unitwork/opsi-dropdown.js`: lima entri `{set, unit:'subbagsumda', kolom, nameMax}`.
- `src/modules/unitwork/master-data.js`: `nameMax` per set; K11 tolak `[\u0000-\u001F\u007F]`, `\p{Cf}`, surrogate tunggal; K12
  POST/PATCH/DELETE dalam transaksi + audit `master_data.create|update|delete` `{set, code}`.
- `src/modules/subbagsumda/personel-opsi.js`: `SET_PILIHAN` (lima set); `GET /opsi` lima kunci baru + `filter.agama` dari DB;
  `SET_OPSI` tidak berubah.
- `src/modules/subbagsumda/personel.js`: `validasi()` — agama dan Dik* lewat `namaMaster` (pola K28); `pangkatPertama` PNS:
  golongan / daftar tambahan / sama dengan lama; `FILTER_KOLOM` agama 12 → 40.
- `src/modules/subbagsumda/personel-normalisasi.js`: alias agama → kanonik, selain itu nilai mentah tanpa galat (K9);
  `pangkatPns()` tidak diubah.
- `src/modules/subbagsumda/personel-impor.js`: `klasifikasi()` memuat tujuh set di dalam transaksi; Dik* baru → `masterBaru`;
  agama/pangkat pertama tak dikenal → peringatan; K13 nilai < 2 karakter / tanpa huruf-angka → peringatan `pilihan_tidak_sah`;
  teks Petunjuk; metadata audit impor + `peringatan`.
- `src/migrations/index.js`, `src/migrations/safety.js`, `test/migrations.test.js` (§ 4).
- `test/sumda-personel-pilihan.test.js` (baru): normalisasi, konsistensi `SET_PILIHAN` ↔ `OPSI_DROPDOWN`, `readBody` K11.
- `verify/r5h56-sumda-master-data-personel.js` (baru); `verify/sumda-master-uji.js` (set mana pun); `verify/r5h33-sumda-personel-impor.js`
  (`AGAMA='CERAI'` galat → peringatan).
- `security/scenarios/r5h56.js` (baru) + `security/index.js` (x34 sesudah x33).

**Frontend** (ikuti `docs/DESIGN-BRIEF.md`; tanpa komponen atau pustaka baru)
- `MasterDataR5G12.tsx`: lima baris grup Sumda, `maxLength` per set, blurb Dikbang/Dikum ("Nama dibaca aturan UKP … mengganti nama
  tidak mengubah data personel") dan Pangkat pertama tambahan ("khusus PNS, bukan pangkat sekarang").
- `SumdaPersonelR5H27.tsx`: dropdown Agama/Dik* tanpa tombol tambah + opsi "(data lama)"; pangkat pertama PNS dengan `<optgroup>`
  tambahan; catatan "Pilihan dikelola Superadmin (Master Data)".
- `SumdaPersonelImporR5H33.tsx`: `masterBaru` lima kunci, rincian Dik*, daftar peringatan, ringkasan hasil.

**Dokumen**: dokumen ini; `API-CONTRACT.md` § R5H56; `DEVIATIONS.md` C37 (T1–T12, sebelum kode); `docs/R2D5-SECURITY-TESTS.md`
(x34, 55/55); `MIGRATION-PLAN.md` § LANJUT DARI SINI. Angka `CLAUDE.md`: tugas terpisah pemilik.

### 7. Pengujian

**Verify baru `verify/r5h56-sumda-master-data-personel.js`** (data uji berawalan `R5H56UJI`):
- A. Seed 105: enam agama berurutan, `CAPEG` ada, kode `^(AG|PP|DP|DB|DK)[0-9A-F]{12}$` = md5 nama, tanpa nama tanpa huruf/angka.
- B. Superadmin: tambah/ubah/hapus di kelima set; melebihi batas → 400 `invalid_name`; hapus yang dipakai → 409 `code_in_use`;
  dipakai personel terarsip saja → 200.
- C. Operator: `GET /opsi-dropdown/` dan `/personel/opsi` memuat set baru; `POST /admin/master/sumda-agama` → 403;
  `POST /personel/opsi/agama` → 400.
- D. Formulir: di luar daftar → 400; `islam` → `Islam`; `CAPEG` PNS → 201; `CAPEG` Polri / sebagai pangkat → 400; nilai lama di
  luar daftar tidak diubah → 200, diubah ke nilai lain di luar daftar → 400 (R2).
- E. Ganti nama `SESPIMMEN`: data personel dan hasil UKP tidak berubah (R4).
- F. Impor sintetis: `CAPEG` PNS masuk; `ISLM` → baris masuk, agama tidak ditulis, peringatan tanpa nilai; `PROTESTAN` → Kristen;
  Dikbang baru → `masterBaru.dikbang`; Dikbang `-` → peringatan, impor tidak 400 (K13); impor ulang → `masterBaru` kosong.
- G. Uji coba 2026-12-15 diulang di dev: 14 baris `CAPEG` kini masuk.
- H. Audit K12 hanya `{set, code}`.

**Regresi:** verify `r5h33` (disesuaikan K9), `r5h34`, `r5h37`, `r5h39`, `r5h40`, `r5h42`, `sumda-master-uji.js`, `npm run verify`,
`npm test`.

**Skenario keamanan x34** (`security/scenarios/r5h56.js`): anon → 401; operator/kasubbag lain/kabag → 403 di `/admin/master/<lima
set>`; operator `POST /personel/opsi/{agama,dikbang,pangkat-pertama}` → 400 tanpa baris tertulis; Superadmin tanpa Origin/CSRF,
`must_change_password`, tanpa `identity.roles.manage`, role nonaktif → 403; Superadmin `GET /subbagsumda/personel/opsi` → 403;
nama dengan U+0007/U+202E/U+200B, melebihi `nameMax`, kode tidak sah → 400; hapus saat dipakai → 409; impor akun R saja → 403
sebelum body dibaca; audit tanpa nama. Target suite **55/55**.

**Uji mutasi** (dibatalkan sesudahnya, semuanya harus MERAH): (1) `namaMaster` Dikbang dibuang; (2) set baru masuk `SET_OPSI`;
(3) `nameMax` dikum 120; (4) pemeriksaan K11 dibuang; (5) jalur peringatan tetap menulis agama — sesudah 105 aplikasi satu-satunya
penjaga keanggotaan agama; (6) lookup CAPEG dibuka untuk Polri.

**Golden (R6):** tidak berubah (T12). `harness compare` tetap dijalankan di `/verifikasi` dengan harapan 0 beda.

### 8. Jawaban R1–R6

- **R1.** Alias tetap dipakai; auto-tambah hanya untuk Dik* (K4). Agama dan Pangkat pertama yang tak dikenal → **peringatan, bukan
  galat** (sesuai preferensi pemilik, pola R5H54 K1): baris tetap masuk, kolom itu tidak ditulis, dilaporkan `pilihan_tidak_dikenal`
  + kolom (tanpa nilai). Salah ketik tidak mencemari daftar dan tidak memblokir personel. Konflik nama↔golongan dari `pangkatPns`
  tetap galat. Alternatif di K9.
- **R2.** Pola `namaMaster` K28 untuk Agama dan Dik* (sama persis dengan nilai lama → lolos), `pangkatPertamaTetap` untuk Pangkat.
  Berlaku juga untuk nilai yang dilewati seed 105. Impor: nilai yang sama dengan nilai tersimpan tidak ditambahkan ke daftar.
- **R3.** Daftar tambahan hanya untuk PNS. Polri tetap `sdl_polri_rank_master` lewat `cekPangkat`. Form menampilkan tambahan hanya
  untuk PNS.
- **R4.** Ganti nama tidak menyentuh data personel (pola 047); aturan UKP tetap di kode. Diperluas ke **Dikum** (T9). Catatan di
  Master Data + verify E. Risiko sisa di § 10.
- **R5.** `nameMax` per set = lebar kolom (PP 40, Agama 40 sesudah 105, Dikpol 100, Dikbang 100, Dikum 60), dipakai seed, validasi
  formulir, dan impor.
- **R6.** Golden Master Data hanya `jenis-surat` 149–152; registry harness hanya 142 endpoint Go. Golden tidak berubah.

### 9. Keputusan untuk pemilik

| Kode | Usulan | Alternatif |
|---|---|---|
| K5 | Konfirmasi, dengan koreksi T4: lima set baru **hanya** Superadmin; Jabatan/Bagian tetap juga bisa ditambah operator ber-U (R5H33 K27, tidak diubah) | Cabut juga hak operator atas Jabatan/Bagian (rilis lain) |
| K6 | Konfirmasi sesuai tabel inventarisasi | — |
| K7 | Konfirmasi dengan revisi: rapat-lalu-`btrim` (T7); nilai tanpa huruf/angka atau berkarakter kendali tidak di-seed; batas = lebar kolom | Pola 075 apa adanya |
| K8 → **K12** | Audit baru `master_data.create/update/delete` untuk **semua** set, metadata `{set, code}` saja | Tanpa audit, atau hanya lima set baru |
| **K9** (R1) | Agama/Pangkat pertama tak dikenal di impor → peringatan, kolom tidak ditulis | (a) galat seperti sekarang; (b) ikut ditambahkan otomatis |
| **K10** | 105 melepas CHECK enam agama → `CHECK (agama='' OR length(btrim(agama)) BETWEEN 2 AND 40)`, `VARCHAR(40)` | Keluarkan Agama dari cakupan R5H56 |
| **K11** | Tolak karakter kendali/format/surrogate di nama Master Data untuk **semua** set (dicatat C37) | Hanya lima set baru |
| **K13** | Perbaiki T11 untuk Jabatan/Bagian/Dik*: nilai < 2 karakter atau tanpa huruf/angka → peringatan, bukan 400 seluruh impor | Hanya Dik* |

### 10. Risiko

1. **Penjaga DB untuk agama hilang** (K10); keanggotaan hanya dijaga aplikasi. Mitigasi: CHECK bentuk baru, verify F, uji mutasi 5.
2. **Nilai sampah produksi** ikut ter-seed dan tidak bisa dihapus selama dipakai (K3). Mitigasi: kueri pratinjau sebelum deploy.
3. **Daftar Dik* panjang** (ratusan): Master Data dibatasi 200 baris + pencarian; dropdown formulir jadi panjang.
4. **Ganti nama Dikbang/Dikum** bisa membuat pilihan baru tidak dikenali UKP (R4).
5. **Formulir lebih ketat dari impor** (by design K4/K5): nilai baru lewat formulir menunggu Superadmin.
6. **Kontrak berubah:** galat agama `invalid_input` → `pilihan_tidak_dikenal`, kini tanpa beda huruf; impor ber-agama salah tidak
   lagi galat.
7. **Rollback image:** personel ber-agama baru tidak bisa di-PATCH lewat image lama (§ 3).
8. **Dev:** 105 di atas data UJIIMP (2.953 personel) mengisi daftar Dik* dari data uji. Skrip pembersih `scratchpad/ujiimp` perlu
   ikut menghapus entri `sumda-dik*` yang tidak dipakai, atau pembersihan dijalankan sebelum `--migrate`.
9. **Lookup di dalam transaksi:** pencocokan dilakukan di `klasifikasi()` dalam transaksi simpan, supaya penghapusan pilihan di
   tengah impor tidak membuat nilai yatim (pola Jabatan).

### 11. Urutan langkah (satu commit per langkah)

1. `docs(subbagsumda): R5H56 /rencana` + DEVIATIONS C37 (sebelum kode; berhenti untuk persetujuan).
2. `feat(subbagsumda): migrasi 105` — SQL, `safety.js`, `MANIFEST`, `migrations.test.js` → `npm test`.
3. `feat(admin): Master Data lima set Sumda, batas nama per set, tolak karakter tak terlihat, audit master_data.*`.
4. `feat(subbagsumda): formulir Master Personel memvalidasi Agama/Dik*/Pangkat pertama tambahan + /personel/opsi aditif`.
5. `feat(subbagsumda): impor Master Personel — Dik* otomatis, CAPEG, peringatan pilihan tak dikenal, perbaikan nilai 1 karakter`.
6. `test(subbagsumda): verify R5H56 + penyesuaian verify R5H33/sumda-master-uji`.
7. `test(security): x34 Master Data Sumda R5H56` → 55/55.
8. `feat(frontend): Master Data lima daftar Sumda, dropdown formulir personel, ringkasan impor` → `npm run build`; persetujuan UI
   pemilik di browser.
9. `docs(subbagsumda): R5H56 kontrak API, R2D5 55/55, MIGRATION-PLAN, status` → `/verifikasi` dan `/review`.

## Menyimpang dari rencana

- **x34 menemukan bug lama (R5G12):** `/admin/master/__proto__` dan `/constructor` jatuh ke `Object.prototype` → 500. Diperbaiki
  (`Object.hasOwn`, kini 404) karena berkasnya memang diubah R5H56; dicatat di DEVIATIONS C37. Hanya terjangkau Superadmin.
- **BOM (U+FEFF) di nama Master Data** tidak ditolak 400 melainkan dibuang: perapatan spasi JavaScript (`\s`) menganggapnya
  spasi, jadi nama tersimpan tanpa BOM. Karakter format lain (zero-width, bidi, soft hyphen) tetap 400 (K11).
- **Peringatan "sama dengan nilai tersimpan":** Dik*/Jabatan/Bagian berisi "-" yang **sudah** tersimpan di personel tidak
  diperingatkan ulang setiap impor (tidak ada yang berubah). Peringatan hanya untuk nilai yang akan menulis sesuatu.
- **Pratinjau ulang uji coba 2026-12-15 (G) di dev:** 14 baris CAPEG tidak lagi galat pangkat; kini tertahan `nip_tidak_sah`
  karena berkas uji buatan saya memberi PNS nomor 8 digit (artefak data uji, bukan aplikasi). Impor CAPEG dengan NIP sah dibuktikan
  verify F.
- **Dev:** migrasi 105 diterapkan di atas data UJIIMP; daftar Dik* awal di dev = 4 Dikpol, 24 Dikbang, 6 Dikum (dari data yang ada).

## Hasil review (2026-12-17)

Tanpa temuan Wajib. Disarankan yang dikerjakan (disetujui pemilik):

| Kode | Temuan | Perbaikan |
|---|---|---|
| S1 | Pilihan diganti nama Superadmin, lalu impor memuat nama lamanya → kode deterministik bentrok → seluruh impor 409 `master_bentrok` (juga Jabatan/Bagian sejak R5H33) | `kodeBebas` di `personel-impor.js`: kode bentrok → kode turunan md5(nama + '#n'); verify G |
| S2 | Tidak ada batas pilihan baru per impor (satu berkas bisa menambah ribuan pilihan) | `MAKS_PILIHAN_BARU = 100` per daftar per impor; kelebihan → peringatan `pilihan_baru_terlalu_banyak`, kolom dilewati; verify G |
| S3 | `GET /subbagsumda/opsi-dropdown/` (hanya `operational`) ikut mengirim lima daftar ke unit mana pun | `bacaUnit: false` di lima entri; formulir tetap lewat `/personel/opsi`; x34 + verify C |
| M1 | §5.7.3 kontrak tidak menunjuk ke § R5H56 | penunjuk ditambahkan |
| M2 | BOM: komentar/kontrak menyiratkan 400, kenyataannya dibuang | komentar, kontrak, C37 diselaraskan |

x34 diperluas: PATCH/DELETE operator ke lima daftar, PATCH Master Data oleh operator/unit lain, Superadmin di POST/PATCH
personel dan impor, `__proto__`/`constructor` di GET/PATCH/DELETE, Dik* berkarakter format lewat impor, PATCH agama di luar
daftar (400) vs nilai lama (200), opsi-dropdown tanpa lima daftar. Sesudah perbaikan: `npm test` 257/257, security 55/55,
verify R5H56 + R5H33 lulus, frontend build OK.

Tidak dikerjakan (Catatan): balapan hapus pilihan ‖ simpan personel (nilai jadi "nilai lama", tanpa eskalasi); `harap`
tanpa peringatan; `autoCode` frontend memotong 24 karakter; filter seed 105 lebih sempit dari K11; filter agama memakai
nama daftar terkini. M3 (angka CLAUDE.md) menunggu persetujuan pemilik.
