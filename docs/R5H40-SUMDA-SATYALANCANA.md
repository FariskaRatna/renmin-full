# R5H40 — Subbagsumda: Satyalancana Pengabdian (calon, register penerimaan, rekap)

Status: **implementasi selesai 2026-12-07, belum di-push.** Menunggu `/verifikasi` dan `/review`, lalu golden 127/128 oleh pemilik. Rincian di § 10. K1–K9 diputuskan pemilik; K10–K14 dan R1–R12 disetujui pemilik 2026-12-07 ("oke kerjakan ya").
Branch `feat/r5h40-sumda-satyalancana` (ditumpuk di atas `feat/r5h39-sumda-kgb`, tag `pre-r5h40`). Khusus Express (satu-satunya backend sejak R6A). Nomor yang dipesan:
- migrasi **083** (078 = R5H37, 079 = R5H15, 080/082 = R5H38, 081 = R5H39);
- skenario keamanan **x19**;
- DEVIATIONS **C20**.

Usulan branch: `feat/r5h40-sumda-satyalancana`, **ditumpuk di atas `feat/r5h39-sumda-kgb`**. R5H39 belum di-merge, dan keduanya
menyentuh berkas yang sama (`ekspor.js`, `laporan.js`, dashboard, `SumdaNav`). Branch R5H39 sudah memuat `main` + R5H38. Diputuskan di `/rencana`.

Sumber:
- `panduan/DATABASE KGB, SL, UKP - DUMMY.xlsx`, sheet `DATA KGB DAN SL` (2.972 baris). Kolom yang dipakai:
  - `TMT PKT PERTAMA`, `TMT MDS`;
  - `TANDA KEHORMATAN`;
  - `SL 8`, `SL 16`, `SL 24`, `SL 25`, `SL 32`;
  - `LAMA DINAS` (`=DATEDIF(TMT PKT PERTAMA, TODAY(), "Y")`).

  Semua kolom ini sudah tersimpan di Master Personel sejak R5H33 (migrasi 075).
- `panduan/notulen.txt`:
  - "ada fitur satya lencana -> 8 tahun dari masa dinas (TMT pangkat pertama)";
  - "fase dinas turun (kalua misalkan dia udah kuliah duluan sebelum masuk polri dipotong 3 tahun -> misalkan dia masuk
    1 januari 2026 maka TMT nya di tanggal 1 janu 2023)".
- Tidak ada mockup Satyalancana.

## Kebutuhan (kata pemilik)

- Notulen: "ada fitur satya lencana -> 8 tahun dari masa dinas (TMT pangkat pertama)" dan "fase dinas turun … dipotong 3 tahun".
- `MOHON DIBACA TERLEBIH DAHULU.txt`: "(DATABASE KGB, SL, UKP - DUMMY) DIBUAT TAMPILAN SEPERTI INI KEMUDIAN BISA DIPELAJARI SHEET
  YANG ADA DI DALAMNYA TERKAIT DENGAN RUMUS-RUMUS YANG ADA".
- Urutan (pemilik, 2026-12-07): "kita kerjakan satyalancana dulu", sebelum Absen.
- Jawaban pertanyaan 1–5 (2026-12-07): "1. setuju, 2. setuju, 3. setuju, 4. setuju, 5. setuju".

## Kondisi sekarang (hasil analisis berkas dummy dan kode)

| # | Temuan | Akibat |
|---|---|---|
| A1 | Kolom `sl_8`, `sl_16`, `sl_24`, `sl_25`, `sl_32` sudah ada di `sdl_sumda_personel` (075). CHECK: `''`, `Ada`, atau `Sudah`. Dummy: SL 8 `ADA` 475, SL 16 171, SL 24 66, SL 25 `ADA` 21 + `SUDAH` 10, SL 32 4 | Status "sudah menerima" sudah tersedia, tanpa impor baru |
| A2 | `TANDA KEHORMATAN` adalah teks bebas satu nilai per baris: Satyalancana Pengabdian 8 (350), 16 (122), 24 (41), 32 (2), atau Bintang Bhayangkara Nararya (29) | Hanya ditampilkan, tidak dipakai menghitung |
| A3 | Dihitung dari LAMA DINAS di dummy, banyak yang sudah cukup tapi kolom SL-nya kosong: ≥ 8 tahun tanpa SL 8 = 1.097; ≥ 16 tanpa SL 16 = 336; ≥ 24 tanpa SL 24 = 138; ≥ 32 tanpa SL 32 = 24 | Calon pertama kemungkinan besar banyak yang **tertunggak** dari tahun-tahun lalu |
| A4 | `TMT MDS` terisi di 255 baris, sering 1–3 tahun lebih awal dari TMT pangkat pertama (mis. 07/03/2017 → 07/03/2014) | Inilah "fase dinas turun": dasar hitung memakai TMT MDS bila terisi (K2) |
| A5 | TMT pangkat pertama disimpan di kolom lama `tmt_dinas` (R5H33 K24, nama kolom sengaja tidak diganti); 12 baris dummy kosong | Personel tanpa dasar hitung masuk kelompok "belum ada TMT" |
| A6 | Pangkat pertama: Bripda 2.787, Ipda 114, Bharada 42, CAPEG (PNS) 14 | PNS dikecualikan (K9) |
| A7 | Kolom SL di Master bisa diubah lewat formulir Master Personel (`personel.update`) dan impor R5H33 | Register ini **menambah** catatan Kep; Master tetap sumber "sudah menerima" (K5) |

## Keputusan

