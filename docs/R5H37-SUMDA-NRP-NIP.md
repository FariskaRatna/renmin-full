# R5H37 — Subbagsumda: NRP dan NIP dipisah di Master Personel

Status: **selesai di branch `feat/r5h37-sumda-nrp-nip` (2026-12-06): `/verifikasi` lulus (keamanan 37/37), `/review` tanpa temuan wajib, D1/D2/S3 diperbaiki. Belum di-push; menunggu PR pemilik, kueri R1 + gladi R2, lalu deploy dengan ☑ Izinkan migrasi (078).**
K1–K7 dijawab pemilik, K8–K11 disetujui saat lanjut ke `/rencana`. Bergantung pada R5H34 (migrasi 077, ekspor `ukp`/`animo`, kecocokan Animo), sudah
di-merge (PR #13). Branch: `feat/r5h37-sumda-nrp-nip` dari `main` 2d467e7.
Khusus Express (satu-satunya backend sejak R6A). Migrasi **078** (R5H15 digeser ke **079**).

## Kebutuhan (kata pemilik)

> "kita kasih opsi untuk memilih mau NRP atau NIP deh, jadi ada dua kolom berbeda aja, jangan dijadikan satu, soalnya
> itu sebenernya beda kan ya" (2026-12-05)

Notulen rapat Master Personel (R5H33): "Dipilih mau pakai NRP atau NIP".

NRP adalah nomor anggota Polri. NIP adalah nomor pegawai PNS, 18 digit.

## Kondisi sekarang

- `sdl_sumda_personel.nrp VARCHAR(64) NOT NULL` (`068_sumda_personel_pensiun.sql:11`) menyimpan **NRP dan NIP campur**.
  - Ada indeks unik `sdl_sumda_personel_nrp_aktif_idx` pada `lower(btrim(nrp))` untuk personel yang belum diarsipkan (`068:34`).
  - Kolom `jenis` ∈ {Polri, PNS}, dan boleh NULL untuk baris salinan registry lama (`068:13, 32`).
- **Express `personel.js`:**
  - field input `nrp` dengan aturan `NRP_RE` ASCII 2–64; NRP lama yang tidak standar boleh dipertahankan (`personel.js:49, 170`);
  - galat unik `duplicate_nrp` (`:102`);
  - pencarian `p.nrp ILIKE` (`:278`).
- **Impor R5H33** (`personel-normalisasi.js:11`):
  - judul `NRP`, `NRP/NIP`, dan `NIP` semuanya dipetakan ke `nrp`;
  - NIP 18 digit hanya boleh untuk PNS (`jenis_tidak_konsisten`, `:172`);
  - kunci pencocokan = NRP.
- **Modul lain** menampilkan `p.nrp` di bawah nama personel dan mencarinya dengan `ILIKE`: Karier, Cuti, Diklat, Kompetensi, Kinerja, Kesejahteraan, Arsip, Inventaris (penanggung jawab).
- **Ekspor** (`ekspor.js`): 10 modul berjudul kolom `NRP/NIP`, yaitu personel, pensiun, karier, diklat, kompetensi, cuti, kesejahteraan, kinerja, arsip, dan ukp. Ekspor `animo` sudah `NRP` saja.
- **Animo** (R5H34): kecocokan master memakai JOIN `lower(btrim(p.nrp)) = lower(btrim(a.nrp))`. Prediksi UKP memakai personel non-PNS.
- **Data lokal 2026-12-05:** 46 Polri, 6 tanpa jenis, 0 PNS. Data produksi belum dicek; hitungannya disusun di `/rencana`.

## Keputusan

| # | Hal | Keputusan | Sumber |
|---|---|---|---|
| K1 | Penyimpanan | **Dua kolom terpisah**, `nrp` dan `nip`. Tiap personel mengisi **tepat satu** | Pemilik 2026-12-05 |
| K2 | Rilis | Tersendiri sesudah R5H34; migrasi 078; R5H15 → 079 | Pemilik 2026-12-05 |
| K3 | Pilihan di formulir | **Pilihan bebas**: tombol pilih "NRP" / "NIP", terlepas dari Jenis. Jadi PNS ber-NRP atau Polri ber-NIP mungkin terjadi dan tidak ditolak di formulir | Pemilik 2026-12-05 |
| K4 | Format | **NIP ketat:** tepat 18 angka. **NRP baru:** angka saja, minimal 8 digit. Nilai lama yang sudah tersimpan dan tidak standar boleh dipertahankan selama tidak diubah (pola `NRP_RE` sekarang) | Pemilik 2026-12-05 |
| K5 | Data lama | Migrasi memindahkan nomor personel ber-jenis **PNS** ke `nip` apa adanya; yang lain (Polri dan tanpa jenis) tetap di `nrp`. NIP lama yang bukan 18 angka tetap dipindah dan dianggap "nilai lama" (K4) | Pemilik 2026-12-05 |
| K6 | Impor Excel | **Terima keduanya.** Satu kolom `NRP` / `NRP/NIP` (campur) dipilah menurut jenis: PNS → NIP, selainnya → NRP, dan aturan `jenis_tidak_konsisten` tetap berlaku. Berkas dengan kolom `NRP` dan `NIP` terpisah juga diterima. Kunci pencocokan = NRP atau NIP yang terisi | Pemilik 2026-12-05 |
| K7 | Tampilan modul lain | **Satu baris berlabel** di bawah nama: "NRP 87010001" atau "NIP 1987…". Kolom NRP dan NIP terpisah hanya di tabel Master Personel dan di semua CSV | Pemilik 2026-12-05 |
| K8 | Uji | Skrip verify dan skenario keamanan yang membuat personel uji ber-NRP huruf (`UJI-R5H28-A`, sekitar 12 berkas) diubah ke NRP angka, termasuk di rilis ini. Pembersihan data uji tidak lagi memakai awalan NRP. Rinciannya di `/rencana` | Akibat K4, disetujui pemilik 2026-12-05 |
| K9 | Keunikan | NRP unik di antara personel yang belum diarsipkan (indeks lama), NIP unik dengan aturan yang sama. Galat `duplicate_nrp` / `duplicate_nip` | Usulan |
| K10 | Kontrak API | Objek personel di semua respons mendapat `nip` (string, `''` bila kosong), sedangkan `nrp` menjadi NRP saja (`''` bila personel ber-NIP). Body POST/PATCH Master Personel menerima `nrp` **atau** `nip`, tepat satu tidak kosong. Body lama yang hanya berisi `nrp` tetap sah | Usulan |
| K11 | Animo dan UKP | Kecocokan Animo tetap JOIN pada `nrp` saja (Animo = bintara Polri). Prediksi UKP tetap memakai jenis non-PNS; perwira ber-NIP (K3) tetap ikut bila jenisnya Polri, dan ekspornya mendapat kolom NIP | Usulan |

## Alur

1. **Formulir tambah/ubah Master Personel:**
   - tombol pilih **NRP | NIP**, lalu satu kotak isian;
   - mengganti pilihan mengosongkan kotak;
   - validasi K4 dijalankan di browser dan diulang di server.
2. **Tabel Master Personel:** kolom **NRP** dan **NIP** terpisah, dan salah satunya `—`. Pencarian mencakup keduanya. Detail personel menampilkan label yang sesuai.
3. **Impor DATA KGB DAN SL:**
   - pratinjau menampilkan kolom nomor sesuai K6;
   - galat baru: `nip_tidak_sah` (bukan 18 angka), `nrp_tidak_sah` (NRP baru bukan angka ≥ 8), `nomor_ganda` (kolom NRP dan NIP sama-sama terisi), dan `nomor_kosong` (keduanya kosong).
4. **Modul lain:** baris kecil di bawah nama memakai label K7; pencarian `nama / NRP / NIP`.
5. **Ekspor CSV:** kolom `NRP/NIP` diganti dua kolom `NRP;NIP` di 10 modul. `animo` tetap `NRP`.

## Backend yang melayani

Express saja. `infra/Caddyfile:30–32` meneruskan **seluruh `/api/*`** ke `api-express:8080` sejak R6A, dan tidak ada
prefix yang masih ke Go, jadi **Caddyfile tidak berubah**. Semua perubahan ada di `/api/v1/subbagsumda/*` (guard
`AuthorizeOperational`) dan dicatat di `apps/backend-express/docs/API-CONTRACT.md` sebagai § R5H37.

## Endpoint baru / berubah

Tidak ada endpoint baru. Semua perubahan di bawah ini mengubah bentuk endpoint yang sudah ada (K10).

| Metode | Path | Perubahan |
|---|---|---|
| GET | `/subbagsumda/personel`, `/personel/:id`, `/pensiun/alert`, `/dashboard` | Item personel + `nip`; `nrp` hanya NRP. `q` mencari `nip` juga |
| POST, PATCH | `/subbagsumda/personel[/:id]` | Body menerima `nip`. Tepat satu dari `nrp`/`nip` terisi → 400 `invalid_input` bila tidak. Format K4. 409 `duplicate_nip` |
| POST | `/subbagsumda/personel/impor?mode=…` | Pemetaan kolom K6, galat baris baru (lihat Alur). `perubahan[].nrp` menjadi nomor yang terisi + jenisnya |
| GET | `/subbagsumda/personel/impor/contoh` | Contoh berkas memakai kolom `NRP` dan `NIP` terpisah; sheet Petunjuk menjelaskan kolom campur yang tetap diterima |
| GET | `/subbagsumda/{karier,cuti,diklat,kompetensi,kinerja,kesejahteraan,arsip,aset}…` | Objek personel / penanggung jawab + `nip`; pencarian `nip` |
| GET | `/subbagsumda/laporan/ekspor/{personel,pensiun,karier,diklat,kompetensi,cuti,kesejahteraan,kinerja,arsip,ukp}` | Judul `NRP/NIP` → `NRP`, `NIP` (dua kolom) |
| GET | `/subbagsumda/ukp` | Item + `nip` |

Endpoint yang memilih personel lewat pencarian (`CariPersonel` di frontend) ikut mencari NIP.

## Migrasi `078_sumda_personel_nrp_nip.sql`

Dirinci di `/rencana`. Rancangan:

- `ALTER TABLE sdl_sumda_personel ADD COLUMN nip VARCHAR(64)` (panjang sama dengan `nrp` supaya nilai lama muat; aturan 18 angka berlaku di Express, K4) dan `ALTER COLUMN nrp DROP NOT NULL`.
- `UPDATE … SET nip = nrp, nrp = NULL WHERE jenis = 'PNS'` (K5), satu kali, di dalam transaksi migrasi.
- `CHECK (num_nonnulls(nrp, nip) = 1)`, dan CHECK panjang `nip` seperti `nrp` (2–64 setelah `btrim`).
- Indeks unik baru `sdl_sumda_personel_nip_aktif_idx` pada `lower(btrim(nip)) WHERE deleted_at IS NULL`. Indeks `nrp` lama tetap; NULL tidak bentrok.
- **`ALTER` dan `UPDATE` pada tabel lama** butuh entri `REVIEWED_ALTERS` / `REVIEWED_STATEMENTS` di penjaga migrasi (`src/migrations/safety.js`) beserta ujinya di `test/migrations.test.js`.
- Tidak ada permission baru, jadi golden harness 127/128 tidak berubah. Total tabel tetap 132; berkas SQL menjadi 78.
- **Rollback:** image R5H34 **tidak** bisa membaca skema 078 dengan benar. Personel PNS tampil dengan `nrp: null`, PATCH PNS ditolak 400, dan impor lama menduplikasi personel PNS secara senyap. (Koreksi `/rencana`: POST lama **tidak** melanggar CHECK, karena ia mengisi `nrp` dan membiarkan `nip` NULL.) Strateginya ada di Rencana Implementasi §3.

## Otorisasi

- **Bukan Engine A dan bukan Engine B.** Pola R5H27: guard `AuthorizeOperational` + `PERMIT_SQL` (`src/modules/subbagsumda/umum.js`), diputuskan di SQL. Tidak ada visibilitas per baris.
- **Hak tidak berubah:**
  - baca `subbagsumda.personel.read`;
  - tambah/ubah `.create` / `.update`;
  - impor R+C+U (sejak review R5H34 D1);
  - ekspor `subbagsumda.laporan.export` + hak modul.
- NIP tidak lebih rahasia dari NRP, dan keduanya sudah tampil ke pemegang `personel.read`. Tidak ada penyamaran baru.
- **Audit:**
  - `rincian.fields` perubahan personel dapat memuat `nip`, hanya nama field, tanpa nilai (pola R5H27);
  - audit impor tetap hitungan saja.

## Rencana uji

- **`npm test`:** penjaga migrasi 078. Mencakup:
  - urutan MANIFEST;
  - entri daftar putih `ALTER`/`UPDATE`;
  - CHECK `num_nonnulls`.
- **`verify/r5h37-sumda-nrp-nip.js`** (baru):
  - migrasi: personel PNS berpindah ke `nip`, Polri dan tanpa jenis tetap;
  - CHECK menolak baris tanpa nomor atau dengan dua nomor;
  - POST/PATCH dengan `nrp` saja (body lama), dengan `nip` saja, keduanya terisi (400), atau keduanya kosong (400);
  - format K4: NIP 17/19 digit → 400; NRP baru `UJI-1` → 400; NRP lama tidak standar tetap tersimpan saat field lain diubah;
  - `duplicate_nip` dan `duplicate_nrp`;
  - pencarian `q` menemukan NIP di Master Personel dan di modul lain (sampel Karier dan Cuti);
  - impor (K6):
    - kolom campur menghasilkan PNS → NIP;
    - kolom NRP dan NIP terpisah;
    - `nomor_ganda`, `nip_tidak_sah`, `jenis_tidak_konsisten`;
    - kecocokan personel lama lewat NIP;
  - ekspor: 10 modul memuat judul `NRP;NIP`, dan nilai PNS ada di kolom NIP;
  - kecocokan Animo: personel ber-NIP tidak dianggap cocok.
- **Regresi:** verify R5H27–R5H34 dan R5H36. Semuanya diubah ke NRP angka (K8). `verify/r5h32` disesuaikan dengan judul ekspor baru.
- **Suite keamanan:** x-skenario R5H27/R5H33 disesuaikan dengan NRP angka. Skenario tambahan di x13/x14:
  - pengguna `personel.read` saja tidak bisa POST/PATCH `nip`;
  - Superadmin 403;
  - formula Excel di kolom NIP impor dinetralkan di ekspor;
  - kunci body asing selain `nrp`/`nip` → 400.
- **Pembanding Excel R5H34** tetap lulus.
- **Uji browser:** Edge 1440/390, formulir tambah personel NIP, tabel dua kolom, label di satu modul lain, dan impor kolom campur.
- **Harness:** tidak perlu rekam ulang (tidak ada permission baru), tapi bentuk respons personel berubah. Kalau ada golden yang memuat personel Sumda, golden itu harus direkam ulang oleh pemilik. Dicek di `/rencana`.

## Di luar cakupan

- KGB (jadwal, register KGB selesai, rekap per pangkat) dan Satyalancana: rilis berikutnya sesuai urutan pemilik 2026-12-05.
- Nominatif bulanan, Keluar-Masuk, dan rekap per bagian.
- Nomor identitas lain (NIK, NRP lama sebelum pindah status), dan riwayat perubahan NRP ↔ NIP selain audit biasa.
- Memeriksa konsistensi Jenis ↔ jenis nomor di formulir (K3 memilih bebas). Impor kolom campur tetap memakai jenis untuk memilah (K6).
- Animo ber-NIP, dan perubahan tampilan Animo/UKP selain kolom NIP di ekspor UKP.

## Rencana Implementasi

> Disusun 2026-12-05 (subagent `planner`) dari `main` 5d91510. R5H34 (077) **belum** ada di `main`; kerja dimulai
> setelah R5H34 di-merge. Nomor baris di bawah mengacu ke `main` dan akan bergeser di berkas yang juga disentuh R5H34
> (`personel-normalisasi.js`, `ekspor.js`, `personel.js`, `security/index.js`).

### 1. Backend yang diubah

- **Hanya Express.** `infra/Caddyfile:30–32` (`handle /api/*` → `api-express:8080`); Caddyfile tidak berubah. Semua route yang disentuh ada di bawah guard `operational` (`src/app.js:105, 123–142`).
- **Go tidak relevan.** Go pensiun (tag `pre-pensiun-go`) dan tidak mengenal `sdl_sumda_personel`; "rollback ke Go" berarti `/subbagsumda/personel*` 404. Registry lama `/subbagsumda/registry` (Engine B, `sdl_sumda_registry`) tidak tersentuh.

### 2. Dampak kontrak API

Aturan yang berlaku adalah CLAUDE.md "Aturan kontrak API" no. 1 (sejak R6A): endpoint boleh berubah asal dicatat di
`API-CONTRACT.md` dan diuji. Templat `/rencana` masih memuat aturan lama "endpoint lama tidak boleh berubah". K10
menjaga kompatibilitas sejauh mungkin (`nrp` tetap ada, `nip` aditif, body lama sah), tetapi **dua perubahan tidak
kompatibel mundur** dan dicatat: (a) `nrp` = `''` untuk personel ber-NIP; (b) kolom CSV `NRP/NIP` menjadi `NRP;NIP`.

| Endpoint | Perubahan | Kompatibel mundur? |
|---|---|---|
| GET `/personel`, `/personel/:id`, `/pensiun/alert`, `/dashboard` | + `nip`; `nrp` NRP saja; `q` mencari `nip` | Bentuk ya; nilai **tidak** untuk PNS |
| POST/PATCH `/personel[/:id]` | Menerima `nip`; tepat satu terisi, selain itu 400; format K4; 409 `duplicate_nip` | Ya. PATCH lama berisi `nrp` saja atas personel ber-NIP memindahkan nomor ke NRP; dijaga `version` (migrasi menaikkan version baris PNS) |
| POST `/personel/impor` | Pemetaan K6; galat baru `nrp_tidak_sah` (aturan baru), `nip_tidak_sah`, `nomor_ganda`, `nomor_kosong`, `nip_ganda`, `nip_terarsip`, `nomor_beda_kolom`; kunci `nomorJenis` | Aditif |
| GET `/personel/impor/contoh` | Kolom `NRP` dan `NIP` terpisah | Berkas lama tetap diterima |
| GET karier, cuti, diklat (peserta), kompetensi, kesejahteraan, kinerja, aset (penanggungJawab), arsip | + `nip`; `q` mencari `nip` | Aditif; nilai `nrp` berubah untuk PNS |
| GET `/laporan/ekspor/{personel,pensiun,karier,kompetensi,cuti,kesejahteraan,kinerja}` | `NRP/NIP` → `NRP;NIP` | **Tidak** (kolom bergeser) |
| GET `/laporan/ekspor/diklat`, `/arsip` | `NRP peserta;NIP peserta`, `NRP personel;NIP personel` | **Tidak** |
| GET `/laporan/ekspor/ukp`, `/ukp` (R5H34) | + `nip`, header `NRP;NIP`; `animo` tetap `NRP` | Sebagian |

Dicatat di `API-CONTRACT.md` (§ R5H37 baru + penanda `**+R5H37:**` di § R5H27–R5H34) dan `DEVIATIONS.md` (entri
C17, atau nomor berikutnya, dengan temuan T1–T5 di §9, ditulis **sebelum kode**).

### 3. Rollback

Yang rusak bila image R5H34 jalan di atas skema 078: `verify()` (`index.js:229–240`) hanya memeriksa entri MANIFEST
image sehingga image lama menyala tanpa protes; PNS tampil `nrp: null`; PATCH PNS 400 (`personel.js:140`); **impor lama
menduplikasi PNS secara senyap** (`personel-impor.js:92–94` mencari lewat `nrp` saja); personel PNS baru masuk `nrp`.

Dua jalur nyata: (1) jendela `deploy.sh:188` (migrate) → `:195` (up); (2) trap `rollback()` `deploy.sh:142–165`
memasang image `:prev` bila gagal **setelah** migrasi, tanpa mengembalikan DB.

- **A. Migrasi balik terdokumentasi** (satu transaksi): audit hitungan → DROP CONSTRAINT `sdl_sumda_personel_nomor_check` → DROP INDEX `sdl_sumda_personel_nip_aktif_idx` → `UPDATE … SET nrp = nip, nip = NULL, version = version + 1 WHERE nip IS NOT NULL` → `nrp SET NOT NULL`, `DROP COLUMN nip` → hapus baris ledger 078. Lossless untuk nomor; yang hilang hanya informasi K3 (Polri ber-NIP / PNS ber-NRP), yang diekspor dulu. Bentrok NIP = NRP aktif membatalkan seluruh transaksi.
- **B. Maju-perbaiki** dengan hotfix R5H37.x.

**Rekomendasi: B jalur baku, A disiapkan dan diuji sebagai darurat.** SQL A satu sumber di
`src/migrations/balik-078.js` (`BALIK_078`; tidak di `db/migrations/` karena `load()` menolak berkas di luar MANIFEST,
`index.js:147`). Runbook: deploy di luar jam kerja; bila `deploy.sh` mencetak `== ROLLBACK` setelah "7. Migrasi",
jalankan `BALIK_078` sebelum pengguna masuk atau langsung maju-perbaiki; setelah maju lagi, cari PNS ber-`nrp` yang
dibuat sesudah waktu migrasi. Backup `server-backup.sh` tetap jaring terakhir.

### 4. Migrasi `078_sumda_personel_nrp_nip.sql`

Tidak ada view, fungsi, atau tabel lain yang mereferensikan `sdl_sumda_personel.nrp` (hanya `068:11, 34–35, 82–96`).
Urutan pernyataan:

1. Jejak audit `subbagsumda.personel.pisah_nip` (pola 075): hitungan `pindah` dan `tidakStandar`, hanya bila ada PNS (`HAVING`).
2. **[DITINJAU]** `ALTER TABLE sdl_sumda_personel ADD COLUMN nip VARCHAR(64) CHECK (length(btrim(nip)) BETWEEN 2 AND 64), ALTER COLUMN nrp DROP NOT NULL;`
3. **[DITINJAU]** `UPDATE sdl_sumda_personel SET nip = nrp, nrp = NULL, version = version + 1, updated_at = now() WHERE jenis = 'PNS';` (termasuk baris terarsip; `version+1` membuat formulir yang terbuka saat deploy mendapat 409).
4. **[DITINJAU]** `ALTER TABLE sdl_sumda_personel ADD CONSTRAINT sdl_sumda_personel_nomor_check CHECK ((nrp IS NULL) <> (nip IS NULL));` (bukan `num_nonnulls(nrp, nip)`: penjaga memecah klausa per koma, `safety.js:146`).
5. `CREATE UNIQUE INDEX sdl_sumda_personel_nip_aktif_idx ON sdl_sumda_personel(lower(btrim(nip))) WHERE deleted_at IS NULL;`

- **MANIFEST:** `'sql/078_sumda_personel_nrp_nip.sql'` setelah 077. Berkas SQL menjadi 78; tabel tetap.
- **Penjaga:** pernyataan 2–4 lewat `REVIEWED_STATEMENTS` (`safety.js:80–93`, pola R5H33): ekspor `R5H37_NOMOR_SQL` (mentah, bisa dieksekusi) dan `R5H37_NOMOR_STATEMENTS` (ternormal). `REVIEWED_ALTERS` tidak berubah.
- **`test/migrations.test.js`:** (a) hanya tiga pernyataan yang ditinjau diterima; varian ditolak: UPDATE tanpa WHERE, WHERE lain, `SET nrp = NULL` tanpa `nip = nrp`, DROP NOT NULL kolom lain, CHECK dilemahkan, DROP/RENAME/TYPE kolom, DELETE, pernyataan sama di berkas lain; (b) urutan 2 < 3 < 4, audit sebelum UPDATE, indeks NIP ada, selain itu hanya INSERT audit; (c) `BALIK_078` merujuk constraint, indeks, dan ledger yang sama.

### 5. Otorisasi

- **Bukan Engine A, bukan Engine B.** Pola R5H27: `permit(pool).can/need` dengan `PERMIT_SQL` (`umum.js:38–47`): grant unit `subbagsumda` aktif/belum dicabut/belum kedaluwarsa (`:41–42`), role aktif bukan superadmin (`:43`), permission persis (`:44`), `is_active AND NOT must_change_password` (`:45`), bukan pemegang superadmin (`:46`); satu `SELECT EXISTS`, `need` → 403 (`:94–100`).
- Titik pemeriksaan tidak berubah: `personel.js:259` (read), `:297` (create), `:344` (update); impor R+C+U sebelum body dibaca; ekspor `laporan.js:193` + `:197`.
- Tanpa permission dan visibilitas per baris baru. Penyaringan yang ada tetap di SQL (kinerja `kinerja.js:60–76, 222–227`; arsip Terbatas `ekspor.js:19`). Menambah `p.nip` ke daftar kolom tidak memindahkan predikat ke JavaScript.
- Audit: `rincian.fields` memuat nama field `nip` tanpa nilai; impor tetap hitungan; event migrasi `pisah_nip` didaftarkan di `AKTIVITAS_EVENT`/`RINCIAN_KUNCI` (`personel.js:462, 469–473, 530`).

### 6. Berkas dibuat / diubah

**Migrasi dan penjaga:** **baru** `db/migrations/078_sumda_personel_nrp_nip.sql`; `src/migrations/index.js` (MANIFEST); `src/migrations/safety.js`; **baru** `src/migrations/balik-078.js`; `test/migrations.test.js`.

**Express (`src/modules/subbagsumda/`):**
- `umum.js`: `NRP_BARU_RE`, `NIP_RE = /^[0-9]{18}$/`, `cariNomorSql(alias, n)` untuk enam titik pencarian.
- `personel.js`: `NRP_RE` tetap untuk nilai lama; `duplicate_nip`; `nip` di `FIELD_INPUT`/`KOLOM_ISIAN`/`KOLOM`; `validasi` tepat satu + K4 dengan pengecualian nilai lama; `''` → `null`; `mapPersonel` `nrp/nip ?? ''`; pencarian; audit migrasi.
- `personel-normalisasi.js`: `KOLOM_IMPOR` `NRP→nrp`, `NIP→nip`, `NRP/NIP→nomor`; `cariJudul` (wajib salah satu kolom nomor; `nomor` + kolom pisah → `kolom_ganda`; `NRP` tanpa `NIP` = campur); `nomorSel` (sel angka > 15 digit → galat presisi); `normalisasiBaris` campur/pisah.
- `personel-impor.js`: kunci `nrp:`/`nip:`; pencarian kedua kolom dengan `FOR UPDATE` tetap; `nomor_beda_kolom`; nomor = kunci, tidak di-diff; contoh berkas + Petunjuk.
- `ekspor.js`: 10 modul dipecah dua kolom; `ORDER BY coalesce(p.nrp, p.nip)`; + `ukp` (R5H34).
- `karier.js`, `cuti.js`, `diklat.js`, `kompetensi.js`, `kesejahteraan.js`, `kinerja.js`, `aset.js`, `arsip.js`, `ukp.js`: objek personel + `nip`, pencarian. `animo.js` tidak diubah (K11), hanya komentar.

**Frontend (`apps/frontend/src/`, ikut `docs/DESIGN-BRIEF.md`):**
- `SumdaBersama.tsx`: `PersonelCari.nip`, helper `labelNomor` / `<NomorPersonel>`, placeholder "nama, NRP, atau NIP".
- `SumdaPersonelR5H27.tsx`: tombol pilih **NRP | NIP** (`role="radiogroup"`) + satu isian `inputMode="numeric"` (ganti pilihan mengosongkan isian); validasi K4 di browser dengan hint "format lama, boleh dipertahankan"; tabel dua kolom (`—` bila kosong); detail berlabel; pesan `duplicate_nip`.
- `SumdaPersonelImporR5H33.tsx`: pesan galat baru, kolom "Nomor" berlabel.
- Label K7: `SumdaKarierR5H28`, `SumdaCutiR5H30`, `SumdaDiklatR5H29`, `SumdaKesejahteraanR5H30`, `SumdaKinerjaR5H31`, `SumdaAsetR5H31`, `SumdaArsipR5H32`, `SumdaUkpR5H34`. `SumdaR5B.tsx` (registry lama) tidak diubah.

**Verify (`apps/backend-express/verify/`):** **baru** `r5h37-sumda-nrp-nip.js`; **baru** `sumda-personel-uji.js` (`nrpUji`/`nipUji` sintetis berbulan "27" yang mustahil di NRP asli; `bersihkanPersonelUji` berdasarkan penanda `[UJI-R5H2x]` di `nama`, bukan awalan NRP). Diubah ke NRP angka: r5h27–r5h33 dan r5h34 (r5h36/r6c tidak membuat personel).

**Security (`apps/backend-express/security/`):** **baru** `scenarios/r5h37.js` (x16) + registrasi di `index.js`. Diubah ke NRP angka: r5h27–r5h34. Di `r5h32.js:230` pola CSV wajib menyisipkan kolom NIP; data uji SQL dihapus berdasarkan id. Di `r5h33.js:156` uji "beda huruf" menjadi "beda spasi tepi".

**Dokumen:** `API-CONTRACT.md`, `DEVIATIONS.md`, dokumen ini (status, runbook, hasil), catatan R5H15 → 079; `CLAUDE.md` (78 berkas SQL, suite 37/37) hanya dengan persetujuan pemilik.

### 7. Urutan kerja

0. R5H34 di-merge → branch `feat/r5h37-sumda-nrp-nip` dari `main`, tag `pre-r5h37`. Pemilik menjalankan kueri R1. DEVIATIONS T1–T5 ditulis sebelum kode.
1. Migrasi + penjaga + `balik-078.js` + uji → `npm test` hijau → `--migrate` lokal (lokal 0 PNS: audit tidak ditulis, 52 baris tetap di `nrp`).
2. Master Personel (route → authz → handler → test) + helper uji + verify r5h37 bagian M/A + regresi r5h27.
3. Impor + verify bagian B + regresi r5h33.
4. Modul lain + ekspor + verify bagian C + regresi r5h28–r5h32, r5h34.
5. Keamanan: x16 + konversi skenario lama → suite 37/37; uji mutasi.
6. Frontend: `npm run build`, uji browser Edge 1440/390.
7. Dokumen.
8. `/verifikasi`, `/review`, gladi migrasi (R2) sebelum deploy.

### 8. Pengujian

**`verify/r5h37-sumda-nrp-nip.js`** (penanda nama `[UJI-R5H37]`):
- **M. Migrasi dua arah** dalam `BEGIN … ROLLBACK` (harness tidak bisa membaca `db/migrations`, jadi memakai `R5H37_NOMOR_SQL` dan `BALIK_078` dari `src`): `BALIK_078` → NIP kembali ke `nrp`; 078 → PNS ke `nip`, Polri/tanpa jenis tetap, `version+1`; CHECK menolak tanpa nomor dan dua nomor (23514).
- **A. Formulir:** body lama `nrp` saja 201; `nip` saja 201; keduanya/kosong 400; NIP 17/19 digit, huruf, full-width 400; NRP `UJI-1`/7 digit 400; NRP lama tidak standar dipertahankan saat PATCH field lain, diubah ke tidak standar lain 400; PATCH NRP → NIP dengan audit tanpa nilai; `duplicate_nip`/`duplicate_nrp`; NIP terarsip boleh dipakai lagi; `q` menemukan NIP di `/personel`, `/karier`, `/cuti`, dan pencarian `CariPersonel`.
- **B. Impor:** kolom campur (PNS → NIP); kolom terpisah; `NRP/NIP` + `NIP` → `kolom_ganda`; hanya `NIP` sah; `nomor_ganda`, `nomor_kosong`, `nip_tidak_sah`, `jenis_tidak_konsisten`, `nip_ganda`, `nip_terarsip`, `nomor_beda_kolom`; kecocokan personel lama lewat NIP; NIP sel angka → galat; contoh berkas tanpa `NRP/NIP`.
- **C. Ekspor dan modul:** 10 modul `NRP;NIP`, nilai PNS di kolom NIP; `nip` di delapan modul; Animo: personel ber-NIP tidak cocok; UKP + `nip`.

**Regresi:** `npm test`, verify r5h27–r5h34 + r5h36 + r6c, pembanding Excel R5H34. (`npm run verify` masih gagal karena Go pensiun; dicatat terpisah.)

**Skenario keamanan x16** (`security/scenarios/r5h37.js`): Superadmin POST/PATCH `nip` 403; pemegang `personel.read` saja 403; `must_change_password` 403; tanpa CSRF 403; kunci asing (`nomor`, `NIP`, `__proto__`) 400 `invalid_body`; NIP dengan zero-width/U+202E/digit non-ASCII 400; `q` = `%`/`_` tidak membuka seluruh daftar; formula di kolom NIP impor → `nip_tidak_sah`; `nip` berawalan `=` (disisipkan lewat SQL) dinetralkan di CSV; audit tanpa nilai NIP. Uji mutasi: hapus `NIP_RE`, `need(P.update)` PATCH, `duplicate_nip` → hanya x16 (dan x2 untuk `need`) yang merah.

**Harness golden: tidak perlu rekam ulang.** Registry harness Sumda hanya `/api/v1/subbagsumda/registry*` (`harness/registry.js:159–169`), yang membaca `sdl_sumda_registry`, bukan Master Personel; tidak ada permission baru.

**Browser (Edge 1440/390):** tambah personel NIP, ganti pilihan NRP↔NIP, tabel dua kolom, label K7 di Karier, impor kolom campur.

### 9. Risiko, temuan, dan keputusan pemilik

**Temuan (DEVIATIONS):**
- **T1.** Klaim rancangan "POST lama melanggar CHECK" keliru; risiko nyata di §3 (sudah dikoreksi di bagian Migrasi).
- **T2.** `deploy.sh:142–165` mengembalikan image tanpa mengembalikan DB.
- **T3.** Penjaga memecah klausa `ALTER` per koma, sehingga CHECK ditulis `(nrp IS NULL) <> (nip IS NULL)`.
- **T4.** NIP 18 digit di sel angka Excel kehilangan presisi (`personel-normalisasi.js:88`).
- **T5.** `ISIAN_WAJIB` mewajibkan kolom `nrp` (`:20`); berkas yang hanya punya kolom NIP butuh aturan baru.

**Keputusan:**

| # | Hal | Rekomendasi |
|---|---|---|
| R1 | Kueri hitungan produksi (hanya baca, dijalankan pemilik) sebelum deploy — lihat di bawah | Wajib. Non-PNS yang 18 digit **tidak** dipindah migrasi (K5), dikoreksi lewat formulir sesudah deploy |
| R2 | Gladi migrasi: pulihkan backup produksi ke DB lokal sekali pakai, `--migrate`, R1, `BALIK_078`, `--migrate` lagi | Wajib: data lokal 0 PNS, jadi jalur UPDATE hanya teruji verify M |
| R3 | Strategi rollback | B (maju-perbaiki) + A tersedia dan teruji; deploy di luar jam kerja; perbaikan generik `deploy.sh` masuk backlog |
| R4 | Batas atas NRP baru | `^[0-9]{8,18}$` supaya salah ketik panjang tertolak (alternatif: K4 apa adanya, ≤ 64) |
| R5 | Keunikan lintas kolom | Indeks DB NRP dan NIP tetap terpisah (K9 apa adanya). **Diubah pemilik 2026-12-06 (review D1):** formulir menolak nomor yang tersimpan di kolom lain milik personel aktif lain (409 `nomor_beda_kolom`), tanpa indeks/migrasi baru |
| R6 | Impor kolom terpisah dan jenis | Ikut K3: tanpa `jenis_tidak_konsisten` untuk nomor; di kolom campur aturan tetap berlaku |
| R7 | Nomor sudah tersimpan di kolom lain (mis. PNS lama tanpa jenis masih di `nrp`) | Galat baris `nomor_beda_kolom`, bukan pemindahan diam-diam (tanpa ini impor membuat personel ganda) |
| R8 | Kode galat tambahan `nip_ganda`, `nip_terarsip`, `nomor_beda_kolom`, kunci `nomorJenis` | Setujui, supaya pesan tidak menyebut "NRP" untuk NIP |
| R9 | Data uji: NRP/NIP sintetis berbulan "27" + penanda `[UJI-R5H2x]` di nama + helper bersama | Setujui |
| R10 | Skenario keamanan | x16 baru (bukan memperluas x13/x14); suite 37/37 |
| R11 | Ketergantungan R5H34 | Mulai setelah R5H34 masuk `main`; jangan membangun di atas branch R5H34 yang belum di-push |

Kueri R1:

```sql
BEGIN READ ONLY;
SELECT count(*) AS total,
  count(*) FILTER (WHERE jenis='PNS') AS pns_dipindah,
  count(*) FILTER (WHERE jenis='PNS' AND btrim(nrp) !~ '^[0-9]{18}$') AS pns_bukan_18,
  count(*) FILTER (WHERE jenis IS DISTINCT FROM 'PNS' AND btrim(nrp) ~ '^[0-9]{18}$') AS nonpns_18,
  count(*) FILTER (WHERE jenis IS NULL) AS tanpa_jenis,
  count(*) FILTER (WHERE btrim(nrp) !~ '^[0-9]+$') AS nomor_non_angka,
  count(*) FILTER (WHERE jenis IS DISTINCT FROM 'PNS' AND btrim(nrp) ~ '^[0-9]{1,7}$') AS nrp_pendek,
  count(*) FILTER (WHERE deleted_at IS NOT NULL) AS terarsip
FROM sdl_sumda_personel;
SELECT id, jenis, nrp, deleted_at IS NOT NULL AS terarsip FROM sdl_sumda_personel
 WHERE (jenis='PNS' AND btrim(nrp) !~ '^[0-9]{18}$') OR (jenis IS DISTINCT FROM 'PNS' AND btrim(nrp) ~ '^[0-9]{18}$')
 ORDER BY jenis NULLS FIRST, nrp;
-- bila R5H34 sudah di produksi: animo yang kehilangan kecocokan setelah 078 (K11)
SELECT count(*) FROM sdl_sumda_animo a JOIN sdl_sumda_personel p
  ON lower(btrim(p.nrp)) = lower(btrim(a.nrp)) AND p.jenis = 'PNS';
ROLLBACK;
```

## Hasil implementasi (2026-12-06)

Branch `feat/r5h37-sumda-nrp-nip` dari `main` 2d467e7 (R5H34 sudah di-merge, R11), tag lokal `pre-r5h37`.

| Lapisan | Berkas |
|---|---|
| Migrasi | `db/migrations/078_sumda_personel_nrp_nip.sql`; MANIFEST; `safety.js` (`R5H37_NOMOR_SQL/STATEMENTS`); `balik-078.js` (`BALIK_078`); 3 uji di `test/migrations.test.js` — `npm test` 32/32 |
| Express | `umum.js` (`NRP_BARU_RE`, `NIP_RE`, `cariNomorSql`); `personel.js`; `personel-normalisasi.js` (`modeNomor`, `nomorSel`, `nomorStandar`; `nrpSel` tetap untuk Animo); `personel-impor.js`; `ekspor.js`; karier, cuti, diklat, kompetensi, kesejahteraan, kinerja, aset, arsip, ukp |
| Frontend | `SumdaBersama.tsx` (`labelNomor`); `SumdaPersonelR5H27.tsx` (tombol pilih NRP \| NIP + satu isian, tabel kolom NRP dan NIP, detail berlabel); `SumdaPersonelImporR5H33.tsx`; label K7 di 8 halaman modul lain — `tsc --noEmit` lulus |
| Uji | **baru** `verify/r5h37-sumda-nrp-nip.js` (M/A/A2/B/C); **baru** `security/scenarios/r5h37.js` (`x16`); helper `verify/sumda-nomor-uji.js` dan `security/nomor-uji.js`; verify r5h27–r5h33 dan skenario x1–x7, x13 diubah ke NRP angka |
| Dokumen | `API-CONTRACT.md` § R5H37 (+ penanda di § R5H27); `DEVIATIONS.md` C17 (T1–T5); R5H15 → 079 |

### Menyimpang dari rencana

- **Data uji (R9), disetujui pemilik 2026-12-06:** pembersihan data uji tetap lewat **awalan nomor**, bukan penanda
  `[UJI-…]` di nama. Awalan angka per rilis `9927<rilis>` (tahun 99, bulan 27 — mustahil untuk NRP asli); nomor =
  awalan + 8 digit dari hash label (NRP) atau + 12 digit (NIP 18 digit). Pembersihan mencari di kolom `nrp` dan `nip`.
  Skrip yang memakai `PREFIX` juga untuk data non-personel (kode aset, nomor arsip) mendapat konstanta `NOMOR` terpisah.
- **`verify/r5h34` dan skenario `x14` tidak diubah:** personel uji dibuat lewat SQL langsung (tanpa validasi format
  baru) dan nomor Animo tetap di luar K4 (K11).
- **R5 dipersempit (pemilik 2026-12-06, temuan /review D1):** POST/PATCH personel memeriksa nomor yang sama di kolom
  lain milik personel aktif lain → 409 `nomor_beda_kolom` (selaras galat impor R7). Pemeriksaan di aplikasi saja, tanpa
  indeks DB: dua permintaan serentak dengan nomor sama di kolom berbeda masih bisa lolos (diterima; pengaman penuh =
  indeks `coalesce(nip,nrp)` di migrasi baru bila kelak diperlukan).
- **Impor, temuan /review D2:** nomor ganda di dalam satu berkas dikelompokkan per nomor tanpa jenis kolom; nomor yang
  sama sebagai NIP di satu baris dan NRP di baris lain memberi `nip_ganda`/`nrp_ganda` pada semua barisnya.
- **Temuan /review S3:** `cariNomorSql` mengembalikan potongan berkurung, supaya pemakai baru tidak bisa melompati filter
  hak lewat prioritas `OR`.
- **Skenario keamanan `x16`** memakai awalan `992798` (bukan `992799` milik skenario lama) supaya pemeriksaan "audit tanpa
  nilai nomor" tidak tercampur.

### Hasil `/verifikasi` dan `/review` (2026-12-06)

`npm test` 32/32 · `--migrate` 078 lokal · `verify/r5h37` lulus (+ D1/D2) · regresi r5h27–r5h34, r5h36 lulus (r5h33:
berkas mentah diganti NRP angka) · `npm run verify` lulus · keamanan **37/37** · uji mutasi x16 (penjaga NIP dan
pemeriksaan D1 dilepas → x16 merah) · `npm run build` frontend · browser Edge 1440/390. /review: tanpa temuan wajib;
D1, D2, S3 diperbaiki di branch ini.

### Masih perlu sebelum deploy

Gladi migrasi pada salinan backup produksi (R2) dan kueri R1 oleh pemilik.
