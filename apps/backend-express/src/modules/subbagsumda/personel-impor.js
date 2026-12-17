import { createHash } from 'node:crypto'

import { withTransaction } from '../../db.js'
import { contentDisposition, readSingleFile } from '../../http/multipart.js'
import { BODY_LIMITS } from '../../http/payload.js'
import { buildXlsx } from '../../http/xlsx.js'
import { BacaError, bacaXlsx } from '../../http/xlsx-baca.js'
import { respond } from '../subbagren/shared.js'
import { SET_OPSI, SET_PILIHAN, kodeOpsi } from './personel-opsi.js'
import { ISIAN_NOMOR, KOLOM_IMPOR, cariJudul, modeNomor, normJudul, normalisasiBaris } from './personel-normalisasi.js'
import { HttpError, USIA_PENSIUN, makeHandle, pensiunDariLahir, teks } from './umum.js'

/**
 * R5H33: impor Excel "DATA KGB DAN SL" ke Master Personel (K1, K5–K9, K30, K31, K36–K39, K44).
 *
 *   GET  /api/v1/subbagsumda/personel/impor/contoh                                C+U -> .xlsx judul kolom + petunjuk
 *   POST /api/v1/subbagsumda/personel/impor?mode=pratinjau[&sheet=]               C+U multipart `file` -> ringkasan (TIDAK menulis DB)
 *   POST /api/v1/subbagsumda/personel/impor?mode=simpan&sidik=&harap=[&sheet=]    C+U berkas yang sama -> satu transaksi
 *
 * Hak diperiksa SEBELUM body dibaca. Berkas tidak disimpan di server: langkah simpan mengunggah ulang berkas yang
 * sama (sidik SHA-256, 409 berkas_berubah) dan menghitung ulang klasifikasi di dalam transaksi (409
 * pratinjau_kedaluwarsa bila berbeda dari yang dilihat pemakai). Baris galat tidak disimpan (K7).
 * K30: sel kosong tidak menghapus nilai tersimpan; kolom yang tidak ada di berkas tidak disentuh.
 * K31/K19: personel baru berstatus Aktif; tanggal pensiun = tanggal lahir + 60 bila kolom TANGGAL LAHIR terisi
 * (K32, pemilik 2026-12-03), selainnya kosong ("perlu dilengkapi"); status personel lama tidak pernah diubah impor.
 *
 * R5H37 (K6, R6–R8): nomor = NRP atau NIP (tepat satu). Kunci pencocokan `nrp:<nomor>` / `nip:<nomor>`; nomor yang
 * tersimpan di KOLOM LAIN -> galat `nomor_beda_kolom` (tidak dipindah diam-diam, tidak dibuat ganda). Nomor baru wajib
 * format K4 (`nrp_tidak_sah`/`nip_tidak_sah`); nomor lama tidak standar yang sudah ada di DB tetap dicocokkan.
 * `galat[]`/`perubahan[]`: `nrp` = nomor yang terisi (nama kunci R5H33 dipertahankan) + `nomorJenis` 'NRP'|'NIP'.
 */

export const SHEET_BAWAAN = 'DATA KGB DAN SL'
export const MAKS_BERKAS = 5 << 20 // K7 (K29 gugur)
export const MAKS_BARIS = 5000
const MAKS_GALAT = 1000 // K44
const MAKS_PERINGATAN = 1000 // R5H56 K9
/**
 * R5H56 review S2 (pemilik 2026-12-17): paling banyak 100 pilihan BARU per daftar per impor. Nilai baru berikutnya
 * (urutan baris Excel) -> peringatan `pilihan_baru_terlalu_banyak`, kolomnya dilewati. Mencegah satu berkas membanjiri daftar.
 */
export const MAKS_PILIHAN_BARU = 100
/**
 * R5H56: isian yang nilai barunya otomatis masuk daftar (K4): [isian, kunci masterBaru, set_key, prefiks kode].
 * Jabatan/Bagian sejak R5H33; Dik* sejak R5H56. Agama dan Pangkat pertama TIDAK (K9: tak dikenal -> peringatan).
 */
