# SIERA DELTA LIMA — R2D5 Security Integration Tests

## Dua suite, satu cakupan — jalankan keduanya selama dua backend hidup

| Suite | Menguji | Perintah | Status |
|---|---|---|---|
| Go | `apps/backend` (**pensiun sejak R6A**, 2026-11-30) | hanya dari tag `pre-pensiun-go` | 21 subtest |
| Express | `apps/backend-express` (backend produksi; satu-satunya sejak R6A) | `bash ./scripts/security-test-express.sh` | **56/56 LULUS, 2026-12-18** di branch R5H57 (x35 = R5H57 daftar pilihan Sumda tahap 2: guard enam set `/admin/master` (anonim 401; operator berhak penuh atas lima modul, operator tanpa hak baca, grant unit lain 403; Superadmin tanpa CSRF/Origin, must_change_password, role nonaktif, tanpa identity.roles.manage 403; tanpa baris tertulis), operator tidak bisa menambah pilihan lewat `/personel/opsi/*` maupun formulir (400 `pilihan_tidak_dikenal`, tanpa baris), `/subbagsumda/opsi-dropdown/` tanpa enam daftar, rute `/diklat/opsi`, `/kompetensi/opsi`, `/aset/opsi`, `/kendaraan/opsi` (anonim 401, tanpa hak baca/unit lain/Superadmin 403), `capabilities` pengadaan tanpa hak → daftar kosong, ganti nama berantai terisolasi (hanya kolom jenis, set lain bernama sama tidak berubah, nama bermuatan SQL tersimpan harfiah tanpa baris terhapus, versi +1, respons `{code,name,diperbarui}`, audit `{set,code,jumlah}`), hapus pilihan dipakai 409, kode `X';--`/`__proto__`/`constructor`/`hasOwnProperty` → 404, nama 61 karakter 400, Jenis Kendaraan HURUF BESAR; setelah `/review`: must_change_password di empat rute opsi 403, filter kunci berulang/> 120 karakter 400; x25 menyiapkan pilihan SEDAN) · **55/55 LULUS, 2026-12-17** di branch R5H56 setelah `/review` (x34 diperluas: PATCH/DELETE operator ke lima daftar lewat `/personel/opsi`, PATCH `/admin/master` oleh operator/unit lain, Superadmin di POST/PATCH personel dan impor, `__proto__`/`constructor` di GET/PATCH/DELETE, Dik* berkarakter format lewat impor → galat tanpa masuk daftar, PATCH agama di luar daftar 400 vs nilai lama 200, `/subbagsumda/opsi-dropdown/` tanpa lima daftar) · **55/55 LULUS, 2026-12-17** di branch R5H56 (x34 = R5H56 daftar pilihan Master Personel: guard lima set `/admin/master` (anonim 401; operator Sumda ber-U yang sah, operator baca, grant unit lain 403; Superadmin tanpa CSRF/Origin, must_change_password, role nonaktif, tanpa identity.roles.manage 403; tanpa baris tertulis), jalur operator `/personel/opsi/:set` menolak lima set + `__proto__` (400, tanpa baris), nama berkarakter C0/C1/bidi/zero-width/soft hyphen/surrogate tunggal/di atas batas kolom → 400, kode tidak sah, field asing, set `__proto__`/`constructor` → 404 (temuan: sebelumnya 500), nama sama beda huruf 409, formulir menolak Agama/Dikbang di luar daftar dan CAPEG untuk Polri, hapus pilihan dipakai 409, impor akun baca + berkas > batas → 403 sebelum body, peringatan impor tanpa nilai sel, audit `master_data.*` hanya {set, code}) · **54/54 LULUS, 2026-12-15** di branch R5H55 (x33 = R5H55 Absen tahap 3: guard tanpa jejak di 12 rute baru Keluar-Masuk/Luar Struktur/arsip kejadian (anonim, Superadmin termasuk app demo, grant unit lain, tanpa keanggotaan), matriks R/M (R saja mutasi 403, M saja GET 403, 1 MB tanpa M → 403 di empat rute ber-body), CSRF/Origin, strict/`__proto__`/`constructor`, jenis/TMT/bulan/size/version tidak sah, bidi/zero-width/NUL di nama, keterangan, no. TR, no. Sprin (tidak dipantulkan di galat), kembar 409 `kejadian_ganda`/`sprin_ganda` tanpa detail pg, IDOR `:id` acak/silang jenis → 404 berkode sama, personel acak dan Tidak aktif → 400 `personel_tidak_aktif` berkode sama tanpa membocorkan status, audit tanpa keterangan/no. TR/no. Sprin/instansi/nama/NRP/jabatan, arsip kejadian beku (tidak ada rute ubah; sidik isi sama sesudah kejadian hidup dihapus), unduhan (HEAD 405 tanpa audit, nosniff/no-store/attachment, satu sheet tanpa `<f>`, nama `=HYPERLINK` sebagai teks), pencabutan grant kedaluwarsa/role nonaktif/absen.manage dan absen.read dicabut/must_change_password/grant dicabut) · **53/53 LULUS, 2026-12-15** di branch R5H54 (x32 diperluas, review R5H53 D5: `alias_ganda` 409 untuk alias = nama bagian lain (beda huruf), nama bagian baru = alias, nama singkat = alias, tanpa nama/alias/detail pg di galat; bagian bernama `=HYPERLINK(…)` tetap teks `inlineStr` di xlsx hari ini dan arsip; PUT DSP serentak satu 200 + satu 409, versi naik tepat 1; tutup ulang serentak satu 201 + satu 409, satu arsip aktif, baris arsip bertambah tepat satu versi; versi arsip tidak ada → 404 `arsip_tidak_ada` di tiga rute; HEAD rute baca lain tanpa audit export. Jatah unduhan 429 diuji di unit `sumda-absen-unduh.test.js`) · **53/53 LULUS, 2026-12-13** di branch R5H53 (x32 = R5H53 Absen tahap 2: guard tanpa jejak di 8 rute baru + PATCH bagian berkunci baru (anonim, Superadmin termasuk app demo, grant unit lain, tanpa keanggotaan), matriks R/M (R saja PUT/POST/PATCH 403, M saja GET 403, 1 MB tanpa M → 403), CSRF/Origin, strict/`__proto__`/`constructor`, bidi/zero-width/NUL di alias dan alasan (alasan tidak dipantulkan di galat), periode/versi/jenis/dsp/golongan tidak sah, versi basi 409 tanpa detail pg, no-store, tutup buku + tutup ulang sah, alasan tidak masuk audit tetapi tampil bagi R, tidak ada rute ubah/hapus arsip, sidik isi arsip sama sebelum/sesudah, unduhan hari ini/arsip (HEAD 405 tanpa audit, nosniff/no-store/attachment, tanpa `<f>`, audit per GET), pencabutan grant kedaluwarsa/role nonaktif/absen.manage dan absen.read dicabut/must_change_password/grant dicabut) · **52/52 LULUS, 2026-12-13** di branch R5H52 setelah `/review` (x31 diperluas: W1 workbook 20.000 sheet → 413 < 2 dtk dan `/system/status` tetap menjawab selama impor; W2 sel 100 ribu karakter × 12 kolom × 2.000 baris < 3 dtk; D2 pratinjau tanpa data Master personel non-Aktif dan NRP non-Aktif = tak dikenal; D1 `batas_formasi` lewat POST/PATCH jabatan dan impor simpan, batal seluruhnya) · **52/52 LULUS, 2026-12-12** di branch R5H52 (x31 = R5H52 Absen tahap 1: guard tanpa jejak di 13 rute + impor (anonim, Superadmin termasuk app demo, grant unit lain, tanpa keanggotaan, capabilities kosong), matriks R/M/U (R saja, M saja, R+M tanpa U: pratinjau boleh, simpan 403 sebelum body 11 MB; absen.manage tidak membuka PATCH Master), CSRF/Origin JSON + multipart, strict/`__proto__`/`constructor`/bidi/NUL/zero-width, DSP di luar 0–999 atau bukan bilangan bulat, versi basi 409 tanpa detail pg, kueri asing/ganda, q wildcard, no-store, berkas berbahaya tanpa jejak (bukan zip, terpotong, terenkripsi, zip bom jujur/berbohong < 3 dtk, titik kode, relasi keluar folder, entity, 10.001 baris 413, > 64 kolom, .xlsm, field multipart asing — temuan I2, nama field salah), unduhan (HEAD 405 tanpa audit, nosniff/no-store/attachment, sheet tanpa `<f>`, nama `=HYPERLINK` sebagai teks, audit export per GET), simpan hanya mengubah dua kolom Master, audit tanpa nama/NRP/status/jabatan/bagian, pencabutan (grant kedaluwarsa, role nonaktif, personel.update dicabut → canImport false + simpan 403, must_change_password, grant dicabut)) · **51/51 LULUS, 2026-12-12** di branch R5H51, x30 diperluas untuk bagian C–G: Pemilihan (dokumen daftar, ganti PDF `gantiId` lintas paket/jenis 404/400, keterangan, hapus lewat id versi pengganti 409), Kontrak (data/termin/addendum, `kontrak_terkunci` lewat rute lama dan hapus per dokumen), Pelaksanaan (rapat, berkas bebas format + tipe dari isi, BAST per termin, `termin_ber_bast`, IDOR rapat/berkas), Serah Terima (guard unggah BAST + tandai selesai tanpa jejak, HTML ditolak, belum lengkap 409), bagian G (ganti/hapus dokumen spektek lintas paket 404, `persiapan_terkunci` untuk spektek/HPS terakhir, guard hapus tanpa jejak) · **51/51 LULUS, 2026-12-10** di branch R5H51 (x30 = R5H51 isian Persiapan Paket Almatsus: guard tanpa jejak di 8 rute baru (anonim, Superadmin, grant unit lain, tanpa keanggotaan, baca saja; 403 sebelum body 6 MB), CSRF/Origin JSON + multipart, strict/`__proto__`/field multipart asing/butir asing, IDOR SPH dan berkas antar-paket 404, bukan PDF/413, tahap-selesai belum lengkap 409 + balapan ganda tepat satu baris (diuji mutasi), kunci evidence kosong 503, detail tanpa isi/kunci berkas, pencabutan tanpa jejak; x15 disesuaikan dengan progres tanpa tahap/fisik dan syarat `tahap_belum_selesai`) · **50/50 LULUS, 2026-12-10** di branch R5H50 (x29 = R5H50 Belanja Rutin Pengadaan: guard tanpa jejak di semua rute termasuk impor, Superadmin/demo/grant unit lain/tanpa keanggotaan, matriks read/manage (403 sebelum body 6 MB untuk kontrak dan impor), rute `/rutin` tidak jatuh ke `/:id` paket, CSRF/Origin JSON + multipart, strict/`__proto__`/bidi/NUL/zero-width, impor berbahaya tanpa jejak (bukan zip, terpotong, terenkripsi, zip bom jujur/berbohong, entity, titik kode, relasi keluar folder, 700 baris 413, > 64 kolom, .xlsm, field/kueri asing), koreksi kategori jahat, harap usang 409, impor ulang tidak menimpa realisasi (K9, diuji mutasi), balapan PUT bulan ‖ DELETE tanpa yatim dan tanpa hapus berealisasi (K13), kontrak PDF palsu/polyglot/nama jahat/nama ber-path dipangkas/413/404, HEAD 405 tanpa audit, kunci evidence kosong 503, CSV formula, no-store, pencabutan) · **46/46 LULUS, 2026-12-09** di branch R5H45 setelah digabung dengan main (R5H44 + R5H46) (21 skenario 1:1 + x1–x25 khusus Express; x23 = R5H44 rujukan Perkasatfung, lihat `docs/R5H44-PERKASATFUNG-RUJUKAN.md`; x24 = R5H45 menu Perkap dan SOP, lihat `docs/R5H45-BINFUNG-PERKAP-SOP.md`; x25 = R5H46 Kendaraan Dinas (guard anonim/Superadmin termasuk app demo/grant unit lain, matriks Rv/Mv/Av termasuk Mv tanpa Rv untuk impor, K11 pemegang hanya lewat serah terima ber-BA (PATCH 409, multipart tanpa CSRF/field asing/`__proto__`), BA/SK tidak bisa dihapus, maker-checker penghapusan sejak usulan (R1) + CHECK DB pemutus ≠ pengusul, id silang lampiran kendaraan↔kendaraan dan kendaraan↔aset, koreksi entri lain/lama, query/body tak sah, no-store + header unduh, impor tidak mengubah pemegang (R9) + dua entri impor (R10), audit tanpa identitas kendaraan, pencabutan grant/role/permission/must_change_password, kunci evidence kosong fail-closed 503); sebelumnya 41/41 di branch R5H42: x20 dipesan R5H41 Binfung; x21 = R5H42 UKP lanjutan (guard anonim/Superadmin/grant unit lain/tanpa keanggotaan, CSRF/Origin, matriks R/U/E termasuk U tanpa R yang hanya menerima {version} (R19), PUT berkas tanpa U dengan body 2 MB → 403 sebelum body dibaca, ekspor ukp-bintara/ukp-berkas butuh R+E dan tanpa catatan, catatan tidak masuk audit/galat, versi basi 409 tanpa detail pg, kunci asing/__proto__/constructor, kode di luar golongan, zero-width/U+202E/NUL, periode salah, UUID palsu, PNS bukan_calon_ukp, kolom Master lewat PATCH hanya dengan U dan enum ketat, pencabutan grant kedaluwarsa/role nonaktif/must_change_password/grant dicabut); x19 = R5H40 Satyalancana (guard + CSRF, matriks read/manage/ekspor, pencabutan (grant kedaluwarsa, role nonaktif, grant dicabut), manage tanpa personel.update mengisi hanya sl_N jenis itu, kolom Master tidak pernah dari masukan, K11 belum_memenuhi tanpa sisa, koreksi versi basi, arsip tidak membalik Master, nomor Kep/keterangan tidak masuk audit/riwayat/galat, ekspor CSV dinetralkan, kunci body/query asing dan __proto__ ditolak, zero-width/U+202E/NUL, q wildcard; review R5H40: Kep masa depan → kep_masa_depan tanpa sisa, jawaban tulis manage-tanpa-read hanya {id, version}, personel terarsip/PNS/'Sudah' tanpa sisa, catat serentak tepat satu 201 + 409 dengan version Master +1, slCalon null tanpa sl.read); x17 = R5H38 Binfung; x18 = R5H39 KGB (guard, matriks read/manage/impor dengan hak sebelum berkas, manage memajukan hanya tmt_kgb/kgb, versi basi tanpa sisa, gaji/SK/keterangan tidak masuk audit/riwayat/galat, CSV formula, zip bom, Karier jenis_ditutup); x16 = R5H37 NRP/NIP dipisah (guard, format NIP, nomor di kolom lain, CSV, audit tanpa nilai); x8–x12 = R6C object storage, x13 = R5H33 impor personel + XML jahat linear (review R5H36 W1), x15 = R5H36 Pengadaan). x14 = R5H34 Animo/UKP (guard, matriks R/C/U termasuk C+U tanpa R — review D1, hak sebelum body, CSRF, berkas berbahaya, pencabutan) · **46/46 LULUS, 2026-12-08** di branch R5H47 (x24 = R5H45 Perkap/SOP; x25 dipesan R5H46 Kendaraan; x26 = R5H47 SPIP: guard anonim/Superadmin/demo/grant unit lain/tanpa keanggotaan/permission Binfung lain tanpa jejak, matriks read/manage/master terpisah (manage tidak membuka master dan sebaliknya), 403 sebelum body 11 MB, batas 60 berkas total/20 versi 409 sebelum body, IDOR berkas/versi/riwayat lintas kegiatan 404 tanpa audit unduh, berkas berbahaya (polyglot, bom ObjStm, Office bermakro/OLE, .xlsm/.svg/.html), kegiatan ditarik mengunci semua mutasi tanpa jejak, CSRF/Origin/strict/__proto__/tahun teks, CHECK DB di BEGIN…ROLLBACK, kunci evidence kosong fail-closed, s3 bf-sp tanpa bocor dan selamat dari pembersih, pencabutan grant/role/password) · **47/47 LULUS, 2026-12-09** di branch R5H48 (x27 = R5H48 ABK: guard tanpa jejak, matriks read/impor (403 sebelum body 6 MB), pratinjau tanpa jejak, sidik/harap, duplikat + balapan dua simpan, berkas berbahaya (bukan xlsx, polyglot, makro, externalLinks, DTD, nama bidi), teks `<script>` sebagai data, rumus `=` ditolak, IDOR 404 tanpa audit unduh, CHECK DB, kunci evidence kosong 503, s3 bf-ab + pembersih, pencabutan) · **48/48** setelah R5H47 + R5H48 digabung dengan main (x25 = R5H46, x26 = R5H47, x27 = R5H48) · **49/49 LULUS, 2026-12-10** di branch R5H49 (x28 = R5H49 Peta Proses Bisnis: guard tanpa jejak, read vs manage 403 sebelum body, CSRF/Origin, field multipart ganda/asing/`constructor`, format sah termasuk WEBP lossy/lossless, berkas berbahaya (SVG, HTML, WEBP palsu/animasi/ZIP tempelan, PNG+ZIP, polyglot PDF, GIF, nama bidi/CRLF), ganti berkas berformat lain, IDOR 404 tanpa audit unduh, header unduh, batas versi/peta + balapan, peta dihapus, CHECK DB, kunci evidence kosong, s3 bf-pb + pembersih, regresi WEBP, pencabutan) |

