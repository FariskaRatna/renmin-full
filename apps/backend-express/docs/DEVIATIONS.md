# Deviasi & Backlog Pasca-Paritas

Dua daftar terpisah. Jangan campur.

- **Deviasi sadar** — Express sengaja berbeda dari Go, dengan alasan. Harus ditinjau
  sebelum peralihan penuh.
- **Backlog perbaikan** — hal yang terasa keliru di Go, ditemukan saat porting,
  **direplikasi apa adanya dulu**, dan dikerjakan setelah Express melayani 100% trafik.

Memperbaiki sambil memporting menghilangkan kemampuan membandingkan dengan oracle.

---

## Deviasi sadar

| # | Perilaku | Go | Express | Alasan | Status |
|---|---|---|---|---|---|
| D1 | Trailing slash pada `Route("/x")` + `Get("/")` | redirect 301 dari `/x` ke `/x/` | menerima keduanya, tanpa redirect | Frontend selalu mengirim versi ber-slash; redirect 301 tidak dipakai klien manapun | Usulan |
| D2 | Byte amplop MIME email | `buildMultipartEmail` buatan sendiri | dirakit nodemailer | Boundary-nya acak dan header `Date` berisi jam saat itu, jadi perbandingan byte mustahil pada level amplop. **Isi pesannya sendiri sudah diverifikasi identik**: `npm run verify:email` membandingkan teks polos DAN HTML notifikasi terhadap `buildNotificationEmail` Go yang asli — 16/16 bagian byte-identik. Yang tersisa berbeda hanya HTML email OTP, yang memang disusun ulang bebas dan tidak punya pembanding otomatis | Diterima, sebagian terverifikasi |
| D3 | Byte JPEG avatar hasil pengkodean ulang | `image/jpeg` Go, quality 85 | `sharp`/libvips, quality 85 | Encoder berbeda, byte tidak akan pernah identik. Format, dimensi 256×256, dan hilangnya metadata dipertahankan. `GET /profile/avatar` karenanya tidak bisa dibandingkan byte-per-byte | Diterima |
| D4 | Format dan presisi timestamp | `time.Time` → RFC3339Nano: nol di belakang dibuang (`...T04:00:00Z`), mikrodetik database diteruskan apa adanya | **Sudah disamakan.** Type parser `pg` untuk OID 1114/1184 menyerahkan teks Postgres, bukan `Date` (`src/db.js` + `src/time.js`) | **Terverifikasi 2026-11-01, bukan lagi deviasi.** Dugaan semula benar dan lebih luas: `Date` JavaScript hanya menyimpan milidetik, jadi Express bukan sekadar berbeda format melainkan **kehilangan presisi** — dan karena `Date.toJSON()` selalu menulis tiga desimal, setiap timestamp berbeda, tidak hanya yang sub-milidetik. Harness memang tidak akan pernah menangkapnya (`Normalizer` → `<timestamp>`); pembuktiannya `verify/timestamp-parity.js`, yang membandingkan byte mentah: 79/79 timestamp cocok. Dua di antaranya berasal dari jam server (`executive` `generatedAt`, `dispositions/leadership` `updatedAt`) — nilainya mustahil sama, jadi yang diuji aturan formatnya, dan keduanya kini memakai `goTime()` dari helper yang sama | Selesai |

---

## Backlog perbaikan (setelah paritas)

> **Dua pengecualian sudah diambil: B8 dan B9.** Aturan "replikasikan dulu,
> perbaiki nanti" ada supaya Go tetap bisa dipakai sebagai oracle. Keduanya
> tidak mengancam itu, karena pada keduanya **tidak ada perilaku benar yang
> bisa dibandingkan**: B8 statement SQL yang tidak sah (satu-satunya keluaran
> yang mungkin 503), B9 pemeriksaan yang menolak setiap akun yang mungkin ada
> (satu-satunya keluaran yang mungkin 403). Keduanya diperbaiki atas
> persetujuan eksplisit pemilik sistem, **di kedua backend pada perubahan yang
> sama**, lalu golden-nya direkam ulang dalam satu siklus capture/compare
> penuh. Tiga syarat itu yang menjaga oracle tetap utuh; memperbaiki satu sisi
> saja akan merusaknya.
>
> Keduanya berurutan dan bukan kebetulan: B9 menyembunyikan B8, dan membereskan
> B8 tidak ada gunanya tanpa B9. Sisa entri di tabel ini **bukan** kasus yang
> sama — semuanya punya perilaku yang bisa dibandingkan, jadi jangan jadikan
> ini preseden.

| # | Temuan | Lokasi di Go | Dampak | Status |
|---|---|---|---|---|
| B1 | Rate limit captcha memakai `RemoteAddr`, bukan `X-Forwarded-For`. Di balik Caddy, seluruh LAN terlihat sebagai satu IP, sehingga batas 60 challenge/menit dibagi bersama. | `auth/captcha.go:26` | Berpotensi `429 try_later` palsu saat banyak user login bersamaan | Perlu diverifikasi di deployment sekarang |
| B2 | Empat helper respons JSON yang identik (`writeJSON`, `respond` ×3, `jsonResponse`, `write`) tersebar di paket berbeda | seluruh `internal/` | Kosmetik; satu helper cukup di Express | Terbuka |
| B3 | Paket `internal/delegations` (4 route, 411 baris) tidak pernah dipasang — digantikan handler 403 | `httpapi/router.go:242` | Kode mati; perilaku 403 tetap diporting | Terbuka |
| B4 | Lima paket kosong 0 baris: `rbac`, `config`, `audit`, `subbagsumda`, `subbagbinfung` | `internal/` | Tidak perlu diporting | Terbuka |
| B5 | `GET /urmin/surat-masuk/` memfilter otorisasi per baris setelah query, bukan di SQL | `urmin/incoming.go:134` | Lambat pada dataset besar. **Jangan diubah saat migrasi** — semantik scope/klasifikasi akan bergeser | Terbuka |
| B6 | `GET /admin/users` memakai `ORDER BY u.created_at DESC LIMIT 500` **tanpa tiebreaker**. Akun yang dibuat dalam satu transaksi (ke-12 hasil `seed-bagrenmin`) punya `created_at` identik, jadi Postgres memutus seri sesukanya. | `users/service.go:136` | Urutan daftar user berubah antar request pada backend yang **sama** — bukan masalah paritas, tapi paginasi apa pun di atasnya akan tidak stabil. Express menyalin query persis. Harness menandainya `unordered` supaya isi tetap dibanding penuh tanpa urutan ikut dinilai. Perbaikannya kelak: tambah `, u.id` sebagai tiebreaker di **kedua** backend | Terbuka |
| B7 | `GET /urmin/dispositions/leadership` memvalidasi ulang rantai **per simpul**: untuk tiap akar ia menjalankan `taskProgress`, yang untuk tiap tugas di pohonnya memanggil `loadTask` lalu `taskChainValid` — dan `taskChainValid` menelusuri induk ke atas sambil memanggil `dispositionEligible` (satu query) per hop. | `urmin/r3d3.go:81` lewat `r3c.go:117` | Satu permintaan dasbor dengan 151 akar bisa menjadi ribuan query. Mahalnya **disengaja** — grant yang dicabut harus mematikan kasusnya di sini, bukan baru ketahuan saat persetujuan final — tapi bisa di-memo per request tanpa menggeser semantik sama sekali: `dispositionEligible` dipanggil berulang untuk (user, unit, klasifikasi, permission) yang identik. **Jangan diubah saat migrasi**; Express menyalin polanya persis | Terbuka |
| B8 | **Endpoint 50 (`approve`) dan 51 (`reject`) surat keluar SELALU gagal 503.** UPDATE-nya memakai `$2` di dua tempat dengan tipe berbeda: `stage=$2` (kolom `VARCHAR(24)`) dan `CASE WHEN $2='approved'` (literal → `text`). Driver tidak mengirim OID tipe, jadi Postgres harus mendeduksi dan menolak: `inconsistent types deduced for parameter $2 — DETAIL: text versus character varying`. | `unitwork/outgoing_review.go:255` | **Alur persetujuan surat keluar mati total di produksi.** Surat yang diajukan menggantung di tahap `submitted` selamanya. Kegagalannya terjadi SESUDAH otorisasi, pemeriksaan tahap, dan verifikasi integritas dokumen lolos, lalu `sqlerr` memetakannya ke 503 `database_unavailable` — terbaca seperti database bermasalah, padahal query-nya yang tidak sah. Tidak pernah terlihat karena B9 menolak 403 lebih dulu, sehingga SQL-nya tidak pernah sempat dijalankan | **Selesai 2026-11-01.** Diperbaiki atas persetujuan eksplisit pemilik sistem di **kedua backend sekaligus** (`outgoing_review.go:255` dan `outgoing-review.js:311`): kedua pemakaian disamakan menjadi `$2::varchar`. Mengecast hanya sisi CASE (`$2::text`) **tidak** cukup — konfliknya justru antara kedua sisi. Golden 50/51 direkam ulang: keduanya kini 200 (`approved` / `rejected`), dan `approved_at` terisi hanya pada persetujuan. **B9 masih membuat kedua endpoint tak terjangkau di produksi** — perbaikan ini belum membuat alurnya bisa dipakai |
| B10 | **`GET /executive/v2/*` `assets_care` masih menghitung registry R5B inventaris.** Sejak R5H31 (Express saja) aset baru masuk ke `sdl_sumda_aset`, sehingga angka eksekutif membeku pada registry lama. Bukan kesalahan port — endpoint beku sengaja tidak disentuh (K49 `docs/R5H31-SUMDA-KINERJA-INVENTARIS.md`). | `executive_v2.go:175`, Express `executive/index.js:182-188` | Angka aset di dashboard eksekutif tidak bertambah untuk aset baru | Terbuka — perbaiki setelah paritas, **kedua backend sekaligus**, dengan persetujuan pemilik + rekam ulang golden |
| B9 | `outgoingManager()` menuntut baris di **`sdl_user_roles`** (peran langsung) selain grant berskop di `sdl_access_grants`. `cmd/seed-bagrenmin` tidak pernah menulis ke tabel itu; isinya hanya satu baris `superadmin`. | `unitwork/outgoing_review.go:39` lawan `cmd/seed-bagrenmin/main.go:261` | Fungsi itu mengembalikan false untuk **siapa pun**, sehingga endpoint 50/51 menjawab 403 dan `canReview` pada endpoint 48 selalu false | **Selesai 2026-11-01.** Diperbaiki atas persetujuan eksplisit pemilik sistem di kedua backend: JOIN ke `sdl_user_roles` dibuang, wewenangnya murni dari grant — konsisten dengan `directives.isKabag`, `executiveV2Access`, dan `access.EvaluateForUser`. `sdl_user_roles` tetap dibaca di query yang sama, tapi hanya untuk apa yang memang jadi tugasnya: menolak Superadmin. Tambalan harness dicabut dan barisnya **dihapus aktif** (`dropObsoleteDirectRole`) — tabel itu tidak ikut `TRUNCATE`, jadi baris tertinggal akan membuat 50/51 lolos lewat jalur lama dan perbaikan ini tidak terbukti apa-apa. Terverifikasi: `canReview: true` untuk kabagrenmin dengan `sdl_user_roles` berisi hanya `superadmin` |

---

## Perubahan kontrak yang disengaja

Tabel di atas mencatat keanehan Go yang **direplikasi**. Bagian ini mencatat hal
yang berbeda jenisnya: fitur baru yang menambah permukaan API selagi aturan 1
("kontrak API beku") masih berlaku. Bukan deviasi antara Go dan Express —
keduanya diubah bersamaan — melainkan pergeseran kontrak terhadap dokumen
rujukan, dan karena itu harus terbaca di satu tempat.

Syaratnya sama dengan B8/B9: persetujuan pemilik sistem, **kedua backend pada
perubahan yang sama**, dan golden direkam ulang dalam satu siklus penuh.

