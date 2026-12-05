# R5H34 — Subbagsumda: Animo SIP (impor terpisah) + Prediksi & Rekap UKP dari Master Personel

Status: **lengkap di branch `feat/r5h34-sumda-animo-ukp` (dari `main` 5d91510), belum di-push. /verifikasi lulus 2026-12-05** (migrasi 077, verify R5H34 + regresi R5H27–R5H33/R5H36, suite keamanan 36/36, pembanding Excel). UI halaman UKP disetujui pemilik 2026-12-05; halaman Animo, modul Laporan, dan kartu dashboard dibangun dengan gaya yang sama. /review 2026-12-05: tanpa temuan wajib; saran D1–D4 sudah diperbaiki (`bdc5caf`, `2d18d01`), uji ulang lulus (verify R5H34 104 OK, R5H33 91 OK, keamanan 36/36). K17 masih menunggu konfirmasi pengguna. Belum: PR/deploy (pemilik; ☑ Izinkan migrasi 077), harness (butuh izin `seed-docs`). Lihat § Hasil implementasi dan `docs/CATATAN-SESI-2026-12-05.md`.
Khusus Express (sejak R6A satu-satunya backend). Migrasi **077** (R5H15 digeser ke **078**).

> **Penomoran bergeser (2026-12-04):** R5H36 Pengadaan masuk lebih dulu dan memakai `076_sumda_pengadaan.sql`.
> Di seluruh dokumen ini baca `076_sumda_animo_ukp.sql` sebagai **`077_sumda_animo_ukp.sql`** dan R5H15 sebagai **078**.
> Nama `sql/076_lain.sql` di uji R5H33 tidak terkait dan tetap.

Sumber:
- `panduan/DATABASE KGB, SL, UKP - DUMMY.xlsx`. Workbook ini berisi 4 sheet. Analisis hubungan antar sheet dilakukan
  2026-12-03 dan dicatat di bagian "Kondisi sekarang".
- `panduan/notulen.txt` baris 19–20: "tiap 1 januari siapa aja yang akan naik pangkat per 2 tahun / kenaikan pangkat
  berkala Namanya".
- R5H33: sheet `DATA KGB DAN SL` sudah menjadi sumber Master Personel.

## Kebutuhan (kata pemilik)

> "menurut aku yang animo itu lebih baik dipisah deh … jadi nanti ada 2 excel nih lalu yang data ukp dan rekap ukp kan
> tinggal ambil aja dari yang master personal"

Ringkasan:
- **Excel 1**, `DATA KGB DAN SL`, diimpor ke Master Personel. Sudah tersedia di R5H33.
- **Excel 2**, `ANIMO SIP`, mendapat **menu sendiri** dengan halaman impornya sendiri.
- **DATA UKP** dan **REKAP JUMLAH UKP** tidak diimpor. Sistem menghitungnya dari Master Personel, ditambah data Animo
  untuk bagian bintara di rekap.

## Kondisi sekarang

**Hubungan antar sheet** (hasil analisis berkas dummy):

```
DATA KGB DAN SL  (induk, 2.972 baris)        → sudah diimpor R5H33
   ├── DATA UKP    = cuplikan perwira IPDA–AKBP (470) + kolom hitungan MDP, MDDP, TMT pangkat berikutnya
   ├── ANIMO SIP   = bintara BRIGPOL–AIPTU (580, NRP asli unik) + riwayat dikum
   └── REKAP JUMLAH UKP = COUNTIFS ke 'DATA UKP' dan 'ANIMO SIP' (satu-satunya rumus lintas sheet)
```

- Workbook tidak memiliki external link. Defined name hanya berupa autofilter.
- **DATA UKP** mengulang kolom master (nama, pangkat, NRP, jabatan, nivelering, bagian, TMT pangkat
  terakhir/perwira/pertama, dikbang akhir, TMT MDS, dikum). Sebanyak 395 dari 470 baris cocok dengan master bila
  dicocokkan lewat jabatan, TMT pertama, dan TMT terakhir. NRP dummy tidak bisa dipakai karena isinya seragam.
- DATA UKP juga memuat tabel ringkasan di kolom T–X dan sel rusak (`TIDAK BISA`, `#VALUE!`).
- **ANIMO SIP** memiliki judul kolom di baris 1: `NO, NAMA, PANGKAT, NRP, JABATAN, TMT PANGKAT, DIKUM AKHIR`, lalu
  kolom H kosong, lalu `Dikum` di kolom I.
  - **Kolom J–N tidak berjudul.** Isinya riwayat dikum berurutan, misalnya `SD | SMP | SMA | S1 | S2` atau
    `SD | MTS | MA`.
  - TMT PANGKAT disimpan sebagai serial tanggal Excel.
  - Kolom NO berisi pecahan acak (5,666…) sehingga diabaikan.
  - Kolom AA–AJ berisi tabel ringkasan, dengan angka yang sama persis dengan REKAP.
- **REKAP JUMLAH UKP** terdiri dari dua tabel:
  - **Kiri (perwira):** per baris transisi (`IPDA KE IPTU` … `AKBP KE KOMBES POL`) ada RILL, DSP, dan `+/-` = RILL −
    DSP. Untuk setiap tahun 2027–2030 ada `UKP` (COUNTIFS DATA UKP per pangkat dengan TMT pangkat berikutnya pada
    tahun itu), `PENSIUN`, dan `+/-` berjalan (= `+/-` sebelumnya + UKP − PENSIUN). RILL, DSP, dan PENSIUN **diketik
    manual**. Kolom PENSIUN hanya ada di 2028 dan 2030.
  - **Kanan (bintara):** perkiraan animo Dik SIP per pangkat untuk 2027–2034 dengan asumsi "lulus 100% tanggal
    21 Agustus 2026", yaitu bahwa yang sudah memenuhi syarat dianggap sudah berangkat pada tahun itu.
- Karier R5H28 sudah mengenal usulan berjenis `UKP` (`karier.js:36`). Itu alur pengajuan, sedangkan rilis ini menyusun
  **prediksi**. Keduanya tidak dihubungkan di rilis ini (lihat Di luar cakupan).

**Aturan UKP perwira sesuai rumus Excel** (sheet DATA UKP, kolom N/O/P, disalin persis):

`tglMdp` = TMT MDS bila terisi; kalau kosong, TMT pangkat perwira.

| Pangkat sekarang | Syarat dikbang (K) / dikum (M) | MDP = `tglMdp` + | MDDP = TMT pangkat terakhir + |
|---|---|---|---|
| AKBP | dikbang ∈ {SESPIMMEN, PKN TK II, DIKLATPIM TK.II, **SESKO AD**} | 21 th | 4 th |
| AKBP | dikbang = S2 STIK PTIK **atau** dikum = S3 | 27 th | 8 th |
| AKBP | selain itu | **TIDAK BISA** | **TIDAK BISA** |
| KOMPOL | dikbang ∈ {SESPIMMEN, PKN TK II, DIKLATPIM TK.II, **SESKO TNI**} | 17 th | 4 th |
| KOMPOL | S2 STIK PTIK atau S3 | 19 th | 6 th |
| KOMPOL | dikbang ∈ {PTIK, S1 STIK PTIK, SESPIMMA, PKN TK III, DIKLATPIM TK.III} | 21 th | 8 th |
| KOMPOL | selain itu | 27 th | 10 th |
| AKP | S2 STIK PTIK atau S3 | 13 th | 5 th |
| AKP | PTIK, S1 STIK PTIK, SESPIMMA, PKN TK III, DIKLATPIM TK.III | 13 th | 5 th |
| AKP | dikum = S2 | 15 th | 7 th |
| AKP | selain itu | 17 th | 9 th |
| IPTU | — | 8 th | 4 th |
| IPDA | — | 4 th | 4 th, dihitung dari TMT MDS bila terisi* |
| lainnya | — | TIDAK BISA | — |

\* Rumus IPDA: `DATE(YEAR(L)+4, MONTH(L), DAY(H))`, yaitu tahun dan bulan diambil dari TMT MDS tetapi **hari** diambil
dari TMT pangkat terakhir.

**TMT pangkat berikutnya** = tanggal yang paling lambat antara MDP dan MDDP, lalu dibulatkan menurut bulannya:
Jan–Feb → **1 Januari tahun itu**, Mar–Agu → **1 Juli**, Sep–Des → **1 Januari tahun berikutnya**.

**Aturan animo SIP bintara sesuai rumus Excel** (kolom AB–AI, untuk tahun Y = 2027 … 2034):

| Pangkat | Masuk animo tahun Y bila TMT pangkat ≤ 1 Jan (Y − n), dengan n menurut dikum akhir |
|---|---|
| BRIGPOL | SMA n = 7 · D3 n = 6 · S1 n = 5 · S2 n = 4. Tahun pertama (2027) menampung semua yang sudah lewat; tahun berikutnya hanya angkatan baru |
| BRIPKA | Rumusnya berbeda dan tampak disunting tangan: SMA n = 1; D3/S1/S2 langsung (2027); kolom 2029 dan seterusnya `-` |
| AIPDA, AIPTU | `COUNTIF` semua orang, sehingga semuanya dihitung di 2027 |

## Keputusan

| # | Hal | Keputusan | Sumber |
|---|---|---|---|
| K1 | Sumber data Animo | **File Animo berdiri sendiri.** Semua kolom file Animo disimpan apa adanya, lalu pangkat, TMT pangkat, dan dikum dari file itulah yang dipakai untuk hitungan animo. Data dihubungkan ke Master Personel lewat **NRP**. NRP yang belum ada di master **tetap disimpan** dengan tanda "belum ada di Master Personel" | Pemilik |
| K2 | Aturan UKP | **Ikuti rumus Excel persis** (tabel di atas, termasuk pembulatan 1 Jan/1 Jul). Keanehan rumus dicatat (K14) untuk dicek user dan **tidak diperbaiki diam-diam** | Pemilik |
| K3 | Rekap | **RILL** dihitung dari Master Personel (status Aktif, per pangkat). **PENSIUN** dihitung dari **tanggal lahir + 60 tahun** (pemilik 2026-12-03: "pensiun itu dihitung dari tanggal lahir ya, jadi tepat 60 tahun"; sama dengan R5H33 K32). Personel Aktif tanpa tanggal lahir tidak bisa dihitung dan ditampilkan sebagai catatan "n personel tanpa tanggal lahir". **DSP** diisi manual per pangkat lewat form kecil di halaman rekap | Pemilik |
| K4 | Akses | **Sama dengan Master Personel.** Melihat daftar UKP, Animo, dan rekap butuh `personel.read`. Impor Animo dan mengisi DSP butuh `personel.create` + `personel.update`. Ekspor butuh `laporan.export` (pola R5H32). **Tidak ada permission baru** | Pemilik |
| K5 | Jumlah berkas & menu | Dua Excel. Animo mendapat menu sendiri. UKP dan rekap tidak diimpor | Pemilik |
| K6 | Letak menu | Ruang kerja **SDM** (R5H35), sidebar grup **ADMINISTRASI SDM**: menu baru **Animo SIP** dengan tab `Daftar · Rekap · Impor`, serta menu baru **UKP** dengan tab `Prediksi perwira · Rekap UKP`. Menu UKP terpisah dari Karier (usulan) | Usulan |
| K7 | Perilaku impor Animo | **Daftar diganti utuh (snapshot).** Animo adalah daftar kerja yang sepenuhnya dimiliki berkas, jadi isi berkas terbaru menggantikan daftar lama dalam satu transaksi. Pratinjau menampilkan `{baru, berubah, sama, hilang, galat}`; "hilang" = NRP yang ada di daftar lama tetapi tidak ada di berkas. Pola dua langkah R5H33 dipakai ulang (pratinjau → simpan dengan `sidik` + `harap`) | Usulan |
| K8 | Kolom Animo yang disimpan | NRP (teks), nama, pangkat (kode master pangkat Polri; varian dikenali seperti R5H33), jabatan (teks bebas, **tidak** dimasukkan ke master jabatan), TMT pangkat, dikum akhir, dan **riwayat dikum** berupa daftar berurutan dari kolom `Dikum` sampai kolom berisi terakhir (≤ 8 jenjang). NO diabaikan; tabel ringkasan di kanan tidak dibaca (K9) | Usulan |
| K9 | Pembacaan berkas Animo | Kolom dicocokkan lewat judul baris 1. Wajib: `NRP, NAMA, PANGKAT, TMT PANGKAT, DIKUM AKHIR`. Riwayat dikum dimulai dari kolom berjudul `DIKUM` (selain `DIKUM AKHIR`) dan berlanjut ke kanan selama sel judul kosong. Pembacaan berhenti pada kolom kosong pertama, sehingga tabel ringkasan AA–AJ terlewati. Baris yang NRP-nya kosong (baris ringkasan) dilewati tanpa galat | Usulan |
| K10 | Nilai dikum | Dinormalkan menjadi `SD, SMP, SMA, D1, D2, D3, D4, S1, S2, S3`. Padanan: MTS → SMP; MA/SMK/STM/SMEA/SLTA → SMA. Nilai tak dikenal masuk galat baris (`nilai_tidak_dikenal`) dan tidak ditebak. Daftar padanan final diputuskan di `/rencana` setelah melihat nilai unik berkas asli | Usulan |
| K11 | Pangkat di Animo | Hanya pangkat bintara (BRIPDA … AIPTU) yang diterima. Pangkat lain masuk galat baris `pangkat_bukan_bintara` | Usulan |
| K12 | Prediksi UKP perwira | Dihitung **saat dibaca** dari Master Personel (status Aktif, pangkat IPDA–AKBP), **tanpa disimpan**, sehingga selalu sesuai data master terbaru. Hasil per personel: `mdp`, `mddp`, `tmtBerikutnya`, `keterangan` ∈ {`ok`, `tidak_bisa`, `data_kurang` (TMT yang dibutuhkan kosong)}. Filter: tahun, pangkat, bagian, keterangan | Usulan |
| K13 | Rentang tahun rekap | Rekap UKP mencakup 4 tahun mulai tahun berjalan + 1 (Excel: 2027–2030). Rekap animo mencakup 8 tahun (Excel: 2027–2034). Tahun awal bisa diubah di layar dalam batas tahun berjalan s.d. +10 | Usulan |
| K14 | Keanehan rumus yang **dipertahankan** (K2) lalu ditanyakan ke user | (a) AKBP memakai `SESKO AD`, KOMPOL memakai `SESKO TNI`. (b) Pembulatan Jan–Feb mundur ke 1 Januari tahun yang sama, sehingga tanggalnya bisa lebih awal dari syarat. (c) Hari pada MDDP IPDA diambil dari kolom lain. (d) Rumus animo BRIPKA, AIPDA, dan AIPTU tidak seragam dengan BRIGPOL. (e) Kolom PENSIUN di rekap hanya ada pada tahun genap. Semua dicatat di `DEVIATIONS.md` dan ditampilkan sebagai catatan di halaman rekap | Usulan |
| K15 | Aturan disimpan sebagai | **Tabel aturan di kode** (fungsi murni dengan uji unit per baris tabel), bukan tabel yang bisa disunting di UI. Kalau user mengoreksi K14, perubahannya menjadi rilis kecil. Alternatif: tabel aturan di DB yang dapat disunting, lebih fleksibel tetapi menambah layar dan risiko salah isi | Usulan |
| K16 | Pencocokan nilai dikbang | Dilakukan setelah huruf besar dan spasi tunggal. Variasi tulisan di master (mis. `SESPIM MEN`, `DIKLATPIM TK II`) **tidak** disamakan diam-diam. Yang tidak cocok jatuh ke cabang "selain itu", persis seperti Excel. Prediksi menampilkan dikbang yang dipakai supaya kesalahan tulis terlihat | Usulan |
| K17 | Semantik baris rekap kiri | Baris `IPDA KE IPTU`: **RILL dan DSP milik pangkat tujuan (IPTU)**, UKP = jumlah IPDA dengan TMT pangkat berikutnya pada tahun itu, PENSIUN = personel IPTU yang pensiun pada tahun itu, dan `+/-` berjalan = `+/-` sebelumnya + UKP − PENSIUN. Ini **tafsiran dari bentuk rumus**; data dummy tidak cukup untuk memastikan, jadi **wajib dikonfirmasi user** sebelum `/implementasi` | Usulan |
| K18 | DSP | Satu angka per pangkat perwira (IPTU … KOMBES POL), berlaku sampai diubah. Tidak per tahun. Riwayat perubahan dicatat di audit | Usulan |
| K19 | Kaitan Animo ↔ master | Daftar Animo menampilkan status kecocokan: "cocok", "belum ada di master", atau "pangkat berbeda dengan master". Animo **tidak menimpa** master dan sebaliknya | Usulan |
| K20 | Ekspor | Prediksi UKP, rekap UKP, daftar Animo, dan rekap animo dapat diekspor ke `.xlsx` (`buildXlsx`) oleh pemegang `laporan.export` + `personel.read`. Kolom data pribadi (tanggal lahir, agama, status pernikahan) tidak ikut | Usulan |
| K21 | Audit | `subbagsumda.animo.impor` `{baru,berubah,sama,hilang,galat,baris}`, `subbagsumda.ukp.dsp` `{pangkat,lama,baru}`, dan `subbagsumda.*.ekspor` (pola R5H32). Semuanya tanpa nama/NRP | Usulan |
| K22 | Batas berkas | 5 MB dan 5.000 baris, sama dengan R5H33 | Usulan |
| K23 | Dashboard | Kartu ringkas "UKP tahun depan: n perwira" dan "Animo SIP tahun depan: n bintara" di dashboard Sumda | Usulan |
| K24 | Kode & migrasi | R5H34, migrasi **076**; R5H15 → **077** | Usulan |