Suite Express adalah port satu-lawan-satu dari yang Go, dengan nama skenario
yang identik supaya kedua laporan bisa ditaruh berdampingan. Skenario berawalan
`x` (mulai `x1_r5h25_master_tahap_admin_guard`, 2026-11-22) menguji fitur yang
HANYA ada di Express, tidak punya padanan Go, dan selalu dijalankan setelah urutan 1:1. Ia ada karena
satu alasan yang mudah terlewat: **begitu Caddy mengalihkan satu prefix ke
Express, suite Go tetap hijau sambil berhenti menjaga backend yang sebenarnya
melayani.** Ia tidak akan merah — ia hanya berhenti relevan.

Harness golden-file tidak menggantikan keduanya. Ia mengukur BENTUK respons,
bukan siapa yang boleh mendapatkannya, dan ia tidak pernah menjalankan
skenario berurutan — OTP dipakai dua kali, CAPTCHA diputar ulang, grant
dicabut saat sesi sedang hidup.

**Suite Express sudah diuji-mutasi**, bukan sekadar dijalankan sampai hijau:

- menghapus pemeriksaan allowlist `Origin` → skenario 03 merah, dan hanya 03;
- menghapus penolakan Superadmin dari endpoint operasional → **7 skenario**
  merah sekaligus (08, 09b, 09c, 09d, 09f, 09g, 09i);
