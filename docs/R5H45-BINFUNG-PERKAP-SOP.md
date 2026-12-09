# R5H45 — Subbagbinfung: menu Perkap dan SOP

Status: **/review selesai 2026-12-08, siap PR** (tanpa temuan Wajib). Golden direkam ulang dan CLAUDE.md diperbarui atas
permintaan pemilik. Menunggu persetujuan UI dan push oleh pemilik. Worktree `D88/sdl-binfung`, branch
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

## Rencana Implementasi

Disusun 2026-12-08 (subagent `planner`, dibaca ulang dan dicek di kode). Keputusan L1–L12 tidak diubah; usulan R1–R18 (§ 9)
menunggu pemilik.

> **Temuan yang menggeser rancangan** (dicatat sebelum kode → DEVIATIONS C25):
> 1. **`subbagbinfung.sop.read` sudah ada sejak `003_role_editor.sql:59`** ("Lihat SOP dan regulasi"), bersama
>    `sop.create/.update/.approve`, dan sudah diberikan seed ke keempat role BagRenmin (`src/cli/seed-bagrenmin.js:64-67`).
>    Di Express kunci ini tidak dipakai (registry SOP lama memakai Engine B). L6 jadi **lima permission baru + satu lama** (R1).
> 2. **L8 tidak tercapai lewat API**: hanya Perkap Sah yang bisa dirujuk, dan Perkap Sah terkunci (`kunciDok` → 409) sebelum
>    rujukan dibaca. L8 dijaga CHECK DB + predikat SQL, diuji langsung di DB (R6).
> 3. **Rollback ke image R5H44** (bila R5H44 di-deploy lebih dulu) membuat detail dokumen ber-butir Perkap → 500
>    (`SUMBER['perkap']` undefined) (R2).
> 4. **Impor melingkar** `perkasatfung.js` ↔ `perkasatfung-rujukan.js`: konfigurasi menu harus di modul daun sendiri (§ 5).

### 1. Backend dan arti rollback

**Express saja.** `infra/Caddyfile` meneruskan seluruh `/api/*` ke `api-express`; Go pensiun (R6A) dan tidak pernah punya
Perkasatfung. Caddyfile tidak berubah. `src/app.js`: mount `/subbagbinfung/perkap` dan `/subbagbinfung/sop` di guard
`operational`, mengapit mount Perkasatfung. `/subbagbinfung/sop` tidak bertabrakan dengan registry lama (`/registry/?kind=sop`).

**Rollback = image Express + frontend sebelumnya** (bukan Go). `verify()` hanya memeriksa MANIFEST image itu sendiri, jadi
image lama tetap start di atas 088; `/perkap/*` dan `/sop/*` → 404.

| Image lama di atas 088 | Yang terjadi | Risiko | Mitigasi |
|---|---|---|---|
| Pra-R5H44 (`main` 21cc9c3) | Daftar/detail Perkasatfung memuat Perkap/SOP (tanpa filter hierarki); pemegang `perkasatfung.*` bisa mengubah/mengesahkan Perkap/SOP; audit dan riwayat bertuliskan "Perkasatfung" | Rendah–Sedang: role seed pemegang `perkasatfung.*` = pemegang `perkap.*`/`sop.*`; kerugian pada integritas jejak | (a) gerbang pra-deploy: bandingkan pemegang `perkasatfung.*` vs `perkap.*`/`sop.*` di grant subbagbinfung (R3); (b) umumkan agar Perkap/SOP tidak diubah selama rollback; (c) kueri forensik audit `subject_type='subbagbinfung.perkasatfung'` atas dokumen `hierarki<>'perkadensus'` |
| R5H44 (bila sudah di produksi sendiri) | Di atas + detail dokumen ber-butir Perkap → 500; PUT yang mempertahankan butir Perkap gagal CHECK (transaksi batal, data aman) | Sedang (fungsi rusak, data aman) | R2: deploy R5H44 + R5H45 bersama (087 + 088 satu jendela) |

088 tidak pernah dibalik; setelah diterapkan berkasnya beku.

### 2. Dampak kontrak API

