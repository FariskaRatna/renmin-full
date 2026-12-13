# R5H53 — Subbagsumda: Absen tahap 2 (lima rekap + tutup buku bulanan)

Status: **`/implementasi` selesai (2026-12-13), frontend arah A (dua tab baru Rekap + Tutup buku) dibangun; menunggu persetujuan tampilan pemilik → `/verifikasi` + `/review`.** K1–K5 dan R1–R25
disetujui pemilik sesuai rekomendasi. Backend: migrasi 103, `absen-rekap.js`, `absen-baca.js`, `absen-arsip.js`, isian bagian;
`npm test` hijau, verify r5h53 123/123, verify r5h52 lulus, suite keamanan 53/53 (x32), uji mutasi § 7.3 semuanya merah.
Frontend (16eb91d): `SumdaAbsenRekapR5H53.tsx`, `SumdaAbsenTutupBukuR5H53.tsx`, `SumdaR5H53.css`, isian bagian di form Formasi;
`npm run build` lulus, uji browser Edge 1440/390 (operator + Kabagrenmin hanya baca), `npm run verify` + verify r5h33/r5h37 lulus.
Penyimpangan kecil dicatat di DEVIATIONS C34 (I1–I4). Ditumpuk di atas R5H52 (`feat/r5h52-sumda-absen`, belum di-merge); belum di-push.

Nomor yang dipesan: migrasi **103**, skenario keamanan **x32**, deviasi **C34**.

Sumber:
- `panduan/12. DESEMBER 2026 - DUMMY.xlsx`: lima sheet `REKAP PERBAGIAN`, `REKAP PERPANGKAT`, `REKAP DETAIL`, `REKAP JABATAN`,
  `REKAP POLWAN`. Rumus Excel-nya dibaca langsung dari XML sheet (T1–T8 di bawah).
- `docs/R5H52-SUMDA-ABSEN.md` (tahap 1) dan keputusan pemilik 2026-12-07 (memory "Absen decisions"): snapshot bulanan masuk
  tahap 2 bersama rekap; tahap 3 = `KELUAR-MASUK` + rincian `LUAR STRUKTUR`.

## Kebutuhan (kata pemilik)

- 2026-12-07: tutup buku = **snapshot bulanan**; rekap dan snapshot dikerjakan bersama di tahap 2. Arti STATUS (`NKRI 12`)
  belum diketahui → teks bebas.
- 2026-12-13: "oke setuju, dan selanjutnya apa yang bisa dikerjakan ya?" → dipilih Absen tahap 2; lalu "oke ikut saran semua"
  untuk lima pertanyaan `/fitur` (K1–K5).

## Kondisi sekarang (hasil membaca data, rumus, dan kode)

| # | Temuan | Dampak |
|---|---|---|
| T1 | **REKAP PERBAGIAN** (49 bagian + JUMLAH): `JUMLAH` = `COUNTA(NRP)-1` = personel terisi; `DSP` **diketik manual** (total **4.007**); `+/-` = jumlah − DSP; `PERS SUBSATKER LAIN PINJAM JABATAN DIDALAM` = `COUNTIF(JABATAN,"*PENUGASAN*")` di sheet bagian itu; `PERS PINJAM JABATAN DI SUBSATKER LAIN` = jumlah, di **semua** sheet, jabatan yang memuat `PENUGASAN PD <bagian>` atau `PENUGASAN PADA <bagian>` (PIMPINAN memakai teks `SPRI`); `RIL` = jumlah − pinjam di dalam. `LUAR STRUKTUR` hanya jumlah (27), kolom lain `-` | DSP resmi per bagian perlu isian sendiri (K1). Pinjam jabatan dibaca dari teks jabatan + alias bagian (K2) |
| T2 | Jumlah slot formasi hasil impor R5H52 = **4.394**, bukan 4.007: sheet nominatif memuat baris di atas DSP (BAGOPS DSP 79, personel 134; ANJAK DSP 0, personel 3) | Slot formasi ≠ DSP resmi. Keduanya ditampilkan; rekap memakai DSP resmi (K1) |
| T3 | **REKAP PERPANGKAT**: jumlah per pangkat (`COUNTIF(PANGKAT)`) dipisah **BAG/DIT** (sheet non-Satgaswil), **SATGASWIL** (sheet provinsi), **LUAR STRUKTUR**; `JUMLAH RIL` = ketiganya; `DSP` **manual per golongan**, sebagian sel digabung (IRJEN 1, BRIGJEN 6, KOMBES 54, AKBP 119, KOMPOL 208, AKP 318, IPTU+IPDA 381, BINTARA 2.757, PNS IV 11, PNS III 48, PNS II 104); `+/-` dan `%` = RIL ÷ DSP. Subtotal PATI/PAMEN/PAMA/BINTARA/TAMTAMA, JUMLAH POLRI, empat golongan PNS, JUMLAH PNS, TOTAL | Butuh **kelompok bagian** (K3) dan **DSP resmi per golongan** (K1) |
| T4 | **REKAP DETAIL**: matriks bagian × 20 pangkat Polri (BHARADA … IRJEN) + 16 golongan PNS (I/a … IV/d), subtotal per kelompok, JUMLAH POLRI, JUMLAH PNS, JUMLAH POLRI+PNS | Dihitung penuh dari nominatif |
| T5 | **REKAP JABATAN** ("ketersediaan jabatan berdasarkan golongan"): per bagian × nivelering `IB, IIA, IIB1, IIB2, IIB3, IIIA1, IIIA2, IIIB1, IIIB2, IVA, IVB` (dikelompokkan JENDERAL/KOMBES POL/AKBP MANTAP/AKBP PROMOSI/KOMPOL/AKP/IPDA-IPTU): `TERSEDIA` = baris dengan nivelering itu, `SISA` = baris itu tanpa NRP (lowong), `PINJAM JABATAN` (mulai IIIA1) = baris itu yang jabatannya memuat `PENUGASAN`; `TOTAL` tersedia/sisa. Bagian tanpa nivelering (ANJAK, LUAR STRUKTUR) tidak tampil | Dihitung penuh dari formasi + penempatan R5H52 |
| T6 | **REKAP POLWAN**: Polwan/PNS wanita per pangkat × BAG/DIT, SATGASWIL, LUAR STRUKTUR (total 157) dan per bagian | Dihitung dari `tanda` Master + kelompok bagian |
| T7 | Rekap Excel menghitung **per baris sheet**, sehingga NRP yang sama di dua sheet terhitung dua kali. R5H52 menempatkan satu personel di satu slot | Angka sistem bisa berbeda dari Excel untuk data dummy (50 NRP unik); patokan verify memakai berkas buatan, bukan angka Excel |
| T8 | Teks penugasan ada di nama **jabatan formasi** (`BANUM … (PENUGASAN PD SPRI)`), dan kadang di `JABATAN LAMA` (tidak dihitung Excel) | Hanya nama jabatan slot yang dibaca (K2) |
| T9 | Sudah ada `sdl_sumda_dsp` (R5H34 UKP): DSP **pangkat tujuan** untuk IPTU, AKP, KOMPOL, AKBP, KOMBES. Artinya berbeda dari DSP golongan rekap (IPTU+IPDA digabung, ada BINTARA/PNS) | Tabel sendiri untuk DSP golongan rekap; tidak menyentuh UKP (dirinci `/rencana`) |
| T10 | Pola yang dipakai ulang: penempatan R5H52 (`absen-tempat.js`, dihitung di SQL saat dibaca), `bacaTerkunci` (REPEATABLE READ, READ ONLY, 5 s), `buildXlsx` (sel `inlineStr` tanpa `<f>`), `PERMIT_SQL`, audit daftar putih | Tidak ada pola baru, kecuali penyimpanan snapshot |

## Keputusan

| # | Hal | Keputusan | Sumber |
|---|---|---|---|
| K1 | Angka DSP di rekap | Dua isian baru yang diisi di sistem: **DSP resmi per bagian** (dipakai REKAP PERBAGIAN) dan **DSP resmi per golongan pangkat** (dipakai REKAP PERPANGKAT; baris golongan mengikuti Excel: IRJEN, BRIGJEN, KOMBES, AKBP, KOMPOL, AKP, IPTU+IPDA, BINTARA, TAMTAMA, PNS IV, PNS III, PNS II, PNS I). **Jumlah slot formasi** (Σ DSP jabatan R5H52) tetap ditampilkan sebagai pembanding. DSP resmi kosong → kolom `+/-` dan `%` tampil `-` | Pemilik 2026-12-13 (saran 1) |
| K2 | Pinjam jabatan dan RIL | Mengikuti Excel: dibaca **otomatis dari teks jabatan slot** yang memuat `PENUGASAN PD`/`PENUGASAN PADA` (tanpa peka huruf). Setiap bagian punya isian **alias** (mis. PIMPINAN = SPRI) agar tujuan penugasan dikenali; nama bagian, nama singkat, dan alias semuanya dicocokkan. "Pinjam di dalam" = slot terisi di bagian itu yang jabatannya memuat `PENUGASAN`; "pinjam di luar" = slot terisi di bagian lain yang tujuannya bagian itu; **RIL** = terisi − pinjam di dalam | Pemilik 2026-12-13 (saran 2) |
| K3 | Kelompok bagian | Isian **kelompok** per bagian formasi: `Bag/Dit`, `Satgaswil`, `Luar Struktur`. Bawaan otomatis: nama berawalan `SATGASWIL` → Satgaswil, nama `LUAR STRUKTUR` → Luar Struktur, selainnya Bag/Dit; bisa diubah di layar Formasi. Kolom Luar Struktur tetap muncul (berisi hitungan biasa) sampai rinciannya dibuat di tahap 3 | Pemilik 2026-12-13 (saran 3) |
| K4 | Tutup buku bulanan | Tombol **"Tutup buku [bulan]"** untuk pemegang `absen.manage`, tidak otomatis. Yang dibekukan: nominatif seluruh bagian **dan** kelima rekap pada saat itu, disimpan sebagai arsip periode (tahun-bulan). Arsip bisa dibaca dan diunduh oleh siapa pun yang punya `absen.read` (termasuk Kabag), dan **tidak bisa diubah**. Periode yang sudah ditutup hanya boleh **ditutup ulang** dengan **alasan wajib** dan tercatat di audit, selama periode sesudahnya belum ditutup | Pemilik 2026-12-13 (saran 4) |
| K5 | STATUS "NKRI" dan cakupan | Kolom STATUS tetap ditampilkan apa adanya dan **tidak ikut dihitung** di rekap. Di luar cakupan: grafik, perbandingan antarbulan, `KELUAR-MASUK` dan rincian `LUAR STRUKTUR` (tahap 3) | Pemilik 2026-12-13 (saran 5) |
| K6 | Letak di layar | Menu Absen yang sama (R5H52) mendapat tab **Rekap** (pilih satu dari lima rekap, tabel seperti Excel, unduh) dan tab **Tutup buku** (daftar periode, tutup/tutup ulang, buka arsip). DSP resmi per bagian, alias, dan kelompok diisi di tab **Formasi (DSP)**; DSP per golongan di tab Rekap (bagian per pangkat). Tab Rekap/arsip terlihat oleh `absen.read`; tombol ubah dan tutup buku hanya `absen.manage` | Usulan |
| K7 | Sumber angka rekap | Rekap = fungsi **murni** atas hasil penempatan R5H52 (baris nominatif) + DSP resmi + kelompok + alias. Rekap "hari ini" dihitung saat dibaca; rekap arsip memakai baris yang dibekukan, sehingga tidak berubah walau Master berubah | Usulan (prinsip K13 R5H52) |
| K8 | Unduhan | Satu `.xlsx`, lima sheet dengan nama seperti Excel (`REKAP PERBAGIAN`, …); dari arsip: lima rekap + `Gabungan` + satu sheet per bagian dari baris yang dibekukan. Sel teks tanpa rumus (`inlineStr`, pola R5H52) | Usulan |
| K9 | Isi arsip | Baris nominatif (keadaan, bagian, jabatan, nivelering, nama, pangkat, NRP/NIP, tanda, status, jabatan lama) dan parameter yang dipakai (DSP resmi, kelompok, alias) disimpan apa adanya; hasil lima rekap ikut disimpan, supaya perubahan kode rekap kelak tidak mengubah arsip lama. Arsip yang digantikan karena tutup ulang **tetap disimpan** sebagai versi lama (tidak ditampilkan bawaan) | Usulan |
| K10 | Audit | `subbagsumda.absen.{dsp.update|bagian.update|tutup_buku|tutup_ulang|arsip.export|rekap.export}`; metadata daftar putih (periode, jumlah baris, panjang alasan, fields). **Tanpa** isi alasan, nama, NRP/NIP | Usulan |
| K11 | Konkurensi | Tutup buku di satu transaksi dengan advisory lock formasi R5H52 (`sdl_sumda_absen_formasi`) supaya tidak bertabrakan dengan impor/ubah formasi; periode unik (dua klik bersamaan → satu berhasil, satu 409) | Usulan |