| # | Hal | Keputusan | Sumber |
|---|---|---|---|
| K1 | Isi modul | Satu menu **Satyalancana** (Administrasi SDM) dengan tab **Calon**, **Register penerimaan**, dan **Rekap**. Tidak ada impor baru | Pemilik (Q3, Q4) |
| K2 | Dasar hitung masa dinas | **TMT MDS** bila terisi, selain itu **TMT pangkat pertama** (`COALESCE(tmt_mds, tmt_dinas)`). Fase dinas turun cukup dicatat dengan mengisi TMT MDS lebih awal; tanpa centang khusus | Pemilik (Q1) |
| K3 | Jenis | Satyalancana Pengabdian **8, 16, 24, 32 tahun**. SL 25 dan Bintang Bhayangkara Nararya **tidak dihitung otomatis**; kolomnya tetap tampil apa adanya | Pemilik (Q2) |
| K4 | Arti kolom SL | Kosong = belum menerima; `Ada` atau `Sudah` = sudah menerima | Pemilik (Q2) |
| K5 | Patokan | Penganugerahan dihitung per **1 Juli** (Hari Bhayangkara) tahun T. Calon jenis N tahun T: dasar + N tahun ≤ 1 Juli T, kolom `sl_N` kosong, dan tidak ada catatan aktif (personel, N) di register | Pemilik (Q3) |
| K6 | Siapa yang dihitung | Personel **Polri**, status **Aktif**, belum diarsip | Pemilik (Q5) |
| K7 | Catat penerimaan | Isian: personel, jenis, nomor Kep, tanggal Kep, keterangan. Menyimpan **sekaligus** mengisi `sl_N = 'Ada'` di Master **dalam transaksi yang sama**, sehingga personel itu hilang dari Calon. Tanpa alur usulan (diusulkan → diterima/ditolak) | Pemilik (Q3) |
| K8 | Hak akses | Permission baru `subbagsumda.sl.read` dan `subbagsumda.sl.manage`. Operator, staf, dan Kasubbag Sumda mendapat keduanya; Kabagrenmin hanya `read`. Karena tidak ada impor (K1), permission `impor` **tidak dibuat** | Pemilik (Q4) |
| K9 | Di luar perhitungan | PNS tidak ikut (Satyalancana Karya Satya 10/20/30 aturannya berbeda). Syarat lain (bebas hukuman disiplin, dsb.) tidak dicek sistem; petugas yang menilai | Pemilik (Q5) |
| K10 | Kategori calon | **Baru**: pertama kali memenuhi syarat pada 1 Juli T (dasar + N > 1 Juli T−1). **Tertunggak**: sudah memenuhi syarat di tahun sebelumnya. Satu baris per (personel, jenis), jadi orang yang belum punya SL 8 dan SL 16 muncul dua kali | Usulan, disetujui pemilik 2026-12-07 |
| K11 | Penjaga data fiktif (pelajaran review R5H39 D1) | POST ditolak bila dasar hitung ada dan dasar + N tahun > 1 Juli tahun tanggal Kep → 400 `belum_memenuhi`. Tanpa dasar hitung → boleh (data lama). Jenis selain 8/16/24/32 → 400 | Usulan, disetujui pemilik 2026-12-07 |
| K12 | Keunikan, koreksi, arsip | Satu catatan aktif per (personel, jenis) → 409 `duplicate_sl`. Koreksi (PATCH, ber-`version`) hanya untuk nomor/tanggal Kep dan keterangan. Arsip **tidak** mengosongkan `sl_N` di Master; dialog arsip mengingatkan petugas (pola R5H39 K11) | Usulan, disetujui pemilik 2026-12-07 |
| K13 | Rekap | Jumlah penerimaan per jenis per **tahun tanggal Kep** (tahun lalu, tahun ini, tahun depan; pola R5H39 K12), jumlah calon per jenis untuk tahun T, dan jumlah personel yang `sl_N`-nya terisi di Master tanpa catatan register ("tanpa catatan Kep") | Usulan, disetujui pemilik 2026-12-07 |
| K14 | Ekspor dan dashboard | Laporan: ekspor CSV `satyalancana` (register) dan `satyalancana-calon` (butuh `laporan.export` **dan** `sl.read`; netralisasi formula seperti modul lain). Dashboard SDM: kartu "Calon Satyalancana T" (baru + tertunggak) | Usulan, disetujui pemilik 2026-12-07 |

## Alur

```
Master Personel (tmt_mds / tmt_dinas, sl_8 … sl_32)
        │  dihitung saat dibaca, patokan 1 Juli T (K2, K5, K6)
        ▼
Tab Calon ── tahun T, jenis, kategori (baru/tertunggak), bagian, q
        │  "Catat penerimaan" (sl.manage)
        ▼
POST /satyalancana ── satu transaksi:
        INSERT register (snapshot nama, NRP, pangkat, bagian)
        UPDATE personel SET sl_N='Ada', version+1 WHERE sl_N=''   (K7)
        audit subbagsumda.satyalancana.create + subbagsumda.personel.update {fields:['slN']}
        ▼
Tab Register ── koreksi Kep (PATCH) / arsip (DELETE, Master tidak dibalik)
Tab Rekap ── per jenis × tahun Kep, calon T, tanpa catatan Kep
Laporan ── ekspor satyalancana, satyalancana-calon
```

Calon dihitung di SQL saat dibaca, tidak disimpan. Tanggal "hari ini" memakai WIB, seperti Jadwal KGB.

## Backend yang melayani

Express (`apps/backend-express`), modul `src/modules/subbagsumda/`: berkas baru `satyalancana.js` (calon, register, rekap). Modul ini
memakai ulang `umum.js` (`permit`, `cariNomorSql`, `idParam`, `teks`) dan `csv.js`. Router dipasang di `src/app.js` di bawah
guard `operational` yang sudah ada. `infra/Caddyfile:30–32` meneruskan seluruh `/api/*` ke `api-express` sejak R6A, jadi
Caddyfile tidak berubah. Frontend: halaman baru `SumdaSatyalancanaR5H40.tsx` dan entri `SumdaNav`.

## Endpoint baru / berubah

Semua di bawah `/api/v1/subbagsumda`, guard `AuthorizeOperational` (CSRF untuk non-GET, bukan Superadmin, bukan
`must_change_password`). Hak diperiksa **sebelum** body dibaca.