Dicatat di `API-CONTRACT.md` § R5H45 (+ catatan silang § R5H38, § R5H44) dan `DEVIATIONS.md` C25.

| Endpoint | Sebelum | Sesudah |
|---|---|---|
| **Baru** `/subbagbinfung/perkap/*` (18 rute) | — | Bentuk persis `/perkasatfung/*`; hierarki `perkap`, permission `perkap.*`, audit `subbagbinfung.perkap.*` |
| **Baru** `/subbagbinfung/sop/*` (18 rute) | — | Sama; hierarki `sop`, permission `sop.*` |
| `/perkasatfung/*` | Tanpa filter hierarki | **Bentuk tetap**; perilaku dipersempit ke `perkadensus`; id Perkap/SOP → 404 `not_found` |
| `GET /capabilities` | `opsi.hierarki` = [Perkadensus] | Satu entri milik menu itu |
| `GET /rujukan/cari` (ketiga menu) | perpol, dokumen_hukum | + `{sumber:'perkap', sumberLabel:'Perkap', judul:'Perkap No. X Tahun Y', tentang}`, hanya Perkap Sah dan hanya dengan `perkap.read` |
| `POST /`, `PUT /:id/rujukan` | `{sumber:'perpol'\|'dokumen_hukum', id}` | + `{sumber:'perkap', id}`; tidak ada/bukan Sah/beda hierarki/tanpa hak/diri sendiri → 400 `rujukan_tidak_ditemukan`; ganda → 400 `rujukan_ganda` |
| `GET /:id` `item.rujukan[]` | 3 sumber | + `perkap`; `tautan` hanya dengan hak Perkap; `berubah`/`sumberDihapus` selalu false |
| Audit `metadata.sumber` | teks/perpol/dokumen_hukum | + `perkap` |
| Kode galat | — | Tidak ada kode baru (R4) |

### 3. Migrasi 088

**Wajib sebelum menulis berkas** (pelajaran R5H44 672dd36): cek nama constraint di DB dev —
`sdl_binfung_perkasatfung_hierarki_check` (otomatis, 080:17), `sdl_binfung_perkasatfung_rujukan_sumber_check` (otomatis,
087), `sdl_binfung_perkasatfung_rujukan_bentuk_check` (bernama). DROP **tanpa** `IF EXISTS` agar salah nama langsung gagal.

`db/migrations/088_binfung_perkap_sop.sql` (ringkas):
- S1: `ALTER TABLE sdl_binfung_perkasatfung DROP CONSTRAINT …_hierarki_check, ADD CONSTRAINT …_hierarki_check CHECK (hierarki IN ('perkadensus','perkap','sop'))`.
- S2: `ALTER TABLE sdl_binfung_perkasatfung_rujukan ADD COLUMN perkap_id UUID REFERENCES sdl_binfung_perkasatfung(id) ON DELETE RESTRICT`.
- S3: CHECK `sumber` diganti → `IN ('teks','perpol','dokumen_hukum','perkap')`.
- S4: `…_bentuk_check` diganti: tiga cabang lama + `perkap_id IS NULL`, cabang keempat `sumber='perkap'` (perkap_id + salinan judul/tentang terisi, kolom lain NULL).
- S5: `ADD CONSTRAINT …_rujukan_perkap_diri_check CHECK (perkap_id IS NULL OR perkap_id <> perkasatfung_id)`.
- Indeks: unik parsial `…_rujukan_perkap_uq (perkasatfung_id, perkap_id) WHERE perkap_id IS NOT NULL`, `…_rujukan_perkap_idx (perkap_id)`, `sdl_binfung_perkasatfung_hierarki_idx (hierarki, created_at DESC)`.
- Permission `perkap.read/manage/sahkan`, `sop.read` (sudah ada → no-op, R1), `sop.manage/sahkan`; grant pola 080:121-128 untuk dua menu (13 pasangan). `ON CONFLICT DO NOTHING`.