## Alur

```
 Master Personel ─┐
 Formasi R5H52 ───┼─► penempatan (R5H52, saat dibaca) ─► baris nominatif ─┬─► 5 rekap "hari ini" ─► unduh
 DSP resmi (K1) ──┤                                                       │
 kelompok/alias ──┘                                                       └─► Tutup buku [bulan] (absen.manage)
                                                                                 │ bekukan baris + parameter + hasil rekap
                                                                                 ▼
                                                                          Arsip periode (baca saja, absen.read)
                                                                                 │ tutup ulang: alasan wajib, versi lama disimpan
```

1. **Rekap**: pilih rekap → tabel. Periode bawaan = hari ini (dihitung langsung); bisa dipilih periode arsip.
2. **Formasi (DSP)**: per bagian ditambah isian DSP resmi, kelompok, alias.
3. **Tutup buku**: daftar periode (tertutup kapan, oleh siapa, jumlah baris). Tutup buku bulan berjalan, atau tutup ulang
   periode terakhir dengan alasan. Buka arsip → nominatif dan rekap periode itu, unduh.

## Backend yang melayani

Express saja: `infra/Caddyfile` meneruskan seluruh `/api/*` ke `api-express:8080`, jadi **Caddy tidak berubah**. Prefix yang sama
dengan R5H52: `/api/v1/subbagsumda/absen` (modul baru `absen-rekap.js`, `absen-arsip.js`; `absen.js` bertambah isian bagian).

**Rollback** (image sebelum R5H53 di atas skema 103): rute rekap/arsip → 404; kolom bagian dan tabel DSP/arsip diam, data utuh.
Body ketat PATCH bagian di image lama menolak kunci baru, jadi **frontend ikut di-rollback** (pelajaran R5H52 D4). Tanpa migrasi
balik.

## Endpoint baru / berubah

`R` = `absen.read`, `M` = `absen.manage`. Guard operasional, `PERMIT_SQL`, body strict. Rinci di `/rencana`.

| Method | Path | Hak | Catatan |
|---|---|---|---|
| GET | `/rekap?jenis=perbagian\|perpangkat\|detail\|jabatan\|polwan[&periode=YYYY-MM]` | R | Tanpa `periode` = hari ini (`bacaTerkunci`); dengan `periode` = arsip |
| GET | `/rekap/unduh[?periode=]` | R | `.xlsx` lima sheet; dari arsip juga Gabungan + per bagian (K8) |
| GET | `/dsp-golongan` | R | 13 baris golongan K1 + `version` |
| PUT | `/dsp-golongan` | M | `{items:[{golongan, dsp 0–99999 \| null}], version}` |
| GET | `/tutup-buku` | R | Daftar periode `{periode, ditutupAt, ditutupOleh, baris, versi, diganti}` |
| POST | `/tutup-buku` | M | `{periode, alasan?}`; periode baru → tutup; periode terakhir yang sudah ditutup → tutup ulang (alasan wajib, 10–500); periode lebih lama dari yang terakhir ditutup → 409 `periode_terkunci`; periode masa depan → 400 |
| GET | `/tutup-buku/:periode` | R | Nominatif arsip, saringan sama dengan `GET /` R5H52 |

**Berubah (aditif):** `GET /formasi`, `GET /bagian`, `POST/PATCH /formasi/bagian` + `dspResmi` (0–99999 atau `null`), `kelompok`
(`Bag/Dit`\|`Satgaswil`\|`Luar Struktur`), `alias` (≤ 5 teks, ≤ 60 karakter). PATCH tanpa kunci → nilai lama.

## Migrasi `103_sumda_absen_rekap.sql` (garis besar, rinci di `/rencana`)

- `sdl_sumda_absen_bagian` + `dsp_resmi INTEGER NULL CHECK (0–99999)`, `kelompok` (CHECK tiga nilai, DEFAULT `'Bag/Dit'`), `alias TEXT[]
  NOT NULL DEFAULT '{}'`. Isi awal `kelompok` dari nama (K3) lewat `UPDATE` di migrasi.
- `sdl_sumda_absen_dsp_golongan` (13 baris tetap, `dsp` NULL boleh, `version`).
- `sdl_sumda_absen_arsip` (`periode` `DATE` hari pertama bulan, `versi`, `aktif`, `alasan`, `parameter JSONB`, `rekap JSONB`,
  `ditutup_by/at`; unik satu arsip aktif per periode) dan `sdl_sumda_absen_arsip_baris` (FK ke arsip, kolom K9). Tanpa UPDATE/
  DELETE dari aplikasi selain menandai versi lama `aktif=false`.
- Tanpa permission baru (memakai `absen.read`/`.manage` R5H52).

Deploy butuh centang **"Izinkan migrasi"** (103, bersama 102 bila R5H52 belum di-deploy).

## Otorisasi

- **Engine**: pola Subbagsumda (`permit()` → `PERMIT_SQL`, keputusan di SQL sebelum data dibaca), seperti R5H52. Bukan engine A.
- **Permission**: `absen.read` untuk rekap, arsip, unduh; `absen.manage` untuk DSP golongan, isian bagian, tutup buku. Tidak ada
  scope per baris (data *biasa*, sama dengan R5H52). **Bila kelak ada, predikatnya wajib masuk WHERE.**
- **Data sensitif**: arsip memuat nama dan NRP/NIP (sama dengan nominatif). Alasan tutup ulang tidak masuk audit, log, maupun
  badan galat.

## Rencana uji

- **`verify/r5h53-sumda-absen-rekap.js`** dengan formasi + personel buatan (awalan `9927…`, bagian `[UJI]`):
  - lima rekap cocok dengan hitungan tangan: per bagian (jumlah, DSP resmi, ±, pinjam di dalam/luar lewat alias, RIL), per
    pangkat (Bag/Dit/Satgaswil/Luar Struktur, subtotal, DSP golongan, %, DSP kosong → `-`), detail (Polri + PNS), jabatan
    (tersedia/sisa/pinjam per nivelering), polwan;
  - kelompok bawaan dari nama; alias tanpa peka huruf; STATUS tidak memengaruhi angka;
  - tutup buku → arsip identik dengan rekap saat itu; ubah Master/formasi sesudahnya → arsip tidak berubah; tutup ulang tanpa
    alasan 400, dengan alasan → versi baru + versi lama tetap; periode lebih lama 409; balapan dua tutup buku → satu 201;
  - unduh: lima sheet, nama sheet, sel tanpa `<f>`; arsip + Gabungan + per bagian.
- **Pembanding dummy** (manual, `panduan/` tidak di-commit): REKAP DETAIL/POLWAN dari impor DESEMBER dibandingkan per bagian
  dengan Excel, dengan catatan selisih T7 (NRP ganda).
- **Skenario `x32_r5h53_sumda_absen_rekap_guard`**: guard tanpa jejak di semua rute baru (anonim, Superadmin termasuk app demo,
  grant unit lain, tanpa keanggotaan, `must_change_password`); matriks R/M (R tidak bisa tutup buku/ubah DSP); CSRF/Origin;
  body strict, `__proto__`, bidi/NUL/zero-width di alias/alasan; periode tidak sah; arsip tidak bisa diubah lewat rute mana pun;
  alasan tidak bocor ke audit/galat; unduh tanpa rumus; pencabutan.
- **Uji mutasi**: lepas pemeriksaan M di tutup buku, dan lepas syarat alasan → harus merah.
- **Regresi**: verify r5h52, `npm test`, suite keamanan, build frontend, uji browser 1440/390 sesuai `docs/DESIGN-BRIEF.md`.

## Di luar cakupan

- Grafik dan perbandingan antarbulan (K5).
- `KELUAR-MASUK` dan rincian `LUAR STRUKTUR` (Sprin, TMT) → tahap 3.
- Arti dan perhitungan STATUS "NKRI" (K5).
- Tutup buku otomatis terjadwal (K4).
- Mengubah DSP UKP (`sdl_sumda_dsp`, R5H34) atau menyatukannya dengan DSP golongan rekap (T9).

## Rencana Implementasi

> Disusun 2026-12-13 (`/rencana`) dari checkout `feat/r5h53-sumda-absen-rekap`. Branch ini ditumpuk di atas `feat/r5h52-sumda-absen`, yang belum di-merge. Nomor yang dipakai: migrasi **103**, skenario keamanan **x32**, DEVIATIONS **C34**. Kalau R5H52 masih menambah migrasi saat review/merge, nomor ini ikut digeser.
>
> K1–K5 sudah disetujui pemilik, sedangkan K6–K11 masih usulan. Rencana ini tidak mengubah K1–K5. Ada beberapa hal di dokumen `/fitur` yang ternyata bertentangan dengan kode atau dengan penjaga migrasi (T11, T12, T13, T15, T16, T17, T29). Untuk masing-masing saya ajukan keputusan R1–R25 di § 9, semuanya **menunggu persetujuan pemilik**.
>
> Saya tidak membaca berkas `panduan/*.xlsx`. Semua angka dan rumus Excel di bawah diambil dari T1–T10 di atas.

### 0. Temuan dari membaca kode (T11–T29; T1–T10 ada di atas)

