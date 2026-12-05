import { Router } from 'express'

import { parseGoInt, respond } from '../subbagren/shared.js'
import { JENJANG_DIKUM, LEBAR_REKAP_ANIMO, PANGKAT_BINTARA, rekapAnimo, tahunAnimo, tahunMemenuhi } from './animo-aturan.js'
import { pasangImporAnimo } from './animo-impor.js'
import { HARI_INI, HttpError, makeHandle, permit, teks } from './umum.js'

/**
 * R5H34: Animo Dik SIP bintara — daftar dan rekap dari tabel sdl_sumda_animo (diisi impor, animo-impor.js).
 *
 *   GET /api/v1/subbagsumda/animo?q=&pangkat=&dikum=&tahun=&kecocokan=&page=&size=   R
 *   GET /api/v1/subbagsumda/animo/rekap?dari=                                          R
 *   POST /api/v1/subbagsumda/animo/impor …, GET /animo/impor/contoh                    C+U (animo-impor.js)
 *
 * OTORISASI: pola R5H27 (permit → PERMIT_SQL, keputusan di SQL, satu boolean per request SEBELUM data dibaca).
 * Animo tidak punya visibilitas per baris: setiap pemegang personel.read berhak atas SEMUA baris (R5H27 K2).
 * Tahun animo dihitung di JS setelah SELECT dan filter `tahun` hanya filter TAMPILAN atas baris yang memang
 * boleh dilihat. BILA KELAK ada visibilitas per baris (mis. per bagian), predikatnya WAJIB masuk WHERE SELECT
 * sumber di bawah, tidak boleh disaring di JS.
 */

export const P = Object.freeze({
  read: 'subbagsumda.personel.read', create: 'subbagsumda.personel.create', update: 'subbagsumda.personel.update',
})
export const KECOCOKAN = Object.freeze(['cocok', 'belum_di_master', 'pangkat_berbeda'])
const UKURAN = new Set([5, 10, 50, 100]) // sama dengan Pager bersama (PaginationR5H5)
const KUERI_DAFTAR = new Set(['q', 'pangkat', 'dikum', 'tahun', 'kecocokan', 'page', 'size'])
const KECOCOKAN_SQL = `CASE WHEN p.id IS NULL THEN 'belum_di_master' WHEN p.pangkat<>a.pangkat THEN 'pangkat_berbeda' ELSE 'cocok' END`

const handle = makeHandle()

export async function tahunIniDari(db) {
  return (await db.query(`SELECT extract(year FROM ${HARI_INI})::int AS t`)).rows[0].t
}

/** `dari` rekap animo: bawaan tahun berjalan + 1; rentang tahun berjalan … +10 (K13). */
export function dariSah(raw, tahunIni) {
  if (raw === undefined || raw === '') return tahunIni + 1
  const n = typeof raw === 'number' ? raw : parseGoInt(String(raw))
  if (!Number.isInteger(n) || n < tahunIni || n > tahunIni + 10) throw new HttpError(400, 'invalid_input')
  return n
}

/**
 * Daftar Animo dengan tahun memenuhi syarat + kecocokan master (JOIN NRP di SQL, K19).
 * f = {q, pangkat, dikum, kecocokan} yang sudah divalidasi; dari = kolom pertama rekap (tahunAnimo).
 */
export async function daftarAnimo(db, f, dari) {
  const where = []
  const args = []
  if (f.q) {
    args.push(`%${f.q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`)
    where.push(`(a.nama ILIKE $${args.length} OR a.nrp ILIKE $${args.length} OR a.jabatan ILIKE $${args.length})`)
  }
  if (f.pangkat) { args.push(f.pangkat); where.push(`a.pangkat=$${args.length}`) }
  if (f.dikum !== undefined) { args.push(f.dikum); where.push(`a.dikum_akhir=$${args.length}`) }
  if (f.kecocokan) { args.push(f.kecocokan); where.push(`${KECOCOKAN_SQL}=$${args.length}`) }
  const rows = (await db.query(
    `SELECT a.id::text, a.nrp, a.nama, a.pangkat, coalesce(rm.short_name, a.pangkat) AS pangkat_label, a.jabatan,
            a.tmt_pangkat::text AS tmt, a.dikum_akhir, a.riwayat_dikum, ${KECOCOKAN_SQL} AS kecocokan
       FROM sdl_sumda_animo a
       LEFT JOIN sdl_sumda_personel p ON lower(btrim(p.nrp))=lower(btrim(a.nrp)) AND p.deleted_at IS NULL
       LEFT JOIN sdl_polri_rank_master rm ON rm.code=a.pangkat
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY lower(a.nama), a.id`, args)).rows
  return rows.map((r) => {
    const h = tahunMemenuhi({ pangkat: r.pangkat, tmtPangkat: r.tmt ?? '', dikumAkhir: r.dikum_akhir })
    return {
      id: r.id, nrp: r.nrp, nama: r.nama, pangkat: r.pangkat, pangkatLabel: r.pangkat_label, jabatan: r.jabatan,
      tmtPangkat: r.tmt ?? '', dikumAkhir: r.dikum_akhir, riwayatDikum: r.riwayat_dikum,
      tahunMemenuhi: h.tahun, tahunAnimo: tahunAnimo(h, dari), keterangan: h.keterangan, kecocokan: r.kecocokan,
    }
  })
}