Catatan: tanpa UPDATE/DELETE data; baris lama tetap `perkadensus`; indeks unik nomor (080:35) sudah memuat `hierarki` (L9).
NOT VALID/VALIDATE tidak dipakai (hanya memperlebar, tabel kecil). FK tidak bisa memeriksa `hierarki='perkap' AND status='sah'`
→ diperiksa di SQL saat menyalin (`FOR SHARE`). Hapus Konsep Perkap yang dirujuk mustahil (hanya Sah yang dirujuk; Sah tidak
kembali ke Konsep); RESTRICT sebagai sabuk pengaman.

`safety.js`: `R5H45_SQL` + `REVIEWED_STATEMENTS['sql/088_binfung_perkap_sop.sql']` (array persis, pola 074/078); tidak masuk
`REVIEWED_ALTERS`, jadi ALTER lain di berkas itu ditolak. MANIFEST: baris 088 sesudah 087. `test/migrations.test.js` "R5H45 088":
ALTER persis, pernyataan lain hanya CREATE INDEX/INSERT permission/grant, tanpa CASCADE/UPDATE/DELETE, himpunan permission dan
grant persis, uji mutasi (DROP sah_check, DROP COLUMN, ALTER tabel lain) ditolak. `src/cli/seed-bagrenmin.js`: tambah
`perkap.*`, `sop.manage/.sahkan` (untuk DB baru). `storage/tabel.js` tidak berubah (L12).

### 4. Otorisasi

PERMIT_SQL Binfung (`permitPredikat` di `umum.js`, `hakBaca` di `peraturan.js`) — **bukan Engine A atau B**.

Konfigurasi menu beku `M = {kunci, hierarki, label, hierarkiLabel, P:{read,manage,sahkan}, SUBJEK, argHak}` untuk
perkasatfung/perkap/sop. Semua `need`/`can`/`permitPredikat` memakai `M.P.*`.

**Filter hierarki di SQL pada setiap query** (parameter bind `M.hierarki`): daftar (count + rows) · INSERT (hierarki dari `M`,
kunci body `hierarki` → 400) · `ambilDok` · tahapan/lampiran di detail (JOIN induk + hierarki) · riwayat (EXISTS induk +
hierarki) · `kunciDok` (`WHERE id=$1 AND hierarki=$2 FOR UPDATE`) · `kunciTahap`/`kunciLampiran` (JOIN induk) · UPDATE/DELETE
lapis kedua · lampiran `praCek` · **daftar versi dan unduh berkas** (kini hanya JOIN tahap → ditambah JOIN induk + hierarki;
tidak cocok → 404 sebelum object storage dan sebelum audit unduh). R5: `hakBaca(M)` diulang di WHERE kelima query baca (pola
R5H43 R9), sehingga hak dan hierarki diputus di query yang sama.

**Rujukan sumber Perkap:** `SUMBER` diperumum `{kolom, label, T, argHak, judulSql, aktifSql, urutSql}`; entri lama teks
SQL-nya tetap. `perkap`: `judulSql = 'Perkap No. ' || d.nomor || ' Tahun ' || d.tahun`, `aktifSql = d.hierarki='perkap' AND
d.status='sah'`. Cari: bagian UNION ketiga dengan `hakBaca(perkap)`. Salin: `… AND aktifSql AND hakBaca AND d.id <> $diri …
FOR SHARE OF d`. Detail: CTE `hak` + `pk`, `LEFT JOIN … ON hak.pk AND sk.hierarki='perkap' AND sk.status='sah'`. `bacaButir`/
`tulisDaftar` membaca/menulis `perkap_id`; `metaAudit` + `perkap`; `teksLama` J12 memakai judul salinan. Urutan kunci: dokumen
FOR UPDATE → Perkap FOR SHARE; tanpa deadlock (Perkap Sah yang dikunci FOR UPDATE langsung 409).

### 5. Struktur kode