- (R5H27, 2026-11-23) membuat `PERMIT_SQL` Master Personel mengabaikan
  permission → `x2_r5h27_sumda_personel_guard` merah, dan hanya x2;
- (R5H28, 2026-11-23) menghapus syarat "bukan pencatat" di UPDATE keputusan Karier →
  `x3_r5h28_sumda_karier_guard` merah, dan hanya x3 (CHECK database tetap menahan, 400);
- (R5H29, 2026-11-23) menghapus syarat "pengunggah atau pemegang arsip" pada hapus lampiran
  kegiatan Diklat → `x4_r5h29_sumda_diklat_guard` merah, dan hanya x4;
- (R5H29 perbaikan review) menghapus cek personel terarsip di hapus peserta, lalu terpisah menghapus
  penolakan PDF terenkripsi/rusak → masing-masing hanya x4 merah;
- (R5H30, 2026-11-24) membuka unduhan lampiran cuti Sakit untuk semua pembaca, menghapus syarat
  "bukan pengubah terakhir" di keputusan cuti, dan menghapus syarat `personel.update` saat menerapkan
  status dari Kesejahteraan → masing-masing hanya `x5_r5h30_sumda_layanan_guard` merah;
- (R5H30 perbaikan review) menghapus syarat "pernah mengubah" di keputusan cuti, lalu terpisah membuka
  penyamaran catatan cuti Sakit → masing-masing hanya x5 merah;