| # | Temuan | Bukti | Akibat |
|---|---|---|---|
| T11 | **Penjaga migrasi menolak substring `UPDATE ` di pernyataan mana pun**, kecuali pernyataan itu terdaftar persis di `REVIEWED_STATEMENTS` | `safety.js:180, 233–237`; preseden `R5H33_STATUS_STATEMENTS` `:81–85` dan `R5H37_NOMOR_SQL` `:93–98` | Kalau "isi awal `kelompok` dari nama" ditulis sebagai `UPDATE` di 103, perlu entri tinjauan baru di `safety.js`. Dihindari dengan R1 |
| T12 | **Klausa ALTER dipecah per koma, dan setiap potongannya wajib diawali `ADD COLUMN`.** CHECK berisi daftar `IN ('a','b')` atau fungsi berargumen dua, misalnya `array_position(alias, NULL)`, otomatis ditolak | `safety.js:238–247`; preseden CHECK regex tanpa koma `075:12` (`tanda ~ '^(\|Polki\|Polwan\|PNS Wanita)$'`) | `kelompok` dibatasi dengan regex, `dsp_resmi` dengan `BETWEEN`, `alias` dengan `cardinality(alias) <= 5`. Aturan per elemen alias (panjang, tanpa NULL, unik lintas bagian) **ditegakkan aplikasi** di bawah kunci formasi (R2) |
| T13 | **Impor R5H52 membuat bagian baru lewat INSERT** dengan nilai bawaan kolom. Kalau `kelompok` diberi DEFAULT `'Bag/Dit'` lalu diisi sekali lewat UPDATE, bagian `SATGASWIL …` yang baru masuk lewat impor sesudah migrasi akan salah kelompok | `absen-impor.js:42–66` (klasifikasi bagian baru) dan langkah INSERT impor simpan; `absen.js:290–293` (POST bagian) | `kelompok NULL` = "otomatis dari nama", dihitung di satu fungsi Express (`kelompokBawaan`). Tidak perlu UPDATE di migrasi, dan impor tidak perlu diubah (R1) |
| T14 | **Body `PATCH /formasi/bagian/:id` ketat, dan `namaSingkat` yang tidak dikirim menjadi `''`** (bukan nilai lama) | `absen.js:304–306` | Tiga kunci baru bersifat opsional, dan kunci yang tidak dikirim = **nilai lama** (`Object.hasOwn`). Perbedaan dengan `namaSingkat` lama dicatat di kontrak (tidak diubah, demi kontrak beku) |
| T15 | **Bentuk baris penempatan:** `terisi`/`lowong` (slot), `lebih` (melebihi DSP), `luar` grup 1 (bagian cocok, jabatan tidak ada di formasi), dan `luar` grup 2 (`b_id NULL`, bagian Master tanpa formasi) | `absen-tempat.js:33–82` | Untuk rekap, "personel bagian X" = terisi + lebih + luar grup 1 (R3). Grup 2 tidak punya bagian, jadi tidak punya kelompok, sehingga perlu baris/kolom "Tanpa formasi" sendiri (R4) |
| T16 | **Rumus Excel `COUNTIF(JABATAN,"*PENUGASAN*")` ikut menghitung slot lowong**, karena kolom JABATAN terisi di setiap slot. K2 (disetujui) menyebut "slot **terisi**" | T1; K2 | Mengikuti K2. Angka "pinjam di dalam" bisa lebih kecil dari Excel bila ada slot penugasan yang lowong. Dicatat di C34 (R6) |
| T17 | **Rank master punya 22 kode** (termasuk KOMJEN dan JENDERAL) dan `GOLONGAN_PNS` punya 17 golongan (termasuk IV/e). Excel hanya punya 20 pangkat dan 16 golongan | `021_polri_rank_master.sql:11–32`; `umum.js:35–36`; T4 | Personel di luar daftar Excel akan hilang dari total, kecuali dibuatkan kolom "Lain" (R8) |
| T18 | **`REPEATABLE READ` mengambil snapshot pada pernyataan pertama.** Kalau pernyataan pertama itu `pg_advisory_xact_lock`, snapshot sudah diambil **sebelum** kunci didapat, sehingga data yang dibaca sesudah menunggu kunci bisa basi (impor yang baru selesai tidak terlihat) | `ukp.js:184–190` (`bacaTerkunci` = RR + READ ONLY); `absen-impor.js:31` (`KUNCI_FORMASI`) | Tutup buku memakai **READ COMMITTED** (bawaan `withTransaction`): kunci dulu, lalu baris nominatif dibaca dalam **satu** pernyataan. Parameter (bagian, DSP golongan) hanya diubah di bawah kunci yang sama (R21), jadi tetap konsisten. `bacaTerkunci` hanya dipakai untuk rute baca |
| T19 | `buildXlsx` tidak mendukung sel gabung dan tidak pernah menulis `<f>`. Angka ditulis sebagai angka, dan ada gaya `pct` (0.0%) | `xlsx.js:14–48` | Sel DSP golongan yang di Excel digabung (IPTU+IPDA, BINTARA, …) ditulis di baris pertama kelompok saja. Persen ditulis sebagai angka (R20) |
| T20 | DSP UKP (`sdl_sumda_dsp`) baru menyisipkan baris saat diisi pertama kali (versi 0 = belum ada) dan memakai `version` per butir | `077:32–39`; `ukp.js:258–297` | DSP golongan rekap memakai **tabel sendiri** dengan 13 baris yang langsung diisi migrasi (`dsp NULL`). PUT hanya meng-UPDATE, dengan `version` per butir mengikuti pola UKP (R22) |
| T21 | Sumda punya aturan bahwa "hari ini" dihitung menurut WIB di Postgres, bukan `CURRENT_DATE` | `umum.js:18–22` (`HARI_INI`) | "Bulan berjalan" = `to_char(${HARI_INI}, 'YYYY-MM')` |
| T22 | `kueriNominatif` memeriksa keberadaan bagian di tabel **hidup**, dan semua saringannya merujuk kolom CTE `baris` | `absen.js:91–132`, `:102`; `umum.js:177` (`cariNomorSql('baris', …)`) | Kolom `sdl_sumda_absen_arsip_baris` diberi nama **sama** dengan kolom CTE `baris`, supaya saringan dipakai ulang. Pemeriksaan bagian diberi varian untuk arsip (bagian bisa saja sudah dihapus) |
| T23 | Event audit `subbagsumda.absen.bagian.update` sudah ada dan mencatat `fields` | `absen.js:311, 315` | K10 `bagian.update` cukup memakai event itu. `fields` bisa memuat `dsp_resmi`, `kelompok`, `alias` |
| T24 | `/capabilities` sudah mengembalikan `canManage` | `absen.js:160–163` | Tutup buku = `canManage`. **Tidak ada perubahan** pada `/capabilities` (kontrak sesempit mungkin) |
| T25 | NRP Master unik di antara baris yang belum dihapus, dan satu personel hanya mendapat satu baris penempatan | `068:34–35`; `absen-tempat.js:50–55` | Penghitungan ganda NRP seperti di Excel (T7) **tidak mungkin terjadi** di sistem. Selisih dengan Excel dummy dicatat saja, tidak ditangani khusus (R19) |
| T26 | Nivelering formasi berupa teks bebas ≤ 100 karakter | `102` (`nivelering VARCHAR(100)`), `absen-urai.js:42` | REKAP JABATAN butuh penormal (`III A 1`/`III.A.1` → `IIIA1`) dan kolom "nivelering lain" (R9) |
| T27 | Batas formasi: Σ DSP ≤ 20.000 slot | `absen-urai.js:23` | Baris arsip ≤ 20.000 slot + personel lebih/luar. Batas arsip 40.000 baris (R16) |
| T28 | Express memetakan HEAD ke GET, sehingga rute unduh beraudit bisa menulis audit tanpa ada isi yang terkirim | `absen.js:200–204` | `HEAD /rekap/unduh` → 405 tanpa query dan tanpa audit |
| T29 | Harness golden tidak punya kasus `/subbagsumda/absen*`. `admin/127–128` hanya berubah kalau ada permission baru | `harness/registry.js:159–169` | R5H53 tidak menambah permission, jadi **golden tidak berubah karena R5H53**. (127/128 sudah berubah karena R5H52, dan perekaman ulangnya tetap tugas pemilik) |

### 1. Backend yang diubah

**Hanya Express.** Sejak R6A, `infra/Caddyfile:30–32` (`handle /api/* { reverse_proxy api-express:8080 }`) meneruskan seluruh `/api/*` ke Express, jadi **Caddyfile tidak berubah**. Go sudah pensiun dan `apps/backend/` tidak dibangun.

**`src/app.js` tidak berubah**, karena mount `/subbagsumda/absen` sudah ada (`app.js:185–186`). Rute baru dipasang di dalam router R5H52, **sebelum** `router.use(notFound)` (`absen.js:422–424`):

```js
pasangImporAbsen(router, { pool, need, handle, P })
pasangArsipAbsen(router, { pool, need, handle, json, P })   // R5H53: rekap, DSP golongan, tutup buku
```

#### 1.1 `absen-baca.js` (baru, pemindahan tanpa ubah perilaku)

Supaya `absen-arsip.js` tidak meng-import `absen.js` (yang meng-import balik `absen-arsip.js`), beberapa fungsi dipindah dari `absen.js` ke berkas ini dan diekspor:
- `kueriNominatif` (`:91–132`) mendapat opsi `{ cekBagian(db, id) }`: bawaannya memeriksa tabel hidup (sama dengan sekarang), sedangkan arsip memeriksa `b_id` di baris arsip;
- `RINGKAS_SQL`/`ringkas` (`:134–137`), `barisXlsx` (`:147–153`), `JUDUL_XLSX`/`LEBAR_XLSX` (`:48–50`), dan pembuat nama sheet unik (`:221–227`, menjadi `penamaSheet(cadangan)`);
- `audit()` (`:62–65`).

Regresi: verify r5h52 + x31 tanpa perubahan.

#### 1.2 `src/modules/subbagsumda/absen-rekap.js` (baru, **MURNI**, tanpa DB)

Keputusan desain: **SQL menyediakan baris, JS menghitung rekap.** SQL tetap menempatkan personel ke slot (`PENEMPATAN_CTE`, tidak berubah) dan mengembalikan *seluruh* baris (±4.400) dalam satu pernyataan. Kelima rekap lalu dihitung oleh satu fungsi murni di JS. Alasannya:
1. **Tidak ada penyaringan hak per baris.** Semua pemegang `absen.read` berhak atas seluruh nominatif (K4 R5H52). Hak sudah diputus di SQL sebelum data dibaca (`PERMIT_SQL`). Fungsi rekap hanya mengagregasi himpunan baris yang memang boleh dilihat utuh, bukan menyaring siapa boleh melihat apa. Komentar berkas wajib menegaskan: **bila kelak ada visibilitas per bagian, predikatnya masuk CTE `p`/`f` di `absen-tempat.js`, bukan di fungsi ini.**
2. **Satu rumus untuk "hari ini" dan arsip (K7).** Masukannya berupa larik baris, entah dari CTE hidup atau dari `sdl_sumda_absen_arsip_baris`, sehingga hasilnya identik tanpa dua salinan SQL.
3. **Pencocokan penugasan butuh batas kata Unicode dan "cocok terpanjang".** Di JS hal ini pasti. Regex Postgres bergantung locale (T34 R5H52).
4. **Bisa diuji unit tanpa DB**, dengan hitungan tangan.

Ekspor:
- `RUMUS_VERSI = 1` (disimpan di arsip, K9).
- `KELOMPOK = ['Bag/Dit','Satgaswil','Luar Struktur']`. `kelompokBawaan(nama)`: `kunciNama(nama)` diawali `satgaswil` (batas kata) → Satgaswil; sama dengan `luar struktur` → Luar Struktur; selain itu Bag/Dit. `kelompokEfektif(b) = b.kelompok ?? kelompokBawaan(b.nama)`.
- `PANGKAT_POLRI`: 20 kode urut Excel, dari IRJEN, BRIGJEN | KOMBES, AKBP, KOMPOL | AKP, IPTU, IPDA | AIPTU, AIPDA, BRIPKA, BRIGPOL, BRIPTU, BRIPDA | ABRIP, ABRIPTU, ABRIPDA, BHARAKA, BHARATU, sampai BHARADA. Subtotal `PATI`, `PAMEN`, `PAMA`, `BINTARA`, `TAMTAMA`.
- `PNS_KOLOM`: 16 golongan dari IV/d sampai I/a, dikelompokkan `PNS_IV`, `PNS_III`, `PNS_II`, `PNS_I`.
- `GOLONGAN_DSP`: 13 butir `[kode, label, pangkat[]]`, yaitu `IRJEN`, `BRIGJEN`, `KOMBES`, `AKBP`, `KOMPOL`, `AKP`, `IPTU_IPDA` (IPTU, IPDA), `BINTARA` (6 kode), `TAMTAMA` (6 kode), `PNS_IV`, `PNS_III`, `PNS_II`, `PNS_I` (golongan berawalan yang sesuai). Diuji sama persis dengan isi migrasi 103.
- `NIVELERING_REKAP = ['IB','IIA','IIB1','IIB2','IIB3','IIIA1','IIIA2','IIIB1','IIIB2','IVA','IVB']` + `GRUP_NIVELERING` (judul JENDERAL / KOMBES POL / AKBP MANTAP / AKBP PROMOSI / KOMPOL / AKP / IPDA-IPTU, **pemetaannya dikonfirmasi pemilik**, R9). `normNivelering(s)` = huruf besar, buang spasi, titik, tanda hubung.
- `adaPenugasan(jabatan)`: `kunciNama(jabatan)` memuat kata `penugasan` dengan batas `(^|[^\p{L}\p{N}])…([^\p{L}\p{N}]|$)`.
- `petaTujuan(bagian)` → `{peta: Map(kunci → bagianId), ganda: Set(kunci)}`. Kuncinya `kunciNama` dari nama, nama singkat, dan setiap alias. Kunci yang dimiliki dua bagian masuk `ganda` dan tidak pernah dipetakan (T13/R2).
- `tujuanPenugasan(jabatan, peta)`:
  1. ambil potongan sesudah kecocokan pertama `penugasan\s+(pd|pada)\.?\s+` pada `kunciNama(jabatan)`;
  2. coba kunci dari yang **terpanjang**: cocok bila potongan diawali kunci itu **dan** karakter sesudahnya bukan huruf/angka (akhir, spasi, `)`, `,`, …);
  3. hasil: `{bagianId}`, `{tanpaTujuan:true}`, atau `{ganda:true}`.

  Contoh: `SATGASWIL JAWA BARAT` mengalahkan `SATGASWIL JAWA`, dan `PENUGASAN PD SPRI)` cocok dengan alias `SPRI`.