const OTOMATIS = Object.freeze([
  ['jabatan', 'jabatan', SET_OPSI.jabatan.key, SET_OPSI.jabatan.prefix],
  ['bagian', 'bagian', SET_OPSI.bagian.key, SET_OPSI.bagian.prefix],
  [SET_PILIHAN.dikpol.isian, 'dikpol', SET_PILIHAN.dikpol.key, SET_PILIHAN.dikpol.prefix],
  [SET_PILIHAN.dikbang.isian, 'dikbang', SET_PILIHAN.dikbang.key, SET_PILIHAN.dikbang.prefix],
  [SET_PILIHAN.dikum.isian, 'dikum', SET_PILIHAN.dikum.key, SET_PILIHAN.dikum.prefix],
])
/** R5H56 K13: nilai daftar minimal 2 karakter dan memuat huruf/angka (CHECK 047 menolak 1 karakter; "-" bukan pilihan). */
const bermakna = (v) => [...v].length >= 2 && /[\p{L}\p{N}]/u.test(v)
const MAKS_PERUBAHAN = 50
const SAFE_NAME = /^[\p{L}\p{N} ._()\-,]{1,150}\.xlsx$/iu
const KUERI = new Set(['mode', 'sheet', 'sidik', 'harap'])
const kunciNrp = (s) => s.trim().toLowerCase()
/** R5H37: jenis + nomor yang terisi. */
const jenisNomor = (n) => (n.nip ? 'NIP' : 'NRP')
const nomorDari = (n) => n.nip ?? n.nrp
const kunciNomor = (n) => `${jenisNomor(n)}:${kunciNrp(nomorDari(n))}`

const handle = makeHandle({ sdl_sumda_personel_nrp_aktif_idx: 'duplicate_nrp', sdl_sumda_personel_nip_aktif_idx: 'duplicate_nip' })

/** Berkas -> {sheet, sheets, kolom, baris:[{baris,nilai,ada}], galat:[]}. Tanpa menulis DB. */
async function urai(db, buf, namaSheet) {
  let x
  try {
    x = bacaXlsx(buf, { sheet: namaSheet, maxBaris: MAKS_BARIS + 11 })
  } catch (e) {
    if (e instanceof BacaError) {
      if (e.code === 'terlalu_banyak') throw new HttpError(413, 'terlalu_banyak')
      throw new HttpError(400, e.code, e.extra)
    }
    throw new HttpError(400, 'bukan_xlsx')
  }
  const judul = cariJudul(x.rows)
  const judulKolom = new Map([...x.rows.get(judul.barisJudul).entries()].map(([c, s]) => [c, normJudul(s.v)]))
  const kodePolri = new Set((await db.query('SELECT code FROM sdl_polri_rank_master WHERE is_active')).rows.map((r) => r.code))
  const ctx = { peta: judul.peta, judulKolom, kodePolri, date1904: x.date1904, modeNomor: modeNomor(judul.peta) }
  const kolomNomor = [...judul.peta].filter(([, f]) => ISIAN_NOMOR.includes(f)).map(([c]) => c)
  const baris = []
  const galat = []
  const nomor = [...x.rows.keys()].filter((r) => r > judul.barisJudul).sort((a, b) => a - b)
  for (const r of nomor) {
    const sel = x.rows.get(r)
    if (![...judul.peta.keys()].some((c) => sel.has(c))) continue // baris kosong pada kolom yang dipakai
    if (baris.length + galat.length >= MAKS_BARIS) throw new HttpError(413, 'terlalu_banyak')
    const h = normalisasiBaris(sel, ctx)
    if (h.galat) galat.push({ baris: r, nrp: kolomNomor.map((c) => sel.get(c)?.v).find(Boolean) || undefined, ...h.galat })
    else baris.push({ baris: r, nilai: h.nilai, ada: h.ada, standar: h.standar, kgbTidakSah: h.kgbTidakSah, mentah: h.mentah })
  }
  // K9: NRP (atau NIP, R5H37) ganda di dalam berkas -> semua barisnya galat. Dikelompokkan per NOMOR tanpa jenis kolom
  // (review D2): nomor yang sama sebagai NIP di satu baris dan NRP di baris lain juga ganda, bukan dua personel baru.
  const kelompok = new Map()
  for (const b of baris) { const k = kunciNrp(nomorDari(b.nilai)); kelompok.set(k, [...(kelompok.get(k) ?? []), b]) }
  const sah = []
  for (const [, g] of kelompok) {
    if (g.length === 1) { sah.push(g[0]); continue }
    for (const b of g) {
      const lain = g.map((o) => o.baris).filter((n) => n !== b.baris)
      const j = jenisNomor(b.nilai)
      galat.push({ baris: b.baris, nrp: nomorDari(b.nilai), nomorJenis: j, kode: j === 'NIP' ? 'nip_ganda' : 'nrp_ganda', kolom: j, barisLain: lain.slice(0, 5), barisLainJumlah: lain.length })
    }
  }
  galat.sort((a, b) => a.baris - b.baris)
  sah.sort((a, b) => a.baris - b.baris)
  // R5H56: judul kolom per isian, untuk `kolom` di peringatan.
  const judulIsian = new Map([...judul.peta].map(([c, f]) => [f, judulKolom.get(c)]))
  return {
    sheet: x.sheet, sheets: x.sheets, baris: sah, galat, judulIsian,
    kolom: { dikenali: judul.dikenali, diabaikan: judul.diabaikan, opsionalHilang: judul.opsionalHilang.filter((f) => !ISIAN_NOMOR.includes(f)) },
    jumlahBaris: sah.length + galat.length,
  }
}