| Metode | Jalur | Hak | Isi |
|---|---|---|---|
| GET | `/satyalancana/capabilities` | — | `{canRead, canManage, canExport, jenis:[8,16,24,32], patokan:'07-01'}` |
| GET | `/satyalancana/calon` | `sl.read` | `tahun` (bawaan tahun ini WIB), `jenis`, `kategori` (`baru`\|`tertunggak`), `bagian`, `pangkat`, `q`, halaman. Item: personel (`id, nrp, nip, nama, pangkat, bagian`), `jenis`, `dasar` (`tmt_mds`\|`tmt_pangkat_pertama`), `tanggalDasar`, `tanggalMemenuhi`, `kategori`, `masaDinasTahun`. Plus `ringkas` (per jenis × kategori, dan `belumAdaTmt`) |
| GET | `/satyalancana` | `sl.read` | Register: `tahun` (tahun Kep), `jenis`, `bagian`, `q` (nama/NRP/NIP/nomor Kep), halaman |
| GET | `/satyalancana/:id` | `sl.read` | Detail + riwayat (nama field saja) |
| POST | `/satyalancana` | `sl.manage` | K7, K11, K12. 400 `bukan_polri` / `belum_memenuhi` / `invalid_input`; 409 `duplicate_sl` / `personel_terarsip` |
| PATCH | `/satyalancana/:id` | `sl.manage` | Koreksi Kep (ber-`version`); 409 `version_conflict` |
| DELETE | `/satyalancana/:id?version=` | `sl.manage` | Arsip (soft delete); Master tidak dibalik |
| GET | `/satyalancana/rekap` | `sl.read` | K13 |
| GET | `/laporan/ekspor/satyalancana`, `/laporan/ekspor/satyalancana-calon` | `laporan.export` + `sl.read` | K14; `laporan/capabilities` menampilkan modul baru |
| GET | `/dashboard` | (ada) | **Aditif:** `totals.slCalon` (`null` tanpa `sl.read`) |

Endpoint lama tidak berubah bentuk; hanya kunci aditif di dashboard dan modul ekspor. Semua dicatat di `apps/backend-express/docs/API-CONTRACT.md` § R5H40.

## Migrasi `083_sumda_satyalancana.sql`

- Tabel `sdl_sumda_satyalancana`:
  - `id`, `personel_id` (FK);
  - `jenis SMALLINT` CHECK ∈ {8, 16, 24, 32};
  - snapshot `nama`, `nrp`, `nip`, `pangkat`, `bagian`;
  - `kep_nomor`, `kep_tanggal` (CHECK rentang tanggal), `keterangan`;
  - `version`, `created_by/at`, `updated_by/at`, `deleted_at`.

  Indeks unik parsial `(personel_id, jenis) WHERE deleted_at IS NULL`, plus indeks untuk tahun Kep dan pencarian.
- Tabel `sdl_sumda_satyalancana_riwayat`: peristiwa dan daftar nama field, tanpa nilai (pola R5H39).
- Permission `subbagsumda.sl.read` dan `subbagsumda.sl.manage`, dengan seed role seperti K8.
- Baris baru di `MANIFEST` (`src/migrations/index.js`); penjaga `npm test`.
- **Tidak** mengubah kolom Master: `sl_8` … `sl_32` dipakai apa adanya.
- **Deploy butuh centang "Izinkan migrasi".**

## Otorisasi

- **Bukan Engine A atau B.** Mengikuti pola Subbagsumda: `permit(pool)` + `PERMIT_SQL` di `umum.js` mencocokkan `subbagsumda.sl.*`
  lewat role aktif dan keanggotaan unit Subbagsumda **di SQL**. Satu unit pemilik, tanpa scope `own`/`assigned` dan tanpa
  klasifikasi; pemegang `read` melihat semua catatan dan calon.
- **Mengisi `sl_N` di Master lewat K7 cukup `sl.manage`**, tidak butuh `personel.update` (pola R5H39 K2). Hanya `sl_N` jenis itu
  (bila masih kosong) dan `version` yang boleh disentuh.
- **Data sensitif:** tidak ada gaji. Tanggal lahir tidak dipakai. Nomor Kep dan keterangan tidak masuk audit; audit hanya
  nama field, jenis, dan version.
- **Dampak golden:** permission baru mengubah daftar permission/role → harness golden perlu **direkam ulang oleh pemilik**
  (`seed-docs`).

## Rencana uji

- **Verify `apps/backend-express/verify/r5h40-sumda-satyalancana.js`:**
  - **Calon:**
    - dasar TMT MDS mengalahkan TMT pangkat pertama;
    - batas tepat 1 Juli (sehari sebelum/sesudah);
    - baru vs tertunggak;
    - SL `Ada`/`Sudah` tidak muncul; satu orang dua jenis = dua baris;
    - PNS, Tidak aktif, terarsip, dan tanpa TMT tidak muncul (tanpa TMT masuk `belumAdaTmt`);
    - saringan tahun/jenis/bagian/q.
  - **Catat:** Master `sl_N = 'Ada'` + version naik; hilang dari calon; 409 duplikat; 400 `belum_memenuhi` / `bukan_polri`;
    `sl_N` yang sudah terisi tidak ditimpa.
  - **Koreksi dan arsip:** version; arsip tidak membalik Master; boleh dicatat lagi sesudah arsip.
  - **Rekap:** per tahun Kep; calon; "tanpa catatan Kep".
  - **Ekspor dan dashboard:** header CSV, netralisasi formula, `slCalon`.
  - Audit dan riwayat tanpa nomor Kep dan tanpa keterangan.
- **Regresi:** r5h27/28/32/33/37/39 (personel, dashboard, laporan) dan r6c.
- **Skenario keamanan x19:**
  - matriks hak (tanpa hak, `read` saja, `manage` tanpa `read`, user luar unit, user tanpa unit, anon, Superadmin);
  - CSRF untuk POST/PATCH/DELETE;
  - id bukan UUID → 404;
  - kunci body asing → 400;
  - versi basi;
  - teks berkarakter kendali/bidi/NUL → 400;
  - `sl.manage` tidak bisa mengubah kolom Master lain;
  - ekspor butuh kedua hak.
