# R5H45 — Subbagbinfung: menu Perkap dan SOP

Status: **/fitur selesai 2026-12-08, menunggu /rencana.** Belum ada kode. Worktree `D88/sdl-binfung`, branch
`feat/r5h45-binfung-perkap-sop`, dibuat dari `feat/r5h44-perkasatfung-rujukan` 4ac79df (butuh tabel rujukan 087).
Migrasi **088**, skenario keamanan **x24**, DEVIATIONS **C25**.

## Kebutuhan (kata pemilik)

1. "kita lanjut membuat untuk menu perkap diatas menu perkasatfung, lalu SOP dibawah menu perkasatfung"
2. "proses dan isinya juga sama dengan perkasatfung ya hanya jenisnya aja kalau tadi perkadensus, ya ini hirarkinya SOP
   dan perkap"

Jawaban klarifikasi (2026-12-08):
- Hak akses: **sama dengan Perkasatfung, tapi hak per menu**.
- Rujukan: **Perkap yang sudah Sah** ikut muncul di kotak cari Rujukan.
- Data SOP lama (registry sebelum R5H38): **biarkan tersembunyi**; menu SOP baru mulai kosong.
- Nomor: **unik per jenis** (Perkadensus No. 1/2026 dan SOP No. 1/2026 boleh berdampingan).

## Keputusan

| # | Topik | Keputusan | Sumber |
|---|---|---|---|
| L1 | Penempatan | Sidebar Subbagbinfung: **Perkap** → Perkasatfung → **SOP** → Dokumen Hukum → Perpol → menu lain. Alamat `/subbagbinfung/perkap?id=…` dan `/subbagbinfung/sop?id=…` | Pemilik (1) |
| L2 | Proses dan isi | Persis Perkasatfung: identitas (nomor, tahun, tentang), rujukan R5H44, status Konsep → Dalam Proses → Sah, tahapan rapat/naskah, lampiran berversi + jenis lampiran rapat + daftar periksa, Sahkan, riwayat, hapus Konsep tanpa tahapan. Batas sama (tahapan, lampiran, versi, rujukan) | Pemilik (2) |
| L3 | Hierarki | Nilai baru **`perkap`** (label "Perkap") dan **`sop`** (label "SOP") di kolom `hierarki` yang sudah ada. Diisi server dari menu, tampil terkunci di formulir seperti "Perkadensus" sekarang | Pemilik (2) |
| L4 | Satu tabel | Perkap dan SOP **memakai tabel Perkasatfung yang sama** (dokumen, tahapan, lampiran, versi, riwayat, rujukan). Kolom `hierarki` memang disiapkan R5H38 untuk ini (K4). Kode backend dan frontend satu cetakan, diparameterkan per menu, seperti Perpol/Dokumen Hukum (R5H43 P5) | Usulan |
| L5 | Pemisahan menu | Setiap endpoint menyaring **`hierarki` menu itu di SQL**. Id Perkap yang dibuka lewat `/perkasatfung/:id` (atau sebaliknya) → 404, termasuk tahapan, lampiran, rujukan, sahkan. Endpoint Perkasatfung tidak berubah bentuknya; daftar, cari, dan detailnya kini hanya `perkadensus` | Usulan (wajib keamanan) |
| L6 | Hak akses | Enam permission baru: `subbagbinfung.perkap.read/manage/sahkan` dan `subbagbinfung.sop.read/manage/sahkan`. Dibagi persis seperti R5H38: Operator & Staf Subbagbinfung read + manage; Kasubbagbinfung read + manage + sahkan; Kabagrenmin read. Hak satu menu **tidak** memberi akses menu lain | Pemilik |
| L7 | Rujukan dari Perkap | Kotak cari Rujukan (Perkasatfung, Perkap, SOP) menampilkan **Perkap berstatus Sah** berlabel "Perkap", hanya bila pengisi punya `subbagbinfung.perkap.read`. Salinan judul = "Perkap No. <nomor> Tahun <tahun>" + tentang; tautan ke menu Perkap. Perkap Konsep/Dalam Proses tidak muncul. SOP dan Perkadensus **tidak** menjadi sumber rujukan | Pemilik |
| L8 | Merujuk diri sendiri | Perkap tidak bisa merujuk dirinya sendiri (400 `rujukan_tidak_ditemukan`) | Usulan |
| L9 | Nomor unik | Nomor + tahun unik **per jenis** — indeks unik `(hierarki, nomor, tahun)` yang sudah ada | Pemilik |
| L10 | SOP lama | Data registry `kind='sop'` tetap tersembunyi dan utuh. Pengalihan alamat lama `menu=sop` → Perkasatfung (R5H38 K2) **dicabut**: alamat `sop` kini membuka menu SOP baru | Pemilik + konsekuensi |
| L11 | Riwayat dan audit | Teks riwayat memakai label menu ("Perkap dibuat", "SOP disahkan", …). Audit `subject_type` per menu: `subbagbinfung.perkap` / `subbagbinfung.sop` (Perkasatfung tetap `subbagbinfung.perkasatfung`) | Usulan |
| L12 | Berkas | Lampiran Perkap/SOP masuk tabel versi yang sama, prefix R6C `bf-ps` yang sama. Akses berkas mengikuti hak menu dokumen induknya | Usulan |