- (R5H31, 2026-11-24) membuka penyamaran kolom kinerja, membuka syarat unduh lampiran kinerja, menghapus
  syarat "pernah mengubah" di keputusan kinerja, dan menghapus `usulan_by<>actor` di penghapusan BMN →
  masing-masing hanya `x6_r5h31_sumda_kinerja_aset_guard` merah;
- (R5H31 perbaikan review) mengirim angka pembinaan ke semua pembaca → hanya x6 merah.
- (R5H32, 2026-11-24) menghapus predikat `bolehArsip` dari CTE daftar arsip, menghapusnya dari SQL unduh
  lampiran arsip, menghapus `need(laporan.export)` dari ekspor, menghapus penangkal formula CSV, dan menghapus
  syarat `arsip.restricted` dari `musnahkan` → masing-masing hanya `x7_r5h32_sumda_arsip_laporan_guard` merah.
- (R5H32 perbaikan review) membuang syarat `arsip.restricted` saat menautkan surat ke arsip TERBATAS, mengirim
  `suratId` ke pembaca tanpa `persuratan.read`, membuang syarat surat sah di detail, dan membuang normalisasi
  penangkal formula CSV → masing-masing hanya x7 merah.

- (R6C, 2026-12-01; RustFS sekali pakai di jaringan terisolasi, app kedua mode s3) membuang filter `bolehArsip` dari
  SQL unduh lampiran arsip yang isinya di RustFS → x8 merah (x7 ikut, x10 ikut karena state x8); membocorkan
  `storageKey` di detail arsip → hanya `x10_r6c_no_storage_key_or_host_leak` merah; meneruskan galat S3 mentah
  alih-alih `FileStorageUnavailable` → hanya `x11_r6c_bad_s3_credentials_fail_closed` merah. Satu mutasi awal
  (kolom ekstra di SELECT saja) TIDAK membocorkan apa pun karena respons dipetakan per kolom — dicatat agar tidak
  disalahbaca sebagai celah x10. x9 memakai guard yang sudah dimutasi skenario 08/13; tidak dimutasi ulang.