/** Rekap pangkat × 8 tahun (K13, K32: kolom pertama kumulatif). */
export async function rekapAnimoData(db, dari) {
  const rows = (await db.query('SELECT pangkat, tmt_pangkat::text AS tmt, dikum_akhir FROM sdl_sumda_animo')).rows
  const r = rekapAnimo(rows.map((x) => ({ pangkat: x.pangkat, tmtPangkat: x.tmt ?? '', dikumAkhir: x.dikum_akhir })), dari, LEBAR_REKAP_ANIMO)
  const label = new Map((await db.query('SELECT code, short_name FROM sdl_polri_rank_master WHERE code = ANY($1)', [r.baris.map((b) => b.pangkat)])).rows
    .map((x) => [x.code, x.short_name]))
  return { ...r, baris: r.baris.map((b) => ({ ...b, pangkatLabel: label.get(b.pangkat) ?? b.pangkat })) }
}

export const CATATAN_ANIMO = Object.freeze([
  'Kolom tahun pertama kumulatif: semua yang sudah memenuhi syarat sampai 1 Januari tahun itu (rumus Excel).',
  'BRIGPOL: TMT pangkat + 7 tahun (SMA), 6 (D3), 5 (S1), 4 (S2). BRIPKA: + 1 tahun (SMA), + 0 tahun (D3/S1/S2). TMT selain 1 Januari dihitung mulai tahun berikutnya.',
  'AIPDA dan AIPTU dihitung seluruhnya di kolom pertama. BRIPDA/BRIPTU tidak punya aturan.',
  'Data kurang (TMT pangkat atau dikum akhir kosong) tidak masuk rekap.',
])

export function createSumdaAnimoRouter({ pool }) {
  const router = Router()
  const { need } = permit(pool)

  // Impor dipasang lebih dulu (C+U sebelum body dibaca).
  pasangImporAnimo(router, { pool, need, P })

  router.get('/', handle(async (req, res) => {
    await need(req, P.read)
    for (const k of Object.keys(req.query)) if (!KUERI_DAFTAR.has(k) || typeof req.query[k] !== 'string') throw new HttpError(400, 'invalid_input')
    const f = { q: teks(req.query.q ?? '', 0, 100) }
    const pangkat = req.query.pangkat ?? ''
    if (pangkat !== '' && !PANGKAT_BINTARA.includes(pangkat)) throw new HttpError(400, 'invalid_input')
    if (pangkat) f.pangkat = pangkat
    const dikum = req.query.dikum ?? ''
    if (dikum === 'kosong') f.dikum = ''
    else if (dikum !== '' && !JENJANG_DIKUM.includes(dikum)) throw new HttpError(400, 'invalid_input')
    else if (dikum) f.dikum = dikum
    const kecocokan = req.query.kecocokan ?? ''
    if (kecocokan !== '' && !KECOCOKAN.includes(kecocokan)) throw new HttpError(400, 'invalid_input')
    if (kecocokan) f.kecocokan = kecocokan
    const tahunIni = await tahunIniDari(pool)
    const dari = tahunIni + 1
    let tahun = null
    if ((req.query.tahun ?? '') !== '') {
      tahun = parseGoInt(String(req.query.tahun))
      if (tahun === undefined || tahun < dari || tahun > dari + LEBAR_REKAP_ANIMO - 1) throw new HttpError(400, 'invalid_input')
    }
    const page = req.query.page === undefined ? 1 : parseGoInt(String(req.query.page))
    const size = req.query.size === undefined ? 10 : parseGoInt(String(req.query.size))
    if (page === undefined || page < 1 || page > 100000 || !UKURAN.has(size)) throw new HttpError(400, 'invalid_input')

    let items = await daftarAnimo(pool, f, dari)
    if (tahun !== null) items = items.filter((i) => i.tahunAnimo === tahun) // filter tampilan (lihat komentar berkas)
    respond(res, 200, { items: items.slice((page - 1) * size, page * size), total: items.length, page, size, tahunIni, dari })
  }))

  router.get('/rekap', handle(async (req, res) => {
    await need(req, P.read)
    for (const k of Object.keys(req.query)) if (k !== 'dari' || typeof req.query[k] !== 'string') throw new HttpError(400, 'invalid_input')
    const tahunIni = await tahunIniDari(pool)
    const dari = dariSah(req.query.dari, tahunIni)
    respond(res, 200, { ...(await rekapAnimoData(pool, dari)), tahunIni, catatan: CATATAN_ANIMO })
  }))

  return router
}