**Backend — satu cetakan, dipasang tiga kali:**
- **Baru** `perkasatfung-menu.js` (modul daun): `menuDokumen(...)`, `MENU = {perkasatfung, perkap, sop}`, `HIERARKI`, `cekMenu(M)` (menolak objek asing, fail-closed).
- `perkasatfung.js`: `createDokumenRouter(M, deps)` + `alatDokumen(M)`; ekspor `createPerkasatfungRouter`, `createPerkapRouter`, `createSopRouter`. Teks riwayat `M.teksBuat` ("Perkasatfung dibuat (Perkadensus)" tetap persis; "Perkap dibuat", "SOP dibuat"), `${M.label} disahkan …`.
- `perkasatfung-lampiran.js`, `perkasatfung-rujukan.js`: menerima `{M, dok}` (tanpa impor melingkar).
- `app.js`: tiga mount.

**Frontend** (DESIGN-BRIEF):
- `BinfungPerkasatfungR5H38.tsx` (nama tetap, R15): `MenuDokumen` lewat context, `MENU_PERKASATFUNG/PERKAP/SOP`; teks "Perkasatfung" → `m.label`; pesan galat per menu; hierarki dari `caps.opsi.hierarki[0]`.
- `BinfungRujukanR5H44.tsx`: `SumberArsip` + `'perkap'`; teks bantu "Dicari di Perkap (Sah), Perpol, dan Dokumen Hukum…".
- `App.tsx`: modul `perkap` sebelum dan `sop` sesudah Perkasatfung; **hapus** pengalihan `menu==='sop'` (L10); render ketiga menu dengan `key` memuat id menu; `onBukaArsip` + `perkap`.
- `SmartUnitDashboard.tsx:31`: tambah sumber Perkap dan SOP (R9).

Tidak ada dashboard/ringkasan backend lain yang menghitung baris Perkasatfung (grep seluruh `src`).

### 6. Berkas

- **Baru:** `db/migrations/088_binfung_perkap_sop.sql`, `src/modules/subbagbinfung/perkasatfung-menu.js`, `test/binfung-perkap-sop-hierarki.test.js`, `verify/r5h45-binfung-perkap-sop.js`, `security/scenarios/r5h45.js`.
- **Diubah (backend):** `perkasatfung.js`, `perkasatfung-lampiran.js`, `perkasatfung-rujukan.js`, `app.js`, `migrations/index.js`, `migrations/safety.js`, `cli/seed-bagrenmin.js`, `test/migrations.test.js`, `test/binfung-perkasatfung-rujukan-hak.test.js`, `test/perkasatfung-rujukan.test.js`, `security/index.js`.
- **Diubah (frontend):** `BinfungPerkasatfungR5H38.tsx`, `BinfungRujukanR5H44.tsx`, `App.tsx`, `SmartUnitDashboard.tsx`.
- **Dokumen:** API-CONTRACT § R5H45, DEVIATIONS C25, MIGRATION-PLAN, dokumen ini; CLAUDE.md (87 SQL, 152 tabel, 45/45, x24) dengan izin pemilik.
- **Tidak berubah:** Caddyfile, `storage/tabel.js`, registry/unitwork, x17, x23 (dijalankan ulang).

### 7. Pengujian