| # | Perubahan | Migrasi | Permukaan baru | Status |
|---|---|---|---|---|
| C1 | `derajat` surat masuk dan `docKind` lampiran | 034 | body & respons 97–103, 109–110 | Dikerjakan terpisah (R5G1) |
| C2 | `incomingId`: tautan arahan → surat masuk, plus dua nilai `workflowStatus` | 035 | 80, 81, 87, 88, 90, 91; nilai baru di 97, 110 | **Selesai 2026-11-03** |
| C3 | Rentang tanggal pada daftar disposisi, dan arsip disposisi ke register Urmin | — | query param di 116; endpoint **143** baru | **Selesai 2026-11-03** |
| C4 | `pimpinan` + `yangMenghadiri` pada agenda; enam penyesuaian form Agenda & Rapat | — | dua kunci baru di allowlist 44/46 | **Selesai 2026-11-03** |
| C5 | `workflowSince` pada daftar surat masuk | — | field aditif di 97 | **Selesai 2026-11-03** |
| C6 | Lampiran bukti hasil tindak lanjut pada tugas disposisi | **036** | endpoint **144–146** baru | **Selesai 2026-11-03** |
| C7 | Arsip dipisah dua kategori: input manual lawan hasil pengarsipan disposisi | — | query param `source` di **43** | **Selesai 2026-11-03** |
| C8 | Kriteria arsip disposisi: dari umur surat menjadi **status disahkan**; endpoint 120 menulis arsip otomatis | — | arti `window` di 116 berubah; 143 `still_active` → `not_approved` | **Selesai 2026-11-03** |
| C9 | Field surat keluar: `jenisSurat` + `kodeArsip` ditambah, Tujuan→Kepada, Sifat→Derajat, Keterangan disembunyikan | — | dua kunci baru di allowlist 43–47 | **Selesai 2026-11-03** |
| C10 | Master kode arsip untuk penomoran surat | **037** | endpoint **147** baru | **Selesai 2026-11-03** |
| C11 | Master data persuratan dikelola Superadmin: jenis surat + kode arsip | **038** | endpoint **148–152** baru | **Selesai 2026-11-03** |
| C12 | Nomor surat keluar dirakit sistem saat draf dibuat | **039** | `nomorSurat` tidak lagi diisi pemanggil di 44; empat field wajib baru | **Selesai 2026-11-03** · lihat `PENOMORAN-SURAT-KELUAR.md` |
| C13 | **R6C** object storage RustFS untuk lampiran 20 tabel (Express saja, sejak R6A) | **074** | kode galat baru 503 `file_storage_unavailable`; `version_conflict` (409) pada `dari-urmin`; urutan 503 vs 409 saat RustFS mati | **Kode di branch R6C 2026-12-01** · lihat `docs/R6C-OBJECT-STORAGE-RUSTFS.md` |
| C14 | **R5H33** Master Personel versi notulen + impor Excel (Express saja) | **075** | status personel `Aktif`/`Tidak aktif` (satu arah); kunci API Sumda `unitKerja`→`bagian`, `tmtDinas`→`tmtPangkatPertama`, `mpp`→`tidakAktif`; endpoint impor/opsi baru | **Kode di branch R5H33 2026-12-02** · lihat `docs/R5H33-SUMDA-PERSONEL-IMPOR-EXCEL.md` |
| C15 | **R5H36** Pengadaan barang/jasa (Express saja) | **076** | prefix baru `/subbagsumda/pengadaan` (14 rute); permission `subbagsumda.pengadaan.read/.manage`; tabel berkas ke-21 | **Kode di branch R5H36 2026-12-04** · lihat `docs/R5H36-SUMDA-PENGADAAN.md` § Hasil implementasi |
| C16 | **R5H34** Animo SIP (impor ganti utuh) + Prediksi & Rekap UKP (Express saja) | **077** | prefix baru `/subbagsumda/animo`, `/subbagsumda/ukp` (7 rute); 4 modul ekspor; kunci aditif capabilities/dashboard; tanpa permission baru | **Kode di branch R5H34 2026-12-04** · lihat `docs/R5H34-SUMDA-ANIMO-SIP-UKP.md` § Hasil implementasi |
| C17 | **R5H37** NRP dan NIP dipisah di Master Personel (Express saja) | **078** | objek personel Sumda + `nip`; `nrp` = `''` untuk personel ber-NIP; CSV `NRP/NIP` → `NRP;NIP` (10 modul); galat impor dan `duplicate_nip` baru; tanpa permission baru | **Kode di branch R5H37 2026-12-06** · lihat `docs/R5H37-SUMDA-NRP-NIP.md` |
| C18 | **R5H38** Perkasatfung Binfung (Express saja) | **080, 082** | prefix baru `/subbagbinfung/perkasatfung` (16 rute); permission `subbagbinfung.perkasatfung.read/.manage/.sahkan`; tabel berkas ke-22 (`bf-ps`); menu SOP layar diganti, registry tetap | **Kode di branch R5H38 2026-12-06** · lihat `docs/R5H38-BINFUNG-PERKASATFUNG.md` |
| C19 | **R5H39** KGB: jadwal, register KGB selesai, rekap, impor RAKAP (Express saja; C18 = R5H38 Binfung) | **081** | prefix baru `/subbagsumda/kgb`; permission `subbagsumda.kgb.read/.manage/.impor`; Karier jenis `KGB` ditutup (400 `jenis_ditutup`); validasi `kgb` Master (K6); modul ekspor `kgb`, `kgb-jadwal`; kunci aditif dashboard/capabilities | **Kode di branch R5H39 2026-12-06** · lihat `docs/R5H39-SUMDA-KGB.md` |
| C20 | **R5H40** Satyalancana: calon, register penerimaan, rekap (Express saja) | **083** | prefix baru `/subbagsumda/satyalancana`; permission `subbagsumda.sl.read/.manage`; modul ekspor `satyalancana`, `satyalancana-calon` (16 → 18); kunci aditif dashboard `totals.slCalon` | **Kode di branch R5H40 2026-12-07** · lihat `docs/R5H40-SUMDA-SATYALANCANA.md` |
| C21 | **R5H41** Dokumen Hukum Binfung (Express saja) | **084** | prefix baru `/subbagbinfung/dokumen-hukum` (12 rute); permission `subbagbinfung.dokumen_hukum.read/.manage`; kode galat `sudah_dihapus`; tabel berkas ke-23 (`bf-dh`); `BODY_LIMITS.BINFUNG_DOKUMEN` 128 KB | **Kode di branch R5H41 2026-12-08** · lihat `docs/R5H41-BINFUNG-DOKUMEN-HUKUM.md` |
| C22 | **R5H42** UKP lanjutan: pedoman menggantikan rumus Excel, UKP bintara, syarat eselon, daftar periksa berkas (Express saja; C21 = R5H41 Binfung) | **085** | nilai `/ukp` dan `/ukp/rekap` berubah, enum `cabang` `dikum_s2` → `s2_non_dinas`; rute baru `/ukp/bintara*`, `/ukp/berkas*`; lima isian Master (eselon dibaca dari `nivelering`); modul ekspor `ukp-bintara`, `ukp-berkas` (18 → 20); kunci aditif `totals.ukpBerkasBelumLengkap`; tanpa permission baru | **Kode di branch R5H42** · lihat `docs/R5H42-SUMDA-UKP-LANJUTAN.md` |
| C23 | **R5H43** Perpol Binfung (Express saja; C22 = R5H42 UKP) | **086** | prefix baru `/subbagbinfung/perpol` (12 rute, identik § R5H41); permission `subbagbinfung.perpol.read/.manage`; tabel berkas ke-24 (`bf-pp`); kode Dokumen Hukum dipindah ke cetakan `peraturan.js` tanpa beda perilaku | **Kode di branch R5H41 2026-12-08** · lihat `docs/R5H43-BINFUNG-PERPOL.md` |
| C24 | **R5H44** Rujukan Perkasatfung multi-entri (Express saja) | **087** | `rujukan` string → array butir di GET/POST; PATCH menolak `rujukan`; daftar memakai `jumlahRujukan`; rute baru `GET /rujukan/cari`, `PUT /:id/rujukan`; kode galat `rujukan_tidak_ditemukan`, `rujukan_ganda`; body Perkasatfung 32 → 128 KB; tanpa permission baru | **Kode di branch R5H44 2026-12-08** · lihat `docs/R5H44-PERKASATFUNG-RUJUKAN.md` |
| C25 | **R5H45** Menu Perkap dan SOP (Express saja) | **088** | Rute baru `/subbagbinfung/perkap/*` dan `/sop/*` (bentuk Perkasatfung); `/perkasatfung/*` dipersempit ke `hierarki=perkadensus` (id jenis lain → 404); sumber rujukan `perkap`; audit `metadata.sumber.perkap`; 5 permission baru + `sop.read` lama | **Kode di branch R5H45 2026-12-08** · lihat `docs/R5H45-BINFUNG-PERKAP-SOP.md` |
| C26 | **R5H46** Kendaraan Dinas, ruang kerja Logistik Subbagsumda (Express saja; C24 = R5H44, C25 = R5H45) | **089** | prefix baru `/subbagsumda/kendaraan` (16 rute); permission `subbagsumda.kendaraan.read/.manage/.approve`; tabel berkas ke-25 (`sd-kd`); modul ekspor `kendaraan` (20 → 21); kunci aditif `kendaraan` di `/laporan/ringkasan` + `modul.kendaraan` di `/laporan/capabilities` | **Kode di branch R5H46** (suite keamanan 44/44) · lihat `docs/R5H46-SUMDA-KENDARAAN.md` |
| C27 | **R5H47** SPIP Binfung (Express saja; C26 = R5H46 Kendaraan, branch lain) | **090** | prefix baru `/subbagbinfung/spip` (25 rute); permission `spip.read/.manage/.master`; tabel berkas `bf-sp`; menu RB & SPIP diganti di frontend, registry `kind=rb` tetap | rollback image: `/spip/*` 404, data tetap |
| C28 | **R5H48** ABK Binfung: impor Rekapitulasi SI ABK (Express saja) | **091** | prefix baru `/subbagbinfung/abk` (7 rute); permission `abk.read/.impor`; tabel berkas `bf-ab`; menu ABK menampilkan snapshot impor, registry `kind=abk` tetap; pemeriksa Office Binfung menerima `printerSettingsN.bin` (semua menu) | rollback image: `/abk/*` 404, data tetap |
| C29 | **R5H49** Peta Proses Bisnis Binfung (Express saja) | **092** | prefix baru `/subbagbinfung/peta-proses` (10 rute); permission `peta_proses.read/.manage`; tabel berkas `bf-pb`; WEBP dikenali di pemeriksa Binfung saja; `readSingleFile` mengembalikan `jumlahField` (aditif) | rollback image: `/peta-proses/*` 404, data tetap |
| C39 | **R5H58** Pemantauan disposisi & arahan (Express saja) | — | tiga rute baca baru di `/leadership/directives`, metrik dashboard Kabag diganti, tenggat wajib untuk disposisi Kilat; rinci § C39 |
| C38 | **R5H57** Daftar pilihan Subbagsumda tahap 2 dikelola Superadmin (Express saja; ditumpuk di atas R5H56) | **106** | enam set baru di `/admin/master/:set` (`sumda-jenis-diklat`, `sumda-kategori-kompetensi`, `sumda-kategori-aset`, `sumda-kondisi-aset`, `sumda-jenis-paket`, `sumda-jenis-kendaraan`); ganti nama berantai ke data (K3/K10, respons + `diperbarui`); hapus pilihan dikunci dulu untuk semua set (K17); rute baru `/diklat/opsi`, `/kompetensi/opsi`, `/aset/opsi`; `/kendaraan/opsi` dan `capabilities` pengadaan dari daftar; formulir lima modul `pilihan_tidak_dikenal`; impor DATA R4 `masterBaru.jenis`; CHECK nilai tetap dilepas + lebar 60 | rollback image: baris bernama baru tidak bisa di-PATCH, `perKondisi` hanya empat kondisi lama, enam set 404, CHECK tidak dipasang ulang; frontend ikut di-rollback |
| C37 | **R5H56** Daftar pilihan Master Personel dikelola Superadmin (Express saja) | **105** | lima set baru di `/admin/master/:set` (`sumda-pangkat-pertama`, `sumda-agama`, `sumda-dikpol`, `sumda-dikbang`, `sumda-dikum`), batas nama per set; nama berkarakter kendali/format → 400 `invalid_name` untuk **semua** set (K11); audit `master_data.*` (K12); formulir personel memvalidasi Agama/Dik*/Pangkat pertama PNS terhadap daftar (`pilihan_tidak_dikenal`); impor: Dik* baru masuk daftar, Agama/Pangkat pertama tak dikenal dan nilai 1 karakter = peringatan (K9/K13); CHECK enam agama dilepas (K10) | rollback image: lima set diam (404), personel ber-agama baru tidak bisa di-PATCH lewat image lama, CHECK agama tidak dipasang ulang; frontend ikut di-rollback |
| C36 | **R5H55** Absen tahap 3: Keluar-Masuk + riwayat Sprin Luar Struktur (Express saja) | **104** | 13 rute baru di `/subbagsumda/absen` (`/keluar-masuk*`, `/luar-struktur*`, `/tutup-buku/:periode/keluar-masuk`); impor membaca sheet `KELUAR-MASUK` + kolom Sprin (kunci aditif, `harap` 9 → 13 angka); tutup buku menyalin kejadian bulan itu (`keluarMasuk` aditif); tanpa permission baru | rollback image: rute baru 404, tabel 104 diam, impor kembali mengabaikan KM/Sprin, pratinjau lintas image 400; frontend ikut di-rollback |
| C35 | **R5H54** Pengerasan Absen dari review R5H53 (Express saja) | — | impor: peringatan `nama_bagian_alias` (impor tetap masuk) + `nama_singkat_alias` (nama singkat tidak dipakai) untuk bentrok alias R2; `/unduh` dan `/rekap/unduh`: jatah satu unduhan per aktor dan maks 2 serentak per proses, sibuk → 429 `try_later` + `Retry-After: 5` (sesudah hak + validasi, tanpa query/audit); x32 diperluas | rollback image: perilaku R5H53 kembali (impor tanpa cek alias, unduhan tanpa jatah); tanpa data/migrasi |
| C34 | **R5H53** Absen tahap 2: lima rekap + tutup buku bulanan (Express saja) | **103** | 8 rute baru di `/subbagsumda/absen` (`/rekap`, `/rekap/unduh`, `/dsp-golongan`, `/tutup-buku`, `/tutup-buku/:periode`); bagian formasi + `dspResmi`, `kelompok`, `kelompokOtomatis`, `alias` (aditif); tanpa permission baru | rollback image: rute baru 404, kolom/tabel 103 diam; frontend ikut di-rollback |
| C33 | **R5H52** Absen tahap 1: nominatif per bagian, Gabungan, formasi/DSP jabatan (Express saja) | **102** | prefix baru `/subbagsumda/absen` (13 rute); permission `subbagsumda.absen.read/.manage`; Master Personel + `statusPenugasan`, `jabatanLama` (daftar/detail/POST/PATCH, aditif; alert/dashboard/impor R5H33 tidak berubah); batas `BODY_LIMITS.SUMDA_ABSEN_IMPOR` 10 MB; `bacaXlsxBanyak` aditif | rollback image: `/absen` 404, kolom Master baru diam, data tetap |
| C32 | **R5H51** isian tahap Persiapan + Pemilihan Paket Almatsus (Express saja) | **095**–**101** | 8 rute baru; `fisik` dihitung; progres tanpa `tahap`/`fisik`; serah terima `tahap_belum_selesai`; bagian C: butir berkas `kualif`/`tawar`, Pemilihan wajib dua dokumen (`pemilihan_belum_lengkap`); C2: dokumen Pemilihan berupa daftar + keterangan + hapus lunak; C3 (099): ganti PDF berversi (`gantiId`/`induk_id`) + ubah keterangan; D: Kontrak (data, termin, addendum, `kontrak_belum_lengkap`/`kontrak_terkunci`); E (100–101): Pelaksanaan (rapat, berkas bebas format ≤ 10 MB, BAST per termin, `pelaksanaan_belum_lengkap`/`pelaksanaan_terkunci`/`termin_ber_bast`); F: Serah Terima = BAST lalu `tahap-selesai {tahap:4}` menutup paket (`serah_terima_belum_lengkap`); G: spektek/HPS/kontrak/BAST termin/BAST serah terima berupa daftar dokumen (`gantiId`, hapus per dokumen dengan kunci dokumen terakhir) | rollback image: progres manual kembali, isian Persiapan tidak terbaca; sebelum F: `tahap-selesai {tahap:4}` ditolak, BAST serah terima tersimpan tapi tak tampil; sebelum G: dokumen terpisah tampil sebagai satu daftar versi, hapus per dokumen hanya kualif/tawar (data tidak hilang) |
| C31 | **R5H51** Paket Almatsus dirampingkan (Express saja) | **094** | `referensiRen` opsional; PJ/penyedia tidak dikirim = pertahankan; CHECK 076 diperlebar | rollback image: PATCH paket ber-REN/PJ kosong 400 |
| C30 | **R5H50** Belanja Rutin Pengadaan Subbagsumda (Express saja) | **093** | prefix baru `/subbagsumda/pengadaan/rutin` (14 rute) di-mount sebelum paket R5H36; tanpa permission baru (`pengadaan.read/.manage`); tabel berkas ke-29 `sd-rt`; endpoint paket tidak berubah | rollback image: `/pengadaan/rutin` 404, data tetap |