- `hitungRekap(baris, { bagian, dspGolongan })` → `{ perbagian, perpangkat, detail, jabatan, polwan }`.
  - `baris` = `[{keadaan, grup, b_id, f_id, jabatan, nivelering, p_id, jenis, pangkat, tanda, kel}]`.
  - `bagian` = `[{id, nama, namaSingkat, urutan, dspResmi, kelompok, alias}]`, dalam urutan formasi.
  - `dspGolongan` = `{KODE: number|null}`.
- `lembarRekap(rekap)` → lima sheet `buildXlsx` dengan nama `REKAP PERBAGIAN`, `REKAP PERPANGKAT`, `REKAP DETAIL`, `REKAP JABATAN`, `REKAP POLWAN`. Sel kosong/`null` → `-`. Persen berupa angka.
- `periodeSah(s)` (`^\d{4}-(0[1-9]|1[0-2])$`, tahun 2020–2100).
- `putusanTutup({periode, bulanIni, bulanLalu, terakhir, aktifPeriode, versiKlien, alasan})` → `{mode:'tutup'|'ulang', versi}` atau `HttpError`. Aturannya ada di § 1.4.

**Bentuk tiap rekap** (DSP `null` → `selisih`/`persen` `null`, ditampilkan `-` di UI dan xlsx, K1):

| Jenis | `data` |
|---|---|
| `perbagian` | `items:[{bagianId, nama, namaSingkat, kelompok, jumlah, dspResmi, selisih, pinjamDalam, pinjamLuar, ril, slotFormasi, lowong}]` dalam urutan formasi.<br>`jumlah` = baris berpersonel (terisi + lebih + luar grup 1) di bagian itu (R3).<br>`pinjamDalam` = baris terisi/lebih bagian itu dengan `adaPenugasan(jabatan slot)` (K2, R6).<br>`pinjamLuar` = baris terisi/lebih di bagian **lain** yang `tujuanPenugasan` = bagian ini (K2, R7).<br>`ril = jumlah − pinjamDalam`; `selisih = jumlah − dspResmi`; `slotFormasi` = Σ DSP jabatan (pembanding K1).<br>Kelompok Luar Struktur: hanya `jumlah`, kolom lain `null` (R5).<br>Di luar `items`: `tanpaFormasi:{jumlah}` (R4); `total:{jumlah, dspResmi, dspKosong, selisih, pinjamDalam, pinjamLuar, ril, slotFormasi, lowong}` (R11); `penugasan:{tanpaTujuan:[{bagianId, jabatan, jumlah}], tujuanGanda:[{bagianId, jabatan, jumlah}]}` (≤ 200, berisi nama **jabatan**, bukan nama orang) |
| `perpangkat` | `baris:[{kode, label, golongan, bagDit, satgaswil, luarStruktur, tanpaFormasi, ril}]` (20 Polri);<br>`subtotal:[{kode:'PATI'…'TAMTAMA', …}]`; `golongan:[{kode, label, pangkat[], dsp, ril, selisih, persen}]` (13);<br>`jumlahPolri`; `pns:[{kode:'PNS_IV'…, bagDit, satgaswil, luarStruktur, tanpaFormasi, ril}]`; `jumlahPns`; `lain:{polri, pns, tanpaPangkat}` (R8);<br>`total:{…, dsp, selisih, persen}`.<br>`ril` = bagDit + satgaswil + luarStruktur + tanpaFormasi (R4). `persen = round(ril / dsp × 100, 1)`, `null` bila DSP null atau 0 |
| `detail` | `kolom:[{kode, label, kelompok}]` (20 Polri + 16 PNS, tetap);<br>`items:[{bagianId, nama, kelompok, n:{KODE: jumlah}, subtotal:{PATI…TAMTAMA, PNS_IV…PNS_I}, polri, pns, lainPolri, lainPns, tanpaPangkat, total}]`;<br>`tanpaFormasi:{…}`; `total:{…}` |
| `jabatan` | `nivelering:[11]`, `grup:[{label, nivelering[]}]`;<br>`items:[{bagianId, nama, n:{IB:{tersedia, sisa, pinjam}, …}, lain:{tersedia, sisa}, total:{tersedia, sisa}}]`.<br>`tersedia` = slot (terisi + lowong) bernivelering itu; `sisa` = lowong; `pinjam` = terisi dengan `adaPenugasan` (ditampilkan mulai IIIA1 seperti Excel, tetapi dihitung untuk semua).<br>Bagian tanpa satu pun nivelering yang dikenali tidak tampil (T5). `total:{…}` |
| `polwan` | `pangkat:[{kode, label, bagDit, satgaswil, luarStruktur, tanpaFormasi, jumlah}]` (Polri + golongan PNS yang muncul, urut Excel);<br>`items:[{bagianId, nama, kelompok, polwan, pnsWanita, jumlah}]`; `total:{polwan, pnsWanita, jumlah}`.<br>Sumber: `tanda ∈ {Polwan, PNS Wanita}` (`personel.js:63`), apa adanya |

STATUS (`status_penugasan`) **tidak pernah** dibaca oleh `hitungRekap` (K5). Ini diuji.

#### 1.3 `src/modules/subbagsumda/absen-arsip.js` (baru): rute

`R` = `absen.read`, `M` = `absen.manage`. Pada rute JSON, hak diperiksa **sebelum body dibaca** lewat middleware `hakKelola` (pola `ukp.js:201–203`) yang dipasang **sebelum** `json`. Ini lebih ketat daripada rute JSON R5H52, yang menjalankan `json` lebih dulu.

| Rute | Hak | Isi |
|---|---|---|
| `GET /rekap?jenis=&periode=&versi=` | R | `jenis` wajib, salah satu dari lima. Kunci lain → 400.<br>Tanpa `periode`: `bacaTerkunci` → baca bagian (+ isian 103), DSP golongan, dan `${PENEMPATAN_CTE} SELECT keadaan, grup, b_id::text, f_id::text, jabatan, nivelering, p_id::text, jenis, pangkat, tanda, kel FROM baris ${URUT_SQL}` → `hitungRekap` → kirim `[jenis]`.<br>Dengan `periode`: arsip aktif (atau `versi=n`) → kirim `rekap->jenis` **yang tersimpan**, tanpa menghitung ulang (K9); tidak ada → 404 `arsip_tidak_ada`.<br>Respons: `{jenis, sumber:'hari_ini'\|'arsip', periode, versi, dihitungAt, rumusVersi, parameter:{dspGolongan, bagian:[{id, nama, kelompok, dspResmi}]}, data}` |
| `HEAD /rekap/unduh` | — | 405 + `Allow: GET`, tanpa query/audit (T28) |
| `GET /rekap/unduh?periode=&versi=` | R | Tanpa `periode`: lima sheet rekap (K8), audit `rekap.export {jumlah}`.<br>Dengan `periode`: lima sheet dari `rekap` tersimpan + `Gabungan` + satu sheet per bagian dari baris arsip (`barisXlsx`, nama sheet dari `b_singkat`/`b_nama` arsip, unik, dengan cadangan `Gabungan` dan lima nama REKAP), audit `arsip.export {periode, versi, jumlah}`.<br>Audit ditulis **sebelum** berkas dikirim (gagal → 503). Header `nosniff`, `no-store`, `attachment` (`absen-rekap.xlsx` / `absen-arsip-YYYY-MM.xlsx`).<br>Catatan: impor R5H52 mengabaikan sheet `REKAP*` (`absen-urai.js:48`) dan `Gabungan` bila ada sheet per bagian (R11 R5H52), jadi unduhan arsip tetap bisa diimpor ulang |
| `GET /dsp-golongan` | R | `{items:[{golongan, label, dsp, version, updatedAt}]}` (13, urut `urutan`) |
| `PUT /dsp-golongan` | M (sebelum body) | `{items:[{golongan, dsp: 0–99999\|null, version}]}`, 1–13 butir, unik, kunci butir ketat. Langkahnya: `withTransaction` → `KUNCI_FORMASI` (R21) → baris `FOR UPDATE` → satu saja versi usang → 409 `version_conflict` dan seluruh PUT batal → UPDATE yang berubah (`version+1`, `updated_by/at`). Audit `dsp_golongan.update {golongan:[kode yang berubah], jumlah}` tanpa angka lama/baru (R22) |
| `GET /tutup-buku` | R | `{items:[{periode, versi, aktif, ditutupAt, ditutupOleh:{id, nama}, diganti:{at, oleh}\|null, baris, alasan}], bulanIni, bulanLalu, terakhir}`. Urut periode turun lalu versi turun; maksimal 240 periode × 20 versi. `nama` = `sdl_users.display_name`. `alasan` tampil bagi pemegang R (R15) |
| `POST /tutup-buku` | M (sebelum body) | `{periode, versi, alasan?}`. `versi` = versi aktif yang dilihat klien (`0` = belum pernah ditutup; konkurensi optimistis, R13). Rinci di § 1.4. → 201 `{item}` |
| `GET /tutup-buku/:periode?versi=&bagian=&pangkat=&keadaan=&tanda=&status=&q=&page=&size=` | R | `:periode` tidak sah → 404. Saringan sama dengan `GET /` R5H52 (`kueriNominatif` dengan `cekBagian` arsip), dijalankan atas `(SELECT * FROM sdl_sumda_absen_arsip_baris WHERE arsip_id=$n) baris ORDER BY urut`. Respons `{arsip:{periode, versi, aktif, ditutupAt, ditutupOleh}, items, total, page, size, ringkasan}`, dengan `items` memakai `mapBaris` yang sama |

Semua rute baca memakai `bacaTerkunci` (REPEATABLE READ, READ ONLY, 5 s); kalau waktu habis → 503.

#### 1.4 Tutup buku (`POST /tutup-buku`)

Satu transaksi (`withTransaction`, **READ COMMITTED**, T18):
1. `SET LOCAL statement_timeout='10s'` → `KUNCI_FORMASI` (kunci yang sama dengan mutasi formasi dan impor simpan R5H52, K11).
2. `bulanIni` dan `bulanLalu` dari `HARI_INI` (T21).
3. `terakhir` = `SELECT periode, versi FROM sdl_sumda_absen_arsip WHERE aktif ORDER BY periode DESC LIMIT 1 FOR UPDATE`; `aktifPeriode` = baris aktif untuk periode yang diminta (`FOR UPDATE`).
4. Hasil `putusanTutup`, diperiksa berurutan:

   | Kondisi | Hasil |
   |---|---|
   | `periode` tidak sah | 400 `invalid_input` |
   | `periode > bulanIni` | 400 `periode_masa_depan` |
   | `terakhir` ada dan `periode < terakhir` | 409 `periode_terkunci` |
   | `periode == terakhir` (tutup ulang) | `versiKlien ≠ versi aktif` → 409 `version_conflict`; `alasan` (teks multiline, dirapatkan, 10–500, tanpa kendali/Cf) kosong atau di luar rentang → 400 `alasan_wajib`; versi aktif sudah 20 → 409 `batas_tutup_ulang` (R16); selain itu → `ulang`, `versi+1` |
   | `periode > terakhir` atau belum ada arsip | `versiKlien ≠ 0` → 409 `version_conflict`; `periode` ∉ {`bulanIni`, `bulanLalu`} → 400 `periode_terlalu_lama` (R12); `alasan` opsional ≤ 500 (R14) → `tutup`, versi 1 |

   Klik ganda: permintaan kedua menunggu kunci, lalu melihat versi 1 dengan `versiKlien=0` → 409. Indeks unik `…_aktif_uq` menjadi pagar terakhir (`makeHandle` memetakan 23505 → 409 `version_conflict`).