- **`npm test`:** test 088; `binfung-perkap-sop-hierarki.test.js` (pool tiruan): untuk tiap menu × 16 rute ber-id, setiap SQL ke `sdl_binfung_perkasatfung` memuat predikat `hierarki` dengan parameter `M.hierarki`, permission yang dicek milik `M`, capabilities satu hierarki, `cekMenu` menolak objek asing, bagian cari perkap memuat `hierarki='perkap' AND d.status='sah'` + `hakBaca(perkap)`, salin PUT memuat `d.id <> $diri`. Test hak R5H44 dan `metaAudit` disesuaikan.
- **Verify `r5h45-binfung-perkap-sop.js`** (prefix `UJI-R5H45-`): alur penuh Perkap dan SOP (buat → tahapan → lampiran + versi + unduh → nomor/tahun → sahkan Kasubbag → terkunci); hapus Konsep; nomor 1/2026 boleh di tiga jenis, ganda di jenis sama → 409; daftar tiap menu hanya jenisnya (termasuk `total`); cari: Perkap Sah muncul, Konsep/SOP/Perkadensus tidak; rujukan Perkap dari Perkasatfung dan SOP bertautan; Kabag baca saja; audit per menu; Operator sahkan → 403. Verify r5h38/r5h41/r5h43/r5h44 diulang. Data lama: md5 tabel Perkasatfung sebelum/sesudah 088 di DB dev sama (butuh izin pemilik).
- **Keamanan x24 `r5h45.js`:** (1) guard per menu: anonim, Superadmin, unit lain, tanpa keanggotaan, must_change_password, baca saja, CSRF/Origin — tanpa jejak; (2) **lintas menu**: dokumen Perkap lengkap (tahap, lampiran, 2 versi, butir) lewat **setiap** rute `/perkasatfung/:id` dan `/sop/:id` → 404, `hitung()` termasuk audit `berkas.download` tetap; dan kebalikannya; (3) hak per menu, termasuk role hanya `sop.create/.update/.approve` lama → 403 di seluruh `/sop`; (4) sahkan per menu; (5) rujukan Perkap tanpa `perkap.read` → tidak di cari, salin → 400 tanpa jejak; Konsep/SOP Sah/Perkadensus Sah → kode sama; tanpa tautan/UUID bagi pembaca tanpa hak; ganda → 400; (6) L8 dan CHECK di DB (`BEGIN … ROLLBACK`); (7) Perkap Sah DELETE/PUT rujukan → 409; (8) kunci body `hierarki` → 400.
- **Harness golden:** tidak ada kasus Perkasatfung/Perkap/SOP; n:38–42 (registry `?kind=sop`) tidak terdampak; **n:127 `/admin/permissions` dan n:128 `/admin/roles` berubah** → rekam ulang oleh pemilik (R17).
- **Browser** Edge 1440/390: urutan menu; alur Perkap dan SOP; Perkap Sah dipilih sebagai rujukan lalu "buka ↗"; alamat `/subbagbinfung/sop` membuka SOP baru; Kabag baca saja; dashboard Binfung; persetujuan UI.

### 8. Urutan commit

1. `docs(subbagbinfung): kontrak R5H45 dan C25` (sebelum kode).
2. `feat(subbagbinfung): migrasi 088 …` + safety + MANIFEST + test + seed (didahului cek nama constraint di DB dev).
3. `refactor(subbagbinfung): cetakan router dokumen bertahap + filter hierarki` (hanya Perkasatfung dipasang) + test; x17/x23 hijau.
4. `feat(subbagbinfung): menu Perkap dan SOP` (mount).
5. `feat(subbagbinfung): Perkap Sah sebagai sumber rujukan`.
6. `test(subbagbinfung): verify r5h45`.
7. `test(subbagbinfung): skenario keamanan x24` (suite 45/45).
8. `feat(frontend): menu Perkap dan SOP`.
9. `docs(subbagbinfung): R5H45 selesai` (+ CLAUDE.md bila diizinkan).

### 9. Risiko dan keputusan untuk pemilik

| # | Hal | Usulan |
|---|---|---|
| R1 | `subbagbinfung.sop.read` sudah ada (003) dan dipegang keempat role seed | Pakai yang ada + `sop.manage/.sahkan` baru; gerbang kueri pra-deploy pemegang `sop.read` di grant subbagbinfung. Alternatif: kunci baru `sop_dokumen.*` |
| R2 | Rollback ke image R5H44 membuat detail 500 | Deploy R5H44 + R5H45 bersama (087 + 088 satu jendela "Izinkan migrasi") |
| R3 | Image lama mencampur Perkap/SOP ke Perkasatfung | Diterima (Rendah–Sedang) + gerbang pemegang hak, pengumuman, kueri forensik |
| R4 | Kode `perkasatfung_sah` dll. untuk ketiga menu | Satu kode; pesan per menu di frontend |
| R5 | `hakBaca` diulang di WHERE query baca | Ya |
| R6 | L8 tak tercapai lewat API | CHECK DB + `d.id <> $diri`, diuji di DB |
| R7 | Judul salinan "Perkap No. X Tahun Y" (nomor teks bebas) | Apa adanya |
| R8 | `berubah`/`sumberDihapus` Perkap | Generik (selalu false sekarang) |
| R9 | Dashboard Binfung | Tambah Perkap dan SOP |
| R10 | Tautan lama `/subbagbinfung/sop?id=<registry>` | Membuka SOP baru → "Data tidak ditemukan"; diterima |
| R11 | Kunci `sop.create/.update/.approve` lama di editor role | Di luar cakupan; dicatat C25 |
| R12 | Audit `metadata.sumber` + `perkap` | Diterima, C25 |
| R13 | NOT VALID/VALIDATE | Tidak dipakai |
| R14 | Nama constraint otomatis | Dicek di DB dev sebelum 088 ditulis (baca saja) |
| R15 | Nama berkas komponen frontend tetap | Ya |
| R16 | `hierarki` tanpa trigger kunci | Cukup (tidak ada kode yang menulisnya, body strict, test statis) |
| R17 | Golden n:127/128 berubah | Rekam ulang oleh pemilik |
| R18 | Angka CLAUDE.md | Diperbarui di commit 9 dengan izin pemilik |