## Alur

**Impor Animo SIP** (menu Animo SIP → tab Impor)
```
 [Unggah .xlsx]  →  pratinjau: 575 baris · 560 baru · 0 berubah · 0 sama · 0 hilang · 15 galat
        │                     └─ 12 NRP belum ada di Master Personel (tetap disimpan, ditandai)
        └─ [Simpan yang sah]  →  unggah ulang berkas yang sama  →  satu transaksi (ganti utuh)  →  ringkasan
```

**Animo SIP → Daftar**: Nama, NRP, Pangkat, TMT pangkat, Dikum akhir, Riwayat dikum, **Tahun animo** (hasil hitung K1),
dan Kecocokan master (K19). Filter: pangkat, dikum, tahun animo, kecocokan.

**Animo SIP → Rekap**: tabel pangkat × tahun (8 tahun) + total, sesuai tabel kanan REKAP.

**UKP → Prediksi perwira**: Nama, NRP, Pangkat, Dikbang/Dikum yang dipakai, MDP, MDDP, **TMT pangkat berikutnya**, dan
Keterangan. Baris `tidak_bisa` dan `data_kurang` ditandai beserta alasannya.

**UKP → Rekap UKP**: tabel kiri REKAP (RILL hitung, DSP isian, UKP/PENSIUN/± per tahun). Tombol **Ubah DSP** tersedia
bagi K4. Catatan K14 ditampilkan di bawah tabel.

## Backend yang melayani

Express saja. `infra/Caddyfile:30–32` meneruskan **seluruh `/api/*`** ke `api-express:8080` sejak R6A, dan tidak ada
prefix yang masih ke Go, sehingga **Caddyfile tidak berubah**. Semua endpoint baru berada di bawah
`/api/v1/subbagsumda/*` (guard `AuthorizeOperational` yang sudah terpasang). Perubahan dicatat di
`apps/backend-express/docs/API-CONTRACT.md` sebagai § R5H34.

## Endpoint baru / berubah

Guard operasional, validasi strict, `no-store`. Hak: `R`/`C`/`U` = `subbagsumda.personel.read`/`.create`/`.update`;
`E` = `subbagsumda.laporan.export`.

| Metode | Path | Hak | Isi |
|---|---|---|---|
| GET | `/subbagsumda/animo` | R | Daftar + filter K19; item `{id, nrp, nama, pangkat(+Label), jabatan, tmtPangkat, dikumAkhir, riwayatDikum[], tahunAnimo, kecocokan}` |
| GET | `/subbagsumda/animo/rekap?dari=` | R | `{tahun[], baris:[{pangkat, perTahun[], total}], total}` |
| POST | `/subbagsumda/animo/impor?mode=pratinjau[&sheet=]` | C + U | multipart `.xlsx` → `{sidik, sheet, sheets[], ringkasan:{baris,baru,berubah,sama,hilang,galat}, galat[], perubahan[≤50], belumDiMaster}`. Tidak menulis DB |
| POST | `/subbagsumda/animo/impor?mode=simpan&sidik=&harap=` | C + U | Satu transaksi, ganti utuh (K7). 409 `berkas_berubah` / `pratinjau_kedaluwarsa` |
| GET | `/subbagsumda/animo/impor/contoh` | C + U | `.xlsx` berisi judul kolom + sheet Petunjuk |
| GET | `/subbagsumda/ukp?tahun=&pangkat=&bagian=&keterangan=` | R | Prediksi K12 |
| GET | `/subbagsumda/ukp/rekap?dari=` | R | `{tahun[], baris:[{transisi, rill, dsp, selisih, perTahun:[{ukp, pensiun, selisih}]}], catatan[]}` |
| PUT | `/subbagsumda/ukp/dsp` | C + U | `{items:[{pangkat, jumlah}], version}` → 200; 409 `version_conflict` |
| GET | `/subbagsumda/laporan/ekspor/{ukp,ukp-rekap,animo,animo-rekap}` | R + E | CSV lewat route R5H32 (K25/T4 mengoreksi `.xlsx` K20) |
| GET | `/subbagsumda/personel/capabilities` | R | **Berubah (aditif):** `canImportAnimo`, `canEditDsp` |
| GET | `/subbagsumda/dashboard` | R | **Berubah (aditif):** `totals.ukpTahunDepan`, `totals.animoTahunDepan` (K23) |

Kode galat baru: galat baris `pangkat_bukan_bintara`. Kode lain memakai ulang kode R5H33 (`bukan_xlsx`,
`kolom_wajib_hilang`, `nrp_ganda`, `tanggal_tidak_sah`, `nilai_tidak_dikenal`, `berkas_berubah`,
`pratinjau_kedaluwarsa`, `terlalu_banyak`, `file_too_large`).

## Migrasi `076_sumda_animo_ukp.sql`

Dirinci di `/rencana`. Rancangan awal hanya memuat **tabel baru**, tanpa `ALTER` atau `UPDATE` pada tabel lama, sehingga
tidak perlu entri daftar putih penjaga dan migrasinya bisa dibalik dengan `DROP TABLE`.
- `sdl_sumda_animo`: `id, nrp VARCHAR(30) UNIQUE, nama, pangkat, jabatan, tmt_pangkat DATE, dikum_akhir,
  riwayat_dikum TEXT[] (≤ 8), created_at, updated_at, version`. CHECK jenjang dikum ditulis dengan regex (penjaga R5H33
  T5). Kaitan ke master **tidak** memakai FK; kecocokan dihitung lewat JOIN NRP saat dibaca (K1: NRP yang belum ada di
  master tetap sah).
- `sdl_sumda_dsp`: `pangkat VARCHAR(40) PRIMARY KEY, jumlah INTEGER CHECK (jumlah BETWEEN 0 AND 100000), updated_at,
  updated_by, version`.
- **Tidak ada permission baru** (K4), jadi harness 127/128 dan seed tidak berubah.
- Total menjadi 128 tabel dan 76 berkas SQL. MANIFEST mendapat satu baris.

## Otorisasi

- **Bukan Engine A dan bukan Engine B.** Pola R5H27/R5H33: guard `AuthorizeOperational` + `PERMIT_SQL`
  (`src/modules/subbagsumda/umum.js`), diputuskan di SQL (grant aktif unit `subbagsumda`, keanggotaan unit, role aktif
  bukan superadmin, permission role, akun aktif, tidak `must_change_password`). Scope dan `classification_limit` tidak
  menyaring baris (keputusan R5H27 K2, Master Personel tidak punya penyaringan baris per pengguna).
- Prediksi dan rekap dihitung di JavaScript dari baris yang **sudah lolos** pemeriksaan hak (semua-atau-tidak). Ini
  **bukan** penyaringan scope setelah `SELECT`, karena tidak ada baris yang disembunyikan per pengguna.
- Impor Animo dan PUT DSP: `need(C)` **dan** `need(U)` **sebelum** body dibaca (pola R5H33). Kabagrenmin (hanya R) →
  403; Superadmin → 403.
- Ekspor: R + E (pola R5H32).
- Data pribadi: Animo tidak memuat tanggal lahir, agama, atau status pernikahan. Prediksi UKP tidak menampilkan kolom
  pribadi master.

## Rencana uji

**`verify/r5h34-sumda-animo-ukp.js`**:
- **Animo:**
  - Pratinjau tanpa menulis DB, dan hasil simpan sama dengan pratinjau.
  - Impor ulang berkas yang sama menghasilkan semua "sama"; berkas berkurang memunculkan "hilang" yang benar-benar
    terhapus (K7).
  - Riwayat dikum dibaca dari kolom tak berjudul, tabel ringkasan kanan diabaikan, dan baris tanpa NRP dilewati.
  - Padanan MTS/MA, serial tanggal Excel, NRP yang belum ada di master tetap tersimpan dengan tanda, pangkat perwira
    menjadi galat.
- **Tahun animo:** dicek per baris aturan (BRIGPOL SMA/D3/S1/S2 di batas tanggal 1 Jan tepat dan sehari setelahnya;
  BRIPKA; AIPDA/AIPTU).
- **Prediksi UKP:** satu kasus per baris tabel aturan, ditambah:
  - batas pembulatan bulan (28 Feb, 1 Mar, 31 Agu, 1 Sep);
  - MDP = MDDP pada tahun yang sama dengan bulan berbeda;
  - TMT MDS kosong lalu jatuh ke TMT perwira;
  - IPDA dengan TMT MDS (keanehan hari, K14c);
  - AKBP tanpa syarat menghasilkan `tidak_bisa`; TMT kosong menghasilkan `data_kurang`.
- **Pembanding Excel:** nilai MDP/MDDP/TMT berikutnya yang tersimpan di sheet DATA UKP (kolom N/O/P, nilai cache)
  dibandingkan dengan fungsi sistem untuk **semua 470 baris** dummy. Target: sama persis, kecuali baris `#VALUE!`.
- **Rekap UKP:**
  - RILL sama dengan hitungan master Aktif, PENSIUN = tahun dari tanggal lahir + 60 (termasuk lahir 29 Feb dan personel tanpa tanggal lahir → catatan), dan rumus ± berjalan benar.
  - PUT DSP dengan `version` usang menghasilkan 409.
- **Rekap animo:** angkanya cocok dengan tabel kanan REKAP dummy (63/62/92/127/66/29/59/3 untuk BRIGPOL).
- **Ekspor dan audit:** ekspor `.xlsx` terbaca ulang oleh `bacaXlsx`; audit tidak memuat nama/NRP.
- **Regresi:** R5H27–R5H33.

