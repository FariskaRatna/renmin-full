# R5H53 — Subbagsumda: Absen tahap 2 (lima rekap + tutup buku bulanan)

Status: **`/fitur` selesai (2026-12-13).** Lima keputusan K1–K5 disetujui pemilik sesuai saran ("oke ikut saran semua").
Berikutnya `/rencana`. Belum ada kode. Ditumpuk di atas R5H52 (`feat/r5h52-sumda-absen`, belum di-merge).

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