## Hasil implementasi (2026-12-08)

| Commit | Isi |
|---|---|
| 978c0b7 | Kontrak § R5H45 + C25 |
| 2860265 | Migrasi 088 + `safety.js` + MANIFEST + test + seed |
| 3f35191 | Cetakan router per menu (`perkasatfung-menu.js`, `alatDokumen(M)`), filter `hierarki` di setiap query, Perkap Sah sebagai sumber rujukan, test pemisahan hierarki |
| d446383 | Mount `/subbagbinfung/perkap` dan `/subbagbinfung/sop` |
| 43f88c6 | `verify/r5h45-binfung-perkap-sop.js` |
| c09b761 | Skenario keamanan x24 |
| a11175a | Frontend: menu Perkap dan SOP, sumber rujukan Perkap, dashboard |

Hasil uji di mesin pengembang (tanpa stack dev):
- `npm test` 121/121.
- Suite keamanan Express **45/45** (x17 dan x23 tetap hijau sesudah refactor; x24 baru).
- Uji mutasi: tanpa filter `hierarki` di `versi`/`unduh` lampiran → test unit merah (6 gagal); tanpa filter di `ambilDok` → x24 merah.
- `npm run build` frontend lulus.

### /verifikasi (2026-12-08, stack dev, image branch ini; sesudahnya container dipulihkan ke image R5H42)

| Gerbang | Hasil |
|---|---|
| Migrasi 088 di DB dev | diterapkan (1 berkas, 86 dilewati) |
| md5 tabel Perkasatfung sebelum/sesudah 088 | identik (dokumen, tahapan, lampiran, versi, riwayat; rujukan identik di luar kolom baru `perkap_id` yang null) |
| verify r5h45 | 81/81 (dua salah skrip uji diperbaiki di ec3d350: `jenis` pada unggah versi, nama tahapan 1 huruf) |
| verify r5h38 / r5h41 / r5h43 / r5h44 | 140 / 121 / 121 / 72, semua lulus |
| `npm test` / `npm run verify` | 121/121 / lulus (paritas email 16/16) |
| Suite keamanan Express | 45/45 |
| Build frontend | lulus |
| Harness golden | direkam ulang atas permintaan pemilik (lihat /review) |

Sebelum /verifikasi (catatan /implementasi): verify r5h45 dan pengulangan verify r5h38/r5h41/r5h43/r5h44,
md5 tabel Perkasatfung sebelum/sesudah 088, browser 1440/390. Golden n:127/128 direkam ulang oleh pemilik (R17).

### Menyimpang dari rencana

- Langkah 3 dan 5 (§ 8) digabung dalam satu commit (3f35191): sumber rujukan Perkap ditulis bersama perumuman `SUMBER`,
  karena test hak R5H44 memeriksa daftar sumber secara utuh. Isi tidak berubah.