5. Parameter dibaca dalam satu pernyataan per tabel: bagian (`id, nama, nama_singkat, urutan, dsp_resmi, kelompok, alias`) dan DSP golongan. Formasi kosong → 409 `formasi_kosong` (R24).
6. Baris dibaca dalam **satu** pernyataan: `${PENEMPATAN_CTE} SELECT * FROM baris ${URUT_SQL}`. Lebih dari 40.000 → 409 `arsip_terlalu_besar`.
7. `hitungRekap` → `rekap`. `parameter` = `{bagian:[…, kelompokEfektif, kelompokOtomatis], dspGolongan}`.
8. Kalau `ulang`: `UPDATE sdl_sumda_absen_arsip SET aktif=false, diganti_by=$2, diganti_at=now() WHERE id=$1 AND aktif`. Satu-satunya UPDATE atas arsip di seluruh aplikasi.
9. `INSERT sdl_sumda_absen_arsip … RETURNING id`, lalu `INSERT … SELECT FROM unnest(…)` baris arsip per potongan 5.000 (`urut` = posisi 1..n).
10. Audit `tutup_buku {periode, versi, baris}` atau `tutup_ulang {periode, versi, baris, panjangAlasan}`. **Tanpa isi alasan.**

Ukuran: ±4.400 baris × ±300 B ≈ 1,3 MB per versi; `rekap` JSONB ≈ < 100 KB; 12 periode per tahun ≈ 16 MB.

#### 1.5 `absen.js` (diubah, aditif)

- `mapBagian` (`:139–141`) ditambah `dspResmi` (number|null), `kelompok` (efektif), `kelompokOtomatis` (bool), `alias` (string[]). Berlaku untuk `GET /bagian` (`:167–185`, SELECT `:172` + 3 kolom), `GET /formasi` (`:251–266`), dan respons POST/PATCH bagian (`ambilBagian` `:277–278`).
- `POST /formasi/bagian` (`:282–299`): `body(req, ['nama','namaSingkat','urutan','dspResmi','kelompok','alias'])`.
- `PATCH /formasi/bagian/:id` (`:301–319`): `body(req, [... ,'dspResmi','kelompok','alias','version'])`. Kunci baru yang tidak dikirim = nilai lama (`Object.hasOwn`, T14). Aturan nilai:
  - `dspResmi`: bulat 0–99999 atau `null`;
  - `kelompok`: salah satu dari tiga nilai, atau `null` = otomatis;
  - `alias`: larik ≤ 5 berisi `teks` 2–60 yang dirapatkan, unik dalam satu bagian tanpa peka huruf.

  Di dalam `mutasi()` (kunci formasi): alias atau nama yang bentrok dengan nama, nama singkat, atau alias **bagian lain** (`kunciNama`) → 409 `alias_ganda`. Pemeriksaan yang sama berlaku saat `nama`/`namaSingkat` diubah. Audit `bagian.update {fields, version}` otomatis memuat nama kolom baru (T23).
- `DELETE /formasi/bagian/:id` tidak berubah (alias berupa kolom, tanpa FK; R2).
- `handle`: tidak ada constraint unik baru di tabel bagian.

**Impor R5H52 (`absen-impor.js`) tidak diubah.** Bagian baru dari impor mendapat `dsp_resmi NULL`, `kelompok NULL` (otomatis), dan `alias '{}'`.

### 2. Dampak kontrak API

- **Endpoint lama tidak berubah**, kecuali perubahan aditif yang dicatat di bawah. Ini mencakup 142 endpoint beku, Master Personel, `/capabilities` Absen, impor, dan unduh R5H52.
- **Aditif:**
  - `GET /absen/bagian`, `GET /absen/formasi`, dan respons `POST`/`PATCH /absen/formasi/bagian`: + `dspResmi`, `kelompok`, `kelompokOtomatis`, `alias`.
  - `POST /absen/formasi/bagian` menerima tiga kunci opsional baru.
  - `PATCH /absen/formasi/bagian/:id` menerima tiga kunci opsional baru (**kunci yang tidak dikirim = nilai lama**; `namaSingkat` yang tidak dikirim tetap `''` seperti di R5H52, dicatat sebagai keanehan lama dan tidak diubah). Kode galat baru: 409 `alias_ganda`.
- **Endpoint baru (8 rute):** `GET /rekap`, `HEAD`/`GET /rekap/unduh`, `GET`/`PUT /dsp-golongan`, `GET`/`POST /tutup-buku`, `GET /tutup-buku/:periode`.
- **`apps/backend-express/docs/API-CONTRACT.md`:** bagian baru "## R5H53 — Subbagsumda: Absen tahap 2 (lima rekap + tutup buku bulanan) (2026-12-xx, EXPRESS SAJA)", disisipkan **di atas § R5H52** (`:2518`). Isinya:
  - tabel rute dan hak, kueri yang diterima, bentuk respons kelima rekap (§ 1.2);
  - aturan periode (§ 1.4);
  - kode galat:
    - 400: `invalid_input`, `periode_masa_depan`, `periode_terlalu_lama`, `alasan_wajib`;
    - 404: `arsip_tidak_ada`;
    - 405: `HEAD /rekap/unduh`;
    - 409: `periode_terkunci`, `version_conflict`, `batas_tutup_ulang`, `arsip_terlalu_besar`, `formasi_kosong`, `alias_ganda`;
  - event audit `subbagsumda.absen.{dsp_golongan.update|tutup_buku|tutup_ulang|arsip.export|rekap.export}` dengan metadata daftar putih;
  - paragraf rollback (§ 3).
- **Catatan aditif di § R5H52**: satu baris rujukan ke § R5H53 untuk tiga isian bagian.
- **`DEVIATIONS.md`:**
  - baris tabel **C34** di atas C33 (`:100`);
  - bagian "### C34 — R5H53 Absen tahap 2" di atas "### C33" (`:105`), **ditulis sebelum kode**, berisi T11–T29 dan R yang disetujui. Yang terpenting: R1 (kelompok NULL = otomatis, menyimpang dari "DEFAULT `'Bag/Dit'` + UPDATE"), R2 (alias tanpa CHECK per elemen), R6 (pinjam di dalam ≠ COUNTIF Excel), R13 (`versi` di body POST), R22 (`version` per butir dan nama event `dsp_golongan.update`).
- **Golden harness:** tidak berubah karena R5H53 (T29).

### 3. Rollback (image Express sebelum R5H53 di atas skema 103)

"Kembali ke Go" tidak relevan: Go sudah pensiun dan Caddy tidak punya jalur per prefix. Rollback = men-deploy ulang image dan checkout R5H52.

| Bagian | Perilaku image lama di atas skema 103 |
|---|---|
| Start | Normal. `verify()` hanya memeriksa MANIFEST milik image itu (`src/migrations/index.js:277–288`), jadi 103 yang sudah tercatat tidak dipersoalkan |
| `/absen/rekap*`, `/absen/dsp-golongan`, `/absen/tutup-buku*` | 404 (`router.use(notFound)`, `absen.js:424`) |
| `GET /bagian`, `GET /formasi` | Tiga kolom baru tidak dibaca. Isinya tetap tersimpan |
| `POST /formasi/bagian` lama | Kolom baru terisi `NULL`/`'{}'` = otomatis/kosong. Benar |
| `PATCH /formasi/bagian/:id` lama | UPDATE lama tidak menyentuh kolom baru (`absen.js:312–314`), jadi isinya **tetap**. Frontend R5H53 yang mengirim kunci baru → 400 `invalid_body`, sehingga **frontend wajib ikut di-rollback** (pelajaran R5H52 D4) |
| `DELETE /formasi/bagian/:id` lama | Tetap berfungsi (alias berupa kolom, tanpa FK) |
| Impor lama | Tidak terpengaruh |
| Tabel DSP golongan dan arsip | Diam, data utuh. Tidak ada jalur yang mengubahnya |
| Maju lagi | Tidak ada yang hilang. Rekap "hari ini" dihitung saat dibaca, dan arsip tidak berubah |

Tidak ada migrasi balik. Kalau R5H52 dan R5H53 di-deploy bersama (102 + 103 dalam satu "Izinkan migrasi"), rollback ke image sebelum R5H52 mengikuti § 3 R5H52, dengan tambahan tabel 103 yang diam.

### 4. Migrasi `db/migrations/103_sumda_absen_rekap.sql`

**Keamanan ALTER atas tabel 102.** 102 belum ada di produksi, tetapi sudah diterapkan di DB dev, dan ledger mencatat checksum-nya. Karena itu 102 **tidak boleh diedit**; isian baru masuk berkas baru 103. Semua ADD COLUMN memakai `NULL` atau DEFAULT konstan, jadi hanya perubahan katalog tanpa penulisan ulang tabel. CHECK diperiksa terhadap baris yang ada (≤ 200 baris, semuanya `NULL`/`'{}'` sehingga lolos). Kunci ACCESS EXCLUSIVE hanya sesaat. Urutan MANIFEST menjamin 102 sudah ada lebih dulu.

```sql
-- R5H53 (2026-12-xx): Subbagsumda — Absen tahap 2 (lima rekap + tutup buku bulanan).
-- Dokumen: docs/R5H53-SUMDA-ABSEN-REKAP.md. EXPRESS SAJA (backend Go pensiun sejak R6A).
-- (1) Tiga isian bagian formasi (K1–K3). kelompok NULL = "otomatis dari nama" (dihitung Express, absen-rekap.js
--     kelompokBawaan), sehingga tidak ada pengisian data di migrasi dan bagian baru dari impor otomatis benar (R1).
--     Penjaga safety.js memecah klausa ALTER per koma: CHECK di sini sengaja tanpa koma (BETWEEN, regex, cardinality;
--     preseden 075). Aturan per elemen alias (2-60, rapat, unik lintas bagian) ditegakkan aplikasi di bawah kunci formasi (R2).
-- (2) DSP resmi per golongan rekap (K1, T9): 13 baris tetap, dsp NULL = belum diisi. Terpisah dari sdl_sumda_dsp (UKP).
-- (3) Arsip tutup buku (K4, K9): kepala + baris nominatif beku. Aplikasi hanya pernah menandai versi lama
--     (aktif=false, diganti_*). Tanpa hapus fisik; FK RESTRICT; tanpa CASCADE. b_id/f_id/p_id SENGAJA tanpa FK:
--     arsip harus utuh walau bagian/jabatan/personel kelak dihapus. Nama kolom baris = kolom CTE `baris` (absen-tempat.js).
-- Tanpa permission baru (subbagsumda.absen.read/.manage dari 102). Penjaga safety.js menolak substring "UPDATE ":
-- FK tanpa klausa ON-UPDATE. Nomor 103: 102 = R5H52.

ALTER TABLE sdl_sumda_absen_bagian
  ADD COLUMN dsp_resmi INTEGER CHECK (dsp_resmi BETWEEN 0 AND 99999),
  ADD COLUMN kelompok VARCHAR(13) CHECK (kelompok ~ '^(Bag/Dit|Satgaswil|Luar Struktur)$'),
  ADD COLUMN alias TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(alias) <= 5);

CREATE TABLE sdl_sumda_absen_dsp_golongan (
 golongan VARCHAR(10) PRIMARY KEY CHECK (golongan IN ('IRJEN','BRIGJEN','KOMBES','AKBP','KOMPOL','AKP','IPTU_IPDA',
   'BINTARA','TAMTAMA','PNS_IV','PNS_III','PNS_II','PNS_I')),
 urutan SMALLINT NOT NULL UNIQUE CHECK (urutan BETWEEN 1 AND 13),
 dsp INTEGER CHECK (dsp BETWEEN 0 AND 99999),
 updated_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_at TIMESTAMPTZ,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 CONSTRAINT sdl_sumda_absen_dsp_golongan_pengubah_check CHECK ((updated_by IS NULL) = (updated_at IS NULL))
);
INSERT INTO sdl_sumda_absen_dsp_golongan(golongan, urutan) VALUES
 ('IRJEN', 1), ('BRIGJEN', 2), ('KOMBES', 3), ('AKBP', 4), ('KOMPOL', 5), ('AKP', 6), ('IPTU_IPDA', 7),
 ('BINTARA', 8), ('TAMTAMA', 9), ('PNS_IV', 10), ('PNS_III', 11), ('PNS_II', 12), ('PNS_I', 13)
ON CONFLICT (golongan) DO NOTHING;

CREATE TABLE sdl_sumda_absen_arsip (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 -- Hari pertama bulan (YYYY-MM-01).
 periode DATE NOT NULL CHECK (EXTRACT(DAY FROM periode) = 1 AND periode BETWEEN DATE '2020-01-01' AND DATE '2100-12-01'),
 versi SMALLINT NOT NULL CHECK (versi BETWEEN 1 AND 20),
 aktif BOOLEAN NOT NULL DEFAULT TRUE,
 alasan VARCHAR(500) NOT NULL DEFAULT '',
 jumlah_baris INTEGER NOT NULL CHECK (jumlah_baris BETWEEN 0 AND 40000),
 rumus_versi SMALLINT NOT NULL CHECK (rumus_versi >= 1),
 parameter JSONB NOT NULL CHECK (jsonb_typeof(parameter) = 'object'),
 rekap JSONB NOT NULL CHECK (jsonb_typeof(rekap) = 'object'),
 ditutup_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 ditutup_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 diganti_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 diganti_at TIMESTAMPTZ,
 -- K4: tutup ulang (versi >= 2) wajib beralasan 10-500.
 CONSTRAINT sdl_sumda_absen_arsip_alasan_check CHECK (versi = 1 OR length(btrim(alasan)) BETWEEN 10 AND 500),
 CONSTRAINT sdl_sumda_absen_arsip_diganti_check CHECK ((aktif = (diganti_at IS NULL)) AND ((diganti_at IS NULL) = (diganti_by IS NULL))),
 CONSTRAINT sdl_sumda_absen_arsip_versi_uq UNIQUE (periode, versi)
);
-- K11: satu arsip aktif per periode (dua tutup buku serentak -> satu 23505 -> 409).
CREATE UNIQUE INDEX sdl_sumda_absen_arsip_aktif_uq ON sdl_sumda_absen_arsip(periode) WHERE aktif;

CREATE TABLE sdl_sumda_absen_arsip_baris (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 arsip_id UUID NOT NULL REFERENCES sdl_sumda_absen_arsip(id) ON DELETE RESTRICT,
 urut INTEGER NOT NULL CHECK (urut BETWEEN 1 AND 40000),
 keadaan VARCHAR(6) NOT NULL CHECK (keadaan IN ('terisi','lowong','lebih','luar')),
 slot INTEGER CHECK (slot >= 1),
 grup SMALLINT NOT NULL CHECK (grup IN (0, 1, 2)),
 b_id UUID,
 b_nama VARCHAR(200) NOT NULL DEFAULT '',
 b_singkat VARCHAR(31) NOT NULL DEFAULT '',
 b_urut INTEGER NOT NULL DEFAULT 0,
 f_id UUID,
 f_urut INTEGER,
 jabatan VARCHAR(200) NOT NULL DEFAULT '',
 nivelering VARCHAR(100) NOT NULL DEFAULT '',
 p_id UUID,
 nama VARCHAR(200),
 jenis VARCHAR(8),
 pangkat VARCHAR(200),
 pangkat_label VARCHAR(200),
 nrp VARCHAR(64),
 nip VARCHAR(64),
 tanda VARCHAR(12),
 status_penugasan VARCHAR(30),
 jabatan_lama VARCHAR(200),
 unit_master VARCHAR(200),
 kel SMALLINT NOT NULL DEFAULT 0,
 nil SMALLINT NOT NULL DEFAULT 0,
 CONSTRAINT sdl_sumda_absen_arsip_baris_orang_check CHECK ((p_id IS NULL) = (keadaan = 'lowong')),
 CONSTRAINT sdl_sumda_absen_arsip_baris_urut_uq UNIQUE (arsip_id, urut)
);
CREATE INDEX sdl_sumda_absen_arsip_baris_bagian_idx ON sdl_sumda_absen_arsip_baris(arsip_id, b_id);
```