- (R6C review S2) mengambil objek RustFS SEBELUM filter SQL di unduhan arsip (respons tetap sama) → hanya
  `x12_r6c_sql_filter_happens_before_object_fetch` merah (x8 tetap hijau: respons byte-identik tidak membuktikan urutan).
- (R5H33, 2026-12-02) menghapus `need(P.update)` dari unduh contoh impor, menerima baris ber-NRP ganda, dan membuang
  `maxOutputLength` inflate di pembaca XLSX (zip bom ber-header bohong) → masing-masing hanya
  `x13_r5h33_sumda_personel_impor_guard` merah. Mengembalikan `PETA_TERAPKAN` kesejahteraan (MPP/Pensiun) **tidak**
  memerahkan x5: CHECK status baru dari migrasi 075 menolak `UPDATE` itu (23514 → 400), jadi respons tetap 400 —
  pertahanan lapis kedua di DB. Mutasi itu ditangkap `verify/r5h30` (2 cek `statusUsulan null`). Mutasi predikat indeks
  075 tidak dijalankan (hook melarang menyunting migrasi ter-commit); predikatnya dijaga langsung `test/migrations.test.js`.

Keduanya dipulihkan sesudahnya. Suite yang lulus pada percobaan pertama tanpa
pernah dibuktikan bisa merah tidak membuktikan apa-apa.