### C39 — R5H58 pemantauan disposisi: temuan perilaku lama (dicatat sebelum kode, aturan kontrak no. 3)

- **`active_tasks`/`overdue_tasks` membaca disposisi berjenjang yang tidak dipakai** (keputusan pemilik 2026-11-09), jadi disposisi Kabagrenmin
  tidak pernah terhitung. Diganti metrik arahan.
- **`awaiting_leader` hanya melihat distribusi naskah.** `handOverLetter` melewati penerima yang tidak berhak atas naskah, sehingga surat yang
  sudah didisposisi bisa tetap terhitung menunggu. Ditambah syarat belum ada arahan untuk surat itu.
- **"Pilihan pertama menang" (R5H4) menghilangkan tujuan.** Subbagsumda + Paur Log mencatat semua anggota Paur di Subbagsumda. Arahan baru
  memakai pilihan paling khusus; arahan lama tidak diubah.
- **Dibiarkan:** "Seluruh Disposisi" bertumpu pada 200 surat terbaru; "terlambat" di Tugas Saya berarti belum *diterima* setelah tenggat.

### C38 — R5H57 daftar pilihan tahap 2: temuan dan penyimpangan (dicatat sebelum kode, aturan kontrak no. 3)

Disetujui pemilik 2026-12-18 (`docs/R5H57-SUMDA-MASTER-DATA-TAHAP-2.md`, K1–K4 dan K5–K17 sesuai usulan; T1–T21 di § Rencana
Implementasi 0). Yang menyimpang dari dokumen `/fitur` atau perlu dicatat:

- **T3:** formulir Kendaraan sudah menulis Jenis HURUF BESAR (bukan hanya impor) → daftar Jenis Kendaraan HURUF BESAR (K9).
- **T4:** `capabilities` diklat/kompetensi/aset/pengadaan tanpa `need()` → daftar baru lewat rute `opsi` ber-hak baca modul (K12);
  `capabilities.opsi.jenis` pengadaan hanya terisi untuk read∨manage.
- **T10/K17:** DELETE Master Data cek-lalu-hapus tanpa kunci (semua set) → kini `FOR UPDATE` dulu; perilaku terlihat sama.
- **T11/K14:** Master Data tidak punya fitur urutkan; "mengurutkan" di Alur `/fitur` dihapus.
- **T12/K15:** database baru = Jenis Kendaraan kosong; x25 dan verify R5H46 menyiapkan pilihan `SEDAN`.
- **T20:** enam kolom NOT NULL → kosong tetap 400 `invalid_input`.
- **K10:** ganti nama berantai menyentuh semua baris (termasuk terarsip/Dihapus, riwayat pemeliharaan, paket Selesai), versi +1,
  `updated_by/updated_at` tetap, tanpa riwayat modul; audit `master_data.update` + `jumlah`. Audit modul lama tetap memuat nama lama.
- **Kontrak:** `invalid_input` → `pilihan_tidak_dikenal` di formulir diklat/kompetensi/aset/pemeliharaan/pengadaan/kendaraan;
  kendaraan tidak lagi menerima Jenis teks bebas.

### C37 — R5H56 daftar pilihan Master Personel: temuan dan penyimpangan (dicatat sebelum kode, aturan kontrak no. 3)

Disetujui pemilik 2026-12-17 (`docs/R5H56-SUMDA-MASTER-DATA-SUPERADMIN.md`, K5–K7 dengan koreksi dan K9–K13 sesuai rekomendasi;
T1–T12 di § Rencana Implementasi 0). Yang menyimpang dari dokumen `/fitur` atau perlu dicatat:
- **T1 / K10** Kolom `agama` terkunci CHECK enam nilai + `VARCHAR(12)` (075). Migrasi 105 melepasnya (ALTER yang ditinjau,
  `R5H56_STATEMENTS`), jadi "tanpa ALTER" di `/fitur` tidak berlaku. Sesudah 105 keanggotaan agama hanya dijaga aplikasi.
- **T2 / K12** `master-data.js` sebelumnya tidak menulis audit sama sekali. R5H56 menambah `master_data.create|update|delete`
  (metadata `{set, code}`) untuk **semua** set, dalam transaksi yang sama dengan perubahannya.
- **T4** Jabatan/Bagian sudah bisa ditulis operator ber-hak U (`/personel/opsi/:set`, R5H33 K27). Tidak diubah; lima set baru
  hanya Superadmin.
- **T5 / K11** `readBody` Master Data menerima karakter kendali, bidi, dan zero-width. Kini 400 `invalid_name` untuk semua set
  (pengetatan validasi di endpoint lama; nama sah tidak terpengaruh).
- **T11 / K13** Bug laten impor: Jabatan/Bagian 1 karakter (`-`) masuk `masterBaru` lalu melanggar CHECK 2..120 → seluruh simpan
  400. Kini peringatan `pilihan_tidak_sah`, kolom tidak ditulis, tidak masuk daftar.
- **K9** Impor: Agama/Pangkat pertama tak dikenal (sebelumnya galat `nilai_tidak_dikenal`/`pangkat_tidak_dikenal`) menjadi
  peringatan `pilihan_tidak_dikenal`; baris tetap masuk, kolom tidak ditulis. `harap` tetap 4 angka.
- **Kontrak** galat agama formulir `invalid_input` → `pilihan_tidak_dikenal`, dan kini tanpa beda huruf besar/kecil.
- **Ditemukan x34 (bug lama R5G12)** `/admin/master/__proto__` (dan `constructor`) jatuh ke `Object.prototype` → 500. Kini 404
  `not_found` (`Object.hasOwn`). Hanya terjangkau Superadmin; tanpa dampak data.
- **Review R5H56 (2026-12-17):** BOM U+FEFF di nama Master Data dibuang perapatan spasi (bukan 400). Impor: paling banyak
  100 pilihan baru per daftar per impor (`pilihan_baru_terlalu_banyak`); kode bentrok dengan pilihan yang diganti nama →
  kode turunan (sebelumnya seluruh impor 409 `master_bentrok`, juga untuk Jabatan/Bagian sejak R5H33). Lima daftar baru
  tidak dikirim lewat `/subbagsumda/opsi-dropdown/`. Seed 105 menyaring sebagian karakter format saja dan `\s` Postgres
  tidak mencakup NBSP (data lama sudah lewat `teks()`; entri tetap bisa diganti nama/dihapus).

### C36 — R5H55 Absen tahap 3: temuan dan penyimpangan (dicatat sebelum kode, aturan kontrak no. 3)

Disetujui pemilik 2026-12-15 (`docs/R5H55-SUMDA-ABSEN-KELUAR-MASUK.md`, K1–K5 dan R1–R19 sesuai rekomendasi; T13–T24 di § Rencana
Implementasi 0). Yang menyimpang dari dokumen `/fitur` atau perlu dicatat:
- **T13** T11 dokumen `/fitur` keliru: status Master hanya `Aktif`/`Tidak aktif` sejak 075 (`personel.js` `STATUS`). "Masih Aktif" =
  `status='Aktif' AND deleted_at IS NULL`.
- **R6 / R7** K1 "MASUK yang NRP/NIP-nya belum ada di Master" dilaksanakan sebagai "belum ada sebagai personel **Aktif**": personel
  Tidak aktif dijawab sama dengan nomor tak dikenal (konsisten dengan review D2 R5H52), supaya pemegang `absen.read` tidak membaca
  status Master non-Aktif. Kejadian tidak menyimpan `personel_id` (usulan `/fitur`); kecocokan dihitung saat dibaca. Tindak lanjut
  hanya menilai **kejadian terakhir per nomor**.
- **T15** `sheetRekap` R5H52 hanya mengenali nama persis `KELUAR-MASUK`; varian (`KELUAR MASUK`) diam-diam diabaikan sebagai sheet
  nominatif tanpa kolom wajib. R5H55 mengenalinya longgar.
- **T16** `maxBarisTotal` 10.000 dipakai bersama semua sheet terpilih; sheet KM kumulatif dibaca lewat panggilan kedua dengan batas
  sendiri 5.000 (anggaran inflate tetap satu).
- **T17** `harap` berformat tetap; kini 13 angka → pratinjau dari image lain ditolak 400 saat deploy/rollback (cukup pratinjau ulang).
- **T22** Skenario keamanan didaftarkan di `security/index.js`, bukan di `scripts/security-test-express.sh`.
- **T14** (bukan cacat) `tanggalSel` sudah membaca `20 Februari 2026`; dipakai ulang.
- (dokumentasi) Baris C35 di tabel tidak punya bagian "### C35"; rinciannya ada di `docs/R5H54-SUMDA-ABSEN-PENGERASAN.md`.

**Sesudah kode (2026-12-15).** Penyimpangan kecil I1–I4 dan bug I5 dicatat di dokumen rilis § Menyimpang dari rencana. Uji mutasi § 8.4, masing-masing dibatalkan sesudahnya — semuanya MERAH: (1) `hakKelola` dibuang dari POST dan (2) dipindah sesudah `json` → unit `sumda-absen-hak`; (3) `kunci` dihitung ulang saat PATCH, (4) impor hanya memeriksa kunci aktif, (5) tindak lanjut tanpa `DISTINCT ON`, (6) kecocokan memakai personel non-Aktif, (7) tutup buku tanpa salinan kejadian, (8) keterangan masuk audit → verify R5H55 (bagian F, F, C, C, G, K).

### C34 — R5H53 Absen tahap 2: temuan dan penyimpangan (dicatat sebelum kode, aturan kontrak no. 3)

Disetujui pemilik 2026-12-13 (`docs/R5H53-SUMDA-ABSEN-REKAP.md`, K1–K5 dan R1–R25 sesuai rekomendasi; T11–T29 di § Rencana
Implementasi 0). Yang menyimpang dari dokumen `/fitur` atau dari rumus Excel:
- **R1 / T11 / T13** `kelompok NULL` = otomatis dari nama (dihitung Express, `kelompokBawaan`), bukan DEFAULT `'Bag/Dit'` + UPDATE di
  migrasi: penjaga menolak `UPDATE `, dan bagian baru dari impor R5H52 langsung benar tanpa mengubah impor.
- **R2 / T12** Alias = kolom `TEXT[]` dengan CHECK `cardinality ≤ 5` saja (penjaga memecah klausa ALTER per koma). Aturan per elemen
  (2–60, rapat, tanpa Cf) dan keunikan lintas bagian ditegakkan aplikasi di bawah kunci formasi (409 `alias_ganda`). Pengecualian yang disadari (review R5H53 D3): impor R5H52
  (`absen-impor.js`) membuat bagian baru / mengubah `nama_singkat` tanpa `cekAlias`, jadi bentrok masih bisa masuk lewat impor;
  akibatnya terbatas — `petaTujuan` memasukkan kunci ganda ke `tujuanGanda` (ditampilkan di Rekap per bagian), tidak pernah
  dipetakan diam-diam. **Dilaporkan sejak R5H54 (C35):** bagian baru bernama alias = peringatan `nama_bagian_alias` (impor tetap
  masuk, keputusan pemilik 2026-12-15); nama singkat = alias → tidak dipakai + peringatan `nama_singkat_alias`.
- **R3 / R4** `JUMLAH` per bagian = terisi + lebih + di luar formasi; personel di bagian Master tanpa formasi masuk baris/kolom
  "Tanpa formasi" sendiri di kelima rekap, supaya total = Master aktif.
- **R6 / T16** "Pinjam di dalam" hanya slot berpersonel (K2). Excel `COUNTIF(JABATAN,"*PENUGASAN*")` ikut menghitung slot lowong,
  jadi angka sistem bisa lebih kecil.
