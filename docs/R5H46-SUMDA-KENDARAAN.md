# R5H46 — Subbagsumda: Kendaraan Dinas (ruang kerja Logistik)

Status: **`/verifikasi`, uji browser, dan `/review` selesai (2026-12-09); siap PR.** Review tanpa Wajib; D1/C2/D2 diperbaiki. K1–K4 diputuskan pemilik 2026-12-08; K5–K23
disetujui ("oke kerjakan /rencana"); R1–R20 disetujui sesuai rekomendasi ("oke setuju sesuai rekomendasi"). Branch
`feat/r5h46-sumda-kendaraan`, belum di-push. Suite keamanan Express **44/44** (x25 baru); uji mutasi x25 3/3 merah sesuai
harapan. DB dev pada 089 (izin pemilik). Verify r5h46 **108/108**; regresi r5h31/32/34/37/39/40/42/r6c lulus; uji mutasi verify 4/4.
Frontend selesai (`npm run build` lulus), belum diuji di browser.
Terbuka: arti RANJEN dan pajak/STNK plat dinas (lihat § Menyimpang dari rencana).

Khusus Express (satu-satunya backend sejak R6A). Nomor yang dipesan:
- migrasi **089** (079 dicadangkan R5H15; **087 = R5H44 rujukan Perkasatfung, 088 = R5H45 Perkap + SOP**, keduanya belum
  di-merge);
- skenario keamanan **x25** (x23 = R5H44, x24 = R5H45);
- DEVIATIONS **C26** (C23–C25 dipakai di branch R5H44/R5H45).

Nomor migrasi dan skenario disesuaikan saat `/rencana` atau `/implementasi` kalau urutan merge berubah.

Branch: `feat/r5h46-sumda-kendaraan` dari `main` (21cc9c3).

Sumber (folder `panduan/logistik/`, tidak di-commit):
- `DATA R4.FIX.xlsx`: sheet `Sheet1`, 5 kendaraan roda empat, judul dua baris dengan sel gabungan.
- `DATA ALMATSUS & ALSINTOR.xlsx` sheet `ABSEN`: daftar subsatker (DIT INTEL, DIT TINDAK, …, satgaswil ACEH, …), hanya
  sebagai rujukan nama subsatker.
- Berkas senpi (`REKAP SENJATA …`, `DATA AREX fix`, `REKAP PENGAJUAN SENPI`) **bukan** bagian rilis ini (§ Di luar cakupan).

## Kebutuhan (kata pemilik)

- "kamu bisakah cek untuk yang di folder logistik di panduan, itu untuk yang senpi itu ada aplikasinya nah nanti kita
  cukup baca dari database di aplikasi itu, cuma belum asassment aja, terus aku ingin membuat untuk menu yang kendaraan,
  gimana menurut kamu?" (2026-12-08)
- "logistik itu di subbagsumda yang menu logistik itu, selebihnya aku oke sih" (2026-12-08). Usulan yang disetujui:
  modul sendiri (tidak menumpang Inventaris & BMN R5H31), R2 + R4, identitas Kode Barang + NUP, pemegang ditautkan ke
  personel lewat NRP dengan teks bebas untuk pemegang luar satker, riwayat serah terima, kondisi B/RR/RB, rekap per
  subsatker/jenis/kondisi, impor Excel format `DATA R4`.
- Jawaban pertanyaan `/fitur` (2026-12-08): K1–K4 di bawah.

## Kondisi sekarang (hasil membaca data dan kode)

| # | Temuan | Dampak |
|---|---|---|
| T1 | Ruang kerja **Logistik** sudah ada (R5H35, `SumdaRuangR5H35.tsx`): menu `inventaris`, `arsip`, `laporan`. Dashboard-nya hanya membaca endpoint `/aset` | Menu baru **Kendaraan** di grup MENU UTAMA, setelah Inventaris; kartu dashboard aditif |
| T2 | `sdl_sumda_aset` (072) punya kategori `Kendaraan`, tetapi tanpa nopol, no. mesin/rangka, CC, BBM, riwayat pemegang | Modul sendiri (keputusan pemilik). Nasib aset berkategori Kendaraan: K19 |
| T3 | `DATA R4` **tidak punya kolom Kode Barang/NUP maupun NRP**. Pemegang ditulis sebagai teks berawalan pangkat ("BJP SENTOT PRASETYO", "IJP …, S.I.K.") | Kode Barang + NUP boleh kosong saat impor (K7); kunci pencocokan impor = nomor rangka (K14); pemegang hasil impor berupa teks dan ditautkan ke personel secara manual (K10) |
| T4 | Kondisi dan BBM ditandai `X` pada kolom terpisah: `KEADAAN` → `BB`/`RR`/`RB`; `RANJEN` → `PERTAMAX`/`SOLAR` | Impor membaca tanda `X` (K14). Arti singkatan **RANJEN** perlu dipastikan pemilik (diduga "ranmor jenis BBM"); label UI: "Jenis BBM" |
| T5 | `SUBSATKER` berisi teks campuran: "DIT INTEL / LUAR SATKER", "EX KADENSUS 88 AT / LUAR SATKER", "LUAR SATKER" | Subsatker = teks bebas yang dinormalkan huruf besar + saran dari nilai yang sudah ada (K9); penanda **Luar Satker** dipisah (K9) |
| T6 | `NO. POL. DINAS` berformat "1 - 16", "1001-16" | Nopol disimpan apa adanya setelah spasi dirapikan; unik tanpa peka spasi/huruf di antara kendaraan yang belum Dihapus (K7) |
| T7 | `sdl_sumda_personel` punya `nrp`/`nip` (R5H37) dan `unit_kerja`/`bagian` | Pemegang personel dipilih dari Master; NRP diambil dari Master, tidak disalin (K10) |
| T8 | Pola yang dipakai ulang: maker-checker penghapusan dan riwayat pemeliharaan append-only + koreksi (R5H31 `aset.js`), impor pratinjau/simpan bersidik (R5H33 `personel-impor.js`), lampiran PDF tersegel `SDL1`, `PERMIT_SQL` (`umum.js`) | Tidak ada pola baru, kecuali pengingat dua tanggal (K12) |

## Keputusan

