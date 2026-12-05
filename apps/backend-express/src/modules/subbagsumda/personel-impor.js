import { createHash } from 'node:crypto'

import { withTransaction } from '../../db.js'
import { contentDisposition, readSingleFile } from '../../http/multipart.js'
import { BODY_LIMITS } from '../../http/payload.js'
import { buildXlsx } from '../../http/xlsx.js'
import { BacaError, bacaXlsx } from '../../http/xlsx-baca.js'
import { respond } from '../subbagren/shared.js'
import { kodeOpsi } from './personel-opsi.js'
import { KOLOM_IMPOR, cariJudul, normJudul, normalisasiBaris } from './personel-normalisasi.js'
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
 */

export const SHEET_BAWAAN = 'DATA KGB DAN SL'
export const MAKS_BERKAS = 5 << 20 // K7 (K29 gugur)
export const MAKS_BARIS = 5000
const MAKS_GALAT = 1000 // K44
const MAKS_PERUBAHAN = 50
const SAFE_NAME = /^[\p{L}\p{N} ._()\-,]{1,150}\.xlsx$/iu
const KUERI = new Set(['mode', 'sheet', 'sidik', 'harap'])
const kunciNrp = (s) => s.trim().toLowerCase()

const handle = makeHandle({ sdl_sumda_personel_nrp_aktif_idx: 'duplicate_nrp' })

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
  const ctx = { peta: judul.peta, judulKolom, kodePolri, date1904: x.date1904 }
  const baris = []
  const galat = []
  const nomor = [...x.rows.keys()].filter((r) => r > judul.barisJudul).sort((a, b) => a - b)
  for (const r of nomor) {
    const sel = x.rows.get(r)
    if (![...judul.peta.keys()].some((c) => sel.has(c))) continue // baris kosong pada kolom yang dipakai
    if (baris.length + galat.length >= MAKS_BARIS) throw new HttpError(413, 'terlalu_banyak')
    const h = normalisasiBaris(sel, ctx)
    if (h.galat) galat.push({ baris: r, nrp: sel.get([...judul.peta].find(([, f]) => f === 'nrp')?.[0])?.v || undefined, ...h.galat })
    else baris.push({ baris: r, nilai: h.nilai, ada: h.ada })
  }
  // K9: NRP ganda di dalam berkas -> semua barisnya galat.
  const kelompok = new Map()
  for (const b of baris) kelompok.set(kunciNrp(b.nilai.nrp), [...(kelompok.get(kunciNrp(b.nilai.nrp)) ?? []), b])
  const sah = []
  for (const [, g] of kelompok) {
    if (g.length === 1) { sah.push(g[0]); continue }
    for (const b of g) {
      const lain = g.map((o) => o.baris).filter((n) => n !== b.baris)
      galat.push({ baris: b.baris, nrp: b.nilai.nrp, kode: 'nrp_ganda', kolom: 'NRP', barisLain: lain.slice(0, 5), barisLainJumlah: lain.length })
    }
  }
  galat.sort((a, b) => a.baris - b.baris)
  sah.sort((a, b) => a.baris - b.baris)
  return {
    sheet: x.sheet, sheets: x.sheets, baris: sah, galat,
    kolom: { dikenali: judul.dikenali, diabaikan: judul.diabaikan, opsionalHilang: judul.opsionalHilang },
    jumlahBaris: sah.length + galat.length,
  }
}

/** Klasifikasi baru/berubah/sama + master baru. `lock` = di dalam transaksi simpan (FOR UPDATE). */
async function klasifikasi(db, hasil, KOLOM_ISIAN, { lock = false } = {}) {
  const isian = Object.keys(KOLOM_ISIAN)
  const tgl = new Set(['tmtPangkatPertama', 'tanggalPensiun', 'tanggalLahir', 'tmtPangkatTerakhir', 'tmtMds', 'tmtPangkatPerwira', 'tmtKgb'])
  const nrps = [...new Set(hasil.baris.map((b) => kunciNrp(b.nilai.nrp)))]
  const ada = (await db.query(
    `SELECT id::text, lower(btrim(nrp)) AS k, deleted_at IS NOT NULL AS arsip, version,
            ${isian.map((k) => `${KOLOM_ISIAN[k]}${tgl.has(k) ? '::text' : ''} AS "${k}"`).join(',')}
       FROM sdl_sumda_personel WHERE lower(btrim(nrp)) = ANY($1) ORDER BY id${lock ? ' FOR UPDATE' : ''}`, [nrps])).rows
  const aktif = new Map(ada.filter((r) => !r.arsip).map((r) => [r.k, r]))
  const terarsip = new Set(ada.filter((r) => r.arsip).map((r) => r.k))
  const master = { jabatan: new Map(), bagian: new Map() }
  for (const r of (await db.query("SELECT set_key, name FROM sdl_opsi_dropdown WHERE set_key IN ('sumda-jabatan','sumda-bagian')")).rows) {
    master[r.set_key === 'sumda-jabatan' ? 'jabatan' : 'bagian'].set(r.name.toLowerCase(), r.name)
  }
  const masterBaru = { jabatan: new Map(), bagian: new Map() }
  const out = { baru: [], berubah: [], sama: 0, galat: [...hasil.galat], masterBaru }
  for (const b of hasil.baris) {
    const k = kunciNrp(b.nilai.nrp)
    const cur = aktif.get(k)
    if (!cur && terarsip.has(k)) { out.galat.push({ baris: b.baris, nrp: b.nilai.nrp, kode: 'nrp_terarsip', kolom: 'NRP' }); continue }
    const nilai = { ...b.nilai }
    for (const f of ['jabatan', 'bagian']) {
      if (!nilai[f]) continue
      const kanon = master[f].get(nilai[f].toLowerCase()) ?? masterBaru[f].get(nilai[f].toLowerCase())
      if (kanon) nilai[f] = kanon
      else if (!cur || cur[f] !== nilai[f]) masterBaru[f].set(nilai[f].toLowerCase(), nilai[f])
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
      if (f === 'nrp' || v === '' || v === null || v === undefined) continue // K30
      if ((cur[f] ?? '') !== v) { fields.push({ kolom: f, lama: cur[f] ?? '', baru: v }); gabung[f] = v }
    }
    if (fields.length) out.berubah.push({ baris: b.baris, id: cur.id, version: cur.version, nrp: b.nilai.nrp, gabung, fields })
    else out.sama++
  }
  out.galat.sort((a, b) => a.baris - b.baris)
  return out
}

