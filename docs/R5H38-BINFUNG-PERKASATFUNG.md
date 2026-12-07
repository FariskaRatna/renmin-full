# R5H38 — Subbagbinfung: Perkasatfung (Peraturan Satuan Fungsi)

Status: **diimplementasikan 2026-12-06** (branch `feat/r5h38-binfung-sop`, belum di-push). Suite keamanan **37/37**
(x17 baru; uji mutasi a/b/d + batas lampiran + daftar tipe tertangkap), `npm test` 31/31, build frontend hijau, verify
r5h38 **139/139** di DB dev (080 + 082 diterapkan 2026-12-06), uji browser 1440/390 (buat → tahapan → unggah v1/v2 → nomor →
sahkan → riwayat; Kabagrenmin baca saja; jenis lampiran rapat + daftar periksa). /review: W1, D1, D2, D4 diperbaiki.
**Tambahan K15–K20** (jenis lampiran Rapat Pembahasan, migrasi 082) disetujui, diimplementasikan, dan di-/review; temuan
W1/W2/S1/S2/S3/S5 diperbaiki (`084fdcf` + dokumen), suite keamanan 37/37, uji mutasi S1/S2/S3 tertangkap; S4: pemilik memilih batas 10 lampiran aktif (30 total) per tahapan. **Belum:** rekam ulang golden n:77/127/128 (pemilik). Lihat [Hasil implementasi](#hasil-implementasi-2026-12-06). Kerangka awal; isian rinci per tahapan menyusul dari pemilik.
Branch `feat/r5h38-binfung-sop` (worktree `D88/sdl-binfung`, dari `main` 2d467e7). Migrasi **080**
(078 = R5H37, 079 dipesan R5H15). Skenario keamanan **x17** (x16 dipakai R5H37).
Semua keputusan terjawab (K7, rujukan K4a, riwayat K11/K12/K14, 2026-12-06). 

## Kebutuhan (kata pemilik)

> "buatkan menu untuk membuat perkasatfung ya (peraturan satuan fungsi) untuk yang bagian densus ini, isinya tuh ada
> hirarki perkasatfung itu yaitu otomatis perkadensus karena ini memang dilingkup densus kan ya, lalu nomor dokumen dan
> tahun (ini bisa diisi nanti diakhir karena dapetnya dari stum pas hampir udah sah aturannya), dan tentang (judul),
> dibawahnya baru tahapan pekerjaannya yang fleksibel sih, bisa ditambah sebanyak apapun, mirip-mirip yang ada di menu
> subbagren yang kayak bikin dokumen perancangan, cuma ini tahapannya cuma ada proses kegiatan yang sejenis rapat
> pertemuan gitu dan penyusunan dokumen (proses dokumen) [...] untuk isi dari masing-masing kegiatan itu nanti aku kasih
> tahu, tapi kamu kerjakan dulu kerangka awalnya"

Jawaban klarifikasi (2026-12-06):

1. Hak akses: ikut usulan (permission baru; op/staf/Kasubbagbinfung kelola, Kabagrenmin baca).
2. "kalau sah ya sah saja ga bisa diedit lagi, nanti baru bikin aturan baru sih harusnya" — Sah = final, tanpa buka kembali.
3. Nama dan isian umum tahapan: ikut usulan.
4. "untuk format nomor belum pasti, buat agar teks bebas dulu".
5. "hapus menu yang ada lalu ganti menjadi perkasatfung itu" — menu SOP/Regulasi diganti.
6. "untuk sahkan itu bagian kasubbagbinfung sih" — K7.
7. "ditambah juga deh rujukan untuk yang isian diatas, jadi rujukan tuh bisa dari perpol, perkap, atau dokumen hukum
   (misal UU, UUD, atau catatan-catatan hukum lainnya), ini dibuat free text saja dulu" — K4a.
8. "untuk riwayat misalkan dokumen itu ada history nya ya, jadi misal ada upload ganti yang lama tidak akan hilang,
   selain itu aman" — K11, K12, K14; K13 dan hapus dokumen Konsep disetujui.

## Keputusan

| # | Hal | Keputusan | Sumber |
|---|---|---|---|
| K1 | Penempatan | Menu **Perkasatfung** di sidebar Subbagbinfung, **menggantikan** menu "SOP, Regulasi & Metode" (posisi pertama). Alamat `/subbagbinfung/perkasatfung[/<id>]` (pola RouteR5H26) | Pemilik (5) |
| K2 | Menu lama | Menu `sop` dihapus dari sidebar dan dari route frontend. **Data lama tidak dihapus**: baris `sdl_binfung_registry` ber-`kind='sop'` dan endpoint registry tetap utuh (tanpa migrasi data, tanpa DELETE). Lima menu Binfung lain tidak berubah | Pemilik (5); pengamanan data = usulan |
| K3 | Hak | Permission baru **`subbagbinfung.perkasatfung.read`** dan **`subbagbinfung.perkasatfung.manage`**. `manage` → `br_op_subbagbinfung`, `br_staf_subbagbinfung`, `br_kasubbagbinfung`; `read` → `br_kasubbagbinfung`, `br_kabagrenmin`. `manage` juga memberi hak baca. Superadmin ditolak (guard operasional) | Pemilik (1) |
| K4 | Data dokumen | **Hierarki**: kolom tersimpan, nilai tunggal `perkadensus` (CHECK), diisi server, tampil "Perkadensus" dan tidak bisa diubah. **Nomor**: teks bebas ≤ 100 karakter, opsional. **Tahun**: 4 digit (2000–2100), opsional. **Tentang**: wajib, ≤ 300 karakter. Kombinasi hierarki + nomor (case-insensitive, spasi dirapikan) + tahun **unik** bila keduanya terisi | Pemilik (4) + kebutuhan |
| K4a | Rujukan | Field **Rujukan** di identitas dokumen: teks bebas multi-baris, opsional, ≤ 4000 karakter, untuk dasar hukum (Perpol, Perkap, UU, UUD, catatan hukum lain). Saran di formulir: satu rujukan per baris. Ikut terkunci saat Sah. Belum terstruktur (jenis/nomor/tahun rujukan) dan tidak tertaut ke dokumen lain | Pemilik (7) |
| K5 | Status | `Konsep` (baru dibuat) · `Dalam Proses` (otomatis begitu ada ≥ 1 tahapan aktif; kembali Konsep bila semua tahapan ditarik) · `Sah`. Pengguna tidak memilih Konsep/Dalam Proses; status itu turunan dari data | Pemilik (2) |
| K6 | Sah = final | Pengesahan lewat aksi terpisah "Sahkan" dengan konfirmasi. Syarat: nomor **dan** tahun terisi, ≥ 1 tahapan. Setelah Sah, **dokumen, tahapan, dan lampiran terkunci permanen** (409 `perkasatfung_sah`); tidak ada buka kembali. Perubahan aturan = membuat Perkasatfung baru. Tanggal sah dan pengesah dicatat | Pemilik (2) |
| K7 | Siapa mengesahkan | **Hanya Kasubbagbinfung**, lewat permission ketiga **`subbagbinfung.perkasatfung.sahkan`** yang hanya diberikan ke `br_kasubbagbinfung` (D2), dicek di SQL. Operator dan staf tidak melihat tombol Sahkan dan ditolak 403 | Pemilik (6) |
| K8 | Jenis tahapan | Dua jenis, kunci tetap di skema: **`rapat` = Rapat Pembahasan** (rapat/pertemuan) dan **`naskah` = Penyusunan Naskah** (proses dokumen). Jumlah tahapan tidak dibatasi aturan bisnis; batas teknis 200 per dokumen | Pemilik (3) |
| K9 | Isian umum tahapan | Sementara sama untuk kedua jenis: **nama kegiatan** (wajib, ≤ 200) · **tanggal** (wajib) · **catatan** (opsional, ≤ 4000) · **lampiran PDF** (opsional). Kolom `isian JSONB` disiapkan kosong untuk field khusus per jenis yang menyusul (pola R5H16 `tahap-katalog`), sehingga rilis isian nanti tidak butuh migrasi tabel | Pemilik (3) |
| K10 | Urutan tahapan | Diurutkan menurut tanggal, lalu waktu dibuat. Tanpa nomor urut manual | Pemilik (3) |
| K11 | Ubah/hapus | Selama belum Sah: identitas dokumen dan tahapan boleh diubah; lampiran boleh ditambah, **diganti**, dan ditarik. **Tidak ada yang hilang**: menghapus tahapan atau lampiran = **ditarik** (soft delete, `ditarik_at/by` + alasan opsional), tersembunyi dari tampilan utama tetapi tetap ada di Riwayat beserta berkasnya. Satu-satunya hapus fisik: **dokumen berstatus Konsep yang belum pernah punya tahapan** (isi masih kosong). Semua mutasi pakai `version` (konkurensi optimistis) | Pemilik (8) |
| K12 | Lampiran berversi | Setiap lampiran punya **riwayat versi**: "Ganti berkas" menambah versi baru (v2, v3, …); **versi lama tidak pernah ditimpa atau dihapus**, tetap bisa dilihat dan diunduh lewat "Riwayat · N versi". Tampilan utama menampilkan versi terbaru. Tiap versi mencatat pengunggah, waktu, ukuran, SHA-256, dan catatan opsional. PDF saja, maks 5 MB per versi, maks 10 lampiran aktif per tahapan, maks 20 versi per lampiran (**diganti K18/K20**: PDF/JPG/PNG/DOCX/XLSX/PPTX per jenis, 10 MB, 10 aktif / 30 total). Memakai helper bersama Sumda `lampiran.js` (validasi magic byte, nama aman, `pasangHeaderUnduh`), disegel `SDL_EVIDENCE_KEY`, disimpan lewat `src/storage/files.js` (DB atau RustFS, kompatibel R6C) | Pola R5H31/R5H36 |
| K13 | Daftar | Cari (tentang/nomor) · filter status dan tahun · paginasi server. Detail menampilkan identitas dokumen lalu linimasa tahapan | Usulan |
| K14 | Riwayat dokumen | Tab **Riwayat** di detail Perkasatfung: setiap peristiwa (buat, ubah identitas dengan nilai lama → baru, tambah/ubah/tarik tahapan, unggah/ganti/tarik lampiran, sahkan) tercatat dengan waktu, aktor, dan ringkasan, di tabel khusus `sdl_binfung_perkasatfung_riwayat` (hanya INSERT). Perubahan isian tahapan juga menyimpan nilai lama → baru. Ditambah audit trail umum `sdl_audit_events` | Pemilik (8) |

## Alur

```
Buat Perkasatfung (Perkadensus, tentang, rujukan) ──► [Konsep]
  └─► tambah tahapan (Rapat Pembahasan / Penyusunan Naskah) ──► [Dalam Proses]
        ├─► ubah/tarik tahapan, tambah/ganti/tarik PDF (versi lama tetap), kapan saja selama belum Sah
        ├─► isi nomor + tahun (dari Stum, menjelang sah)
        └─► Sahkan (Kasubbag; nomor+tahun terisi, ≥1 tahapan) ──► [Sah] terkunci permanen
                                                           (perubahan = Perkasatfung baru)
```

## Backend yang melayani

**Express saja.** `infra/Caddyfile:30–32` meneruskan seluruh `/api/*` ke `api-express:8080`; backend Go sudah
pensiun sejak R6A, jadi tidak ada sisi Go yang perlu disamakan.

Modul baru `apps/backend-express/src/modules/subbagbinfung/perkasatfung.js` (folder baru), di-mount di `app.js`
sebelum router registry Binfung: `v1.use('/subbagbinfung/perkasatfung', operational, createPerkasatfungRouter(...))`.
`operational` = AuthorizeOperational (login, CSRF non-GET, aktif, `NOT must_change_password`, bukan Superadmin).

## Endpoint baru

Semua di `/api/v1/subbagbinfung/perkasatfung`, guard O, `Cache-Control: no-store`, body/query strict (kunci asing →
400). `R` = read atau manage, `M` = manage, `K` = pengesah (K7).

| Metode | Jalur | Hak | Isi |
|---|---|---|---|
| GET | `/capabilities` | — | `{canRead,canManage,canSahkan,opsi:{hierarki,jenisTahapan,status}}` |
| GET | `/?q=&status=&tahun=&page=&size=` | R | Daftar berpaginasi + jumlah tahapan per dokumen |
| POST | `/` | M | `{tentang,nomor?,tahun?,rujukan?}` → 201, status Konsep, hierarki `perkadensus` |
| GET | `/:id?ditarik=1` | R | `{item, tahapan[] (lampiran versi terbaru + jumlah versi, tanpa isi berkas)}`; `ditarik=1` ikut menampilkan tahapan/lampiran yang ditarik |
| GET | `/:id/riwayat?page=&size=` | R | Peristiwa K14, terbaru dulu |
| PATCH | `/:id` | M | `{tentang?,nomor?,tahun?,rujukan?,version}`; Sah → 409; duplikat nomor+tahun → 409 `nomor_sudah_dipakai` |
| DELETE | `/:id?version=` | M | Hapus fisik hanya Konsep yang belum pernah punya tahapan (K11), selain itu 409 `pernah_ada_tahapan` / `perkasatfung_sah` |
| POST | `/:id/sahkan` | K | `{version}`; tanpa nomor/tahun → 409 `nomor_tahun_wajib`; tanpa tahapan → 409 `tahapan_wajib` |
| POST | `/:id/tahapan` | M | `{jenis,nama,tanggal,catatan?}` → 201 |
| PATCH | `/:id/tahapan/:tahapId` | M | `{nama?,tanggal?,catatan?,version}`; jenis tidak bisa diubah |
| POST | `/:id/tahapan/:tahapId/tarik` | M | `{alasan?,version}`: tahapan ditarik (soft), lampirannya tetap tersimpan |
| POST | `/:id/tahapan/:tahapId/lampiran` | M | Multipart `file` (+ `catatan` opsional) → 201, lampiran baru v1 (≤ 10 aktif per tahapan; **diganti K15/K20**: + `jenis`, 10 aktif / 30 total, lihat API-CONTRACT) |
| POST | `/:id/tahapan/:tahapId/lampiran/:lampId/versi` | M | Multipart `file` (+ `catatan`) → 201, versi baru; lebih dari 20 versi → 409 `batas_versi` |
| GET | `/:id/tahapan/:tahapId/lampiran/:lampId/versi` | R | Daftar versi (tanpa isi berkas) |
| GET | `/:id/tahapan/:tahapId/lampiran/:lampId/versi/:versi/berkas` | R | Unduh PDF versi tertentu (`terbaru` = versi terakhir) |
| POST | `/:id/tahapan/:tahapId/lampiran/:lampId/tarik` | M | `{alasan?}`: lampiran ditarik (soft), semua versinya tetap |

Kode galat baru: `perkasatfung_sah`, `nomor_sudah_dipakai`, `nomor_tahun_wajib`, `tahapan_wajib`, `pernah_ada_tahapan`,
`batas_versi`, `sudah_ditarik`.
Dipakai ulang: `invalid_input`, `invalid_body`, `not_found`, `access_denied`, `version_conflict`, `invalid_file_type`,
`file_too_large`, `batas_lampiran`, `evidence_*`, `file_storage_unavailable`.

Semua dicatat sebagai § R5H38 di `apps/backend-express/docs/API-CONTRACT.md`. Endpoint registry Binfung lama **tidak
berubah** (K2).

## Migrasi

`db/migrations/080_binfung_perkasatfung.sql` (berkas baru) + baris di `MANIFEST`; penjaga `npm test`.

- `sdl_binfung_perkasatfung`: `hierarki` CHECK `= 'perkadensus'`, `nomor` VARCHAR(100) NULL, `tahun` SMALLINT NULL
  CHECK 2000–2100, `tentang` VARCHAR(300) NOT NULL, `rujukan` TEXT NULL
  CHECK panjang ≤ 4000, `status` CHECK (`konsep`,`proses`,`sah`), `disahkan_at`,
  `disahkan_by`, `version`, kolom audit. CHECK `status='sah'` ⇒ nomor, tahun, `disahkan_*` terisi. UNIQUE parsial
  `(hierarki, lower(nomor), tahun) WHERE nomor IS NOT NULL AND tahun IS NOT NULL`.
- `sdl_binfung_perkasatfung_tahap`: `perkasatfung_id` FK (RESTRICT), `jenis` CHECK (`rapat`,`naskah`), `nama`, `tanggal`,
  `catatan`, `isian JSONB '{}'` (CHECK object), `ditarik_at/by/alasan`, `version`, kolom audit; indeks `(perkasatfung_id, tanggal, created_at)`.
- `sdl_binfung_perkasatfung_lampiran`: induk lampiran per tahapan (`tahap_id` FK RESTRICT, `ditarik_at/by/alasan`, kolom audit).
- `sdl_binfung_perkasatfung_lampiran_versi`: `lampiran_id` FK RESTRICT, `versi` (UNIQUE per lampiran, 1..20), catatan,
  metadata + kolom berkas tersegel mengikuti pola `sdl_sumda_aset_lampiran` (kompatibel R6C: kolom isi lama atau
  `storage_key`). **Tanpa UPDATE/DELETE di kode**: versi hanya ditambah.
- `sdl_binfung_perkasatfung_riwayat`: `perkasatfung_id`, `peristiwa`, `ringkasan`, `detail JSONB` (lama → baru), aktor,
  waktu; hanya INSERT.
- Tidak ada `ON DELETE CASCADE` dari dokumen ke anak-anaknya: hapus fisik dokumen hanya mungkin saat belum ada anak.
- Seed permission K3 dan grant role mengikuti pola `072_sumda_kinerja_aset.sql`, ditambah baris yang sama di
  `src/cli/seed-bagrenmin.js` untuk database baru.
- Tabel versi lampiran didaftarkan ke daftar tabel `src/storage/files.js` dan pembersih objek yatim; semua versi (termasuk
  yang ditarik) tetap dihitung sebagai rujukan, jadi objeknya tidak pernah dianggap yatim.
- Tidak ada perubahan pada `sdl_binfung_registry` (K2).

## Otorisasi

- **Bukan Engine A atau B.** Pola Subbagsumda: `PERMIT_SQL` (seperti `subbagsumda/umum.js:38`) dengan
  `unit_key='subbagbinfung'`, mencocokkan permission `subbagbinfung.perkasatfung.*` lewat grant aktif, role aktif,
  dan keanggotaan unit **di dalam SQL**. Helper diletakkan di `modules/subbagbinfung/umum.js` (tidak meng-import modul
  Sumda untuk hal yang spesifik unit).
- Satu unit pemilik, tanpa scope `own`/`assigned` dan tanpa klasifikasi: semua pemegang `read` melihat semua
  Perkasatfung.
- Pengesah (K7) dicek di SQL lewat permission `subbagbinfung.perkasatfung.sahkan` (D2), bukan di JavaScript.
- Penguncian Sah ditegakkan di SQL (`WHERE status<>'sah'` / `SELECT … FOR UPDATE` lalu cek) di setiap mutasi, bukan
  hanya di UI.
- Berkas diambil **setelah** query ber-RBAC mengembalikan baris; tidak ada I/O object storage di dalam transaksi (R6C W2).
  Kepemilikan berantai dicek: `lampId` ∈ `tahapId` ∈ `id`.
- Dampak golden: permission baru mengubah respons daftar permission/role → golden **direkam ulang oleh pemilik**.

## Frontend

- Halaman baru `BinfungPerkasatfungR5H38.tsx` (+ CSS bila perlu), mengikuti `docs/DESIGN-BRIEF.md` dan sistem desain
  SDL: daftar berupa tabel, detail berupa kartu identitas + linimasa tahapan, modal tambah/ubah tahapan dengan pilihan
  jenis "Rapat Pembahasan" / "Penyusunan Naskah".
- Tiap lampiran: tombol **Ganti berkas** dan **Riwayat · N versi** (daftar v1…vN dengan pengunggah, waktu, catatan,
  pratinjau/unduh). Tahapan dan lampiran yang ditarik disembunyikan, bisa dimunculkan lewat "Tampilkan yang ditarik".
  Tab **Riwayat** di detail dokumen menampilkan linimasa peristiwa K14.
- Status Sah tampil sebagai badge dan semua tombol ubah disembunyikan; aksi "Sahkan" hanya tampil bila `canSahkan`,
  dengan dialog konfirmasi yang menyebut bahwa pengesahan tidak bisa dibatalkan.
- `App.tsx`: modul `sop` di definisi unit Binfung diganti modul `perkasatfung`; route `sop` dihapus dari daftar
  `BinfungR5C`. `BinfungR5C.tsx` dibiarkan memuat skema `sop` (tidak terjangkau) atau dibersihkan; diputuskan di
  `/rencana`.

## Rencana uji

- **`verify/r5h38-binfung-perkasatfung.js`**:
  - buat dokumen: hierarki selalu `perkadensus` (nilai kiriman klien ditolak sebagai kunci asing), tentang wajib, nomor
    teks bebas, tahun di luar rentang → 400; rujukan multi-baris tersimpan apa adanya, > 4000 karakter → 400;
  - status turunan: Konsep → Dalam Proses saat tahapan pertama, kembali Konsep saat tahapan aktif terakhir ditarik;
  - riwayat: ganti berkas 3× → 3 versi, v1 dan v2 masih terunduh byte identik; tarik lampiran/tahapan → hilang dari
    tampilan utama, muncul dengan `ditarik=1`, berkasnya masih terunduh; 21 versi → 409; tab Riwayat mencatat setiap
    peristiwa dengan nilai lama → baru; hapus dokumen yang pernah punya tahapan → 409;
  - tahapan dua jenis, jenis lain → 400; urutan menurut tanggal; jumlah banyak (mis. 30) tetap diterima;
  - duplikat nomor+tahun (beda huruf besar/spasi) → 409;
  - sahkan tanpa nomor/tahun → 409, tanpa tahapan → 409, oleh non-pengesah → 403 (K7), lengkap → Sah;
  - setelah Sah: PATCH dokumen/tahapan, tambah/hapus tahapan/lampiran, DELETE dokumen, sahkan ulang → 409;
  - lampiran PDF unggah/unduh byte identik, non-PDF/terlalu besar/lebih dari 10 → 400/409;
  - konflik `version` → 409; Kabagrenmin hanya baca (mutasi 403); Superadmin 403;
  - endpoint registry Binfung lama (`kind=sop`) masih menjawab seperti sebelumnya (K2).
- **Suite keamanan `x17`** di `scripts/security-test-express.sh`: akun tanpa permission dan akun unit lain ditolak di
  semua endpoint; mutasi tanpa CSRF; IDOR lampiran/versi (`lampId`/`tahapId`/`versi` milik dokumen lain); PDF palsu (magic byte,
  polyglot); nama berkas berbahaya di `Content-Disposition`; mutasi setelah Sah lewat semua jalur; mode `s3` dengan
  RustFS sekali pakai. Target 38/38 bila R5H37 (x16) sudah masuk, 37/37 bila belum.
- **Browser** (Edge): akun op dan Kasubbagbinfung; buat → tambah tahapan dua jenis + PDF → isi nomor/tahun → sahkan →
  pastikan terkunci; menu SOP lama tidak tampil; screenshot 1440 dan 390; persetujuan UI pemilik.

## Di luar cakupan

- **Isian rinci per jenis tahapan** (menyusul dari pemilik; masuk ke `isian JSONB` tanpa migrasi tabel).
- Format/penomoran otomatis dan validasi pola nomor dari Stum.
- Hierarki selain Perkadensus.
- Rujukan terstruktur (jenis/nomor/tahun/tautan) dan pencarian berdasarkan rujukan.
- Alur persetujuan berjenjang, TTD elektronik, dan pembuatan naskah/PDF peraturan dari sistem.
- Pencabutan/perubahan aturan yang menautkan Perkasatfung lama ke yang baru.
- Ekspor CSV/laporan dan dashboard Binfung untuk Perkasatfung.
- Migrasi atau penghapusan data SOP/Regulasi lama (K2); lima menu Binfung lain.

## Rencana Implementasi

Status: rencana 2026-12-06 (disusun subagent `planner`), **§10 disetujui pemilik 2026-12-06** (lihat [Keputusan §10](#keputusan-pemilik-atas-10-2026-12-06)). Dasar cabang:
`feat/r5h38-binfung-sop` dari `main` 2d467e7 (migrasi terakhir 077, suite keamanan 36). R5H37 (078, x16) ada di branch
lain; R5H15 memesan 079. Tag `pre-r5h38` dipasang di titik cabang.

### 1. Backend yang diubah

**Express saja.** `infra/Caddyfile:30–32` meneruskan seluruh `/api/*` ke `api-express:8080`, tanpa route ke Go. Go
pensiun (tag `pre-pensiun-go`), tidak disentuh.

Mount baru di `apps/backend-express/src/app.js` sesudah baris 121 (`/subbagbinfung/opsi-dropdown`):
`v1.use('/subbagbinfung/perkasatfung', operational, createPerkasatfungRouter({ pool, config, files }))`.
Tidak bertabrakan dengan `/subbagbinfung/registry` (`app.js:109`): Express mencocokkan per segmen, dan tidak ada mount
`/subbagbinfung` saja.

**Rollback ke Go: tidak mungkin lagi** (Caddy tanpa route Go; aturan kontrak 6). Seandainya Go dijalankan: semua path
`/subbagbinfung/perkasatfung/*` 404, kelima tabel baru tidak dibaca, registry `kind=sop` tetap dilayani, dua permission
baru tampil tanpa endpoint.

### 2. Rollback

Rollback = image Express sebelumnya (`pre-r5h38`). Aman tanpa restore: `migrations.verify()` hanya memeriksa berkas di
MANIFEST image itu (`index.js:230–241`); 080 hanya menambah tabel, permission, dan grant. Frontend lama memunculkan lagi
menu SOP (data utuh, K2). Objek RustFS `bf-ps/` tidak dikenal image lama, jadi pembersih lama tidak menyentuhnya.
`DROP TABLE` terlarang (`safety.js:95`); `pg_dump -Fc` sebelum `--migrate`.

### 3. Dampak ke kontrak API

§ R5H38 baru di `apps/backend-express/docs/API-CONTRACT.md` (sesudah § R5H36, atau § R5H37 bila sudah masuk).
DEVIATIONS memakai **C18** (C17 kemungkinan dipakai R5H37; periksa saat merge).

Semua endpoint di `/api/v1/subbagbinfung/perkasatfung`, guard O, `Cache-Control: no-store`; body strict → 400
`invalid_body`, query strict → 400 `invalid_input`. `R` = read atau manage, `M` = manage, `K` = pengesah (grant aktif
`br_kasubbagbinfung` di unit subbagbinfung yang memegang manage). Route literal sebelum `/:id`; non-UUID → 404.

| Metode | Path | Hak | Body / respons ringkas | Galat khusus |
|---|---|---|---|---|
| GET | `/capabilities` | — | `{canRead,canManage,canSahkan,maksLampiran:10,maksLampiranTotal:30,maksVersi:20,maksTahapan:200,opsi:{hierarki,jenisTahapan,status}}` (kode + label) | — |
| GET | `/?q=&status=&tahun=&page=&size=` | R | `{items[{id,hierarki,nomor,tahun,tentang,status,jumlahTahapan,disahkanAt,version}],total,page,size}`; `q` ILIKE ter-escape atas tentang/nomor; `size` ∈ {10,25,50,100}; urut `created_at DESC, id` | 400 |
| POST | `/` | M | `{tentang,nomor?,tahun?,rujukan?}` → 201; hierarki diisi server; kunci `hierarki` → 400 | 409 `nomor_sudah_dipakai` |
| GET | `/:id?ditarik=1` | R | `{item,tahapan[{…,lampiran[{id,ditarik,versiTerbaru,jumlahVersi}]}]}`, tanpa isi berkas/`storage_key`; penyaringan ditarik di `WHERE` | 404 |
| GET | `/:id/riwayat?page=&size=` | R | `{items[{peristiwa,ringkasan,detail,oleh,pada}],…}` terbaru dulu | 404 |
| PATCH | `/:id` | M | `{tentang?,nomor?,tahun?,rujukan?,version}`; kunci absen = tetap; `null`/`''` = kosongkan nomor/tahun/rujukan | 409 `perkasatfung_sah`, `version_conflict`, `nomor_sudah_dipakai` |
| DELETE | `/:id?version=` | M | Hapus fisik Konsep yang belum pernah punya tahapan | 409 `pernah_ada_tahapan`, `perkasatfung_sah`, `version_conflict` |
| POST | `/:id/sahkan` | K | `{version}` → `{item}` | 403; 409 `nomor_tahun_wajib`, `tahapan_wajib`, `perkasatfung_sah`, `version_conflict` |
| POST | `/:id/tahapan` | M | `{jenis,nama,tanggal,catatan?}` → 201; `isian` diisi server `{}` | 409 `perkasatfung_sah`, `batas_tahapan` |
| PATCH | `/:id/tahapan/:tahapId` | M | `{nama?,tanggal?,catatan?,version}`; `jenis` → 400 | 409 `sudah_ditarik`, `perkasatfung_sah`, `version_conflict` |
| POST | `/:id/tahapan/:tahapId/tarik` | M | `{alasan?,version}` | 409 `sudah_ditarik`, `perkasatfung_sah` |
| POST | `/:id/tahapan/:tahapId/lampiran` | M | Multipart `file` + `catatan?` → 201 `{id,versi:1,sha256}` | 400 `invalid_file_type`/`one_file_required`; 413 `file_too_large`; 409 `batas_lampiran`/`sudah_ditarik`/`perkasatfung_sah` |
| POST | `/:id/tahapan/:tahapId/lampiran/:lampId/versi` | M | Multipart `file` + `catatan?` → 201 `{versi,sha256}` | sama + 409 `batas_versi` |
| GET | `/:id/tahapan/:tahapId/lampiran/:lampId/versi` | R | `{items[{versi,filename,size,sha256,catatan,uploadedAt,uploadedByName}]}` | 404 |
| GET | `/:id/tahapan/:tahapId/lampiran/:lampId/versi/:versi/berkas` | R | PDF via `pasangHeaderUnduh`; `:versi` = `terbaru` atau 1–20 | 404; 503 `evidence_*`/`file_storage_unavailable` |
| POST | `/:id/tahapan/:tahapId/lampiran/:lampId/tarik` | M | `{alasan?}` | 409 `sudah_ditarik`, `perkasatfung_sah` |

Kode galat baru: `perkasatfung_sah`, `nomor_sudah_dipakai`, `nomor_tahun_wajib`, `tahapan_wajib`, `pernah_ada_tahapan`,
`batas_versi`, `sudah_ditarik`, `batas_tahapan` (tambahan atas dokumen, untuk batas teknis 200).

**Endpoint lama:** tidak ada kode yang berubah. Hanya data `GET /admin/permissions` dan `/admin/roles` bertambah
2 permission + 5 grant. Registry `/subbagbinfung/registry/*` termasuk `?kind=sop` (harness n:38–42) tetap.
**Golden:** hanya varian `superadmin` di `harness/golden/admin/127__…`/`128__…` berubah → **direkam ulang pemilik**.
Path baru tidak masuk `harness/registry.js` (pola R5H36).

### 4. Migrasi `db/migrations/080_binfung_perkasatfung.sql`

**Celah nomor 077 → 080 sah.** `load()` (`src/migrations/index.js:145–155`) hanya menuntut daftar berkas terurut sama
persis dengan `MANIFEST`; `test/migrations.test.js` tidak menuntut nomor berurutan. Bila 080 terpasang lebih dulu di
produksi, 078/079 nanti tetap diterapkan (080 tidak bergantung pada keduanya). Saat R5H37 merge: konflik tekstual kecil
di `MANIFEST` dan `migrations.test.js`, disisipkan 078.

DDL ringkas (pola 076: FK tanpa klausa ON-UPDATE, tanpa `ALTER`, deskripsi tanpa kata "update"):

- `sdl_binfung_perkasatfung`: `id` UUID; `hierarki VARCHAR(16) DEFAULT 'perkadensus' CHECK (='perkadensus')`;
  `nomor VARCHAR(100) NULL` (btrim 1..100); `tahun SMALLINT NULL` 2000–2100; `tentang VARCHAR(300)` (btrim 3..300);
  `rujukan TEXT NULL` (≤ 4000); `status` CHECK (`konsep`,`proses`,`sah`) default `konsep`; `disahkan_at`, `disahkan_by`;
  `created_by/updated_by`, `version ≥ 1`, waktu. CHECK `(status='sah') = (disahkan_at/by terisi)` dan
  `status<>'sah' OR (nomor AND tahun terisi)`. UNIQUE parsial `(hierarki, lower(regexp_replace(btrim(nomor),'\s+',' ','g')), tahun)
  WHERE nomor/tahun NOT NULL` → 23505 dipetakan ke `nomor_sudah_dipakai`. Indeks `(status, created_at DESC)`, `(tahun)`.
- `sdl_binfung_perkasatfung_tahap`: FK induk RESTRICT; `jenis` CHECK (`rapat`,`naskah`); `nama` 3..200; `tanggal`
  2000–2100; `catatan VARCHAR(4000)`; `isian JSONB '{}'` CHECK object; `ditarik_at/by/alasan` (CHECK pasangan);
  `version`, audit. Indeks `(perkasatfung_id, tanggal, created_at)` dan parsial aktif.
- `sdl_binfung_perkasatfung_lampiran`: induk tanpa kolom berkas; FK tahap RESTRICT; `ditarik_at/by/alasan`; indeks
  `(tahap_id, created_at)` + parsial aktif.
- `sdl_binfung_perkasatfung_lampiran_versi`: FK lampiran RESTRICT; `versi SMALLINT 1..20`, `UNIQUE(lampiran_id,versi)`;
  `catatan VARCHAR(500)`; `filename`, `size_bytes 1..5242880`, `sha256`; `body BYTEA` (CHECK awalan `SDL1`) atau
  `storage_key`, CHECK tepat satu; UNIQUE parsial `storage_key`. **Kode tidak pernah UPDATE/DELETE tabel ini.**
- `sdl_binfung_perkasatfung_riwayat`: `id BIGINT IDENTITY`; FK induk **ON DELETE CASCADE** (D1); `tahap_id`/`lampiran_id`
  NULL RESTRICT; `peristiwa` CHECK (`buat`,`ubah`,`tahap_tambah`,`tahap_ubah`,`tahap_tarik`,`lamp_tambah`,`lamp_versi`,
  `lamp_tarik`,`sahkan`); `ringkasan VARCHAR(300)`; `detail JSONB` `{field:{lama,baru}}`; `oleh`, `pada`. Hanya INSERT.
- Seed (pola `076:98–117`, `ON CONFLICT DO NOTHING`): `subbagbinfung.perkasatfung.read`/`.manage`; grant
  `br_op_subbagbinfung`→manage, `br_staf_subbagbinfung`→manage, `br_kasubbagbinfung`→read+manage, `br_kabagrenmin`→read
  (5 baris). Sama di `src/cli/seed-bagrenmin.js:64–67`. Kabag lolos `PERMIT_SQL` Binfung lewat `KABAG_UNITS`
  (`seed-bagrenmin.js:70`).

Penjaga dan registri berkas: `MANIFEST` + `'sql/080_binfung_perkasatfung.sql'`; `safety.js` `FILE_TABLES_SESUDAH_074`
+ `['sdl_binfung_perkasatfung_lampiran_versi','body']`; `src/storage/tabel.js` prefix **`bf-ps`** (`segel: 'evidence'`);
`pembersih.js` **tidak diubah** — ia hanya menghapus objek yang `storage_key`-nya tak ada di tabel, dan baris versi tak
pernah dihapus (status ditarik ada di induk), jadi versi lama tidak pernah yatim. `test/migrations.test.js` + uji
"R5H38 080" (hanya CREATE/INSERT, payload check dan storage_key uq ada, tanpa `ALTER sdl_binfung_registry`).

### 5. Otorisasi, konkurensi, berkas

**Bukan Engine A/B.** `PERMIT_SQL` Sumda (`subbagsumda/umum.js:38–47`, tidak diekspor, unit ditulis langsung) disalin
ke `src/modules/subbagbinfung/umum.js` dengan `UNIT='subbagbinfung'`: keanggotaan unit, grant unit belum dicabut/
kedaluwarsa, role aktif non-superadmin, `permission_key`, akun aktif, `NOT must_change_password` — semuanya di SQL.
Tanpa scope/klasifikasi/visibilitas per baris; komentar wajib: predikat per baris kelak masuk `WHERE`, tidak di JS.

**Pengesah (K7) di SQL.** `PENGESAH_SQL` = `PERMIT_SQL` + `AND g.role_key='br_kasubbagbinfung'` pada baris grant yang
sama yang memegang `manage`. Dipakai untuk `canSahkan`, `need` sebelum transaksi, dan diulang sebagai `EXISTS(...)` di
`WHERE` UPDATE sahkan.

**Kunci Sah di SQL.** Urutan kunci dokumen → tahap → lampiran, dalam `withTransaction`:
1. `SELECT … FROM sdl_binfung_perkasatfung WHERE id=$1 FOR UPDATE` → 404 / 409 `perkasatfung_sah` / 409 version.
2. Anak dikunci dengan rantai kepemilikan di `WHERE` (`t.perkasatfung_id=$id`, `l.tahap_id=$tahap`, `FOR UPDATE OF l`);
   rantai tak cocok → 404 (IDOR).
3. Mutasi, lalu status turunan dihitung ulang dalam transaksi yang sama (`CASE WHEN EXISTS(tahap aktif) THEN 'proses'
   ELSE 'konsep' END`, `version+1`, `WHERE status<>'sah'`).
4. Riwayat + audit.
Sahkan mengambil kunci yang sama, jadi tambah tahapan/unggah yang berpacu dengan sahkan terserialisasi.

**Sahkan:** `need(PENGESAH)` → 403; kunci → version → bukan sah → nomor/tahun (`nomor_tahun_wajib`) → ≥ 1 tahapan aktif
(`tahapan_wajib`); `UPDATE … WHERE status<>'sah' AND nomor/tahun NOT NULL AND EXISTS(tahap aktif) AND EXISTS(PENGESAH)`,
`rowCount=0` → 403; CHECK DB jaring terakhir.

**Hapus fisik:** `DELETE … WHERE id AND version AND status='konsep' AND NOT EXISTS(tahap)`; 0 baris dibedakan
penyebabnya; FK RESTRICT tahap jaring terakhir.

**Unggah lampiran/versi** (pola `pengadaan.js:496–518`, R6C W2): `need(M)` sebelum body dibaca (403 mendahului 413) →
pra-cek ringan rantai/sah di luar transaksi → `bacaPdf` (magic byte, `%%EOF`, tidak terenkripsi, ≥ 1 halaman, nama aman,
segel) → `simpanLampiran(store, tabel, sealed, s => withTransaction(...))`: **objek disimpan dulu di luar transaksi**,
lalu di dalam: kunci dokumen/tahap/lampiran, hitung batas (10 lampiran aktif / 20 versi di bawah kunci; **diganti**: `bacaBerkas`
multi-format, 10/30, batas juga dipra-cek sebelum body — K15–K20 dan review S3), INSERT, naikkan
`version` dokumen, riwayat + audit. Bila gagal, `s.batalkan()` menghapus objek; sisa disapu pembersih sesudah 24 jam.

**Unduh:** `need(R)` → `SELECT` versi dengan JOIN rantai lengkap → tak ada baris = 404 **tanpa GET ke RustFS** →
`bukaPdfDari` → `pasangHeaderUnduh` → audit. Yang ditarik dan yang sudah Sah tetap bisa diunduh.

**Audit** `sdl_audit_events`: `subject_type='subbagbinfung.perkasatfung'`; event `create`, `update`, `delete`, `sahkan`,
`tahap.add/update/tarik`, `lampiran.add/tarik`, `versi.add`, `berkas.download`; metadata daftar putih
`{status,jenis,versi,version}` (teks lama → baru hanya di `riwayat.detail`).

### 6. Berkas yang dibuat/diubah (tidak ada Go)

**Express baru:** `db/migrations/080_binfung_perkasatfung.sql`; `src/modules/subbagbinfung/umum.js` (`PERMIT_SQL`,
`PENGESAH_SQL`, `permit()`, **ekspor ulang** `HttpError`/`makeHandle`/`body`/`teks`/`tanggal`/`pilihan`/`idParam` dari
Sumda — T2); `src/modules/subbagbinfung/perkasatfung.js`; `src/modules/subbagbinfung/perkasatfung-lampiran.js`;
`verify/r5h38-binfung-perkasatfung.js`; `security/scenarios/r5h38.js`.

**Express diubah:** `src/app.js` (mount); `src/migrations/index.js`; `src/migrations/safety.js`; `src/storage/tabel.js`;
`src/modules/subbagsumda/lampiran.js` (**aditif**: `bacaPdf` juga mengembalikan `fields`, T4); `src/cli/seed-bagrenmin.js`;
`test/migrations.test.js`; `security/index.js` (x17 sesudah x15); `security/scenarios/r6c.js` (`KUNCI_OBJEK` mengenal
`bf-..`, ekspor helper s3 untuk x17).

**Tidak diubah:** `unitwork/binfung.js`, `sdl_binfung_registry`, `files.js`, `pembersih.js`, `payload.js` (batas 32 KB
cukup), compose, Caddyfile, `scripts/security-test-express.sh` (skenario didaftarkan di `security/index.js`).

**Frontend:** baru `apps/frontend/src/BinfungPerkasatfungR5H38.tsx` (+ CSS bila perlu; pola `SumdaPengadaanR5H36.tsx`,
`docs/DESIGN-BRIEF.md`). Diubah `App.tsx` (baris 197: modul `sop` → `perkasatfung` di posisi pertama; baris 670: `sop`
keluar dari daftar `BinfungR5C`; cabang baru untuk halaman Perkasatfung; alias `sop` → `perkasatfung`, D5) dan
`SmartUnitDashboard.tsx:31` (kartu dashboard `sop` → Perkasatfung, T8). `BinfungR5C.tsx` dan `RouteR5H26.ts` dibiarkan.

**Docs:** `API-CONTRACT.md` § R5H38; `DEVIATIONS.md` C18; `MIGRATION-PLAN.md:16`; `docs/R6C-OBJECT-STORAGE-RUSTFS.md`
(tabel berkas ke-22); dokumen ini; catatan sesi. Angka di CLAUDE.md **hanya dengan persetujuan pemilik, saat merge**.

### 7. Pengujian

**7.1 `verify/r5h38-binfung-perkasatfung.js`** (pola r5h36: `HarnessDb`, `actorFor`; aktor op/staf/kasubbag Binfung,
kabagrenmin, kasubbagsumda, superadmin; data `UJI-R5H38-`, dibersihkan di awal dan akhir):
1. Hak per akun via capabilities; Kabag baca saja; Superadmin 403 di mana pun.
2. Buat/validasi: hierarki selalu `perkadensus`, kunci `hierarki` → 400; tentang; nomor teks bebas; tahun 1999/2101 → 400;
   rujukan multi-baris byte-identik, 4001 → 400, karakter kendali/U+202E → 400; kunci asing → 400.
3. Status turunan Konsep ↔ Dalam Proses.
4. Tahapan: dua jenis, jenis lain → 400, `jenis` di PATCH → 400; urutan; 30 diterima, ke-201 → 409 `batas_tahapan`;
   ubah/tarik yang sudah ditarik → 409.
5. Lampiran/versi: 3 versi, v1/v2/`terbaru` byte-identik; catatan; versi ke-21 → 409; lampiran aktif ke-11 → 409;
   PDF tidak sah/terlalu besar/dua berkas ditolak; tarik → tersembunyi, muncul dengan `ditarik=1`, tetap terunduh.
6. Riwayat: setiap peristiwa, `detail` lama → baru, paginasi.
7. Nomor unik (beda huruf/spasi → 409; tahun beda boleh; tanpa tahun tidak terkena).
8. Sahkan: syarat, 403 untuk op/staf/Kabag, version usang 409, sukses oleh Kasubbag.
9. Terkunci: semua mutasi sesudah Sah → 409 dan baris DB tak berubah; GET/unduh tetap 200.
10. Hapus: Konsep kosong → 200; pernah punya tahapan → 409.
11. IDOR `tahapId`/`lampId`/`versi` lintas dokumen → 404.
12. Balapan sahkan ‖ tambah tahapan/unggah versi (20 putaran) + invarian SQL.
13. Audit: metadata daftar putih, unduhan diaudit, 4xx tanpa audit.
14. Regresi K2: `registry/?kind=sop` tetap 200 dengan bentuk dan jumlah baris sama.

Verify lain: grep tidak menemukan verify yang menghitung jumlah permission/menu Binfung; `r6c-object-storage.js:882`
otomatis ikut memeriksa prefix `bf-ps`.

**7.2 Skenario keamanan `x17_r5h38_binfung_perkasatfung_guard`** (`security/scenarios/r5h38.js`). DB uji tidak punya
role `br_*` (T7), jadi skenario membuat sendiri role kelola/baca dan `br_kasubbagbinfung`, serta akun unit lain, akun
tanpa keanggotaan unit, dan Kasubbag dengan grant di unit lain. Menguji: anonim 401; Superadmin 403 (termasuk app demo);
grant dicabut/kedaluwarsa/role nonaktif/`must_change_password` → 403; matriks baca/kelola/sahkan; 403 mendahului 413;
CSRF/Origin (JSON dan multipart); bentuk strict (`__proto__`); IDOR; PDF berbahaya; nama berkas berbahaya; Sah lewat
semua jalur; kunci evidence kosong → 503; mode s3 (`bf-ps/<uuid>`, tanpa GET objek untuk yang tak berhak, tanpa bocor
`storage_key`, versi lampiran ditarik selamat dari `sapuSekali` +25 jam); tanpa jejak sesudah percobaan ditolak.
Uji mutasi manual (a)–(e) dicatat. **Target 37/37** di branch ini, 38/38 setelah R5H37 merge.

**7.3 Regresi/harness/browser.** `npm test`, verify R5H27–R5H36 + r6c + r5h38, `bash scripts/security-test-express.sh`,
`npm run build`. Golden 127/128 (varian superadmin) direkam ulang pemilik. Browser Edge HTTPS: op, Kasubbagbinfung, Kabag;
alur buat → tahapan + PDF → ganti berkas → riwayat versi → nomor/tahun → Sahkan → terkunci; menu SOP hilang dan
`/subbagbinfung/sop` dialihkan; kartu dashboard; refresh/back; screenshot 1440 dan 390; persetujuan UI pemilik.

### 8. Temuan dari membaca kode

| # | Temuan | Lokasi | Akibat |
|---|---|---|---|
| T1 | Runner/test tidak menuntut nomor berurutan | `migrations/index.js:145–155` | 077 → 080 sah (diverifikasi) |
| T2 | `lampiran.js` melempar `HttpError` milik `subbagsumda/umum.js`; `makeHandle` memakai `instanceof` | `lampiran.js:9`, `umum.js:79` | Kelas `HttpError` buatan sendiri akan membuat semua galat lampiran jadi 503 → Binfung wajib mengekspor ulang kelas Sumda (diverifikasi) |
| T3 | `PERMIT_SQL` tidak diekspor, unit ditulis langsung | `umum.js:16, 38` | Disalin; dijaga x17 + uji mutasi |
| T4 | `bacaPdf` membuang field multipart; duplikat tidak terdeteksi | `lampiran.js:34–52`, `multipart.js:72–75` | `bacaPdf` aditif mengembalikan `fields`; kunci ⊆ {`catatan`}; duplikat dicatat di C18 |
| T5 | Penjaga menolak substring `UPDATE ` dan semua `ALTER` | `safety.js:95–150` | 080 hanya CREATE/INSERT |
| T6 | Registri berkas wajib sama dengan daftar penjaga; pola kunci `[a-z][a-z-]{1,5}`; regex x10 hanya kenal `sd-..` | `storage.test.js:39`, `tabel.js:40`, `r6c.js:31` | Prefix `bf-ps`; regex diperluas |
| T7 | DB uji keamanan tidak punya role `br_*` | `security/env.js` | x17 membuat role sendiri, kalau tidak uji K7 palsu-hijau |
| T8 | Dashboard unit Binfung menautkan rute `sop` | `SmartUnitDashboard.tsx:31` | Diganti Perkasatfung |
| T9 | Router frontend: id lewat `?id=`, bukan `/<id>` | `RouteR5H26.ts:85–96`, `App.tsx:470` | K1 dikoreksi; alias `sop` (D5) |
| T10 | Kabag punya grant di 4 unit | `seed-bagrenmin.js:70` | Lolos read Binfung |
| T11 | Hapus fisik Konsep bertabrakan dengan FK riwayat (peristiwa `buat` selalu ada) | § Migrasi | D1 |
| T12 | op/staf hanya diberi `manage` (K3 harfiah) | K3 | Kode baca menerima read atau manage |
| T13 | Batas 200 tahapan belum punya kode galat | K8 | `batas_tahapan` (409), termasuk yang ditarik |
| T14 | Harness n:38–42 memakai registry `kind=sop` | `harness/registry.js:172–176` | Tetap valid (K2) |

### 9. Urutan kerja

| # | Commit | Gerbang |
|---|---|---|
| 0 | `docs(r5h38): rencana implementasi dan temuan C18` (+ tag `pre-r5h38`) | Pemilik menyetujui §10 |
| 1 | `feat(db): migrasi 080 perkasatfung, registri berkas bf-ps, seed permission` | `npm test`; `--migrate` di DB sekali pakai |
| 2 | `feat(subbagbinfung): perkasatfung dokumen (capabilities, daftar, buat, detail, ubah, hapus, riwayat)` | `node --check`; verify 1, 2, 6, 7, 10 |
| 3 | `feat(subbagbinfung): tahapan perkasatfung dan status turunan` | verify 3, 4 |
| 4 | `feat(subbagbinfung): lampiran PDF berversi perkasatfung` | verify 5, 11; verify r5h28–r5h36 + r6c tetap hijau |
| 5 | `feat(subbagbinfung): sahkan perkasatfung oleh Kasubbagbinfung` | verify 8, 9, 12, 13, 14 |
| 6 | `test(subbagbinfung): verify r5h38 lengkap` | lulus penuh |
| 7 | `test(security): skenario x17 perkasatfung, regex kunci objek bf-ps` | 37/37; uji mutasi dicatat |
| 8 | `feat(frontend): menu Perkasatfung menggantikan SOP Binfung (R5H38)` | `npm run build`; screenshot; persetujuan UI |
| 9 | `docs(r5h38): kontrak API § R5H38, status rilis, rencana migrasi` | `/verifikasi`, `/review` bersih |
| — | (pemilik) golden 127/128, angka CLAUDE.md, deploy | — |

Runbook deploy: `pg_dump -Fc` → build image (stage `verify`) → `--migrate` → ganti container →
`scripts/server-check.sh post` → smoke test login → Kasubbagbinfung membuat satu Perkasatfung nyata dan memastikan menu
SOP sudah tidak ada.

### 10. Risiko dan keputusan

**Risiko:** (1) login/otorisasi tidak disentuh, hanya permission + grant bertambah — dibuktikan 21 skenario inti +
smoke test; (2) `HttpError` ganda (T2) — ekspor ulang + verify menegaskan 400/409 di jalur lampiran; (3) Sah permanen —
salah sahkan hanya bisa dibetulkan lewat SQL manual; mitigasi dialog + syarat; (4) K7 bergantung pada kode role
`br_kasubbagbinfung`; (5) konflik tekstual saat merge dengan R5H37; (6) golden 127/128 direkam ulang pemilik.

| # | Hal | Usulan | Alternatif |
|---|---|---|---|
| D1 | Hapus Konsep vs riwayat | FK riwayat `ON DELETE CASCADE` hanya untuk tabel riwayat; jejak tetap di `sdl_audit_events` | Tanpa hapus fisik sama sekali (salah buat dibiarkan Konsep) — paling sesuai "tidak ada yang hilang" |
| D2 | Mekanisme pengesah K7 | Role `br_kasubbagbinfung` + `manage` pada grant yang sama, di SQL | Permission ketiga `subbagbinfung.perkasatfung.sahkan` (preseden `subbagren.dokumen.sahkan`), lebih tahan perubahan role |
| D3 | Data SOP lama | Disembunyikan total; data dan endpoint utuh | Tautan baca "Register SOP lama" di bawah daftar Perkasatfung |
| D4 | `version` dokumen naik pada setiap mutasi tahapan/lampiran | Ya: Kasubbag mengesahkan persis yang dilihatnya | Konsekuensi: edit identitas bersamaan kerja tahapan bisa 409, perlu muat ulang |
| D5 | Alamat | `/subbagbinfung/perkasatfung?id=<uuid>`, tab Riwayat di segmen ke-3; `/subbagbinfung/sop` dialihkan | — (koreksi `/<id>` di K1 tanpa mengubah `RouteR5H26.ts`) |
| D6 | Catatan per versi lampiran | Field multipart `catatan` (≤ 500), `bacaPdf` aditif, kunci strict | Tanpa catatan per versi |

### Keputusan pemilik atas §10 (2026-12-06)

D1–D6 disetujui sesuai saran, dengan **D2 memakai alternatif**: permission ketiga
**`subbagbinfung.perkasatfung.sahkan`**, diberikan hanya ke `br_kasubbagbinfung` (preseden `subbagren.dokumen.sahkan`).
Akibatnya pada rencana di atas:
- `PENGESAH_SQL` tidak memeriksa `role_key`; pengesah = `PERMIT_SQL` dengan permission `…sahkan`. `K` di tabel endpoint
  = pemegang `…sahkan`.
- Seed 080: 3 permission dan **6 grant** (`br_kasubbagbinfung` → read, manage, sahkan). Begitu juga `seed-bagrenmin.js`.
- x17 membuat role pengesah uji sendiri dengan `…sahkan`; uji: `manage` tanpa `sahkan` → 403, `sahkan` dari grant unit
  lain → 403.
- Risiko 4 (ketergantungan kode role) gugur.

## Hasil implementasi (2026-12-06)

Commit (di atas tag `pre-r5h38`): dokumen rilis → migrasi 080 → modul backend → x17 → verify → dokumen kontrak → frontend.

### Menyimpang dari rencana

- **Urutan commit diringkas**: dokumen/tahapan/sahkan/lampiran masuk satu commit backend (bukan empat), karena verify
  hanya bisa dijalankan di DB dev yang sedang dipakai sesi R5H37; pembuktian DB nyata dilakukan lewat x17 (Postgres
  sekali pakai). Rinciannya tidak berubah dari §3–§5.
- **Grant** op/staf juga diberi `read` (pola 076), bukan `manage` saja; total 8 grant (D2 menambah `sahkan`).
- **x17 mode s3** tanpa klien penghitung GET (pola x12); bucket sendiri `sdl-sec-r5h38`. Lihat DEVIATIONS C18.
- **Frontend**: `SumdaBersama.makeApi` (parameter `base`) dan `Pager` (parameter `sizes`) diperluas secara aditif agar
  Binfung memakai fetch + CSRF yang sama dan ukuran halaman server 10/25/50/100. Dialog Sahkan meminta centang
  pemeriksaan sebelum tombol "Sahkan permanen" aktif.
- **Temuan saat uji** (dicatat di C18): tipe parameter bentrok di predikat sahkan (503 → diperbaiki), nama berkas berpath
  dibuang busboy menjadi nama dasar, PATCH identitas kini 409 bila UPDATE tidak mengenai baris.

### Belum dikerjakan / sisa

- ~~Label SOP lama~~ — **dihapus atas arahan pemilik 2026-12-06** ("hapus langsung saja"): metrik `sop_draft` dari
  `GET /executive/v2/overview` (backend) dan pemakaiannya di `ExecutiveOverviewR5F8.tsx`; set `sop-jenis`/`sop-status`
  dari layar Master Data (`MasterDataR5G12.tsx`). Endpoint `/opsi-dropdown` dan registry SOP tetap utuh (K2).
- Isian rinci per jenis tahapan (menyusul dari pemilik; masuk ke `isian`).
- Angka CLAUDE.md (berkas SQL, tabel, suite keamanan) diperbarui saat merge, bersama R5H37.

## Tambahan 2026-12-06: jenis lampiran Rapat Pembahasan (K15–K20) — disetujui, diimplementasikan

### Kata pemilik

> "untuk bagian lampiran di rapat pembahasan itu ada beberapa sih yaitu sprin, undangan, materi, absen, foto
> dokumentasi, notulen, rujukan (format bebas)". Foto: "bisa format pdf ataupun gambar". Rujukan: berkas jenis apa
> saja. Tidak ada yang wajib untuk sahkan. Semua jenis boleh banyak berkas.

### Keputusan

| # | Keputusan | Sumber |
|---|---|---|
| K15 | Lampiran tahapan **Rapat Pembahasan** wajib memilih satu **jenis**: Sprin, Undangan, Materi, Absen, Foto dokumentasi, Notulen, Rujukan. Jenis melekat pada lampiran (versi baru tetap jenis yang sama) | pemilik |
| K16 | Tidak ada jenis yang wajib; Sahkan tidak diblokir. UI menampilkan daftar periksa per rapat (jenis mana yang sudah ada) | pemilik |
| K17 | Semua jenis boleh beberapa berkas | pemilik |
| K18 | Jenis berkas yang diterima (dicek dari **isi**, bukan nama): Foto = PDF/JPG/PNG; Rujukan = PDF/JPG/PNG/DOCX/XLSX/PPTX; Sprin/Undangan/Absen/Notulen = PDF/JPG/PNG (hasil pindai/foto); Materi = PDF/JPG/PNG/DOCX/XLSX/PPTX. *Usulan:* "apa saja" dibatasi ke daftar ini; berkas program (exe, js, html, zip lain) dan Office bermakro ditolak | usulan |
| K19 | Tahapan **Penyusunan Naskah**: lampiran tanpa jenis, format **PDF atau Word (DOCX)** | pemilik ("penyusunan naskah itu bisa word juga") |
| K20 | Batas: ukuran berkas naik **5 → 10 MB** (foto kamera, PPTX materi); per tahapan **50 aktif / 100 total** termasuk yang ditarik (sebelumnya 10/30; **dikembalikan ke 10/30** oleh pemilik saat review S4); 20 versi per lampiran tetap | usulan |

### Rencana teknis

- **Migrasi baru `082_binfung_perkasatfung_jenis_lampiran.sql`** (080 sudah di-commit dan diterapkan di DB dev, tidak
  boleh diedit; 081 = R5H39):
  - `sdl_binfung_perkasatfung_lampiran` + `jenis VARCHAR(20) NOT NULL DEFAULT 'umum'`, CHECK ∈
    {umum, sprin, undangan, materi, absen, foto, notulen, rujukan};
  - `_lampiran_versi` + `tipe VARCHAR(8) NOT NULL DEFAULT 'pdf'`, CHECK ∈ {pdf, jpg, png, docx, xlsx, pptx};
  - CHECK ukuran 5 MB diganti 10 MB;
  - CHECK riwayat ditambah peristiwa yang sama (tidak ada peristiwa baru; jenis masuk `detail`);
  - tanpa permission baru.
- **Backend:**
  - `POST …/lampiran` menerima field multipart `jenis` (wajib untuk rapat, ditolak untuk naskah);
  - validasi isi memakai pola `directives/tindak-lanjut.js`: magic bytes PDF/JPG/PNG, ZIP + berkas inti untuk DOCX/XLSX/PPTX, `vbaProject.bin` ditolak;
  - nama berkas dicocokkan regex per ekstensi;
  - disegel `SDL_EVIDENCE_KEY`/RustFS seperti sekarang;
  - unduhan selalu `attachment`, `nosniff`, CSP `sandbox`; Content-Type sesuai tipe (gambar/PDF) atau `application/octet-stream`;
  - capabilities memuat `jenisLampiran`;
  - audit: `jenis` masuk daftar putih.
- **Frontend:**
  - tahapan rapat: lampiran dikelompokkan per jenis dengan daftar periksa 7 jenis;
  - dialog unggah: pilih jenis, `accept` sesuai jenis;
  - pratinjau foto **tidak** masuk rilis ini (unduh saja).
- **Uji:**
  - x17 ditambah: tipe salah per jenis, DOCX bermakro, nama ganda ekstensi, jenis di naskah → 400, unduhan Content-Type/attachment;
  - verify r5h38 ditambah alur 7 jenis;
  - `npm test` ditambah penjaga 082.
- **Kontrak:** `API-CONTRACT.md § R5H38` dan DEVIATIONS C18 diperbarui. Golden tidak berubah selain yang sudah dicatat.

### Keputusan pemilik (2026-12-06)

K18 dan K20 disetujui sesuai usulan; K19 diubah: Penyusunan Naskah menerima PDF dan Word. Migrasi 082 di branch yang sama.

### Hasil

- Commit: `21b7b5f` (migrasi 082 + penjaga), `a739945` (backend + x17), `3e406b1` (frontend + verify).
- Kode galat baru: 400 `jenis_lampiran_wajib`, `tipe_tidak_sesuai_jenis`.
- x17: 12 penolakan jenis/tipe tanpa jejak, foto JPG / materi PPTX / naskah DOCX diterima, versi mewarisi jenis, unduhan
  gambar tetap octet-stream attachment; uji mutasi (Sprin dilonggarkan ke Office) tertangkap.
- verify r5h38 139/139: 7 jenis diunggah, capabilities, 50 aktif / ke-51 ditolak (sesudah S4: 10 / ke-11), riwayat menyebut jenis.
- UI: daftar periksa 7 jenis per Rapat Pembahasan (✓/○, jumlah), label jenis per berkas, pilih jenis di dialog unggah,
  `accept` dan validasi ekstensi per jenis; pratinjau hanya PDF, berkas lain langsung diunduh.

### Review K15–K20 (2026-12-06)

| Temuan | Tindakan |
|---|---|
| W1, W2 | Kontrak `GET /:id` (`jenis`, `jenisLabel`, `versiTerbaru.tipe`) dan daftar versi (`tipe`) dilengkapi |
| S1 | Bom dekompresi ObjStm/XRef PDF ditolak sebelum pdf-lib (`berkas-aman.js`); x17 bom 80 MB → 400, PDF ber-ObjStm wajar diterima |
| S2 | Konten aktif Office (VBA berganti nama, Content_Types bermakro, template jarak jauh, gambar tertaut, OLE, externalLinks) ditolak; hyperlink dan lembar tertanam diterima |
| S3 | Batas lampiran/versi dipra-cek sebelum body dibaca (body 11 MB → 409, bukan 413) |
| S4 | Pemilik: "maksimalnya 10 dokumen aja" — batas kembali 10 lampiran aktif / 30 total per tahapan, tanpa kuota terpisah |
| S5 | Angka usang di dokumen/DEVIATIONS/label uji dibetulkan; catatan rollback ditambah |

Uji mutasi: tiap pemeriksaan S1/S2/S3 dicabut → x17 merah (S2 juga dengan cek `vbaProject.bin` lama dipertahankan).
verify r5h38 belum diulang sesudah perbaikan ini (stack dev milik sesi Sumda, tidak disentuh).

### Usulan awal (sebelum persetujuan)

1. Daftar tipe per jenis (K18), termasuk pembatasan "apa saja" untuk Rujukan.
2. Penyusunan Naskah tetap tanpa jenis (K19).
3. Batas 10 MB dan 50/100 lampiran per tahapan (K20).
4. Migrasi 082 di branch yang sama (`feat/r5h38-binfung-sop`), deploy bersama 080.

## Tambahan 2026-12-07: tabel tahapan, lampiran langsung di form (R5H38b) — frontend saja

### Kata pemilik

> "untuk menu yang ada di perkasatfung itu bisakah kalau lampirannya langsung aja, jadi ga terpisah kayak sekarang,
> terus misal mau ganti dokumen tinggal edit aja gitu, ada opsi editnya di tabelnya"

Pemilik memilih opsi "Tabel + form gabung" dari dua usulan (opsi lain: linimasa tetap, hanya form digabung).

### Perubahan

- Linimasa tahapan diganti **tabel**: Tanggal · Tahapan (jenis, nama, catatan, pencatat) · Lampiran (berkas langsung di
  baris: jenis, nama — klik untuk pratinjau PDF/unduh —, tombol `vN` ke riwayat versi, tipe, ukuran) · Aksi (**Edit**,
  **Tarik**). Rapat Pembahasan menampilkan "Belum ada: …" sebagai pengganti chip kelengkapan K16.
- **Tambah tahapan** dan **Edit** memakai satu form: data tahapan + bagian Lampiran. Di sana pengguna menambah berkas
  (boleh beberapa sekaligus; untuk Rapat jenis ditebak dari nama berkas dan bisa diubah), **Ganti…** berkas yang ada
  (jadi versi baru, catatan revisi opsional), atau **Tarik** (alasan opsional). Semua perubahan ditampung dulu dan
  baru dikirim saat Simpan. Daftar periksa jenis K16 ikut berubah sesuai isian.
- Tombol "Unggah lampiran", "Ganti berkas", dan "Tarik" per lampiran di linimasa serta dialog terpisahnya dihapus.
- **Koreksi pemilik (2026-12-07):** "yang pertama simpan dulu baru nanti pas buat tambah tahapan itu sekalian lampiran
  … fieldnya kasih masing-masing langsung aja, foto dokumentasi, sprin gitu". Jadi:
  - form **Buat Perkasatfung** hanya data dokumen (bagian "tahapan pertama" yang sempat dibuat dihapus lagi);
  - bagian Lampiran di form Tambah/Edit tahapan berupa **satu kolom per jenis**: Rapat Pembahasan → Sprin, Undangan,
    Materi, Absen, Foto dokumentasi, Notulen, Rujukan (format yang diterima tertulis di bawah nama kolom); Penyusunan
    Naskah → satu kolom "Berkas naskah". Tiap kolom punya tombol "Pilih berkas…" sendiri (boleh beberapa berkas) dan
    menampilkan berkas yang sudah ada di jenis itu dengan Ganti…/Tarik. Dropdown jenis, tebakan jenis dari nama berkas,
    dan chip kelengkapan di form dihapus. Lampiran lama berjenis `umum` di tahapan Rapat tampil di kolom "Lainnya".
- **Riwayat revisi + istilah "Hapus" (pemilik, 2026-12-07):** "tambahkan riwayat revisi … disamping edit, tarik … nama
  tarik ganti hapus aja, aneh soalnya bahasanya". Kolom aksi tabel kini Edit · **Riwayat revisi** · Hapus (Riwayat revisi
  tampil untuk semua pembaca, juga di baris yang dihapus). Dialognya memuat semua versi tiap berkas (pratinjau/unduh) dan
  catatan perubahan tahapan itu (riwayat dokumen disaring `tahapId` di klien, maks. 20 × 100 peristiwa — tanpa endpoint
  baru). Kata "Tarik/ditarik" di tampilan menjadi "Hapus/dihapus", termasuk ringkasan riwayat dari server (diganti saat
  ditampilkan). **Perilakunya tetap soft:** endpoint tetap `/tarik`, data dan berkas tidak dimusnahkan dan tetap bisa
  dilihat lewat "Tampilkan yang dihapus". Hapus *dokumen* Perkasatfung (hanya Konsep tanpa tahapan) tetap hapus sungguhan.
- **Perapian (pemilik, 2026-12-07):** "hilangkan informasi yang terlalu banyak … rapikan … berikan judul aksi di tabelnya".
  Detail: Identitas tinggal Nomor · Tahun · Dibuat/Disahkan · Rujukan dalam satu baris (Hierarki, Status, Tentang, jumlah
  tahapan sudah ada di judul/tab); panel Syarat pengesahan jadi satu baris "Syarat sah: ○/✓ …" di bawah judul; catatan
  aturan panjang di bawah tabel dihapus; pemberitahuan Sah dipersingkat. Tabel tahapan: kolom **Aksi** berjudul; baris
  "Dicatat … oleh …", catatan, dan "Belum ada: …" (penanda K16) dihapus dari tabel — kelengkapan jenis terlihat di kolom
  per jenis pada form; lampiran tinggal jenis + nama, `vN` hanya bila lebih dari satu versi. Daftar: kalimat aturan di
  atas tabel, label hierarki per baris, dan nama pengubah (kini tooltip) dihapus.

### Tidak berubah

API, migrasi, otorisasi, batas (10 MB, 10 aktif / 30 total, 20 versi), versi lama tetap tersimpan, tarik tetap soft.
Form memanggil endpoint yang sama dengan urutan: PATCH/POST tahapan → tarik lampiran → versi baru → lampiran baru
(tarik dulu agar slot aktif bisa dipakai berkas baru).

### Catatan risiko

Simpan **tidak atomik**: tahapan tersimpan lebih dulu, lalu berkas satu per satu. Berkas yang gagal (mis. format
ditolak server) dilaporkan per nama lewat pesan "Tahapan tersimpan, tetapi N perubahan berkas gagal — … Ulangi lewat
Edit."; yang sudah berhasil tetap tersimpan. Validasi format/ukuran/jenis di sisi klien mengurangi kemungkinan ini.

### Verifikasi

`npm run build` frontend lulus. Pratinjau container sementara (port 5175, dihapus sesudahnya) dengan sesi
kasubbagbinfung: tabel 1440/390, form Edit, tebak jenis, daftar periksa, jalur gagal-sebagian (403 karena origin
pratinjau tidak di allowlist — menguji pesan gagal, bukan hasil simpan). **Uji simpan sukses di browser** (5174/HTTPS)
menunggu frontend dev dibangun ulang dari branch ini.
