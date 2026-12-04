# R5H36 — Subbagsumda: modul Pengadaan barang dan jasa

Status: **diimplementasikan 2026-12-04 mengikuti mockup** (`docs/reference/sumda-pengadaan.html`), atas arahan pemilik
"gas dibuat sesuai dengan mockupnya". Migrasi **076**. Verify 90/90. **Menunggu persetujuan UI pemilik** dan /verifikasi + /review.
Keputusan akhir: lihat [Hasil implementasi](#hasil-implementasi-2026-12-04), yang mengungguli usulan K8–K29 di bawah.
Ruang kerja: **Pengadaan** (R5H35). Modul ini menggantikan pesan "Modul Pengadaan belum tersedia"
(`SumdaPengadaanR5H35`).

Acuan tampilan dan alur: mockup pemilik `docs/reference/sumda-pengadaan.html` (eyebrow
"SUBBAGSUMDA / PAUR III / PENGADAAN"). Data model, tahapan, status, dan aturan formulir diambil dari mockup.
Gaya visualnya (hero bergradasi, kartu KPI dekoratif) **disesuaikan ke sistem desain SDL** sesuai
`docs/DESIGN-BRIEF.md`: halaman kerja memakai tabel/daftar dan kelas `sdl-sumda`.

## Kebutuhan (kata pemilik)

> "untuk pengadaan itu kamu bisa bantu menyesuaikan seperti yang di sumda-pengadaan.html itu ya, taruh di bagian
> pengadaan di sumbda"

Jawaban pemilik (2026-12-03), semuanya opsi yang direkomendasikan:

1. **Hak akses** — permission baru khusus pengadaan.
2. **Dokumen** — metadata plus unggah PDF. BAST wajib ada sebelum paket berstatus Selesai.
3. **Referensi REN** — teks manual dulu. Paket selesai **tidak** membuat aset di Inventaris secara otomatis.
4. **Status** — ikuti mockup, tanpa persetujuan Kasubbag.

## Keputusan

| # | Hal | Keputusan | Sumber |
|---|---|---|---|
| K1 | Penempatan | Ruang kerja Pengadaan. Sidebar: **Dashboard Pengadaan · Daftar Pengadaan · Dokumen Pengadaan · Laporan & Rekap**, plus Persuratan & Arsip (R5H35 K3). Alamat `/subbagsumda/pengadaan[/dashboard\|paket\|dokumen\|laporan][/<id>]` | Mockup + R5H35 |
| K2 | Hak | Permission baru **`subbagsumda.pengadaan.read`** dan **`subbagsumda.pengadaan.manage`**. `manage` untuk `br_op_subbagsumda`, `br_staf_subbagsumda`, `br_kasubbagsumda`; `read` untuk `br_kasubbagsumda` dan `br_kabagrenmin`. Superadmin ditolak (guard operasional). `manage` juga memberi hak baca | Pemilik (1) |
| K3 | Data paket | Nomor `ADA-YYYY-NNN` dibuat server, berurutan per tahun. Field: nama paket · jenis (`Barang`/`Jasa`) · referensi REN (teks bebas, opsional) · nilai (rupiah, bilangan bulat ≥ 0) · penanggung jawab (teks) · penyedia (teks, opsional) · tanggal mulai · target selesai (≥ mulai) · catatan | Mockup |
| K4 | Tahapan | 0 Persiapan · 1 Pemilihan / Proses · 2 Kontrak / Pesanan · 3 Pelaksanaan · 4 Serah Terima. Tahap boleh maju atau mundur (koreksi). Setiap perubahan dicatat di riwayat | Mockup |
| K5 | Status | `Persiapan` · `Berjalan` · `Tertunda` · `Selesai` · `Dibatalkan`. **Tanpa persetujuan Kasubbag**: siapa pun yang memegang `manage` boleh mengubahnya | Pemilik (4) |
| K6 | Aturan Selesai | Paket hanya boleh Selesai lewat **Serah Terima**, dengan syarat: progres fisik 100%, tanggal serah terima terisi, dan **minimal satu dokumen berjenis "Serah terima" (BAST) berlampiran PDF**. Serah terima otomatis mengisi tahap 4 dan status Selesai. Mengubah status langsung ke Selesai lewat formulir progres ditolak `400` | Mockup + Pemilik (2) |
| K7 | Aturan Dibatalkan | Wajib alasan (catatan tidak kosong). Paket Selesai atau Dibatalkan **terkunci**: tidak bisa diubah kecuali dibuka kembali (lihat K8) | Mockup; penguncian = usulan |
| K8 | Membuka kembali | Usulan: **Kasubbagsumda** boleh membuka kembali paket Selesai/Dibatalkan ke status Berjalan dengan alasan, dan peristiwanya tercatat di riwayat. Ini bukan persetujuan, hanya jalan keluar kalau salah input. Alternatifnya: paket terkunci permanen | **Usulan, perlu jawaban** |
| K9 | Dokumen | Metadata: nama · nomor · jenis (`Persiapan`, `Pemilihan / Proses`, `Kontrak`, `Pelaksanaan`, `Serah terima`, `Lainnya`) · tanggal, ditambah lampiran PDF. Memakai helper bersama `lampiran.js`: maks 5 MB per berkas, maks 10 lampiran per paket, disegel `SDL_EVIDENCE_KEY`, disimpan lewat `src/storage/files.js` (DB atau RustFS). Dokumen boleh dicatat tanpa PDF, **kecuali** BAST untuk syarat K6 | Pemilik (2) |
| K10 | Referensi REN | Teks manual. Tidak ada kunci asing ke data SUBBAGREN. Tidak ada pembuatan aset Inventaris otomatis; teks "Alur REN → ADA → LOG" di mockup menjadi keterangan saja | Pemilik (3) |
| K11 | Riwayat | Setiap buat/ubah/tahap/status/serah terima/dokumen/buka kembali dicatat (waktu, aktor, ringkasan) dan ditampilkan di tab Riwayat Aktivitas. Ditambah audit trail umum | Mockup |
| K12 | Dashboard | Ringkasan: total paket, berjalan, perlu perhatian, selesai. "Perlu perhatian" = belum Selesai/Dibatalkan dan (lewat target, **atau** target ≤ 14 hari dengan fisik < 100%, **atau** Tertunda). Daftar "Yang perlu ditindaklanjuti" berupa tabel, grafik paket per status dan per tahap berupa batang sederhana (pola R5H32) | Mockup; ambang 14 hari = usulan |
| K13 | Daftar | Cari (nomor/nama/penyedia/referensi) · filter status, jenis, tahap, bulan target · paginasi server · ekspor CSV (helper `csv.js`, kebal formula) | Mockup |
| K14 | Laporan & Rekap | Register paket (CSV), rekap status (jumlah dan nilai per status), daftar serah terima. Juga masuk Laporan & Analitik Subbagsumda (R5H32) sebagai modul ekspor `pengadaan`, ditampilkan di ruang kerja Pengadaan | Mockup |
| K15 | Hapus | Tidak ada hapus paket (jejak pengadaan). Salah input → Dibatalkan dengan alasan. Dokumen boleh dihapus selama paket belum terkunci, kecuali BAST pada paket Selesai | Usulan |

## Alur

```
Registrasi paket (Persiapan, tahap 0)
  └─► Perbarui progres: tahap 0–3, fisik %, status Berjalan/Tertunda, catatan
        ├─► tambah dokumen (+PDF) kapan saja selama belum terkunci
        ├─► Batalkan (alasan wajib) ──► Dibatalkan [terkunci]
        └─► Serah terima (fisik 100% + BAST ber-PDF) ──► tahap 4, Selesai [terkunci]
                                                     └─► (K8) Kasubbag buka kembali → Berjalan
```

## Backend yang melayani

**Express saja.** Sejak R6A `infra/Caddyfile` meneruskan seluruh `/api/*` ke `api-express`; backend Go sudah pensiun,
jadi tidak ada sisi Go yang perlu disamakan dan tidak ada rollback ke Go untuk prefix ini.

## Endpoint baru

Semua di bawah `/api/v1/subbagsumda/pengadaan`, di balik `AuthorizeOperational`. Non-GET wajib CSRF.

| Metode | Jalur | Hak | Isi |
|---|---|---|---|
| GET | `/capabilities` | — | `canRead`, `canManage`, `canReopen`, opsi (jenis, tahap, status, jenis dokumen) |
| GET | `/ringkasan` | read | angka dashboard, daftar perlu tindak lanjut, per status/tahap |
| GET | `/` | read | daftar berpaginasi dan berfilter (K13) |
| POST | `/` | manage | registrasi paket |
| GET | `/:id` | read | detail, dokumen (tanpa isi berkas), riwayat |
| PATCH | `/:id` | manage | ubah data paket (K3), ditolak `409` bila terkunci |
| POST | `/:id/progres` | manage | tahap, fisik, status (bukan Selesai), catatan; Dibatalkan wajib alasan |
| POST | `/:id/serah-terima` | manage | tanggal + catatan, syarat K6 |
| POST | `/:id/buka-kembali` | Kasubbag (K8) | alasan wajib; hanya bila K8 disetujui |
| POST | `/:id/dokumen` | manage | metadata + PDF opsional (multipart) |
| DELETE | `/:id/dokumen/:dokId` | manage | sesuai K15 |
| GET | `/:id/dokumen/:dokId/berkas` | read | unduh PDF (`Content-Disposition` aman) |
| GET | `/dokumen` | read | register dokumen lintas paket |
| GET | `/ekspor.csv` | read | register paket (K14) |

Semua endpoint baru dicatat di `apps/backend-express/docs/API-CONTRACT.md`. Endpoint lama tidak berubah, kecuali modul
laporan R5H32 yang **bertambah** satu modul ekspor `pengadaan` (verify r5h32 menyesuaikan jumlah modul).

## Migrasi

Satu berkas baru di `db/migrations/` dengan **nomor berikutnya yang kosong saat implementasi**: 077 kalau R5H34 (076)
masuk lebih dulu, 076 kalau Pengadaan yang lebih dulu. R5H15 bergeser ke nomor setelahnya. Isi ringkas:

- `sdl_sumda_pengadaan`: paket (K3), `tahap smallint 0–4`, `status` CHECK, `fisik smallint 0–100`, tanggal serah
  terima, catatan serah terima, alasan batal, `version` untuk konkurensi optimistis, dan kolom audit.
  `UNIQUE(nomor)`; CHECK `target_selesai >= tanggal_mulai`; CHECK Selesai ⇒ tahap 4 ∧ fisik 100 ∧ tanggal serah
  terima terisi.
- `sdl_sumda_pengadaan_nomor`: penghitung per tahun (pola `ON CONFLICT … DO UPDATE … RETURNING`).
- `sdl_sumda_pengadaan_dokumen`: metadata + kolom berkas tersegel (pola `sdl_sumda_aset_lampiran`, kompatibel R6C).
- `sdl_sumda_pengadaan_riwayat`: peristiwa (K11).
- Seed permission dan grant role mengikuti pola `072_sumda_kinerja_aset.sql` baris 168–194, ditambah baris yang sama
  di seed-bagrenmin Express untuk database baru.
- Tabel berkas baru didaftarkan ke daftar tabel `src/storage/files.js` dan pembersih objek yatim (R6C).

MANIFEST di `apps/backend-express/src/migrations/index.js` diperbarui; penjaganya `npm test`.

## Otorisasi

- **Bukan Engine A atau B.** Mengikuti pola Subbagsumda yang ada: `PERMIT_SQL` di `umum.js`, yang mencocokkan
  permission `subbagsumda.pengadaan.*` lewat role aktif dan keanggotaan unit Subbagsumda **di dalam SQL**.
- Satu unit pemilik, tanpa scope `own`/`assigned` dan tanpa klasifikasi. Semua pemegang `read` di Subbagsumda
  melihat semua paket.
- Buka kembali (K8) memeriksa role `br_kasubbagsumda` di SQL, bukan di JavaScript.
- Berkas PDF diambil **setelah** query ber-RBAC mengembalikan barisnya. Tidak ada I/O object storage di dalam
  transaksi (aturan R6C W2).
- Dampak golden: permission baru mengubah respons daftar permission/role. Harness golden 127/128 perlu
  **direkam ulang oleh pemilik**.

## Rencana uji

- **`verify/r5h36-sumda-pengadaan.js`**:
  - registrasi dan nomor `ADA-YYYY-NNN` berurutan, termasuk saat paralel;
  - validasi K3 (target < mulai → 400; field asing → 400);
  - progres maju dan mundur;
  - Selesai lewat progres → 400;
  - serah terima tanpa fisik 100% / tanpa BAST / BAST tanpa PDF → 409 (K29), lalu lengkap → Selesai;
  - Dibatalkan tanpa alasan → 400;
  - paket terkunci → 409;
  - buka kembali oleh Kasubbag diterima, oleh operator ditolak 403;
  - dokumen PDF (unggah, unduh, byte identik), non-PDF/terlalu besar/lebih dari 10 → 400;
  - filter, pencarian, paginasi; ringkasan dan "perlu perhatian"; riwayat; CSV kebal formula;
  - Kabagrenmin hanya baca (mutasi 403); Superadmin 403; konflik `version` → 409.
- **Suite keamanan `x15`** di `scripts/security-test-express.sh`:
  - akun tanpa permission dan akun unit lain ditolak di semua endpoint;
  - mutasi tanpa CSRF;
  - IDOR dokumen (`dokId` milik paket lain);
  - PDF palsu (magic byte salah, polyglot);
  - nama berkas berbahaya di `Content-Disposition`;
  - injeksi formula CSV;
  - mode `s3` memakai RustFS sekali pakai.
  - Target 36/36 bila R5H34 (x14) sudah masuk, atau 35/35 bila belum (dasar sekarang 34; T20).
- **Verify r5h32** diperbarui untuk modul ekspor `pengadaan`.
- **Browser** (Edge): akun op dan Kasubbagsumda; alur registrasi → progres → dokumen → serah terima → laporan;
  screenshot 1440 dan 390; persetujuan UI pemilik.

## Di luar cakupan

- Tautan data ke usulan/anggaran SUBBAGREN (Referensi REN tetap teks).
- Pembuatan aset Inventaris/BMN otomatis dari paket Selesai (rilis integrasi REN → ADA → LOG berikutnya).
- Alur persetujuan Kasubbag atas status atau serah terima.
- Integrasi SPSE/LPSE/e-Katalog, termin pembayaran, dan pemantauan realisasi keuangan per paket.
- Hak akses terpisah per ruang kerja selain permission pengadaan ini.
- Impor massal paket dari Excel.

## Rencana Implementasi

Status: rencana 2026-12-03; **diganti** oleh [Hasil implementasi](#hasil-implementasi-2026-12-04) di bagian akhir dokumen.
Dasar cabang: `feat/r5h36-sumda-pengadaan` dibuat dari `main` **setelah** R5H33 (075) dan R5H35 masuk. R5H35 belum
di-commit, padahal rilis ini mengganti isinya (`App.tsx`, `SumdaRuangR5H35.tsx`). Tag `pre-r5h36` dipasang di titik cabang.

### 1. Backend yang diubah

**Express saja.** `infra/Caddyfile:30–32` meneruskan seluruh `/api/*` ke `api-express:8080` dan tidak punya route ke Go.
Backend Go sudah pensiun (tag `pre-pensiun-go`) dan tidak disentuh.

Mount baru di `apps/backend-express/src/app.js`, setelah mount arsip (baris 138), memakai pola mount spesifik
(`app.js:120–121`):
`v1.use('/subbagsumda/pengadaan', operational, createSumdaPengadaanRouter({ pool, config, files }))`.
`operational` = AuthorizeOperational: login, CSRF untuk non-GET, akun aktif, `NOT must_change_password`, bukan Superadmin.

### 2. Dampak ke kontrak API

Dicatat sebagai **§ R5H36** baru di `apps/backend-express/docs/API-CONTRACT.md`, setelah § R5H33 (atau setelah § R5H34 bila
R5H34 masuk lebih dulu). § R5H32 diberi penanda `+R5H36: modul ekspor pengadaan`.

**Endpoint baru.** Semuanya di `/api/v1/subbagsumda/pengadaan`, guard O, `Cache-Control: no-store`.
- Body strict: kunci asing → 400 `invalid_body`.
- Query strict: kunci asing → 400 `invalid_input`.
- Hak: `R` = read **atau** manage (K16), `M` = manage.

| Metode | Path | Hak | Isi |
|---|---|---|---|
| GET | `/capabilities` | — | `{canRead,canManage,canReopen,canExport,opsi:{jenis,tahap,status,jenisDokumen},ambangHari:14}`. `canExport` = `laporan.export` ∧ R |
| GET | `/ringkasan` | R | Total paket/nilai, berjalan, perluPerhatian, selesai, perStatus (jumlah + nilai), perTahap, tenggat (lewat · h7 · h14 · lebih), tindakLanjut (maks 10, dengan alasan `lewat_target`/`mendekati`/`tertunda`). `nilai` dikirim sebagai string digit |
| GET | `/dokumen?q=&jenis=&berkas=ada\|tidak&page=&size=` | R | Register dokumen lintas paket |
| GET | `/?q=&status=&jenis=&tahap=&bulan=YYYY-MM&perhatian=1&page=&size=` | R | Daftar (K13). `q` mencari di nomor, nama, penyedia, referensi (ILIKE ter-escape). `bulan` = bulan target |
| POST | `/` | M | Registrasi → 201. Nomor dibuat server |
| GET | `/:id` | R | `{item,dokumen[],riwayat[≤200],riwayatTerpotong}`, tanpa isi berkas dan tanpa `storage_key` |
| PATCH | `/:id` | M | Isian K3 + `version`. Paket terkunci → 409 `paket_terkunci` |
| POST | `/:id/progres` | M | `{tahap 0–3, fisik 0–100, status, catatan, version}`. `Selesai` → 400 `selesai_wajib_serah_terima`. `tahap=4` → 400. `Dibatalkan` dengan alasan < 8 karakter → 400 `alasan_wajib` |
| POST | `/:id/serah-terima` | M | `{tanggal,catatan,version}`. Fisik ≠ 100 → 409 `fisik_belum_100`. Tanpa BAST ber-PDF → 409 `bast_wajib`. Sukses: tahap 4, status Selesai |
| POST | `/:id/buka-kembali` | Kasubbag | **Irisan K8, hanya bila disetujui.** Tanpa irisan ini route 404 dan `canReopen=false` |
| POST | `/:id/dokumen` | M | Metadata dalam JSON → 201 (K18). Paket terkunci → 409. Lebih dari 50 dokumen → 409 `batas_dokumen` |
| POST | `/:id/dokumen/:dokId/berkas` | M | Multipart `file` (PDF ≤ 5 MB). Berkas sudah ada → 409 `berkas_sudah_ada`. Lebih dari 10 PDF per paket → 409 `batas_lampiran` |
| GET | `/:id/dokumen/:dokId/berkas` | R | Unduh PDF memakai `pasangHeaderUnduh` |
| DELETE | `/:id/dokumen/:dokId` | M | Hanya selama paket belum terkunci (K15, T12) |

**Kode galat.**
- Baru: `paket_terkunci`, `selesai_wajib_serah_terima`, `alasan_wajib`, `fisik_belum_100`, `bast_wajib`, `berkas_sudah_ada`,
  `batas_dokumen`, `status_tidak_sesuai`.
- Dipakai ulang: `invalid_input`, `invalid_body`, `not_found`, `access_denied`, `version_conflict`, `invalid_file_type`,
  `one_file_required`, `file_too_large`, `batas_lampiran`, `evidence_*`, `file_storage_unavailable`.

**Endpoint lama yang berubah.** Semua perubahannya aditif.

| Endpoint | Perubahan | Pemeriksaan |
|---|---|---|
| `GET /subbagsumda/laporan/capabilities` (R5H32) | `modul` bertambah kunci `pengadaan` | **`hakModul` (`laporan.js:171`) wajib diberi `subbagsumda.pengadaan.read`**. Tanpa itu nilainya selalu `false` (T7). Verify r5h32:304 (yang menghitung 10 modul) ikut diubah |
| `GET /subbagsumda/laporan/ekspor/:modul` | Nilai `:modul` baru `pengadaan` (filter status, jenis, tahap, tahun target) | Modul lama tidak berubah. Hak = `laporan.export` + `pengadaan.read` |
| `GET /admin/permissions`, `/admin/roles` | Kode tetap. **Data** bertambah 2 permission dan 7 grant | Golden 127/128 varian `superadmin` berubah |

`GET /subbagsumda/laporan/ringkasan` dan `/subbagsumda/dashboard` **tidak diubah**.

**Golden harness.**
- Hanya `harness/golden/admin/127__…__superadmin.json` dan `128__…__superadmin.json` yang berubah.
- Path `/subbagsumda/{laporan,pengadaan}` tidak ada di `harness/registry.js`.
- **Direkam ulang oleh pemilik.**

**Bila prefix "di-rollback ke Go": tidak mungkin lagi.** Caddy tidak punya route ke Go, dan Go tidak boleh dijalankan
atas DB yang sama (aturan kontrak 6). Seandainya Go tetap dijalankan:
- semua path di atas menjadi 404 dari chi;
- keempat tabel baru tidak dibaca;
- `Verify()` Go hanya memeriksa manifes miliknya, jadi Go tetap mau start;
- permission baru tampil di `/admin/permissions` tanpa endpoint yang memakainya.

### 3. Rollback

Rollback berarti kembali ke image Express sebelumnya (`pre-r5h36`).
- **Aman tanpa restore.** `migrations.verify()` hanya memeriksa berkas di MANIFEST miliknya (`index.js:228–239`).
- Migrasi hanya menambah 4 tabel, 2 permission, dan grant. Tidak ada kolom atau baris lama yang diubah.
- **Objek RustFS** berprefiks `sd-pg/` tidak dikenal `FILE_TABLES` image lama. Pembersih lama tidak me-LIST prefix itu, jadi
  objeknya tidak terhapus dan terbaca lagi saat versi baru kembali.
- Migrasi dibiarkan, karena `DROP TABLE` terlarang (`safety.js:87`). `pg_dump -Fc` sebelum `--migrate` tetap diambil.

### 4. Migrasi `db/migrations/0NN_sumda_pengadaan.sql`

**Nomor.** Berkas terakhir yang ter-commit adalah `075_sumda_personel_notulen.sql`.

**Aturan:** siapa yang merge lebih dulu memakai nomor kosong berikutnya.
- Rencana dasar: R5H34 = 076, **R5H36 = 077**, R5H15 → 078.
- Bila R5H36 lebih dulu: R5H36 = 076, R5H34 → 077, R5H15 → 078.
- Saat menggeser nomor, perbarui nama berkas, MANIFEST, `migrations.test.js`, dokumen R5H34/R5H15, dan `MIGRATION-PLAN.md:16`.
- **T9:** jangan `--migrate` dengan nomor sementara di DB dev bersama. Ledger dikunci per nama berkas, sehingga rename
  membuat runner menerapkan ulang lalu gagal. Uji di DB sekali pakai (suite keamanan) atau di salinan volume.

**DDL ringkas** (pola 072; FK tanpa `ON UPDATE`, T5).

- `sdl_sumda_pengadaan_nomor`:
  - `tahun SMALLINT PK CHECK 2000–2100`;
  - `nomor_terakhir INTEGER DEFAULT 1 CHECK > 0`;
  - `updated_at`.
  - Pola 039.
- `sdl_sumda_pengadaan` (paket):
  - Identitas: `id UUID PK`, `tahun`, `urut ≥ 1`, `nomor VARCHAR(16) CHECK ~ '^ADA-[0-9]{4}-[0-9]{3,}$'`.
  - Isian paket:
    - `nama` (3–200), `jenis IN ('Barang','Jasa')`, `referensi_ren VARCHAR(200) DEFAULT ''`;
    - `nilai NUMERIC(18,0) CHECK 0 ≤ nilai < 10^15`;
    - `penanggung_jawab` (2–200), `penyedia DEFAULT ''`;
    - `tanggal_mulai DATE NULL`, `target_selesai DATE NOT NULL`, `catatan VARCHAR(2000)`.
  - Kolom keadaan:
    - `tahap 0–4`, `fisik 0–100`;
    - `status IN (Persiapan, Berjalan, Tertunda, Selesai, Dibatalkan)`;
    - `tanggal_serah_terima`, `catatan_serah_terima`, `alasan_batal`.
  - Audit: `created_by/updated_by → sdl_users`, `version ≥ 1`, timestamp.
  - Constraint:
    - `UNIQUE(nomor)` dan `UNIQUE(tahun, urut)`;
    - `CHECK (tanggal_mulai IS NULL OR target_selesai >= tanggal_mulai)`;
    - `CHECK ((tahap=4) = (status='Selesai'))`;
    - `CHECK ((tanggal_serah_terima IS NOT NULL) = (status='Selesai'))`;
    - `CHECK (status <> 'Selesai' OR fisik = 100)`;
    - `CHECK (status <> 'Dibatalkan' OR length(btrim(alasan_batal)) >= 8)`.
  - Index:
    - `(status, target_selesai)`;
    - parsial `(target_selesai) WHERE status NOT IN ('Selesai','Dibatalkan')`;
    - `(tahun DESC, urut DESC)`.
  - Syarat "BAST ber-PDF" melibatkan dua tabel, jadi tidak bisa menjadi CHECK. Syarat ini ditegakkan di transaksi (§5) dan
    diuji sebagai invarian.
- `sdl_sumda_pengadaan_dokumen`:
  - Metadata:
    - `paket_id → paket RESTRICT`, `nama`, `nomor`;
    - `jenis IN ('PERSIAPAN','PEMILIHAN','KONTRAK','PELAKSANAAN','SERAH_TERIMA','LAINNYA')` (K20);
    - `tanggal`.
  - Berkas opsional:
    - `filename`, `size_bytes 1–5242880`, `sha256`;
    - `body BYTEA` (berawalan SDL1), `storage_key`;
    - `berkas_by`, `berkas_at`.
  - `payload_check` tiga keadaan:
    `(sha256 IS NULL AND body IS NULL AND storage_key IS NULL) OR (sha256 IS NOT NULL AND (body IS NULL) <> (storage_key IS NULL))`.
  - Unique parsial pada `storage_key` (pola 074).
  - Index:
    - `(paket_id, tanggal, created_at)`;
    - register `(tanggal DESC, created_at DESC)`;
    - BAST parsial `(paket_id) WHERE jenis='SERAH_TERIMA' AND sha256 IS NOT NULL`.
- `sdl_sumda_pengadaan_riwayat`:
  - `id BIGINT IDENTITY`, `paket_id → paket CASCADE`;
  - `peristiwa IN (registrasi, ubah, progres, serah_terima, buka_kembali, dokumen_tambah, berkas_unggah, dokumen_hapus)`;
  - kolom dari/ke untuk status, tahap, dan fisik;
  - `ringkasan` (disusun server), `catatan`, `oleh`, `pada`;
  - index `(paket_id, id)`.

**Seed permission** (pola `072:168–194`, `ON CONFLICT DO NOTHING`):
- Dua permission baru: `subbagsumda.pengadaan.read` dan `subbagsumda.pengadaan.manage`.
- Grant: op, staf, Kasubbag mendapat read + manage (K16); Kabagrenmin mendapat read.
- Deskripsi tidak memuat kata "update " (T5).
- Database baru: `src/cli/seed-bagrenmin.js` baris 61–63 dan 67.

**Penomoran `ADA-YYYY-NNN`.** Berjalan dalam transaksi yang sama dengan `INSERT` paket:
1. `INSERT … sdl_sumda_pengadaan_nomor(tahun) ON CONFLICT(tahun) DO UPDATE SET nomor_terakhir=…+1 RETURNING`
   (pola `unitwork/nomor-surat.js:60–61`). Tahun yang dipakai adalah tahun WIB (K25).
2. Nomor diformat di JS (T6).

Kunci baris menyerialkan registrasi yang bersamaan, dan rollback ikut membatalkan kenaikan nomor. Jadi tidak ada celah
dan tidak ada nomor ganda. UNIQUE menjadi jaring terakhir (23505 → 409).

**MANIFEST dan penjaga:**
- `index.js` +1 baris.
- `safety.js`: tidak ada entri `REVIEWED_*`, hanya ekspor baru `FILE_TABLES_SESUDAH_074` (T3).
- `test/migrations.test.js` +3 uji: bentuk pernyataan, `payload_check`, dan penolakan `ON UPDATE`.

Sesudah rilis ini: +4 tabel, +1 berkas SQL, 21 tabel berkas. Hitungan di CLAUDE.md diperbarui.

### 5. Otorisasi, konkurensi, berkas

**Engine: bukan A, bukan B.** Polanya mengikuti Subbagsumda R5H27–R5H33: guard O + `permit(pool).can/need`
(`umum.js:94–100`), yang menjalankan `PERMIT_SQL` (`umum.js:38–47`). Semua syarat diputuskan di SQL:
- keanggotaan unit `subbagsumda`;
- grant unit yang belum dicabut dan belum kedaluwarsa;
- role aktif yang bukan superadmin;
- `permission_key`;
- akun aktif dan tidak wajib ganti password.

Scope dan klasifikasi tidak dipakai.

**Daftar, ringkasan, register, detail.** Hak diputuskan di SQL sebelum data dibaca. Tidak ada visibilitas per baris karena
pemiliknya satu unit. Semua filter ada di `WHERE`, dan paginasi `LIMIT/OFFSET` di SQL. Komentar wajib di kode: bila kelak
ada visibilitas per baris, predikatnya masuk `WHERE`, tidak pernah ke JS.

**Rumus perhatian.** Satu fragmen `perhatianSql(p)` dipakai bersama oleh daftar, ringkasan, dan ekspor:

```sql
(p.status NOT IN ('Selesai','Dibatalkan') AND (p.status='Tertunda' OR p.target_selesai < (HARI_INI)
  OR ((p.target_selesai - (HARI_INI)) <= 14 AND p.fisik < 100)))
```

Ringkasan dijalankan dalam satu transaksi `REPEATABLE READ, READ ONLY` + `statement_timeout 5s` (pola `laporan.js:184–188`).

**IDOR dokumen.** Setiap query memakai `WHERE d.id=$1 AND d.paket_id=$2`. `dokId` milik paket lain menghasilkan 404, bukan 403.

**Unduh.** Urutannya:
1. `need(R)`.
2. `SELECT … WHERE d.id AND d.paket_id AND d.sha256 IS NOT NULL`. Bila baris tidak ada → 404, **tanpa GET ke RustFS**.
3. `bukaPdfDari`.
4. `pasangHeaderUnduh`.
5. Audit dalam transaksi pendek.

**Unggah.** Urutannya: `need(M)` **sebelum** body dibaca (jadi 403 muncul sebelum 413) → `bacaPdf` → `simpanLampiran`.
Objek disimpan sebelum transaksi. Di dalam `fn`:
1. Paket `FOR UPDATE`, belum terkunci.
2. Dokumen `FOR UPDATE` dengan `paket_id` cocok, berkas masih kosong.
3. Hitung PDF (≤ 10).
4. `UPDATE` kolom berkas.
5. Naikkan `version`.
6. Catat riwayat dan audit.

Bila gagal, `batalkan()` menghapus objek (R6C K8/W1). Tidak ada I/O object storage di dalam transaksi (R6C W2).

**Hapus dokumen.** Paket `FOR UPDATE` → pastikan belum terkunci → `DELETE … WHERE id AND paket_id`. Objek yatim disapu
pembersih.

**Buka kembali (K8, irisan terpisah).** `pengadaan-buka.js` memakai varian `PERMIT_SQL` ditambah
`g.role_key='br_kasubbagsumda'`. Predikat yang sama dipasang di `WHERE` UPDATE:

```sql
UPDATE sdl_sumda_pengadaan SET status='Berjalan', tahap=3, tanggal_serah_terima=NULL, alasan_batal='', …, version=version+1
 WHERE id=$1 AND version=$2 AND status IN ('Selesai','Dibatalkan') AND EXISTS(<permit kasubbag $3>)
```

Bila `rowCount=0`, penyebabnya dibedakan menjadi 403, 409 `version_conflict`, atau 409 `status_tidak_sesuai`. Nilai lama
disalin ke riwayat.

**Konkurensi.**
- Mutasi paket: `FOR UPDATE` → bandingkan `version` (409) → periksa terkunci (409) → `UPDATE … version+1`.
- Mutasi dokumen: kunci paket lebih dulu, lalu naikkan `version`.
- **Urutan kunci selalu paket → dokumen**, sehingga serah terima dan hapus BAST terserialisasi (T11).

**Audit.**
- `subject_type='subbagsumda.pengadaan'`.
- Event: create, update, progres, serah_terima, batal, buka_kembali, dokumen.add/delete, berkas.add/download.
- Metadata hanya daftar putih `{status,tahap,fisik,jenis,version}`: tanpa nilai rupiah, penyedia, atau teks bebas.

### 6. Berkas yang dibuat/diubah (tidak ada Go)

**Express — berkas baru:**
- `db/migrations/0NN_sumda_pengadaan.sql` (~130 baris).
- `src/modules/subbagsumda/pengadaan.js` (~480): konstanta, `perhatianSql`, validasi, paket, progres, serah terima, ringkasan,
  dan router. Route literal dipasang **sebelum** `/:id` (T10).
- `src/modules/subbagsumda/pengadaan-dokumen.js` (~230).
- `src/modules/subbagsumda/pengadaan-buka.js` (~70, irisan K8; bisa dibuang dengan menghapus satu impor dan satu baris).
- `verify/r5h36-sumda-pengadaan.js` (~650).
- `security/scenarios/r5h36.js` (~420).

**Express — berkas diubah:**
- `src/app.js`: mount.
- `src/migrations/index.js`: MANIFEST.
- `src/migrations/safety.js`: `FILE_TABLES_SESUDAH_074`.
- `src/storage/tabel.js`: +`sdl_sumda_pengadaan_dokumen: { prefix: 'sd-pg', column: 'body', segel: 'evidence' }`.
- `test/storage.test.js:39` dan `test/migrations.test.js`.
- `ekspor.js`: modul `pengadaan`.
- `laporan.js:171`: `hakModul`.
- `src/cli/seed-bagrenmin.js`.
- `security/index.js`: x15.
- `security/scenarios/r6c.js`: helper s3 diekspor.
- `verify/r5h32…:304`: daftar kunci eksplisit (T8).

**Tidak diubah:** `lampiran.js`, `files.js`, `pembersih.js`, `payload.js`, compose (T15–T16), dan
`scripts/security-test-express.sh`.

**Frontend.** Mengikuti DESIGN-BRIEF: tanpa hero gradasi atau KPI dekoratif, pakai tabel, kelas `sdl-sumda`.

Berkas baru:
- `SumdaPengadaanR5H36.tsx` (~750):
  - halaman Daftar dengan filter, plus tombol Ekspor bila `canExport`;
  - halaman Detail dengan tab Ringkasan · Tahapan · Dokumen · Hasil & Serah Terima · Riwayat;
  - dialog Registrasi/Edit, Progres (+ batal dengan alasan), Dokumen (metadata lalu PDF), Serah terima (daftar syarat
    bercentang), dan Buka kembali;
  - register Dokumen.
- `SumdaPengadaanRingkasR5H36.tsx` (~300):
  - Dashboard: ringkasan, tabel tindak lanjut, batang per status/tahap/tenggat;
  - Laporan & Rekap: rekap jumlah dan nilai per status, daftar serah terima, CSV, cetak.
- `SumdaR5H36.css`, hanya bila perlu.

Berkas diubah:
- `App.tsx`: sub pengadaan memakai modul `paket`, `dokumen`, `rekap`, `arsip`. Grup sidebar menjadi MENU UTAMA [paket,
  dokumen] dan DUKUNGAN & LAPORAN [rekap, arsip]. Cabang render diletakkan sebelum `laporan` (T13).
- `SumdaRuangR5H35.tsx`: placeholder dihapus.
- `SumdaLaporanR5H32.tsx`: `Batang` diekspor; `MODUL` **tidak** diberi `pengadaan` (T7).
- `RouteR5H26.ts`: tetap (T14).

**Docs:**
- `API-CONTRACT.md`.
- `DEVIATIONS.md`: T1, T2, T4, T12, T14, dan penyimpangan dari mockup.
- Dokumen ini.
- R5H34/R5H15: nomor migrasi.
- `MIGRATION-PLAN.md:16`.
- `R6C-OBJECT-STORAGE-RUSTFS.md`: tabel berkas ke-21.
- CLAUDE.md: hitungan, dengan persetujuan pemilik.
- Catatan sesi.

### 7. Pengujian

#### 7.1 `verify/r5h36-sumda-pengadaan.js`

Polanya mengikuti r5h31: `HarnessDb`, `actorFor` (op, staf, Kasubbag, Kabagrenmin, superadmin). Data uji berawalan
`UJI-R5H36-` dan dibersihkan di awal dan di akhir. Penghitung nomor tidak direset, jadi yang ditegaskan hanya urutan relatif.

1. **Hak.**
   - Kabag: semua GET 200, semua mutasi 403.
   - op/staf/Kasubbag: mutasi berhasil.
   - Superadmin: 403 di mana pun.
   - `capabilities` cocok per akun. `canExport` hanya untuk Kasubbag/Kabag.
2. **Registrasi.**
   - Nomor `ADA-<tahun WIB>-NNN` berurutan.
   - **20 POST paralel** menghasilkan 20 nomor unik tanpa celah.
   - Galat di tengah transaksi tidak memakan nomor.
3. **Validasi K3.**
   - Target < mulai → 400.
   - Tahap, fisik, atau nilai di luar rentang → 400.
   - Field asing, query asing, atau karakter kendali → 400.
   - Referensi kosong diterima.
4. **Progres.**
   - Maju dan mundur, keduanya tercatat di riwayat.
   - `Selesai` dan `tahap=4` → 400.
   - Dibatalkan tanpa alasan atau dengan alasan < 8 karakter → 400. Dengan alasan sah, paket terkunci.
5. **Kunci.** Semua mutasi pada paket terkunci → 409. `version` usang → 409.
6. **Serah terima.**
   - fisik 90 → 409; tanpa BAST → 409; BAST tanpa PDF → 409; syarat lengkap → Selesai.
   - Tanggal di masa depan atau sebelum tanggal mulai → 400.
   - **Balapan** serah terima ‖ hapus BAST (20 putaran): tidak pernah ada paket Selesai tanpa BAST ber-PDF (query invarian).
7. **Dokumen dan berkas.**
   - Unggah lalu unduh menghasilkan byte identik, dengan header unduh yang aman.
   - Ditolak: non-PDF, magic salah, tanpa `%%EOF`, PDF terenkripsi, > 5 MB, dua berkas, PDF ke-11, dokumen ke-51, berkas kedua.
   - `dokId` milik paket lain → 404.
   - Filter register.
8. **Daftar.** Setiap filter, `q` dengan `%`/`_` ter-escape, paginasi, urutan stabil.
9. **Ringkasan.**
   - Angkanya sama dengan agregasi SQL acuan.
   - Kasus batas perhatian:
     - target kemarin;
     - +14 hari dengan fisik 99 → masuk; +14 hari dengan fisik 100 → tidak;
     - +15 hari → tidak;
     - Tertunda → masuk; Selesai lewat target → tidak.
   - Batas zona WIB.
10. **Riwayat dan audit.** Setiap peristiwa tercatat. Metadata hanya berisi daftar putih. Unduhan diaudit. Respons 4xx tanpa audit.
11. **Ekspor `/laporan/ekspor/pengadaan`.** CSV ber-BOM, formula diberi awalan, filter bekerja, audit tercatat, op → 403.
12. **K8 (bila dipasang).**
    - Kasubbag bisa membuka paket Selesai dan Dibatalkan.
    - op/staf/Kabag → 403. Paket yang tidak terkunci → 409.
    - Tanpa irisan: 404 dan `canReopen=false`.
13. **Regresi.** Verify R5H27–R5H33 dan r6c tetap hijau; r6c otomatis ikut memeriksa prefix `sd-pg`.

#### 7.2 Skenario keamanan `x15_r5h36_sumda_pengadaan_guard`

Berkas `security/scenarios/r5h36.js`. **Suite menjadi 36/36 dengan R5H34, 35/35 tanpa** (dasarnya sekarang 34 = 21 + x1–x13, T20).

- **Peran:** `kelola`, `kelolaSaja` (manage saja, K16), `baca`, `ekspor`, `eksporTanpaR`, role `br_kasubbagsumda`.
- **Akses ditolak.**
  - Anonim → 401.
  - Superadmin → 403 di semua endpoint, termasuk jalur demo.
  - 403 juga untuk: tanpa keanggotaan unit, grant dicabut, grant kedaluwarsa, role nonaktif, `must_change_password`,
    grant di unit lain.
  - `baca` → 403 untuk semua mutasi.
- **Urutan tolak.** Berkas 6 MB dari `baca` → 403; dari `kelola` → 413.
- **CSRF/Origin.** JSON dan multipart tanpa token, atau dengan Origin asing → 403.
- **IDOR.** `dokId` milik paket B lewat path paket A → 404 pada unduh, unggah, dan hapus; baris B tidak berubah.
- **PDF berbahaya.** Magic salah, polyglot, PDF terenkripsi, PDF tanpa halaman → 400.
- **Nama berkas.** `../`, tanda kutip, CRLF, U+202E → 400. Nama Unicode sah menghasilkan `filename*` tanpa CRLF.
- **Ekspor.** Formula CSV diberi awalan. `eksporTanpaR` dan `baca` → 403.
- **K8.** Kasubbag dengan grant di unit lain, role nonaktif, dan `kelola` → 403.
- **Mode s3.**
  - Objek tersimpan sebagai `sd-pg/<uuid>`.
  - Pemanggil tanpa hak → 403 **tanpa GET objek** (klien penghitung, pola x12).
  - Respons tidak memuat `storage_key` maupun host S3.
- **Tanpa jejak.** Jumlah baris tidak berubah setelah semua percobaan yang ditolak.
- **Uji mutasi** (manual, hasilnya dicatat):
  - (a) tanpa `need(M)` di progres → x15 merah;
  - (b) tanpa `AND d.paket_id` → x15 merah;
  - (c) tanpa `EXISTS` BAST → verify merah;
  - (d) tanpa predikat role buka kembali → x15 merah;
  - (e) objek diambil sebelum RBAC → x15 s3 merah;
  - (f) `hakModul` tanpa pengadaan → verify merah.

#### 7.3 Regresi, harness, browser

**Wajib hijau:**
- `npm test`;
- `npm run verify`, ditambah verify R5H27–R5H36 dan r6c;
- `bash scripts/security-test-express.sh` (21 skenario inti membuktikan login dan otorisasi tidak tersentuh);
- `npm run build` frontend.

**Harness.** Hanya golden 127/128 varian superadmin, **direkam ulang oleh pemilik**.

**Browser** (Edge, HTTPS):
- Akun op, Kasubbag, dan Kabag.
- Alur pilihan → Pengadaan → registrasi → progres → dokumen + PDF → serah terima (tombol nonaktif dengan daftar syarat)
  → Rekap → CSV.
- Batalkan, lalu buka kembali (bila K8).
- Kabag hanya bisa membaca.
- Refresh dan back pada `?id=`.
- Screenshot 1440 dan 390.
- Wireframe Dashboard dan Detail lebih dulu, lalu **persetujuan UI pemilik**.

### 8. Temuan dari membaca kode

| # | Temuan | Lokasi | Akibat |
|---|---|---|---|
| T1 | `bacaPdf` membuang field multipart, dan field multipart tidak bisa divalidasi strict | `lampiran.js:34–52`, `multipart.js:72–75` | Dokumen dua langkah (K18); `lampiran.js` tidak diubah |
| T2 | Pola Sumda: status dicek di luar transaksi, lalu diulang dengan `FOR UPDATE` di dalam `fn` | `aset.js:368–390` | Diikuti |
| T3 | Registri tabel berkas ada di `storage/tabel.js`. `storage.test.js:39` menuntut isinya sama persis dengan `R6C_FILE_TABLES`, yang juga membangkitkan pernyataan tinjauan 074 | `tabel.js`, `safety.js:20–48` | Daftar baru `FILE_TABLES_SESUDAH_074`; uji membandingkan gabungannya |
| T4 | Berkas dokumen opsional, sehingga CHECK 074 tidak bisa dipakai apa adanya | 074 | `payload_check` tiga keadaan |
| T5 | Penjaga migrasi menolak substring `UPDATE ` di seluruh pernyataan, termasuk `ON UPDATE` dan teks deskripsi | `safety.js:87, 118–130` | FK tanpa `ON UPDATE`; deskripsi berbahasa Indonesia |
| T6 | `lpad(…,3,'0')` memotong angka ≥ 1000 | — | Nomor diformat di JS; CHECK memakai regex `{3,}` |
| T7 | `hakModul` bersifat tetap, jadi modul baru otomatis bernilai `false`. Frontend `milikRuang()` memperlakukan modul non-Logistik sebagai SDM | `laporan.js:171`, `SumdaLaporanR5H32.tsx:76–77` | `hakModul` +1; `pengadaan` tidak dimasukkan ke `MODUL` frontend |
| T8 | Verify r5h32 menegaskan 10 modul + `every(Boolean)` | `r5h32…:304` | Diganti daftar kunci eksplisit; Kabag wajib memegang read |
| T9 | Ledger migrasi dikunci per nama berkas | `index.js:188–207` | Nomor final ditetapkan saat merge |
| T10 | `/:id` menelan path literal, dan `idParam` mengubahnya menjadi 404 tanpa pesan | `umum.js:152–155` | Literal didaftarkan lebih dulu; verify memanggil setiap path literal |
| T11 | Syarat BAST melibatkan dua tabel, jadi bisa terjadi balapan | — | Kunci paket → dokumen; uji balapan |
| T12 | Pengecualian K15 berlebihan, karena paket Selesai sudah terkunci | K7/K15 | Disederhanakan |
| T13 | Cabang `laporan` memetakan ruang non-Logistik ke SDM | `App.tsx:657, 186` | Menu Pengadaan memakai id `rekap` |
| T14 | Router frontend: segmen ke-3 = tab; lebih dari 3 segmen → Portal; id rekaman lewat `?id=` | `RouteR5H26.ts:85–96` | Alamat disesuaikan (K26) |
| T15 | Container `read_only`; multipart dan pdf-lib bekerja di memori | compose | Tidak perlu tmpfs baru |
| T16 | Batas body sudah cukup | `payload.js:113–115` | — |
| T17 | `pg` mengembalikan numeric/bigint sebagai string | `db.js:25–26` | `count(*)::int`; nilai tetap string digit |
| T18 | Prefix objek harus unik dan bukan awalan prefix lain; regex kebocoran mengenal pola `sd-[a-z]{2}` | `tabel.js:38`, `r6c.js:31` | Prefix `sd-pg` |
| T19 | Mockup berbeda dari keputusan: referensi wajib, filter bulan memakai tanggal mulai, progres boleh Selesai, "perlu perhatian" dipisah dari "mendekati tenggat" | mockup | Keputusan yang dipakai, dicatat di DEVIATIONS; K24/K28 minta konfirmasi |
| T20 | Target suite di bagian Rencana uji meleset satu | `security/index.js` | Dikoreksi |
| T21 | R5H35 belum di-commit, padahal menyentuh berkas yang sama | git | Prasyarat irisan 0 |
| T22 | `Batang` dari R5H32 tidak diekspor | `SumdaLaporanR5H32.tsx:59` | Diekspor tanpa mengubah tampilan |
| T23 | Kabag punya grant di 4 unit, jadi lolos `PERMIT_SQL` subbagsumda | `seed-bagrenmin.js:70` | Dibiarkan; verify menegaskannya |

### 9. Irisan kerja

| Irisan | Isi | Gerbang |
|---|---|---|
| 0 | Commit R5H35; buat branch dan tag `pre-r5h36`; catat temuan di DEVIATIONS | K16–K29 disetujui; jawaban K8 dicatat (boleh "nanti") |
| 1 | Migrasi, MANIFEST, safety/tabel, uji, seed CLI | `npm test`; `--migrate` di DB sekali pakai |
| 2 | Paket: capabilities, daftar, registrasi, detail, PATCH, progres, riwayat, audit, kontrak | verify 1–5, 8, 10 |
| 3 | Dokumen, berkas, register | verify 7; r6c hijau |
| 4 | Serah terima, ringkasan, modul ekspor, verify r5h32 | verify 6, 9, 11 |
| 5 | **K8 buka kembali** (hanya bila K8 = ya) | verify 12 |
| 6 | x15 dan uji mutasi | suite 35/35 atau 36/36 |
| 7 | Frontend: wireframe → Dashboard → Daftar/Detail → Dokumen → Rekap | `npm run build`; screenshot; persetujuan UI |
| 8 | Docs, `/verifikasi`, `/review`, golden 127/128 **oleh pemilik**, deploy | `/review` bersih |

**Runbook deploy:**
1. `pg_dump -Fc`.
2. Build image.
3. `--migrate` (tanpa jeda).
4. Ganti container.
5. `server-check.sh post`.
6. Smoke test login.
7. Kasubbag meregistrasi satu paket nyata dan memeriksa nomor `ADA-2026-001`.

### 10. Risiko dan keputusan

**Risiko:**
1. **Login/otorisasi.** Identitas dan guard tidak disentuh; yang bertambah hanya permission dan grant. Buktinya 21 skenario
   inti + smoke test.
2. **Bentrok nomor migrasi dengan R5H34/R5H15** (T9). Mitigasi: aturan di §4.
3. **Paket terkunci permanen bila K8 ditolak.** Perbaikan hanya bisa lewat SQL manual. Mitigasi: dialog konfirmasi saat
   serah terima dan batal.
4. **K8 bergantung pada kode role.** Bila `br_kasubbagsumda` berganti, fitur buka kembali hilang tanpa pesan. Alternatifnya K27.
5. **Golden 127/128 berubah.** Perekaman ulangnya pekerjaan pemilik.
6. **Data verify memakan nomor di DB dev.** Produksi tidak menjalankan verify.

**Keputusan yang perlu disetujui:**

| # | Hal | Usulan | Alasan / alternatif |
|---|---|---|---|
| **K8** | **Buka kembali, BELUM DIJAWAB** | Kasubbagsumda boleh membuka Selesai/Dibatalkan → Berjalan dengan alasan ≥ 8 karakter; irisan 5 bisa dibuang | Tanpa K8, paket terkunci permanen |
| K12 | Ambang perhatian | 14 hari dengan fisik < 100 | Konfirmasi angka |
| K15 | Hapus | Paket tidak pernah dihapus; dokumen boleh dihapus selama paket belum terkunci | Alternatif: dokumen tidak pernah dihapus |
| K16 | Manage ⇒ read | `read` juga di-seed ke op/staf; kode baca menerima read atau manage | Mencegah akun yang bisa menulis tetapi tidak bisa membaca |
| K17 | Ekspor CSV | Satu jalur `/laporan/ekspor/pengadaan` (`laporan.export` + `pengadaan.read`). **op/staf tidak bisa ekspor** | Alternatif: `/ekspor.csv` dengan hak read seperti mockup, tapi menambah jalur audit kedua |
| K18 | Unggah dokumen | Dua langkah dalam satu dialog: metadata, lalu PDF. Satu PDF per dokumen; mengganti = hapus lalu catat ulang | T1; mengganti di tempat meninggalkan objek yatim |
| K19 | Batas | ≤ 10 PDF dan ≤ 50 dokumen per paket | — |
| K20 | Kode jenis dokumen | Disimpan sebagai kode, label dikirim lewat `capabilities` | Label mengandung "/" |
| K21 | Tanggal serah terima | Wajib; ≤ hari ini (WIB); ≥ tanggal mulai; keterangan hasil ≥ 3 karakter | — |
| K22 | Nilai | `NUMERIC(18,0)`, string digit, < 10^15 | Menghindari float |
| K23 | Catatan progres | Masuk riwayat, tidak menimpa catatan paket; alasan batal disimpan di kolom sendiri | Mockup menimpa catatan |
| K24 | Isian wajib | Nama, jenis, nilai, penanggung jawab, target. Referensi REN, penyedia, dan tanggal mulai opsional | Mockup mewajibkan referensi; minta konfirmasi |
| K25 | Tahun nomor | Tahun registrasi (WIB); nomor tidak pernah dipakai ulang | Sama dengan penomoran surat (039) |
| K26 | Alamat dan menu | `/subbagsumda/pengadaan` (Dashboard), `…/paket`, `…/dokumen`, `…/rekap`, detail lewat `?id=` | Penyesuaian K1 tanpa mengubah router |
| K27 | Mekanisme K8 | Cek role `br_kasubbagsumda` di SQL | Alternatif: permission ketiga `subbagsumda.pengadaan.reopen`, lebih tahan perubahan role |
| K28 | Dashboard perhatian | Satu angka sesuai K12, label alasan per baris, batang tenggat seperti mockup | Mockup memisahkan dua angka |
| K29 | Kode galat syarat serah terima | 409 karena bergantung pada keadaan paket; 400 hanya untuk bentuk masukan yang salah | Bagian Rencana uji diperbarui |

## Hasil implementasi (2026-12-04)

Pemilik meminta modul dibuat **sesuai mockup**. Di setiap titik di mana rencana berbeda dari mockup, mockup yang dipakai:

| # | Rencana | Yang dibangun (mockup) |
|---|---|---|
| K8/K27 | Kasubbag membuka kembali Selesai/Dibatalkan lewat irisan khusus | **Tanpa irisan khusus.** Form "Update progres" boleh dipakai pada paket mana pun; paket Selesai yang diberi status lain kembali aktif (tanggal serah terima dikosongkan). UI meminta konfirmasi. Tidak ada paket yang terkunci permanen |
| K12/K28 | Satu angka perhatian: 14 hari & fisik < 100 | "Perlu perhatian" = **Tertunda atau lewat target**; "mendekati" (≤ 14 hari) dihitung terpisah, seperti mockup |
| K15 | Dokumen boleh dihapus selama paket belum terkunci | Dokumen boleh dihapus selama paket **belum Selesai** |
| K17 | Ekspor lewat `/laporan/ekspor/pengadaan`, op/staf tidak bisa | **`GET /pengadaan/ekspor.csv` untuk semua pemegang read** (termasuk Kabag), audit `subbagsumda.pengadaan.export` |
| K23 | Catatan progres tidak menimpa catatan paket | Catatan progres **menggantikan** catatan paket (mockup); riwayat tetap mencatat setiap perubahan. Alasan batal = catatan (CHECK ≥ 3) |
| K24 | Referensi REN opsional | **Referensi REN wajib** |
| — | Filter bulan | Menurut **tanggal mulai** |

Yang tetap seperti rencana: permission `read`/`manage` (K16, read ATAU manage cukup untuk membaca), dua langkah unggah
dokumen (K18), batas 10 PDF / 50 dokumen (K19), kode jenis dokumen (K20), aturan serah terima (K21: BAST ber-PDF wajib,
fisik 100, tanggal ≤ hari ini WIB dan ≥ mulai), nilai `NUMERIC(18,0)` (K22), nomor `ADA-YYYY-NNN` (K25), alamat
`/subbagsumda/pengadaan{,/paket,/dokumen,/rekap}` + `?id=` (K26), 409 untuk syarat keadaan (K29), tanpa persetujuan Kasubbag.

Berkas: `db/migrations/076_sumda_pengadaan.sql`, `src/modules/subbagsumda/pengadaan.js`, `verify/r5h36-sumda-pengadaan.js`,
`apps/frontend/src/SumdaPengadaanR5H36.tsx` + `SumdaR5H36.css`; diubah: `app.js`, MANIFEST, `safety.js`
(`FILE_TABLES_SESUDAH_074`), `storage/tabel.js` (prefix `sd-pg`), `seed-bagrenmin.js`, uji migrasi/storage, `App.tsx`,
`SumdaRuangR5H35.tsx` (placeholder Pengadaan dihapus). Kontrak: `apps/backend-express/docs/API-CONTRACT.md` § R5H36.

Koreksi T7: laporan Sumda R5H32 **tidak** diubah (`hakModul`/`MODUL` tetap); rekap Pengadaan memakai halaman Laporan & Rekap
sendiri. Kontrak dan DEVIATIONS C15 sudah mencatat semua penyimpangan.

/verifikasi 2026-12-04: suite keamanan 35/35 (x15 baru), verify R5H27–R5H36 lulus, `npm test` + build frontend lulus.
/review 2026-12-04: W1 (pembaca XLSX kuadratik, R5H33 + myinterest) diperbaiki dengan `src/http/xml-pindai.js`.
Disarankan D1–D3 (audit id dokumen, data pribadi di pratinjau impor, simpan impor vs suntingan) ditunda ke rilis kecil.

Belum: harness golden (setelah paparan; `seed-docs` menghapus data latihan), perekaman ulang golden 127/128 (pemilik), angka di CLAUDE.md (jumlah berkas SQL, tabel, dan tabel berkas — perlu
persetujuan pemilik). Penomoran: R5H34 → 077, R5H15 → 078.