- **R7** Penugasan ke bagian sendiri tidak dihitung "pinjam di luar"; tujuan tak dikenal/ganda dilaporkan per nama jabatan.
- **R8 / T17** Pangkat/golongan di luar daftar Excel (KOMJEN, JENDERAL, IV/e, kosong) → kolom "Lain".
- **R9** Nivelering dinormalkan (huruf besar, tanpa spasi/titik/tanda hubung); pemetaan grup dari judul baris 4–5 sheet REKAP JABATAN.
- **R13** Body `POST /tutup-buku` memuat `versi` (konkurensi optimistis); `/fitur` tidak menyebutnya.
- **R18** Rekap arsip disimpan (JSONB + `rumus_versi`), tidak dihitung ulang.
- **R19 / T7 / T25** NRP ganda Excel tidak ada padanannya (satu personel = satu baris); angka dummy bisa berbeda dari Excel.
- **R20 / T19** DSP golongan di unduhan tidak digabung selnya; ditulis di baris pertama tiap golongan.
- **R22** `PUT /dsp-golongan` memakai `version` per butir (pola UKP), event `dsp_golongan.update` (bukan `dsp.update`).
- **T14** `PATCH /formasi/bagian` R5H52 mengosongkan `namaSingkat` yang tidak dikirim; tidak diubah (kontrak), tetapi tiga kunci
  baru R5H53 = nilai lama bila tidak dikirim.
- **T18** Tutup buku memakai READ COMMITTED (kunci formasi dulu, baris dibaca satu pernyataan sesudahnya), bukan `bacaTerkunci`.
- Nomor: migrasi **103**, skenario **x32**, entri ini **C34**.

**Temuan saat `/implementasi` (2026-12-13):**
- **I1 (aditif)** `perpangkat.pnsBaris` (16 baris per golongan PNS, urut Excel) dan `polwan.lain` (personel wanita berpangkat di
  luar daftar Excel) ditambahkan di luar bentuk § 1.2, supaya baris PNS Excel bisa ditulis dan total polwan = jumlah butir.
  `GET /rekap` juga mengembalikan `aktif` (versi arsip yang dibaca masih aktif atau tidak).
- **I2** Rekap jabatan: bagian yang hanya punya nivelering tak dikenal tidak tampil (T5), tetapi "lain" tetap masuk baris total.
- **I3 (uji)** Verify memakai nama bagian `SATGASWIL UJI-R5H53 A` (kelompok otomatis menuntut nama diawali SATGASWIL) dan kelompok
  Luar Struktur diisi manual (nama persis `LUAR STRUKTUR` tidak bisa berpenanda uji di DB bersama; aturan otomatisnya diuji unit).
  `periode_terkunci` diuji dengan bulan lalu sesudah bulan berjalan ditutup, jadi verify **tidak** menulis arsip lewat SQL.
- **I4 (uji)** `rawBody` tidak pernah menjawab 413 sendiri (body kebesaran baru ditolak saat di-parse), jadi "body 1 MB tanpa M →
  403" di x32 tidak membedakan urutan hak ↔ body. Penjaganya uji unit `sumda-absen-hak.test.js`: 403 harus tiba **sebelum** body
  selesai dikirim.
- **Uji mutasi § 7.3** (dipasang lalu dibatalkan): buang `hakKelola` (unit 2 merah), `hakKelola` sesudah `json` (unit 1 merah,
  sesudah I4), buang syarat alasan / izinkan `periode < terakhir` / abaikan `versi` (unit `putusanTutup` merah), rekap arsip dihitung
  ulang dari data hidup (verify E 2 merah), pinjam di luar menghitung bagian sendiri / lowong masuk pinjam di dalam / tujuan tanpa
  batas kata / tanpa urutan terpanjang / `PENUGASAN` tanpa batas kata (unit merah), rekap membaca `status_penugasan` (unit K5 merah;
  image Docker bahkan gagal dibangun karena stage `verify` menjalankan `npm test`).

### C33 — R5H52 Absen tahap 1: temuan dan penyimpangan (dicatat sebelum kode, aturan kontrak no. 3)

Disetujui pemilik 2026-12-12 (`docs/R5H52-SUMDA-ABSEN.md`, K1–K13, R1–R23 sesuai rekomendasi; T11–T34 di § Rencana Implementasi 0).
Yang mengubah kontrak atau kebiasaan:
- **T11 / R12** Judul `STATUS` di impor Master R5H33 tetap berarti **status pernikahan**. Impor R5H33 **tidak** mengenali kolom baru;
  `status_penugasan`/`jabatan_lama` diisi lewat formulir Master dan impor Absen saja (menyimpang dari dokumen `/fitur`).
- **T17** Kedua kolom baru hanya muncul di `GET /personel`, `GET /personel/:id`, dan respons POST/PATCH. `/pensiun/alert` dan
  `/dashboard` tidak berubah (`KOLOM_DAFTAR` terpisah dari `KOLOM`).
- **R2 / T12** Unduhan `.xlsx` **tanpa** netralisasi awalan `'` (dokumen `/fitur` menyebutnya): sel teks ditulis `inlineStr` tanpa `<f>`,
  sehingga tidak pernah dijalankan Excel; awalan justru merusak impor ulang. Netralisasi tetap berlaku untuk CSV.
- **R3** Unduhan menambah kolom ke-12 `KEADAAN` di kanan 11 kolom Excel; impor tidak menghitung baris `LEBIH`/`DI LUAR FORMASI` ke DSP.
- **R4 / T22** Batas impor Absen 10 MB (`BODY_LIMITS.SUMDA_ABSEN_IMPOR`), bukan 5 MB Sumda: berkas Gabungan contoh 7,9 MB.
- **R5** Simpan impor **selalu** menuntut `personel.update` selain R+M, diperiksa sebelum body dibaca.
- **R13 / T16** Panjang nama bagian 200 dan nivelering 100 (sama dengan kolom Master), bukan 120/20 seperti dokumen `/fitur`.
- **R14 / T20** Rute tambahan `GET /absen/capabilities` dan `saran.jabatan` di `GET /formasi`.
- **T13** `bacaXlsxBanyak` (aditif di `xlsx-baca.js`): workbook/rels/sharedStrings dibaca sekali untuk banyak sheet; `bacaXlsx`/`daftarSheet` tidak berubah.
- **R19 / T27** Sheet `Gabungan` contoh tidak memuat sheet `LUAR STRUKTUR` (27 slot); patokan pembanding = berkas DESEMBER (4.394 slot).
- **T34** `HEAD /absen/unduh` → 405 tanpa query/audit (pola R5H50).
- Nomor: migrasi **102**, skenario **x31**, entri ini **C33**.

Ditemukan saat `/implementasi` (2026-12-12):
- **I1** `POST /absen/formasi/urutan` tanpa `bagianId` menomori bagian **1, 2, 3, …** (rencana § 1.2: `(i+1)*10`), agar nilai
  `urutan` sama dengan kolom `URUTAN BAGIAN` di Excel dan impor ulang hasil unduhan tidak menghasilkan peringatan
  `urutan_bagian_beda`. Jabatan tetap 10, 20, 30, …. **Disetujui pemilik 2026-12-13.**
- **I2** Uji x31 menemukan impor Absen menerima field teks multipart asing tanpa galat. Diperbaiki (`7f5988f`): field teks apa pun
  atau bagian berlebih → 400 `invalid_body` (pola R5H50).

Hasil uji (2026-12-12): `npm test` 217/217 · verify `r5h52-sumda-absen.js` LULUS (117 pemeriksaan, round-trip unduh → impor nol
perubahan; berkas DESEMBER dummy 4.394 slot = 2.973 terisi + 1.421 lowong, 0 galat) · keamanan **52/52** (x31) · uji mutasi § 7.3
8/8 merah sesuai harapan lalu dibatalkan (need(U), need(M) sesudah body, need(R) `GET /`, DSP menghitung `LEBIH` → uji unit; impor
menulis `jabatan`, urutan nama sebelum pangkat, `KOLOM` memuat kolom baru, saringan `keadaan` di JS → verify) · regresi verify r5h32,
r5h33, r5h37, r5h39, r5h40, r5h42 LULUS; r5h27 1 gagal **bawaan data dev** (7 baris gladi `GLADI-R5H27-*` 2026-11-23 yang registry
asalnya sudah hilang; tidak terkait R5H52) · `npm run verify` LULUS (paritas email 16/16).

Ditemukan saat `/review` (2026-12-13), perbaikan disetujui pemilik:
- **I3 (W1)** `xlsx-baca.js` — dipakai juga ABK R5H48 dan Belanja Rutin R5H50: relasi workbook dicari per sheet dengan `find` (kuadratik;
  zip 5 KB berisi 20.000 `<sheet>` membekukan event loop 22 dtk) dan batas jumlah sheet baru diperiksa setelahnya. Kini relasi dipetakan
  sekali (`petaRelasi`) dan workbook > 255 `<sheet>` (`MAKS_SHEET_WORKBOOK`, batas sheet Excel jauh di atas berkas nyata) → `terlalu_banyak`
  di ketiga pembaca (`bacaXlsx`, `daftarSheet`, `bacaXlsxBanyak`). Mengoreksi catatan T13 di atas: `bacaXlsx`/`daftarSheet` ikut berubah,
  perilaku untuk berkas sah sama (verify r5h33, r5h34, r5h48, r5h50 lulus).
- **I4 (W2)** `teksSel` membersihkan sel (≤ 100 ribu karakter) sebelum memeriksa panjang; satu shared string raksasa dirujuk 5 kolom ×
  10.000 baris ≈ 37 dtk. Kini sel > 4× batas kolomnya langsung `teks_terlalu_panjang`; `KEADAAN` raksasa tidak di-uppercase; nomor tidak
  sah dipotong 64 karakter di respons.
- **I5 (D1)** Batas total formasi (200 bagian, 5.000 jabatan, Σ DSP 20.000) untuk layar dan impor, di dalam kunci formasi → 409
  `batas_formasi`; `POST /formasi/urutan` menerima ≤ 5.000 id (dulu 1.000, lebih kecil dari batas jabatan impor).
- **I6 (D2, D3)** Pratinjau membuka bagian/jabatan/nivelering Master personel non-Aktif kepada pemegang hak Absen saja, dan kode
  `personel_tidak_aktif` ≠ `nomor_tidak_dikenal` membuat NRP bisa ditebak. Kini personel non-Aktif = `nomor_tidak_dikenal` tanpa selisih.
  Pratinjau dibaca dalam `bacaTerkunci` (REPEATABLE READ, READ ONLY, 5 s).
- Hasil: `npm test` 219/219 (uji baru W1/W2 merah bila perbaikan dicabut) · verify r5h52 118/118 · keamanan **52/52** (x31 diperluas) ·
  regresi verify r5h33, r5h34, r5h48, r5h50 LULUS · `npm run verify` LULUS (paritas email 16/16) · build frontend lulus.

### C32 — R5H51 isian tahap Persiapan (aturan kontrak no. 3)

Disetujui pemilik 2026-12-10 (`docs/R5H51-SUMDA-ALMATSUS-PERSIAPAN.md`, K-P1–K-P11, U1–U5).
- **Kontrak lama berubah dengan sengaja**: `POST /progres` menolak `tahap`/`fisik` (strict body → 400 `invalid_body`), dan serah terima
  memakai `tahap_belum_selesai` alih-alih `fisik_belum_100`. Satu-satunya klien (frontend) ikut diubah di rilis yang sama.
- `fisik` tidak lagi dibaca dari kolom melainkan dihitung di SQL (`progresSql`), supaya paket lama ikut rumus baru tanpa migrasi
  data (095 tanpa UPDATE). Kolom tetap ditulis ulang di setiap mutasi untuk konsumen lama dan CHECK `selesai_fisik`.
- Riwayat paket memakai peristiwa yang sudah ada (`ubah`, `berkas_unggah`, `progres`) karena CHECK peristiwa 076 tertutup; ALTER CHECK
  itu tidak sepadan.
- SPH dihapus lunak (`dihapus_at`): baris versi berkasnya tetap tercatat (FK RESTRICT); berkas tidak pernah dihapus.
- `sphId` di multipart berbentuk salah → 400 (isian body), bukan 404 seperti id di path.
- Tidak ada kolom "terendah"/pemenang SPH (pemilik: belum diputuskan).
- Uji: verify r5h51 (62 OK), verify r5h36 disesuaikan (99 OK), x30 baru + x15 disesuaikan; suite 51/51; mutasi gerbang kelengkapan → x30 merah.
- **Bagian E (2026-12-12, migrasi 100–101)**: berkas Pelaksanaan boleh selain PDF (JPG/PNG/DOCX/XLSX/PPTX, `tipeBerkasDariIsi` milik
  Binfung) dan sampai 10 MB — pertama kalinya tabel berkas pengadaan menyimpan non-PDF; 101 memakai `ALTER COLUMN … TYPE` (memperlebar
  VARCHAR, tanpa penulisan ulang) sehingga dicatat persis di `R5H51F_STATEMENTS`. `PUT /termin` (bagian D) kini bisa 409 `termin_ber_bast`.
  "Pelaksanaan tanpa syarat" (K-D6) diganti syarat K-E1; verify r5h36 `majuSampai` ikut mengisi Pelaksanaan.

### C31 — R5H51 Paket Almatsus: REN opsional, penanggung jawab/penyedia dihapus dari UI (aturan kontrak no. 3)

Permintaan pemilik 2026-12-10 (langsung, tanpa dokumen rilis tersendiri; rangkaian perubahan Almatsus yang dijanjikan di R5H50 K2).
- Migrasi **094**: dua ALTER persis (`R5H51_STATEMENTS`, diuji `npm test`) yang hanya memperlebar CHECK `referensi_ren` dan
  `penanggung_jawab` agar `''` diterima. Kolom tidak dihapus: data lama tetap ada dan tetap ikut CSV.