/** Klasifikasi baru/berubah/sama + master baru. `lock` = di dalam transaksi simpan (FOR UPDATE). */
async function klasifikasi(db, hasil, KOLOM_ISIAN, { lock = false } = {}) {
  const isian = Object.keys(KOLOM_ISIAN)
  const tgl = new Set(['tmtPangkatPertama', 'tanggalPensiun', 'tanggalLahir', 'tmtPangkatTerakhir', 'tmtMds', 'tmtPangkatPerwira', 'tmtKgb'])
  // R5H37: cari di KEDUA kolom; kunci = jenis kolom tempat nomor tersimpan + nomor.
  const nomor = [...new Set(hasil.baris.map((b) => kunciNrp(nomorDari(b.nilai))))]
  const ada = (await db.query(
    `SELECT id::text, CASE WHEN nip IS NOT NULL THEN 'NIP:' || lower(btrim(nip)) ELSE 'NRP:' || lower(btrim(nrp)) END AS k,
            deleted_at IS NOT NULL AS arsip, version,
            ${isian.map((k) => `${KOLOM_ISIAN[k]}${tgl.has(k) ? '::text' : ''} AS "${k}"`).join(',')}
       FROM sdl_sumda_personel WHERE lower(btrim(nrp)) = ANY($1) OR lower(btrim(nip)) = ANY($1)
      ORDER BY id${lock ? ' FOR UPDATE' : ''}`, [nomor])).rows
  const aktif = new Map(ada.filter((r) => !r.arsip).map((r) => [r.k, r]))
  const terarsip = new Set(ada.filter((r) => r.arsip).map((r) => r.k))
  const tukar = (k) => (k.startsWith('NIP:') ? `NRP:${k.slice(4)}` : `NIP:${k.slice(4)}`)
  // R5H56: tujuh daftar dimuat sekali (di dalam transaksi saat simpan, risiko 9). Kunci = set_key.
  const SET_AGAMA = SET_PILIHAN.agama.key
  const SET_PP = SET_PILIHAN.pangkatPertamaTambahan.key
  const master = new Map([...OTOMATIS.map((o) => o[2]), SET_AGAMA, SET_PP].map((k) => [k, new Map()]))
  for (const r of (await db.query('SELECT set_key, name FROM sdl_opsi_dropdown WHERE set_key = ANY($1)', [[...master.keys()]])).rows) {
    master.get(r.set_key).set(r.name.toLowerCase(), r.name)
  }
  const masterBaru = Object.fromEntries(OTOMATIS.map((o) => [o[1], new Map()]))
  const out = { baru: [], berubah: [], sama: 0, galat: [...hasil.galat], peringatan: [], masterBaru }
  const judulDari = (f) => hasil.judulIsian?.get(f) ?? f
  for (const b of hasil.baris) {
    const k = kunciNomor(b.nilai)
    const cur = aktif.get(k)
    const j = jenisNomor(b.nilai)
    const g = (kode) => out.galat.push({ baris: b.baris, nrp: nomorDari(b.nilai), nomorJenis: j, kode, kolom: j })
    if (!cur) {
      // R7: nomor sudah tersimpan di kolom lain (mis. PNS lama tanpa jenis masih di NRP) -> perbaiki lewat formulir.
      if (aktif.has(tukar(k))) { g('nomor_beda_kolom'); continue }
      if (terarsip.has(k)) { g(j === 'NIP' ? 'nip_terarsip' : 'nrp_terarsip'); continue }
      if (!b.standar) { g(j === 'NIP' ? 'nip_tidak_sah' : 'nrp_tidak_sah'); continue } // K4: nomor BARU wajib standar
    }
    // R5H39 R6: kgb di luar format K6 hanya lolos bila persis sama dengan nilai tersimpan (tidak mengubah apa pun).
    if (b.kgbTidakSah && (!cur || cur.kgb !== b.nilai.kgb)) { out.galat.push({ baris: b.baris, nrp: nomorDari(b.nilai), nomorJenis: j, kode: 'kgb_tidak_sah', kolom: 'KGB' }); continue }
    const nilai = { ...b.nilai }
    // R5H56 K9/K13: peringatan tidak menghentikan baris; kolom yang diperingatkan tidak ditulis (semantik K30). Tanpa nilai.
    const awas = (kode, f) => out.peringatan.push({ baris: b.baris, nrp: nomorDari(b.nilai), nomorJenis: j, kode, kolom: judulDari(f) })
    for (const [f, kunci, set] of OTOMATIS) {
      if (!nilai[f]) continue
      const kanon = master.get(set).get(nilai[f].toLowerCase()) ?? masterBaru[kunci].get(nilai[f].toLowerCase())
      if (kanon) { nilai[f] = kanon; continue }
      if (cur && cur[f] === nilai[f]) continue // sama dengan tersimpan: tidak mengubah apa pun, tidak menambah daftar (R2)
      if (!bermakna(nilai[f])) { awas('pilihan_tidak_sah', f); delete nilai[f]; continue }
      if (masterBaru[kunci].size >= MAKS_PILIHAN_BARU) { awas('pilihan_baru_terlalu_banyak', f); delete nilai[f]; continue }
      masterBaru[kunci].set(nilai[f].toLowerCase(), nilai[f])
    }
    // R5H56 K9: Agama (alias sudah kanonik atau mentah) dan Pangkat pertama mentah dicocokkan dengan daftar Superadmin.
    const mentah = b.mentah ?? {}
    const agama = Object.hasOwn(mentah, 'agama') ? mentah.agama : nilai.agama
    if (agama) {
      const kanon = master.get(SET_AGAMA).get(agama.toLowerCase())
      if (kanon) nilai.agama = kanon
      else if (cur && cur.agama === agama) nilai.agama = agama
      else { awas('pilihan_tidak_dikenal', 'agama'); delete nilai.agama }
    }
    if (Object.hasOwn(mentah, 'pangkatPertama')) {
      // R3: daftar tambahan khusus PNS; pangkat pertama Polri yang tidak dikenal rank master juga peringatan.
      const kanon = nilai.jenis === 'PNS' ? master.get(SET_PP).get(mentah.pangkatPertama.toLowerCase()) : undefined
      if (kanon) nilai.pangkatPertama = kanon
      else if (!(cur && cur.pangkatPertama === mentah.pangkatPertama && cur.jenis === nilai.jenis)) awas('pilihan_tidak_dikenal', 'pangkatPertama')
    }
    // K31/K32 (pemilik 2026-12-03): tanggal pensiun = lahir + 60, otomatis tetapi bisa dikoreksi lewat form. Diisi
    // untuk personel baru, atau bila tanggal pensiun masih kosong, atau bila tanggal lahir di berkas BERBEDA dari yang
    // tersimpan. Koreksi manual tidak ditimpa selama tanggal lahirnya tetap.
    const pensiun = pensiunDariLahir(nilai.tanggalLahir)
    if (pensiun && (!cur || !cur.tanggalPensiun || cur.tanggalLahir !== nilai.tanggalLahir)) nilai.tanggalPensiun = pensiun
    if (!cur) { out.baru.push({ baris: b.baris, nilai }); continue }
    const gabung = Object.fromEntries(isian.map((f) => [f, cur[f]]))
    const fields = []
    for (const [f, v] of Object.entries(nilai)) {
      if (f === 'nrp' || f === 'nip' || v === '' || v === null || v === undefined) continue // K30; nomor = kunci
      if ((cur[f] ?? '') !== v) { fields.push({ kolom: f, lama: cur[f] ?? '', baru: v }); gabung[f] = v }
    }
    if (fields.length) out.berubah.push({ baris: b.baris, id: cur.id, version: cur.version, nrp: nomorDari(b.nilai), nomorJenis: j, gabung, fields })
    else out.sama++
  }
  out.galat.sort((a, b) => a.baris - b.baris)
  out.peringatan.sort((a, b) => a.baris - b.baris)
  return out
}