## Isolated execution

Run `bash ./scripts/security-test-r2d5.sh` from SDL project root.

The script uses a **new uniquely named Docker Compose project** for every run, with PostgreSQL 18 stored on **tmpfs**. There are no published ports, no production volume mounts, no real user/email, and no connection to the SDL application stack. It generates isolated database credentials for the test run, uses an internal-only container network at runtime, and removes the isolated containers automatically. **Never supply or reuse the application `.env` / database secrets.**

## Tested using Go HTTP handlers and ephemeral PostgreSQL

- HTTP security headers, no-store status, unauthenticated access denial.
- CSRF cookie and Origin checks.
- CAPTCHA proof-of-work required for login, single-use replay prevention, expiration.
- Password-only login only for a non-Superadmin whose OTP is explicitly OFF.
- OTP ON fails closed if SMTP is unavailable; Superadmin OTP cannot be disabled through login policy.
- OTP verification: expired code denied, valid code accepted exactly once, session created. OTP records are seeded *only in isolated DB* to avoid delivery to real emails.
- Superadmin allowed to read User/Role Management and denied operational and delegation endpoints, even with an accidentally added unit grant.
- Permission and scope checks on live Surat Masuk API, cross-unit and object-level denial.
- Profile endpoint validation, private avatar retrieval, invalid upload rejection and safe JPEG re-encoding.
- OTP policy change audit and live session revocation.
- Logout, disabled user login rejection, anonymous admin write denial and operational audit event.