## Alur

```
Sidebar Binfung ─► Perkap ─► daftar (hanya hierarki perkap) ─► Buat ─► Konsep
                                                       ─► tahapan + lampiran ─► Dalam Proses
                                                       ─► nomor + tahun ─► Sahkan (Kasubbagbinfung) ─► Sah, terkunci
                                                                            └► muncul di kotak cari Rujukan (L7)
               ─► Perkasatfung (Perkadensus, tidak berubah)
               ─► SOP  ─► alur sama, tidak menjadi sumber rujukan
```

## Backend yang melayani

Express saja (Go pensiun sejak R6A). `infra/Caddyfile` meneruskan seluruh `/api/*` ke `api-express`; tidak ada perubahan
Caddyfile.

## Endpoint baru / berubah

| Prefix | Status | Isi |
|---|---|---|
| `/api/v1/subbagbinfung/perkap/*` | **Baru** | Salinan persis rute Perkasatfung (capabilities, daftar, detail, POST, PATCH, DELETE, sahkan, tahapan, lampiran, riwayat, rujukan/cari, PUT rujukan) dengan hierarki `perkap` dan permission `perkap.*` |
| `/api/v1/subbagbinfung/sop/*` | **Baru** | Sama, hierarki `sop`, permission `sop.*` |
| `/api/v1/subbagbinfung/perkasatfung/*` | **Bentuk tetap**, perilaku dipersempit | Semua query kini menyaring `hierarki='perkadensus'` (L5). Hasil cari rujukan bisa berisi butir `sumber:'perkap'` (L7) |
| `GET …/rujukan/cari`, `PUT …/:id/rujukan`, `POST /` | Berubah | Sumber `perkap` diterima: `{sumber:'perkap', id}`; detail butir `sumber:'perkap'`, `sumberLabel:'Perkap'`, `tautan.menu:'perkap'` |

Semua perubahan dicatat di `apps/backend-express/docs/API-CONTRACT.md` § R5H45.

## Migrasi 088

`db/migrations/088_binfung_perkap_sop.sql` (perkiraan, dirinci di /rencana):
- `sdl_binfung_perkasatfung.hierarki`: CHECK `= 'perkadensus'` diganti `IN ('perkadensus','perkap','sop')`
  (DROP/ADD CONSTRAINT bernama — butuh entri baru di daftar ALTER yang ditinjau `safety.js`). Default tetap `perkadensus`.