- Kunci PJ/penyedia yang tidak dikirim = pertahankan isi lama (`coalesce`), supaya mengedit paket lama dari UI baru tidak menghapus
  data tanpa sengaja.
- Tampilan: halaman Paket Almatsus tanpa judul kecil/penjelasan, baris nomor/REN di detail, "Informasi paket", tab Tahapan, ubin
  Penyedia, kolom Penyedia di rekap serah terima.
- Uji: verify r5h36 bagian 9 (+ dua cek lama "REN/PJ wajib" diganti "1 karakter → 400"), x15 disesuaikan; suite 50/50.

### C30 — R5H50 Belanja Rutin: temuan dan penyimpangan (aturan kontrak no. 3)

Rincian di `docs/R5H50-SUMDA-PENGADAAN-RUTIN.md` § Rencana Implementasi 10 (T1–T15) dan § Menyimpang dari rencana.
- **T1** Sebelum rilis ini `GET /pengadaan/rutin` dijawab `/:id` paket: 404 `not_found` (pemegang R) atau 403 — bukan 400 seperti di dokumen
  rilis. Router rutin kini dipasang lebih dulu dan diakhiri `notFound` (T2).
- **K-R1** Opsi rutin di endpoint baru `/rutin/opsi`, bukan di `/pengadaan/capabilities` (menyimpang dari § Endpoint dokumen rilis) supaya
  kontrak paket tetap beku dan `capabilities` tetap tanpa query data.
- **T9** Unduh berkas paket R5H36 masih menerima `HEAD` (Express memetakan HEAD ke GET) dan menulis audit unduhan tanpa isi terkirim. Tidak
  diubah di rilis ini (alur Almatsus tidak disentuh); rutin memakai 405. Catatan: guard operasional memperlakukan `HEAD` sebagai non-GET,
  jadi tanpa token CSRF guard sudah menjawab 403 — celahnya hanya untuk klien yang mengirim CSRF.
- **T15** Penangkal formula CSV memberi awalan `'` pada **string** berawalan `-`; sisa pagu negatif dikirim sebagai `BigInt`.
- **Nama berkas ber-path**: busboy (`preservePath=false`) memangkas `../b.pdf` menjadi `b.pdf` sebelum validasi nama — yang tersimpan
  hanya nama dasar. Diuji x29.
- **Excel acuan**: kolom SISA PAGU berisi 0 (rumus Excel berbeda dari K6 pagu − Total RPD) → peringatan `sisa_pagu_beda`, tidak memblokir.
- Nomor: migrasi **093**, skenario **x29**, entri ini **C30**.

### C29 — R5H49 Peta Proses Bisnis: temuan dan penyimpangan (aturan kontrak no. 3)

Rincian di `docs/R5H49-BINFUNG-PETA-PROSES-BISNIS.md` § Rencana Implementasi 10 (T2–T10).
- **T2** `unitwork/work.js:499-503` menerima tipe apa pun dari `detectFileType`; WEBP sengaja TIDAK ditambahkan di `multipart.js`
  (akan membuka `/unit-work`), hanya di `berkas-aman.js` (`webpSah`). Regresi diuji (`npm test`, x28, verify N).
- **T3** `tipeBerkasDariIsi`: ekstensi tak dikenal tidak lagi jatuh ke cabang Office (perilaku sama, `''`).
- **T4** riwayat Dokumen Hukum/Perpol (`peraturan.js:250-255`) belum mengulang `hakBaca` di WHERE — rilis terpisah.
- **T5/T6** `LampiranPreviewR5F15` hanya mengenal jpg/png tanpa perbesar; `bisaPratinjau` hanya PDF → penampil gambar baru
  `PenampilGambarR5H49.tsx`, komponen bersama tidak diubah.
- **T10** `GET /:id?dihapus=1` dari /fitur dihapus (satu peta = satu berkas).
- **R3** `readSingleFile` kini juga mengembalikan `jumlahField` (Map, termasuk nama seperti `constructor`); pemanggil lama tidak berubah.
- **Polyglot ZIP tempelan** (gambar + ZIP di ekor) tidak tertangkap `zipNames` (menuntut header ZIP di awal) → `ekorZip` (EOCD tepat
  di ujung) untuk WEBP dan `gambarAman`.
- **/review 2026-12-10** (tanpa Wajib): D1 `ekorZip` bisa dilewati dengan 1 byte tempelan → struktur PNG/JPEG ditelusuri sampai ujung
  (`pngStruktur`, `jpgStruktur`); D2 APNG lolos (sharp tidak melaporkan halaman PNG) → chunk animasi ditolak; D3 metadata/4 KB pertama
  bebas penanda berkas lain + flag VP8X ketat; D4 kuota aktif 1000 / total 3000; D5 `readSingleFile` menandai `kelebihan` bila busboy
  membuang bagian (aditif). Catatan: gambar 40 MP berukuran kecil tetap lolos (sesuai K10) dan bisa berat dipratinjau di HP; `sharp`
  disarankan dipin ke versi persis (rilis terpisah).
- **R5H49b (beranda)**: `/api/v1/beranda/peta-proses` baca-saja untuk semua akun operasional (keputusan pemilik). Predikat sendiri
  `hakBeranda` (bukan PERMIT_SQL Binfung, bukan Engine A/B): grant aktif di unit yang diikuti, tanpa permission baru → tanpa migrasi
  dan golden tidak berubah. Hanya peta aktif + versi terbaru. Diuji x28 bagian 12, verify bagian O, test unit.
  /review R5H49b: unit harus aktif (D1); `HEAD` unduh → 405 tanpa membuka berkas/audit (D2, Express melayani HEAD lewat GET);
  predikat **tidak** menuntut permission (D3, sesuai B1) — role tanpa permission tetap melihat; tutup akses = cabut grant /
  nonaktifkan role, akun, atau unit. Tanpa batas laju unduh (±13 akun, berkas ≤ 10 MB) — diterima.
- Nomor: migrasi **092**, skenario **x28**, entri ini **C29**.

### C28 — R5H48 ABK: temuan dan penyimpangan (aturan kontrak no. 3)

Rincian di `docs/R5H48-BINFUNG-ABK.md` § Rencana Implementasi (T1–T9) dan § Menyimpang dari rencana.
- **T1** `xlsx-baca.js` memilih sheet hanya menurut nama; pengurai ABK mencoba ≤ 10 sheet berdasarkan header (daftar nama dari
  `sheet_tidak_ditemukan`). Pembaca bersama tidak diubah.
- **T2** Sel tanpa atribut `r` / rumus tanpa nilai cache dilewati pembaca. Berkas DUMMY asli dibaca utuh (53 baris, angka sebagai
  sel angka) saat /fitur dan di uji pengurai.
- **T3** Dashboard Binfung semula membaca `registry/?kind=abk`; kini membaca snapshot impor (K8).
- **T5** `officeAman` menolak `externalLinks/`; pesan UI meminta simpan ulang tanpa tautan eksternal.
- **T8** Register lama memakai Engine B, modul baru PERMIT_SQL — sengaja tidak disatukan.
- **Pembuat buku uji di `src/`** (`src/modules/subbagbinfung/abk-buku-contoh.js`): hanya `src/` yang ikut ketiga image (stage verify
  `npm test`, harness, security-test). Tidak dipasang di rute mana pun.
- **Hapus snapshot hanya butuh `abk.impor`** (sesuai rencana E7), sedangkan `canImpor` di capabilities = read ∧ impor (UI).
- **/verifikasi**: ekspor SI ABK asli memuat `xl/printerSettings/printerSettings1.bin` → `officeAman` menolaknya. Disetujui pemilik:
  jalur persis `(xl|word|ppt)/printerSettings/printerSettingsN.bin` dikecualikan dari larangan `.bin` untuk semua unggahan Binfung.
- **/review 2026-12-09**: W1 DoS (sampai 10 sheet dibaca ulang dengan anggaran inflate baru tiap panggilan; 12,25 s per permintaan)
  → `xlsx-baca` mendapat opsi `budget` bersama + `daftarSheet` (aditif; bawaan modul lain tidak berubah), ABK 16 MB per permintaan,
  sheet bertarget sama dicoba sekali (21 ms). D1 nama sheet tidak sah → 400 `sheet_tidak_sah`. D2 hapus butuh read + impor. D3 kuota:
  aktif ≤ 300 dan total ≤ 1000 (siklus impor→hapus tidak lagi mengunci fitur). D5 printerSettings ≤ 64 KB dan relasi wajib bertipe
  printerSettings. W2 API-CONTRACT § R38/R41/R48 mencatat pengecualian. Di luar cakupan (rilis terpisah): `officeAman` belum menolak
  `xl/connections.xml`, `queryTables/`, `macrosheet` di luar folder (celah lama, semua menu).
- Nomor: migrasi **091** (089 = R5H46, 090 = R5H47), skenario **x27**, entri ini **C28**.

### C27 — R5H47 SPIP: temuan dan penyimpangan (aturan kontrak no. 3)

Rincian di `docs/R5H47-BINFUNG-SPIP.md` (S1–S12, D0–D8, § Menyimpang dari rencana).
- **D0** Nomor: R5H46 Kendaraan (branch lain) sudah memakai R5H46, migrasi 089, C26, x25, dan tabel berkas ke-25. SPIP memakai
  **R5H47 · 090 · C27 · x26**; 089 dibiarkan kosong di branch ini (runner hanya menuntut kesamaan dengan MANIFEST, preseden 079).
  Saat keduanya bergabung: MANIFEST, `FILE_TABLES_SESUDAH_074`/`storage/tabel.js` (urutan diuji `deepEqual`), `security/index.js`,
  dan `seed-bagrenmin.js` perlu digabung manual.
- **Menu lama tidak dihapus dari API**: "RB & SPIP" hanya diganti di frontend; registry `kind=rb` dan pilihan `rb-status`
  tetap (S1, D6). Alamat lama `/subbagbinfung/rb` dialihkan ke `/subbagbinfung/spip`.
- **CASCADE** tidak ada di `FORBIDDEN` safety.js; larangannya ditegakkan test per berkas (test 090 menambahkannya).
- **`makeHandle` memetakan FK 23503 ke 400**: hapus master yang terpakai diperiksa eksplisit di bawah kunci → 409 `master_terpakai`.
- **Temuan x26 diperbaiki**: `tahun` berupa teks di body JSON semula diterima; kini hanya number (query tetap teks 4 digit).
- Kode galat baru `batas_master` (batas jumlah organisasi/uraian/butir D2; rencana tidak menamainya).
- Grant 8 baris (rencana menyebut 7): op/staf R+M, kasubbag R+M+K, kabag R.
- **/review 2026-12-09** (tanpa Wajib kode): D1 query riwayat kini mengulang hak baca di WHERE; D2 `jumlahKegiatan` di
  `GET /organisasi?tahun=` hanya untuk pemegang read/manage (master saja → tanpa kunci itu); D3 audit berkas/versi/unduh/tarik
  membawa `metadata.berkas` (UUID); D4 x26 ditambah uji balapan batas berkas/versi/kegiatan/organisasi dan hapus/nonaktifkan
  master ‖ kegiatan baru. Catatan di luar cakupan: `src/http/multipart.js:74` (`name in fields`) membiarkan field bernama
  kunci prototipe (`constructor`) lolos tanpa 400 di semua modul — rilis terpisah.

### C26 — R5H46: temuan yang menggeser rancangan (dicatat sebelum kode, aturan kontrak no. 3)

Rincian T9–T28 dan R1–R20 di `docs/R5H46-SUMDA-KENDARAAN.md` § Rencana Implementasi (disetujui pemilik 2026-12-08).
Yang mengubah rancangan `/fitur` atau kebiasaan modul lain:

- **R1 (T22)** Maker-checker penghapusan memakai "tidak mengubah **sejak usulan**" (pola Inventaris K39), bukan "tidak
  pernah": event `update`, `lampiran.add/.delete`, `serah_terima`, `servis.add` sejak `usulan_at`. "Tidak pernah" akan
  mengunci Kasubbag tunggal yang pernah menyunting kendaraan itu.
- **R2 (T14)** Endpoint `/kendaraan/ringkas` dari rancangan **tidak dibuat**: dashboard Logistik memakai `/kendaraan/jadwal`
  (`ringkas`) + `/kendaraan?size=5` (`total`). Mount 16 rute.
- **T9** Tabel berkas R6C di `main` berjumlah 24 (bukan 20): lampiran kendaraan menjadi yang ke-25 (`sd-kd`), di
  `FILE_TABLES_SESUDAH_074`.
- **T16/T17** Modul ekspor Laporan 20 → 21 (`kendaraan`); lima verify lama (r5h32, r5h34, r5h39, r5h40, r5h42) yang
  menuntut tepat 20 ikut diubah. CSV kendaraan tanpa kolom NRP (R12, aturan verify r5h37).
- **T19/R7** Batas lampiran kendaraan 20 (konstanta lokal), BA serah terima tidak dihitung; `MAKS_LAMPIRAN` bersama (10)
  tidak diubah.
- **T21** Judul dua baris berisi sel gabungan (`DATA R4`) dibaca pemecah judul sendiri di `kendaraan-impor.js`;
  `cariJudul` Master Personel tidak diubah.