**Penjaga dan MANIFEST:**
- **`src/migrations/index.js`:** setelah `:170`:
  ```js
  // R5H53: Absen tahap 2 — isian rekap bagian (ADD COLUMN), DSP golongan (13 baris), arsip tutup buku.
  'sql/103_sumda_absen_rekap.sql',
  ```
- **`src/migrations/safety.js`:** di `REVIEWED_ALTERS` (`:186–221`) ditambah `'sql/103_sumda_absen_rekap.sql': ['SDL_SUMDA_ABSEN_BAGIAN']`, dengan komentar "R5H53 K1–K3: tiga isian bagian (ADD COLUMN, CHECK tanpa koma)". **`REVIEWED_STATEMENTS` tidak perlu diubah**, karena tidak ada UPDATE di migrasi (R1). Kalau pemilik memilih alternatif R1 (DEFAULT `'Bag/Dit'` + UPDATE isi awal), barulah ditambah `R5H53_KELOMPOK_SQL` persis, dengan pola R5H37 (`:93–98`):
  ```sql
  UPDATE sdl_sumda_absen_bagian SET kelompok = CASE WHEN lower(nama) LIKE 'satgaswil%' THEN 'Satgaswil'
    WHEN lower(nama) = 'luar struktur' THEN 'Luar Struktur' ELSE 'Bag/Dit' END
  ```
  Dalam hal itu impor juga harus diubah (T13).
- **`test/migrations.test.js`:** kasus baru "R5H53 103" (pola `:754–783`):
  - `migrationSafetyIssue` = `''`;
  - setiap pernyataan cocok `^(ALTER TABLE SDL_SUMDA_ABSEN_BAGIAN ADD COLUMN |CREATE TABLE SDL_SUMDA_ABSEN_|CREATE (UNIQUE )?INDEX SDL_SUMDA_ABSEN_|INSERT INTO SDL_SUMDA_ABSEN_DSP_GOLONGAN\()`;
  - tepat satu ALTER, dengan kolom `['DSP_RESMI','KELOMPOK','ALIAS']`, tanpa `NOW(`/`GEN_RANDOM`;
  - token `SDL_` hanya `SUMDA_ABSEN_*|USERS`; tanpa `CASCADE`/`UPDATE `/`DELETE FROM`/`DROP `/`SDL_PERMISSIONS`;
  - nama indeks unik, dan `SDL_SUMDA_ABSEN_ARSIP_AKTIF_UQ` ada dengan `WHERE AKTIF`;
  - 13 golongan di `INSERT` **sama persis** dengan `GOLONGAN_DSP` di `absen-rekap.js`, dan CHECK `golongan IN (…)` sama;
  - kasus negatif ditolak: `ALTER TABLE sdl_sumda_personel ADD COLUMN x TEXT;`, `ALTER TABLE sdl_sumda_absen_bagian ADD COLUMN x INT, DROP CONSTRAINT y;`, `ALTER TABLE sdl_sumda_absen_bagian ADD COLUMN k VARCHAR(9) CHECK (k IN ('a','b'));` (CHECK berkoma, T12), `UPDATE sdl_sumda_absen_bagian SET kelompok='Satgaswil';`, `DELETE FROM sdl_sumda_absen_arsip;`, FK `ON UPDATE CASCADE`.
- **Test seed:** tidak ada, karena tidak ada permission baru dan `seed-bagrenmin.js` tidak berubah.
- **Gladi:**
  - salinan DB dev (sudah berisi 102 + formasi demo 49 bagian) → `--migrate` dua kali (kedua kalinya no-op) → verify r5h52 + r5h53;
  - DB baru dari nol → `--migrate` → `npm test`;
  - `pg_dump` produksi → database sementara **oleh pemilik**, karena `ssh` diblokir untuk saya.
- **Deploy: ☑ Izinkan migrasi** (102 + 103 bila R5H52 belum di-deploy).

### 5. Otorisasi

- **Engine:** bukan Engine A (`access/policy`) dan bukan Engine B (`unitwork.permit`). Dipakai pola Subbagsumda `permit(pool)` → `PERMIT_SQL` (`umum.js:38–47, 94–100`), sama dengan R5H52.
  - **Kaitan dengan A:** sama-sama mensyaratkan `permission_key`.
  - **Beda dengan A:** tanpa scope, klasifikasi, maupun syarat status.
  - **Kaitan dengan B:** tidak ada.
  - Keputusan diambil di satu `SELECT EXISTS`: user aktif, `NOT must_change_password`, anggota unit `subbagsumda`, grant belum dicabut/kedaluwarsa, role aktif dan bukan superadmin, `NOT EXISTS` user-role superadmin, dan `role_permissions` memuat permission yang diminta.
- **Guard router:** `requireOperational` sudah terpasang di mount (`app.js:186`). Akibatnya Superadmin 403 (termasuk GET dan app demo), `must_change_password` 403, dan CSRF + Origin berlaku untuk semua non-GET.
- **Urutan:** `need()` dipanggil **sebelum** body dibaca (`hakKelola` di depan `json` untuk `PUT /dsp-golongan` dan `POST /tutup-buku`) dan sebelum query data apa pun. Pada GET, `need(R)` adalah pernyataan pertama handler.
- **Matriks:**

| Hak | Permission | Role seed (dari 102) | Rute |
|---|---|---|---|
| R | `subbagsumda.absen.read` | op, staf, kasubbag, kabag | `GET /rekap`, `/rekap/unduh`, `/dsp-golongan`, `/tutup-buku`, `/tutup-buku/:periode` |
| M | `subbagsumda.absen.manage` | op, staf, kasubbag | `PUT /dsp-golongan`, `POST /tutup-buku`, isian baru di `POST`/`PATCH /formasi/bagian` |
| — | — | Superadmin | 403 di semua rute |

- **Scope/klasifikasi:** tidak dipakai (K4 R5H52). Tidak ada predikat visibilitas per baris.
- **Bukti penyaringan di SQL:**
  - hak diputus di `PERMIT_SQL`;
  - penempatan di CTE (`absen-tempat.js`);
  - nominatif arsip disaring, dihitung, dan dipaginasi di `WHERE`/`LIMIT` atas `arsip_baris WHERE arsip_id=$n` (`kueriNominatif`);
  - rekap berupa **agregasi tampilan** di JS atas himpunan baris yang seluruhnya boleh dilihat pemegang R (§ 1.2, alasan 1). Tidak ada yang disaring sesudah SELECT.

  Komentar di `absen-rekap.js` dan `absen-arsip.js` menegaskan: bila kelak ada visibilitas per bagian, predikatnya masuk CTE dan `WHERE arsip_baris`, bukan di JS.
- **Kekekalan arsip:** tidak ada rute PATCH/DELETE untuk arsip. Satu-satunya UPDATE adalah penandaan versi lama di dalam `POST /tutup-buku` (M). Trigger DB tidak dipakai, karena penjaga menolak substring `UPDATE ` dan polanya tidak ada di repo. Pembuktiannya lewat x32.
- **Data sensitif:** arsip memuat nama dan NRP/NIP (sama dengan nominatif, hanya untuk R). Isi alasan, nama orang, NRP/NIP, dan nama bagian/jabatan **tidak pernah** masuk audit, log, maupun badan galat. `EXTRA_GALAT` (`umum.js:49`) tidak diperluas.

### 6. Berkas dibuat / diubah

**Backend** (`apps/backend-express/`, kecuali migrasi):
- **Baru:**
  - `../../db/migrations/103_sumda_absen_rekap.sql`;
  - `src/modules/subbagsumda/absen-rekap.js` (murni), `absen-arsip.js` (rute), `absen-baca.js` (pemindahan § 1.1).
- **Diubah:**
  - `src/modules/subbagsumda/absen.js` (§ 1.5, import dari `absen-baca.js`, `pasangArsipAbsen`);
  - `src/migrations/index.js`, `src/migrations/safety.js`;
  - `test/migrations.test.js`.
- **Tidak diubah:** `src/app.js`, `absen-tempat.js`, `absen-impor.js`, `absen-urai.js`, `src/http/xlsx.js`, `src/cli/seed-bagrenmin.js`, `infra/Caddyfile`.
- **Uji unit:**
  - `test/sumda-absen-rekap.test.js` (baru): `hitungRekap` dengan baris buatan dan hitungan tangan, `adaPenugasan`, `tujuanPenugasan`, `kelompokBawaan`, `normNivelering`, `putusanTutup`, `lembarRekap`, `GOLONGAN_DSP`;
  - `test/sumda-absen-hak.test.js` (diperluas): rute baru tanpa R/M → 403 tanpa query data; `POST /tutup-buku` tanpa M dengan body besar → 403, bukan 413; `HEAD /rekap/unduh` → 405 tanpa query.