- **Harness golden:** daftar permission/role berubah (rekam ulang oleh pemilik).
- **Browser (Edge 1440/390):** tiga tab, formulir catat dari baris calon, dialog arsip, kartu dashboard.

## Di luar cakupan

- **Satyalancana Karya Satya untuk PNS** (10/20/30 tahun).
- **SL 25 dan Bintang Bhayangkara Nararya:** tidak dihitung, hanya ditampilkan.
- **Alur usulan** (diusulkan → diterima/ditolak), pengiriman usulan ke Mabes, dan surat usulan.
- **Pemeriksaan syarat selain masa dinas** (hukuman disiplin, dsb.).
- **Impor Excel baru:** kolom SL tetap diisi lewat impor Master Personel R5H33 atau formulir.
- **Mengubah teks `tanda_kehormatan`** secara otomatis.
- **Notifikasi atau pengingat.**
- **Absen / Gabungan Absen:** rilis berikutnya; keputusan pemilik 2026-12-07 sudah dicatat.

## Temuan dan pertanyaan terbuka

| # | Hal | Usulan |
|---|---|---|
| T1 | K10–K14 adalah rincian yang saya usulkan sendiri (belum ditanyakan satu per satu) | Disodorkan di ringkasan `/rencana` untuk persetujuan |
| T2 | `Sudah` di SL 25 (10 baris) tidak jelas bedanya dengan `Ada` | Tidak berpengaruh, karena SL 25 tidak dihitung (K3) |
| T3 | Dummy memakai satu NRP berulang (pelajaran R5H33) | Verify membuat personel uji sendiri dengan awalan `9927` + kode rilis (R5H37) |

## Rencana Implementasi

> Disusun 2026-12-07 (`/rencana`, subagent `planner`) dari checkout `feat/r5h39-sumda-kgb` (03744c3, sudah memuat `main` dan
> R5H38). Branch kerja: `feat/r5h40-sumda-satyalancana`, ditumpuk di atasnya. Nomor yang dipakai: migrasi **083**, skenario
> **x19**, DEVIATIONS **C20**.
>
> Keputusan pemilik K1–K9 sudah final. K10–K14 dan R1–R12 di §9 **disetujui pemilik 2026-12-07**.

### 0. Temuan dari membaca kode (T4–T15; T1–T3 ada di atas)

| # | Temuan | Bukti | Akibat |
|---|---|---|---|
| T4 | Nomor 083 benar: folder berisi 078, 080, 081, 082, dan 079 dicadangkan untuk R5H15. `load()` menuntut isi folder sama persis dengan `MANIFEST` | `src/migrations/index.js:124–130, 154–160` | Baris `'sql/083_sumda_satyalancana.sql'` ditaruh setelah 082 |
| T5 | `safety.js` menolak substring `UPDATE ` di seluruh migrasi. Ini mencakup `ON UPDATE` di FK dan kata "update" di deskripsi permission | `safety.js:113, 159–169` | Deskripsi permission tidak boleh memuat kata "update". `safety.js` tidak diubah |
| T6 | Grant di migrasi hanya berlaku untuk role yang sudah ada. Database baru mendapat grant dari `ROLES` di seed | `081_sumda_kgb.sql:68–85`; `src/cli/seed-bagrenmin.js:61–63, 67` | Seed wajib ikut diubah |
| T7 | `jenis` di Master boleh NULL. KGB memakai fallback `p.jenis ?? (p.nip ? 'PNS' : 'Polri')` | `068:13, :32`; `kgb.js:404` | Perlu keputusan **R1** |
| T8 | `tmt_dinas` tidak punya CHECK rentang. `tmt_mds` punya (1940–2100) | `068:17`; `075:16` | Tanggal dasar di masa depan tidak akan pernah menjadi calon |
| T9 | `tambahTahun` di `kgb-aturan.js:42` hanya menambah angka tahun, sehingga 29 Feb bisa menjadi tanggal yang tidak ada | `kgb-aturan.js:42–46` | Tanggal SL dihitung di SQL, bukan di JS |
| T10 | `laporan/capabilities` memetakan hak modul lewat `hakModul`. Tiga verify menghitung tepat 16 modul ekspor | `laporan.js:171–175`; `verify/r5h32…:307`, `r5h34…:357`, `r5h39…:366` | Tambah hak SL. Ketiga hitungan diubah dari 16 → **18** |
| T11 | Ekspor hanya menerima filter berupa enum atau `'tahun'` | `laporan.js:200–212` | Bila `tahun` kosong, `satyalancana-calon` memakai tahun berjalan dari SQL `HARI_INI` |
| T12 | R5H32 K41 melarang teks bebas di CSV. KGB mendapat pengecualian R7 | `ekspor.js:19–22, 238` | Perlu keputusan **R6** |
| T13 | Formulir dan impor Master bisa mengosongkan lagi kolom `sl_N` | `personel.js:163`; `personel-normalisasi.js:252` | Calon tetap disaring oleh register. Rekap menampilkan selisihnya (**R9**) |
| T14 | Angka di dashboard dihitung per hak lewat `can()` dan bernilai `null` bila pemanggil tidak punya hak | `personel.js:552–555` | `slCalon` mengikuti pola yang sama |
| T15 | Golden 127/128 varian superadmin memuat daftar permission dan role | `harness/registry.js:355–359` | Hanya dua golden itu yang berubah |

### 1. Backend yang diubah

- **Hanya Express.**
- `infra/Caddyfile:25–32` meneruskan seluruh `/api/*` ke `api-express:8080` sejak R6A, dan Caddyfile tidak berubah.
- Go sudah pensiun dan tidak boleh berjalan di atas DB ini.
- Router baru dipasang di `src/app.js` setelah baris 153: `v1.use('/subbagsumda/satyalancana', operational, createSumdaSatyalancanaRouter({ pool }))`.

### 2. Dampak kontrak API

**Endpoint baru** (Express saja, prefix `/api/v1/subbagsumda/satyalancana`). Aturan umum:
- `capabilities`, `calon`, dan `rekap` didaftarkan sebelum `/:id`.
- `need()` dipanggil sebelum body atau query dibaca.
- Kunci asing → 400.

