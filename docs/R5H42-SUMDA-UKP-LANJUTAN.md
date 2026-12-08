# R5H42 — Subbagsumda: UKP lanjutan (pedoman sebagai acuan, UKP bintara, syarat eselon, daftar periksa berkas)

Status: **rancangan `/fitur` + `/rencana` selesai; semua keputusan disetujui.** K1–K5 diputuskan pemilik 2026-12-07 ("oke lanjutkan, aku setuju").
K6–K12 dan R1–R24 (§ Rencana Implementasi 9) disetujui sesuai rekomendasi tabel 2026-12-08 ("setujui saja sesuai tabel ya").
K8 diputuskan pemilik 2026-12-08 dari sumber resmi: daftar eselon mengikuti **Perkap 9/2016 Sisbinkar** (§ Menyimpang dari rencana).
**`/implementasi` selesai 2026-12-08** di branch `feat/r5h42-sumda-ukp-lanjutan` (belum di-push): migrasi 085, backend, ekspor/dashboard,
x21 (suite Express 41/41), frontend (tab Perwira/Bintara/Rekap/Berkas, isian Master, kartu dashboard, Laporan). Verify r5h42 dan
regresi r5h27/r5h32/r5h33/r5h34/r5h37/r5h39/r5h40 lulus; uji mutasi merah. Berikutnya: `/verifikasi`, `/review`, lalu rekam ulang golden
(pemilik) dan cek tampilan dengan pengguna.

Khusus Express (satu-satunya backend sejak R6A). Nomor yang dipesan:
- migrasi **085** (079 dicadangkan R5H15, 080/082 = R5H38, 081 = R5H39, 083 = R5H40, **084 dipesan R5H41 Dokumen Hukum Binfung**);
- skenario keamanan **x21** (x20 dipesan R5H41);
- DEVIATIONS **C22** (C21 disisihkan untuk R5H41).

Nomor R5H41 sudah dipakai rilis Binfung "Dokumen Hukum" (sesi lain, belum di-merge). Bila urutan merge berubah,
nomor migrasi disesuaikan saat `/rencana` atau `/implementasi`.