**Uji integrasi:**
- **Baru:** `verify/r5h53-sumda-absen-rekap.js`, `security/scenarios/r5h53.js`.
- **Diubah:** `security/index.js` (import + `['x32_r5h53_sumda_absen_rekap_guard', verifyR5H53SumdaAbsenRekap]` setelah `:139`).

**Frontend** (`apps/frontend/src/`, mengikuti `docs/DESIGN-BRIEF.md` dan referensi `design/`):
- **`SumdaAbsenR5H52.tsx`:**
  - `TabAbsen` (`:18`) + `'rekap' | 'tutup'`;
  - pemilihan tab aktif (`:67`) dan tombol tab (`:71–72`): **Rekap** dan **Tutup buku** untuk semua pemegang R;
  - cabang render (`:74–76`);
  - tipe `Bagian`/`BagianFormasi` (`:21, :29`) + 4 field;
  - formulir bagian (`:313–330`): isian DSP resmi (angka/kosong), Kelompok (pilihan "Otomatis (dari nama) · Bag/Dit · Satgaswil · Luar Struktur"), dan Alias (≤ 5 chip, ≤ 60). PATCH hanya mengirim kunci yang diubah.
- **Baru:**
  - `SumdaAbsenRekapR5H53.tsx`: pilihan jenis (5), pilihan periode ("Hari ini" + periode arsip dari `/tutup-buku`), tabel padat seperti Excel (`-` untuk null, angka tabular, subtotal tebal), daftar "Penugasan tanpa tujuan/tujuan ganda", unduh, dan editor DSP golongan pada rekap per pangkat (hanya `canManage`);
  - `SumdaAbsenTutupBukuR5H53.tsx`: daftar periode/versi (ditutup kapan, oleh siapa, jumlah baris, alasan); tombol "Tutup buku [bulan]" atau "Tutup ulang [bulan]" (dialog konfirmasi, alasan wajib 10–500 untuk tutup ulang, mengirim `versi`); "Buka arsip" → nominatif arsip (komponen `NominatifView` dari R5H52 diberi prop `basis` = `/absen` atau `/absen/tutup-buku/:periode`) + unduh.
- **CSS:** `SumdaR5H52.css` diperluas, atau `SumdaR5H53.css` baru bila > 80 baris.
- **`App.tsx`:** tidak wajib berubah. Tab diteruskan apa adanya (`:696`). Deskripsi modul (`:198`) diperbarui dengan menyebut rekap dan tutup buku.

**Dokumen:**
- `apps/backend-express/docs/API-CONTRACT.md` (§ R5H53 di atas `:2518`);
- `DEVIATIONS.md` (C34, sebelum kode);
- `docs/R2D5-SECURITY-TESTS.md` (x32, 53/53);
- `apps/backend-express/docs/MIGRATION-PLAN.md` (daftar domain, "R5H53 Absen tahap 2", migrasi s.d. 103);
- dokumen ini;
- CLAUDE.md (jumlah berkas SQL dan tabel, 53/53, x32), **dengan izin pemilik** (R25).

### 7. Pengujian

#### 7.1 `verify/r5h53-sumda-absen-rekap.js`

Data uji memakai bagian berawalan `UJI-R5H53 `, termasuk `UJI-R5H53 SATGASWIL A`, `UJI-R5H53 SATGASWIL A BARAT`, dan `UJI-R5H53 LUAR STRUKTUR`, serta personel `awalanUji('53')`/`nrpUji` (`verify/sumda-nomor-uji.js`). Data dibersihkan di awal dan akhir dengan urutan baris arsip uji → arsip uji → formasi → bagian → personel → audit.

DB dev bersama berisi Master sungguhan, jadi:
- (a) angka rekap dibandingkan **per bagian uji**, dan
- (b) arsip uji memakai periode **dua bulan lalu** yang ditulis langsung lewat SQL hanya untuk menyiapkan keadaan "sudah ditutup", karena aturan periode mencegah membuat periode lampau lewat API. Setelah itu baris arsip uji dihapus lewat SQL verify. Pengecualian ini dicatat di kepala berkas, dan R5H52 punya preseden pembersihan serupa.

Kalau DB dev sudah punya arsip asli, langkah tutup buku via API dilewati dengan pesan jelas (tidak pernah menutup buku produksi-semu tanpa sengaja).

- **A. Hak dan bentuk:**
  - kabag: semua GET 200, PUT/POST 403;
  - akun Binfung 403; Superadmin 403;
  - kunci kueri/body asing → 400; `jenis` asing → 400.
- **B. Isian bagian:**
  - kelompok otomatis dari nama (`SATGASWIL …` → Satgaswil, `LUAR STRUKTUR` → Luar Struktur, lainnya → Bag/Dit) dan `kelompokOtomatis:true`;
  - PATCH kelompok, lalu `null` → kembali otomatis;
  - PATCH tanpa kunci baru → nilai lama tetap;
  - `dspResmi` −1, 100000, atau `"5"` → 400;
  - alias 6 butir, 61 karakter, atau bidi → 400;
  - alias = nama bagian lain → 409 `alias_ganda`;
  - impor (berkas buatan) membuat bagian `… SATGASWIL …` → kelompok otomatis Satgaswil tanpa disentuh.
- **C. Lima rekap (hitungan tangan):**
  - **perbagian:** jumlah = terisi + lebih + luar; DSP resmi dan ±; DSP null → `selisih:null`; pinjam di dalam (`… (PENUGASAN PD SPRI)`, `penugasan pada  bagops`); pinjam di luar lewat nama, nama singkat, dan alias tanpa peka huruf, dengan cocok terpanjang (`SATGASWIL A BARAT` vs `SATGASWIL A`); kata `PENUGASANX` tidak dihitung; slot lowong berpenugasan tidak dihitung (R6); penugasan ke bagian sendiri tidak masuk pinjam di luar (R7); tujuan tak dikenal masuk `penugasan.tanpaTujuan`; Luar Struktur hanya `jumlah`; `tanpaFormasi`;
  - **perpangkat:** Bag/Dit, Satgaswil, Luar Struktur, Tanpa formasi; subtotal; DSP golongan; `persen` 1 desimal; DSP 0 atau null → `null`; KOMJEN dan IV/e → `lain`;
  - **detail:** matriks dan total = jumlah baris berpersonel;
  - **jabatan:** tersedia/sisa/pinjam per nivelering (`III A 1` = `IIIA1`), nivelering lain, bagian tanpa nivelering tidak tampil;
  - **polwan:** Polwan dan PNS Wanita per kelompok dan per bagian;
  - mengubah `status_penugasan` personel uji tidak mengubah satu angka pun (K5).
- **D. DSP golongan:**
  - GET 13 butir urut;
  - PUT dua butir → `version+1`; butir usang → 409 dan tidak ada yang berubah; `null` boleh;
  - audit tanpa angka.
- **E. Tutup buku** (pada DB dev tanpa arsip):
  - `POST {periode: bulanIni, versi: 0}` → 201; arsip `rekap` = `GET /rekap` hari ini sesaat sebelumnya (kelima jenis, `deepEqual`); `jumlah_baris` = jumlah baris CTE;
  - sesudahnya Master, formasi, DSP golongan, dan alias diubah → `GET /rekap?periode=` dan `GET /tutup-buku/:periode` **tidak berubah**;
  - tutup ulang tanpa alasan → 400 `alasan_wajib`; alasan 9 karakter → 400; alasan valid dengan `versi` usang → 409; alasan valid → 201 versi 2; versi 1 `aktif=false` tetap ada dan terbaca lewat `?versi=1`;
  - periode bulan depan → 400 `periode_masa_depan`;
  - periode lebih lama dari yang terakhir ditutup (arsip SQL uji) → 409 `periode_terkunci`;
  - tiga bulan lalu tanpa arsip → 400 `periode_terlalu_lama`;
  - **balapan:** dua `POST` serentak `{versi:0}` → tepat satu 201 dan satu 409.
- **F. Nominatif arsip:** saringan `bagian`, `pangkat`, `keadaan`, `tanda`, `status`, `q`, dan paginasi sama perilakunya dengan `GET /` (bandingkan dengan arsip yang baru ditutup sebelum Master diubah); bagian yang sudah dihapus tetap bisa disaring di arsip.
- **G. Unduh:**
  - hari ini → tepat lima sheet bernama `REKAP …`;
  - arsip → lima sheet + `Gabungan` + sheet per bagian dengan nama unik ≤ 31;
  - tidak ada `<f>`; sel null `-`;
  - audit `rekap.export`/`arsip.export` ada; `HEAD` 405 tanpa audit;
  - **round-trip:** unduhan arsip diimpor (pratinjau saja) → sheet `REKAP*` diabaikan, `formasiBerubah=0`.
- **H. Pembanding dummy (lokal, opsional):** dengan `SDL_R5H53_PERBANDINGAN=1` di DB dev berformasi DESEMBER, REKAP JABATAN `tersedia` per bagian dicetak untuk dibandingkan manual dengan Excel. Angka ini seharusnya sama, karena slot berasal dari impor. Selisih rekap lain dicatat sebagai T7/T25. Berkas `panduan/` tidak pernah di-commit.
- **K. Audit:** regex pada `metadata` `subject_type='subbagsumda.absen'` sejak mulai uji: tanpa isi alasan, nama uji, NRP uji, nama bagian/jabatan, dan alias.

#### 7.2 Skenario `x32_r5h53_sumda_absen_rekap_guard` (`security/scenarios/r5h53.js`)

Role uji terisolasi `br_r5h53_kelola` (R+M), `br_r5h53_baca` (R), dan `br_r5h53_m` (M). Akun luar unit memakai grant `subbagren`. CAPTCHA dimundurkan seperti `r5h52.js:59–60`.

- **Guard tanpa jejak di 8 rute baru:**
  - anonim 401;
  - Superadmin 403 termasuk GET dan app demo;
  - grant unit lain, tanpa keanggotaan unit, `must_change_password` → 403;
  - tidak ada baris arsip, audit, maupun perubahan DSP baru.
- **Matriks:**
  - R saja: `PUT /dsp-golongan`, `POST /tutup-buku`, dan PATCH bagian dengan kunci baru → 403;
  - M saja: semua GET 403;
  - `POST /tutup-buku` tanpa M dengan body 1 MB → **403, bukan 413** (hak sebelum body).
- **CSRF/Origin:** PUT/POST/PATCH tanpa token atau dengan Origin asing → 403.
- **Masukan jahat:**
  - kunci asing, `__proto__`/`constructor`;
  - bidi, zero-width, dan NUL di alias dan alasan;
  - `periode` `2026-13`, `2026-1`, `../x`, larik → 400/404;
  - `versi` negatif atau string → 400;
  - `jenis` asing; `dsp` di luar rentang atau string; 14 butir DSP golongan; golongan asing.
- **Kekekalan:** `PATCH`/`DELETE`/`PUT /tutup-buku/:periode` dan `/tutup-buku` → 404/405; tidak ada rute yang mengubah `arsip_baris` (hitung baris dan hash isi sebelum/sesudah seluruh skenario).
- **Kerahasiaan alasan:** alasan berpenanda unik tidak muncul di `sdl_audit_events`, badan galat 400/409, maupun log yang ditangkap. Alasan **muncul** di `GET /tutup-buku` bagi R (R15).
- **Unduh:** `Content-Disposition` aman, `nosniff`, `no-store`, tanpa `<f>`, `HEAD` 405 tanpa audit.
- **Pencabutan:** grant kedaluwarsa, role nonaktif, permission dicabut → seketika 403 di `POST /tutup-buku` dan `GET /rekap`.
- **Hitungan suite:** 52 → **53/53**.

#### 7.3 Uji mutasi (dijalankan lalu dibatalkan, hasil dicatat di C34)