| Metode | Jalur | Hak | Respons / galat |
|---|---|---|---|
| GET | `/capabilities` | — | `{canRead, canManage, canExport, jenis:[8,16,24,32], patokan:'07-01', tahunIni}` |
| GET | `/calon?tahun=&jenis=&kategori=&bagian=&pangkat=&q=&page=&size=` | R | `{tahun, ringkas:{<jenis>:{baru,tertunggak}, belumAdaTmt}, items:[{personel:{id,nrp,nip,nama,pangkat,pangkatLabel,bagian,version}, jenis, dasar, tanggalDasar, tanggalMemenuhi, kategori, masaDinasTahun, tandaKehormatan}], total, page, size}` |
| GET | `/` | R | Register. Query: `tahun` (tahun Kep), `jenis`, `bagian`, `q`, `page`, `size` |
| GET | `/:id` | R | `{item, personel:{slN, version}, riwayat[≤200], riwayatTerpotong}` |
| POST | `/` | M | Body `{personelId, jenis, kepNomor, kepTanggal, keterangan}` → 201 `{item, master}`. Galat: 400 `invalid_body`/`invalid_input`/`bukan_polri`/`belum_memenuhi`; 404 `not_found`; 409 `duplicate_sl`/`personel_terarsip` |
| PATCH | `/:id` | M | Body `{kepNomor, kepTanggal, keterangan, version}` → 200. Galat: 409 `version_conflict`; 400 `belum_memenuhi` |
| DELETE | `/:id?version=` | M | 204 (arsip). `sl_N` di Master tidak dibalik |
| GET | `/rekap?tahun=` | R | `{tahun:[t−1,t,t+1], perJenis, total, calon, tanpaCatatanKep, registerTanpaMaster}` |

**Endpoint lama yang berubah.** Semuanya aditif:
- **Dashboard Sumda:** tambah `totals.slCalon`, bernilai `null` bila pemanggil tidak punya `sl.read`.
- **`laporan/capabilities`:** jumlah modul 16 → 18.
- **`laporan/ekspor/:modul`:** dua modul baru.
- **`/admin/permissions` dan `/admin/roles`:** isinya bertambah 2 permission dan 7 grant.
- **`PATCH /personel/:id` dan impor Master:** tidak berubah.

**Dokumentasi:**
- `API-CONTRACT.md`: tambah § R5H40 dengan paragraf Rollback, plus penanda `+R5H40` di § R5H27 dan § R5H32.
- `DEVIATIONS.md`: tambah C20 (T4–T15), ditulis sebelum kode.

### 3. Rollback (image Express sebelum R5H40 di atas skema 083)

**Aman.** `verify()` (`index.js:236–247`) hanya memeriksa entri `MANIFEST` milik image yang sedang berjalan.

Yang terjadi selama rollback:
- `/satyalancana*` → 404. Data register tetap tersimpan.
- Kartu dashboard tidak tampil, karena frontend memeriksa `typeof === 'number'`.
- Dua modul ekspor hilang dari Laporan.
- Permission baru tetap tercantum, tapi tanpa endpoint.
- Nilai `sl_N='Ada'` yang sudah ditulis tetap sah (CHECK 075).

Catatan:
- Tidak ada migrasi balik, dan DROP tabel tidak dianjurkan.
- Frontend dikembalikan bersama image.
- Karena branch ini ditumpuk, target rollback adalah image R5H39. Bila R5H39 belum pernah di-deploy, deploy ini sekaligus menerapkan 081 dan 083.

### 4. Migrasi `db/migrations/083_sumda_satyalancana.sql`

Isinya hanya `CREATE TABLE`/`INDEX`, permission, dan grant (pola 081). **Master Personel tidak diubah.**

- **`sdl_sumda_satyalancana`**:
  - `id UUID PK`;
  - `personel_id` → `sdl_sumda_personel` dengan `ON DELETE RESTRICT`;
  - `jenis SMALLINT CHECK IN (8,16,24,32)`;
  - snapshot nama/nrp/nip/pangkat/bagian;
  - `kep_nomor VARCHAR(100)`, wajib terisi 1–100 karakter;
  - `kep_tanggal DATE`, antara 1960 dan 2100;
  - `keterangan VARCHAR(200)`;
  - `version`, `created_by`/`updated_by`, `created_at`/`updated_at`, `deleted_at`.
- **Indeks:**
  - `UNIQUE (personel_id, jenis) WHERE deleted_at IS NULL` (K12);
  - `(kep_tanggal DESC) WHERE deleted_at IS NULL`.
- **`sdl_sumda_satyalancana_riwayat`**: `peristiwa` ∈ catat/koreksi/arsip, `fields TEXT[]`, `master_diisi`, `oleh`, `pada`.
- **Permission** (deskripsi tanpa kata "update", T5):
  - `subbagsumda.sl.read`: lihat calon, register, dan rekap;
  - `subbagsumda.sl.manage`: catat, koreksi, dan arsipkan, termasuk mengisi kolom SL di Master.
- **Grant (K8):** operator, staf, dan Kasubbag Sumda mendapat read + manage; Kabagrenmin mendapat read. Total 7 baris, `ON CONFLICT DO NOTHING`.
- **`MANIFEST`:** baris 083 setelah 082.
- **Penjaga `test/migrations.test.js`:** kasus "R5H40 083" yang hanya mengizinkan pernyataan dan tabel di atas, serta menolak `ALTER` personel dan `ON UPDATE`.
- **Seed:** `src/cli/seed-bagrenmin.js` ikut ditambah (T6).
- **Deploy:** wajib ☑ Izinkan migrasi.

### 5. Otorisasi

- **Bukan Engine A dan bukan Engine B.** Modul memakai pola Subbagsumda `permit(pool)` + `PERMIT_SQL` (`umum.js:38–47, 94–100`). Seluruh hak diputus di SQL:
  - user aktif dan tidak `must_change_password`;
  - anggota unit `subbagsumda`;
  - grant aktif dan belum kedaluwarsa;
  - role aktif dan bukan superadmin;
  - permission cocok.