Usulan branch: `feat/r5h42-sumda-ukp-lanjutan` dari `main`. R5H39 (PR #15) dan R5H40 (PR #16) sudah di-merge ke `main`.

Melanjutkan **R5H34** (Prediksi & Rekap UKP perwira, `docs/R5H34-SUMDA-ANIMO-SIP-UKP.md`, migrasi 077).

Sumber (folder `panduan/`, tidak di-commit):
- `PERSYARATAN KENAIKAN PANGKAT  PERWIRA.JPG`, judul "Pedoman Cek UKP", berpedoman Perkap 3/2016:
  - tabel MDP/MDDP dan eselon jabatan per pangkat tujuan ("KNP KE");
  - 12 berkas administrasi ("SIPP harus lengkap").
- `PERSYARATAN KENAIKAN PANGKAT BINTARA.jpeg`:
  - MDDP bintara;
  - Pasal 16 ayat 3 (percepatan);
  - 11 berkas administrasi.
- `PERATURAN KEPOLISIAN ... NOMOR 11 TAHUN 2018 (ADM KEPANGKATAN POLRI).pdf`: Pasal 16, syarat khusus kenaikan pangkat reguler, termasuk eselon. Teksnya bisa diekstrak dengan `pdftotext -layout`.

## Kebutuhan (kata pemilik)

- "kamu bisa baca informasi yang ada di pdf dan file gambar di folder panduan, itu terkait persyaratan kenaikan pangkat deh" (2026-12-07).
- "oke kita kerjakan yang satyalancana baru kemudian kita kerjakan yang ukp lanjutan" (2026-12-07).
- Lima rekomendasi `/fitur` disetujui: "oke lanjutkan, aku setuju" (2026-12-07).

## Kondisi sekarang (hasil membaca pedoman dan kode)

`ukp-aturan.js` (R5H34) menyalin rumus Excel sheet `DATA UKP`. Barisnya disusun per pangkat **asal**, sedangkan pedoman
menyusunnya per pangkat **tujuan** ("KNP KE"). Hasil perbandingannya:

| # | Pangkat asal → tujuan | Pedoman (MDP/MDDP, eselon) | Kode R5H34 | Selisih |
|---|---|---|---|---|
| A1 | AKBP → KOMBES | (1) Sespimmen / S3 Dinas / S2 Dinas disetarakan / Sub Spesialis / Pim Tk. II: 21/4 · (2) S2 Dinas / S3 Non Dinas akreditasi B: 27/8 · eselon **II.B.3** | sespim 21/4 (daftar memakai `SESKO AD`), s2_s3 27/8, lainnya "tidak bisa" | Sespim memakai daftar berbeda (K14a); eselon tidak dicek |
| A2 | KOMPOL → AKBP | (1) Sespimmen dst. 17/4 · (2) S2 Dinas 19/6 · (3) STIK / Sespimma / Spesialis / Pim Tk. III 21/8 · (4) **S2 Non Dinas akreditasi B 24/9** · (5) Non Dikbang 27/10 · eselon **III.A.2** | sespim 17/4 (`SESKO TNI`), s2_s3 19/6 (termasuk **dikum** S3), ptik 21/8, lainnya 27/10 | **Cabang 24/9 tidak ada**: S2 non dinas jatuh ke 27/10. Dikum S3 non dinas dianggap 19/6 |
| A3 | AKP → KOMPOL | (1) S2 Dinas / S3 Non Dinas 13/5 · (2) STIK / Sespimma / Spesialis / Pim Tk. III 13/5 · (3) S2 Non Dinas akreditasi B 15/7 · (4) Non Dikbang 17/9 · eselon **III.B** | s2_s3 13/5, ptik 13/5, dikum S2 15/7 (tanpa cek akreditasi), lainnya 17/9 | Dinas/Non Dinas dan akreditasi tidak dicek |
| A4 | IPTU → AKP | AKPOL / SIPSS / SIP / SAG PA: 8/4 · eselon **IV.A** | 8/4 | Eselon tidak dicek |
| A5 | IPDA → IPTU | AKPOL / SIPSS / SIP / SAG PA: 4/4 · eselon **IV.B** | 4/4 + keanehan hari MDDP (K14c) | Keanehan Excel |
| A6 | Bintara | Aipda→Aiptu 5 · Bripka→Aipda 6 · Brigadir→Bripka 6 · Briptu→Brigadir 5 · Bripda→Briptu 5 (MDDP saja) | **Tidak ada** | Fitur baru |
| A7 | Percepatan bintara (Pasal 16 ayat 3) | Berlaku **sekali dalam golongan bintara**, bersifat **kumulatif**: Dikjur ≥ 1 bulan = 6 bulan (1 periode); ijazah S1/S2/S3 akreditasi min. B = 1 tahun (2 periode) | Tidak ada | Fitur baru |
| A8 | Berkas administrasi | Perwira 12 item, butir 12 "lulus uji beladiri" hanya **bagi PAMA**. Bintara 11 item: transkrip, akreditasi BAN-PT, ijazah Dikjur, SKHP/Litpers, beladiri & TKJ | Tidak ada | Fitur baru |

Temuan data dan kode:

| # | Temuan | Dampak |
|---|---|---|
| T1 | Master Personel tidak punya kolom status **Dinas/Non Dinas**, **akreditasi**, **Dikjur**, atau penanda percepatan. **Koreksi M3:** eselon sudah ada sebagai kolom `nivelering` (R5H33) | Kolom baru di Master (K2, K4) |
| T2 | Di Master lokal, `dikbang_akhir` berisi 38× `SESPIMTI` dan 1× `LEMHANNAS`, yang berada di atas Sespimmen tetapi tidak dikenal kode | AKBP pemilik SESPIMTI sekarang dinilai "tidak bisa naik", KOMPOL kena 27/10 (K1) |
| T3 | Kode pangkat bintara di rank master: `BRIPDA`, `BRIPTU`, `BRIGPOL` (= Brigadir), `BRIPKA`, `AIPDA`, `AIPTU` | Transisi bintara memakai kode ini |
| T4 | `ukp.js` memilih perwira dengan `jenis IS DISTINCT FROM 'PNS'`, tanpa fallback NIP seperti R5H39/R5H40 (R1) | Disamakan di `/rencana` |
| T5 | Verify R5H34 dan "pembanding Excel" menegaskan hasil **persis Excel** | Uji itu harus diubah mengikuti pedoman. Catat di DEVIATIONS C22 sebelum kode (aturan kontrak no. 3) |
| T6 | Rekap R5H34 K17 (semantik baris RILL/DSP) masih menunggu konfirmasi pengguna | Tidak diubah di sini |
| T7 | Karier R5H28 punya pengajuan jenis `UKP` dengan alur status | Daftar periksa berkas (K5) **berdiri sendiri** per calon per periode. Tautan ke pengajuan Karier dinilai di `/rencana` (K11) |

## Keputusan

| # | Hal | Keputusan | Oleh |
|---|---|---|---|
| K1 | Acuan aturan UKP | **Pedoman Cek UKP menggantikan rumus Excel** (mengubah R5H34 K2). Turunannya ada di empat baris berikutnya (K1a–K1d) | Pemilik |
| K1a | Daftar setara Sespimmen | **Satu daftar** untuk AKBP dan KOMPOL: SESPIMMEN, SESKO TNI, SESKO AD, SESKO AL, SESKO AU, PKN TK II, DIKLATPIM TK.II, **dan yang lebih tinggi** (SESPIMTI, LEMHANNAS). Menghapus K14a | Pemilik |
| K1b | Tanggal UKP | **Periode UKP berikutnya (1 Jan atau 1 Jul) pada atau setelah** MDP dan MDDP terpenuhi. Pembulatan Excel "Jan–Feb mundur ke 1 Januari" (K14b) dibuang | Pemilik |
| K1c | MDDP IPDA | Dihitung biasa dari TMT pangkat terakhir. Keanehan hari (K14c) dibuang | Pemilik |
| K1d | Selisih dibanding Excel | Tanggal prediksi sebagian perwira bergeser. Daftar perubahannya dicatat di DEVIATIONS C22 dan ditampilkan di catatan halaman UKP | Pemilik |
| K2 | Dinas/Non Dinas dan akreditasi | Kolom Master baru: **status pendidikan umum** (`Dinas` / `Non Dinas` / kosong) dan **akreditasi** (`A` = Unggul/A, `B` = Baik Sekali/B, `C` = Baik/C, kosong). Diisi lewat formulir dan impor Excel. **Selama kosong, S2/S3 diperlakukan sebagai Non Dikbang** (cabang paling lambat) dan diberi tanda "data kurang" | Pemilik |
| K3 | Syarat eselon | ~~Kolom Master baru~~ Dibaca dari kolom Master **Nivelering** yang sudah ada (M3). Prediksi menampilkan pemeriksaan ✓ memenuhi / ✗ belum / – belum diisi terhadap eselon minimal pangkat tujuan. **Tidak menggeser tanggal** | Pemilik |
| K4 | UKP bintara | Tanggal reguler = TMT pangkat terakhir + MDDP, lalu periode berikutnya (K1b). Kolom Master baru: **Dikjur** (nama Dikjur ≥ 1 bulan; kosong = belum) dan dua penanda: **percepatan Dikjur sudah dipakai**, **percepatan ijazah sudah dipakai**. Prediksi menampilkan **tanggal reguler** dan **tanggal dengan percepatan** bila berhak (maksimal 1,5 tahun, kumulatif). Rekap bintara = jumlah UKP per tahun per transisi, tanpa RILL/DSP | Pemilik |
| K5 | Daftar periksa berkas | Satu checklist **per calon per periode UKP**: 12 item perwira (butir beladiri hanya PAMA: IPDA/IPTU/AKP) atau 11 item bintara. Status per item `Ada` / `Belum` / `Tidak perlu`, plus catatan ≤ 200 karakter. **Tanpa unggah berkas** (SIPP tetap sumbernya). Melihat butuh `personel.read`, mengisi butuh `personel.update`. **Tidak ada permission baru** (melanjutkan R5H34 K4) | Pemilik |
| K6 | Penerima percepatan "ijazah" | S1, S2, atau S3 (dari `dikum`) dengan akreditasi `A` atau `B`. **Satu** percepatan ijazah per golongan bintara, walau punya beberapa ijazah | Usulan |
| K7 | Periode calon berkas | Calon periode P = personel yang tanggal prediksinya (reguler atau dengan percepatan) jatuh pada P. Operator juga bisa membuka checklist personel lain secara manual (mis. yang tertunda dari periode sebelumnya) | Usulan |
| K8 | Daftar eselon yang sah | Nivelering tetap teks bebas; dinormalkan (`IIIB2` → `III.B.2`) ke daftar **Perkap 9/2016 Sisbinkar**: I.A, I.B, II.A, II.B.1, II.B.2, II.B.3, III.A.1, III.A.2, III.B.1, III.B.2, IV.A, IV.B. "Memenuhi" = eselon jabatan **setara atau lebih tinggi** dari minimal; minimal pedoman "III.B" terpenuhi oleh III.B.2 ke atas. Minimal IPDA → IPTU = **IV.B** (pedoman), walau Perpol 11/2018 Pasal 16 (1) h menulis IV.A | Pemilik, 2026-12-08 |
| K9 | Ekspor dan dashboard | Modul ekspor baru `ukp-bintara` dan `ukp-berkas` (hak `personel.read` + `laporan.export`). Kartu dashboard "Berkas UKP periode berikutnya belum lengkap" | Usulan |
| K10 | Impor Excel Master | Kolom opsional baru: `STATUS DIKUM`, `AKREDITASI`, `DIKJUR` (eselon lewat `NIVELERING` yang sudah ada, M3). Nilai yang tidak dikenal menjadi galat baris. Dua penanda percepatan **tidak** diimpor; diisi lewat formulir | Usulan |
| K11 | Hubungan dengan Karier `UKP` (R5H28) | Tidak ditautkan di rilis ini. Layar checklist cukup menampilkan tautan ke pengajuan Karier UKP personel yang sama bila ada | Usulan |
| K12 | Riwayat dan audit | Audit `subbagsumda.ukp.berkas` `{periode, golongan, kode[] yang berubah, version}`, **tanpa catatan**. Perubahan kolom Master baru memakai event `personel.update` yang sudah ada (nama field saja) | Usulan |

## Alur

```
Master Personel (formulir / impor)
  └─ isi: status dikum, akreditasi, eselon, Dikjur, penanda percepatan
        │
        ▼
Prediksi & Rekap UKP (menu yang sudah ada, R5H34)
  ├─ tab Perwira : aturan pedoman (K1), cabang S2 Non Dinas 24/9, cek eselon (K3), tanda "data kurang" (K2)
  ├─ tab Bintara : tanggal reguler + tanggal percepatan (K4, K6)
  ├─ tab Rekap   : rekap perwira (R5H34, angka mengikuti K1) + rekap bintara (jumlah per tahun)
  └─ tab Berkas  : pilih periode (1 Jan / 1 Jul) → daftar calon perwira + bintara (K7)
                      └─ buka checklist calon → tandai Ada / Belum / Tidak perlu + catatan → simpan (version)
```

Tidak ada alur status persetujuan. Checklist hanyalah catatan kelengkapan; keputusan UKP tetap di luar sistem (SIPP / Ro SDM).

## Backend yang melayani

`infra/Caddyfile`: sejak R6A seluruh `/api/*` diteruskan ke `api-express:8080`. **Express saja.** Prefix yang sudah ada:
`/api/v1/subbagsumda/ukp` (R5H34) dan `/api/v1/subbagsumda/personel` (R5H27/R5H33).

## Endpoint baru / berubah

Prefix `/api/v1/subbagsumda`. Guard operasional. `R` = `personel.read`, `U` = `personel.update`, `E` = `laporan.export`.

| Method | Path | Hak | Baru/berubah | Isi |
|---|---|---|---|---|
| GET | `/ukp` | R | **Berubah (nilai)** | Aturan pedoman (K1). Cabang baru `s2_non_dinas`. Tambahan aditif per item: `dikumStatus`, `dikumAkreditasi`, `eselon`, `eselonMinimal`, `syaratEselon` (`memenuhi`\|`belum`\|`kosong`). `kurang[]` bisa memuat `dikumStatus`/`dikumAkreditasi` (K2) |
| GET | `/ukp/rekap` | R | **Berubah (nilai)** | Angka mengikuti K1. `aturan[]` (catatan K14) diganti catatan pedoman |
| GET | `/ukp/bintara?tahun=&pangkat=&bagian=&keterangan=&page=&size=` | R | Baru | `{items:[{personel, pangkatTujuan, mddp, tmtReguler, percepatan:{dikjur, ijazah, bulan}, tmtPercepatan, keterangan}], ringkasan, total, page, size}` |
| GET | `/ukp/bintara/rekap?dari=` | R | Baru | Jumlah UKP per transisi × 4 tahun (reguler dan dengan percepatan) |
| GET | `/ukp/berkas?periode=&golongan=&kelengkapan=&q=&page=&size=` | R | Baru | Calon periode (K7) + ringkasan checklist (`ada/belum/tidakPerlu/kosong`) |
| GET | `/ukp/berkas/:personelId?periode=` | R | Baru | `{personel, periode, golongan, items:[{kode, label, status, catatan}], version}` |
| PUT | `/ukp/berkas/:personelId?periode=` | U | Baru | `{items:[{kode, status, catatan}], version}`, strict, kode dari daftar tetap; 409 `version_conflict` |
| POST/PATCH | `/personel[/:id]` | (tetap) | Berubah (aditif) | Field baru `dikumStatus`, `dikumAkreditasi`, `eselon`, `dikjur`, `percepatanDikjurDipakai`, `percepatanIjazahDipakai` |
| POST | `/personel/impor` | (tetap) | Berubah (aditif) | Kolom opsional K10 |
| GET | `/laporan/ekspor/ukp-bintara`, `/ukp-berkas` | R + E | Baru (K9) | CSV |
| GET | `/dashboard` | R | Berubah (aditif, K9) | `totals.ukpBerkasBelumLengkap` |

Endpoint lama tidak dihapus. Perubahan **nilai** `/ukp` dan `/ukp/rekap` (K1) dicatat di API-CONTRACT § R5H42 dan DEVIATIONS C22.

## Migrasi `085_sumda_ukp_lanjutan.sql` (garis besar, rinci di `/rencana`)

- `ALTER TABLE sdl_sumda_personel ADD COLUMN …` dengan bawaan konstan dan CHECK (tanpa penulisan ulang tabel):
  - `dikum_status` (`''`/`Dinas`/`Non Dinas`);
  - `dikum_akreditasi` (`''`/`A`/`B`/`C`);
  - `dikjur VARCHAR(100)`;
  - `percepatan_dikjur_dipakai BOOLEAN`;
  - `percepatan_ijazah_dipakai BOOLEAN`.
- Tabel baru **`sdl_sumda_ukp_berkas`**:
  - kolom `personel_id`, `periode`, `golongan`, `version`, `updated_by`/`updated_at`;
  - `periode` wajib tanggal 1 Januari/1 Juli;
  - unik `(personel_id, periode)`.
- Tabel baru **`sdl_sumda_ukp_berkas_item`**: `berkas_id`, `kode`, `status`, `catatan`.
- **Tanpa permission baru** (K5), sehingga seed dan golden 127/128 tidak berubah.
- Baris `MANIFEST` dan penjaga `test/migrations.test.js` untuk 085 (pengecualian ALTER hanya untuk kolom di atas). Deploy: **☑ Izinkan migrasi**.

## Otorisasi

- Bukan Engine A/B, tetapi **PERMIT_SQL Subbagsumda** (`umum.js`), pola R5H27/R5H34. Keputusan diambil di SQL **sebelum** body/kueri diurai.
- Hak (K5):
  - semua baca (`/ukp*`, `/ukp/berkas*`) butuh `personel.read`;
  - `PUT /ukp/berkas/*` butuh `personel.update`;
  - ekspor butuh `personel.read` + `laporan.export`;
  - kolom Master baru mengikuti hak formulir/impor Master yang sudah ada.
- Master Personel tidak punya visibilitas per baris (R5H27 K2). Saringan pangkat/bagian/periode/golongan tetap di `WHERE`.
- Superadmin 403 (guard operasional). Klasifikasi tidak berlaku.
- Data sensitif:
  - catatan checklist tidak masuk audit, riwayat, maupun galat;
  - CSV dinetralkan dari formula;
  - tanggal lahir, agama, dan status pernikahan tidak dipilih (R5H33 K40).

## Rencana uji

- **Verify baru `verify/r5h42-sumda-ukp-lanjutan.js`:**
  - setiap baris tabel pedoman (A1–A5): MDP/MDDP, cabang `s2_non_dinas` 24/9, daftar Sespimmen satu (SESKO TNI/AD), SESPIMTI/LEMHANNAS;
  - Dinas/Non Dinas/akreditasi kosong → Non Dikbang + "data kurang";
  - periode 1 Jan/1 Jul pada atau setelah syarat, termasuk batas 1 Jan, 1 Jul, dan 29 Februari;
  - pemeriksaan eselon;
  - bintara: lima transisi, percepatan Dikjur, percepatan ijazah (S1/S2/S3 × A/B/C), keduanya (kumulatif), penanda sudah dipakai, tanpa TMT;
  - checklist: daftar item perwira PAMA/PAMEN dan bintara, simpan/ubah/versi basi, kode asing, catatan jahat;
  - formulir dan impor Master untuk kolom baru;
  - ekspor dan dashboard (K9).
- **Regresi:** verify r5h27/28/33/34/37/39/40, ditambah verify R5H41 bila rilis itu sudah masuk. **Verify r5h34 dan pembanding Excel diubah** mengikuti K1 (T5).
- **Skenario keamanan `x21`:**
  - guard (anonim, Superadmin, `must_change_password`, CSRF/Origin);
  - matriks `personel.read` vs `personel.update` untuk checklist, hak diperiksa sebelum body;
  - pencabutan (grant kedaluwarsa, role nonaktif, grant dicabut);
  - catatan tidak masuk audit;
  - kunci body/query asing dan `__proto__`;
  - kode item di luar daftar;
  - zero-width/U+202E/NUL;
  - CSV formula;
  - `periode` bukan 1 Jan/1 Jul;
  - versi basi tanpa sisa.

  Target suite **41/41**, atau **42/42** bila x20 (R5H41) sudah masuk.
- **Harness golden:** tidak ada permission baru, dan endpoint R5H27+ tidak direkam harness, sehingga golden tidak berubah.
- **Browser** (Edge 1440/390, HTTPS): Master (kolom baru), tab Perwira/Bintara/Rekap/Berkas, mengikuti `docs/DESIGN-BRIEF.md`.

## Di luar cakupan

- UKP luar biasa, UKP pengabdian, dan kenaikan ke Brigjen ke atas (eselon II.A dan seterusnya).
- Tamtama, serta AIPTU → IPDA (jalur SIP/Animo, R5H34).
- Unggah atau penyimpanan dokumen berkas (SIPP tetap sumbernya).
- Alur persetujuan UKP, dan tautan otomatis ke pengajuan Karier `UKP` (K11).
- Mengubah semantik rekap kiri R5H34 (K17, menunggu konfirmasi pengguna).
- Menyunting tabel aturan lewat UI (R5H34 K15 tetap berlaku: aturan di kode).
- Pemeriksaan isi SMK, SKHP, atau Litpers. Checklist hanya mencatat ada/tidaknya.

## Rencana Implementasi

> Disusun 2026-12-07 (`/rencana`, subagent `planner`) dari checkout `main` 540505a, yang sudah memuat R5H39 dan R5H40.
> Branch kerja `feat/r5h42-sumda-ukp-lanjutan`. Nomor: migrasi **085**, skenario **x21**, DEVIATIONS **C22**.
>
> K1–K5 sudah final. K6–K12 dan R1–R24 di § 9 **disetujui pemilik 2026-12-08**, sesuai rekomendasi. Kode dimulai setelah
> C22 dicatat.

### 0. Temuan dari membaca kode (T8–T27; T1–T7 ada di atas)

| # | Temuan | Bukti | Akibat |
|---|---|---|---|
| T8 | `REVIEWED_ALTERS` belum punya entri 085. Penjaga menolak setiap `ALTER TABLE` di luar daftar itu, dan setiap klausa wajib `ADD COLUMN` | `src/migrations/safety.js:119–142, 159–169` | `safety.js` **wajib** ditambah `'sql/085_…': ['SDL_SUMDA_PERSONEL']`, berbeda dari R5H40 |
| T9 | Penjaga memecah klausa ALTER per koma, jadi `CHECK (x IN ('a','b'))` di ADD COLUMN ditolak. `FORBIDDEN` memuat `UPDATE ` dan `ALTER COLUMN` | `safety.js:113, 166–168`; preseden regex `075_sumda_personel_notulen.sql` | CHECK kolom baru memakai regex `~ '^(…)$'` tanpa koma. FK tanpa klausa ON-UPDATE |
| T10 | Runner hanya menuntut isi folder = `MANIFEST` (urut); `run()` menerapkan setiap berkas yang belum tercatat | `src/migrations/index.js:153–163, 197–217` | 085 boleh masuk sebelum 084 (§ 4, R21) |
| T11 | `pilihTmt` membandingkan tahun lalu bulan (hari diabaikan). `bulatkanTmt` membulatkan Jan–Feb **mundur** ke 1 Jan dan Jul–Agu **mundur** ke 1 Jul | `ukp-aturan.js:79–92, 121` | Diganti `periodeBerikut()` (K1b), lihat § 1.2 |
| T12 | Daftar Sespim ada dua versi; PTIK/S2 berupa daftar literal. `aturanUntuk` mencocokkan dikbang **atau** dikum, sehingga dikum `S3` apa pun masuk `s2_s3` | `ukp-aturan.js:21–24, 27–41, 94–98` | Tabel aturan ditulis ulang berbasis predikat (§ 1.1) |
| T13 | K14c: MDDP IPDA ber-MDS memakai hari dari TMT pangkat terakhir | `ukp-aturan.js:118–120` | Dibuang (K1c) |
| T14 | `kurang[]` non-kosong ⇔ `keterangan='data_kurang'`, dan verify menegaskan isinya | `ukp-aturan.js:112–115`; `verify/r5h34-sumda-animo-ukp.js:134–135` | Usulan **R8**: field baru `kurangPendidikan[]` supaya arti `kurang[]` tidak berubah |
| T15 | Prediksi dihitung di JS setelah SELECT. Filter `tahun`/`keterangan` hanya filter tampilan; pangkat dan bagian ada di WHERE | `ukp.js:17–20, 35–45, 139–148` | Pola yang sama untuk bintara dan calon berkas (§ 5) |
| T16 | `PERWIRA_AKTIF` memakai `jenis IS DISTINCT FROM 'PNS'` tanpa fallback NIP | `ukp.js:29` | Disamakan dengan R5H40 R1 (**R23**) |
| T17 | PATCH Master berupa **badan penuh**. Enum yang tidak dikirim menjadi `''` (`pilihan(b.sl8 ?? '', SL)`) dan menimpa nilai lama | `personel.js:157–166, 369, 378–385` | Frontend lama yang masih ter-cache akan menghapus kolom baru. Usulan **R12**: kunci baru yang absen berarti nilai lama dipertahankan |
| T18 | Impor menulis `KOLOM_ISIAN` lewat `unnest($n::text[])`. Kolom BOOLEAN di daftar itu akan gagal tipe | `personel-impor.js:175–198` | Dua penanda percepatan diletakkan **di luar** `KOLOM_ISIAN` (**R13**) |
| T19 | Audit PATCH berisi nama field `KOLOM_ISIAN` yang berubah | `personel.js:380, 386` | Penanda ditambahkan manual ke `berubah` |
| T20 | `KOLOM_IMPOR` sudah punya `STATUS` (status pernikahan) | `personel-normalisasi.js:17` | `STATUS DIKUM` berbeda setelah `normJudul`, tetapi Petunjuk impor harus menegaskannya |
| T21 | Filter ekspor hanya enum atau `'tahun'` | `laporan.js:202–208` | Tipe filter baru `'periode'` (**R17**) |
| T22 | Verify r5h32 mengunduh **setiap** modul tanpa query dan menuntut header = konstanta tanpa UUID. Verify r5h37 menuntut judul `NRP;NIP` | `verify/r5h32-sumda-arsip-laporan.js:364–371`; `verify/r5h37-sumda-nrp-nip.js:209–213` | Modul baru wajib punya periode bawaan, header diawali `NRP;NIP`, dan tanpa id |
| T23 | Verify menghitung tepat 18 modul ekspor | `r5h32:307`, `r5h34:357`, `r5h39:366`, `r5h40:292` | Diubah 18 → **20** |
| T24 | Dashboard memanggil `prediksiDaftar(pool)` di luar transaksi baca, tanpa timeout | `personel.js:551` | Satu pembacaan di `bacaSaja` (**R22**) |
| T25 | Pembanding Excel menuntut `beda === 0` untuk DATA UKP dan sel UKP rekap kiri. Bagian Animo tidak bergantung pada UKP | `verify/r5h34-pembanding-excel.js:39–91` | Bagian UKP diubah menjadi "selisih ber-sebab" (§ 7.3); Animo tetap ketat |
| T26 | Verify r5h34 § 0 mengunci 9 kasus yang hasilnya berubah menurut K1 | `verify/r5h34-sumda-animo-ukp.js:115–136` | Diubah (§ 7.2) |
| T27 | `isianDari` formulir frontend hanya menyalin string | `SumdaPersonelR5H27.tsx:501–515` | Penanda boolean perlu perlakuan khusus |

### 1. Backend yang diubah

**Hanya Express.** `infra/Caddyfile:25–32` meneruskan seluruh `/api/*` ke `api-express:8080`, dan Caddyfile tidak berubah.
Mount `/subbagsumda/ukp` (`src/app.js:150`) dipakai ulang. `/ukp` tidak punya rute `/:id`, sehingga `bintara`, `bintara/rekap`,
`berkas`, dan `berkas/:personelId` tidak bertabrakan.

#### 1.1 Pemetaan aturan perwira (pengganti `ATURAN_UKP`)

**Fitur yang dihitung dari Master** (semua lewat `normSyarat`):

| Fitur | Definisi |
|---|---|
| `jenjang` | Pola `^S[ -]?([123])\b` pada `dikum` (`S2`, `S-2`, `S2 HUKUM`). Lainnya null (**R7**) |
| `sespim` | `dikbang_akhir` ∈ {SESPIMMEN, SESKO TNI, SESKO AD, SESKO AL, SESKO AU, PKN TK II, DIKLATPIM TK.II, SESPIMTI, LEMHANNAS} (K1a), ditambah `SUB SPESIALIS` (**R5**) |
| `stik` | `dikbang_akhir` ∈ {PTIK, S1 STIK PTIK, SESPIMMA, PKN TK III, DIKLATPIM TK.III}, ditambah `SPESIALIS` (**R5**) |
| `s2Dinas` | `dikbang_akhir = 'S2 STIK PTIK'` **atau** (`jenjang=2` ∧ `dikum_status='Dinas'`) (**R1**) |
| `s3Dinas` | `jenjang=3` ∧ `Dinas` |
| `nonDinasB(n)` | `jenjang=n` ∧ `Non Dinas` ∧ `dikum_akreditasi ∈ {A,B}` (**R3**) |
| `kurangPendidikan` | Memuat `dikumStatus` bila `jenjang ∈ {2,3}`, status kosong, dan cabang yang terpilih belum yang terbaik. Memuat `dikumAkreditasi` bila `Non Dinas` dengan akreditasi kosong (K2, **R8**) |

**Cabang pertama yang cocok menang**, urut dari yang paling menguntungkan:

| Asal → tujuan | Cabang (`cabang`) | MDP/MDDP | Eselon minimal |
|---|---|---|---|
| AKBP → KOMBES | `sespim`: sespim ∨ s3Dinas (**R4**) | 21/4 | II.B.3 |
| | `s2_s3`: s2Dinas ∨ nonDinasB(3) | 27/8 | |
| | `lain`: tidak bisa | — | |
| KOMPOL → AKBP | `sespim`: sespim ∨ s3Dinas | 17/4 | III.A.2 |
| | `s2_s3`: s2Dinas | 19/6 | |
| | `ptik`: stik | 21/8 | |
| | `s2_non_dinas`: nonDinasB(2) ∨ nonDinasB(3) (**R2**) | 24/9 | |
| | `lain` | 27/10 | |
| AKP → KOMPOL | `s2_s3`: s2Dinas ∨ s3Dinas ∨ nonDinasB(3) ∨ sespim | 13/5 | III.B |
| | `ptik`: stik | 13/5 | |
| | `s2_non_dinas`: nonDinasB(2) | 15/7 | |
| | `lain` | 17/9 | |
| IPTU → AKP | `semua` | 8/4 | IV.A |
| IPDA → IPTU | `semua`, tanpa K14c | 4/4 | IV.B |

- **Enum `cabang` (R10):** `dikum_s2` dihapus dan diganti `s2_non_dinas`; `s2_s3` kini berarti "S2 Dinas / S3".
- **Tidak dipetakan:** "S2 Dinas yang disetarakan" tidak bisa dinyatakan dari data yang ada (R5), jadi dicatat sebagai catatan aturan di halaman.
- **Eselon (K3/K8):** `peringkatEselon()` mengurutkan dari I.A (tertinggi) sampai V.B. Nilai `syaratEselon`:
  - `kosong` bila eselon belum diisi;
  - `memenuhi` bila peringkat eselon ≤ peringkat minimal;
  - `belum` untuk selainnya.

  Tanggal tidak digeser.

#### 1.2 Fungsi periode (K1b)

**Rumus:**
- `periodeBerikut(iso)` memetakan:
  - tanggal ≤ `Y-01-01` → `Y-01-01`;
  - tanggal ≤ `Y-07-01` → `Y-07-01`;
  - selainnya → `(Y+1)-01-01`.
- `tmtBerikutnya` = `periodeBerikut(max(mdp, mddp))`, dibandingkan sebagai tanggal ISO utuh.
- `pilihTmt` dan `bulatkanTmt` dihapus.
- Aritmetika tanggal tetap memakai limpahan `tambahTahunExcel` (**R11**). Hasil periodenya tidak berubah.

**Pergeseran dibanding R5H34**, di luar perubahan cabang:

| Syarat terpenuhi pada | R5H34 | R5H42 |
|---|---|---|
| 2 Jan – akhir Feb | 1 Jan tahun itu | 1 Jul (+6 bulan) |
| 2 Jul – 31 Agu | 1 Jul tahun itu | 1 Jan tahun berikutnya (+6 bulan) |
| Tepat 1 Jan / 1 Jul, Mar–Jun, Sep–Des | — | Sama |

**Dampak lain:**
- Kode `rekapUkp` tidak berubah, tetapi angka per tahun ikut bergeser. Begitu juga `ukpTahunDepan` di dashboard.
- `CATATAN_ATURAN`:
  - catatan a, b, c, f dihapus;
  - catatan d, e, g dipertahankan;
  - ditambah catatan pedoman `p1…`.

#### 1.3 Bintara (K4, K6)

`TRANSISI_BINTARA` (MDDP dalam tahun; AIPTU tidak termasuk):

| Asal → tujuan | MDDP |
|---|---|
| BRIPDA → BRIPTU | 5 |
| BRIPTU → BRIGPOL | 5 |
| BRIGPOL → BRIPKA | 6 |
| BRIPKA → AIPDA | 6 |
| AIPDA → AIPTU | 5 |

`prediksiBintara()`:
- `tmtReguler = periodeBerikut(tmt + mddp)`.
- Percepatan:
  - **Dikjur** (6 bulan): `dikjur ≠ ''` dan penandanya belum dipakai.
  - **Ijazah** (12 bulan): `jenjang ∈ {1,2,3}`, akreditasi A/B, dan penandanya belum dipakai. Status Dinas/Non Dinas tidak dipakai (K6).
  - `bulan` = jumlah keduanya, maksimal 18.
- `tmtPercepatan = periodeBerikut(tmt + mddp×12 − bulan)`, atau null bila `bulan = 0`.
- `keterangan` ∈ `ok` / `data_kurang` (TMT kosong).

#### 1.4 Modul

- **`ukp-aturan.js` (murni):**
  - isi § 1.1–1.3;
  - konstanta `ESELON`, `ESELON_MINIMAL`, `STATUS_DIKUM`, `AKREDITASI`;
  - daftar berkas `BERKAS_PERWIRA` (`p01…p12`; `p12` = beladiri, khusus PAMA) dan `BERKAS_BINTARA` (`b01…b11`), labelnya disalin verbatim dari `panduan/`;
  - `daftarBerkas(pangkat)`.
- **`ukp.js`:**
  - `bacaPerwira` mendapat kolom baru dan fallback NIP;
  - `prediksiDaftar` mendapat field aditif `dikumStatus`, `dikumAkreditasi`, `eselon`, `eselonMinimal`, `syaratEselon`, `kurangPendidikan[]`, dan `ringkasan.pendidikanKurang`;
  - fungsi baru:
    - `bacaBintara`, `prediksiBintaraDaftar`, `rekapBintaraData`;
    - `calonBerkas`, `ringkasBerkasSql`;
    - `bacaSaja` (READ ONLY + `statement_timeout` 5 s);
    - `jawabTulis` (pola R5H40);
  - rute baru, semuanya dengan `need()` sebelum query/body: `GET /bintara`, `GET /bintara/rekap`, `GET /berkas`, `GET /berkas/:personelId`, `PUT /berkas/:personelId` (rangkaian `hakU → json → handle`).
- **`personel.js`:**
  - `FIELD_INPUT`/`KOLOM_ISIAN` + `dikumStatus`, `dikumAkreditasi`, `eselon`, `dikjur`;
  - `KOLOM_PENANDA` terpisah untuk dua boolean;
  - `validasi` memakai `pilihan()` dan `teks(…,0,100)`. PATCH dengan kunci yang absen mempertahankan nilai lama (R12);
  - `KOLOM_DETAIL` dan `mapPersonel` + enam field;
  - dashboard: satu pembacaan untuk `ukpTahunDepan` dan `ukpBerkasBelumLengkap`.
- **`personel-normalisasi.js`:**
  - `KOLOM_IMPOR` + `STATUS DIKUM`, `AKREDITASI`, `ESELON`, `DIKJUR`;
  - alias:
    - `NON-DINAS` / `NONDINAS`;
    - `UNGGUL` → A, `BAIK SEKALI` → B, `BAIK` → C;
    - eselon: spasi dibuang, `-` dan `/` menjadi `.`.
  - Nilai lain → `nilai_tidak_dikenal`.
- **`personel-impor.js`:** Petunjuk impor.
- **`personel-opsi.js`:** `GET /opsi` + `ukp:{statusDikum, akreditasi, eselon}`.
- **`ekspor.js`:**
  - modul `ukp` + 5 kolom di akhir (R18);
  - modul baru `ukp-bintara` dan `ukp-berkas` (hak `personel.read`);
  - modul `personel` + 4 kolom di akhir.
- **`laporan.js`:** tipe filter `'periode'` (`YYYY-01-01` / `YYYY-07-01`, 2000–2100).

### 2. Dampak kontrak API

**Perubahan nilai tidak melanggar aturan kontrak no. 1.** Sejak R6A aturan itu berbunyi "endpoint boleh berubah asal dicatat dan diuji".
- Bentuk `/ukp` dan `/ukp/rekap` tetap. Yang berubah hanya **nilai**: `mdp`, `mddp`, `tmtBerikutnya`, `tahunBerikutnya`, `cabang`, `keterangan`, angka rekap, dan `aturan[]`.
- Satu perubahan enum: `cabang` kehilangan `dikum_s2` dan mendapat `s2_non_dinas`. Konsumennya hanya frontend R5H34, yang dirilis bersama.

Pencatatan:
- § R5H34 diberi penanda `+R5H42 (nilai berubah)`;
- § R5H42 baru memuat tabel pergeseran dan perubahan enum;
- DEVIATIONS C22 ditulis **sebelum** kode (aturan no. 3), karena "persis Excel" (R5H34 K2) dicabut.

**Endpoint baru** (prefix `/api/v1/subbagsumda/ukp`; `R` = `personel.read`, `U` = `personel.update`):

| Metode | Jalur | Hak | Respons / galat |
|---|---|---|---|
| GET | `/bintara?tahun=&pangkat∈BRIPDA…AIPDA&bagian=&keterangan∈ok\|data_kurang&page=&size=` | R | `{items:[{id,nrp,nip,nama,pangkat,pangkatLabel,bagian,pangkatTujuan,mddp,tmtReguler,percepatan:{dikjur,ijazah,bulan},tmtPercepatan,keterangan,kurang[]}],total,page,size,ringkasan:{ok,dataKurang,berhakPercepatan},tahunIni}`. `tahun` cocok dengan tahun reguler **atau** tahun percepatan |
| GET | `/bintara/rekap?dari=` | R | `{dari,tahun[4],baris:[{transisi,asal,tujuan,perTahun:[{tahun,reguler,percepatan}]}],catatan:{dataKurang},aturan[]}` |
| GET | `/berkas?periode=&golongan∈perwira\|bintara&kelengkapan∈lengkap\|belum&q=&page=&size=` | R | Periode bawaan = periode berikutnya → `{periode,items:[{personel:{…,version},golongan,sumber∈prediksi\|manual,ringkas:{ada,belum,tidakPerlu,kosong},berkasVersion}],ringkasan:{calon,lengkap,belum,terlewat},total,page,size}` |
| GET | `/berkas/:personelId?periode=` | R | `{personel,periode,golongan,pangkat,items:[{kode,label,status∈''\|ada\|belum\|tidak_perlu,catatan,terkunci}],version,karierUkp:[{id,status}]}` (K11). `version 0` = belum ada |
| PUT | `/berkas/:personelId?periode=` | U, diperiksa sebelum body | Body `{items:[{kode,status,catatan}] 1–12, version}`, strict. Galat: kode di luar golongan atau `p12` PAMEN ≠ `tidak_perlu` → 400 `invalid_input`; bukan calon (Polri Aktif IPDA–AKBP / BRIPDA–AIPDA) → 400 `bukan_calon_ukp`; terarsip/tidak ada → 404; versi basi → 409 `version_conflict`. Hasil 200 `{item}`, atau hanya `{version}` bila pemanggil tidak punya R (R19) |

**Endpoint lama yang berubah (aditif):**
- `GET /ukp`: field baru;
- `POST`/`PATCH /personel`: enam isian opsional; pada PATCH, kunci yang absen berarti tetap (R12);
- `GET /personel/:id`;
- `POST /personel/impor`: empat kolom;
- `GET /personel/opsi`;
- `GET /dashboard`: `totals.ukpBerkasBelumLengkap`;
- `laporan/capabilities`: 18 → 20 modul;
- CSV `personel` dan `ukp`: kolom tambahan di akhir.

**API-CONTRACT:** § R5H42 (dengan Rollback), plus penanda `+R5H42` di § R5H27, § R5H32, § R5H33, dan § R5H34.

### 3. Rollback (image Express sebelum R5H42 di atas skema 085)

Aman. `verify()` hanya memeriksa MANIFEST milik image yang berjalan.

| Bagian | Perilaku image lama di atas skema 085 |
|---|---|
| INSERT Master | Menyebut kolom secara eksplisit, jadi kolom baru mendapat nilai bawaan |
| PATCH dan impor lama | Tidak menyentuh kolom baru; isinya tetap tersimpan |
| `/ukp` | Kembali ke nilai Excel. Pengguna perlu diberi tahu bahwa tanggal "berbalik" |
| `/ukp/bintara*`, `/ukp/berkas*` | 404; isi checklist tetap tersimpan |
| Kartu dashboard | Tidak tampil (`typeof === 'number'`) |

Tidak ada migrasi balik. Frontend dikembalikan bersama image.

### 4. Migrasi `db/migrations/085_sumda_ukp_lanjutan.sql`

```sql
ALTER TABLE sdl_sumda_personel
  ADD COLUMN dikum_status VARCHAR(9) NOT NULL DEFAULT '' CHECK (dikum_status ~ '^(|Dinas|Non Dinas)$'),
  ADD COLUMN dikum_akreditasi VARCHAR(1) NOT NULL DEFAULT '' CHECK (dikum_akreditasi ~ '^(|A|B|C)$'),
  ADD COLUMN dikjur VARCHAR(100) NOT NULL DEFAULT '',
  ADD COLUMN percepatan_dikjur_dipakai BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN percepatan_ijazah_dipakai BOOLEAN NOT NULL DEFAULT FALSE;
```

Default konstan, jadi tabel tidak ditulis ulang (PG ≥ 11). Tanpa kolom eselon (M3).

**Tabel `sdl_sumda_ukp_berkas`:**

| Kolom | Definisi |
|---|---|
| `id` | UUID PK |
| `personel_id` | FK → `sdl_sumda_personel`, `ON DELETE RESTRICT` |
| `periode` | DATE, CHECK tanggal 1, bulan Jan atau Jul, antara 2000 dan 2100 |
| `golongan` | `perwira` / `bintara` |
| `pangkat` | Snapshot saat dibuat (R16) |
| `created_by`, `updated_by` | FK → `sdl_users`, `ON DELETE RESTRICT` |
| `version` | ≥ 1 |
| `created_at`, `updated_at` | Waktu |

- Indeks unik `sdl_sumda_ukp_berkas_uq(personel_id, periode)`.
- Indeks `(periode)`.

**Tabel `sdl_sumda_ukp_berkas_item`:**

| Kolom | Definisi |
|---|---|
| `berkas_id` | FK, `ON DELETE RESTRICT` |
| `kode` | CHECK `^(p(0[1-9]\|1[0-2])\|b(0[1-9]\|1[01]))$` |
| `status` | `ada` / `belum` / `tidak_perlu` |
| `catatan` | VARCHAR(200) |

- PK `(berkas_id, kode)`.

**Permission dan golden:** tidak ada permission baru. Role op, staf, dan kasubbag sudah memegang R+U, dan kabag memegang R. Seed tidak berubah, dan golden `admin/127`–`128` tidak berubah.

**Penjaga dan MANIFEST:**
- `safety.js`: tambah `REVIEWED_ALTERS['sql/085_sumda_ukp_lanjutan.sql'] = ['SDL_SUMDA_PERSONEL']`.
- `MANIFEST`: tambah `'sql/085_sumda_ukp_lanjutan.sql'` setelah 083, dengan komentar "084 dipesan R5H41".
- `test/migrations.test.js`, kasus baru "R5H42 085":
  - tepat satu ALTER, dan hanya ke personel;
  - enam ADD COLUMN bernama persis;
  - selain itu hanya `CREATE TABLE`/`INDEX` untuk `sdl_sumda_ukp_berkas*`;
  - tanpa `INSERT INTO sdl_permissions`;
  - kasus negatif yang harus ditolak: DROP COLUMN, ALTER pada tabel lain, FK ON-UPDATE.

**Urutan merge dengan R5H41/084 (R21):**
- **R5H42 masuk duluan:** MANIFEST punya celah di 084 (seperti 079). R5H41 kemudian me-rebase dan menyisipkan 084 sebelum 085. Runner akan menerapkan 084 pada deploy berikutnya. Ini aman karena keduanya tidak menyentuh tabel yang sama; diperiksa ulang saat rebase.
- **R5H41 masuk duluan:** tidak ada masalah.
- Selama belum diterapkan di mana pun, nomor boleh ditukar. Setelah diterapkan di produksi, nama berkas **beku**.

**Deploy:** ☑ Izinkan migrasi.

### 5. Otorisasi

- **Engine:** bukan Engine A atau B. Dipakai pola Subbagsumda `permit(pool)` + `PERMIT_SQL` (`umum.js:38–47, 94–100`). Semua keputusan diambil di SQL:
  - user aktif dan tidak `must_change_password`;
  - anggota unit `subbagsumda`;
  - grant belum dicabut dan belum kedaluwarsa;
  - role aktif dan bukan superadmin;
  - permission cocok.
- **Hak:**
  - semua GET `/ukp*` butuh `personel.read`;
  - `PUT /ukp/berkas/*` butuh `personel.update`, diperiksa sebelum `rawBody`. Pemegang U tanpa R hanya menerima `{version}`;
  - kolom Master mengikuti `personel.create`/`personel.update`;
  - impor butuh R∧C∧U;
  - ekspor butuh `laporan.export` + `personel.read`.
- **Penyaringan di SQL.** Master tidak punya visibilitas per baris (R5H27 K2), jadi keputusan "boleh" diambil di SQL sebelum SELECT.
  - Di WHERE: golongan (`pangkat = ANY`), bagian, `q` (`nama ILIKE` + `cariNomorSql`), dan predikat Polri Aktif tidak terarsip.
  - Checklist dibaca dengan `WHERE b.periode=$1` + `JOIN … p.deleted_at IS NULL`.
  - Ringkasan item dihitung dengan `GROUP BY` di SQL.
  - Di JS hanya perhitungan tanggal, pencocokan periode, dan `kelengkapan` sebagai filter tampilan, sama seperti R5H34. Komentar berkas diperluas: bila kelak ada visibilitas per baris, predikatnya wajib masuk WHERE.
- **PUT memastikan sasaran di SQL:** `WHERE id=$1 AND deleted_at IS NULL AND status='Aktif' AND <Polri> AND pangkat = ANY($2)`. Header di-upsert dengan `version` bersyarat, item dengan `ON CONFLICT … DO UPDATE`, dalam satu transaksi.
- **Superadmin:** 403.
- **Data sensitif:**
  - audit `subbagsumda.ukp.berkas` `{periode, golongan, kode[], version}` **tanpa catatan**; catatan juga tidak masuk log maupun galat;
  - CSV dinetralkan dari formula;
  - `ukp-berkas` tidak mengekspor catatan (R5H32 K41);
  - tanggal lahir, agama, dan status pernikahan tidak dipilih.

### 6. Berkas dibuat / diubah

**Backend** (`apps/backend-express/`):
- **Baru:** `db/migrations/085_sumda_ukp_lanjutan.sql`.
- **Diubah:**
  - `src/modules/subbagsumda/`: `ukp-aturan.js`, `ukp.js`, `personel.js`, `personel-normalisasi.js`, `personel-impor.js`, `personel-opsi.js`, `ekspor.js`, `laporan.js`;
  - `src/migrations/index.js`, `src/migrations/safety.js`;
  - `test/migrations.test.js`.

**Uji:**
- **Baru:** `verify/r5h42-sumda-ukp-lanjutan.js`, `security/scenarios/r5h42.js`.
- **Diubah:**
  - `security/index.js` (x21);
  - `verify/r5h34-sumda-animo-ukp.js`, `verify/r5h34-pembanding-excel.js`;
  - hitungan 18 → 20 di verify r5h32, r5h34, r5h39, r5h40.
- **Tidak diubah, tetap dijalankan sebagai regresi:** verify r5h27, r5h33, r5h37 (dengan R12).

**Frontend** (`apps/frontend/src/`, mengikuti `docs/DESIGN-BRIEF.md`):
- `SumdaUkpR5H34.tsx`: tab Perwira / Bintara / Rekap / Berkas, kolom eselon, tanda data kurang, catatan periode, dan dialog checklist dengan `version`;
- opsional `SumdaUkpBerkasR5H42.tsx`;
- `App.tsx`;
- `SumdaPersonelR5H27.tsx`: isian formulir dan detail, penanda bintara, kartu dashboard;
- `SumdaPersonelImporR5H33.tsx`;
- `SumdaLaporanR5H32.tsx`.

**Dokumen:**
- API-CONTRACT § R5H42 + penanda;
- DEVIATIONS C22, ditulis sebelum kode;
- R2D5 (x21);
- MIGRATION-PLAN;
- CLAUDE.md, dengan persetujuan pemilik: 83 berkas SQL, 143 tabel, suite 41/41 atau 42/42;
- dokumen ini.

### 7. Pengujian

#### 7.1 `verify/r5h42-sumda-ukp-lanjutan.js`

Personel uji memakai awalan `awalanUji('42')`. Tanggal "hari ini" diambil dari `HARI_INI` SQL. Bagian-bagiannya:

0. **Aturan murni.** Setiap sel § 1.1, termasuk:
   - `s2_non_dinas` 24/9 dan 15/7;
   - SESKO AD/TNI/AL/AU, SESPIMTI, LEMHANNAS untuk AKBP dan KOMPOL;
   - S3 Dinas;
   - S3 Non Dinas B (R2);
   - akreditasi C atau kosong;
   - status kosong;
   - S2 STIK PTIK tanpa status (R1).

   Juga:
   - `periodeBerikut` pada 1 Jan, 2 Jan, 28 Feb, 29 Feb 2028, 30 Jun, 1 Jul, 2 Jul, 31 Agu, 31 Des;
   - `max` dengan memperhitungkan hari;
   - IPDA ber-MDS;
   - eselon;
   - bintara: lima transisi, Dikjur (6), ijazah S1/S2/S3 × A/B/C, keduanya (18), penanda, TMT kosong, D3 → 0.
1. **`/ukp`.** Nilai sama dengan fungsi murni. Ada field baru. `kurang[]` hanya berisi TMT. Fallback NIP. Tanpa data pribadi.
2. **`/ukp/bintara` dan `/bintara/rekap`.** Saringan berfungsi. Kunci asing atau `pangkat=AIPTU` → 400. Rekap = agregasi daftar.
3. **Kolom Master.**
   - POST/PATCH enam field. Nilai di luar daftar → 400.
   - PATCH tanpa kunci baru → nilai tetap (R12).
   - Audit hanya memuat nama field.
   - Impor:
     - empat kolom + alias;
     - nilai tidak dikenal → galat;
     - sel kosong tidak menghapus;
     - penanda tidak tersentuh.
4. **Checklist.**
   - Calon perwira dan bintara (reguler dan percepatan).
   - `periode=2027-03-01` → 400.
   - Penomoran `version`: `0`, lalu `1`, lalu `2`. Versi basi → 409 tanpa sisa. Dua PUT serentak → satu 200, satu 409.
   - PAMA 12 butir; PAMEN `p12` terkunci; bintara 11 butir; `p05` untuk bintara → 400.
   - PNS/terarsip → 400/404. Catatan jahat → 400.
   - Audit tanpa catatan.
   - Pemegang U tanpa R menerima `{version}`.
   - Snapshot pangkat.
5. **Ekspor dan dashboard.** Header = konstanta, formula dinetralkan. `ukp-berkas` tanpa query memakai periode bawaan. 20 modul. Angka kartu = tab Berkas. `ukpTahunDepan` konsisten.
6. **CSRF.**

#### 7.2 Perubahan `verify/r5h34-sumda-animo-ukp.js`

Sembilan kasus § 0 diubah ke hasil pedoman, dan `bulatkanTmt` diganti `periodeBerikut`:

| Kasus | Hasil baru |
|---|---|
| KOMPOL SESKO TNI | TMT 2027-07-01 |
| dikum S3 tanpa status | `lain` 27/10 |
| KOMPOL SESKO AD | `sespim` |
| AKP sespimma | 2028-01-01 |
| dikum S2 tanpa status | `lain` 17/9 |
| IPDA MDS | MDDP 2028-05-31 → 2028-07-01 |
| AKBP SESKO TNI | `sespim` |

Bagian API, rekap, dan dashboard tetap, karena membandingkan dengan fungsi murni.

#### 7.3 `verify/r5h34-pembanding-excel.js`

- **Animo:** tetap ketat.
- **DATA UKP:** menjadi **pembanding pedoman**. `sebabBeda()` mengelompokkan setiap selisih ke salah satu sebab berikut:
  - periode Jan–Feb;
  - periode Jul–Agu;
  - K1a;
  - K14c;
  - `s2_non_dinas`;
  - pendidikan kurang.

  Uji **gagal hanya bila ada selisih tanpa sebab**. Hitungan per sebab menjadi bahan C22/K1d.
- **Rekap kiri UKP:** hanya dilaporkan, tidak menggagalkan uji.

#### 7.4 x21 `x21_r5h42_sumda_ukp_lanjutan_guard`

Role uji: penuh (R+U+E), baca (R), ubah (U saja), ekspor (R+E).

1. **Guard:** anonim, Superadmin, `must_change_password`, CSRF/Origin, grant unit lain, tanpa keanggotaan unit.
2. **Matriks R/U/E** untuk semua endpoint baru dan dua modul ekspor. PUT tanpa U dengan body 2 MB → 403, membuktikan hak diperiksa sebelum body.
3. **Pencabutan:** grant kedaluwarsa, role nonaktif, grant dicabut.
4. **Catatan** tidak masuk audit; galat tanpa detail pg.
5. **Masukan jahat:**
   - kunci asing, `__proto__`/`constructor`;
   - kode di luar daftar;
   - zero-width / U+202E / NUL;
   - periode salah;
   - UUID palsu;
   - versi basi.
6. **Kolom Master lewat PATCH:** hanya dengan U; nilai di luar enum → 400; Superadmin → 403.

Target **41/41**, atau **42/42** bila x20 sudah masuk.

#### 7.5 Uji mutasi

Masing-masing harus membuat uji merah:
- hapus `need(P.update)` di PUT berkas;
- `periodeBerikut` memakai `<`, bukan `≤`;
- kembalikan `bulatkanTmt`;
- percepatan tanpa cek penanda;
- `nonDinasB` tanpa cek akreditasi;
- catatan ikut masuk audit;
- PATCH dengan kunci absen → `''`.

Pemindahan `WHERE periode` ke `.filter()` di JS tidak bisa ditangkap uji, jadi diperiksa di `/review`.

#### 7.6 Regresi dan browser

**Regresi:**
- `npm test`;
- verify r5h27, r5h28, r5h32, r5h33, r5h34, r5h37, r5h39, r5h40, r6c, ditambah R5H41 bila sudah masuk;
- `npm run verify`;
- pembanding § 7.3 dengan `panduan/`.

**Browser** (Edge 1440/390, HTTPS):
- formulir dan detail Master;
- impor;
- tab Perwira, Bintara, Rekap, Berkas;
- kartu dashboard;
- Laporan.

### 8. Urutan kerja (satu irisan tuntas: route → authz → handler → test)

| # | Irisan | Gerbang |
|---|---|---|
| 0 | Branch dari `main`, tag `pre-r5h42`. Keputusan § 9. Kueri R15. DEVIATIONS C22 | Keputusan tercatat; R15 tanpa PII |
| 1 | Migrasi 085, MANIFEST, `safety.js`, penjaga | `npm test`; `--migrate`; image `main` lama tetap start di atas 085 |
| 2 | Aturan perwira murni | verify § 0 perwira; r5h34 § 0 diubah; pembanding tanpa selisih tak bersebab |
| 3 | Aturan bintara murni + daftar berkas | verify § 0 bintara |
| 4 | Kolom Master (formulir, impor, opsi, detail, audit) | verify § 3; regresi r5h27, r5h33, r5h37 |
| 5 | API `/ukp` (nilai baru), `/ukp/bintara`, `/bintara/rekap`, `/ukp/rekap` | verify § 1–2; r5h34 penuh; x21 bagian GET |
| 6 | Checklist GET/PUT | verify § 4, § 6; x21; uji mutasi |
| 7 | Ekspor, filter `periode`, dashboard, hitungan 20 | verify § 5; regresi r5h32, r5h34, r5h37, r5h39, r5h40 |
| 8 | Suite keamanan lengkap | 41/41 (atau 42/42) |
| 9 | Frontend: kolom Master → tab Perwira/Bintara → **disetujui pemilik** → Rekap, Berkas, kartu, Laporan | `npm run build`; uji browser |
| 10 | Dokumen → `/verifikasi` → `/review` | `/review` bersih; golden tidak berubah |

### Menyimpang dari rencana

| # | Tanggal | Hal | Sebab | Keputusan |
|---|---|---|---|---|
| M1 | 2026-12-08 | Daftar eselon K8: III.A.3, III.B polos, V.A, V.B dibuang; III.B.1 dan III.B.2 ditambah | Perkap 9/2016 Sisbinkar (Pasal penempatan jabatan) hanya mengenal I.A, I.B, II.A, II.B.1–3, III.A.1–2, III.B.1–2, IV.A, IV.B. Perkap 4/2017 lampiran 2: V.a hanya padanan di luar struktur Polri; Ipda dan Iptu sama-sama IV.b | Pemilik: ikuti Perkap 9/2016 |
| M3 | 2026-12-08 | **Tanpa kolom `eselon` baru**: syarat eselon membaca kolom Master `nivelering` yang sudah ada (R5H33, teks bebas), dinormalkan `normEselon()` (`IIIB2`/`III B 2`/`III-B-2` → `III.B.2`). `syaratEselon` mendapat nilai `tidak_dikenal`. `/ukp` mengembalikan `eselon` = hasil normalisasi (null bila tidak dikenal). Isian Master baru tinggal lima; impor tanpa kolom `ESELON`. Semua sebutan "kolom eselon" di § Rencana Implementasi digantikan baris ini | T1 keliru: Excel DATA UKP kolom F "NIVELERING" berisi persis eselon (IIB3, IIIA1/2, IIIB1/2, IVA, IVB), dan kolom itu sudah diimpor ke Master. Kolom baru = data ganda | Pemilik: pakai Nivelering. Baris `eselon` dihapus dari 085 yang **belum diterapkan di mana pun dan belum di-push**, dengan izin pemilik melewati penjaga migrasi sekali |
| M4 | 2026-12-08 | Implementasi: (a) daftar periksa berkas di modul terpisah `ukp-berkas.js` (bukan di `ukp.js`) agar `ukp.js` tetap terbaca; (b) CSV `personel` mendapat **3** kolom, bukan 4 (eselon tidak ada, M3); (c) impor menerima `ESELON` sebagai alias `NIVELERING`, bukan kolom sendiri; (d) body PUT berkas yang melebihi batas dijawab 400 `invalid_body` (perilaku `rawBody` bersama), bukan 413 seperti § 7.4; (e) `/ukp` mendapat kunci aditif `ringkasan.pendidikanKurang`; (f) tab frontend diberi label Perwira/Bintara/Rekap UKP/Berkas UKP, tab Perwira tetap memakai id URL `prediksi` | Turunan M3 dan perilaku kode yang sudah ada | Dicatat; tidak mengubah keputusan |
| M5 | 2026-12-08 | Perbaikan /review: S1 PUT berkas tanpa kunci `catatan` mempertahankan catatan lama; S2 (pilihan a, disetujui pemilik) checklist yang sudah dibuka tetap boleh diubah walau personelnya bukan calon lagi, selama belum terarsip; S3 cakupan R23 dicatat di kontrak dan C22; S4 `GET /ukp` dan `/ukp/bintara` dibaca dalam transaksi READ ONLY bertimeout; S5 oracle galat U-tanpa-R dicatat sebagai risiko diterima (C22); S6 komentar MANIFEST; S7 `bacaSaja` diganti `bacaTerkunci` | Temuan /review | Dicatat; uji x21 dan verify ditambah |
| M2 | 2026-12-08 | Minimal eselon IPDA → IPTU | Pedoman menulis IV.B; Perpol 11/2018 Pasal 16 ayat (1) huruf h menulis IV.A (jabatan AKP) | Pemilik: IV.B mengikuti pedoman (K1); halaman UKP memberi catatan |

### 9. Keputusan pemilik (disetujui sesuai rekomendasi, 2026-12-08)

**Usulan dari `/fitur`:**

| # | Hal | Rekomendasi |
|---|---|---|
| K6 | Percepatan ijazah: S1/S2/S3 akreditasi A/B, sekali per golongan | Setujui. Status Dinas/Non Dinas tidak dipakai untuk bintara |
| K7 | Calon periode = prediksi jatuh pada P, plus buka manual | Setujui, ditambah R20 |
| K8 | Daftar eselon | **Perlu konfirmasi pengguna**, terutama apakah III.B dan IV.A/IV.B punya sub-angka di Polri. Regex migrasi mengikuti jawabannya sebelum commit |
| K9 | Ekspor `ukp-bintara` dan `ukp-berkas`, plus kartu dashboard | Setujui, dengan R17 dan R22 |
| K10 | Impor empat kolom; penanda tidak diimpor | Setujui, dengan alias |
| K11 | Tanpa tautan Karier; hanya menampilkan pengajuan UKP yang ada | Setujui |
| K12 | Audit berkas tanpa catatan | Setujui |

**Temuan dari membaca kode:**

| # | Hal | Rekomendasi |
|---|---|---|
| R1 | `dikbang_akhir = S2 STIK PTIK` | Otomatis S2 Dinas |
| R2 | S3 Non Dinas untuk tujuan AKBP tidak disebut pedoman | Perlakukan seperti S2 Non Dinas akreditasi B (24/9) bila akreditasi A/B; selainnya 27/10 |
| R3 | "S3 Non Dinas" di baris AKP → KOMPOL tanpa syarat akreditasi | Seragamkan: setiap Non Dinas menuntut akreditasi A/B |
| R4 | S3 Dinas | Masuk baris (1) bersama Sespimmen |
| R5 | "Disetarakan", "Sub Spesialis/Spesialis" | Hanya teks persis `SUB SPESIALIS` / `SPESIALIS`; "disetarakan" tidak dipetakan dan dicatat di halaman |
| R6 | Alias penulisan dikbang | Alias terbatas sesuai hasil R15. Keputusan lama K16 ("tanpa alias") dicabut bersama K1 |
| R7 | Jenjang dari `dikum` | Pola `S1`/`S2`/`S3` di awal teks |
| R8 | Tanda "data kurang" pendidikan | Field baru `kurangPendidikan[]`; `kurang[]` tetap berarti "tanggal tidak bisa dihitung". **Menyimpang dari tabel endpoint `/fitur`** |
| R9 | Setelah deploy, semua status dikum masih kosong | Diterima (K2). Banner jumlah `pendidikanKurang`; impor dianjurkan sebelum angka dipakai rapat |
| R10 | Enum `cabang` | `dikum_s2` → `s2_non_dinas`; dicatat di kontrak |
| R11 | Aritmetika tanggal | Tetap limpahan |
| R12 | PATCH badan penuh | Kunci baru yang absen berarti nilai lama dipertahankan |
| R13 | Penanda percepatan | BOOLEAN, di luar `KOLOM_ISIAN`; impor tidak menyentuhnya |
| R14 | Butir 12 (beladiri) untuk PAMEN | Tampil terkunci "Tidak perlu" |
| R15 | Kueri baca-saja produksi sebelum deploy | Sebaran `dikbang_akhir`/`dikum`, TMT kosong, dan pergeseran per sebab. Angka saja, tanpa nama/NRP |
| R16 | Snapshot pangkat checklist | Ya |
| R17 | Filter ekspor `periode` | Tipe filter baru; bawaan = periode berikutnya |
| R18 | Kolom CSV `ukp`/`personel` | Ditambah di akhir |
| R19 | PUT berkas tanpa `personel.read` | Hanya `{version}` |
| R20 | Calon "terlewat" (syarat sudah lewat, belum naik) | Tidak otomatis menjadi calon; ditampilkan sebagai angka `terlewat` dan bisa dibuka manual |
| R21 | Urutan merge 084/085 | Siapa pun duluan aman (§ 4) |
| R22 | Beban dashboard | Satu pembacaan di READ ONLY + timeout |
| R23 | Fallback `jenis` NULL | Ber-NIP = PNS, untuk perwira dan bintara |
| R24 | Label 12/11 butir | Disalin verbatim dari `panduan/` dan ditunjukkan ke pemilik sebelum frontend |

**Risiko lain:**
- Angka `/ukp`, rekap, dan `ukpTahunDepan` berubah saat deploy (K1d).
- `panduan/` tidak di-commit, sehingga pembanding hanya jalan di mesin yang memilikinya.
- Konflik teks dengan R5H41 saat rebase.
- K17 (rekap RILL/DSP) masih menunggu pengguna dan tidak diubah di rilis ini.