| Mutasi | Harus merah |
|---|---|
| Buang `need(M)` (`hakKelola`) di `POST /tutup-buku` | x32 (R saja → 201) + `sumda-absen-hak.test.js` |
| Pindahkan `hakKelola` sesudah `json` | x32 (413 menggantikan 403) + uji unit hak |
| Buang syarat alasan pada tutup ulang | verify E + uji unit `putusanTutup` |
| Izinkan `periode < terakhir` | verify E (`periode_terkunci`) + uji unit |
| Abaikan `versi` klien | verify E (balapan dan versi usang) |
| `GET /rekap?periode=` menghitung ulang dari parameter hidup | verify E (DSP golongan diubah sesudah tutup) |
| Pinjam di luar menghitung bagian sendiri, atau slot lowong masuk pinjam di dalam | uji unit rekap + verify C |
| Pencocokan tujuan tanpa batas kata atau tanpa urutan terpanjang | uji unit (`SATGASWIL A BARAT`, `PENUGASANX`) |
| `hitungRekap` membaca `status_penugasan` | verify C (K5) |

#### 7.4 Regresi dan browser

- `npm test` (migrasi, unit baru) dan `node --check` pada berkas yang berubah.
- `npm run verify`.
- **verify r5h52** (wajib: pemindahan `absen-baca.js`, `mapBagian` aditif, impor membuat bagian dengan kolom baru), lalu r5h33, r5h37.
- `bash scripts/security-test-express.sh` → 53/53 (x31 harus tetap hijau).
- Frontend `npm run build`.
- **Browser** (HTTPS, akun seed sesudah ganti password, Edge 1440 dan 390):
  - op: isi DSP resmi, kelompok, dan alias di Formasi → lima rekap → DSP golongan → unduh → tutup buku → ubah satu personel → arsip tetap → tutup ulang dengan alasan;
  - kabag: Rekap dan Tutup buku hanya-baca, tanpa tombol.
- **Harness golden:** tidak dijalankan untuk R5H53 dan tidak ada yang berubah karena R5H53 (T29). `admin/127–128` tetap tugas rekam ulang pemilik karena R5H52.

### 8. Urutan kerja (satu irisan tuntas: route → authz → handler → test)

1. DEVIATIONS **C34** (T11–T29 + R yang disetujui), **sebelum kode**.
2. Migrasi 103 + MANIFEST + `safety.js` + `test/migrations.test.js` → `npm test` hijau → gladi di salinan dev (dua kali `--migrate`).
3. `absen-baca.js` (pemindahan) → verify r5h52 + x31 tetap hijau.
4. Isian bagian di `absen.js` → verify B.
5. `absen-rekap.js` + `test/sumda-absen-rekap.test.js` (hitungan tangan dulu).
6. `absen-arsip.js`: `GET /rekap` hari ini + DSP golongan → uji hak → verify A, C, D.
7. Tutup buku + nominatif arsip + rekap arsip → verify E, F.
8. Unduh (+ HEAD 405) → verify G, K.
9. x32 + uji mutasi § 7.3.
10. Frontend: 2–3 arah wireframe Rekap dan Tutup buku untuk persetujuan pemilik (DESIGN-BRIEF) → implementasi → `npm run build` → browser 1440/390.
11. Dokumen: API-CONTRACT, R2D5, MIGRATION-PLAN, dokumen ini; CLAUDE.md setelah izin pemilik.
12. `/verifikasi`, lalu `/review`.

### 9. Risiko dan keputusan baru untuk pemilik (dengan rekomendasi)

| # | Hal | Rekomendasi |
|---|---|---|
| R1 | Isi awal `kelompok` (dokumen `/fitur`: DEFAULT `'Bag/Dit'` + UPDATE dari nama) | **`kelompok NULL` = otomatis dari nama**, dihitung di satu fungsi. Tanpa UPDATE di migrasi (tidak perlu entri `REVIEWED_STATEMENTS`), dan bagian baru dari impor langsung benar (T11, T13). Mengisi kelompok secara manual "mengunci" nilainya, dan pilihan "Otomatis" mengembalikannya |
| R2 | Bentuk penyimpanan alias | **Kolom `TEXT[]`** dengan CHECK `cardinality ≤ 5` (tanpa koma, T12). Aturan elemen (2–60, rapat, tanpa Cf) dan keunikan lintas nama/nama singkat/alias bagian lain ditegakkan aplikasi di bawah kunci formasi (409 `alias_ganda`). Bentrok yang lolos (mis. lewat impor) tidak dihitung dan dilaporkan sebagai `tujuanGanda`. Alternatifnya tabel alias terpisah dengan indeks unik, tetapi itu membuat `DELETE /formasi/bagian` harus menghapus alias lebih dulu dan menyulitkan rollback |
| R3 | Arti `JUMLAH` di REKAP PERBAGIAN | Semua personel yang bagian Master-nya cocok dengan bagian itu: **terisi + lebih + di luar formasi** (padanan `COUNTA(NRP)` per sheet) |
| R4 | Personel di bagian Master tanpa formasi | Baris/kolom **"Tanpa formasi"** sendiri di kelima rekap, ikut TOTAL dan RIL per pangkat, supaya total = Master aktif. Idealnya bernilai 0 setelah formasi lengkap |
| R5 | Bagian berkelompok Luar Struktur di REKAP PERBAGIAN | Mengikuti Excel: **hanya `JUMLAH`**, kolom lain `-`. Di rekap per pangkat dan Polwan dihitung biasa di kolom Luar Struktur (K3) |
| R6 | Pinjam di dalam: Excel `COUNTIF` ikut menghitung slot lowong, K2 menyebut "terisi" (T16) | **Ikuti K2**: hanya slot berpersonel (terisi/lebih). Selisih dengan Excel dicatat di C34 |
| R7 | Pinjam di luar ke bagian sendiri, dan tujuan tak dikenal | Penugasan ke bagian sendiri **tidak** dihitung sebagai pinjam di luar (K2: "bagian lain"). Tujuan tak dikenal atau ganda dilaporkan (nama jabatan + jumlah) supaya operator menambah alias |
| R8 | Pangkat/golongan di luar daftar Excel (KOMJEN, JENDERAL, IV/e, kosong, tak dikenal) (T17) | Kolom **"Lain"** (Polri masuk JUMLAH POLRI, PNS masuk JUMLAH PNS, tanpa pangkat hanya masuk TOTAL), ditampilkan hanya bila > 0. Tanpa DSP golongan |
| R9 | Nivelering di REKAP JABATAN | Dinormalkan (huruf besar, tanpa spasi/titik/tanda hubung). Nilai di luar 11 kode → kolom "lain". Pemetaan grup **dibaca dari judul baris 4–5 sheet REKAP JABATAN** (dicek 2026-12-13): JENDERAL = IB, IIA · KOMBES POL = IIB1, IIB2, IIB3 · AKBP MANTAP = IIIA1 · AKBP PROMOSI = IIIA2 · KOMPOL = IIIB1, IIIB2 · AKP = IVA · IPDA/IPTU = IVB. Kolom PINJAM JABATAN mulai IIIA1, sama dengan Excel |
| R10 | DSP golongan: per periode atau satu nilai | **Satu nilai yang berlaku**, diubah kapan saja oleh M, dan **dibekukan ke `parameter` arsip** saat tutup buku. Arsip lama tidak ikut berubah |
| R11 | Total DSP bila sebagian kosong | Σ nilai yang terisi + `dspKosong` (jumlah bagian/golongan kosong) ditampilkan sebagai catatan. Semua kosong → `-` |
| R12 | Periode yang boleh ditutup pertama kali | **Bulan berjalan atau bulan lalu** (menurut WIB), asal lebih baru dari periode terakhir yang ditutup. Isi arsip tetap keadaan **saat tombol ditekan**, dan `ditutupAt` menandainya. Bulan yang terlewat (mis. Nov saat Des sudah ditutup) tidak bisa ditutup lagi, dan UI memperingatkan sebelum menutup bulan yang melompati bulan belum ditutup |
| R13 | Konkurensi tutup buku (K11: "satu 409") | Body memuat **`versi`** (versi aktif yang dilihat klien; 0 = belum ada). Berbeda → 409 `version_conflict`. Tanpa ini, klik kedua akan dibaca sebagai tutup ulang (400), bukan 409 |
| R14 | Alasan pada tutup pertama | **Opsional** (≤ 500) sebagai catatan. Wajib 10–500 hanya untuk tutup ulang (CHECK DB + aplikasi) |
| R15 | Alasan tutup ulang di UI | **Ditampilkan** di daftar versi bagi pemegang `absen.read`, karena merupakan catatan operasional. Tetap **tidak** masuk audit (hanya panjangnya), log, maupun badan galat |
| R16 | Batas arsip | ≤ 20 versi per periode (409 `batas_tutup_ulang`), ≤ 40.000 baris per arsip (409 `arsip_terlalu_besar`), dan **tanpa batas jumlah periode** (≈ 1,3 MB per versi, ≈ 16 MB per tahun). Retensi tidak terbatas sampai pemilik menentukan |
| R17 | Penghapusan arsip | **Tidak ada rute hapus.** Arsip memuat nama dan NRP/NIP secara permanen. Penghapusan (mis. salah tutup) hanya oleh DBA atas permintaan pemilik, di luar aplikasi |
| R18 | Rekap arsip: disimpan atau dihitung ulang | **Disimpan** (K9) bersama `rumus_versi`. Perbaikan rumus kelak tidak mengubah arsip lama, dan versi lama tetap bisa dibuka lewat `?versi=` |
| R19 | NRP ganda (T7) | Tidak ditangani khusus: di sistem satu personel = satu baris (NRP Master unik, T25). Selisih dengan Excel dummy (50 NRP unik) dicatat di verify H, dan patokan verify memakai data buatan |
| R20 | Sel gabung DSP golongan di unduhan | Tidak digabung (`buildXlsx` tidak mendukungnya, T19). DSP, ±, dan % ditulis di baris pertama tiap golongan, baris lain kosong. % ditulis sebagai angka 1 desimal |
| R21 | `PUT /dsp-golongan` dan PATCH isian bagian | Keduanya memegang **kunci formasi** yang sama dengan tutup buku, supaya parameter yang dibekukan konsisten (T18) |
| R22 | Bentuk `PUT /dsp-golongan` (`/fitur`: satu `version` untuk semua) dan nama event (`dsp.update`) | **`version` per butir** (pola UKP `ukp.js:258–297`, satu usang → semua batal). Event **`dsp_golongan.update`** supaya tidak tertukar dengan DSP jabatan formasi R5H52 |
| R23 | `GET /rekap?periode=` untuk periode yang belum ditutup | 404 `arsip_tidak_ada`. UI hanya menawarkan periode yang ada di `/tutup-buku` |
| R24 | Tutup buku saat formasi kosong | 409 `formasi_kosong`. Arsip tanpa formasi tidak bermakna |
| R25 | Angka di CLAUDE.md (jumlah berkas SQL dan tabel, suite 53/53, daftar x32) | Diperbarui **dengan izin pemilik**, setelah R5H52 masuk `main` |

**Risiko teknis:**
- (a) **Penamaan tujuan penugasan.** Teks jabatan yang tidak memakai nama, nama singkat, atau alias membuat "pinjam di luar" kurang hitung. Mitigasinya daftar `tanpaTujuan`/`tujuanGanda` di rekap per bagian dan isian alias.
- (b) **Snapshot basi** bila tutup buku memakai REPEATABLE READ sesudah menunggu kunci (T18). Mitigasinya READ COMMITTED dengan pembacaan baris dalam satu pernyataan sesudah kunci, dan parameter hanya diubah di bawah kunci yang sama. Dibuktikan verify E (balapan dengan impor/PATCH).
- (c) **Arsip besar dan transaksi panjang** (±4.400 baris + `unnest` per 5.000, `statement_timeout` 10 s). Kunci formasi dipegang sebentar, sehingga impor/ubah formasi pada saat yang sama menunggu, bukan gagal.
- (d) **Data pribadi permanen** di arsip (R17). Akses hanya untuk `absen.read`, dan unduhan diaudit sebelum dikirim.
- (e) **Rollback** membutuhkan frontend ikut kembali (body ketat PATCH bagian, § 3).
- (f) **Bergantung pada R5H52 yang belum di-merge.** Perubahan R5H52 saat review (nomor migrasi, `PENEMPATAN_CTE`, `kueriNominatif`) harus di-rebase ke sini sebelum `/implementasi`. Nomor 103/x32/C34 menyesuaikan.
- (g) Selisih dengan dokumen `/fitur` (R1, R2, R6, R13, R22) dicatat di C34 supaya tidak dianggap penyimpangan diam-diam.