- **Tidak ada penyaringan per user.** Ada satu unit pemilik, tanpa scope `own`/`assigned` dan tanpa klasifikasi. Semua saringan berupa WHERE berparameter, dan ringkasan dihitung dengan `GROUP BY` di SQL. Tidak ada `.filter()` setelah SELECT.
- **R dan M tidak saling menurunkan.** Pemegang `manage` tanpa `read` mendapat 403 di GET.
- **Pembaruan Master (K7) tanpa `personel.update`.** Kondisi diperiksa di SQL:
  - `UPDATE … SET <kolom>='Ada', version=version+1 WHERE id=$1 AND deleted_at IS NULL AND <kolom>=''`;
  - `<kolom>` diambil dari peta konstanta `{8:'sl_8',16:'sl_16',24:'sl_24',32:'sl_32'}`, bukan dari masukan.
- **Ekspor:** butuh `laporan.export` dan `sl.read`.
- **Data sensitif:** audit dan riwayat hanya memuat `{fields, version, jenis, masterDiisi}`. Nomor Kep dan keterangan tidak pernah masuk audit, log, atau badan galat.

### 6. Berkas dibuat / diubah

**Backend (`apps/backend-express/`):**
- **Baru:**
  - `../../db/migrations/083_sumda_satyalancana.sql`;
  - `src/modules/subbagsumda/satyalancana.js`, berisi:
    - `calonWith(tahunExpr)`: satu-satunya rumus calon, dipakai daftar, ekspor, dan dashboard;
    - `mapCalon`, `mapSl`, `auditSl`, `riwayat`, `rekapSlData`;
    - `makeHandle({…aktif_uq: 'duplicate_sl'})`;
    - router dengan jalur baca `READ ONLY` + `statement_timeout`;
    - POST yang mengunci personel `FOR NO KEY UPDATE`.
- **Diubah:**
  - `src/app.js` (mount);
  - `src/modules/subbagsumda/ekspor.js` (modul `satyalancana` dan `satyalancana-calon`);
  - `laporan.js` (`hakModul`);
  - `personel.js` (`totals.slCalon`);
  - `src/migrations/index.js`;
  - `src/cli/seed-bagrenmin.js`;
  - `test/migrations.test.js`.

**Uji:**
- **Baru:**
  - `verify/r5h40-sumda-satyalancana.js`;
  - `security/scenarios/r5h40.js`.
- **Diubah:**
  - `security/index.js` (entri `x19_r5h40_sumda_satyalancana_guard`);
  - hitungan modul 16 → 18 di verify r5h32, r5h34, dan r5h39.

**Frontend (`apps/frontend/src/`, mengikuti `docs/DESIGN-BRIEF.md`):**
- **Baru:** `SumdaSatyalancanaR5H40.tsx`, berisi tab Calon/Register/Rekap, formulir catat dari baris calon, dan dialog arsip dengan peringatan K12.
- **Diubah:**
  - `App.tsx` (modul, grup ADMINISTRASI SDM, render);
  - `SumdaPersonelR5H27.tsx` (tipe `totals`, nav, kartu "Calon Satyalancana");
  - `SumdaLaporanR5H32.tsx` (label modul).

**Dokumen:**
- `API-CONTRACT.md`;
- `DEVIATIONS.md` (C20);
- `MIGRATION-PLAN.md`;
- `docs/R2D5-SECURITY-TESTS.md` (x19);
- `CLAUDE.md`: angka migrasi, tabel, dan keamanan. Perubahan ini menunggu persetujuan pemilik;
- dokumen ini.

### 7. Pengujian

**`verify/r5h40-sumda-satyalancana.js`.** Personel uji dibuat sendiri dengan awalan `awalanUji('40')`, dan tahun T diambil dari SQL.

**A. Calon**
- TMT MDS mengalahkan TMT pangkat pertama.
- Batas tanggal: dasar 1 Juli (T−8) → calon; dasar 2 Juli (T−8) → bukan calon.
- Kategori: dasar 1 Juli (T−9) → tertunggak; dasar 2 Juli (T−9) → baru.
- Dasar 29 Feb tetap dihitung benar.
- Yang tidak tampil: SL `Ada`/`Sudah`, PNS, Tidak aktif, terarsip, dan `jenis` NULL yang punya NIP.
- Satu orang yang kurang SL 8 dan SL 16 tampil dua baris.
- TMT kosong masuk `belumAdaTmt`.
- Saringan dan `q=%` diuji; kunci asing → 400; `tahun=1999` → 400.

**B. Catat**
- 201: Master terisi `Ada`, version +1, audit tanpa nilai, dan baris hilang dari calon.
- Kolom yang sudah `Sudah` tidak ditimpa.
- K11: `belum_memenuhi` dan tidak ada baris tersisa; personel tanpa dasar → 201.
- `jenis` 25 → 400; PNS → `bukan_polri`.
- K12: catat dua kali → `duplicate_sl`, dan Master hanya berubah sekali.
- Personel terarsip → 409; kunci asing → 400; `kepNomor` kosong → 400.

**C. Koreksi dan arsip**
- Version basi → 409; mengubah `jenis`/`personelId` → 400.
- Riwayat hanya memuat nama field.
- Arsip → 204, Master tetap `Ada`, dan jenis yang sama boleh dicatat lagi.

**D. Rekap**
- Tiga tahun Kep; baris terarsip tidak dihitung.
- Angka `calon` sama dengan tab Calon.
- `tanpaCatatanKep` dan `registerTanpaMaster` terisi.

**E. Ekspor, dashboard, capabilities**
- Header CSV persis; sel `=1+1` dinetralkan.
- Tanpa `laporan.export` → 403.
- 18 modul.
- `slCalon` bernilai angka atau `null` sesuai hak.

**F. CSRF:** POST/PATCH/DELETE tanpa token → 403, dan tidak ada baris tertulis.

**Regresi:**
- `npm test`;
- verify r5h27/28/32/33/34/37/39 dan r6c;
- `npm run verify`.