- **R9/R10** Impor tidak pernah mengubah pemegang, subsatker, atau Luar Satker kendaraan yang sudah ada (peringatan "catat
  lewat serah terima"). Kendaraan baru: PEMEGANG LAMA lalu PEMEGANG SEKARANG menjadi dua entri riwayat `impor` (tanpa BA).
- **Terbuka (tidak diputuskan):** arti kolom RANJEN (sementara kolom `bbm`, label "Jenis BBM"); pajak/STNK plat dinas
  (kolom opsional, kosong tanpa tanda).
- Nomor: migrasi **089** (087 = R5H44, 088 = R5H45, belum di-merge), skenario **x25**, entri ini **C26**.

**Saat implementasi (2026-12-08):**

- 089 versi pertama memuat dua indeks bernama sama (`…_pemegang_idx`, `…_servis_idx` pada tabel induk dan tabel anak) dan
  gagal diterapkan di Postgres ephemeral suite keamanan. Karena 089 belum di-push dan belum diterapkan di DB mana pun, commit
  lokalnya dibatalkan dan namanya diperbaiki (`…_pemegang_personel_idx`, `…_jadwal_servis_idx`), dengan persetujuan pemilik.
  Penjaga migrasi 089 kini juga menolak nama indeks ganda.
- Helper dipisah ke `kendaraan-nilai.js` (konstanta, normalisasi, validasi, rumus tahap) supaya `kendaraan.js`,
  `kendaraan-impor.js`, `laporan.js`, dan `ekspor.js` tidak saling mengimpor melingkar.
- Unduhan `/rekap?format=xlsx` memuat sheet `Rekap`, `Daftar R4`, `Daftar R2` (bukan satu sheet "Daftar"); round-trip
  impor memakai `sheet=Daftar R4` dengan golongan yang sama.
- Kode galat baru selain rencana: `bukan_entri_terakhir` (R5), `jenis_kosong`, `teks_tidak_sah`,
  `bbm_ganda`, `kode_nup_tidak_lengkap`, `kode_nup_tidak_sah` (galat baris impor).
- **Uji mutasi §7.3** (2026-12-08, suite keamanan, tiap mutasi dibatalkan dengan `git checkout`): (1) syarat
  `pernahMengubahSql` di `setujui_hapus` dibuang → **hanya x25** merah ("pengunggah sejak usulan tidak boleh memutus");
  (2) `need(P.manage)` sebelum `bacaPdf` serah terima dibuang → **hanya x25** merah ("baca saja serah terima" 201);
  (3) `AND kendaraan_id=$2` di unduh lampiran dibuang → **hanya x25** merah (id silang 200). Empat mutasi verify (`/verifikasi`,
  DB dev pada 089): (C) PATCH boleh mengganti pemegang, (G) syarat SK sejak usulan dibuang, (H) impor menimpa pemegang,
  (L) entri `kendaraan.read` di `hakModul` dibuang → verify r5h46 merah pada bagian C, G, H, L; mutasi L juga memerahkan
  r5h32 (21 modul). Semua dikembalikan dengan `git checkout`.
- **Keputusan pemilik saat `/verifikasi`:** baris impor untuk kendaraan `Usulan Penghapusan` yang **tidak mengubah**
  apa pun dihitung `sama`; hanya baris yang akan mengubah data menjadi galat `status_tidak_sesuai`. Tanpa ini, unduhan rekap
  (yang memuat kendaraan Usulan) tidak bisa diimpor ulang (R11).
- **`/review` (2026-12-09):** tanpa temuan Wajib. Diperbaiki: (D1) pencarian judul induk impor kini sekali jalan dan baris
  judul > 64 kolom → 400 `kolom_terlalu_banyak` (sebelumnya kuadratik, ±1 detik event loop per berkas berjudul ribuan
  kolom; uji x25); (C2) personel yang ditautkan impor dikunci `FOR SHARE` saat simpan (urutan T24); jumlah rute 16.

### C25 — R5H45: temuan sebelum kode (aturan kontrak no. 3)

Rincian R1–R18 di `docs/R5H45-BINFUNG-PERKAP-SOP.md` § Rencana Implementasi 9.
- **R1** `subbagbinfung.sop.read` sudah ada sejak `003_role_editor.sql` ("Lihat SOP dan regulasi") dan sudah diberikan seed ke
  empat role BagRenmin; dipakai ulang sebagai hak baca menu SOP baru. `sop.create/.update/.approve` lama (registry, Engine B,
  tidak memakai `permission_key`) dibiarkan dan **tidak** membuka menu baru (R11, diuji x24).
- **L8/R6** Perkap merujuk dirinya tidak tercapai lewat API (hanya Perkap Sah yang bisa dirujuk, dan Sah terkunci 409 lebih
  dulu); dijaga CHECK `…_perkap_diri_check` + predikat SQL, diuji langsung di DB.
- **R2** Image R5H44 tidak mengenal sumber `perkap` (detail 500). Deploy R5H44 dan R5H45 bersama.
- **R3** Image sebelum R5H45 tidak menyaring `hierarki`: selama rollback Perkap/SOP tampil di Perkasatfung.
- Impor melingkar `perkasatfung.js` ↔ `perkasatfung-rujukan.js`: konfigurasi menu dipindah ke modul daun
  `perkasatfung-menu.js`.
- Nomor: migrasi **088**, skenario **x24**, entri ini **C25**.

### C24 — R5H44: temuan sebelum kode (aturan kontrak no. 3)

Rincian R1–R17 di `docs/R5H44-PERKASATFUNG-RUJUKAN.md` § Rencana Implementasi 9. Yang mengubah kontrak atau kebiasaan:
- **Bentuk lama berubah** (diizinkan aturan kontrak no. 1 sejak R6A): `rujukan` string menjadi array di Perkasatfung. Klien
  satu-satunya adalah frontend repo ini, diperbarui di rilis yang sama.
- **R1** Kolom lama `rujukan` dibatasi CHECK 4000 (080) dan tidak bisa diubah (safety.js melarang ALTER/DROP CONSTRAINT);
  tulisan ulang J12 dipotong 3999 + `…`. Data utuh ada di tabel butir.
- **R2/R3** Bentuk butir `{butir}` di PUT (di luar tabel endpoint dokumen rilis): pengisi tanpa hak baca sumber tidak menerima
  id sumber (J6), dan butir lama > 500 karakter/multi-baris (J7) tidak lolos validasi `{teks}`; tanpa `{butir}` keduanya tidak
  bisa menyimpan ulang daftar.
- **R4** Dokumen rilis semula menyebut "Engine B"; yang dipakai PERMIT_SQL Binfung (bukan A maupun B), seperti R5H38/R5H41.
- **R5** Pemecahan data lama butuh Postgres: diuji di x23 (`BEGIN … ROLLBACK`), bukan `npm test`.
- **R7** `BODY_LIMITS.SUMDA` (32 KB) tidak cukup untuk 30 × 500 karakter UTF-8; Perkasatfung memakai `BINFUNG_DOKUMEN` (128 KB).
- **R9** Cari per kata, bukan frasa utuh ("uu 2 2002" harus menemukan "UU No. 2 Tahun 2002").
- Nomor: migrasi **087** (085 = R5H42), skenario **x23** (x21 = R5H42, x22 = R5H43), entri ini **C24** (C22 = R5H42).

### C23 — R5H43: temuan dan penyimpangan (aturan kontrak no. 3)

- **P5** Dokumen Hukum dan Perpol dilayani SATU cetakan (`peraturan.js`, `peraturan-lampiran.js`) yang menerima jenis
  (tabel, permission, subjek audit, label). Nama tabel hanya dari `jenisPeraturan()` (kunci divalidasi `^[a-z_]+$`), tidak
  pernah dari masukan. `dokumen-hukum.js` dan `perpol.js` tinggal pengaturan. Verify dan x20 dijalankan ulang lewat cetakan.
- Verify (`r5h41-*.js`, env `SDL_VERIFY_PERATURAN`) dan skenario keamanan (`ujiPeraturan`) juga diparameterkan; x22 =
  semua uji x20 untuk Perpol + pemisahan hak antarmenu.
- Frontend: `BinfungDokumenHukumR5H41.tsx` → `BinfungPeraturan.tsx` dengan prop `menu` (Dokumen Hukum / Perpol).
- Nomor: migrasi **086** (085 = R5H42), skenario **x22** (x21 = R5H42), entri ini **C23** (C22 = R5H42). Di branch ini
  MANIFEST `…084, 086`; runner tidak menuntut nomor berurutan (R5H41 T1).

### C22 — R5H42: pedoman menggantikan rumus Excel UKP (dicatat sebelum kode, aturan kontrak no. 3)

Rincian T1–T27 dan R1–R24 di `docs/R5H42-SUMDA-UKP-LANJUTAN.md`. Entri ini **mencabut sebagian C16**: keanehan rumus
Excel yang dulu sengaja dipertahankan (R5H34 K2 "persis Excel", K14a–c, K16) kini dibuang karena pemilik memutuskan
"Pedoman Cek UKP" (Perkap 3/2016, Perpol 11/2018 Pasal 16) menjadi acuan (K1, 2026-12-07). Yang mengubah kontrak atau kebiasaan:

- **K1b / T11** `tmtBerikutnya` = periode UKP (1 Jan / 1 Jul) **pada atau setelah** `max(MDP, MDDP)`, dibandingkan dengan
  tanggal utuh. `pilihTmt`/`bulatkanTmt` dihapus. Pergeseran terhadap R5H34: syarat terpenuhi 2 Jan–akhir Feb → 1 Jul
  (dulu 1 Jan), 2 Jul–31 Agu → 1 Jan tahun berikutnya (dulu 1 Jul). Tanggal lain sama.
- **K1a / R4 / R5** Satu daftar setara Sespimmen untuk AKBP dan KOMPOL (SESKO TNI/AD/AL/AU, PKN TK II, DIKLATPIM TK.II,
  SESPIMTI, LEMHANNAS, SUB SPESIALIS, dan S3 Dinas). Menghapus K14a.
- **K1c** MDDP IPDA ber-MDS dihitung biasa dari TMT pangkat terakhir. Menghapus K14c.
- **K2 / R1–R3 / R7** Cabang S2/S3 kini memeriksa status Dinas/Non Dinas dan akreditasi (kolom Master baru). Selama
  kosong, S2/S3 jatuh ke cabang Non Dikbang. Dikum `S3` tanpa status tidak lagi otomatis `s2_s3`.
- **R10** Enum `cabang` di `GET /ukp`: `dikum_s2` **dihapus**, diganti `s2_non_dinas` (KOMPOL → AKBP 24/9, AKP → KOMPOL
  15/7). `s2_s3` kini berarti "S2 Dinas / S3". Satu-satunya konsumen adalah frontend R5H34, dirilis bersama.
- **R8** `kurang[]` tetap berarti "tanggal tidak bisa dihitung". Kekurangan data pendidikan masuk field baru
  `kurangPendidikan[]` (menyimpang dari tabel endpoint `/fitur`).
- **T5 / T25 / T26** `verify/r5h34-sumda-animo-ukp.js` § 0 (9 kasus) diubah ke hasil pedoman. Bagian UKP
  `verify/r5h34-pembanding-excel.js` menjadi pembanding ber-sebab: gagal hanya bila ada selisih tanpa sebab yang dikenal.
  Bagian Animo tetap ketat.
- **R12 / T17** PATCH Master tetap badan penuh, tetapi **kunci baru R5H42 yang absen berarti nilai lama dipertahankan**
  (pengecualian sadar, supaya frontend lama yang ter-cache tidak menghapus isian baru).
- **T21 / R17** `laporan.js` mendapat tipe filter `periode` (`YYYY-01-01`/`YYYY-07-01`). Modul ekspor 18 → 20
  (`ukp-bintara`, `ukp-berkas`); hitungan di verify r5h32, r5h34, r5h39, r5h40 diubah.
- **K1d** Angka `/ukp`, `/ukp/rekap`, dan `totals.ukpTahunDepan` berubah saat deploy tanpa perubahan data. Rollback ke image
  sebelum R5H42 mengembalikan angka Excel.
- **R23** Cakupan Polri: personel ber-`jenis` NULL dianggap PNS bila ber-NIP (`POLRI_SQL`, sama dengan R5H40 R1). Dulu
  `jenis IS DISTINCT FROM 'PNS'` memasukkannya sebagai Polri. Angka RILL/UKP di `/ukp/rekap` bisa turun untuk data impor lama
  yang `jenis`-nya kosong (review S3).
- **Review S2 (pilihan a, 2026-12-08)** Checklist berkas yang sudah dibuka untuk suatu periode tetap tampil (daftar, CSV,
  dashboard) **dan** tetap boleh diubah lewat PUT walau personelnya kemudian bukan calon lagi, selama belum terarsip.
  `bukan_calon_ukp` hanya untuk personel yang bukan calon dan belum punya checklist periode itu.
- **Review S1** PUT berkas: butir tanpa kunci `catatan` mempertahankan catatan lama (pola R12), bukan mengosongkannya.
- **Risiko diterima (review S5)** Pemegang `personel.update` tanpa `personel.read` bisa membedakan 404 / `bukan_calon_ukp` /
  `invalid_input` pada PUT berkas, sehingga dapat menebak keberadaan, status calon, atau golongan personel dari UUID-nya.
  Diterima karena UUID tidak bisa ditebak, akun U-tanpa-R tidak ada di grant bawaan, dan pola galat ini sama dengan
  PATCH Master R5H27 yang juga hanya butuh U. Ditinjau ulang bila kelak ada visibilitas per baris.
- Nomor: migrasi **085** (084 = R5H41, 086 = R5H43), skenario **x21** (x20 = R5H41, x22 = R5H43), entri ini **C22**.

### C21 — R5H41: temuan dan penyimpangan dari rencana (aturan kontrak no. 3)

Rincian T1–T16 di `docs/R5H41-BINFUNG-DOKUMEN-HUKUM.md` § Rencana Implementasi 8. Yang mengubah kontrak atau kebiasaan:
- **R9/T4** Hak baca Dokumen Hukum diulang di WHERE setiap query baca (`permitPredikat` dengan `ANY($n::text[])` = read atau
  manage), tidak seperti Perkasatfung yang memeriksa hak lewat query terpisah. Perkasatfung disamakan di rilis terpisah.
- **R1/T2** Pemeriksa isi berkas `tipeDariIsi` Perkasatfung dipindah murni ke `berkas-aman.js` sebagai `tipeBerkasDariIsi`
  (satu sumber); rute dan SQL Perkasatfung tidak berubah.
- **T9** Riwayat 084 memakai FK RESTRICT (080 memakai CASCADE karena hapus fisik Konsep); di sini tidak ada hapus fisik.
- **T3/R7** `BODY_LIMITS.SUMDA` (32 KB) terlalu kecil untuk materi pokok 20.000 karakter UTF-8; konstanta baru 128 KB.
- Pemasangan rute berkas memakai injeksi dependensi (`pasangRuteLampiranDokumenHukum(router, {...})`; sejak R5H43 bernama `pasangRuteLampiranPeraturan` di `peraturan-lampiran.js`, lihat C23), bukan impor melingkar
  seperti `perkasatfung-lampiran.js`. Tanpa beda perilaku.
- Nomor: migrasi **084**, skenario **x20**, entri ini **C21** (C20 = R5H40, R5H42 memakai 085/x21/C22).

### C20 — R5H40: temuan yang menggeser rancangan (dicatat sebelum kode, aturan kontrak no. 3)

Rincian T4–T15 di `docs/R5H40-SUMDA-SATYALANCANA.md` § Rencana Implementasi 0. Yang mengubah kontrak atau kebiasaan:
- **T10** `laporan/capabilities.modul` bertambah dua kunci (`satyalancana`, `satyalancana-calon`; 16 → 18) dan `hakModul`
  mengenal `subbagsumda.sl.read`. Hitungan 16 di verify r5h32, r5h34, dan r5h39 diubah menjadi 18.
- **T9/R2** Tanggal memenuhi syarat dihitung di SQL (`dasar + make_interval(years => N)`; 29 Feb → 28 Feb), bukan dengan
  `tambahTahun` JS yang bisa menghasilkan tanggal yang tidak ada.
- **T12/R6** Kolom `Keterangan` register ikut CSV: pengecualian sadar atas R5H32 K41, mengikuti preseden R5H39 R7 (≤ 200
  karakter sebaris, dinetralkan).
- **R1** Personel ber-`jenis` NULL: Polri bila tidak ber-NIP (fallback sama dengan KGB).
- **R9/T13** Kolom `sl_N` Master tetap bisa dikosongkan lewat formulir/impor; Calon tetap tersaring oleh register aktif dan
  Rekap menampilkan selisihnya (`registerTanpaMaster`).
- Nomor: migrasi **083**, skenario **x19**, entri ini **C20**.

### C19 — R5H39: temuan yang menggeser rancangan (dicatat sebelum kode, aturan kontrak no. 3)

Rincian T5–T22 di `docs/R5H39-SUMDA-KGB.md` § Rencana Implementasi 0. Yang mengubah kontrak atau kebiasaan:
- **T5** Tidak ada `/subbagsumda/capabilities` bersama → `GET /kgb/capabilities` sendiri; `laporan/capabilities.modul`
  bertambah dua kunci (`kgb`, `kgb-jadwal`) dan `hakModul` Laporan mengenal `subbagsumda.kgb.read` (T6).
- **T7/R7** Kolom `Keterangan` register (kode pendek `NKRI 4`) ikut CSV — **pengecualian sadar** atas aturan R5H32 K41
  "tanpa teks bebas di CSV"; dibatasi 100 karakter sebaris dan dinetralkan seperti sel lain.
- **T8/R11** Nomor bersama R5H38: migrasi **081** (079 dicadangkan R5H15, 080 = R5H38), skenario keamanan **x18**
  (x17 = R5H38), entri ini **C19** (C18 = R5H38). MANIFEST disusun ulang saat 079/080 masuk (runner tidak menuntut nomor
  tanpa celah, T21).
- **T17** Jenis `KGB` dipakai sebagai jenis "generik" di verify r5h28 dan skenario x3: setelah K4 keduanya memakai jenis
  terbuka, dan pengajuan KGB lama untuk uji transisi dibuat lewat SQL.
- **T20/R2** Status Jadwal kelima `tercatat`: KGB sudah ada di register tetapi Master belum dimajukan — tanpa ini baris itu
  terhitung "Terlewat" palsu.
- **R6** Impor Master Personel (R5H33) ikut menormalkan `kgb` (`8 TAHUN` → `8`, varian `SUDAH MAKSIMAL` → kanonik); nilai
  lain → galat baris baru `kgb_tidak_sah`, kecuali sama dengan nilai yang tersimpan.

### C18 — R5H38: temuan dan penyimpangan dari rencana (aturan kontrak no. 3)

C17 dibiarkan untuk R5H37 (branch lain); periksa saat merge.

- **Celah nomor migrasi**: MANIFEST di branch ini `…077, 080` (078 = R5H37, 079 dipesan R5H15). Runner hanya menuntut
  kesamaan dengan MANIFEST (T1), jadi sah; saat R5H37 merge 078 disisipkan.
- **D2 (pemilik)**: pengesah lewat permission ketiga `…sahkan`, bukan kode role. Grant: op/staf read+manage, Kasubbag
  read+manage+sahkan, Kabag read (op/staf juga diberi read, mengikuti pola 076 — T12 rencana).
- **T2** `HttpError` Binfung = kelas Sumda (diekspor ulang), karena `lampiran.js` melempar kelas itu dan `makeHandle` memakai
  `instanceof`. **T4** `bacaPdf` kini juga mengembalikan `fields` (aditif; pemanggil Sumda tidak berubah); duplikat field
  multipart tidak terdeteksi (`readSingleFile` menyimpan nilai pertama).
- **Nama berkas berpath** (`../../etc/a.pdf`) diterima sebagai nama dasar `a.pdf`: busboy membuang path (preservePath=false).
  Dicatat di x17, bukan ditolak.
- **Tipe parameter** (ditemukan x17): satu parameter `$n` yang dipakai sebagai kolom `uuid` dan dibandingkan sebagai `text` di
  predikat izin membuat Postgres gagal (503). Predikat izin di WHERE sahkan memakai parameter teks tersendiri.
- **PATCH identitas** menolak 409 bila UPDATE (`WHERE status<>'sah'`) tidak mengenai baris — lapisan kedua yang ditemukan uji
  mutasi (d); tanpa itu riwayat/audit tertulis untuk perubahan yang tidak terjadi.
- **Batas tahapan 200** dihitung termasuk yang ditarik, kode `batas_tahapan` (tambahan atas dokumen rilis).
- **Batas lampiran total per tahapan** termasuk yang ditarik, di samping batas aktif; kode tetap `batas_lampiran` (review
  R5H38 D1: lampiran tidak pernah dihapus, jadi tanpa batas total siklus unggah-tarik menumbuhkan disk tanpa batas).
  **10 aktif / 30 total** (K20 sempat 50/100; pemilik mengembalikan ke 10 aktif saat review S4).
- **`subject_id` audit dinormalkan huruf kecil** (review D2): `idParam` Sumda menerima UUID huruf besar apa adanya;
  Binfung menormalkan di `audit()` sendiri, `idParam` Sumda tidak diubah.
- **Jenis lampiran Rapat Pembahasan (K15–K20, migrasi 082, bukan edit 080):** 080 sudah di-commit dan diterapkan di DB dev.
  082 hanya ADD COLUMN ber-DEFAULT (`jenis` 'umum', `tipe` 'pdf') + pelebaran CHECK ukuran 5 → 10 MB (pola 027). CHECK
  memakai regex tanpa koma agar setiap klausa tetap ADD COLUMN bagi penjaga. Pembaca berkas sendiri di modul Binfung
  (`bacaBerkas`, pola `directives/tindak-lanjut.js`), bukan `bacaPdf` Sumda; `bacaPdf` tidak lagi dipanggil Binfung.
  Unduhan tetap octet-stream + attachment untuk semua tipe; pratinjau hanya PDF. Batas tetap 10 aktif / 30 total (S4).
- **Review K15–K20 (2026-12-06):**
  - **S1 bom dekompresi PDF:** `PDFDocument.load` (pdf-lib) mendekode setiap stream `/Type/ObjStm` dan `/Type/XRef` dengan
    semua filter tanpa batas keluaran; PDF 1,5 MB menaikkan RSS ke ±2,5 GB (diukur), 10 MB cukup untuk OOM seluruh
    `/api/*`. Batas memori worker_threads tidak menolong (ArrayBuffer di luar heap). Perbaikan: `subbagbinfung/berkas-aman.js`
    mengurai kamus objek dan mendekompresi ObjStm/XRef sendiri dengan batas (32 MB/stream, 64 MB total) **sebelum** pdf-lib;
    filter selain satu FlateDecode ditolak. PDF ber-ObjStm wajar (pdf-lib `useObjectStreams`, Word, scanner) tetap diterima.
  - **S2 konten aktif Office:** semula hanya nama `vbaProject.bin` yang ditolak. `officeAman` menolak VBA berganti nama,
    ActiveX, OLE, lembar makro, tautan eksternal, customUI, entri program, `[Content_Types].xml` bermakro, template jarak
    jauh, dan relasi External selain hyperlink. `readZip` myinterest diekspor untuk itu (tambahan, perilaku tetap).
  - **S3:** batas lampiran/versi diputus di pra-cek sebelum body 10 MB dibaca dan objek disimpan; tetap diulang di bawah kunci.
  - **S4 (keputusan pemilik):** tidak ada kuota penyimpanan terpisah; batas lampiran aktif per tahapan dikembalikan ke
    **10** (total 30 termasuk yang ditarik). Plafon teoretis per tahapan 30 × 20 versi × 10 MB.
  - **Diketahui di modul lain, TIDAK diubah di rilis ini** (milik helper/modul bersama, perlu rilis sendiri):
    `bacaPdf` Sumda (`subbagsumda/lampiran.js`, ≤ 5 MB) dan `unitwork/pdf-sign.js` memanggil `PDFDocument.load` tanpa
    pra-periksa yang sama (S1); `directives/tindak-lanjut.js` hanya menolak nama `vbaProject.bin` (S2).
- **Diketahui, tidak diubah (review D3, D5):** field multipart bernama properti prototipe (`constructor`, `toString`)
  tidak masuk `fields` (`multipart.js` memakai `in`) sehingga lolos pemeriksaan strict tanpa dampak data; field asing
  baru ditolak 400 setelah berkas dibaca dan disegel (hasil benar, hanya boros proses ≤ 10 MB sejak K20). D3 milik helper
  bersama `multipart.js`; sejak K15 Binfung memakai pembaca sendiri (`bacaBerkas`), bukan `bacaPdf` Sumda.
- **x17 mode s3** memakai bucket sendiri `sdl-sec-r5h38`; uji "tanpa GET objek" dengan klien penghitung (pola x12) tidak
  diulang — penyaringan SQL sebelum objek dibuktikan lewat 404/403 sebelum `bukaPdfDari`, dan x12 menjaga polanya.

### C17 — R5H37: temuan yang menggeser rancangan (dicatat sebelum kode, aturan kontrak no. 3)

- **T1** Rancangan menyebut "POST image lama melanggar CHECK" setelah 078. Keliru: POST lama mengisi `nrp` dan membiarkan
  `nip` NULL, jadi CHECK terpenuhi. Risiko nyata image R5H34 di atas skema 078: PNS tampil `nrp: null`, PATCH PNS 400,
  dan **impor lama menduplikasi personel PNS secara senyap** (pencarian hanya lewat `nrp`). Strategi: maju-perbaiki,
  dengan `BALIK_078` (`src/migrations/balik-078.js`) sebagai jalan darurat yang diuji.
- **T2** Trap `rollback()` di `scripts/deploy.sh` memasang image `:prev` tanpa mengembalikan DB. Untuk migrasi yang tidak
  kompatibel mundur, ini menghasilkan keadaan T1. Perbaikan generik `deploy.sh` = backlog; R5H37 memakai runbook.
- **T3** Penjaga memecah klausa `ALTER TABLE` per koma → CHECK "tepat satu nomor" ditulis `(nrp IS NULL) <> (nip IS NULL)`,
  bukan `num_nonnulls(nrp, nip) = 1`. Ketiga pernyataan yang mengubah tabel lama lewat `R5H37_NOMOR_STATEMENTS`.
- **T4** NIP 18 digit di sel **angka** Excel sudah kehilangan presisi sebelum dibaca (batas 15 digit). Sel angka lebih dari
  15 digit menjadi galat baris dengan petunjuk "format sel sebagai teks", bukan dibulatkan diam-diam.
- **T5** `ISIAN_WAJIB` impor mewajibkan kolom yang dipetakan ke `nrp`; berkas yang hanya punya kolom `NIP` butuh aturan
  baru: wajib salah satu dari `NRP`, `NIP`, `NRP/NIP`.

### C16 — R5H34: temuan dan keanehan rumus yang dipertahankan (aturan kontrak no. 3)

- **Temuan T1–T17** (rinciannya di dokumen rilis § Rencana Implementasi 0): `cariJudul` diberi parameter tanpa mengubah
  perilaku R5H33 (T1/K27); riwayat dikum dibaca per indeks kolom karena kolomnya tidak berjudul (T3); ekspor tetap CSV
  lewat route R5H32 dengan hook `ambil()` (T4/K25/K26), sehingga uji eksak R5H32 berubah 10 → 14 modul (T5); FK hanya
  `ON DELETE RESTRICT` (T6); kode pangkat `KOMBES` (T7); `DATE` Excel **melimpah** (29 Feb + n → 1 Mar), berbeda dari
  `pensiunDariLahir` yang menjepit (T8/K38); tahun berjalan dari `HARI_INI` WIB (T12); baris galat di mode ganti utuh
  menjadi **tertahan**, bukan terhapus (T15/K29).
- **Keanehan rumus Excel yang sengaja dipertahankan (K2 "persis Excel", K14 a–g)** dan ditanyakan ke pengguna:
  (a) syarat SESPIM AKBP memakai `SESKO AD`, KOMPOL memakai `SESKO TNI`; (b) pembulatan Jan–Feb → 1 Januari tahun yang
  sama (bisa lebih awal dari syarat); (c) MDDP IPDA ber-MDS memakai hari dari TMT pangkat terakhir; (d) animo BRIPKA
  (SMA +1, D3/S1/S2 langsung) dan AIPDA/AIPTU (seluruhnya di kolom pertama) berbeda pola dari BRIGPOL; (e) PENSIUN rekap
  dihitung tiap tahun (Excel hanya mengisi tahun genap manual); (f) AKP cabang S2/S3 dan PTIK sama-sama 13/5;
  (g) rumus baris rekap ± = ± sebelumnya + UKP − PENSIUN (**K17, "pakai usulan dulu", menunggu konfirmasi pengguna**).
- **Pembanding Excel (K37) lulus 2026-12-04:** DATA UKP 486/486 baris, rekap UKP 20/20 sel, animo 4 pangkat × 8 tahun
  sama dengan cache rumus berkas dummy.
- **Menyimpang dari rencana:** batas riwayat dikum 8 → **16** (K45, pemilik 2026-12-04): berkas asli memuat dua baris
  dengan 9 jenjang; dengan batas 8 keduanya galat dan rekap BRIGPOL selisih 1 dari Excel. BRIPKA D3/S1/S2 dihitung
  dengan n = 0 (tahun TMT + 1, atau tahun TMT bila 1 Januari) sesuai teks rumus, bukan label "langsung".
- **Hasil /review 2026-12-05 yang diperbaiki di branch yang sama:**
  - **D1** pratinjau impor (Animo **dan** Master Personel R5H33) memperlihatkan data tersimpan (nilai lama, daftar hilang,
    `belumDiMaster`), padahal hanya menuntut C+U; `PERMIT_SQL` tidak menurunkan R. Kini kedua POST `/impor` menuntut R
    juga (sebelum body), dan `canImport`/`canImportAnimo` = R∧C∧U. Role produksi selalu memuat R, jadi tidak ada akun
    yang kehilangan akses. Diuji x14.
  - **D2** `harap` impor Animo hanya mengikat jumlah; kini ditambah `jejak` (16 hex SHA-256 `id:version` baris yang akan
    dihapus/diubah) sehingga penghapusan selalu sama dengan daftar yang tampil di pratinjau. Diuji verify R5H34 §3.

### C15 — R5H36: penyimpangan dari rencana dan temuan (aturan kontrak no. 3)

- **Mockup menang atas rencana** (arahan pemilik 2026-12-04, "gas dibuat sesuai dengan mockupnya"): referensi REN wajib;
  filter bulan memakai tanggal mulai; "perlu perhatian" = Tertunda atau lewat target, terpisah dari "mendekati";
  ekspor CSV `/pengadaan/ekspor.csv` untuk semua pemegang read; catatan progres menggantikan catatan paket; tidak ada
  irisan "buka kembali" Kasubbag (K8) — paket Selesai diaktifkan lagi lewat `/progres`, tanggal serah terima dikosongkan.
- **Selesai hanya lewat `/serah-terima`** (mockup juga mengizinkan lewat form progres bila serah terima pernah dicatat);
  setelah dibuka kembali serah terima harus dicatat ulang. BAST ber-PDF wajib (keputusan pemilik, lebih ketat dari mockup).
- **T1** `bacaPdf` membuang field multipart → dokumen dua langkah (metadata JSON, lalu PDF); `lampiran.js` tidak diubah.
- **T2** Pola Sumda diikuti: status dicek di luar transaksi lalu diulang `FOR UPDATE` di dalam.
- **T4** Berkas dokumen opsional → `payload_check` tiga keadaan (bukan CHECK 074 apa adanya).
- **T7** (dikoreksi) Laporan Sumda R5H32 **tidak** diubah: `hakModul`/`MODUL` tetap; rekap Pengadaan punya halaman sendiri.
- **T12** Tanpa penguncian: hapus dokumen hanya diblokir saat paket Selesai; tambah dokumen tetap boleh.
- **T14** Router frontend: id rekaman lewat `?id=`, tab sebagai segmen ke-3 (`/subbagsumda/pengadaan/paket/status-Tertunda`).
- **Review keamanan W1** (2026-12-04): regex pembaca XLSX (`xlsx-baca.js`, juga `myinterest-xlsx.js` yang sudah di produksi)
  kuadratik pada tag tanpa penutup — ~16 KB terkompres membekukan event loop. Diganti pemindai linear
  `src/http/xml-pindai.js`; output identik pada 62 sheet berkas Excel nyata; dijaga `test/xml-pindai.test.js` dan x13.

### C14 — R5H33: temuan yang menggeser rancangan (dicatat sebelum kode, aturan kontrak no. 3)

- **T1** `'Tidak aktif'` (11 karakter) tidak muat di `status VARCHAR(10)` (068) → kolom diperlebar ke 12 lewat pernyataan
  yang ditinjau di `src/migrations/safety.js` (`R5H33_STATUS_STATEMENTS`).
- **T2/T3** `src/http/xlsx.js` hanya **penulis**; pembaca myinterest (`subbagren/myinterest-xlsx.js`) hanya membaca sheet
  pertama, tidak mengenal tanggal Excel/`date1904`, batas 2 MB → pembaca baru `src/http/xlsx-baca.js`.
- **T4** Pembaca myinterest tidak menangkap `<si/>` (indeks shared string bisa bergeser). **Tidak diperbaiki** di R5H33
  (myinterest tidak disentuh); pembaca baru menanganinya.
- **T5** Penjaga memecah klausa `ALTER TABLE` per koma → CHECK kolom baru 075 memakai regex/`BETWEEN`, bukan `IN (…)`.
- **T7** (dikoreksi) Berkas sumber impor `DATABASE KGB, SL, UKP` berukuran 550 KB; batas 5 MB (K7) tetap.
- **T8** Sheet sumber tidak punya tanggal pensiun → personel hasil impor berstatus "perlu dilengkapi" (K31).

### C13 — R6C: yang sengaja TIDAK diseragamkan

- **Kode integritas per tabel dipertahankan**, bukan disatukan: `attachment_integrity_failure` (surat masuk, disposisi),
  `integrity_mismatch` (unit-work, hasil TTD), `deny(503)` → `unavailable` (lampiran arahan), `evidence_integrity_failure`
  (tabel tersegel). Verifikasi dan review bukti **anggaran** tetap menjawab **409** `evidence_integrity_failure`
  untuk objek rusak, sedangkan modul lain 503 — kontrak lama, tidak diubah R6C.
- **Saat RustFS mati, 503 `file_storage_unavailable` dapat mendahului 409** yang diperiksa di dalam transaksi
  (`attachment_limit`, `batas_lampiran`, `outgoing_locked`, `document_changed`, dst.), karena isi disimpan SEBELUM
  transaksi (K8). Otorisasi tetap diperiksa lebih dulu. Saat RustFS hidup urutannya sama dengan sebelum R6C.
- **`dari-urmin` dapat menjawab 409 `version_conflict`** (kode yang sudah ada di modul persuratan) bila naskah sumber
  berubah di antara persiapan berkas dan transaksi (review W2: I/O object storage dipindah keluar transaksi).
  Pada praktiknya tidak terjadi (naskah terkunci setelah surat disetujui). Hal yang sama berlaku untuk
  `ttd-setujui`, review realisasi Subbagren, dan pengesahan dokumen bila isi berkas diganti di sela itu.
- **Efek R5H9 pada pembaca arsip** (bukan R6C, dicatat karena muncul di /verifikasi R6C): sejak pengarsipan disposisi
  dihentikan (2026-11-11), Ka. Urmin/pembaca arsip tidak bisa lagi membaca bukti tindak lanjut disposisi yang
  disetujui setelahnya (`verify/r5h5-flow.js` §5). **Menunggu keputusan pemilik**
  (`docs/CATATAN-SESI-2026-11-11.md` §9).

### C12 — `nomorSurat` berhenti menjadi isian pemanggil

Sebelum R5G13, `fields.nomorSurat` adalah teks bebas yang diketik petugas
("Nomor Surat (jika sudah resmi)"). Sejak R5G13 ia **dirakit backend** saat draf
dibuat, dan apa pun yang dikirim pemanggil **ditimpa**.

Endpoint 44 karena itu menuntut empat field yang sebelumnya opsional, masing-
masing dengan kode errornya sendiri: `derajat_required`,
`jenis_surat_required`, `kode_arsip_required`, `unit_nomor_required`. Pemanggil
lama yang hanya mengirim `tujuan` dan `perihal` kini mendapat 400.

Dua hal yang perlu diingat:

- **Deretnya tidak dijamin rapat.** Nomor diberikan saat draf dibuat atas
  keputusan pemilik sistem, jadi draf yang dibatalkan meninggalkan lubang.
  Mengisi ulang lubang itu akan merusak sifat sekali-pakai nomor surat dinas.
- **Surat keluar lama tidak bernomor sistem.** Baris yang sudah ada sebelum
  R5G13 tetap memegang apa pun yang dulu diketik, termasuk kosong. Tidak ada
  backfill — nomor yang dirakit hari ini untuk surat tahun lalu akan salah
  bulan dan salah urutan.

### C3 — satu-satunya perubahan yang mengubah hasil BAWAAN

C1 dan C2 aditif: pemanggil lama melihat persis apa yang dulu ia lihat. C3 tidak.
`GET /urmin/dispositions` tanpa query param kini membalas `window=active`, yaitu
hanya surat bertanggal dalam ±30 hari. Pemanggil lama yang tidak diubah akan
melihat **lebih sedikit** baris daripada sebelumnya.

Itu memang yang diminta, tapi perlu tercatat terang karena beda sifatnya:

- **Tidak ada baris yang menjadi tak terjangkau.** `window=all` memulihkan
  perilaku lama persis, dan `window=archive` adalah komplemen dari `active`.
  Sebuah disposisi selalu berada di salah satu dari dua tampilan itu.
- **Tidak ada paginasi di server, dan itu keputusan sadar.** B5 membuat endpoint
  ini menyaring izin SESUDAH `LIMIT`, jadi `?page`/`?size` akan menghasilkan
  halaman yang jumlah barisnya berubah-ubah. Pilihan 5/10/50/100 karena itu
  dikerjakan frontend atas data yang sudah tersaring. Kalau B5 kelak diperbaiki,
  paginasi server menjadi mungkin — sampai saat itu, jangan.
- **Mengarsipkan tidak memindahkan disposisi.** Ia menambah entri di
  `sdl_urmin_registry` (kind `arsip`) berikut `sdl_unit_work_records`
  pasangannya; baris disposisinya tidak disentuh sama sekali. Jadi "masuk ke
  Arsip" di sini berarti *tercatat juga di register arsip*, bukan *pindah ke sana*.
- **Idempotensinya bersandar pada `ref_code` yang deterministik**, bukan pada
  kolom penanda. `UNIQUE(kind, lower(ref_code))` yang sudah ada di migrasi 023
  menolak percobaan kedua. Karena itu R5G3 **tidak butuh migrasi sama sekali**.

### C2 — kenapa tautannya ditambahkan

Migrasi 031 sengaja membuat `sdl_leadership_directives` *"independent from
Urmin"*. Akibatnya tidak ada satu pun kolom yang bisa menjawab **"surat ini
sudah diarahkan atau belum"**.

Selama arahan dan disposisi adalah dua jalur terpisah, itu tidak terasa. Ia
mulai merusak begitu Arahan Pimpinan menggantikan penerusan distribusi sebagai
cara Kabagrenmin menjawab surat: antrean surat masuk akan menampilkan surat yang
sudah dijawab dan surat yang dibuka lalu ditinggalkan **dengan status yang persis
sama**, yaitu "Menunggu Disposisi Kabagrenmin" selamanya — karena `route_status`
tidak pernah berubah setelah intake dan hanya penerusan distribusi yang
menggesernya.

Alternatif yang ditolak: membalik status saat surat **dibuka** (`GET`). GET tidak
wajib CSRF di `AuthorizeOperational`, sehingga prefetch browser atau sekadar
mengintip daftar sudah cukup untuk menggeser status, dan tidak ada kolom untuk
menyimpannya. Yang dipakai sebagai pemicu "dibaca" adalah
`POST /distributions/{id}/receive` (endpoint 112) — aksi eksplisit, ber-CSRF,
dan sudah menulis `received_at` berikut baris event.

Dua hal yang **tidak** ikut berubah, dan sebaiknya tetap begitu:

- **Gerbang otorisasi tidak tersentuh.** `distributionAllowed` membaca kolom
  mentah `route_status`, bukan `workflowStatus` yang diturunkan. Menambah nilai
  turunan karena itu tidak bisa menggeser siapa boleh apa.
- **Jalur distribusi lama tetap hidup penuh.** `dispatched` →
  `in_progress` → `awaiting_review` tidak dihapus; surat warisan R3B tanpa baris
  intake juga sengaja **tidak** bisa ditautkan ke arahan.

---

## Cara menambah entri

Saat porting, kalau menemukan sesuatu yang terasa salah di Go:

1. Replikasikan apa adanya di Express.
2. Tambahkan baris di tabel **Backlog**, sebutkan lokasi di source Go.
3. Lanjut. Jangan perbaiki sekarang.

Kalau Express **tidak bisa** meniru Go (perbedaan platform, bukan perbedaan pendapat):

1. Tambahkan baris di tabel **Deviasi sadar** dengan alasannya.
2. Pastikan golden file untuk endpoint itu diberi anotasi, supaya ketidakcocokan
   tidak terbaca sebagai kegagalan.