| # | Hal | Keputusan | Sumber |
|---|---|---|---|
| K1 | Hak akses | **Pola Inventaris**: operator, staf, dan Kasubbagsumda mencatat/mengubah; Kabagrenmin hanya membaca | Pemilik 2026-12-08 |
| K2 | Persetujuan | **Serah terima pemegang** langsung dicatat petugas, **wajib lampiran BA serah terima PDF**, tercatat di riwayat. **Penghapusan** diusulkan petugas lalu diputus Kasubbagsumda (bukan pengusul), wajib lampiran SK/BA, seperti Inventaris | Pemilik 2026-12-08 |
| K3 | Fitur tambahan | Ketiganya masuk rilis ini: **pengingat pajak/STNK**, **catatan servis**, **jadwal servis berikutnya** | Pemilik 2026-12-08 |
| K4 | Data sensitif | **Tidak ada pembatasan per kendaraan**: semua kendaraan dinas berstatus biasa; pembaca menu melihat semua kolom termasuk no. mesin/rangka dan pemegang. Kendaraan berplat samaran tidak dibahas | Pemilik 2026-12-08 |
| K5 | Letak | Ruang kerja **Logistik** Subbagsumda; menu **Kendaraan** (ikon `truck`) di MENU UTAMA setelah Inventaris; route `/subbagsumda/logistik/kendaraan` | Pemilik + usulan |
| K6 | Golongan | `R2` (roda dua) dan `R4` (roda empat); **R6 dan alat berat tidak** (bisa ditambah dengan migrasi baru) | Pemilik (R2+R4) + usulan |
| K7 | Identitas | **Nomor rangka wajib** dan unik (tanpa peka huruf/spasi) di antara kendaraan yang belum Dihapus. **Kode Barang (10 digit SIMAN) + NUP** opsional, unik sebagai pasangan bila keduanya diisi. **Nopol dinas** opsional, unik bila diisi. Daftar menandai kendaraan yang belum punya Kode Barang/NUP | Usulan (T3) |
| K8 | Field | `golongan`, `jenis` (teks huruf besar, mis. SEDAN, JEEP HDTP, MINI BUS, SEPEDA MOTOR; saran dari nilai yang ada), `merekTipe`, `nopolDinas`, `nomorMesin`, `nomorRangka`, `tahun` (1950–2100), `cc` (1–20.000), `kondisi`, `bbm`, `kodeBarang`, `nup`, `subsatker`, `luarSatker`, `tanggalPajak`, `tanggalStnk`, `jadwalServis`, `catatan` | Usulan |
| K9 | Subsatker | Teks bebas (≤ 120), dirapikan ke huruf besar, dengan saran dari nilai yang sudah ada dan daftar `ABSEN`. **`luarSatker` boolean** terpisah untuk kendaraan yang dipegang di luar Densus (impor: teks memuat "LUAR SATKER" → `true`, sisa teksnya menjadi subsatker). Tabel referensi subsatker **di luar cakupan** | Usulan (T5) |
| K10 | Pemegang | `pemegangPersonelId` (Master Personel, Aktif) **atau** `pemegangTeks` (≤ 200, untuk luar satker/belum ada di Master) + `pemegangJabatan` (teks). Tidak keduanya (CHECK). Nama, pangkat, dan NRP diambil dari Master saat dibaca, tidak disalin | Pemilik + usulan |
| K11 | Serah terima | Aksi khusus, **bukan** PATCH biasa: tanggal, pemegang baru (K10), jabatan, subsatker baru, catatan, **wajib 1 PDF BA** (multipart). Menambah entri `sdl_sumda_kendaraan_pemegang` dan memperbarui pemegang kendaraan dalam satu transaksi. Entri tidak bisa diubah/dihapus; salah catat → entri koreksi berlampiran BA koreksi. PATCH kendaraan **menolak** perubahan pemegang (409 `pakai_serah_terima`) | Pemilik (K2) + usulan |
| K12 | Pajak/STNK | Dua tanggal opsional: **pajak tahunan** dan **STNK 5 tahunan**. Tahap per tanggal (WIB): **H-30** (1–30 hari), **Jatuh tempo** (hari ini/terlewat). Tanggal diperbarui lewat PATCH (catatan bayar/biaya di luar cakupan). Kendaraan Dihapus/Usulan Penghapusan tidak masuk. Catatan: kendaraan berplat dinas Polri bisa tidak berpajak; kolom kosong tidak memicu tanda | Pemilik (K3) + usulan |
| K13 | Servis | Entri per kendaraan: tanggal, jenis (`RUTIN`, `PERBAIKAN`, `PEMERIKSAAN`), uraian, bengkel/pelaksana (teks), km (opsional), kondisi sesudahnya, jadwal servis berikutnya. Menyimpan entri memperbarui `kondisi` dan `jadwalServis` kendaraan dalam satu transaksi. Append-only + koreksi (pola K19 R5H31). Tahap jadwal: **H-14**/**Jatuh tempo** seperti aset. **Biaya servis di luar cakupan** | Pemilik (K3) + usulan |
| K14 | Impor Excel | Format `DATA R4` (judul 2 baris, tanda `X`), pratinjau → simpan bersidik + `harap` (pola R5H33 K38). Golongan dipilih sekali per berkas (`?golongan=R2\|R4`) karena tidak ada kolomnya. **Kunci cocok = nomor rangka**. Baru → dibuat (pemegang = `PEMEGANG SEKARANG` sebagai teks; `PEMEGANG LAMA` dicatat sebagai entri riwayat pertama bertanda `impor`, tanpa BA). Sudah ada → field data diperbarui, **pemegang tidak pernah diubah impor**: beda pemegang dilaporkan sebagai peringatan "catat lewat serah terima". Baris tanpa nomor rangka → galat. Kolom opsional tambahan dikenali bila ada: `KODE BARANG`, `NUP`, `NRP PEMEGANG` (menautkan ke Master bila cocok satu personel Aktif) | Pemilik + usulan |
| K15 | Status | `Aktif` ⇄ `Perbaikan` (petugas); `Aktif`/`Perbaikan` → **`Usulan Penghapusan`** (alasan ≥ 8) → Kasubbag **Setujui** (→ `Dihapus`, wajib ≥ 1 lampiran) / **Tolak** (→ status sebelumnya). Dihapus final dan hanya-baca. Pemutus bukan pengusul dan tidak pernah mengubah kendaraan itu | Pemilik (K2) + usulan |
| K16 | Rekap | `GET /kendaraan/rekap`: jumlah per **subsatker × golongan**, per **jenis**, per **kondisi**, ditambah total Luar Satker dan "belum ber-NUP". Hanya kendaraan yang belum Dihapus. Unduh `.xlsx` (sheet Rekap + sheet Daftar, kolom seperti `DATA R4`) | Pemilik + usulan |
| K17 | Dashboard & Laporan | Dashboard Logistik (aditif): jumlah kendaraan, **pajak/STNK ≤ 30 hari**, **servis ≤ 14 hari**. Laporan Logistik (R5H32/R5H35): register `kendaraan` masuk `MODUL_LOGISTIK` | Usulan |
| K18 | Lampiran | PDF tersegel (`SDL1`, lewat `src/storage/files.js`), maks. 20 per kendaraan, jenis `BA_SERAH_TERIMA`, `SK_PENGHAPUSAN`, `STNK`, `BPKB`, `LAINNYA`. BA serah terima terikat ke entri pemegangnya. Hapus lampiran hanya untuk jenis `STNK`/`BPKB`/`LAINNYA` oleh pengunggah atau approve; BA/SK tidak bisa dihapus | Usulan |
| K19 | Aset berkategori Kendaraan (R5H31) | **Tidak disalin otomatis**. Inventaris menampilkan petunjuk "Kendaraan dicatat di menu Kendaraan"; data lama bisa diusulkan hapus atau dibiarkan. Jumlah barisnya dicek di produksi saat `/rencana` (query hanya-baca) | Usulan |
| K20 | Permission | Baru: `subbagsumda.kendaraan.read` (op, staf, Kasubbag, Kabagrenmin), `subbagsumda.kendaraan.manage` (op, staf, Kasubbag), `subbagsumda.kendaraan.approve` (Kasubbag). Tidak memakai ulang `inventaris.read`, supaya kelak bisa dipisah | Usulan |
| K21 | Klasifikasi & scope | Tidak dipakai (semua *biasa*, K4); scope grant tidak menyaring baris | Pemilik (K4) |
| K22 | Audit | `subject_type='subbagsumda.kendaraan'`; metadata daftar putih `{status,fields,version,golongan,jenis}`. **Tanpa** nopol, no. mesin/rangka, nama/NRP pemegang, nama berkas, catatan | Usulan |
| K23 | Aturan bisnis | Prinsip K43 R5H30: migrasi hanya struktural (daftar status/golongan/kondisi/BBM/jenis servis, rentang angka, CHECK pemegang, maker-checker, `SDL1`, FK RESTRICT, indeks unik identitas). Tahap tanggal, aturan impor, dan larangan ubah pemegang lewat PATCH ada di Express | Usulan |

Nilai `kondisi`: `Baik`, `Rusak Ringan`, `Rusak Berat` (impor `BB`/`RR`/`RB`; BB dibaca "Baik"). Nilai `bbm`: `PERTAMAX`,
`SOLAR`, `LAINNYA`. Dipastikan di `/rencana` (T4).

## Alur

```
            Operator / Staf / Kasubbag (manage)                      Kasubbagsumda (approve, ≠ pengusul)
 [tambah / impor] → Aktif ⇄ Perbaikan ──usulkan hapus (alasan)──► Usulan Penghapusan ──setujui (lampiran SK/BA)──► Dihapus
                     │                                                    └──tolak──► status sebelumnya
                     ├─ serah terima (BA PDF wajib) ─► riwayat pemegang + pemegang baru
                     ├─ catat servis ─► riwayat servis + kondisi + jadwal servis berikutnya
                     └─ ubah data (PATCH, tanpa pemegang) ─► termasuk tanggal pajak/STNK
```

1. **Daftar** (tab *Kendaraan*): golongan, jenis, merek/tipe, nopol, tahun, kondisi, pemegang, subsatker, tanda pajak/STNK/servis,
   status. Filter golongan/jenis/kondisi/subsatker/Luar Satker/status/tahap; cari nopol, nomor rangka/mesin, merek, nama pemegang.
2. **Tab Jadwal**: pajak, STNK, dan servis jatuh tempo, dikelompokkan per tahap.
3. **Tab Rekap**: tabel K16 + unduh `.xlsx`.
4. **Tab Impor**: pilih golongan → unggah → pratinjau (baru/berubah/sama/galat/peringatan pemegang) → simpan.
5. **Detail**: data, pemegang sekarang + riwayat serah terima (dengan BA), riwayat servis, lampiran, riwayat status, tombol
   sesuai hak.

## Backend yang melayani

Express saja. `infra/Caddyfile` meneruskan seluruh `/api/*` ke `api-express:8080`, jadi **Caddy tidak berubah**. Mount
baru `/api/v1/subbagsumda/kendaraan` (modul `src/modules/subbagsumda/kendaraan.js` + `kendaraan-impor.js`).

**Rollback** (image Express sebelum R5H46 di atas skema 089): `/kendaraan*` dijawab 404; tabel 089 diam; menu Kendaraan
tidak ada di frontend lama. Tidak ada data lain yang tersentuh.

## Endpoint baru / berubah

Guard operasional (**O**), validasi strict, `no-store`. Hak: `Rv` = `subbagsumda.kendaraan.read`, `Mv`/`Av` =
`kendaraan.manage`/`.approve`.

| Metode | Path | Hak | Isi |
|---|---|---|---|
| GET | `/kendaraan/capabilities` | O | `{canRead,canManage,canApprove}` |
| GET | `/kendaraan` | Rv | `?q=&golongan=&jenis=&kondisi=&subsatker=&luarSatker=&status=&tahap=&tanpaNup=&page=&size=` → item membawa `tahapPajak`, `tahapStnk`, `tahapServis`, `sisaHari*` |
| GET | `/kendaraan/opsi` | Rv | `{jenis[],subsatker[]}` (saran K8/K9) |
| GET | `/kendaraan/jadwal` | Rv | `{ringkas:{pajak:{H-30,JATUH_TEMPO},stnk:{…},servis:{H-14,JATUH_TEMPO}},items}` |
| GET | `/kendaraan/rekap` | Rv | K16; `?format=xlsx` → unduhan |
| POST | `/kendaraan` | Mv | field K8 + pemegang K10 → 201 Aktif (entri pemegang pertama tanpa BA, bertanda `awal`) |
| GET | `/kendaraan/:id` | Rv | `{item,pemegang[],servis[],lampiran[],riwayat[]}` |
| PATCH | `/kendaraan/:id` | Mv | badan penuh + `version`; tanpa pemegang (409 `pakai_serah_terima` bila berbeda); tidak saat Usulan Penghapusan/Dihapus |
| POST | `/kendaraan/:id/aksi` | Mv/Av | `{aksi:perbaikan\|aktifkan\|usulkan_hapus\|setujui_hapus\|tolak_hapus,catatan,version}` |
| POST | `/kendaraan/:id/serah-terima` | Mv | multipart: `data` JSON `{tanggal,pemegangPersonelId\|pemegangTeks,pemegangJabatan,subsatker,luarSatker,catatan,koreksiDari?,version}` + `file` PDF BA (wajib) |
| POST | `/kendaraan/:id/servis` | Mv | `{tanggal,jenis,uraian,pelaksana,km,kondisi,jadwalBerikutnya,koreksiDari?,version}` |
| POST · GET · DELETE | `/kendaraan/:id/lampiran` · `…/:lid` · `…/:lid` | Mv · Rv · Mv | PDF tersegel, `jenis` K18 |
| POST | `/kendaraan/impor?mode=pratinjau&golongan=` | Mv | multipart `.xlsx` → `{sidik,sheet,sheets[],kolom,ringkasan:{baris,baru,berubah,sama,galat,peringatan},galat[],peringatan[],perubahan[≤50]}`; tidak menulis DB |
| POST | `/kendaraan/impor?mode=simpan&golongan=&sidik=&harap=` | Mv | satu transaksi; 409 `berkas_berubah` / `pratinjau_kedaluwarsa` |
| GET | `/kendaraan/impor/contoh` | Mv | `.xlsx` judul kolom + sheet Petunjuk, tanpa data contoh |
| GET | `/dashboard` Logistik (`SumdaRuangR5H35`) | Rv | **Aditif**: endpoint ringkas `/kendaraan/ringkas` `{total,pajakStnk30,servis14}` dipanggil dashboard Logistik; endpoint R5H27 `/dashboard` tidak diubah |
| GET | `/laporan` (R5H32) | — | **Aditif**: register `kendaraan` untuk ruang Logistik |

Kode galat (pola R5H31/R5H33): 400 `invalid_body`/`invalid_input`/`invalid_file_type`/`one_file_required`; 413
`file_too_large`; 403 `access_denied`/`self_review_forbidden`; 404 `not_found`; 409 `version_conflict`/`status_tidak_sesuai`/
`nomor_rangka_ganda`/`nopol_ganda`/`kode_nup_ganda`/`pakai_serah_terima`/`lampiran_wajib`/`personel_tidak_aktif`/
`batas_lampiran`/`berkas_berubah`/`pratinjau_kedaluwarsa`; 503 `evidence_*`/`database_unavailable`.

Semua dicatat di `apps/backend-express/docs/API-CONTRACT.md` saat `/implementasi` (aturan kontrak 1).

## Migrasi `089_sumda_kendaraan.sql` (garis besar, rinci di `/rencana`)

Berkas baru + baris `MANIFEST` di `src/migrations/index.js` (penjaga: `npm test`). Hanya aturan struktural (K23).

- `sdl_sumda_kendaraan`: field K8, pemegang K10 (CHECK salah satu), status K15 + kolom usulan/pemutus (CHECK pemutus ≠
  pengusul, pola 072), `version`, `created_by`/`updated_by`.
- Indeks unik parsial (status ≠ `Dihapus`): `lower(regexp_replace(nomor_rangka,'\s','','g'))`; nopol (bila tidak NULL);
  `(kode_barang, nup)` (bila keduanya tidak NULL).
- `sdl_sumda_kendaraan_pemegang` (riwayat serah terima, append-only, `asal` ∈ `awal`/`impor`/`serah_terima`/`koreksi`,
  `koreksi_dari` FK komposit seperti 072, `lampiran_id` wajib bila `asal` ∈ `serah_terima`/`koreksi`).
- `sdl_sumda_kendaraan_servis` (pola `sdl_sumda_aset_pemeliharaan` + `km`).
- `sdl_sumda_kendaraan_riwayat` (status), `sdl_sumda_kendaraan_lampiran` (`SDL1`, kolom objek R6C seperti tabel berkas lain).
- Permission K20 + `role_permissions` (pola 072).
- Checker substring (tanpa `UPDATE␠`/`DELETE FROM`/`;`/`--` di literal); gladi dari `pg_dump` sebelum commit.

R6C: tabel lampiran baru ikut daftar tabel berkas (`src/storage/tabel.js` + `safety.js`) dan pembersih objek yatim.
Jumlahnya naik dari **24 menjadi 25** (prefix `sd-kd`); koreksi `/rencana` T9.

## Otorisasi

**Bukan Engine A (access/policy) dan bukan Engine B (`unitwork.permit`).** Sama dengan R5H27–R5H45 Sumda:
- Guard `AuthorizeOperational` (Superadmin ditolak, `must_change_password` diblokir, CSRF untuk non-GET), lalu `PERMIT_SQL`
  (`umum.js`) lewat `SELECT EXISTS` sebelum query data: grant aktif unit `subbagsumda`, role aktif bukan Superadmin, user
  aktif, permission role sesuai.
- Scope dan klasifikasi tidak menyaring baris (K21). Tidak ada penyaringan setelah `SELECT`.

| Hak | Permission | Role (seed) |
|---|---|---|
| Rv | `subbagsumda.kendaraan.read` | op, staf, kasubbag, kabagrenmin |
| Mv | `subbagsumda.kendaraan.manage` | op, staf, kasubbag |
| Av | `subbagsumda.kendaraan.approve` | kasubbag |

- **Maker-checker** (K15): `setujui_hapus`/`tolak_hapus` butuh Av, aktor ≠ `usulan_by`, dan **tidak pernah mengubah**
  kendaraan itu (`pernahMengubahSql`, R5H30 S2) + CHECK DB. `Dihapus` wajib ≥ 1 lampiran `SK_PENGHAPUSAN`, dicek dalam
  transaksi persetujuan.
- **Serah terima** (K11): butuh Mv; BA dan entri ditulis dalam satu transaksi. I/O object storage terjadi **sebelum**
  transaksi (aturan R6C W2); kalau transaksi gagal, objeknya yatim dan dibersihkan pembersih harian.
- **Pemegang personel** harus Aktif dan belum terarsip saat serah terima/tambah (409 `personel_tidak_aktif`).
- **Lampiran**: unduh lewat `JOIN` ke kendaraan dengan `l.kendaraan_id=$2`, id silang → 404 (pola R5H31).
- **Audit** K22.

## Rencana uji

**`verify/r5h46-sumda-kendaraan.js`**:
- hak dan capabilities per role (op/staf/kasubbag/kabag/unit lain/Superadmin);
- CRUD dan validasi strict (field asing → 400); identitas ganda: nomor rangka (beda spasi/huruf), nopol, pasangan Kode+NUP,
  dan boleh dipakai ulang setelah Dihapus;
- PATCH menolak perubahan pemegang (409 `pakai_serah_terima`);
- serah terima tanpa BA → 400 `one_file_required`; dengan BA → entri riwayat + pemegang baru; personel tidak aktif → 409;
  koreksi; balapan dua serah terima (`version_conflict`);
- servis memperbarui kondisi dan jadwal; koreksi; tahap H-14/jatuh tempo (WIB, batas tengah malam);
- pajak/STNK H-30/jatuh tempo; kolom kosong tanpa tanda; Usulan Penghapusan/Dihapus tidak masuk jadwal;
- alur status + maker-checker (pengusul, pengubah, tanpa lampiran SK → 409; tolak → status sebelumnya; Dihapus hanya-baca);
- impor: berkas `DATA R4` asli (judul 2 baris, tanda `X`, "LUAR SATKER"), pratinjau tidak menulis DB, simpan bersidik,
  `harap` basi → 409, pemegang berbeda → peringatan dan **tidak berubah**, `PEMEGANG LAMA` → entri `impor`, kolom NRP
  opsional menautkan personel;
- rekap dan unduhan `.xlsx` (angka cocok dengan daftar);
- lampiran (byte-identik, `SDL1`, PDF terenkripsi → 400, id silang → 404, BA/SK tidak bisa dihapus), mode `db` dan `s3`;
- audit tanpa nopol/rangka/mesin/nama/NRP/nama berkas;
- regresi aditif dashboard Logistik dan Laporan (R5H32/R5H35), dan Inventaris (R5H31).

**Skenario `x25_r5h46_sumda_kendaraan_guard`** (`scripts/security-test-express.sh`):
- guard: anon 401, Superadmin 403, `must_change_password` 403;
- matriks Rv/Mv/Av, akun unit lain 403, Kabagrenmin hanya baca;
- CSRF/Origin, termasuk multipart serah terima dan impor;
- maker-checker penghapusan (pengusul dan pengubah ditolak);
- id silang lampiran/servis/pemegang antar-kendaraan dan antar-modul (`/aset/:id/lampiran/:lid` milik kendaraan → 404);
- pencabutan grant berlaku seketika; kunci evidence/file kosong → fail-closed 503;
- uji mutasi: buang syarat `pernahMengubah` → hanya x25 merah.

Suite Express naik satu skenario (43 → 44 di `main`; 46 bila R5H44/R5H45 sudah di-merge).

**Harness golden:** endpoint baru tidak direkam; kasus katalog permission (127/128) berubah karena 3 permission baru →
**rekam ulang oleh pemilik**.

## Di luar cakupan

- **Senpi**: membaca database aplikasi senpi butuh assessment tersendiri (jenis DB, lokasi, akun read-only/view,
  live vs salinan berkala, perubahan network compose). Rilis terpisah.
- **Almatsus & Alsintor**: menyusul dengan pola yang sama.
- Pemakaian/jatah BBM, log perjalanan, peminjaman harian, GPS/telematika.
- Biaya servis dan pembayaran pajak, integrasi anggaran Subbagren, nilai perolehan/penyusutan, SIMAN/SIMAK-BMN.
- Foto kendaraan, label QR/barcode.
- Tabel referensi subsatker dan penyaringan per subsatker (belum ada akun subsatker).
- Pembatasan per kendaraan / plat samaran (K4).
- Golongan R6/alat berat (K6).
- Notifikasi email/browser untuk jatuh tempo.
- Penyalinan otomatis aset berkategori Kendaraan dari Inventaris (K19).

## Rencana Implementasi

> Disusun 2026-12-08 (`/rencana`) dari checkout `main` 21cc9c3, branch `feat/r5h46-sumda-kendaraan`. Nomor yang dipakai: migrasi **089**, skenario **x25**, DEVIATIONS **C26**. Di branch R5H44/R5H45 yang belum di-merge, 087/088/x23/x24/C23–C25 sudah terpakai (`../sdl-binfung/db/migrations/087_*`, `088_*`).
>
> K1–K23 sudah final (pemilik 2026-12-08). **Dua hal masih terbuka dan tidak diputuskan di sini:**
> - (a) arti kolom **RANJEN**. Untuk sementara labelnya "Jenis BBM" dan kolomnya `bbm`.
> - (b) apakah plat dinas Polri punya pajak/STNK. Kedua kolom tanggal itu opsional, dan kolom kosong tidak memunculkan tanda.
>
> R1–R20 di § 9 menunggu persetujuan pemilik.

### 0. Temuan dari membaca kode (T9–T28; T1–T8 ada di atas)

| # | Temuan | Bukti | Akibat |
|---|---|---|---|
| T9 | **Dokumen rilis keliru soal R6C:** di `main` tabel berkas R6C berjumlah **24**, bukan 20. Rinciannya 20 dari 074 ditambah 4 yang lahir sesudahnya (`sd-pg`, `bf-ps`, `bf-dh`, `bf-pp`). R5H44/R5H45 tidak menambah tabel berkas: `087_*` membuat `rujukan` tanpa `storage_key`, `088` tidak membuat tabel | `src/storage/tabel.js:14–43`; `src/migrations/safety.js:20–52`; `../sdl-binfung/db/migrations/087_*.sql:14`, `088_*.sql` | Lampiran kendaraan menjadi tabel berkas **ke-25** (prefix `sd-kd`). Tabel ini masuk `FILE_TABLES_SESUDAH_074`, **bukan** `R6C_FILE_TABLES`, karena daftar itu khusus pernyataan 074 |
| T10 | `storage.test.js` mewajibkan `FILE_TABLES` = `R6C_FILE_TABLES` + `FILE_TABLES_SESUDAH_074`, urutannya sama, prefix unik dan cocok dengan `STORAGE_KEY_PATTERN` (`^[a-z][a-z-]{1,5}/…`). Pembersih membaca registri otomatis | `test/storage.test.js:38–47`; `tabel.js:46`; `pembersih.js:39` | `sd-kd` lolos pola. Dua berkas wajib ditambah bersamaan: `tabel.js` dan `safety.js`. Pembersih tidak perlu diubah |
| T11 | **Nama role seed yang sebenarnya:** `br_op_subbagsumda`, `br_staf_subbagsumda`, `br_kasubbagsumda`, `br_kabagrenmin`. Akun Kabag ber-unit `urmin`, tetapi punya grant di keempat unit (`KABAG_UNITS`) | `072_sumda_kinerja_aset.sql:183–192`; `src/cli/seed-bagrenmin.js:39–45, 61–67, 70` | Migrasi memakai keempat role itu. **`seed-bagrenmin.js` juga wajib ditambah**, karena di database baru role belum ada saat migrasi berjalan (komentar 072:176–178) |
| T12 | Penjaga migrasi menolak substring `UPDATE ` di pernyataan mana pun (komentar dibuang lebih dulu), juga `ALTER COLUMN` dan `DELETE FROM`. ALTER harus terdaftar | `safety.js:115, 149–176` | 089 hanya berisi `CREATE TABLE/INDEX` + `INSERT`. FK tanpa klausa ON-UPDATE. Deskripsi permission tanpa kata "update". Literal tanpa `;`/`--`. `REVIEWED_ALTERS` tidak berubah |
| T13 | Migrasi 072 memakai `ON DELETE CASCADE` pada tabel riwayat. Migrasi terbaru (084/086) dan test-nya justru menegaskan **tanpa CASCADE** | `072:147`; `test/migrations.test.js:267–268, 288–289` | Semua FK di 089 `RESTRICT`. Kendaraan tidak pernah dihapus fisik |
| T14 | **Dashboard Logistik berhenti total** bila akun tidak memegang `inventaris.read` (`tanpaHak` → return dini) dan hanya memanggil `/aset*` | `apps/frontend/src/SumdaRuangR5H35.tsx:39–40, 51–54` | Kartu kendaraan harus jadi blok **terpisah** dengan capabilities sendiri. Endpoint baru `/kendaraan/ringkas` **tidak diperlukan**: `/kendaraan/jadwal` (`ringkas`) + `/kendaraan?size=5` (`total`) sudah cukup, sama seperti pola R5H35 "tanpa endpoint baru" (**R2**) |
| T15 | Endpoint R5H27 `/subbagsumda/dashboard` sudah punya pola kunci aditif ber-`null` per hak | `personel.js:563–592` | Tidak disentuh (K17). Dashboard Logistik membaca endpoint kendaraan saja |
| T16 | **Laporan bisa diperluas secara aditif, dan ada tiga titik ubah:** (1) blok `ringkasan()` per hak + `register.push`; (2) peta `hakModul` di `/capabilities`, karena tanpa entri `kendaraan.read` modul ekspor selalu `false`; (3) `MODUL_EKSPOR` naik dari 20 ke **21** | `laporan.js:116–129, 172–178, 186–191`; `ekspor.js:53–330` | "MODUL_LOGISTIK" di dokumen rilis adalah konstanta **frontend** (`SumdaLaporanR5H32.tsx:90`). Backend perlu (1)–(3) |
| T17 | Lima verify menuntut **tepat 20** modul ekspor. Verify r5h32 mengunduh **setiap** modul dengan akun Kabag dan menuntut header konstanta tanpa UUID | `verify/r5h32-sumda-arsip-laporan.js:307, 365–374`; `r5h34-sumda-animo-ukp.js:363`; `r5h39-sumda-kgb.js:366`; `r5h40-sumda-satyalancana.js:292`; `r5h42-sumda-ukp-lanjutan.js:600` | Kelimanya diubah 20 → 21. Modul `kendaraan` harus bisa diunduh Kabag tanpa query |
| T18 | Verify r5h37 menuntut header ekspor yang memuat "NRP" berbentuk `NRP;NIP`, `NRP peserta;NIP peserta`, atau `NRP personel;NIP personel` | `verify/r5h37-sumda-nrp-nip.js:209–213` | CSV kendaraan **tanpa kolom NRP** (**R12**) |
| T19 | `MAKS_LAMPIRAN = 10` di `lampiran.js` dipakai bersama semua modul Sumda, sedangkan K18 menyebut 20 | `lampiran.js:19`; `aset.js:381–382` | Konstanta lokal `MAKS_LAMPIRAN_KENDARAAN = 20` di modul baru. `lampiran.js` tidak diubah (**R7**) |
| T20 | `bacaPdf()` sudah mengembalikan field multipart lain (aditif R5H38). Pola field ketat ada di Binfung | `lampiran.js:51–52`; `subbagbinfung/peraturan-lampiran.js:49–51`; `http/multipart.js:66–74` (nilai pertama menang, `__proto__` diabaikan) | Serah terima = satu PDF `file` + satu field `data` (JSON ≤ 8 KB). Kunci field selain `data` → 400 `invalid_body` |
| T21 | `bacaXlsx` **tidak mengenal sel gabungan**: hanya sel kiri-atas yang berisi. `cariJudul` hanya membaca judul satu baris | `http/xlsx-baca.js:106–127`; `personel-normalisasi.js:38–54` | Perlu pemecah judul **dua baris** baru di `kendaraan-impor.js`, dengan isi-maju judul induk ke kolom yang punya sub-judul. Baris penomoran (baris 3) wajib dilewati. `cariJudul` tidak diubah |
| T22 | **Bertentangan dengan pola Inventaris:** dokumen rilis menulis "pemutus tidak pernah mengubah kendaraan itu", padahal Inventaris memakai "tidak mengubah **sejak usulan**" | `aset.js:303–317` (`pernahMengubahSql(..., { sejak })`); `umum.js:57–62` | Kendaraan berumur panjang dan Kasubbag memegang `manage`. "Tidak pernah" membuat Kasubbag yang pernah menyunting **tidak akan pernah bisa memutus** (buntu) (**R1**) |
| T23 | Ikon `truck` **belum ada** di `IconName` | `App.tsx:58, 108–111` | Path ikon `truck` ditambahkan di `App.tsx` |
| T24 | Status personel bernilai `Aktif`/`Tidak aktif`, arsip ditandai `deleted_at`. Urutan kunci di Inventaris: baris induk `FOR UPDATE`, lalu personel `FOR SHARE` | `safety.js:76`; `aset.js:26, 145–150` | "Personel Aktif" = `status='Aktif' AND deleted_at IS NULL`, dengan urutan kunci yang sama |
| T25 | Harness `seed-docs` hanya mengosongkan `sdl_sumda_registry` dari tabel Sumda | `harness/seed-documents.js:284, 492` | FK ke `sdl_sumda_personel` aman |
| T26 | `verify()` hanya memeriksa berkas di MANIFEST milik image yang berjalan. Pembersih hanya menyapu prefix yang ada di registrinya | `src/migrations/index.js:245–256`; `pembersih.js:39` | Image lama start normal di atas skema 089, dan objek `sd-kd/` tidak disapu image lama (§ 3) |
| T27 | Helper uji keamanan sudah mendukung field multipart | `security/browser.js:110–130` | x25 bisa menguji CSRF dan id silang pada serah terima |
| T28 | Harness golden tidak mencakup `/subbagsumda/aset`, `/laporan`, maupun `/dashboard`. Kasus 127 = `GET /admin/permissions`, 128 = `GET /admin/roles` | `harness/registry.js:355–359` | Hanya 127/128 yang berubah, karena 3 permission baru |

### 1. Backend yang diubah

**Hanya Express.** Sejak R6A, `infra/Caddyfile:30–32` meneruskan seluruh `/api/*` ke `api-express:8080`. Caddyfile **tidak berubah**, dan Go pensiun (`apps/backend` tidak dibangun). Mount baru di `src/app.js` dipasang setelah baris 150 (`/subbagsumda/aset`):

```js
v1.use('/subbagsumda/kendaraan', operational, createSumdaKendaraanRouter({ pool, config, files }))
```

Mount spesifik ini tidak bertabrakan dengan `/subbagsumda/registry`. Di dalam router, **rute statis didaftarkan sebelum `/:id`**: `/capabilities`, `/opsi`, `/jadwal`, `/rekap`, `/impor/contoh`, `/impor` (`app.js:53–56`).

#### 1.1 `src/modules/subbagsumda/kendaraan.js` (baru, cetakan `aset.js`)

- **Konstanta:**
  - `GOLONGAN=['R2','R4']`
  - `KONDISI_KENDARAAN=['Baik','Rusak Ringan','Rusak Berat']`
  - `BBM=['PERTAMAX','SOLAR','LAINNYA']`
  - `STATUS_KENDARAAN=['Aktif','Perbaikan','Usulan Penghapusan','Dihapus']`
  - `JENIS_SERVIS=['RUTIN','PERBAIKAN','PEMERIKSAAN']`
  - `JENIS_LAMPIRAN=['BA_SERAH_TERIMA','SK_PENGHAPUSAN','STNK','BPKB','LAINNYA']`
  - `MAKS_LAMPIRAN_KENDARAAN=20`
  - `P={read:'subbagsumda.kendaraan.read',manage:'…manage',approve:'…approve'}`
- **Penanganan galat:** `handle = makeHandle({ sdl_sumda_kendaraan_rangka_uq:'nomor_rangka_ganda', sdl_sumda_kendaraan_nopol_uq:'nopol_ganda', sdl_sumda_kendaraan_kode_nup_uq:'kode_nup_ganda' })` (pola `aset.js:45`).
- **Rumus tahap (WIB, `HARI_INI` `umum.js:22`), diekspor untuk laporan:**
  - `tahapPajakSql(a)` dan `tahapStnkSql(a)`: `CASE WHEN a.status IN ('Aktif','Perbaikan') AND a.tanggal_pajak IS NOT NULL THEN CASE WHEN sisa<=0 THEN 'JATUH_TEMPO' WHEN sisa<=30 THEN 'H-30' END END`. Kolom NULL berarti tanpa tanda (hal terbuka b).
  - `tahapServisSql(a)`: sama dengan `tahapAsetSql` (`aset.js:49–53`), batas 14.
  - `PAJAK_STNK_30_SQL` dan `SERVIS_14_SQL` (pola `PEMELIHARAAN_14_SQL` `aset.js:55`).
- **`nilaiKendaraan(b)`:**
  - golongan/kondisi lewat `pilihan`; `bbm` boleh `''`/null → NULL.
  - `jenis` teks 2–60, **dirapikan ke huruf besar**; `merekTipe` 0–120.
  - `nopolDinas` 0–20: spasi beruntun dirapikan, `''` → NULL.
  - `nomorRangka` 3–40 dan `nomorMesin` 0–40: **huruf besar tanpa spasi apa pun** (JS `\s`, termasuk NBSP) (**R14**).
  - `tahun` 1950–2100 / null; `cc` 1–20000 / null.
  - `kodeBarang` `^[0-9]{10}$` dan `nup` 1–999999, **keduanya atau tidak sama sekali** (**R3**).
  - `subsatker` 0–120 huruf besar; `luarSatker` boolean.
  - `tanggalPajak`/`tanggalStnk`/`jadwalServis` lewat `tanggal(...,2000,2100)`; `catatan` 0–2000.
- **`nilaiPemegang(b)`:** `pemegangPersonelId` (UUID) **atau** `pemegangTeks` (≤ 200), tidak keduanya (400), plus `pemegangJabatan` ≤ 200. **`cekPemegang(c, id)`:** `SELECT status, deleted_at FROM sdl_sumda_personel WHERE id=$1 FOR SHARE`. Tidak ada → 400; bukan Aktif atau terarsip → 409 `personel_tidak_aktif`.
- **Rute:**
  - `GET /capabilities`: tiga `can()` paralel.
  - `GET /`: filter `q` (ILIKE pada nopol, nomor rangka, nomor mesin, merek, `pemegang_teks`, dan `p.nama` lewat JOIN, semua di WHERE), `golongan`, `jenis`, `kondisi`, `subsatker`, `luarSatker=0|1`, `status` (tanpa status → bukan Dihapus), `tanpaNup=1`, `jadwal=pajak|stnk|servis` + `tahap=H-30|H-14|JATUH_TEMPO` (H-30 hanya untuk pajak/stnk, H-14 hanya untuk servis, kombinasi lain → 400), `page`, `size∈{5,10,50,100}`. Item membawa `tahapPajak`/`tahapStnk`/`tahapServis` + `sisaHari*`, `pemegang:{personelId,nama,pangkatLabel,nrp,nip,terarsip,teks,jabatan}`, `tanpaNup`.
  - `GET /opsi`: `{jenis[],subsatker[]}` = `SELECT DISTINCT` dari kendaraan yang belum Dihapus (≤ 200). Daftar `ABSEN` **tidak** di-seed (tabel referensi di luar cakupan) dan dipakai hanya sebagai saran statis di frontend.
  - `GET /jadwal`: `UNION ALL` tiga jenis jadwal → `{ringkas:{pajak:{'H-30','JATUH_TEMPO'},stnk:{…},servis:{'H-14','JATUH_TEMPO'}},items:[{jenisJadwal,tanggal,sisaHari,tahap,kendaraan}]}`, maks. 500.
  - `GET /rekap`: lihat § 1.3.
  - `POST /`: kendaraan baru Aktif + riwayat status + entri pemegang `awal` (hanya bila pemegang diisi) + audit `create`.
  - `GET /:id`: `{item,pemegang[],servis[≤200],servisTerpotong,lampiran[],riwayat[]}`. Setiap entri `pemegang` membawa `lampiranId`.
  - `PATCH /:id`: badan penuh + `version`; hanya saat Aktif/Perbaikan. **Pemegang**: kunci `pemegangPersonelId|pemegangTeks|pemegangJabatan` boleh dikirim, tetapi nilainya harus sama dengan yang tersimpan; bila berbeda → 409 `pakai_serah_terima`. **Subsatker/luarSatker** tetap boleh di-PATCH (K11 memasukkannya ke serah terima, PATCH tidak dilarang). Tanggal pajak/STNK diubah lewat PATCH (K12).
  - `POST /:id/aksi`: salinan `aset.js:274–324`, dengan `perbaikan` menggantikan `pemeliharaan`. `setujui_hapus` mewajibkan `EXISTS` lampiran `jenis='SK_PENGHAPUSAN' AND uploaded_at >= usulan_at` (409 `lampiran_wajib`). Maker-checker di WHERE: `usulan_by<>$2 AND NOT pernahMengubahSql('subbagsumda.kendaraan','$4','$2',{tambahan:['serah_terima','servis.add'],sejak:'$5'})` (**R1**).
  - `POST /:id/servis`: salinan `aset.js:326–362`, ditambah `km` (0–9.999.999 / null) dan `KONDISI_KENDARAAN`. Memperbarui `kondisi` + `jadwal_servis` dalam satu transaksi. `koreksiDari` milik kendaraan lain → FK komposit → 400.
  - `POST /:id/serah-terima` dan lampiran: § 1.2.

#### 1.2 Serah terima dan lampiran (K11, K18)

**`POST /:id/serah-terima`:**
1. `need(P.manage)` dijalankan **sebelum** body dibaca.
2. `bacaPdf(req, evidenceKey)` → `{blob, filename, sealed, digest, fields}`. Kunci `fields` harus tepat `['data']`. `data` di-`JSON.parse` dan dicek kuncinya: `tanggal,pemegangPersonelId,pemegangTeks,pemegangJabatan,subsatker,luarSatker,catatan,koreksiDari,version`. Gagal → 400 `invalid_body`. `tanggal` ≤ hari ini WIB.
3. `simpanLampiran(store,'sdl_sumda_kendaraan_lampiran',sealed, s => withTransaction(...))` (`lampiran.js:65–74`). Objek ditulis **di luar** transaksi (R6C W2).
4. Di dalam transaksi: `kunci()` `FOR UPDATE` → cek `version` → status harus Aktif/Perbaikan (**R6**) → `cekPemegang` `FOR SHARE` → bila `koreksiDari` diisi, ia harus menunjuk entri **terakhir yang berlaku** (**R5**) → INSERT lampiran `jenis='BA_SERAH_TERIMA'` → INSERT entri pemegang (`asal` `serah_terima`/`koreksi`, `lampiran_id`) → UPDATE pemegang, subsatker, luar_satker, version kendaraan → audit `serah_terima`.
5. **Invarian:** pemegang di tabel kendaraan = entri pemegang dengan `urutan` terbesar.

**Lampiran** (`POST · GET · DELETE /:id/lampiran[/:lid]`), salinan `aset.js:364–421` dengan beberapa perbedaan:
- Field multipart `jenis` wajib: `SK_PENGHAPUSAN` (hanya saat `Usulan Penghapusan`), `STNK`, `BPKB`, atau `LAINNYA`. `BA_SERAH_TERIMA` lewat rute ini → 400 (**R8**).
- Batas 20 dihitung atas jenis selain BA (**R7**).
- DELETE: `WHERE id=$1 AND kendaraan_id=$2 AND jenis IN ('STNK','BPKB','LAINNYA') AND (uploaded_by=$3 OR $4)`. BA/SK → 409 `lampiran_tetap`, dan FK dari entri pemegang juga menahannya.
- Unduh: `WHERE id=$1 AND kendaraan_id=$2` lalu `bukaPdfDari` (objek diambil **setelah** baris lolos SQL).

#### 1.3 Rekap (K16)

`GET /rekap` (Rv):
- Semua angka dihitung dengan `GROUP BY` di SQL atas kendaraan yang belum Dihapus: per `subsatker × golongan`, per `jenis`, per `kondisi`, ditambah `luarSatker` dan `tanpaNup`.
- `?format=xlsx` → `buildXlsx` (`src/http/xlsx.js:14`) dengan sheet `Rekap` dan sheet `Daftar`. Sheet `Daftar` berbentuk `DATA R4`: judul dua baris + tanda `X` + kolom tambahan `KODE BARANG`, `NUP`, `PAJAK`, `STNK`, supaya bisa **diimpor ulang** (**R11**).
- Audit `subbagsumda.kendaraan.export {jumlah}` ditulis **sebelum** berkas dikirim; gagal → 503 (pola `laporan.js:230–233`). Hanya query `format` yang diterima.

#### 1.4 `src/modules/subbagsumda/kendaraan-impor.js` (baru, cetakan `personel-impor.js`)

**Rute:**
- `pasangImporKendaraan(router,{pool,need,P})`.
- `GET /impor/contoh` (Mv).
- `POST /impor` (Rv + Mv dicek **sebelum** body dibaca):
  - query `KUERI={mode,golongan,sheet,sidik,harap}`; `golongan∈GOLONGAN` wajib; `sheet` bawaan `Sheet1`;
  - `harap` = `baru.berubah.sama.galat.peringatan`;
  - batas `MAKS_BERKAS=5 MB`, `MAKS_BARIS=2000`, `BODY_LIMITS.SUMDA_IMPOR`.

**`cariJudulDuaBaris(rows)`:**
- Cari di 10 baris pertama baris yang memuat `NOMOR RANGKA`.
- Kunci = huruf/angka saja (`NO. POL. (DINAS)` → `NOPOLDINAS`).
- Baris induk diisi-maju **hanya** ke kolom yang punya sub-judul di baris berikutnya. Hasilnya: `GOLONGANKENDARAAN/JENIS` → jenis, `/MERK` → merekTipe, `KEADAAN/BB|B|RR|RB`, `RANJEN/PERTAMAX|SOLAR`.
- Kolom lain: `NOPOLDINAS|NOPOL`, `NOMORMESIN`, `NOMORRANGKA`, `THN|TAHUN`, `CC`, `PEMEGANGLAMA`, `PEMEGANGSEKARANG`, `SUBSATKER`, dan kolom opsional `KODEBARANG`, `NUP`, `NRPPEMEGANG|NIPPEMEGANG|NRPNIPPEMEGANG`. `NO` diabaikan. Judul ganda → 400 `kolom_ganda`.
- Baris data mulai sesudah sub-judul. Baris pertama yang **semua selnya bilangan bulat** (penomoran kolom) dilewati.

**Normalisasi baris:**
- `X`/`x` = tanda; `-` dan `''` = kosong.
- KEADAAN: dua tanda atau lebih → galat `kondisi_ganda`; nol tanda pada baris baru → galat `kondisi_kosong` (**R15**). `BB`/`B` → Baik.
- RANJEN: nol tanda → NULL, dua tanda → galat.
- SUBSATKER memuat `LUAR SATKER` → `luarSatker=true`; sisa teksnya, setelah `/` dan spasi dirapikan, menjadi subsatker.
- CC menerima `2.400` (titik ribuan).
- Nomor rangka kosong → galat `nomor_rangka_kosong`. Nomor rangka ganda di dalam berkas → semua barisnya galat.

**Klasifikasi** (cocok berdasarkan nomor rangka ternormal di antara kendaraan yang belum Dihapus; `FOR UPDATE` di langkah simpan):

| Keadaan baris | Hasil |
|---|---|
| Kendaraan baru | Dibuat. Entri `impor` untuk PEMEGANG LAMA (bila ada), lalu entri `impor` untuk PEMEGANG SEKARANG. Kolom NRP/NIP pemegang menautkan personel bila cocok **tepat satu** personel Aktif belum terarsip (`nrp` atau `nip`); selain itu teks + peringatan (**R10**) |
| Kendaraan sudah ada | Field data yang diisi diperbarui (sel kosong tidak menghapus): jenis, merek, nopol, mesin, tahun, cc, kondisi, bbm, kode/NUP. **Pemegang, subsatker, dan luar satker tidak diubah**; bedanya dilaporkan sebagai peringatan "catat lewat serah terima" (**R9**) |
| Golongan berbeda | Galat `golongan_beda` |
| Kendaraan sedang `Usulan Penghapusan` | Galat `status_tidak_sesuai` |
| Nopol/kode-NUP bentrok dengan kendaraan lain | Galat |
| Nomor rangka hanya cocok dengan kendaraan Dihapus | Dibuat baru + peringatan |

**Simpan:** satu transaksi, `statement_timeout 10s`, `pg_advisory_xact_lock(hashtext('sdl_sumda_kendaraan_impor'))`, 409 `berkas_berubah`/`pratinjau_kedaluwarsa`, audit per baris `impor_create`/`impor_update` + ringkasan `impor` (pola `personel-impor.js:282–293`).

#### 1.5 Aditif di modul lain

- **`laporan.js`:**
  - `P.kendaraan`;
  - blok `kendaraan:{terdaftar,perGolongan,perKondisi,pajakStnk30,servis14}|null` per hak;
  - `register.push({modul:'kendaraan',jumlah:terdaftar,diproses:Perbaikan+Usulan})`;
  - entri `'subbagsumda.kendaraan.read'` di peta `hakModul`.
- **`ekspor.js`:** modul `kendaraan` dengan `hak: kendaraan.read`, filter `{status, kondisi, golongan}`, header `Golongan;Jenis;Merek/tipe;Nopol dinas;Nomor mesin;Nomor rangka;Tahun;CC;Kondisi;Jenis BBM;Kode barang;NUP;Pemegang;Subsatker;Luar satker;Pajak;STNK;Jadwal servis;Status`. Tanpa NRP, catatan, id (**R12**).
- **`seed-bagrenmin.js`:** tambah permission ke empat role (T11).

### 2. Dampak kontrak API

- **Endpoint lama tidak berubah.** Aset, dashboard R5H27, registry, dan seluruh 142 endpoint beku tetap sama.
- **Perubahan aditif saja:**
  - `GET /api/v1/subbagsumda/laporan/ringkasan` mendapat kunci baru `kendaraan` (null tanpa Rv) dan entri `register` `kendaraan`;
  - `GET /laporan/capabilities` mendapat `modul.kendaraan`;
  - `GET /laporan/ekspor/kendaraan` baru (21 modul).
- **Dicatat di `apps/backend-express/docs/API-CONTRACT.md`,** bagian baru "## R5H46 — Subbagsumda: Kendaraan Dinas (… EXPRESS SAJA)" setelah § R5H42:
  - tabel 16 rute `/api/v1/subbagsumda/kendaraan` (`/ringkas` dari rancangan dihapus, **R2**);
  - kode galat;
  - audit `subbagsumda.kendaraan.{create,update,perbaikan_status,aktifkan,usulkan_hapus,setujui_hapus,tolak_hapus,serah_terima,servis.add,lampiran.add,lampiran.delete,lampiran.download,export,impor,impor_create,impor_update}` dengan metadata daftar putih `{status,fields,version,golongan,jenis}` (K22);
  - catatan aditif di § R5H32 (laporan) dan § R6C (tabel ke-25 `sd-kd`);
  - paragraf rollback.
- **Kode galat baru** (di samping daftar rancangan): `lampiran_tetap`, `golongan_beda`, `nomor_rangka_kosong`, `kondisi_kosong`, `kondisi_ganda`.
- **Golden harness:** endpoint baru tidak direkam. Hanya `admin/127` dan `admin/128` yang berubah (+3 permission) → **direkam ulang oleh pemilik** (T28).

### 3. Rollback (image Express sebelum R5H46 di atas skema 089)

"Kembali ke Go" tidak relevan lagi: Go sudah pensiun dan Caddy tidak punya jalur per prefix.

| Bagian | Perilaku image lama di atas skema 089 |
|---|---|
| Start | Normal. `verify()` hanya memeriksa MANIFEST milik image itu (T26) |
| `/api/v1/subbagsumda/kendaraan*` | 404 (tidak ada mount) |
| Laporan | Tanpa kunci `kendaraan` dan tanpa modul ekspor `kendaraan` (20 modul) |
| Frontend (dikembalikan bersama image/checkout) | Menu Kendaraan dan kartu dashboard tidak ada |
| Tabel 089, permission, `role_permissions` | Diam, data tetap utuh. Permission baru tampil di katalog admin tanpa pemakai |
| Objek `sd-kd/` di RustFS | Tidak disapu pembersih image lama, karena prefix itu tidak ada di registrinya (T26). Objek aman |

Tidak ada migrasi balik dan tidak ada data lain yang tersentuh.

### 4. Migrasi `db/migrations/089_sumda_kendaraan.sql`

```sql
-- R5H46 (2026-12-xx): Subbagsumda — Kendaraan Dinas (ruang kerja Logistik). Dokumen: docs/R5H46-SUMDA-KENDARAAN.md.
-- EXPRESS SAJA (backend Go pensiun sejak R6A). Lima tabel baru, tiga permission, grant ke role BagRenmin yang sudah ada.
-- Prinsip K43 R5H30 / K23: hanya STRUKTURAL (daftar nilai, rentang, CHECK pemegang, maker-checker, SDL1, FK RESTRICT,
-- indeks unik identitas). Tahap tanggal, aturan impor, dan larangan ubah pemegang lewat PATCH ada di Express.
-- Tanpa CASCADE: kendaraan tidak pernah dihapus fisik. Penjaga safety.js menolak substring "UPDATE ": FK tanpa klausa
-- ON-UPDATE, deskripsi permission tanpa kata itu. Nomor 089: 087 = R5H44, 088 = R5H45 (belum di-merge), 079 dicadangkan R5H15.
-- Kolom bbm = "RANJEN" di DATA R4; arti singkatan belum dipastikan pemilik (label UI "Jenis BBM").

CREATE TABLE sdl_sumda_kendaraan (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 golongan VARCHAR(2) NOT NULL CHECK (golongan IN ('R2','R4')),
 jenis VARCHAR(60) NOT NULL CHECK (length(btrim(jenis)) BETWEEN 2 AND 60),
 merek_tipe VARCHAR(120) NOT NULL DEFAULT '',
 nopol_dinas VARCHAR(20) CHECK (nopol_dinas IS NULL OR length(btrim(nopol_dinas)) BETWEEN 1 AND 20),
 nomor_mesin VARCHAR(40) NOT NULL DEFAULT '',
 nomor_rangka VARCHAR(40) NOT NULL CHECK (length(btrim(nomor_rangka)) BETWEEN 3 AND 40),
 tahun SMALLINT CHECK (tahun BETWEEN 1950 AND 2100),
 cc INTEGER CHECK (cc BETWEEN 1 AND 20000),
 kondisi VARCHAR(12) NOT NULL CHECK (kondisi IN ('Baik','Rusak Ringan','Rusak Berat')),
 bbm VARCHAR(10) CHECK (bbm IN ('PERTAMAX','SOLAR','LAINNYA')),
 kode_barang VARCHAR(10) CHECK (kode_barang ~ '^[0-9]{10}$'),
 nup INTEGER CHECK (nup BETWEEN 1 AND 999999),
 subsatker VARCHAR(120) NOT NULL DEFAULT '',
 luar_satker BOOLEAN NOT NULL DEFAULT FALSE,
 pemegang_personel_id UUID REFERENCES sdl_sumda_personel(id) ON DELETE RESTRICT,
 pemegang_teks VARCHAR(200) NOT NULL DEFAULT '',
 pemegang_jabatan VARCHAR(200) NOT NULL DEFAULT '',
 tanggal_pajak DATE,
 tanggal_stnk DATE,
 jadwal_servis DATE,
 catatan VARCHAR(2000) NOT NULL DEFAULT '',
 status VARCHAR(20) NOT NULL DEFAULT 'Aktif' CHECK (status IN ('Aktif','Perbaikan','Usulan Penghapusan','Dihapus')),
 status_sebelum VARCHAR(10) CHECK (status_sebelum IN ('Aktif','Perbaikan')),
 usulan_alasan VARCHAR(1000) NOT NULL DEFAULT '',
 usulan_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 usulan_at TIMESTAMPTZ,
 decided_by UUID REFERENCES sdl_users(id) ON DELETE RESTRICT,
 decided_at TIMESTAMPTZ,
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 updated_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 -- K10: personel ATAU teks, tidak keduanya (boleh keduanya kosong: belum ada pemegang, R4).
 CONSTRAINT sdl_sumda_kendaraan_pemegang_check CHECK (pemegang_personel_id IS NULL OR pemegang_teks = ''),
 -- K7/R3: Kode Barang dan NUP diisi berpasangan.
 CONSTRAINT sdl_sumda_kendaraan_kode_nup_check CHECK ((kode_barang IS NULL) = (nup IS NULL)),
 CONSTRAINT sdl_sumda_kendaraan_usulan CHECK (status NOT IN ('Usulan Penghapusan','Dihapus')
   OR (status_sebelum IS NOT NULL AND usulan_by IS NOT NULL AND usulan_at IS NOT NULL)),
 -- K15 maker-checker: pemutus bukan pengusul (pola 072).
 CONSTRAINT sdl_sumda_kendaraan_pemutus CHECK ((decided_by IS NULL) = (decided_at IS NULL)
   AND (decided_by IS NULL OR decided_by <> usulan_by)),
 CONSTRAINT sdl_sumda_kendaraan_dihapus CHECK ((status = 'Dihapus') = (decided_by IS NOT NULL))
);
-- K7: identitas unik tanpa peka huruf/spasi di antara kendaraan yang belum Dihapus.
CREATE UNIQUE INDEX sdl_sumda_kendaraan_rangka_uq ON sdl_sumda_kendaraan(lower(regexp_replace(nomor_rangka, '\s', '', 'g'))) WHERE status <> 'Dihapus';
CREATE UNIQUE INDEX sdl_sumda_kendaraan_nopol_uq ON sdl_sumda_kendaraan(lower(regexp_replace(nopol_dinas, '\s', '', 'g'))) WHERE status <> 'Dihapus' AND nopol_dinas IS NOT NULL;
CREATE UNIQUE INDEX sdl_sumda_kendaraan_kode_nup_uq ON sdl_sumda_kendaraan(kode_barang, nup) WHERE status <> 'Dihapus' AND kode_barang IS NOT NULL;
CREATE INDEX sdl_sumda_kendaraan_daftar_idx ON sdl_sumda_kendaraan(status, golongan, lower(jenis));
CREATE INDEX sdl_sumda_kendaraan_pajak_idx ON sdl_sumda_kendaraan(tanggal_pajak) WHERE status IN ('Aktif','Perbaikan') AND tanggal_pajak IS NOT NULL;
CREATE INDEX sdl_sumda_kendaraan_stnk_idx ON sdl_sumda_kendaraan(tanggal_stnk) WHERE status IN ('Aktif','Perbaikan') AND tanggal_stnk IS NOT NULL;
CREATE INDEX sdl_sumda_kendaraan_servis_idx ON sdl_sumda_kendaraan(jadwal_servis) WHERE status IN ('Aktif','Perbaikan') AND jadwal_servis IS NOT NULL;
CREATE INDEX sdl_sumda_kendaraan_pemegang_idx ON sdl_sumda_kendaraan(pemegang_personel_id) WHERE pemegang_personel_id IS NOT NULL;

-- K18: lampiran PDF tersegel SDL_EVIDENCE_KEY di body (mode db) ATAU objek RustFS sd-kd/ di storage_key (mode s3),
-- tidak pernah keduanya (pola 086). Tabel berkas R6C ke-25.
CREATE TABLE sdl_sumda_kendaraan_lampiran (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 kendaraan_id UUID NOT NULL REFERENCES sdl_sumda_kendaraan(id) ON DELETE RESTRICT,
 jenis VARCHAR(16) NOT NULL CHECK (jenis IN ('BA_SERAH_TERIMA','SK_PENGHAPUSAN','STNK','BPKB','LAINNYA')),
 filename VARCHAR(160) NOT NULL,
 size_bytes INTEGER NOT NULL CHECK (size_bytes BETWEEN 1 AND 5242880),
 sha256 CHAR(64) NOT NULL,
 body BYTEA CHECK (body IS NULL OR substring(body FROM 1 FOR 4) = decode('53444c31', 'hex')),
 storage_key TEXT,
 uploaded_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT sdl_sumda_kendaraan_lampiran_kendaraan_uq UNIQUE (id, kendaraan_id),
 CONSTRAINT sdl_sumda_kendaraan_lampiran_payload_check CHECK ((body IS NULL) <> (storage_key IS NULL))
);
CREATE UNIQUE INDEX sdl_sumda_kendaraan_lampiran_storage_key_uq ON sdl_sumda_kendaraan_lampiran(storage_key) WHERE storage_key IS NOT NULL;
CREATE INDEX sdl_sumda_kendaraan_lampiran_idx ON sdl_sumda_kendaraan_lampiran(kendaraan_id, uploaded_at);

-- K11: riwayat serah terima, append-only oleh aplikasi; salah catat -> entri koreksi berlampiran BA.
CREATE TABLE sdl_sumda_kendaraan_pemegang (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 urutan BIGINT GENERATED ALWAYS AS IDENTITY,
 kendaraan_id UUID NOT NULL REFERENCES sdl_sumda_kendaraan(id) ON DELETE RESTRICT,
 asal VARCHAR(12) NOT NULL CHECK (asal IN ('awal','impor','serah_terima','koreksi')),
 tanggal DATE,
 pemegang_personel_id UUID REFERENCES sdl_sumda_personel(id) ON DELETE RESTRICT,
 pemegang_teks VARCHAR(200) NOT NULL DEFAULT '',
 pemegang_jabatan VARCHAR(200) NOT NULL DEFAULT '',
 subsatker VARCHAR(120) NOT NULL DEFAULT '',
 luar_satker BOOLEAN NOT NULL DEFAULT FALSE,
 catatan VARCHAR(1000) NOT NULL DEFAULT '',
 lampiran_id UUID,
 koreksi_dari UUID,
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT sdl_sumda_kendaraan_pemegang_kendaraan_uq UNIQUE (id, kendaraan_id),
 -- Tepat satu: personel ATAU teks.
 CONSTRAINT sdl_sumda_kendaraan_pemegang_isi_check CHECK ((pemegang_personel_id IS NULL) <> (pemegang_teks = '')),
 -- K2/K11: serah terima dan koreksi wajib BA; awal dan impor tanpa BA.
 CONSTRAINT sdl_sumda_kendaraan_pemegang_ba_check CHECK ((asal IN ('serah_terima','koreksi')) = (lampiran_id IS NOT NULL)),
 CONSTRAINT sdl_sumda_kendaraan_pemegang_tanggal_check CHECK (asal IN ('awal','impor') OR tanggal IS NOT NULL),
 CONSTRAINT sdl_sumda_kendaraan_pemegang_koreksi_check CHECK ((asal = 'koreksi') = (koreksi_dari IS NOT NULL)),
 -- BA dan entri yang dikoreksi wajib milik kendaraan yang sama (pola FK komposit 070/072).
 CONSTRAINT sdl_sumda_kendaraan_pemegang_lampiran_fk FOREIGN KEY (lampiran_id, kendaraan_id)
   REFERENCES sdl_sumda_kendaraan_lampiran(id, kendaraan_id) ON DELETE RESTRICT,
 CONSTRAINT sdl_sumda_kendaraan_pemegang_koreksi_fk FOREIGN KEY (koreksi_dari, kendaraan_id)
   REFERENCES sdl_sumda_kendaraan_pemegang(id, kendaraan_id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX sdl_sumda_kendaraan_pemegang_lampiran_uq ON sdl_sumda_kendaraan_pemegang(lampiran_id) WHERE lampiran_id IS NOT NULL;
CREATE INDEX sdl_sumda_kendaraan_pemegang_idx ON sdl_sumda_kendaraan_pemegang(kendaraan_id, urutan);

-- K13: catatan servis append-only + koreksi (pola sdl_sumda_aset_pemeliharaan) + km.
CREATE TABLE sdl_sumda_kendaraan_servis (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 kendaraan_id UUID NOT NULL REFERENCES sdl_sumda_kendaraan(id) ON DELETE RESTRICT,
 tanggal DATE NOT NULL,
 jenis VARCHAR(12) NOT NULL CHECK (jenis IN ('RUTIN','PERBAIKAN','PEMERIKSAAN')),
 uraian VARCHAR(1000) NOT NULL,
 pelaksana VARCHAR(200) NOT NULL DEFAULT '',
 km INTEGER CHECK (km BETWEEN 0 AND 9999999),
 kondisi VARCHAR(12) NOT NULL CHECK (kondisi IN ('Baik','Rusak Ringan','Rusak Berat')),
 jadwal_berikutnya DATE,
 koreksi_dari UUID,
 created_by UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT sdl_sumda_kendaraan_servis_kendaraan_uq UNIQUE (id, kendaraan_id),
 CONSTRAINT sdl_sumda_kendaraan_servis_koreksi_fk FOREIGN KEY (koreksi_dari, kendaraan_id)
   REFERENCES sdl_sumda_kendaraan_servis(id, kendaraan_id) ON DELETE RESTRICT
);
CREATE INDEX sdl_sumda_kendaraan_servis_idx ON sdl_sumda_kendaraan_servis(kendaraan_id, tanggal DESC, created_at DESC);

CREATE TABLE sdl_sumda_kendaraan_riwayat (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 kendaraan_id UUID NOT NULL REFERENCES sdl_sumda_kendaraan(id) ON DELETE RESTRICT,
 dari VARCHAR(20) CHECK (dari IN ('Aktif','Perbaikan','Usulan Penghapusan','Dihapus')),
 ke VARCHAR(20) NOT NULL CHECK (ke IN ('Aktif','Perbaikan','Usulan Penghapusan','Dihapus')),
 catatan VARCHAR(1000) NOT NULL DEFAULT '',
 oleh UUID NOT NULL REFERENCES sdl_users(id) ON DELETE RESTRICT,
 pada TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sdl_sumda_kendaraan_riwayat_idx ON sdl_sumda_kendaraan_riwayat(kendaraan_id, id);

INSERT INTO sdl_permissions(permission_key, description) VALUES
 ('subbagsumda.kendaraan.read', 'Lihat data kendaraan dinas Subbagsumda'),
 ('subbagsumda.kendaraan.manage', 'Catat kendaraan dinas, serah terima pemegang, servis, impor, dan usulan penghapusan'),
 ('subbagsumda.kendaraan.approve', 'Putuskan usulan penghapusan kendaraan dinas')
ON CONFLICT (permission_key) DO NOTHING;

-- K1/K20: pola Inventaris. Role yang belum ada (database baru) dilewati JOIN; seed-bagrenmin membawa hak yang sama.
INSERT INTO sdl_role_permissions(role_key, permission_key)
SELECT r.role_key, p.permission_key
  FROM sdl_roles r
  JOIN (VALUES
    ('br_op_subbagsumda', 'subbagsumda.kendaraan.read'),
    ('br_op_subbagsumda', 'subbagsumda.kendaraan.manage'),
    ('br_staf_subbagsumda', 'subbagsumda.kendaraan.read'),
    ('br_staf_subbagsumda', 'subbagsumda.kendaraan.manage'),
    ('br_kasubbagsumda', 'subbagsumda.kendaraan.read'),
    ('br_kasubbagsumda', 'subbagsumda.kendaraan.manage'),
    ('br_kasubbagsumda', 'subbagsumda.kendaraan.approve'),
    ('br_kabagrenmin', 'subbagsumda.kendaraan.read')
  ) AS p(role_key, permission_key) ON p.role_key = r.role_key
ON CONFLICT (role_key, permission_key) DO NOTHING;
```

**Penjaga dan MANIFEST:**
- `src/migrations/index.js`: tambah `'sql/089_sumda_kendaraan.sql'` setelah 086 dengan komentar `// 087/088 dipesan R5H44/R5H45 (belum di-merge); R5H46: Kendaraan Dinas Subbagsumda.`
  - **Bila R5H44/R5H45 masuk duluan:** cukup rebase; urutan sudah benar.
  - **Bila R5H46 masuk duluan:** 087/088 disisipkan sebelum 089, dan runner menerapkannya pada deploy berikutnya (pola R5H42 R21). Tabelnya tidak beririsan.
- `safety.js`: `FILE_TABLES_SESUDAH_074` tambah `['sdl_sumda_kendaraan_lampiran','body']`. `REVIEWED_*` tidak berubah.
- `src/storage/tabel.js`: tambah `sdl_sumda_kendaraan_lampiran: { prefix: 'sd-kd', column: 'body', segel: 'evidence' }` di urutan terakhir.
- `test/migrations.test.js`, kasus "R5H46 089" (pola 086, `:274–297`):
  - lolos `migrationSafetyIssue`;
  - setiap pernyataan cocok `^(CREATE TABLE SDL_SUMDA_KENDARAAN|CREATE (UNIQUE )?INDEX SDL_SUMDA_KENDARAAN|INSERT INTO SDL_PERMISSIONS|INSERT INTO SDL_ROLE_PERMISSIONS)`;
  - token `SDL_` hanya `SUMDA_KENDARAAN*|SUMDA_PERSONEL|USERS|PERMISSIONS|ROLES|ROLE_PERMISSIONS`;
  - tanpa `CASCADE` dan tanpa `ALTER`;
  - `…_LAMPIRAN_PAYLOAD_CHECK` dan `…_LAMPIRAN_STORAGE_KEY_UQ` ada;
  - `…_PEMUTUS` dan `…_PEMEGANG_BA_CHECK` ada;
  - kasus negatif ditolak: FK `ON UPDATE CASCADE`, `ALTER TABLE sdl_sumda_aset ADD COLUMN …`.
- `test/storage.test.js`: tidak perlu diubah, sudah otomatis.
- **Gladi:** `pg_dump` produksi → database sementara → `--migrate` dua kali (kali kedua harus no-op) → jalankan verify. Lakukan sebelum commit migrasi. **Deploy: ☑ Izinkan migrasi.**

### 5. Otorisasi

- **Engine:** **bukan Engine A (`access/policy`) dan bukan Engine B (`unitwork.permit`).** Dipakai pola Subbagsumda `permit(pool)` → `PERMIT_SQL` (`umum.js:38–47, 94–100`). Sebelum query data, `SELECT EXISTS` memutuskan seluruhnya di SQL:
  - user aktif dan `NOT must_change_password`;
  - anggota unit `subbagsumda`;
  - grant belum dicabut dan belum kedaluwarsa;
  - role aktif dan bukan superadmin, termasuk `NOT EXISTS` user-role superadmin;
  - `role_permissions` memuat permission yang diminta.
- **Guard router:** `AuthorizeOperational` (`requireOperational`, `app.js:112`). Superadmin 403, `must_change_password` 403, CSRF + Origin untuk non-GET, termasuk multipart.
- **Penyaringan di SQL:** K4/K21 menetapkan semua kendaraan berstatus biasa dan scope tidak menyaring baris, jadi tidak ada predikat visibilitas per baris. Filter daftar, pencarian nama pemegang (JOIN), tahap jadwal, rekap (`GROUP BY`), dan pengecualian `Dihapus` semuanya ada di `WHERE`. JS hanya memetakan baris. **Tidak ada penyaringan setelah SELECT.** Komentar berkas menegaskan: bila kelak ada pembatasan per subsatker, predikatnya wajib masuk WHERE.
- **Id silang:**
  - lampiran, servis, dan entri pemegang dibaca dengan `WHERE id=$1 AND kendaraan_id=$2` → 404;
  - FK komposit menolak BA atau koreksi milik kendaraan lain di tingkat DB;
  - objek RustFS diambil **setelah** baris lolos SQL (`lampiran.js:80–84`).
- **Matriks hak:**

| Hak | Permission | Role seed | Rute |
|---|---|---|---|
| Rv | `subbagsumda.kendaraan.read` | `br_op_subbagsumda`, `br_staf_subbagsumda`, `br_kasubbagsumda`, `br_kabagrenmin` | semua GET (kecuali `/impor/contoh`) |
| Mv | `…kendaraan.manage` | op, staf, kasubbag | POST/PATCH, serah terima, servis, lampiran, `aksi` non-putus, `/impor/contoh`; impor = Rv ∧ Mv |
| Av | `…kendaraan.approve` | kasubbag | `setujui_hapus`/`tolak_hapus` |
| — | `laporan.export` + Rv | kasubbag, kabag | `/laporan/ekspor/kendaraan` |

- **Maker-checker** (K2/K15): dicek di WHERE UPDATE + CHECK DB `…_pemutus`:
  - `usulan_by<>aktor`;
  - `pernahMengubahSql` atas event `update`/`lampiran.add`/`lampiran.delete`/`serah_terima`/`servis.add` **sejak `usulan_at`** (**R1**);
  - `SK_PENGHAPUSAN` diunggah sejak usulan, dicek di transaksi yang sama;
  - gagal → 403 `self_review_forbidden`.
- **Audit:** K22 dengan daftar putih kunci, tanpa nopol, nomor mesin/rangka, nama/NRP, nama berkas, maupun catatan.

### 6. Berkas dibuat / diubah

**Backend** (`apps/backend-express/`, kecuali migrasi):
- **Baru:**
  - `../../db/migrations/089_sumda_kendaraan.sql`;
  - `src/modules/subbagsumda/kendaraan.js`, `kendaraan-impor.js`.
- **Diubah:**
  - `src/app.js` (import + mount);
  - `src/modules/subbagsumda/laporan.js`, `ekspor.js`;
  - `src/cli/seed-bagrenmin.js`;
  - `src/migrations/index.js`, `src/migrations/safety.js`;
  - `src/storage/tabel.js`;
  - `test/migrations.test.js`.

**Uji:**
- **Baru:** `verify/r5h46-sumda-kendaraan.js`, `security/scenarios/r5h46.js`.
- **Diubah:**
  - `security/index.js`: x25 setelah baris 113;
  - hitungan 20 → 21 di `verify/r5h32-…:307`, `r5h34-…:363`, `r5h39-…:366`, `r5h40-…:292`, `r5h42-…:600`.

**Frontend** (`apps/frontend/src/`, mengikuti `docs/DESIGN-BRIEF.md`):
- **Baru:** `SumdaKendaraanR5H46.tsx` dengan tab Daftar/Jadwal/Rekap/Impor, detail, form, dialog serah terima, servis, dan aksi. Opsional `SumdaKendaraanImporR5H46.tsx`.
- **`App.tsx`:**
  - `IconName` + path `truck`;
  - modul `kendaraan` di daftar Sumda (sekitar `:195`);
  - `sumdaSubs.logistik.modules` + deskripsi (`:75`);
  - sidebar `['MENU UTAMA',['inventaris','kendaraan']]` (`:635`);
  - cabang render (sekitar `:680`).
- **`SumdaRuangR5H35.tsx`:** blok kendaraan independen, lalu pemeriksaan `tanpaHak` dipecah per blok.
- **`SumdaLaporanR5H32.tsx`:** `MODUL.kendaraan`, `MODUL_LOGISTIK`, kartu/batang `d.kendaraan`.
- **`SumdaAsetR5H31.tsx`:** petunjuk K19.
- `RouteR5H26.ts` tidak diubah, karena slug menu generik.

**Dokumen:**
- API-CONTRACT § R5H46 + catatan aditif § R5H32/§ R6C;
- DEVIATIONS **C26**: temuan T9–T28 + R yang disetujui, **ditulis sebelum kode**, dan baris tabel perubahan kontrak;
- `docs/R2D5-SECURITY-TESTS.md` (x25);
- `apps/backend-express/docs/MIGRATION-PLAN.md` (daftar domain);
- CLAUDE.md, **dengan persetujuan pemilik**: 86 berkas SQL / 156 tabel / suite 44/44 di `main` (88 / 157 / 46/46 bila R5H44/R5H45 sudah masuk), tabel berkas R6C 25;
- dokumen ini.

### 7. Pengujian

#### 7.1 `verify/r5h46-sumda-kendaraan.js`

Data uji berawalan `UJI-R5H46-`. Dihapus di awal dan di akhir dengan urutan anak dulu, karena semua FK RESTRICT. Personel memakai `awalanUji('46')`.

- **A. Hak:**
  - capabilities per akun seed: op, staf, kasubbag, kabag (`canManage:false`), satu akun Binfung (semua `false`), Superadmin 403;
  - validasi strict: kunci asing → 400 `invalid_body`.
- **B. Identitas:**
  - nomor rangka beda spasi/huruf → 409 `nomor_rangka_ganda`;
  - nopol `1 - 16` lawan `1-16` → `nopol_ganda`;
  - Kode+NUP ganda → `kode_nup_ganda`; salah satunya saja → 400;
  - identitas boleh dipakai ulang setelah Dihapus.
- **C. PATCH:** pemegang berbeda → 409 `pakai_serah_terima`; pemegang sama → 200; saat Usulan/Dihapus → 409.
- **D. Serah terima:**
  - tanpa berkas → 400 `one_file_required`; field asing di `data` → 400;
  - sukses → entri `serah_terima` dengan BA, pemegang/subsatker baru, `lampiranId` terikat;
  - personel Tidak aktif/terarsip → 409 `personel_tidak_aktif`;
  - koreksi entri terakhir → pemegang diganti; koreksi entri lama → 409 (R5);
  - dua serah terima paralel dengan `version` sama → tepat satu 409;
  - BA tidak bisa dihapus (`lampiran_tetap`);
  - id entri/BA dari kendaraan lain → 400/404.
- **E. Servis:**
  - kondisi dan jadwal diperbarui; RUTIN tanpa jadwal → 400; tanggal masa depan WIB → 400;
  - koreksi; `koreksiDari` milik kendaraan lain → 400;
  - tahap H-14/JATUH_TEMPO diuji pada batas tengah malam WIB lewat `hariDari()` (`umum.js:25`).
- **F. Pajak/STNK:** H-30 (30 dan 31 hari), jatuh tempo (0 dan −1); kolom NULL tanpa tanda; Usulan/Dihapus tidak masuk `/jadwal`.
- **G. Alur status:**
  - Aktif ⇄ Perbaikan;
  - `usulkan_hapus` dengan alasan < 8 → 400;
  - pengusul memutus → 403;
  - penyunting atau pengunggah sejak usulan → 403; penyunting **sebelum** usulan → boleh (R1);
  - tanpa SK sejak usulan → 409 `lampiran_wajib`;
  - SK di luar status Usulan → 409;
  - tolak → status sebelumnya; Dihapus hanya-baca (PATCH/servis/serah terima/lampiran → 409).
- **H. Impor** (berkas sintetis `buildXlsx` yang meniru `DATA R4`: judul dua baris, baris penomoran, tanda `X`/`-`, "DIT INTEL / LUAR SATKER", nopol "1 - 16", CC "2.400"):
  - pratinjau tidak menulis DB (hitung baris + audit);
  - `sidik` beda → 409 `berkas_berubah`; `harap` basi → 409 `pratinjau_kedaluwarsa`;
  - baru → dua entri `impor`;
  - kendaraan sudah ada → field diperbarui, pemegang **tidak berubah** + peringatan;
  - `golongan_beda`, `kondisi_ganda`/`kondisi_kosong`, `nomor_rangka_kosong`, nomor rangka ganda dalam berkas;
  - NRP pemegang cocok satu personel → tertaut; dua atau nol → teks + peringatan;
  - berkas contoh;
  - **round-trip:** unduhan `Daftar` diimpor ulang → semua baris `sama` (R11);
  - opsional lokal `SDL_R5H46_XLSX=<path>` untuk berkas asli, tidak pernah di-commit (R17).
- **I. Rekap:** angka = hitungan daftar; unduhan `.xlsx` membawa dua sheet; audit `export` ditulis lebih dulu.
- **J. Lampiran:** byte-identik; amplop `SDL1` di DB (mode `db`) atau `storage_key` `sd-kd/` (mode `s3`, bila RustFS dev aktif); PDF terenkripsi → 400; id silang → 404; batas 20 tidak menghitung BA.
- **K. Audit:** metadata hanya kunci daftar putih; tanpa nopol/rangka/mesin/nama/NRP/nama berkas (regex pada `sdl_audit_events`).
- **L. Aditif:** `/laporan/ringkasan.kendaraan` (null tanpa Rv), `register`, ekspor CSV `kendaraan` (header konstanta, tanpa UUID/NRP); `/aset` dan `/dashboard` tidak berubah bentuk.

#### 7.2 Skenario `x25_r5h46_sumda_kendaraan_guard`

Berkas `security/scenarios/r5h46.js`, didaftarkan di `security/index.js` setelah x22. Role uji terisolasi `br_r5h46_*`; capture CAPTCHA dimundurkan seperti `r5h31.js:55`.

- **Guard:** anonim 401 (semua prefix); Superadmin 403, termasuk app demo `demoSuperadminWorkspace`, dan capabilities kosong; `must_change_password` 403.
- **Matriks:** baca-saja (Rv) → semua mutasi 403; Mv tanpa Av → putus 403; Av tanpa Mv → mutasi lain 403; Mv tanpa Rv → impor 403; grant unit lain → 403 dan capabilities kosong.
- **CSRF/Origin:** JSON, multipart serah terima, lampiran, dan impor (tanpa token / Origin asing → 403).
- **Maker-checker:** pengusul dan pengubah sejak usulan ditolak; CHECK DB menolak UPDATE langsung `decided_by=usulan_by`.
- **Id silang:**
  - `/kendaraan/:A/lampiran/:lidB` → 404;
  - `/aset/:asetId/lampiran/:lidKendaraan` → 404 dan sebaliknya;
  - `koreksiDari` milik kendaraan lain → 400.
- **Pencabutan:** pencabutan grant atau permission berlaku seketika.
- **Fail-closed:** `evidenceKey` kosong → unggah dan unduh 503 `evidence_*` (app terpisah, pola `appLain`).
- **Bentuk:** semua respons JSON `no-store`; unduhan memakai header aman (`lampiran.js:98–104`).
- **Hitungan suite:** 43 → **44** di `main`; 46 bila R5H44/R5H45 sudah di-merge.

#### 7.3 Uji mutasi (dijalankan lalu dibatalkan, hasilnya dicatat di C26)

| Mutasi | Harus merah |
|---|---|
| Buang syarat `pernahMengubahSql` di `setujui_hapus` | **hanya x25** |
| Buang `need(P.manage)` sebelum `bacaPdf` di serah terima | x25 (matriks/CSRF) |
| Buang `AND kendaraan_id=$2` di unduh lampiran | x25 (id silang) |
| Izinkan pemegang berubah lewat PATCH | verify C |
| Buang `jenis='SK_PENGHAPUSAN' AND uploaded_at >= usulan_at` | verify G |
| Impor menimpa pemegang kendaraan yang sudah ada | verify H |
| Lupa entri `subbagsumda.kendaraan.read` di `hakModul` | verify L + r5h32 (21 modul) |

#### 7.4 Regresi dan browser

- `npm test`: penjaga migrasi + storage.
- `npm run verify`.
- `node --check` pada berkas yang berubah.
- Verify r5h31 (Inventaris), r5h32 (laporan, 21 modul), r5h34, r5h37 (header ekspor), r5h39, r5h40, r5h42, r6c.
- `bash scripts/security-test-express.sh` → 44/44.
- Frontend `npm run build` (tsc + vite).
- **Browser (HTTPS, akun seed setelah ganti password):**
  - op: tambah, impor `DATA R4` asli dari `panduan/logistik/`, serah terima, servis, usulkan hapus;
  - kasubbag: putus;
  - kabag: hanya baca;
  - dashboard Logistik dengan dan tanpa `inventaris.read`;
  - Laporan ruang Logistik.
- **Harness golden:** rekam ulang `admin/127`–`128` oleh pemilik.

### 8. Urutan kerja (satu irisan tuntas: route → authz → handler → test)

1. Tulis DEVIATIONS **C26** (T9–T28 + keputusan R) **sebelum kode**.
2. Migrasi 089 + MANIFEST + `safety.js` + `tabel.js` + test migrasi → `npm test` hijau → gladi `pg_dump`.
3. `seed-bagrenmin.js`.
4. `kendaraan.js` inti (capabilities, daftar, opsi, POST, detail, PATCH, aksi) + mount + verify A–C, G.
5. Lampiran + serah terima → verify D, J.
6. Servis + jadwal pajak/STNK/servis → verify E, F.
7. Rekap + xlsx → verify I.
8. `kendaraan-impor.js` → verify H (termasuk round-trip).
9. Laporan/ekspor aditif + hitungan 20 → 21 di lima verify → verify L, r5h32, r5h37.
10. Skenario x25 + uji mutasi.
11. Frontend: halaman Kendaraan, App, dashboard Logistik, Laporan, petunjuk Inventaris, sesuai DESIGN-BRIEF.
12. Dokumen (API-CONTRACT, R2D5, MIGRATION-PLAN, CLAUDE.md setelah persetujuan).
13. `/verifikasi`, lalu `/review`.

### 9. Risiko dan keputusan baru untuk pemilik (dengan rekomendasi)

| # | Hal | Rekomendasi |
|---|---|---|
| R1 | Maker-checker: "tidak pernah mengubah kendaraan itu" (dokumen rilis) atau "sejak usulan" (Inventaris, T22) | **Sejak usulan**, ditambah event `serah_terima`/`servis.add`. "Tidak pernah" mengunci Kasubbag tunggal secara permanen |
| R2 | Endpoint `/kendaraan/ringkas` | **Tidak dibuat.** Dashboard memakai `/kendaraan/jadwal` + `/kendaraan?size=5`, permukaan API lebih kecil (T14) |
| R3 | Kode Barang + NUP | **Wajib berpasangan** (CHECK DB) |
| R4 | Kendaraan tanpa pemegang | **Boleh** (cadangan/gudang). Serah terima selalu ke pemegang baru |
| R5 | Koreksi serah terima | Hanya untuk **entri terakhir yang berlaku**, dan menggantikan pemegang sekarang. Entri lama tidak dikoreksi |
| R6 | Saat Usulan Penghapusan | PATCH, servis, dan serah terima **ditolak** (beku, pola aset K40/K41). Unggah SK tetap boleh |
| R7 | Batas 20 lampiran | Berlaku untuk STNK/BPKB/LAINNYA/SK; **BA tidak dihitung** |
| R8 | Jenis lampiran per jalur | BA hanya lewat `/serah-terima`; SK hanya saat Usulan Penghapusan |
| R9 | Impor untuk kendaraan yang sudah ada | Pemegang, subsatker, dan luar satker **tidak diubah** (peringatan); golongan berbeda → galat |
| R10 | Impor PEMEGANG LAMA/SEKARANG | Dua entri `impor` berurutan; NRP/NIP pemegang menautkan hanya bila tepat satu personel Aktif |
| R11 | Unduhan rekap | Sheet `Daftar` berformat `DATA R4` (bisa diimpor ulang) + audit `export` sebelum kirim |
| R12 | CSV Laporan | **Tanpa kolom NRP** (aturan verify r5h37, T18) |
| R13 | Pemilih pemegang | Memakai `/subbagsumda/personel?q=` (`personel.read`, dipegang semua role seed). Tanpa hak itu, hanya isian teks. Tidak ada endpoint personel baru |
| R14 | Normalisasi identitas | Nomor rangka/mesin disimpan **huruf besar tanpa spasi**; nopol hanya dirapikan spasinya |
| R15 | Tanda `X` di impor | KEADAAN tanpa X pada baris baru → galat; dua X → galat; RANJEN tanpa X → kosong |
| R16 | Kode `BB` | Dibaca **Baik**; `B` juga diterima. Mohon konfirmasi |
| R17 | Berkas Excel asli di uji | Verify memakai tiruan sintetis; berkas asli hanya lewat `SDL_R5H46_XLSX` lokal, **tidak di-commit** (berisi nama pejabat) |
| R18 | K19, aset berkategori Kendaraan di produksi | Saya tidak menjalankan query produksi (`ssh` diblokir). Pemilik menjalankan query hanya-baca `SELECT status, count(*) FROM sdl_sumda_aset WHERE kategori='Kendaraan' GROUP BY status;` sebelum deploy. Petunjuk di layar Inventaris tetap dipasang apa pun hasilnya |
| R19 | Urutan merge dengan R5H44/R5H45 | Nomor 089/x25/C26 tetap. Angka CLAUDE.md disesuaikan saat merge; nama berkas **beku** setelah diterapkan di produksi |
| R20 | Hapus lampiran STNK/BPKB/LAINNYA | Hapus fisik oleh pengunggah atau Av, beraudit (pola aset) |
| — | **Masih terbuka, tidak diputuskan:** arti "RANJEN" (sementara kolom `bbm`, label "Jenis BBM"); pajak/STNK plat dinas Polri (kolom opsional, kosong tanpa tanda) | Bila RANJEN ternyata bukan BBM, nama kolom/label perlu migrasi berikutnya. Karena itu sebaiknya dijawab sebelum 089 diterapkan di produksi |

**Risiko teknis:**
- (a) Parser judul dua baris bisa tertipu bila berkas lain menggabungkan sel berbeda. Mitigasinya: galat `kolom_wajib_hilang` + pratinjau.
- (b) Indeks ekspresi `regexp_replace` dan normalisasi JS bisa berbeda untuk spasi Unicode. Mitigasinya: R14 menyimpan nilai sudah ternormal.
- (c) Lima verify lama perlu diubah hitungannya. Kalau terlewat, hasilnya merah, bukan bocor.
- (d) Golden 127/128 merah sampai pemilik merekam ulang.

## Menyimpang dari rencana

Dicatat saat `/implementasi` (2026-12-08); rinciannya di DEVIATIONS C26 "Saat implementasi".

| # | Rencana | Yang dibuat | Alasan |
|---|---|---|---|
| M1 | Migrasi 089 di-commit sekali | Commit 089 pertama dibatalkan (`reset --soft`, belum di-push/diterapkan), dua nama indeks ganda diperbaiki, lalu di-commit ulang | 089 gagal diterapkan (`relation … already exists`). **Disetujui pemilik** 2026-12-08. Penjaga migrasi kini menolak nama indeks ganda |
| M2 | Logika di `kendaraan.js` + `kendaraan-impor.js` | Tambahan `kendaraan-nilai.js` (konstanta, normalisasi, validasi, rumus tahap) | Menghindari impor melingkar dengan `laporan.js`/`ekspor.js` |
| M3 | R11: sheet `Daftar` | Sheet `Daftar R4` dan `Daftar R2` (plus `Rekap`) | Impor berlaku per golongan; satu sheet per golongan bisa diimpor ulang apa adanya |
| M4 | Kode galat menurut rencana | Tambahan `bukan_entri_terakhir` (R5), dan galat baris impor `jenis_kosong`, `teks_tidak_sah`, `bbm_ganda`, `kode_nup_tidak_lengkap`, `kode_nup_tidak_sah` | Pesan yang lebih tepat; tidak mengubah perilaku yang disetujui |
| M5 | Uji mutasi §7.3 tujuh baris | Tiga mutasi x25 saat `/implementasi`, empat mutasi verify saat `/verifikasi`; ketujuhnya merah sesuai harapan | Verify butuh DB dev pada 089 |
| M6 | Dashboard Logistik: pajak/STNK ≤ 30 hari | Ditampilkan sebagai "x pajak · y STNK" (hitungan **tanggal**, dari `/jadwal` `ringkas`); Laporan `pajakStnk30` menghitung **kendaraan** | Konsekuensi R2 (tanpa `/ringkas`): satu kendaraan dengan pajak dan STNK bertanda terhitung dua kali di dashboard |
| M7 | Lampiran memakai komponen Sumda bersama | Bagian lampiran khusus kendaraan (memakai `LampiranPreviewR5F15`) | Komponen bersama tidak bisa mengirim field `jenis` |
| M8 | Saran subsatker statis (ABSEN) | Saran hanya dari `/opsi` | Daftar ABSEN tidak ada di repo |
| M9 | Rencana: baris impor kendaraan Usulan Penghapusan → galat | Baris tanpa perubahan → `sama`; baris yang mengubah → galat | Bertabrakan dengan R11 (round-trip rekap). **Keputusan pemilik** saat `/verifikasi` 2026-12-08 |