// R5H56 (aditif): `peringatan` ikut ringkasan, tetapi TIDAK masuk `harap` (tetap 4 angka).
const ringkasan = (k, jumlahBaris) => ({ baris: jumlahBaris, baru: k.baru.length, berubah: k.berubah.length, sama: k.sama, galat: k.galat.length, peringatan: k.peringatan.length })
const harapDari = (r) => `${r.baru}.${r.berubah}.${r.sama}.${r.galat}`

/**
 * R5H56 review S1: kode deterministik (prefiks + md5 nama) bisa sudah dipakai pilihan yang NAMANYA diganti Superadmin
 * (mis. "S1" -> "S1 Sarjana", kode tetap). Tanpa ini INSERT dilewati ON CONFLICT dan seluruh impor 409 master_bentrok.
 * Kode bentrok -> kode turunan md5(nama + '#n'). Nama yang sama (beda huruf) tetap ditangkap indeks unik lower(name).
 */
async function kodeBebas(c, set, prefix, names) {
  const awal = names.map((n) => kodeOpsi(prefix, n))
  const ada = new Set((await c.query('SELECT code FROM sdl_opsi_dropdown WHERE set_key=$1 AND code = ANY($2)', [set, awal])).rows.map((r) => r.code))
  const dipakai = new Set()
  const out = []
  for (let i = 0; i < names.length; i++) {
    let code = awal[i]
    for (let n = 1; ada.has(code) || dipakai.has(code); n++) {
      if (n > 20) throw new HttpError(409, 'master_bentrok')
      code = kodeOpsi(prefix, `${names[i]}#${n}`)
      if (!ada.has(code) && (await c.query('SELECT 1 FROM sdl_opsi_dropdown WHERE set_key=$1 AND code=$2', [set, code])).rowCount) ada.add(code)
    }
    dipakai.add(code)
    out.push(code)
  }
  return out
}