- `sdl_binfung_perkasatfung_rujukan`: kolom baru `perkap_id UUID NULL REFERENCES sdl_binfung_perkasatfung(id)`
  (RESTRICT); CHECK `sumber` dan `…_bentuk_check` diganti agar menerima `perkap` (tepat satu kolom sumber terisi);
  CHECK `perkap_id <> perkasatfung_id`; indeks unik parsial `(perkasatfung_id, perkap_id)`.
- Enam permission + grant ke `br_op_subbagbinfung`, `br_staf_subbagbinfung`, `br_kasubbagbinfung`, `br_kabagrenmin` (L6).
- Tanpa UPDATE/DELETE data. Data Perkasatfung yang ada tetap `perkadensus`.

Pemeriksaan bahwa `perkap_id` menunjuk dokumen berhierarki `perkap` dan berstatus Sah dilakukan di SQL saat menyimpan
(FK saja tidak bisa memeriksa kolom lain).

## Otorisasi

Bukan engine A atau B: Binfung memakai `PERMIT_SQL`/`permitPredikat` (`subbagbinfung/umum.js`), sama seperti R5H38–R5H44.
- Setiap rute: `need(<menu>.read|manage|sahkan)` lewat SQL, dan setiap query dokumen menambah `p.hierarki = $menu`.
- Cari dan simpan rujukan sumber `perkap`: `hakBaca(perkap.read)` + `hierarki='perkap'` + `status='sah'` di SQL, dengan
  `FOR SHARE` saat menyalin (pola R5H44). Detail tanpa hak Perkap → salinan judul tanpa tautan/id (J6 R5H44).
- Lampiran: unduh/unggah menegakkan hak menu dokumen induk, bukan hak Perkasatfung.

## Rencana uji

- **Verify** `verify/r5h45-binfung-perkap-sop.js` (stack dev, prefix `UJI-R5H45-`): alur lengkap Perkap dan SOP (buat →
  tahapan → lampiran → sahkan → terkunci); nomor sama boleh di jenis berbeda dan ditolak di jenis yang sama; daftar tiap
  menu hanya berisi jenisnya; Perkap Sah muncul di cari Rujukan, Konsep tidak, SOP tidak; rujukan ke Perkap tersimpan dan
  bertautan; Perkap tidak bisa merujuk dirinya. Verify r5h38/r5h44 dijalankan ulang (Perkasatfung tidak berubah).
- **Skenario keamanan x24**: guard per menu (anonim, Superadmin, unit lain, tanpa keanggotaan, baca saja, must_change_password,
  CSRF/Origin); **lintas menu**: id Perkap lewat `/perkasatfung/:id` dan `/sop/:id` (detail, PATCH, sahkan, tahapan, lampiran
  unduh/unggah, rujukan) → 404 tanpa jejak, dan sebaliknya; hak Perkasatfung saja tidak membuka Perkap/SOP; `sahkan` per
  menu; cari Rujukan tanpa `perkap.read` tidak menampilkan Perkap dan menyalin → 400 tanpa jejak; Perkap non-Sah dan
  dirinya sendiri ditolak; migrasi 088 tidak mengubah data lama.
- **Penjaga migrasi** (`npm test`): manifes 088, ALTER yang ditinjau di `safety.js`, tanpa CASCADE.
- **Harness golden**: tidak terdampak (tidak ada kasus Binfung Perkasatfung); perekaman ulang tetap tugas pemilik.
- **Browser**: menu urut Perkap → Perkasatfung → SOP; alur Perkap/SOP; Perkap Sah dipilih sebagai rujukan di Perkasatfung;
  screenshot 1440/390; persetujuan UI pemilik.

## Di luar cakupan

- SOP dan Perkadensus sebagai sumber rujukan (hanya Perkap Sah, L7).
- Memindahkan atau menampilkan data SOP lama (registry), L10.
- Perbedaan proses antar jenis (alur, batas, jenis tahapan berbeda) — kalau nanti dibutuhkan, rilis terpisah.
- Perkap dari luar (Perkap Mabes yang sudah terbit) sebagai arsip seperti Perpol — menu ini untuk Perkap yang disusun
  dengan tahapan.