**x19 `x19_r5h40_sumda_satyalancana_guard`**, dengan empat role uji: penuh, baca, kelola, dan ekspor.
1. Guard: anonim, Superadmin, `must_change_password`, CSRF/Origin, grant unit lain.
2. Matriks hak R/M/ekspor.
3. `sl.manage` hanya mengubah kolom `sl_N` jenis itu.
4. Pencabutan hak: grant kedaluwarsa, role nonaktif, grant dicabut.
5. Data sensitif tidak masuk audit/riwayat, dan galat tanpa detail pg.
6. Masukan jahat (zero-width, U+202E, NUL), UUID palsu, dan versi basi.

**Uji mutasi** (masing-masing harus membuat uji merah):
- hapus `need(P.manage)`;
- hapus syarat `AND <kolom>=''`;
- audit memuat `meta` utuh.

Target suite keamanan: **40/40**.

**Golden harness:** `admin/127` dan `128` varian superadmin berubah. **Direkam ulang oleh pemilik.**

**Browser (Edge 1440/390, HTTPS):**
- tab Calon dulu, disetujui pemilik;
- lalu catat, Register, detail, arsip, Rekap, kartu dashboard, Laporan, dan tampilan SL `Ada` di Master.

### 8. Urutan kerja (satu irisan tuntas: route → authz → handler → test)

| # | Irisan | Gerbang |
|---|---|---|
| 0 | Branch dari `feat/r5h39-sumda-kgb` dan tag `pre-r5h40`. Keputusan K10–K14 dan R1–R12, kueri R11, DEVIATIONS C20 | Keputusan tercatat |
| 1 | Migrasi 083, MANIFEST, penjaga, seed | `npm test`; `--migrate` lokal |
| 2 | Router, capabilities, Calon | verify A dan F; x19 bagian 1–2 |
| 3 | Register: POST/GET/detail/PATCH/DELETE | verify B, C, F; x19 bagian 3–6; uji mutasi |
| 4 | Rekap | verify D |
| 5 | Dashboard, ekspor, `hakModul`, hitungan 18 | verify E; regresi r5h32/34/39 |
| 6 | Suite keamanan lengkap | 40/40 |
| 7 | Frontend: tab Calon → **disetujui pemilik** → sisanya | `npm run build`; uji browser |
| 8 | Dokumen → `/verifikasi` → `/review` → golden oleh pemilik | `/review` bersih |

### 9. Keputusan pemilik (semua disetujui 2026-12-07)

**Usulan dari `/fitur`:**

| # | Hal | Rekomendasi |
|---|---|---|
| K10 | Kategori baru/tertunggak; satu baris per (personel, jenis) | Setujui |
| K11 | Penjaga data fiktif `belum_memenuhi`. Personel tanpa dasar tetap boleh dicatat | Setujui, termasuk saat PATCH mengubah tanggal Kep |
| K12 | Unik aktif per (personel, jenis); arsip tidak membalik Master | Setujui |
| K13 | Rekap per tahun Kep + calon + "tanpa catatan Kep" | Setujui, ditambah `registerTanpaMaster` |
| K14 | Ekspor dua modul + kartu dashboard | Setujui |

**Temuan dari membaca kode:**

| # | Hal | Rekomendasi |
|---|---|---|
| R1 | `jenis` kosong di Master | Ikuti fallback KGB: ber-NIP = PNS, selain itu Polri |
| R2 | 29 Februari | Dihitung di SQL; tidak berpengaruh karena patokannya 1 Juli |
| R3 | TMT kosong | Tidak dihitung sebagai calon, tapi dihitung "belum ada TMT" dengan tautan ke Master. Mencatat Kep tetap boleh |
| R4 | `slCalon` | Satu angka: jumlah baris calon tahun T |
| R5 | `Sudah` vs `Ada` | Keduanya berarti sudah. Register menulis `Ada` hanya bila kolom kosong |
| R6 | Keterangan di CSV | Diekspor dan dinetralkan, mengikuti preseden KGB R7 |
| R7 | SL 16 sudah ada, SL 8 kosong | Tetap tampil sebagai tertunggak, dengan penanda "jenis lebih tinggi sudah ada" |
| R8 | Pensiun sebelum 1 Juli T | Tetap tampil sebagai calon, dengan tanda pensiun |
| R9 | Master dikosongkan lagi setelah tercatat | Ditampilkan di Rekap `registerTanpaMaster`; formulir Master tidak diubah |
| R10 | `masaDinasTahun` | Dihitung per 1 Juli T, dengan label yang jelas di layar |
| R11 | Kueri baca-saja produksi sebelum deploy | Sebaran `sl_N`, `jenis` NULL, TMT kosong atau janggal, dan jumlah calon per jenis |
| R12 | POST tanpa `personelVersion` | Setujui. Pembaruan bersyarat + `version+1` sudah cukup |

**Risiko lain:**
- Golden 127/128 berubah.
- Calon pertama akan sangat banyak (±1.600 tertunggak), sehingga tab dibuka dengan saringan bawaan `kategori=baru`.
- Folder `panduan/` tidak di-commit.
- Bisa terjadi konflik dengan R5H39 bila branch itu berubah lagi. Rebase setelah R5H39 di-merge.

### 10. Hasil implementasi (2026-12-07)

Commit di branch `feat/r5h40-sumda-satyalancana`:
- `0ac76e3`: migrasi 083, permission, seed, DEVIATIONS C20;
- `7f0ef5c`: router, rekap, ekspor, dashboard, verify `r5h40`;
- `2e86799`: skenario keamanan x19;
- `f87d4ad`: frontend;
- satu commit dokumen (berkas ini, API-CONTRACT § R5H40, R2D5, MIGRATION-PLAN).

**Uji yang sudah lulus:**

| Uji | Hasil |
|---|---|
| `npm test` (penjaga migrasi) | 36/36 |
| `verify/r5h40-sumda-satyalancana.js` | LULUS (bagian A–F; sejak /review T bergeser ke tahun lampau, lihat di bawah) |
| Regresi verify r5h32, r5h34, r5h39 | LULUS. Hitungan modul ekspor naik jadi 18 |
| `bash scripts/security-test-express.sh` | **40/40** (x19 baru) |
| Uji mutasi | Ketiganya merah sesuai harapan. Rinciannya di "Menyimpang dari rencana" |
| `npm run build` frontend | OK |