## Extended Urmin security tests

- R3B specifically addressed distribution and private attachments.
- R3C tasks + R3D1 issuer review.
- R3D2 parent/child forwarding and chain authorization.
- R3D3 final leadership approval: pending approved workflow, Superadmin deny, no grant/no permission, cross-user deny, self approval, CSRF, replay/version, revocation and database-derived 90%/100% progress.
- Target R3D3 suite: **17/17 subtests**; only declare PASS after results verified on Mac.

## Explicitly not covered

- No end-to-end external SMTP delivery/TLS/DNS test (real mail never sent).
- No browser-based E2E layout/accessibility testing.
- No external vulnerability scan or penetration testing; no production evidence.
- No throughput/load, backup restoration, concurrent authorization race/fuzz or destructive data tests.
- No assertion that all 3 Subbag APIs are protected yet: those operational APIs are not implemented.

## Catatan khusus suite Express

Dijalankan **di dalam proses**: backend dihidupkan lewat `createApp()` dan
`http.createServer`, padanan `httptest.NewServer` di Go. Tidak ada service
`api-express` yang terlibat, jadi suite ini menguji kode di working tree —
bukan image yang terakhir di-build.

Empat penjaga sebelum satu baris pun ditulis, sama seperti di Go, dan yang
terakhir paling mudah tergoda untuk dilonggarkan:

1. `SDL_SECURITY_TEST_CONFIRM` harus persis `R2D5_EPHEMERAL_ONLY`;
2. DSN uji wajib ada;
3. `current_database()` harus persis `sdl_security_test`;
4. database harus **benar-benar kosong** — nol tabel berawalan `sdl_`.

Penjaga keempat memastikan skema dibangun dari nol setiap kali, sehingga tidak
ada sisa data yang membuat sebuah pemeriksaan lulus karena alasan yang salah.

Skemanya dibangun runner migrasi Express sendiri (`src/migrations/`), yang
membaca berkas SQL dari `db/migrations/` (R6A; dulu `apps/backend/internal/migrations/sql/`)
lewat bind-mount read-only — tidak disalin (aturan 6 migrasi). Runner itu
sudah diuji silang: database hasilnya diterima `migrations.Run()` milik Go
tanpa menerapkan ulang apa pun, yang berarti nama berkas dan checksum di
ledger identik.

**Release decision**: A PASS is evidence for the listed automated tests only. R2D5 is not complete until test results are reviewed and any failures addressed. Production hardening remains R6.

R4A1 Mac 18/18 PASS pada 2026-10-20. R4A2 menambah kasus `09g_r4a2_internal_review_consolidation` (target 19/19, belum diverifikasi di Mac): return, review terpisah, revision, resubmit, history, grant revocation, read+consolidate, CSRF, class constraints.

## R4A3A security extension (pending Mac)
The R2D5 isolated suite now includes 09h_r4a3_verified_budget_realization: proposal internal approval prerequisite, permission-off deny, CSRF, outsider, Superadmin deny, dual control, stale version, verified-only totals, overspending rejection, and grant revocation. Target 20/20; not yet verified on user's Mac.


## R4A3B (target 21/21; Mac verification pending)

Additional integration scenario `09i_r4a3b_private_evidence_reconciliation` on isolated ephemeral PostgreSQL: media sniffing, CSRF, cross-unit denial, Superadmin denial, duplicate active proof denial, encrypted readback with forced download, tamper detection (AES-GCM + hash), replay rejection, revocation of role grant, scoped financial reconciliation. Existing 09h scenario now requires independent uploaded proof approval before verification; financial overspend checks remain.

Dedicated encryption key is generated by the installer and passed into the local API only; key is not printed to logs. Source checks are not full penetration tests or document authenticity validation.