**Skenario keamanan `x14_r5h34_sumda_animo_ukp_guard`** (setelah x13):
- **Otentikasi dan hak:**
  - Anonim 401, Superadmin 403.
  - Hak R saja → impor/DSP 403 sebelum body dibaca (berkas melebihi batas tidak menghasilkan 413).
  - C tanpa U → 403; R tanpa E → ekspor 403.
- **CSRF/Origin** multipart dan PUT.
- **Berkas berbahaya:** dipakai ulang dari x13 (zip bom, entity, zip terpotong/terenkripsi, traversal) lewat endpoint
  Animo.
- **Formula di sel:** `=HYPERLINK` disimpan sebagai teks dan dinetralkan di ekspor.
- **Pencabutan hak:** grant dicabut/kedaluwarsa, role nonaktif, `must_change_password` → 403.
- **Uji mutasi:** syarat U pada impor dihapus, dan syarat E pada ekspor dihapus. Hanya x14 yang boleh merah.

**Harness golden:** endpoint R5H27+ tidak direkam harness, dan tidak ada permission baru, sehingga golden tidak berubah.

## Di luar cakupan

- Membuat **usulan UKP di Karier** (R5H28) langsung dari daftar prediksi, misalnya tombol "Ajukan": rilis berikutnya.
- Menyimpan prediksi sebagai data, atau mengunci hasil per periode (snapshot rekap tahunan).
- Mengedit aturan UKP/animo lewat UI (K15). Memperbaiki keanehan K14 sebelum user mengonfirmasi.
- Impor sheet DATA UKP dan REKAP JUMLAH UKP (pemilik: dihitung dari master).
- Menulis balik data Animo ke Master Personel, misalnya dikum atau pangkat (K19).
- KGB/Satyalancana (notulen baris 17, 26), fase dinas turun (baris 27), data pernikahan, Penugasan Luar Struktur,
  Absen & Gabungan Absen: rilis lain.
- Animo jenjang lain selain Dik SIP (mis. animo SESPIM).

## Rencana Implementasi

> Disusun 2026-12-03 dari: dokumen ini (K1–K24), `CLAUDE.md`, `infra/Caddyfile`, `apps/backend-express/docs/MIGRATION-PLAN.md` (§ "LANJUT DARI SINI", baris 8–18), `apps/backend-express/docs/API-CONTRACT.md` § R5H33 (baris 1985–2053), dan kode Sumda di branch `feat/r5h33-sumda-personel-impor` (ujung `b8e49e6` + perubahan kerja yang belum di-commit). Nomor baris di bawah mengacu ke checkout itu. Keputusan baru yang perlu persetujuan pemilik ada di **K25–K44** (akhir bagian ini). **K17 wajib dikonfirmasi user** sebelum `/implementasi`. Selama belum disetujui, bagian yang ditandai **(menunggu Kxx)** belum boleh dikerjakan.

### 0. Temuan yang mengubah rancangan (dicatat di `DEVIATIONS.md` sebelum kode, aturan kontrak no. 3)

| # | Temuan | Bukti | Akibat |
|---|---|---|---|
| T1 | `cariJudul` terikat ke `KOLOM_IMPOR`/`ISIAN_WAJIB` milik R5H33. Fungsi ini juga melempar `kolom_ganda` bila satu isian muncul dua kali di baris judul | `personel-normalisasi.js:10–17, 20, 30–46` (`kolom_ganda` baris 39) | Tidak bisa dipakai langsung untuk Animo. Fungsi diberi parameter tanpa mengubah perilaku bawaannya (K27). **Perlu dicek di berkas asli:** bila tabel ringkasan AA–AJ punya judul di baris 1 (misalnya `PANGKAT`), pembaca apa adanya akan menolak seluruh berkas dengan `kolom_ganda` |
| T2 | `KOLOM_IMPOR` memetakan `DIKUM` ke isian `dikum`. `DIKUM AKHIR` dan `TMT PANGKAT` tidak dikenal | `personel-normalisasi.js:14` | Animo memerlukan peta judulnya sendiri. Di Animo, `DIKUM` (kolom I) adalah **awal riwayat**, sedangkan dikum yang dipakai hitungan diambil dari `DIKUM AKHIR` |
| T3 | `bacaXlsx` hanya menyimpan sel yang **tidak kosong** | `xlsx-baca.js:119–120` | Kolom J–N yang tidak berjudul tidak muncul di peta judul. Riwayat dibaca berdasarkan **rentang indeks kolom** pada baris data, bukan berdasarkan judul (§7.3) |
| T4 | Ekspor Sumda berupa **CSV**, bukan `.xlsx`. `MODUL_EKSPOR` hanya mendukung satu SQL + pemetaan baris. Audit ekspor memakai satu event `subbagsumda.laporan.export` dengan `subject_id = modul` | `laporan.js:159–163, 192–225`; `ekspor.js:39–187`; `csv.js:13–26` | K20 (`.xlsx`) dan K21 (`subbagsumda.*.ekspor`) tidak sesuai dengan pola R5H32. Prediksi dan rekap perlu hitungan di JS, sehingga `MODUL_EKSPOR` perlu hook `ambil()` (K25, K26) |
| T5 | Verify R5H32 menguji `/laporan/capabilities` dengan **tepat 10 modul** | `verify/r5h32-sumda-arsip-laporan.js:304` | Menambah 4 modul ekspor itu aditif di kontrak, tetapi uji eksak ini menjadi merah. Asersi diganti menjadi 14 |
| T6 | Penjaga migrasi memecah klausa per koma **hanya untuk `ALTER TABLE`**. `CREATE TABLE`/`CREATE INDEX` tidak memerlukan entri daftar putih. Daftar `FORBIDDEN` dicocokkan sebagai **substring**, termasuk `'UPDATE '` | `safety.js:87, 123–141` | `CHECK (x IN ('a','b'))` aman di dalam `CREATE TABLE` (temuan R5H33 T5 tidak berlaku). Namun `ON UPDATE CASCADE` akan ditolak, jadi FK hanya memakai `ON DELETE RESTRICT` |
| T7 | Kode pangkat di master adalah `KOMBES`, bukan `KOMBES POL` | `db/migrations/021_polri_rank_master.sql:28` | CHECK `sdl_sumda_dsp` dan semua tabel aturan memakai **kode**. Label `Kombes Pol` diambil dari `short_name` |
| T8 | `pensiunDariLahir` **menjepit** 29 Feb ke 28 Feb. Excel `DATE(YEAR+n, MONTH, DAY)` justru **melimpah** ke 1 Mar | `umum.js:127–134`; dokumen ini baris 81 (rumus IPDA memakai `DATE(...)`) | Aritmetika UKP tidak boleh memakai `pensiunDariLahir`. Dibuat `tambahTahunExcel()` dengan limpahan `Date.UTC`. Dampaknya nyata: 29 Feb + n tahun di Excel menjadi 1 Mar, sehingga pembulatan jatuh ke **1 Jul**, bukan 1 Jan (K38) |
| T9 | Image harness dibangun dari `apps/backend-express`, dan yang di-mount hanya `harness/golden`. `panduan/` berada di luar konteks build dan **tidak di-track git** (`?? panduan/`) | `infra/compose.harness.yaml:18–20, 41–44` | Verify di container tidak bisa membaca berkas dummy. Pembanding 470 baris dibuat sebagai script murni terpisah (K37) |
| T10 | Monitoring Pensiun memakai kolom `tanggal_pensiun` (bisa dikoreksi manual), sedangkan K3 menghitung PENSIUN rekap dari lahir + 60 | `personel.js:75–80`; `umum.js:120–134` | Kedua angka bisa berbeda untuk personel yang tanggal pensiunnya dikoreksi. Rekap menampilkan catatan selisih (K34) |
| T11 | "Aktivitas terakhir" dashboard hanya membaca `subject_type='subbagsumda.personel'` | `personel.js:469–473, 504` | Event `subbagsumda.animo.impor` tidak tampil di dashboard. Ini disengaja (K36) |
| T12 | "Tahun berjalan" wajib diambil dari `HARI_INI` (WIB) di Postgres, bukan dari `new Date()` | `umum.js:19–22` | Rentang K13 dan "tahun depan" K23 dihitung dari satu query `extract(year FROM HARI_INI)` |
| T13 | `dikum` dan `dikbang_akhir` di master adalah teks bebas (form: `teks(…,0,60/100)`). Impor merapatkan spasi, form hanya melakukan trim | `personel.js:153–155`; `personel-normalisasi.js:184` | Pencocokan syarat UKP memakai huruf besar + spasi tunggal (K16). Varian tulisan lain jatuh ke cabang "selain itu" |
| T14 | Tabel aturan animo tidak punya baris untuk BRIPDA/BRIPTU, dan tidak punya baris untuk dikum BRIGPOL selain SMA/D3/S1/S2 (SD, SMP, D1, D2, D4, S3). Padahal K11 menerima BRIPDA…AIPTU | dokumen ini baris 89–93, 109 | Personel seperti itu memerlukan keterangan `tanpa_aturan` (K31) |
| T15 | K7 (ganti utuh) + baris galat: NRP yang barisnya galat akan terhitung "hilang" dan **dihapus diam-diam** | dokumen ini baris 105 | Perlu aturan "tertahan" (K29) |
| T16 | Excel tidak menghasilkan `#VALUE!` untuk sel tanggal **kosong**: `YEAR("")` = 1900, sehingga hasilnya tanggal 190x. `#VALUE!` hanya muncul dari teks | perilaku Excel; dokumen ini baris 42 | Sistem memberi `data_kurang`. Pembanding mengelompokkan baris ini secara terpisah (§9.2) |
| T17 | Pada AKP, cabang "S2 STIK PTIK/S3" dan cabang "PTIK/S1 STIK/SESPIMMA/…" menghasilkan angka yang sama (13/5) | dokumen ini baris 73–74 | Tidak salah secara hasil, tetapi patut ditanyakan. Ditambahkan ke K14 sebagai **(f)** |

### 1. Backend yang diubah

**Hanya Express (`apps/backend-express/`).** `infra/Caddyfile:30–32` meneruskan seluruh `/api/*` ke `api-express:8080` sejak R6A, dan Go sudah pensiun (`CLAUDE.md`, "Status repositori"; `apps/backend/PENSIUN.md`). **Caddyfile tidak diubah.** Di `src/app.js` ditambahkan dua mount baru setelah baris 124 (pola "mount spesifik", komentar baris 120–121):

```
v1.use('/subbagsumda/animo', operational, createSumdaAnimoRouter({ pool }))
v1.use('/subbagsumda/ukp',   operational, createSumdaUkpRouter({ pool }))
```

Guard `operational` (`app.js:104`) sudah menegakkan autentikasi, CSRF + Origin untuk non-GET, akun aktif, `NOT must_change_password`, dan penolakan Superadmin. Ekspor masuk ke router `/subbagsumda/laporan` yang sudah ada (`app.js:139`). Semua endpoint ini Express-only, di luar 142 endpoint asli.

### 2. Dampak ke kontrak API

Dicatat sebagai **§ "R5H34"** baru di `apps/backend-express/docs/API-CONTRACT.md` setelah § R5H33 (baris 2053). Di tabel § R5H27 baris 1678 (dashboard) dan § R5H32 (laporan) ditambahkan penanda `**+R5H34:** …`, mengikuti pola `+R5H28`.

**Endpoint baru** (guard O, `Cache-Control: no-store`, validasi strict, kunci query asing → 400 `invalid_input`). Hak: `R`/`C`/`U` = `subbagsumda.personel.read`/`.create`/`.update`; `E` = `subbagsumda.laporan.export`.