- x24: penghapusan Perkap yang dirujuk ditolak DB dengan kode **23001** (`restrict_violation`, karena `ON DELETE RESTRICT`),
  bukan 23503. Constraint-nya tetap `…_rujukan_perkap_id_fkey`. Sumber asing di `…_rujukan` dilaporkan Postgres lewat
  `sumber_check` atau `bentuk_check` (keduanya dilanggar); x24 menerima keduanya.
- Frontend: tombol "buka ↗" pada butir Perkap membuka menu Perkap; `MENU_DOKUMEN_BERTAHAP` di `App.tsx` memetakan id menu.

## /review (2026-12-08)

Tidak ada temuan **Wajib** dari migration-guard maupun security-reviewer.

**Disarankan / catatan (belum dikerjakan, keputusan pemilik):**
- **C1 / R1:** sebelum deploy, jalankan `SELECT role_key FROM sdl_role_permissions WHERE permission_key='subbagbinfung.sop.read'` di
  produksi. Role buatan editor yang memegang `sop.read` (dari 003) dengan grant di subbagbinfung langsung bisa membaca menu SOP baru,
  termasuk mengunduh lampirannya.
- **R2/R3:** deploy R5H44 dan R5H45 bersama dalam satu jendela "Izinkan migrasi" (087 + 088). Image di bawah R5H45 menampilkan
  baris Perkap/SOP di menu Perkasatfung.
- **D1 (rendah):** `kunciTahap` dan `riwayat` diekspor tanpa parameter menu. Sekarang selalu didahului `kunciDok` (aman). Bisa
  dipindah ke `alatDokumen(M)` sebagai lapis kedua.
- **D2 (rendah):** `MENU_DOKUMEN_BERTAHAP[...]` di `App.tsx` memakai indeks objek; `Object.hasOwn` lebih tahan kunci seperti `constructor`.
- Skenario x24 tambahan yang diusulkan: grant `perkap.read` kedaluwarsa, must_change_password di cari/unduh/sahkan, Superadmin di
  cari/PUT rujukan Perkap, balapan PUT rujukan vs sahkan, pemegang `sop.read` saja mengunduh lampiran SOP.

**Golden (atas permintaan pemilik):** dicadangkan dulu (DB dev `D88/_cadangan-db/sdl_root_dev-sebelum-golden-r5h45-20261208.dump`,
golden lama `D88/_cadangan-db/golden-sebelum-r5h45-20261208/`). Dengan image R5H45: `seed-docs` → `capture` (301 kasus, 152/152
endpoint, 130 kasus mutasi dilewati seperti rekaman sebelumnya) → `seed-docs` → `compare` 301/301 cocok, juga dari checkout `sdl-express`.
Berkas berubah: n:127 `/admin/permissions` dan n:128 `/admin/roles` (6 permission baru); n:077 overview 90 hari dan n:107 pelacakan
disposisi (bergantung waktu: tenggat fixture kini lewat); n:048 workflow registry (golden lama masih berisi respons galat basi).
134 berkas kasus mutasi lama dipertahankan. Sesudahnya DB dev dipulihkan dari cadangan dan container kembali ke image R5H42.

## Penyesuaian menu atas permintaan pemilik (2026-12-08, sesudah demo browser)

Pemilik menyetujui UI R5H45 dan meminta menu Subbagbinfung dirapikan (frontend saja, tanpa perubahan backend/data):
- Urutan: **Dokumen Hukum → Perpol → Perkap → Perkasatfung → SOP → RB & SPIP → ABK** (L1 semula: Perkap di atas Perkasatfung,
  Dokumen Hukum dan Perpol di bawah SOP).
- Ikon berbeda per menu: Dokumen Hukum `archive`, Perpol `shield`, Perkap `fileCheck`, Perkasatfung `book`, SOP `clipboard`,
  RB & SPIP `target`, ABK `layers`.
- Menu **PID**, **Program Pembinaan Fungsi**, dan **Pembinaan & Evaluasi Organisasi** dihapus dari sidebar dan dashboard Binfung
  ("tidak dipakai"). Data registry `kind=pid/pembinaan/evaluasi` dan endpoint-nya **tidak** dihapus; alamat lama jatuh ke dashboard
  unit. RB & SPIP dan ABK dipertahankan.