async function simpan(c, k, KOLOM_ISIAN, actor) {
  // Master baru (K11): kode deterministik; nama kanonik dibaca balik.
  const masterBaru = Object.fromEntries(OTOMATIS.map((o) => [o[1], 0]))
  for (const [, f, set, prefix] of OTOMATIS) {
    const names = [...k.masterBaru[f].values()]
    if (!names.length) continue
    const r = await c.query(
      `INSERT INTO sdl_opsi_dropdown(set_key,code,name) SELECT $1, x.code, x.name FROM unnest($2::text[], $3::text[]) AS x(code,name)
       ON CONFLICT DO NOTHING`, [set, await kodeBebas(c, set, prefix, names), names])
    masterBaru[f] = r.rowCount
    const ada = new Set((await c.query('SELECT lower(name) AS n FROM sdl_opsi_dropdown WHERE set_key=$1 AND lower(name) = ANY($2)',
      [set, names.map((n) => n.toLowerCase())])).rows.map((x) => x.n))
    if (names.some((n) => !ada.has(n.toLowerCase()))) throw new HttpError(409, 'master_bentrok')
  }
  const tgl = new Set(['tmtPangkatPertama', 'tanggalPensiun', 'tanggalLahir', 'tmtPangkatTerakhir', 'tmtMds', 'tmtPangkatPerwira', 'tmtKgb'])
  const cast = (f) => (tgl.has(f) ? '::date' : '')
  const isian = Object.keys(KOLOM_ISIAN)
  const audit = []
  if (k.baru.length) {
    // K31/K19: status Aktif, tanggal pensiun = lahir + 60 bila ada (K32), selainnya kosong; isian yang tidak ada di berkas = bawaan kolom.
    // R5H37: kolom nomor yang tidak dipakai = NULL (CHECK 078), bukan ''.
    const nilaiKolom = (f, n) => (f === 'status' ? 'Aktif' : n[f] ?? (tgl.has(f) || f === 'nrp' || f === 'nip' ? null : ''))
    const r = await c.query(
      `INSERT INTO sdl_sumda_personel(${isian.map((f) => KOLOM_ISIAN[f]).join(',')},created_by,updated_by)
       SELECT ${isian.map((f, i) => `x.c${i}${cast(f)}`).join(',')}, $${isian.length + 1}::uuid, $${isian.length + 1}::uuid
         FROM unnest(${isian.map((_, i) => `$${i + 1}::text[]`).join(',')}) AS x(${isian.map((_, i) => `c${i}`).join(',')})
       RETURNING id::text`,
      [...isian.map((f) => k.baru.map((b) => nilaiKolom(f, b.nilai))), actor])
    for (const row of r.rows) audit.push(['subbagsumda.personel.impor_create', row.id, { status: 'Aktif' }])
  }
  if (k.berubah.length) {
    const kol = isian.filter((f) => f !== 'nrp' && f !== 'nip' && f !== 'status')
    const r = await c.query(
      `UPDATE sdl_sumda_personel p SET ${kol.map((f, i) => `${KOLOM_ISIAN[f]}=x.c${i}${cast(f)}`).join(',')},
              version=p.version+1, updated_by=$${kol.length + 3}::uuid, updated_at=now()
         FROM unnest($1::uuid[], $2::int[], ${kol.map((_, i) => `$${i + 3}::text[]`).join(',')}) AS x(id, v, ${kol.map((_, i) => `c${i}`).join(',')})
        WHERE p.id=x.id AND p.version=x.v AND p.deleted_at IS NULL`,
      [k.berubah.map((b) => b.id), k.berubah.map((b) => b.version), ...kol.map((f) => k.berubah.map((b) => b.gabung[f] ?? null)), actor])
    if (r.rowCount !== k.berubah.length) throw new HttpError(409, 'pratinjau_kedaluwarsa')
    for (const b of k.berubah) audit.push(['subbagsumda.personel.impor_update', b.id, { fields: b.fields.map((f) => f.kolom), version: b.version + 1 }])
  }
  if (audit.length) {
    // K39: event per baris memakai kunci impor_* (bukan create/update) supaya tidak membanjiri Aktivitas terakhir.
    await c.query(
      `INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata)
       SELECT $1, x.e, 'subbagsumda.personel', x.id, x.m::jsonb FROM unnest($2::text[], $3::text[], $4::text[]) AS x(e,id,m)`,
      [actor, audit.map((a) => a[0]), audit.map((a) => a[1]), audit.map((a) => JSON.stringify(a[2]))])
  }
  return masterBaru
}