**Browser** (Edge 1440/390, akun Kasubbagsumda) sudah memeriksa:
- tab Calon dengan saringan bawaan Baru, pil hitungan, dan CSV;
- catat penerimaan: galat K11 tampil di klien, lalu tersimpan;
- Master terisi `Ada`;
- Register dan detail;
- arsip dengan peringatan bahwa Master tidak dikosongkan;
- Rekap;
- kartu dashboard "Calon Satyalancana tahun ini" yang menuju tab Calon.

Data uji browser di Master sudah dipulihkan. Catatan register yang diarsip dibiarkan.

Regresi tambahan, juga lulus pada 2026-12-07:
- `npm run verify`: paritas email 16/16;
- verify r5h27, r5h28, r5h33, r5h37, dan r6c.

**Belum dijalankan:**
- golden harness: 127/128 berubah, direkam ulang oleh pemilik;
- kueri baca-saja produksi R11 sebelum deploy, dijalankan pemilik.

#### Menyimpang dari rencana

1. **Frontend dibangun utuh sekaligus.** Rencana § 8 langkah 7 berbunyi: tab Calon disetujui pemilik dulu, baru tab lainnya. Yang terjadi, ketiga tab (Calon, Register, Rekap) dibangun sekaligus dengan pola yang sama persis dengan layar KGB R5H39. Tab Calon tetap perlu dilihat dan disetujui pemilik. Bila ada perubahan, tab lain mengikuti. **2026-12-07: pemilik menyetujui sementara.** Tampilan akan dimintakan pendapat pengguna dalam rapat berikutnya, dan masukannya dikerjakan sebagai perbaikan lanjutan.
2. **Satu uji mutasi diganti.** Uji "audit memuat `meta` utuh" tidak bisa merah, karena pemanggil `auditSl` tidak pernah mengirim nilai sensitif. Daftar putih itu pertahanan berlapis, bukan satu-satunya penjaga. Penggantinya adalah mutasi "hapus `need(P.read)`". Dua mutasi lain dijalankan sesuai rencana dan merah.
3. **Rekap memakai satu kolom.** Dua tabel Rekap ditumpuk satu kolom (lebar maksimal 880 px), tidak berdampingan. Di 1440 px tabel kedua (lima kolom) terpotong bila berdampingan.
4. **Calon punya tiga field tambahan.** Item calon kini juga memuat `jenisLebihTinggiAda`, `pensiunSebelumPatokan`, dan `tanggalPensiun`. Ketiganya wujud R7 dan R8 yang sudah disetujui, dan sudah dicatat di API-CONTRACT.

#### Hasil /review dan tindak lanjutnya (2026-12-07)

`migration-guard` dan `security-reviewer` tidak menemukan yang wajib diperbaiki. Pemilik meminta kelima saran dikerjakan ("oke kerjakan ya"):

| # | Saran | Tindak lanjut |
|---|---|---|
| S1 | Kep bertanggal jauh di masa depan bisa mengisi Master tanpa bisa dibalik (K12) | Server menolak tanggal Kep > hari ini (WIB) + 30 hari dengan 400 `kep_masa_depan`, di POST dan di PATCH yang mengubah tanggal. Layar memberi batas `max` yang sama dan pesan galatnya |
| S2 | Pemegang `sl.manage` tanpa `sl.read` menerima data personel lewat jawaban POST/PATCH | Jawaban tulis untuk pemanggil seperti itu dipangkas menjadi `item: {id, version}` (+ `master` saat POST). Kode galat POST (404/409/400) tetap berbeda-beda; ini diterima karena UUID personel tidak bisa didaftar tanpa hak baca, dan di produksi semua role kelola juga punya hak baca |
| S3 | `sl.read` ikut membuka NIP, tanggal pensiun, dan tanda kehormatan Master | Dicatat sebagai ketergantungan: **role yang diberi `sl.read` harus juga boleh membaca Master Personel (`personel.read`)**. Kini terpenuhi di semua role yang di-seed. Bila kelak ada role khusus Satyalancana, pangkas kolom calon lebih dulu |
| S4 | Kartu dashboard dihitung tanpa batas waktu | `jumlahCalonSl()` memakai transaksi `READ ONLY` + `statement_timeout` 5 s, sama dengan jalur baca router. Kartu KGB (R5H39) masih memakai pola lama, di luar lingkup ini |
| S5 | Dokumen dan cakupan x19 | Penanda `+R5H39`/`+R5H40` di API-CONTRACT § R5H27 dan § R5H32; CLAUDE.md (R5H11–R5H40, verify per 2026-12-07); x19 ditambah: Kep masa depan, jawaban tulis kelola-saja, personel terarsip, PNS, kolom `Sudah`, catat serentak, `slCalon` null tanpa `sl.read`, dashboard Superadmin 403 |

**Tahun uji bergeser.** Verify dan x19 tadinya memakai T = 2030 dan Kep 2030/2031, yang kini ditolak S1.
- Verify memilih T = tahun lampau terdekat ≤ tahun ini − 2 yang berjarak kelipatan 4 dari 2030, dan menggeser semua tanggal uji lewat `th()`. Kasus 29 Februari tetap sah, dan Kep paling jauh T+1 selalu sudah lewat.
- x19 memakai tanggal Kep tetap `2024-07-01`.

**Uji ulang setelah perbaikan:**
- `npm test` 36/36;
- verify r5h40 LULUS, termasuk 3 pemeriksaan S1;
- suite keamanan **40/40**;
- regresi verify r5h27, r5h32, r5h39 LULUS;
- `tsc` frontend bersih.

Uji mutasi tambahan, keduanya membuat x19 merah sesuai harapan:
- hapus penjaga `kep_masa_depan`;
- `jawabTulis` selalu mengembalikan item utuh.