| Metode | Path | Hak | Isi |
|---|---|---|---|
| GET | `/api/v1/subbagsumda/animo?q=&pangkat=&dikum=&tahun=&kecocokan=&page=&size=` | R | `{items:[{id,nrp,nama,pangkat,pangkatLabel,jabatan,tmtPangkat,dikumAkhir,riwayatDikum[],tahunMemenuhi,tahunAnimo,keterangan,kecocokan}],total,page,size,tahunIni,dari}`. `keterangan` ∈ `ok`\|`langsung`\|`tanpa_aturan`\|`data_kurang`. `kecocokan` ∈ `cocok`\|`belum_di_master`\|`pangkat_berbeda` (K19), dihitung lewat JOIN NRP di SQL. `size` ∈ {10,50,100} |
| GET | `/api/v1/subbagsumda/animo/rekap?dari=` | R | `{dari,tahun[8],baris:[{pangkat,pangkatLabel,perTahun[8],total}],total:{perTahun[8],total},diLuar:{tanpaAturan,dataKurang,setelahRentang},catatan[]}`. `dari` bawaan = tahun berjalan + 1; rentang tahun berjalan … +10 (K13), di luar itu → 400 |
| POST | `/api/v1/subbagsumda/animo/impor?mode=pratinjau[&sheet=]` | C **dan** U | multipart field `file` (.xlsx ≤ 5 MB, ≤ 5.000 baris, K22). Sheet bawaan `ANIMO SIP` → 200 `{sidik,harap,sheet,sheets[],kolom:{dikenali[],diabaikan[],riwayat:{dari,sampai}},ringkasan:{baris,baru,berubah,sama,hilang,tertahan,galat},galat[≤1.000],galatTerpotong,perubahan[≤50],hilang:[{nrp,nama}][≤50],belumDiMaster}`. **Tidak menulis DB** |
| POST | `/api/v1/subbagsumda/animo/impor?mode=simpan&sidik=<64hex>&harap=<baru>.<berubah>.<sama>.<hilang>.<galat>[&sheet=]` | C dan U | Berkas yang sama → 200 `{baris,baru,berubah,sama,hilang,tertahan,galat}`. Satu transaksi, ganti utuh (K7, K29). Kemungkinan 409: `berkas_berubah` (sidik beda), `pratinjau_kedaluwarsa` (hitungan ulang ≠ harap). 400 `tidak_ada_baris_sah` bila tidak ada baris sah (K29) |
| GET | `/api/v1/subbagsumda/animo/impor/contoh` | C dan U | `.xlsx` `contoh-impor-animo-sip.xlsx`: sheet `ANIMO SIP` (judul + 8 kolom riwayat tanpa judul) + sheet `Petunjuk` |
| GET | `/api/v1/subbagsumda/ukp?tahun=&pangkat=&bagian=&keterangan=&page=&size=` | R | `{items:[{id,nrp,nama,pangkat,pangkatLabel,pangkatTujuan,bagian,dikbangAkhir,dikum,cabang,dasarMdp,mdp,mddp,tmtBerikutnya,tahunBerikutnya,keterangan,kurang[]}],total,page,size,ringkasan:{ok,tidakBisa,dataKurang},tahunIni}` (K12). `keterangan` ∈ `ok`\|`tidak_bisa`\|`data_kurang`. Tanpa kolom pribadi |
| GET | `/api/v1/subbagsumda/ukp/rekap?dari=` | R | `{dari,tahun[4],baris:[{transisi:"IPDA>IPTU",asal,tujuan,tujuanLabel,rill,dsp,dspVersion,selisih,perTahun:[{tahun,ukp,pensiun,selisih}]}],catatan:{tanpaTanggalLahir,lewatUsiaPensiun,pensiunBedaKoreksi,dataKurangUkp,tidakBisaUkp},aturan:[K14 a–f]}`. `dsp`/`selisih` bernilai `null` bila DSP belum diisi |
| PUT | `/api/v1/subbagsumda/ukp/dsp` | C dan U | `{items:[{pangkat,jumlah,version}]}`: 1–5 item, `pangkat` ∈ IPTU\|AKP\|KOMPOL\|AKBP\|KOMBES, tanpa duplikat, `jumlah` bilangan bulat 0–100.000, `version` 0 = belum ada (K35) → 200 `{dsp:[{pangkat,jumlah,version,updatedAt}]}`. Satu saja yang usang → 409 `version_conflict`, semuanya batal |
| GET | `/api/v1/subbagsumda/laporan/ekspor/{ukp,ukp-rekap,animo,animo-rekap}` | E + R | CSV lewat route yang sudah ada (K25). Filter: `ukp` `{tahun,pangkat,keterangan}`; `animo` `{pangkat,kecocokan}`; `*-rekap` `{dari}`. Audit `subbagsumda.laporan.export` (`laporan.js:159–163`) |

**Endpoint lama yang berubah.** Klaim "hanya aditif" sudah diperiksa terhadap kode:

| Endpoint | Perubahan | Pemeriksaan |
|---|---|---|
| `GET /subbagsumda/personel/capabilities` (R5H27) | Bertambah `canImportAnimo` (C∧U) dan `canEditDsp` (C∧U) | Aditif. Objek dibangun di `personel.js:244–251`. Verify R5H27 hanya memeriksa kunci tertentu (`verify/r5h27-sumda-personel.js:117–121`) |
| `GET /subbagsumda/dashboard` (R5H27…R5H33) | Bertambah `totals.ukpTahunDepan` dan `totals.animoTahunDepan` (K23, K40) | Aditif. `totals` adalah literal objek (`personel.js:507–524`); tidak ada kunci yang diganti. Biayanya +2 SELECT (~470 + ~580 baris) per muat dashboard |
| `GET /subbagsumda/laporan/capabilities` (R5H32) | `modul` bertambah `ukp`, `ukp-rekap`, `animo`, `animo-rekap` | Aditif di kontrak, karena `modul` diturunkan dari `MODUL_EKSPOR` (`laporan.js:174`). Frontend hanya menampilkan modul yang ada di konstanta `MODUL` miliknya (`SumdaLaporanR5H32.tsx:121`). **Uji eksak `verify/r5h32…:304` (10 → 14) ikut diubah (T5)** |
| `GET /subbagsumda/laporan/ekspor/:modul` (R5H32) | Empat nilai `:modul` baru. Modul lama tidak berubah | `MODUL_EKSPOR` mendapat hook opsional `ambil()` (K26). Modul yang memakai `sql()` tidak tersentuh |

**Kode galat baru:**
- Level request: 400 `tidak_ada_baris_sah`.
- Galat baris di badan pratinjau: `pangkat_bukan_bintara`, `riwayat_terlalu_panjang`.
- Yang dipakai ulang dari R5H33: `bukan_xlsx`, `sheet_tidak_ditemukan` (+`sheets`), `kolom_wajib_hilang`, `kolom_ganda`, `one_file_required`, `invalid_file_type`, `nrp_ganda`, `nrp_tidak_sah`, `nama_tidak_sah`, `tanggal_tidak_sah`, `nilai_tidak_dikenal`, `teks_terlalu_panjang`, `berkas_berubah`, `pratinjau_kedaluwarsa`, `terlalu_banyak`, `file_too_large`, `version_conflict`.
- `EXTRA_GALAT` (`umum.js:49`) tidak berubah.

**Bila prefix "di-rollback ke Go":** hal ini tidak mungkin lagi. Caddy tidak punya route ke Go (`Caddyfile:25–32`), dan image Go (`pre-pensiun-go`) tidak boleh dijalankan atas database yang sama (aturan kontrak no. 6). Seandainya Go dijalankan, semua path di atas akan menjadi 404 dari router Go, yang tidak mengenal `sdl_sumda_animo`/`sdl_sumda_dsp`. Ini dicatat di § R5H34.

### 3. Rollback

Go sudah pensiun, jadi rollback = **image Express sebelumnya**.

- **Sebelum merge:** tag `pre-r5h34` di commit tempat branch dibuat (ujung R5H33 atau `main` setelah R5H33 masuk).
- **Rollback kode:** deploy image `pre-r5h34`. Hal ini aman karena:
  - `migrations.verify()` hanya memeriksa berkas yang ada di MANIFEST miliknya dan membiarkan ledger yang lebih panjang (`src/migrations/index.js:228–239`). Kode lama **tetap start** di atas DB 076.
  - 076 hanya menambah dua tabel yang tidak dibaca kode lama.
  - Tidak ada kolom, status, atau baris tabel lama yang diubah.
  - Penurunan yang terjadi hanya hilangnya menu Animo/UKP dan dua kunci dashboard.
- **Migrasi dibiarkan.** Tabel `sdl_sumda_animo`/`sdl_sumda_dsp` tetap ada beserta isinya. Saat versi baru dideploy ulang, data itu langsung terpakai, dan checksum 076 di ledger tetap cocok.
- **Tidak perlu restore `pg_dump`** (berbeda dengan R5H33 yang konversinya satu arah). Membuang tabel (`DROP TABLE` + hapus baris ledger) hanya dilakukan manual oleh manusia bila benar-benar diminta. Langkah ini tidak dianjurkan dan tidak pernah lewat berkas migrasi, karena `DROP TABLE` terlarang (`safety.js:87`).
- `pg_dump -Fc` sebelum `--migrate` tetap diambil sesuai kebiasaan runbook.

### 4. Migrasi `db/migrations/076_sumda_animo_ukp.sql`

**SQL usulan:**

```sql
-- R5H34 (2026-12-xx): Subbagsumda Animo SIP (impor terpisah) + DSP untuk Rekap UKP.
-- Dokumen: docs/R5H34-SUMDA-ANIMO-SIP-UKP.md. EXPRESS SAJA.
-- HANYA tabel baru: tidak mengubah tabel lama, tidak ada permission baru (K4).
-- Prediksi UKP dan tahun animo dihitung saat dibaca (K12), tidak disimpan.
-- Animo dikaitkan ke Master Personel lewat NRP saat dibaca, SENGAJA tanpa FK (K1: NRP yang belum ada di master tetap sah).
-- FK hanya ON DELETE RESTRICT: penjaga npm test menolak substring "UPDATE " (safety.js FORBIDDEN).

CREATE TABLE sdl_sumda_animo (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 nrp VARCHAR(64) NOT NULL CHECK (length(btrim(nrp)) BETWEEN 2 AND 64),
 nama VARCHAR(200) NOT NULL CHECK (length(btrim(nama)) BETWEEN 3 AND 200),
 pangkat VARCHAR(12) NOT NULL CHECK (pangkat IN ('BRIPDA','BRIPTU','BRIGPOL','BRIPKA','AIPDA','AIPTU')),
 jabatan VARCHAR(200) NOT NULL DEFAULT '',
 tmt_pangkat DATE CHECK (tmt_pangkat BETWEEN DATE '1940-01-01' AND DATE '2100-12-31'),
 dikum_akhir VARCHAR(4) NOT NULL DEFAULT '' CHECK (dikum_akhir ~ '^(|SD|SMP|SMA|D1|D2|D3|D4|S1|S2|S3)$'),
 riwayat_dikum TEXT[] NOT NULL DEFAULT '{}'
   CHECK (cardinality(riwayat_dikum) <= 8 AND array_position(riwayat_dikum, NULL) IS NULL),
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Kunci = NRP tanpa beda huruf/spasi tepi, sama dengan Master Personel (068:34-35) agar JOIN kecocokan memakai indeksnya.
CREATE UNIQUE INDEX sdl_sumda_animo_nrp_idx ON sdl_sumda_animo(lower(btrim(nrp)));

-- K18/K35: satu angka DSP per pangkat tujuan, berlaku sampai diubah. Tidak ada baris awal (belum diisi = null di rekap).
CREATE TABLE sdl_sumda_dsp (
 pangkat VARCHAR(12) PRIMARY KEY CHECK (pangkat IN ('IPTU','AKP','KOMPOL','AKBP','KOMBES')),
 jumlah INTEGER NOT NULL CHECK (jumlah BETWEEN 0 AND 100000),
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1)
);
```

Catatan isi:
- `nrp` memakai `VARCHAR(64)`, bukan 30 seperti di rancangan awal, supaya sama dengan master (`068:11`) (K42).
- Unit `riwayat_dikum` (≤ 40 karakter, tanpa karakter kendali) divalidasi di aplikasi lewat `teks()`.
- Tidak ada `deleted_at`. Baris "hilang" dihapus fisik dalam transaksi impor (K7, K36). Ini kode runtime, bukan migrasi.
- Kode pangkat sesuai T7.

**MANIFEST** (`apps/backend-express/src/migrations/index.js`): tambahkan `'sql/076_sumda_animo_ukp.sql',` setelah baris 121 (`075_sumda_personel_notulen.sql`). **R5H15 menjadi `077`**: dokumen R5H15 dan catatan sesi diperbarui.

**Penjaga (`safety.js`): tidak ada entri baru.**
- `REVIEWED_STATEMENTS`/`REVIEWED_ALTERS` tidak perlu diubah karena tidak ada `ALTER`, `UPDATE`, `DELETE`, atau `DROP` (T6).
- Uji global `isi folder = MANIFEST … aman` (`test/migrations.test.js:24–33`) langsung memeriksa 076.

**Test** (`apps/backend-express/test/migrations.test.js`), uji baru:
1. `R5H34 076: hanya CREATE TABLE/INDEX`:
   - Muat 076 lewat `pernyataanTernormal`.
   - Pastikan setiap pernyataan diawali `CREATE TABLE SDL_SUMDA_` atau `CREATE UNIQUE INDEX`/`CREATE INDEX`.
   - Pastikan tidak ada pernyataan yang menyebut tabel lain selain `SDL_SUMDA_ANIMO`, `SDL_SUMDA_DSP`, dan `REFERENCES SDL_USERS`.
2. Dokumentasi jebakan T6:
   - `CREATE TABLE x (a UUID REFERENCES sdl_users(id) ON UPDATE CASCADE)` di `sql/076_sumda_animo_ukp.sql` harus ditolak.
   - `ALTER TABLE sdl_sumda_personel ADD COLUMN animo TEXT` di berkas 076 harus ditolak, karena 076 tidak ada di `REVIEWED_ALTERS`.
3. Uji R5H33 baris 143 (`'sql/076_lain.sql'`) tetap benar karena namanya berbeda. Tidak diubah.

**Sesudahnya:** **128 tabel** (126 + 2, ditambah `sdl_schema_migrations` milik runner) dan **76 berkas SQL**. Tidak ada permission baru, jadi seed dan golden `/admin/permissions` (127) dan `/admin/roles` (128) tidak berubah.

**Gladi:**
- Restore `pg_dump` produksi ke volume terpisah, lalu jalankan `--migrate` dengan image baru.
- Periksa: `count(*) FROM sdl_schema_migrations` = 76, kedua tabel ada, dan `\d` cocok.
- Smoke login dengan akun Sumda dan satu akun unit lain.
- Tidak ada konversi data, jadi tidak ada angka sebelum/sesudah yang perlu dicocokkan.

### 5. Otorisasi

- **Bukan Engine A (`access/policy`) dan bukan Engine B (`unitwork.permit`).** Polanya R5H27/R5H33: guard `AuthorizeOperational` (`app.js:104`) + `permit(pool).need()` (`umum.js:94–100`), yang menjalankan `PERMIT_SQL` (`umum.js:38–47`). Keputusan diambil **seluruhnya di SQL**:
  - keanggotaan unit `subbagsumda` (baris 40);
  - grant `subbagsumda` yang belum dicabut dan belum kedaluwarsa (41–42);
  - role aktif dan bukan `superadmin` (43);
  - `rp.permission_key=$2` (44);
  - akun aktif dan `NOT must_change_password` (45);
  - tidak memegang role superadmin global (46).

  Scope dan `classification_limit` tidak dipakai (R5H27 K2, komentar `umum.js:11–13`).