export function pasangImporPersonel(router, { pool, need, P, KOLOM_ISIAN }) {
  router.get('/impor/contoh', handle(async (req, res) => {
    await need(req, P.create)
    await need(req, P.update)
    // R5H37 K6: contoh memakai kolom NRP dan NIP terpisah; kolom campur NRP/NIP tetap diterima (Petunjuk).
    const judul = Object.keys(KOLOM_IMPOR).filter((j) => !['NRP/NIP', 'TANDA', 'TGL LAHIR', 'STATUS PENDIDIKAN', 'AKREDITASI DIKUM', 'ESELON'].includes(j))
    const xlsx = buildXlsx([
      { name: SHEET_BAWAAN, widths: judul.map((j) => Math.max(10, j.length + 2)), rows: [judul.map((j) => ({ v: j, bold: true }))] },
      { name: 'Petunjuk', widths: [28, 90], rows: [
        [{ v: 'Kolom', bold: true }, { v: 'Isian', bold: true }],
        ['NAMA, PANGKAT', 'Wajib. Nama lengkap dengan gelar.'],
        ['NRP, NIP', 'Wajib salah satu per baris (tidak boleh keduanya). NRP: angka 8-18 digit. NIP: tepat 18 angka. Format sel sebagai TEKS: sel angka Excel kehilangan nol di depan dan digit ke-16 dst.'],
        ['NRP/NIP (satu kolom)', 'Tetap diterima sebagai pengganti kolom NRP dan NIP: nomor personel PNS disimpan sebagai NIP, selainnya sebagai NRP. Nomor 18 digit hanya untuk PNS.'],
        ['PANGKAT, PANGKAT PERTAMA', 'Polri: singkatan (BRIPTU, KOMBES POL). PNS: golongan (III/c) atau nama pangkat (PENATA, PENDA TK I/III/B).'],
        ['PANGKAT PERTAMA (PNS)', 'Juga boleh nama dari daftar "Pangkat pertama tambahan" di Master Data Superadmin (mis. CAPEG). Nilai yang tidak dikenal tidak menggagalkan baris: kolom ini dilewati dan dilaporkan sebagai peringatan.'],
        ['Tanggal (TMT ..., TANGGAL LAHIR)', 'Tanggal Excel, atau teks dd/mm/yyyy, dd-mm-yyyy, yyyy-mm-dd, "5 Agustus 1998". Tahun 1940-2100.'],
        ['TANDA POLWAN / PNS WANITA', 'POLKI, POLWAN, PNS WANITA, atau kosong.'],
        ['AGAMA', 'Nama dari daftar Agama di Master Data Superadmin (bawaan: ISLAM, KRISTEN, KATOLIK, HINDU, BUDDHA, KONGHUCU), atau kosong. Nilai yang tidak dikenal tidak menggagalkan baris: kolom ini dilewati dan dilaporkan sebagai peringatan.'],
        ['DIKPOL PERTAMA, DIKBANG AKHIR, DIKUM', 'Nilai baru otomatis ditambahkan ke daftar pilihan Master Data (dilaporkan di ringkasan). Isian "-" atau 1 karakter dilewati (peringatan).'],
        ['JABATAN, BAGIAN', 'Nilai baru otomatis ditambahkan ke daftar pilihan. Isian "-" atau 1 karakter dilewati (peringatan).'],
        ['SL 8 ... SL 32', 'ADA, SUDAH, atau kosong.'],
        ['STATUS', 'Status pernikahan: MENIKAH, BELUM MENIKAH, atau kosong (BUKAN status aktif).'],
        ['STATUS DIKUM', 'Status pendidikan umum (untuk UKP): DINAS, NON DINAS, atau kosong. Berbeda dengan kolom STATUS.'],
        ['AKREDITASI', 'Akreditasi pendidikan umum: A (UNGGUL), B (BAIK SEKALI), C (BAIK), atau kosong.'],
        ['NIVELERING', 'Eselon jabatan, mis. IIB3, IIIA2, IIIB1, IVA, IVB (dipakai pemeriksaan syarat UKP). Judul ESELON juga diterima.'],
        ['DIKJUR', 'Nama Dikjur (lama pendidikan minimal 1 bulan) untuk percepatan UKP bintara; kosong = belum.'],
        ['TANGGAL LAHIR', `Sangat dianjurkan. Tanggal pensiun otomatis = tanggal lahir + ${USIA_PENSIUN} tahun (bisa dikoreksi lewat formulir).`],
        ['NO, TAHUN DIKPOL, LAMA DINAS', 'Diabaikan (dihitung sistem).'],
        ['Sel kosong', 'Tidak menghapus data yang sudah tersimpan.'],
      ] },
    ])
    res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.set('Content-Disposition', contentDisposition('attachment', 'contoh-impor-master-personel.xlsx'))
    res.set('X-Content-Type-Options', 'nosniff')
    res.set('Cache-Control', 'no-store')
    res.status(200).end(xlsx)
  }))

  router.post('/impor', handle(async (req, res) => {
    // K1: hak dulu, sebelum body multipart dibaca.
    // Review R5H34 D1: pratinjau memperlihatkan data tersimpan (nilai lama, daftar hilang, kecocokan master),
    // jadi impor juga menuntut hak baca. PERMIT_SQL tidak menurunkan read dari create/update.
    await need(req, P.read)
    await need(req, P.create)
    await need(req, P.update)
    for (const [k, v] of Object.entries(req.query)) if (!KUERI.has(k) || typeof v !== 'string') throw new HttpError(400, 'invalid_input')
    const mode = req.query.mode
    if (mode !== 'pratinjau' && mode !== 'simpan') throw new HttpError(400, 'invalid_input')
    const sheet = teks(req.query.sheet ?? '', 0, 31) || SHEET_BAWAAN
    if (mode === 'simpan' && (!/^[0-9a-f]{64}$/.test(req.query.sidik ?? '') || !/^\d{1,5}\.\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(req.query.harap ?? ''))) {
      throw new HttpError(400, 'invalid_input')
    }
    const up = await readSingleFile(req, { fieldName: 'file', maxBodyBytes: BODY_LIMITS.SUMDA_IMPOR, maxFileBytes: MAKS_BERKAS, maxFiles: 2 })
    if (up.bodyExceeded || up.error === 'too_large') throw new HttpError(413, 'file_too_large')
    if (up.fileCount !== 1 || !up.file) throw new HttpError(400, 'one_file_required')
    if (!SAFE_NAME.test(up.file.filename.trim())) throw new HttpError(400, 'invalid_file_type')
    const buf = up.file.buffer
    const sidik = createHash('sha256').update(buf).digest('hex')
    if (mode === 'simpan' && sidik !== req.query.sidik) throw new HttpError(409, 'berkas_berubah')
    const hasil = await urai(pool, buf, sheet)

    if (mode === 'pratinjau') {
      const k = await klasifikasi(pool, hasil, KOLOM_ISIAN)
      const r = ringkasan(k, hasil.jumlahBaris)
      respond(res, 200, {
        sidik, harap: harapDari(r), sheet: hasil.sheet, sheets: hasil.sheets, kolom: hasil.kolom, ringkasan: r,
        galat: k.galat.slice(0, MAKS_GALAT), galatTerpotong: k.galat.length > MAKS_GALAT,
        perubahan: k.berubah.slice(0, MAKS_PERUBAHAN).map((b) => ({ baris: b.baris, nrp: b.nrp, nomorJenis: b.nomorJenis, kolom: b.fields })),
        masterBaru: Object.fromEntries(Object.entries(k.masterBaru).map(([f, m]) => [f, [...m.values()]])),
        peringatan: k.peringatan.slice(0, MAKS_PERINGATAN), peringatanTerpotong: k.peringatan.length > MAKS_PERINGATAN,
      })
      return
    }

    const out = await withTransaction(pool, async (c) => {
      await c.query("SET LOCAL statement_timeout = '10s'")
      await c.query("SELECT pg_advisory_xact_lock(hashtext('sdl_sumda_personel_impor'))") // satu impor pada satu waktu
      const k = await klasifikasi(c, hasil, KOLOM_ISIAN, { lock: true })
      const r = ringkasan(k, hasil.jumlahBaris)
      if (harapDari(r) !== req.query.harap) throw new HttpError(409, 'pratinjau_kedaluwarsa') // K38
      const masterBaru = await simpan(c, k, KOLOM_ISIAN, req.actor)
      await c.query('INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
        [req.actor, 'subbagsumda.personel.impor', 'subbagsumda.personel', sidik, { baru: r.baru, berubah: r.berubah, sama: r.sama, galat: r.galat, baris: r.baris, peringatan: r.peringatan }])
      return { ...r, masterBaru }
    })
    respond(res, 200, out)
  }))
}