const ringkasan = (k, jumlahBaris) => ({ baris: jumlahBaris, baru: k.baru.length, berubah: k.berubah.length, sama: k.sama, galat: k.galat.length })
const harapDari = (r) => `${r.baru}.${r.berubah}.${r.sama}.${r.galat}`

async function simpan(c, k, KOLOM_ISIAN, actor) {
  // Master baru (K11): kode deterministik; nama kanonik dibaca balik.
  const masterBaru = { jabatan: 0, bagian: 0 }
  for (const [f, set, prefix] of [['jabatan', 'sumda-jabatan', 'JB'], ['bagian', 'sumda-bagian', 'BG']]) {
    const names = [...k.masterBaru[f].values()]
    if (!names.length) continue
    const r = await c.query(
      `INSERT INTO sdl_opsi_dropdown(set_key,code,name) SELECT $1, x.code, x.name FROM unnest($2::text[], $3::text[]) AS x(code,name)
       ON CONFLICT DO NOTHING`, [set, names.map((n) => kodeOpsi(prefix, n)), names])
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
    const nilaiKolom = (f, n) => (f === 'status' ? 'Aktif' : n[f] ?? (tgl.has(f) ? null : ''))
    const r = await c.query(
      `INSERT INTO sdl_sumda_personel(${isian.map((f) => KOLOM_ISIAN[f]).join(',')},created_by,updated_by)
       SELECT ${isian.map((f, i) => `x.c${i}${cast(f)}`).join(',')}, $${isian.length + 1}::uuid, $${isian.length + 1}::uuid
         FROM unnest(${isian.map((_, i) => `$${i + 1}::text[]`).join(',')}) AS x(${isian.map((_, i) => `c${i}`).join(',')})
       RETURNING id::text`,
      [...isian.map((f) => k.baru.map((b) => nilaiKolom(f, b.nilai))), actor])
    for (const row of r.rows) audit.push(['subbagsumda.personel.impor_create', row.id, { status: 'Aktif' }])
  }
  if (k.berubah.length) {
    const kol = isian.filter((f) => f !== 'nrp' && f !== 'status')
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
    const judul = Object.keys(KOLOM_IMPOR).filter((j) => !['NRP/NIP', 'NIP', 'TANDA', 'TGL LAHIR'].includes(j))
    const xlsx = buildXlsx([
      { name: SHEET_BAWAAN, widths: judul.map((j) => Math.max(10, j.length + 2)), rows: [judul.map((j) => ({ v: j, bold: true }))] },
      { name: 'Petunjuk', widths: [28, 90], rows: [
        [{ v: 'Kolom', bold: true }, { v: 'Isian', bold: true }],
        ['NAMA, NRP, PANGKAT', 'Wajib. Nama lengkap dengan gelar. NRP/NIP ditulis sebagai teks (nol di depan tetap). NIP 18 digit = PNS.'],
        ['PANGKAT, PANGKAT PERTAMA', 'Polri: singkatan (BRIPTU, KOMBES POL). PNS: golongan (III/c) atau nama pangkat (PENATA, PENDA TK I/III/B).'],
        ['Tanggal (TMT ..., TANGGAL LAHIR)', 'Tanggal Excel, atau teks dd/mm/yyyy, dd-mm-yyyy, yyyy-mm-dd, "5 Agustus 1998". Tahun 1940-2100.'],
        ['TANDA POLWAN / PNS WANITA', 'POLKI, POLWAN, PNS WANITA, atau kosong.'],
        ['AGAMA', 'ISLAM, KRISTEN, KATOLIK, HINDU, BUDDHA, KONGHUCU, atau kosong.'],
        ['SL 8 ... SL 32', 'ADA, SUDAH, atau kosong.'],
        ['STATUS', 'Status pernikahan: MENIKAH, BELUM MENIKAH, atau kosong (BUKAN status aktif).'],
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
        perubahan: k.berubah.slice(0, MAKS_PERUBAHAN).map((b) => ({ baris: b.baris, nrp: b.nrp, kolom: b.fields })),
        masterBaru: { jabatan: [...k.masterBaru.jabatan.values()], bagian: [...k.masterBaru.bagian.values()] },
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
        [req.actor, 'subbagsumda.personel.impor', 'subbagsumda.personel', sidik, { baru: r.baru, berubah: r.berubah, sama: r.sama, galat: r.galat, baris: r.baris }])
      return { ...r, masterBaru }
    })
    respond(res, 200, out)
  }))
}