- **Tidak ada permission baru (K4).**

  | Akses | Permission | Pemegang |
  |---|---|---|
  | Melihat Animo/UKP/rekap | `personel.read` | op, staf, Kasubbag, Kabagrenmin |
  | Impor Animo dan PUT DSP | `need(P.create)` **dan** `need(P.update)`, sebelum body dibaca (pola `personel-impor.js:215–217`) | op, staf, Kasubbag. Kabagrenmin → 403 |
  | Ekspor | `need(P.export)` + `need(m.hak)` (`laporan.js:193, 197`) | Kasubbag dan Kabagrenmin (op/staf tanpa E → 403) |

  Superadmin ditolak di guard **dan** di `PERMIT_SQL`.
- **Mengapa menghitung prediksi/rekap di JS setelah `SELECT` bukan penyaringan scope:**
  - Hak diputuskan sekali per request, sebagai satu boolean dari SQL, **sebelum** data dibaca.
  - Master Personel dan Animo tidak punya aturan visibilitas per baris. Setiap pemegang `personel.read` berhak atas **semua** baris (R5H27 K2).
  - Jadi `SELECT` perwira/bintara mengembalikan himpunan yang sama untuk semua pemanggil yang lolos. JS hanya menurunkan nilai baru (MDP, MDDP, TMT berikutnya, tahun animo) dan menerapkan **filter tampilan** (`tahun`, `keterangan`) atas baris yang memang sudah boleh dilihat. Tidak ada baris yang disembunyikan berdasarkan identitas pemanggil.
  - Filter yang bisa dinyatakan di SQL (`pangkat`, `bagian`, `q`, `kecocokan`) **tetap** diletakkan di `WHERE`.
  - Aturan ini ditulis sebagai komentar di `ukp.js`/`animo.js`: *bila kelak ada visibilitas per baris (mis. per bagian), predikatnya wajib masuk `WHERE` SELECT sumber, tidak boleh disaring di JS.*
- **Data pribadi (K40 R5H33):**
  - Prediksi UKP tidak memilih `tanggal_lahir`, `agama`, atau `status_pernikahan`.
  - PENSIUN rekap dihitung **agregat di SQL** (`GROUP BY pangkat, tahun`), sehingga tanggal lahir tidak pernah keluar per orang.
  - Animo tidak memuat kolom pribadi.
- **Audit (K21, dikoreksi oleh K36):**
  - `subbagsumda.animo.impor` (`subject_type='subbagsumda.animo'`, `subject_id` = sidik) dengan metadata `{baru,berubah,sama,hilang,tertahan,galat,baris}`.
  - `subbagsumda.ukp.dsp` (`subject_type='subbagsumda.ukp'`, `subject_id` = pangkat) dengan metadata `{pangkat,lama,baru,version}`, satu event per pangkat yang berubah.
  - Ekspor memakai event yang sudah ada, `subbagsumda.laporan.export` `{modul,jumlah,filter}`.
  - Tidak ada nama atau NRP di audit. Pratinjau dan respons 4xx tidak diaudit.

### 6. Rancangan modul

#### 6.1 `src/modules/subbagsumda/ukp-aturan.js` (MURNI, tanpa DB; diuji langsung oleh verify dan pembanding)

```js
export const PANGKAT_UKP = Object.freeze(['IPDA','IPTU','AKP','KOMPOL','AKBP'])
export const TRANSISI = Object.freeze([['IPDA','IPTU'],['IPTU','AKP'],['AKP','KOMPOL'],['KOMPOL','AKBP'],['AKBP','KOMBES']])
export const SESPIM_AKBP = ['SESPIMMEN','PKN TK II','DIKLATPIM TK.II','SESKO AD']   // K14a: AD
export const SESPIM_KOMPOL = ['SESPIMMEN','PKN TK II','DIKLATPIM TK.II','SESKO TNI'] // K14a: TNI
export const PTIK = ['PTIK','S1 STIK PTIK','SESPIMMA','PKN TK III','DIKLATPIM TK.III']
/** Urutan = urutan IF bertingkat Excel; cabang pertama yang cocok menang. */
export const ATURAN_UKP = Object.freeze([
  { pangkat:'AKBP',   cabang:'sespim',  dikbang:SESPIM_AKBP,   mdp:21, mddp:4 },
  { pangkat:'AKBP',   cabang:'s2_s3',   dikbang:['S2 STIK PTIK'], dikum:['S3'], mdp:27, mddp:8 },
  { pangkat:'AKBP',   cabang:'lain',    tidakBisa:true },
  { pangkat:'KOMPOL', cabang:'sespim',  dikbang:SESPIM_KOMPOL, mdp:17, mddp:4 },
  { pangkat:'KOMPOL', cabang:'s2_s3',   dikbang:['S2 STIK PTIK'], dikum:['S3'], mdp:19, mddp:6 },
  { pangkat:'KOMPOL', cabang:'ptik',    dikbang:PTIK, mdp:21, mddp:8 },
  { pangkat:'KOMPOL', cabang:'lain',    mdp:27, mddp:10 },
  { pangkat:'AKP',    cabang:'s2_s3',   dikbang:['S2 STIK PTIK'], dikum:['S3'], mdp:13, mddp:5 },
  { pangkat:'AKP',    cabang:'ptik',    dikbang:PTIK, mdp:13, mddp:5 },          // K14f
  { pangkat:'AKP',    cabang:'dikum_s2',dikum:['S2'], mdp:15, mddp:7 },
  { pangkat:'AKP',    cabang:'lain',    mdp:17, mddp:9 },
  { pangkat:'IPTU',   cabang:'semua',   mdp:8, mddp:4 },
  { pangkat:'IPDA',   cabang:'semua',   mdp:4, mddp:4, mddpIpda:true },          // K14c
])
export function normSyarat(s)                       // upper + spasi tunggal + trim (K16); TANPA alias
export function tambahTahunExcel(iso, n, hari = null) // DATE(YEAR+n, MONTH, hari ?? DAY), limpahan seperti Excel (T8, K38)
export function bulatkanTmt(iso)                    // Jan–Feb → YYYY-01-01 · Mar–Agu → YYYY-07-01 · Sep–Des → (YYYY+1)-01-01 (K14b)
export function prediksiUkp({ pangkat, dikbangAkhir, dikum, tmtMds, tmtPangkatPerwira, tmtPangkatTerakhir })
  // → { cabang, dasarMdp:'tmtMds'|'tmtPangkatPerwira'|null, mdp, mddp, tmtBerikutnya, tahunBerikutnya,
  //     pangkatTujuan, keterangan:'ok'|'tidak_bisa'|'data_kurang', kurang:string[] }
export function rekapUkp({ perwira /*hasil prediksiUkp + pangkat*/, rill, dsp, pensiun, tahun })
  // → baris[] K17 (murni, sehingga verify bisa menguji rumus ± tanpa DB)
```

Perilaku:
1. Cabang ditentukan lebih dulu dengan `normSyarat(dikbangAkhir) ∈ dikbang` **atau** `normSyarat(dikum) ∈ dikum`.
2. `tidakBisa` atau pangkat di luar `PANGKAT_UKP` menghasilkan `tidak_bisa` tanpa memeriksa tanggal.
3. `tglMdp = tmtMds || tmtPangkatPerwira`. MDDP dihitung dari `tmtPangkatTerakhir`.
4. IPDA dengan `tmtMds` terisi: `MDDP = tambahTahunExcel(tmtMds, 4, day(tmtPangkatTerakhir))`. Bila `tmtMds` kosong, berlaku seperti baris lain. Bentuk pastinya **dibaca dari teks `<f>` sheet DATA UKP** saat irisan 1, lalu dikunci dengan pembanding.
5. Tanggal yang dibutuhkan kosong menghasilkan `data_kurang` beserta nama isiannya di `kurang` (K39, T16).
6. `tmtBerikutnya = bulatkanTmt(max(mdp, mddp))`.
7. **Tidak ada `Date` lokal.** Semua aritmetika memakai `Date.UTC`. Bila teks rumus menunjukkan `EDATE`, perilaku limpahan diganti dengan jepit, dan keputusan ini dicatat di K38.

#### 6.2 `src/modules/subbagsumda/animo-aturan.js` (MURNI)

```js
export const PANGKAT_BINTARA = Object.freeze(['BRIPDA','BRIPTU','BRIGPOL','BRIPKA','AIPDA','AIPTU'])
export const JENJANG_DIKUM = Object.freeze(['SD','SMP','SMA','D1','D2','D3','D4','S1','S2','S3'])
export const PADANAN_DIKUM = Object.freeze({ MTS:'SMP', SLTP:'SMP', MA:'SMA', SMK:'SMA', STM:'SMA', SMEA:'SMA', SLTA:'SMA', SMU:'SMA',
  'D-3':'D3', 'S-1':'S1', 'S-2':'S2', 'S-3':'S3' }) // final setelah nilai unik berkas asli (K10)
/** n tahun menurut dikum; 'langsung' = selalu masuk kolom pertama; 'semua' = seluruh pangkat di kolom pertama. */
export const ATURAN_ANIMO = Object.freeze({
  BRIGPOL: { SMA:7, D3:6, S1:5, S2:4 },
  BRIPKA:  { SMA:1, D3:'langsung', S1:'langsung', S2:'langsung' },   // K14d
  AIPDA: 'semua', AIPTU: 'semua',                                    // K14d
})
export function normDikum(raw)                                   // → kode JENJANG_DIKUM | '' | null (tak dikenal)
export function tahunMemenuhi({ pangkat, tmtPangkat, dikumAkhir })
  // → { tahun:number|null, keterangan:'ok'|'langsung'|'tanpa_aturan'|'data_kurang' }
  //   'ok': tahun terkecil Y dengan tmtPangkat ≤ Y−n-01-01, yaitu year+n bila tmt = 1 Jan, selain itu year+n+1
export function kelompokTahun(t, dari)                          // ≤ dari → dari (kolom pertama kumulatif, K32); lainnya t
export function rekapAnimo(items, dari, lebar = 8)
  // → { tahun[], baris:[{pangkat, perTahun[], total}], total, diLuar:{tanpaAturan, dataKurang, setelahRentang} }
```

- Pembanding `≤`/`<` dan batas antarkolom (`> 1 Jan (Y−1−n)`) diambil **persis dari teks `<f>`** kolom AB–AI saat irisan 1.
- Angka 63/62/92/127/66/29/59/3 (BRIGPOL 2027–2034) menjadi asersi pengunci.
- BRIPKA dihitung dengan skema yang sama. Kolom `-` pada 2029 dan seterusnya di Excel ditampilkan sebagai 0 hasil hitung (K14d, K32).
- BRIPDA/BRIPTU, dan dikum yang tidak ada di tabel, mendapat keterangan `tanpa_aturan` (K31).

#### 6.3 Pembaca impor Animo (`src/modules/subbagsumda/animo-impor.js`)

Pola dua langkah `personel-impor.js` dipakai ulang secara utuh:
- `need` C dan U sebelum body dibaca;
- `KUERI` (daftar putih kunci query);
- `readSingleFile` dengan `BODY_LIMITS.SUMDA_IMPOR` (`payload.js:117`);
- `SAFE_NAME`;
- `sidik` SHA-256;
- `bacaXlsx(buf, {sheet, maxBaris: MAKS_BARIS + 11})` dengan pemetaan `BacaError` → 400/413 (`personel-impor.js:40–50`).

**Ekstensi kecil `personel-normalisasi.js`** (aditif, perilaku R5H33 tetap):
- `cariJudul(rows, { kolom = KOLOM_IMPOR, wajib = ISIAN_WAJIB, diabaikan = JUDUL_DIABAIKAN, kolomMaks = Infinity } = {})`.
- Ekspor `GalatBaris` dan `teksSel`, yang sekarang privat (baris 48–50, 136–140).

**Peta judul Animo** (`KOLOM_ANIMO`, setelah `normJudul`):

| Judul | Isian |
|---|---|
| `NRP` / `NRP/NIP` | `nrp` (`nrpSel`) |
| `NAMA` | `nama` (`teksSel` 3–200) |
| `PANGKAT` | `pangkat` (`pangkatPolri` dengan himpunan **bintara saja**; pangkat Polri lain → `pangkat_bukan_bintara`, bukan Polri → `pangkat_tidak_dikenal`) |
| `JABATAN` | `jabatan` (teks ≤ 200, **bukan** master jabatan) |
| `TMT PANGKAT` | `tmtPangkat` (`tanggalSel`; serial Excel) |
| `DIKUM AKHIR` | `dikumAkhir` (`normDikum`; tak dikenal → `nilai_tidak_dikenal`) |
| `DIKUM` | awal blok riwayat |
| `NO` | diabaikan |

Wajib: `nrp, nama, pangkat, tmtPangkat, dikumAkhir` (K9). Kolom `TMT PANGKAT` wajib ada, tetapi selnya boleh kosong (K30).

**Blok riwayat (K8, K9, K28; T1, T3):**
- `dari` = kolom berjudul `DIKUM`.
- `sampai` = kolom terakhir sebelum kolom berjudul berikutnya, dibatasi `dari + 7` (8 jenjang).
- `cariJudul` dipanggil dengan `kolomMaks = sampai`. Judul di kanan blok (tabel ringkasan AA–AJ) **tidak dibaca**, sehingga tidak memicu `kolom_ganda`.
- Per baris: sel `dari..sampai` dibaca berurutan dan berhenti di sel kosong pertama. Setiap nilai melewati `teksSel` (≤ 40 karakter) dan disimpan apa adanya dalam huruf besar.
- Sel berisi tepat setelah `sampai` sementara blok penuh menghasilkan `riwayat_terlalu_panjang`.
- `NO` yang berisi pecahan diabaikan.
- Baris yang NRP-nya kosong **dan** nama-nya kosong dilewati tanpa galat (baris ringkasan, K9). NRP kosong dengan nama terisi menghasilkan `nrp_tidak_sah`.
- NRP ganda di berkas menjadikan semua barisnya `nrp_ganda` (`personel-impor.js:66–76`).

**Klasifikasi** (`klasifikasiAnimo(db, hasil, {lock})`):
- Satu SELECT `sdl_sumda_animo` dengan kolom yang dibandingkan.
- Dibandingkan **seluruh** isian, karena snapshot tidak menerapkan aturan "sel kosong tidak menghapus" R5H33 K30. Hasilnya `baru`/`berubah`/`sama`.
- `hilang` = NRP tersimpan yang tidak muncul di berkas.
- `tertahan` = NRP tersimpan yang muncul di baris **galat**. Baris ini tidak diubah dan tidak dihapus (K29).
- `belumDiMaster` dihitung dengan satu SELECT `lower(btrim(nrp)) = ANY($1)` ke `sdl_sumda_personel` (`deleted_at IS NULL`).

**Simpan (mode ganti utuh K7, satu transaksi):**
1. Bandingkan `sidik`; beda → 409.
2. Bila baris sah = 0 → 400 `tidak_ada_baris_sah` (K29).
3. `withTransaction`: `SET LOCAL statement_timeout='10s'` → `pg_advisory_xact_lock(hashtext('sdl_sumda_animo_impor'))` (pola `personel-impor.js:247–248`) → `klasifikasiAnimo(c, hasil, {lock:true})` dengan `SELECT … FOR UPDATE ORDER BY id`.
4. Hitungan ulang ≠ `harap` → 409 `pratinjau_kedaluwarsa`.
5. `DELETE FROM sdl_sumda_animo WHERE id = ANY($1::uuid[])` untuk baris hilang.
6. Satu `INSERT … SELECT FROM unnest(…)` untuk baris baru. `riwayat_dikum` dikirim sebagai `text[]` berisi literal larik JSON lalu `::text[]`, atau sebagai parameter `text[][]` per baris. Bentuk persisnya diputuskan di irisan 2 karena `unnest` multidimensi meratakan larik; jalan amannya kolom `jsonb` sementara → `ARRAY(SELECT jsonb_array_elements_text(x))`.
7. Satu `UPDATE … FROM unnest(…)` untuk baris berubah dengan `version=version+1`. `rowCount` ≠ jumlah → 409.
8. Satu baris audit `subbagsumda.animo.impor`.
9. COMMIT. Galat apa pun → ROLLBACK, tidak ada yang tersimpan.

**Rekap animo:** `SELECT pangkat, tmt_pangkat::text, dikum_akhir FROM sdl_sumda_animo`, lalu `tahunMemenuhi` per baris dan `rekapAnimo(items, dari)`. `dari` bawaan = `extract(year FROM HARI_INI)+1` (T12).

#### 6.4 Router Animo (`src/modules/subbagsumda/animo.js`)

`createSumdaAnimoRouter({ pool })` memasang `GET /`, `GET /rekap`, dan `pasangImporAnimo(router, …)`. Impor dipasang **sebelum** route lain yang berparameter; saat ini tidak ada `/:id`.

Daftar:
- SQL `sdl_sumda_animo a LEFT JOIN sdl_sumda_personel p ON lower(btrim(p.nrp))=lower(btrim(a.nrp)) AND p.deleted_at IS NULL LEFT JOIN sdl_polri_rank_master rm ON rm.code=a.pangkat`.
- `kecocokan` = `CASE WHEN p.id IS NULL THEN 'belum_di_master' WHEN p.pangkat<>a.pangkat THEN 'pangkat_berbeda' ELSE 'cocok' END`, dan bisa difilter di `WHERE`.
- Filter `tahun` diterapkan setelah `tahunMemenuhi` (filter tampilan, §5). Paginasi dilakukan di JS setelah filter, karena ≤ 5.000 baris.

#### 6.5 Router UKP (`src/modules/subbagsumda/ukp.js`)

`createSumdaUkpRouter({ pool })` memasang `GET /`, `GET /rekap`, `PUT /dsp` (`rawBody(BODY_LIMITS.SUMDA)`).

Fungsi yang diekspor untuk dashboard dan ekspor:
- `bacaPerwira(c, {pangkat, bagian})`, dengan SQL `p.deleted_at IS NULL AND p.status='Aktif' AND p.jenis IS DISTINCT FROM 'PNS' AND p.pangkat = ANY($1)`. Tanggal dibaca `::text` (pola `personel.js:43–46`).
- `prediksiDaftar(c, filter)`.
- `rekapUkpData(c, dari)`, yang menjalankan empat query di satu transaksi `REPEATABLE READ READ ONLY` + `statement_timeout 5s` (pola `laporan.js:184–188`):
  1. RILL: `count(*) GROUP BY pangkat` untuk pangkat tujuan dengan status Aktif.
  2. PENSIUN: `extract(year FROM p.tanggal_lahir + interval '60 years')::int AS th, pangkat, count(*)` untuk `th BETWEEN dari AND dari+3`, dengan aritmetika SQL yang sama dengan K32.
  3. Catatan:
     - Aktif tanpa `tanggal_lahir`;
     - Aktif yang lahir + 60 < `HARI_INI`;
     - Aktif dengan `tanggal_pensiun IS DISTINCT FROM (tanggal_lahir + interval '60 years')::date` (T10).
  4. DSP: `SELECT pangkat, jumlah, version FROM sdl_sumda_dsp`.

  UKP per tahun = jumlah perwira asal dengan `tahunBerikutnya = Y` dan `keterangan='ok'`. Hasil akhirnya dirangkai oleh `rekapUkp()` yang murni.

**Rumus baris (K17, menunggu konfirmasi):**
- `selisih0 = rill(tujuan) − dsp(tujuan)` (null bila DSP belum diisi).
- `selisihY = selisih(Y−1) + ukp(asal→tujuan, Y) − pensiun(tujuan, Y)`.
- PENSIUN dihitung **setiap tahun** (K33).

**PUT DSP:**
1. Validasi strict.
2. `withTransaction`: `SELECT … FROM sdl_sumda_dsp WHERE pangkat = ANY($1) FOR UPDATE`. Versi tidak cocok (baris tidak ada ↔ `version` 0) → 409.
3. `INSERT … ON CONFLICT (pangkat) DO UPDATE SET jumlah=EXCLUDED.jumlah, version=sdl_sumda_dsp.version+1, updated_by=…, updated_at=now() WHERE sdl_sumda_dsp.version=$v`. Untuk insert serentak, `rowCount` ≠ 1 → 409.
4. Audit per pangkat yang berubah.

#### 6.6 Dashboard (K23, K40)

`createSumdaDashboardRouter` (`personel.js:479–537`) mengimpor `prediksiDaftar`/`rekapAnimo`:
- `totals.ukpTahunDepan` = jumlah `keterangan='ok'` dengan `tahunBerikutnya = tahunIni+1`.
- `totals.animoTahunDepan` = total kolom pertama `rekapAnimo(…, tahunIni+1)`, yang bersifat kumulatif seperti Excel.

Hak yang dipakai tetap `P.read` yang sudah dicek di baris 480.

#### 6.7 Ekspor (K20 → K25, K26)

- `MODUL_EKSPOR` (`ekspor.js:39`) mendapat entri `ukp`, `ukp-rekap`, `animo`, `animo-rekap` dengan `hak: 'subbagsumda.personel.read'` dan **hook baru** `ambil: async (c, f, ctx) => rows`.
- Di `laporan.js:210–216`: bila `m.ambil` ada, `rows = await m.ambil(c, filter, ctx)` di dalam transaksi baca yang sama; selain itu tetap `m.sql`. `ctx` mendapat `tahunIni`.
- Filter `dari` divalidasi di `ambil` (rentang K13 → 400).
- Rekap dikeluarkan sebagai baris CSV tabel datar, misalnya `Transisi;RILL;DSP;+/-;UKP 2027;PENSIUN 2027;+/- 2027;…`.
- `berkasCsv` menetralkan sel berawalan formula (`csv.js:13–26`).
- Kolom ekspor UKP: `NRP/NIP;Nama;Pangkat;Bagian;Dikbang akhir;Dikum;MDP;MDDP;TMT pangkat berikutnya;Keterangan`.
- Kolom ekspor Animo: `NRP;Nama;Pangkat;Jabatan;TMT pangkat;Dikum akhir;Riwayat dikum;Tahun animo;Kecocokan master`.
- Tanpa kolom pribadi.

### 7. Berkas yang dibuat/diubah (tidak ada Go)

**Baru:**
- `db/migrations/076_sumda_animo_ukp.sql`
- `apps/backend-express/src/modules/subbagsumda/ukp-aturan.js`, `animo-aturan.js` (murni)
- `apps/backend-express/src/modules/subbagsumda/animo.js`, `animo-impor.js`, `ukp.js`
- `apps/backend-express/verify/r5h34-sumda-animo-ukp.js` (API + DB)
- `apps/backend-express/verify/r5h34-pembanding-excel.js` (murni, menerima path berkas, K37)
- `apps/backend-express/security/scenarios/r5h34.js`
- `apps/backend-express/security/scenarios/xlsx-uji.js`: `zip()` dan `wb(namaSheet, target)` dipindah dari `r5h33.js:22–47`, nama sheet diparameterkan. `r5h33.js` mengimpornya tanpa perubahan perilaku; x13 hijau menjadi buktinya.
- `apps/frontend/src/SumdaAnimoR5H34.tsx` (tab Daftar · Rekap · Impor)
- `apps/frontend/src/SumdaAnimoImporR5H34.tsx`: tiga langkah seperti `SumdaPersonelImporR5H33.tsx`, ditambah kolom "hilang/tertahan" dan peringatan hapus (K41)
- `apps/frontend/src/SumdaUkpR5H34.tsx` (tab Prediksi perwira · Rekap UKP + dialog Ubah DSP + catatan K14)
- `apps/frontend/src/SumdaR5H34.css`, hanya bila kelas `SumdaPersonelR5H27.css`/`ProgarR5H11.css` tidak cukup

**Diubah (Express):**
- `src/app.js` (dua mount setelah baris 124)
- `src/migrations/index.js` (MANIFEST baris 122)
- `test/migrations.test.js` (§4)
- `src/modules/subbagsumda/personel-normalisasi.js`: `cariJudul` berparameter, ekspor `GalatBaris`/`teksSel`
- `src/modules/subbagsumda/personel.js`: capabilities baris 247–250, dashboard baris 507–524
- `src/modules/subbagsumda/ekspor.js`: 4 entri
- `src/modules/subbagsumda/laporan.js`: hook `ambil`, baris 207–216
- `security/index.js`: import setelah baris 36, entri x14 setelah baris 87
- `security/scenarios/r5h33.js`: impor helper
- `verify/r5h32-sumda-arsip-laporan.js:304` (10 → 14, T5)

**Diubah (frontend):**
- `App.tsx`:
  - modul `animo` dan `ukp` di daftar unit sumda (baris 161–172);
  - grup **ADMINISTRASI SDM** (baris 597) menjadi `['karier','ukp','animo','diklat','cuti']`;
  - cabang render baru di dekat baris 630–638 dengan `tab`/`onTab` (pola diklat, baris 632);
  - `menuIdsOf` (baris 447) otomatis ikut.
- `SumdaLaporanR5H32.tsx`: konstanta `MODUL` (± baris 40) mendapat 4 modul ekspor, label tombol "Unduh CSV" tetap.
- `SumdaPersonelR5H27.tsx`: dua kartu dashboard K23 (mode `dashboard`) bertaut ke menu `ukp`/`animo`.
- Mengikuti `docs/DESIGN-BRIEF.md`: 2–3 wireframe untuk Rekap UKP dan halaman Animo (gerbang pemilik), tabel bukan kartu, angka tabular, screenshot 1440/390.

**Docs:**
- `apps/backend-express/docs/API-CONTRACT.md` (§ R5H34 + penanda di § R5H27/R5H32)
- `apps/backend-express/docs/DEVIATIONS.md` (T1–T5, T8–T10, T14–T17, dan K14 a–f sebagai "deviasi sadar: rumus Excel dipertahankan")
- dokumen ini
- `docs/R5H15-*.md` (→ 077)
- `CLAUDE.md`: jumlah berkas SQL 76, 128 tabel, suite 35/35 + x14
- `apps/backend-express/docs/MIGRATION-PLAN.md:16`: "migrasi 049–076", + R5H34
- `docs/CATATAN-SESI-2026-12-0x.md`

### 8. Pengujian

#### 8.1 `verify/r5h34-sumda-animo-ukp.js`

Pola `verify/r5h33…:1–60`: `HarnessDb`, `actorFor`, berkas dibangun dengan `buildXlsx`. Data berprefiks NRP `R5H34-`, dibersihkan di awal dan akhir. **DSP asli disalin lalu dikembalikan.** Isinya:

0. **Aturan murni** (tabel kasus, fungsi dipanggil langsung):
   - Satu kasus per baris `ATURAN_UKP` (13 baris), termasuk `SESKO AD` di KOMPOL (jatuh ke cabang berikutnya) dan `SESKO TNI` di AKBP (jatuh ke `tidak_bisa`).
   - Batas pembulatan 28 Feb / 1 Mar / 31 Agu / 1 Sep.
   - MDP dan MDDP pada tahun yang sama dengan bulan berbeda.
   - `tmtMds` kosong → jatuh ke TMT perwira.
   - IPDA dengan hari dari TMT terakhir (31 → limpah, K14c).
   - 29 Feb + n (limpah ke 1 Mar → 1 Jul, T8).
   - Dikbang `sespimmen` huruf kecil cocok; `SESPIM MEN` tidak cocok (K16).
   - TMT kosong → `data_kurang`; KOMBES → `tidak_bisa`.
   - Animo: BRIGPOL SMA/D3/S1/S2 pada 1 Jan tepat dan sehari setelahnya; BRIPKA SMA dan D3; AIPDA/AIPTU; BRIPDA → `tanpa_aturan`; BRIGPOL S3 → `tanpa_aturan`; TMT kosong → `data_kurang`.
   - `normDikum`: MTS→SMP, MA/SMK→SMA, nilai asing → null.
   - `rekapUkp` ± berjalan dengan DSP null.
1. **Pembaca Animo:**
   - Riwayat dibaca dari kolom tanpa judul.
   - Judul ringkasan duplikat di AA (`PANGKAT`) tidak memicu `kolom_ganda` (T1).
   - Baris ringkasan tanpa NRP dan nama dilewati.
   - Serial tanggal Excel terbaca.
   - Pangkat perwira → `pangkat_bukan_bintara`.
   - Riwayat 9 kolom → `riwayat_terlalu_panjang`.
   - `NO` pecahan diabaikan.
2. **Hak:**
   - Kabagrenmin: GET 200, impor/DSP 403.
   - op/staf: ekspor 403. Kasubbag: semua.
3. **Alur impor:**
   - Pratinjau tidak menulis DB (hitungan `sdl_sumda_animo` + audit sebelum = sesudah).
   - Hasil simpan sama dengan pratinjau.
   - Impor ulang berkas yang sama → semua `sama`.
   - Berkas berkurang → `hilang` benar-benar terhapus.
   - NRP yang barisnya galat → `tertahan`, tidak terhapus (K29).
   - Berkas 0 baris sah → 400 `tidak_ada_baris_sah`.
   - `sidik` beda → 409; `harap` beda (baris disisipkan lewat SQL di antara dua langkah) → 409.
   - **Atomik:** galat paksa di tengah simpan → tidak ada perubahan sama sekali.
   - NRP yang belum ada di master tetap tersimpan dengan `kecocokan='belum_di_master'`; pangkat berbeda → `pangkat_berbeda`.
   - **Animo tidak menyentuh master** (checksum baris `sdl_sumda_personel` sebelum = sesudah).
4. **Prediksi API:** personel uji IPDA–AKBP di master. Respons sama dengan `prediksiUkp` murni. Filter tahun/keterangan/pangkat/bagian bekerja. Respons **tidak memuat** `tanggalLahir`/`agama`/`statusPernikahan`.
5. **Rekap UKP:**
   - RILL = hitungan SQL acuan (Aktif per pangkat).
   - PENSIUN = tahun dari lahir + 60, termasuk lahir 29 Feb.
   - Catatan `tanpaTanggalLahir`, `pensiunBedaKoreksi`, dan `lewatUsiaPensiun` muncul.
   - ± berjalan benar.
   - PUT DSP: sukses; `version` usang → 409; pangkat `KOMBES POL` → 400; duplikat → 400.
6. **Rekap animo:** cocok dengan agregasi acuan.
7. **Dashboard:** kunci lama tetap ada, ditambah `ukpTahunDepan`/`animoTahunDepan` yang sama dengan hitungan endpoint.
8. **Ekspor:**
   - Empat modul ekspor: CSV ber-BOM, header sesuai.
   - Sel `=HYPERLINK` diberi awalan `'`.
   - Audit `subbagsumda.laporan.export` tercatat.
   - `/laporan/capabilities` berisi 14 modul.
9. **Audit tanpa PII:** metadata `animo.impor` dan `ukp.dsp` tidak memuat NRP atau nama.
10. **Regresi:** verify R5H27–R5H33 tetap hijau, dengan R5H32 baris 304 diperbarui.

#### 8.2 Pembanding Excel `verify/r5h34-pembanding-excel.js` (K37)

Tanpa DB dan tanpa API. Cara menjalankan:
- Lokal: `node verify/r5h34-pembanding-excel.js "../../panduan/DATABASE KGB, SL, UKP - DUMMY.xlsx"`.
- Di container: `docker compose … run --rm -v "$PWD/panduan:/panduan:ro" --entrypoint node harness verify/r5h34-pembanding-excel.js "/panduan/DATABASE KGB, SL, UKP - DUMMY.xlsx"`.

Isinya:
- **DATA UKP (470 baris):**
  - Kolom masukan (pangkat, dikbang K, dikum M, H, J, L) dibaca **dari sheet itu sendiri**, bukan dari master, sehingga tidak bergantung pada kecocokan 395/470.
  - Hasil `prediksiUkp` dibandingkan dengan nilai cache N/O/P (serial → ISO; `TIDAK BISA` ↔ `tidak_bisa`; sel `e` `#VALUE!` ↔ `data_kurang`).
  - Laporan per kategori: `sama`, `beda` (daftar nomor baris), `data_kurang vs 190x/#VALUE!` (T16).
  - **Target:** `beda = 0`. Jumlah kategori ketiga harus sama dengan jumlah baris yang tanggal masukannya kosong atau berupa teks.
- **ANIMO SIP (580 baris):**
  - Dibaca dengan pembaca Animo dan dihitung dengan `rekapAnimo(…, 2027)`.
  - Dibandingkan dengan nilai cache tabel AA–AJ **dan** tabel kanan REKAP JUMLAH UKP.
  - BRIGPOL harus 63/62/92/127/66/29/59/3.
- **REKAP kiri, kolom UKP:** jumlah per pangkat per tahun 2027–2030 dari prediksi DATA UKP dibandingkan dengan cache COUNTIFS. RILL, DSP, dan PENSIUN diketik manual di Excel, jadi **tidak** dibandingkan.
- Exit code ≠ 0 bila ada beda. Hasilnya dicatat di laporan `/verifikasi`.
- Pembanding ini **wajib** di gerbang irisan 1 dan `/verifikasi` (K37).

#### 8.3 Skenario keamanan `x14_r5h34_sumda_animo_ukp_guard`

Berkas `security/scenarios/r5h34.js`, didaftarkan setelah baris 87 `security/index.js`. Suite menjadi **35/35**.
- **Peran** terisolasi (pola `r5h33.js`): `penuh` (R,C,U), `buat` (R,C), `ubah` (R,U), `baca` (R), `ekspor` (R,E), `eksporTanpaR` (E saja).
- **Akses:**
  - Anonim → 401 di semua endpoint baru.
  - Superadmin → 403 di semua endpoint baru, termasuk GET.
  - `buat`/`ubah`/`baca` → 403 untuk impor, contoh, dan PUT DSP; `baca` → 200 untuk GET.
  - `ekspor` → 200 untuk 4 modul; `baca` dan `eksporTanpaR` → 403.
  - Grant dicabut, grant kedaluwarsa, tanpa keanggotaan unit, role nonaktif, `must_change_password`, atau grant di unit lain → 403.
- **403 sebelum body dibaca:** berkas 6 MB dari `baca` → 403; dari `penuh` → 413 (pola R5H33 penyimpangan 5).
- **CSRF/Origin:** multipart impor dan PUT DSP tanpa CSRF atau dengan Origin asing → 403.
- **Berkas berbahaya** (helper `xlsx-uji.js`, sheet `ANIMO SIP`): zip terpotong, entri terenkripsi, zip bom dengan header jujur maupun berbohong (< 3 dtk), entity kustom, `&#x110000;`, relasi `../../etc`, sheet > 5.000 baris → masing-masing 400 `bukan_xlsx` atau 413.
- **Formula:** `=HYPERLINK("http://…","x")` di NAMA tersimpan sebagai teks, lalu ekspor `animo` memberi awalan `'`.
- **Tanpa kebocoran:** respons `/ukp` dan `/animo` tidak memuat `tanggalLahir`, `agama`, atau `statusPernikahan`. Rekap hanya berisi angka.
- **Ganti utuh tidak bisa dipicu tanpa hak:** pratinjau oleh `baca` → 403 tanpa angka. Jumlah baris `sdl_sumda_animo` tidak berubah setelah semua percobaan yang ditolak.
- **Uji mutasi** (manual, hasil dicatat):

  | Mutasi | Hasil yang diharapkan |
  |---|---|
  | (a) hapus `need(P.update)` di impor Animo | **hanya x14** merah |
  | (b) hapus `need(P.update)` di PUT DSP | **hanya x14** merah |
  | (c) hapus `need(m.hak)` di ekspor (`laporan.js:197`) | x14 merah (`eksporTanpaR`) **dan** x7. Rancangan awal "hanya x14" tidak berlaku karena route ekspor dipakai bersama |
  | (d) hapus aturan `tertahan` | verify r5h34 merah |
  | (e) BRIGPOL SMA 7 → 6 | verify r5h34 dan pembanding merah |
  | (f) `tambahTahunExcel` dijepit seperti `pensiunDariLahir` | kasus 29 Feb merah di verify; di pembanding merah bila dummy memuat baris itu |

#### 8.4 Regresi dan harness

- Jalankan: `npm test` (penjaga + uji 076), `npm run verify`, verify R5H27–R5H34, pembanding, `bash scripts/security-test-express.sh` (35/35; 21 skenario inti yang **tidak berubah** membuktikan login dan otorisasi tidak tersentuh), serta `npm run build` frontend.
- **Harness golden: tidak berubah.**
  - Tidak ada path `/subbagsumda/{personel,dashboard,laporan,animo,ukp}` di `harness/` (grep kosong). Yang terekam hanya `/subbagsumda/registry` (`harness/registry.js:159–169`).
  - Tidak ada permission baru, sehingga golden 127/128 tetap.
  - Golden tidak memuat jumlah migrasi.
  - **Tidak perlu rekam ulang.** Bila ternyata ada beda, rekam ulang tetap pekerjaan pemilik.

### 9. Urutan kerja per irisan, gerbang, dan risiko

| Irisan | Isi | Gerbang |
|---|---|---|
| 0 | Branch `feat/r5h34-sumda-animo-ukp`; tag `pre-r5h34`; catat T di `DEVIATIONS.md`; **ekstrak teks `<f>` kolom N/O/P (DATA UKP) dan AB–AI (ANIMO SIP)** dari berkas dummy ke catatan rilis | **K17 dikonfirmasi user**; K25–K44 disetujui |
| 1 | `ukp-aturan.js`, `animo-aturan.js` + pembanding | Pembanding: 0 beda (470 UKP, 8 angka BRIGPOL, UKP REKAP) |
| 2 | Migrasi 076 + MANIFEST + test; `animo-impor.js`/`animo.js` + ekstensi `cariJudul` | `npm test` hijau; verify r5h33 tetap hijau (bukti `cariJudul` tidak berubah); verify r5h34 §1–3 |
| 3 | `ukp.js`, DSP, dashboard, ekspor + hook `ambil`; API-CONTRACT § R5H34 | verify r5h34 penuh; r5h32 (14 modul) hijau |
| 4 | x14 + `xlsx-uji.js`; uji mutasi | security 35/35; mutasi tercatat |
| 5 | Frontend (wireframe dulu) | tsc/vite; screenshot 1440/390; persetujuan UI pemilik |
| 6 | Docs, `/review`, deploy | `/review` tanpa temuan terbuka |

**Runbook deploy:**
1. `pg_dump -Fc`.
2. Build image.
3. `--migrate` dengan image baru. Boleh **tanpa jeda**: 076 hanya tabel baru dan kode lama tidak terpengaruh (berbeda dengan R5H33 K43).
4. Ganti container.
5. `scripts/server-check.sh post`.
6. Smoke login akun Sumda dan satu akun unit lain.
7. Impor Animo produksi pertama oleh Kasubbag lewat pratinjau, dengan berkas asli (G6 R5H33).

**Risiko:**
1. **Tafsiran rumus (K17, K14, K38).** Mitigasi: teks `<f>` diekstrak, pembanding 470 baris + angka REKAP menjadi gerbang irisan 1, dan semua keanehan ditampilkan sebagai catatan di layar.
2. **Ganti utuh menghapus data kerja.** Mitigasi: pratinjau wajib menampilkan `hilang` beserta contoh NRP/nama, aturan `tertahan`, 400 bila tidak ada baris sah, transaksi atomik, dan audit hitungan.
3. **Korban login/otorisasi:** tidak ada tabel identitas, guard, permission, atau seed yang disentuh. Buktinya 21 skenario inti + smoke.
4. **Beban dashboard:** +2 SELECT dan hitungan JS atas ≤ ~1.100 baris. Diukur di gladi; bila > 100 ms, angka dashboard dipindah ke permintaan terpisah (perubahan aditif).
5. **Data master kurang lengkap** (TMT MDS/perwira kosong, dikbang ditulis bervariasi). Prediksi akan banyak berisi `data_kurang`/"selain itu". Mitigasi: keterangan dan dikbang yang dipakai ditampilkan per baris (K16), ringkasan `dataKurang` tampil di rekap.
6. **Ketergantungan R5H33 yang belum di-merge:** 076 mengandaikan kolom 075. Bila R5H33 berubah sebelum merge, lakukan rebase. 076 tidak menyentuh kolom 075 secara DDL, hanya membacanya di runtime.

### Keputusan baru yang butuh persetujuan pemilik (lanjutan K24)

| # | Hal | Usulan (rekomendasi) | Alasan / alternatif |
|---|---|---|---|
| **K17** | **Semantik baris rekap kiri, WAJIB dikonfirmasi user** | Baris `IPDA KE IPTU`: RILL dan DSP milik **IPTU**; UKP = IPDA dengan TMT berikutnya di tahun Y; PENSIUN = IPTU yang pensiun di tahun Y; `±Y = ±(Y−1) + UKP − PENSIUN`. **Pertanyaan tambahan:** apakah IPTU yang naik ke AKP pada tahun Y seharusnya juga **mengurangi** baris IPTU? Rumus Excel tidak menguranginya | Tafsiran dari bentuk rumus; data dummy tidak cukup untuk memastikan |
| K25 | Format ekspor | **CSV** lewat `/laporan/ekspor/:modul` yang sudah ada, bukan `.xlsx` (K20 dikoreksi, T4) | Satu jalur dengan audit, batas, dan penangkal formula yang sama; tombol Laporan yang ada langsung bisa dipakai. Alternatif: endpoint `.xlsx` sendiri (`buildXlsx`), yang lebih rapi untuk tabel rekap tetapi menambah route dan audit kedua |
| K26 | Ekstensi `MODUL_EKSPOR` | Hook opsional `ambil(c, f, ctx)`. Modul lama tidak berubah | Prediksi dan rekap tidak bisa dinyatakan sebagai satu SQL |
| K27 | `cariJudul` | Diberi parameter (`kolom`, `wajib`, `diabaikan`, `kolomMaks`) dengan nilai bawaan = perilaku R5H33. Judul di kanan blok riwayat diabaikan | Tanpa `kolomMaks`, judul ringkasan AA–AJ bisa memicu `kolom_ganda` (T1) |
| K28 | Isi riwayat dikum | Disimpan **apa adanya** (huruf besar, ≤ 40 karakter, ≤ 8 butir), **tidak** dinormalkan. Hanya `DIKUM AKHIR` yang dinormalkan (K10) | Riwayat tidak dipakai hitungan; menolak baris karena riwayat seperti "PAKET C" terlalu keras. Alternatif: normalkan semua, dengan nilai asing → galat |
| K29 | Galat di mode ganti utuh | NRP yang barisnya galat = **tertahan** (tidak dihapus, tidak diubah). Berkas tanpa baris sah → 400 `tidak_ada_baris_sah`. `harap` memuat `hilang` | Mencegah salah ketik satu sel menghapus data seseorang, atau berkas kosong mengosongkan daftar (T15) |
| K30 | TMT pangkat / dikum akhir kosong | Baris tetap disimpan; `keterangan='data_kurang'`; tidak masuk rekap (dihitung di `diLuar`) | Pilihan lain: galat baris (lebih ketat, tetapi data hilang dari daftar) |
| K31 | Di luar tabel aturan | BRIPDA/BRIPTU dan dikum BRIGPOL/BRIPKA di luar tabel → disimpan, `tanpa_aturan`, tampil sebagai catatan rekap | T14; Excel tidak menghitung mereka. Alternatif: batasi K11 ke BRIGPOL–AIPTU |
| K32 | Kolom pertama rekap animo | Kumulatif terhadap `dari`, persis Excel. Per orang ditampilkan `tahunMemenuhi` asli. BRIPKA tahun 2029+ dihitung (0), bukan `-` | Mengikuti rumus. Perlu konfirmasi makna "lulus 100% 21 Agustus 2026": apakah yang sudah memenuhi syarat ≤ 2026 tetap dihitung di 2027? |
| K33 | PENSIUN per tahun | Dihitung **setiap tahun** (K14e diganti) | Di Excel diketik manual hanya pada 2028/2030; sistem tidak punya alasan melewati tahun ganjil. Alternatif: tampilkan hanya tahun genap |
| K34 | Sumber PENSIUN | Lahir + 60 (K3), dengan catatan "n personel tanggal pensiunnya dikoreksi" | T10. Alternatif: memakai `tanggal_pensiun` (sama dengan Monitoring Pensiun, tetapi menyimpang dari K3) |
| K35 | Bentuk PUT DSP | `{items:[{pangkat,jumlah,version}]}` dengan versi per pangkat (0 = belum ada), menggantikan `version` tunggal. DSP belum diisi → `dsp:null` dan `selisih:null` | Tabel berkunci pangkat tidak punya satu versi bersama |
| K36 | Audit dan penghapusan Animo | Hanya satu event ringkasan per impor. Baris hilang dihapus fisik. Ekspor memakai `subbagsumda.laporan.export` (K21 dikoreksi) | Animo adalah salinan berkas, bukan data induk. Alternatif: event per baris + `deleted_at` (5.000 event per impor) |
| K37 | Pembanding Excel | Script murni terpisah dengan path berkas sebagai argumen, wajib di gerbang. `panduan/` **tidak** di-commit | T9. Alternatif: commit berkas dummy ke `apps/backend-express/verify/data/`, yang perlu kepastian bahwa isinya benar-benar dummy |
| K38 | Aritmetika tanggal | Mengikuti teks `<f>` asli. Bila `DATE(YEAR+n,…)`, dipakai **limpahan** (29 Feb → 1 Mar → pembulatan 1 Jul) | K2 "persis Excel"; berbeda dengan K32 R5H33 (jepit 28 Feb) yang berlaku untuk pensiun (T8) |
| K39 | Tanggal masukan kosong | `data_kurang`, bukan meniru tanggal 190x Excel | T16; meniru Excel akan menghasilkan prediksi palsu |
| K40 | Angka dashboard | `ukpTahunDepan` = perwira `ok` dengan tahun berikutnya = tahun depan. `animoTahunDepan` = kolom pertama rekap (kumulatif) | Satu sumber hitungan dengan halaman rekap |
| K41 | Halaman impor Animo | Komponen baru `SumdaAnimoImporR5H34.tsx`. `SumdaPersonelImporR5H33.tsx` **tidak** digeneralisasi di rilis ini | Komponen R5H33 masih punya perubahan yang belum di-commit dan belum lolos persetujuan UI. Penggabungan dilakukan setelah keduanya stabil |
| K42 | Kunci NRP Animo | `VARCHAR(64)`, unik pada `lower(btrim(nrp))`, sama dengan master | Rancangan awal `VARCHAR(30)` tidak cocok dengan master |
| K43 | Kode DSP | `IPTU, AKP, KOMPOL, AKBP, KOMBES` (kode rank master); label dari `short_name` | T7 |
| K44 | K14 ditambah (f) | AKP dengan S2 STIK/S3 dan AKP dengan PTIK/S1 STIK/… sama-sama 13/5. Dipertahankan dan ditanyakan | T17 |

## Hasil implementasi

Branch `feat/r5h34-sumda-animo-ukp` dari `main` (5d91510, tag `pre-r5h34`). Commit per irisan:

| Irisan | Commit | Isi |
|---|---|---|
| 1 | `d82837f` | `ukp-aturan.js`, `animo-aturan.js` (murni), pembaca `bacaAnimo` di `animo-impor.js`, `cariJudul` berparameter, pembanding Excel |
| 2 | `df69554` | `db/migrations/077_sumda_animo_ukp.sql` + MANIFEST + uji penjaga (`npm test` 29/29) |
| 3 | `9be6080` | Router `animo.js` (daftar, rekap, impor), `ukp.js` (daftar, rekap, PUT DSP), mount `app.js`, capabilities, dashboard, ekspor 4 modul (hook `ambil`, `header` boleh fungsi) |
| 3 | `066d401` | `verify/r5h34-sumda-animo-ukp.js`; `verify/r5h32…` 10 → 14 modul dan header fungsi |
| 4 | `faef30d` | Skenario keamanan x14 + helper `security/xlsx-uji.js` |
| 5 | `b1bc190` | Frontend halaman Prediksi & Rekap UKP (arah **A** "register persis Excel", dipilih pemilik 2026-12-04) + dialog Ubah DSP. Halaman Animo, impor Animo, modul Laporan, dan kartu dashboard menunggu persetujuan UI halaman UKP (DESIGN-BRIEF langkah 2–4) |
| 5 | `ff5bd0d` | Rapikan rekap UKP dan dialog DSP setelah tinjau screenshot 1440/390 (dialog tidak lagi mewarisi `min-width` tabel); pemilik menyetujui tampilan 2026-12-05 |
| 5 | `d2baec6` | Halaman Animo SIP: Daftar bintara, Rekap animo (baris TOTAL), Impor Excel tiga langkah dengan daftar "akan dihapus" dan centang persetujuan sebelum tombol hapus aktif (K41); `unduhCsv` dipindah ke `SumdaBersama` |
| 5 | `e6967d6` | 4 modul ekspor di Laporan Sumda, kartu dashboard UKP/Animo tahun depan (K23) |

**Gerbang yang sudah lulus:** pembanding Excel K37 (DATA UKP 486/486 baris; rekap UKP 2027–2030 20/20 sel; animo
BRIGPOL 63/62/92/127/66/29/59/3, BRIPKA 67/2, AIPDA 6, AIPTU 4 — sama dengan cache rumus); `npm test` 29/29; 44 cek murni
bagian 0–1 verify R5H34; `node --check` semua berkas yang berubah; `import('./src/app.js')` bersih.

**/verifikasi 2026-12-05:** `--migrate` 077 di stack lokal; verify R5H34 102 OK; regresi R5H27 105, R5H28 65, R5H29 74,
R5H30 117, R5H31 104, R5H32 143 (14 modul), R5H33 91, R5H36 90 OK tanpa galat; suite keamanan **36/36** (x14 lulus); `tsc`
dan `vite build` bersih. `npm run verify` (paritas kripto/gojson/email) gagal karena masih memanggil Go yang sudah pensiun,
tidak terkait R5H34. Harness tidak dijalankan (butuh `seed-docs`; tidak ada permission baru).

**Uji browser (Edge, 1440 dan 390, akun kasubbagsumda):** impor berkas dummy 580 baris lewat UI → rekap animo sama dengan
Excel; dua baris `UJI-ANIMO-*` yang disisipkan langsung ke DB muncul di "akan dihapus", tombol hapus baru aktif setelah
dicentang, simpan → `2 dihapus; 580 sama`. Data animo lokal sekarang berisi 580 baris berkas dummy.

### Menyimpang dari rencana

- **K45 (pemilik 2026-12-04): riwayat dikum ≤ 16 kolom, bukan 8.** Berkas dummy memuat dua baris dengan 9 jenjang
  (baris 331, 369: riwayat berulang seperti `SMK/STM` ×6). Dengan batas 8 keduanya galat dan rekap BRIGPOL selisih 1
  dari Excel di 2030 dan 2033. CHECK migrasi 077 ikut `cardinality ≤ 16`; contoh `.xlsx` dan petunjuk menyebut 16.
- **Nomor migrasi 077** (rencana 076), karena R5H36 masuk lebih dulu. R5H15 → 078.
- **Branch dari `main`**, bukan dari ujung R5H33 (R5H33 sudah di-merge lewat PR #12).
- **BRIPKA D3/S1/S2 n = 0** dihitung seperti BRIGPOL (tahun TMT + 1, atau tahun TMT bila 1 Januari), mengikuti teks rumus
  `≤ 1/1/Y`; rencana menyebutnya "langsung". Hasil 2027–2028 sama dengan Excel.
- **Ekspor rekap:** `MODUL_EKSPOR[...].header` boleh berupa fungsi `(f, ctx)` supaya kolom tahun mengikuti `dari`
  (selain hook `ambil` K26). `verify/r5h32` disesuaikan.
- **PUT DSP:** hak C dan U diperiksa lewat middleware **sebelum** `rawBody` (rencana hanya menyebut "sebelum body"); insert
  serentak pada pangkat yang belum ada → 23505 PK → 409 `version_conflict`.
- **Verify R5H34** menyalin seluruh isi `sdl_sumda_animo`/`sdl_sumda_dsp` di awal dan mengembalikannya di akhir (impor
  ganti utuh akan menghapus data latihan), dan memakai pemicu sementara untuk uji atomik (dilewati bila tidak ada hak DDL).
- **Ukuran halaman** `/animo` dan `/ukp` menerima `5` selain 10/50/100 (rencana: {10,50,100}), supaya sama dengan Pager bersama.
- **Teks catatan rekap animo** untuk BRIPKA D3/S1/S2 diganti dari "langsung" menjadi "+ 0 tahun" supaya sama dengan
  perhitungan di atas (ditemukan saat tinjau halaman Animo).
- **Hasil /review 2026-12-05 (diperbaiki sebelum PR):**
  - **D1:** POST `/animo/impor` dan `/personel/impor` (R5H33) kini menuntut `personel.read` selain C+U, karena pratinjau
    memperlihatkan data tersimpan. `canImport`/`canImportAnimo` = R∧C∧U. Rencana hanya menyebut C+U.
  - **D2:** `harap` impor Animo mendapat segmen keenam `jejak` (16 hex SHA-256 `id:version` baris hilang/berubah), supaya
    simpan tidak bisa menghapus NRP yang tidak tampil di pratinjau walau jumlahnya sama.
  - **D3:** kontrak diluruskan: kunci body asing tingkat atas PUT DSP → `invalid_body` (kode sudah begitu); verify ditambah.
- **Kasus multipart Origin asing** di x14 tidak ada: helper `upload()` suite belum bisa mengirim Origin palsu; Origin asing
  diuji pada PUT DSP, multipart diuji tanpa CSRF (pola x13).
