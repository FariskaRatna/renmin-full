import { Router } from 'express'

import { withTransaction } from '../../db.js'
import { notFound } from '../../http/middleware.js'
import { contentDisposition } from '../../http/multipart.js'
import { BODY_LIMITS, rawBody } from '../../http/payload.js'
import { buildXlsx } from '../../http/xlsx.js'
import { parseGoInt, respond } from '../subbagren/shared.js'
import { pasangArsipAbsen } from './absen-arsip.js'
import { pasangKeluarMasukAbsen } from './absen-km.js'
import { pasangSprinAbsen } from './absen-sprin.js'
import { KUNCI_FORMASI, pasangImporAbsen } from './absen-impor.js'
import { JUDUL_XLSX, LEBAR_XLSX, RINGKAS_SQL, audit, barisXlsx, jatahUnduh, kueriNominatif, penamaSheet, ringkas } from './absen-baca.js'
import { PENEMPATAN_CTE, URUT_SQL, mapBaris } from './absen-tempat.js'
import { KELOMPOK, kelompokEfektif } from './absen-rekap.js'
import { GABUNGAN, MAKS_BAGIAN, MAKS_DSP, MAKS_FORMASI, MAKS_SLOT, kunciNama, namaSheetDari, namaSheetSah } from './absen-urai.js'
import { namaRapat } from './personel-opsi.js'
import { bacaTerkunci } from './ukp.js'
import { HttpError, UUID_RE, body, idParam, makeHandle, permit, teks } from './umum.js'

/**
 * R5H52: Subbagsumda — Absen tahap 1 (nominatif per bagian, Gabungan, formasi/DSP jabatan). Migrasi 102. EXPRESS SAJA.
 * Dokumen: docs/R5H52-SUMDA-ABSEN.md (K1–K13, T1–T34, R1–R23).
 *
 *   GET    /api/v1/subbagsumda/absen/capabilities
 *   GET    /api/v1/subbagsumda/absen/bagian                         R  ringkasan per bagian + kelompok tanpa formasi
 *   GET    /api/v1/subbagsumda/absen?bagian=&pangkat=&keadaan=&tanda=&status=&q=&page=&size=   R  nominatif
 *   HEAD   /api/v1/subbagsumda/absen/unduh                          405 tanpa query/audit
 *   GET    /api/v1/subbagsumda/absen/unduh[?bagian=]                R  .xlsx (11 kolom Excel + KEADAAN, R3)
 *   GET    /api/v1/subbagsumda/absen/formasi[?bagian=]              R  bagian + jabatan + saran
 *   POST · PATCH · DELETE /api/v1/subbagsumda/absen/formasi/bagian[/:id]    M
 *   POST · PATCH · DELETE /api/v1/subbagsumda/absen/formasi/jabatan[/:id]   M
 *   POST   /api/v1/subbagsumda/absen/formasi/urutan                 M  {bagianId?, ids}
 *   POST   /api/v1/subbagsumda/absen/impor?mode=…                   absen-impor.js (R+M; simpan +U)
 *   /rekap*, /dsp-golongan, /tutup-buku*                              absen-arsip.js (R5H53)
 *   /keluar-masuk*                                                    absen-km.js (R5H55)
 *   /luar-struktur*                                                   absen-sprin.js (R5H55)
 *
 * OTORISASI: bukan Engine A dan bukan Engine B. Guard operasional + PERMIT_SQL Sumda (umum.js), diputus di SQL sebelum
 * data atau body dibaca. K4: tanpa scope/klasifikasi; tidak ada predikat visibilitas per baris (lihat absen-tempat.js).
 * Semua saringan, hitungan, dan paginasi di SQL; JS hanya memetakan baris.
 */

export const P = Object.freeze({
  read: 'subbagsumda.absen.read',
  manage: 'subbagsumda.absen.manage',
  personelUpdate: 'subbagsumda.personel.update',
})
const MAKS_SARAN = 2000
const MAKS_URUTAN = MAKS_FORMASI // review D1: satu bagian bisa memuat sampai batas formasi

const handle = makeHandle({
  sdl_sumda_absen_bagian_nama_uq: 'bagian_ganda',
  sdl_sumda_absen_bagian_singkat_uq: 'nama_singkat_ganda',
  sdl_sumda_absen_formasi_jabatan_uq: 'jabatan_ganda',
})

const bulat = (v, min, max) => {
  if (!Number.isSafeInteger(v) || v < min || v > max) throw new HttpError(400, 'invalid_input')
  return v
}
const rapat = (v, min, max) => {
  const t = namaRapat(teks(v, 0, max))
  if ([...t].length < min) throw new HttpError(400, 'invalid_input')
  return t
}
function namaSingkat(v) {
  const t = teks(v, 0, 31)
  if (t !== '' && !namaSheetSah(t)) throw new HttpError(400, 'invalid_input')
  return t
}
const versiKueri = (req) => {
  const v = parseGoInt(String(req.query.version ?? ''))
  if (v === undefined || v < 1) throw new HttpError(400, 'invalid_input')
  return v
}

/** R5H53 (aditif): + dspResmi, kelompok (efektif), kelompokOtomatis, alias. */
function mapBagian(r) {
  return { id: r.id, nama: r.nama, namaSingkat: r.nama_singkat, urutan: r.urutan, version: r.version,
    dspResmi: r.dsp_resmi ?? null, kelompok: kelompokEfektif({ nama: r.nama, kelompok: r.kelompok ?? null }),
    kelompokOtomatis: (r.kelompok ?? null) === null, alias: r.alias ?? [] }
}
const KOLOM_BAGIAN = 'id::text, nama, nama_singkat, urutan, version, dsp_resmi, kelompok, alias'

/** R5H53 K1–K3: tiga isian bagian. `undefined` = tidak dikirim. */
const dspResmiSah = (v) => (v === null ? null : bulat(v, 0, 99999))
const kelompokSah = (v) => {
  if (v === null) return null
  if (!KELOMPOK.includes(v)) throw new HttpError(400, 'invalid_input')
  return v
}
function aliasSah(v) {
  if (!Array.isArray(v) || v.length > 5) throw new HttpError(400, 'invalid_input')
  const out = v.map((x) => rapat(x, 2, 60))
  if (new Set(out.map(kunciNama)).size !== out.length) throw new HttpError(400, 'invalid_input')
  return out
}
/**
 * R2: alias bagian ini tidak boleh sama dengan nama/nama singkat/alias bagian LAIN, dan nama/nama singkat bagian ini tidak boleh
 * sama dengan alias bagian lain (tanpa peka huruf). Dijalankan di dalam kunci formasi. Bentrok nama↔nama sudah dijaga indeks 102.
 */
async function cekAlias(c, id, { nama, namaSingkat, alias }) {
  const lain = (await c.query('SELECT nama, nama_singkat, alias FROM sdl_sumda_absen_bagian WHERE id IS DISTINCT FROM $1::uuid', [id])).rows
  const kunciLain = new Set(lain.flatMap((b) => [b.nama, b.nama_singkat, ...b.alias]).map(kunciNama).filter(Boolean))
  const aliasLain = new Set(lain.flatMap((b) => b.alias).map(kunciNama))
  if (alias.some((a) => kunciLain.has(kunciNama(a))) || [nama, namaSingkat].filter(Boolean).some((x) => aliasLain.has(kunciNama(x)))) {
    throw new HttpError(409, 'alias_ganda')
  }
}
function mapJabatan(r) {
  return { id: r.id, bagianId: r.bagian_id, jabatan: r.jabatan, nivelering: r.nivelering, dsp: r.dsp, urutan: r.urutan, version: r.version }
}

export function createSumdaAbsenRouter({ pool }) {
  const router = Router()
  const json = rawBody(BODY_LIMITS.SUMDA)
  // Hak M diperiksa SEBELUM body dibaca (R5H53 review D1; pola absen-arsip.js/ukp.js). need() di dalam handler tetap ada.
  const hakKelola = (req, res, next) => {
    need(req, P.manage).then(() => next(), (e) => handle(async () => { throw e })(req, res))
  }
  const { can, need } = permit(pool)

  router.get('/capabilities', handle(async (req, res) => {
    const [read, manage, upd] = await Promise.all([P.read, P.manage, P.personelUpdate].map((k) => can(req.actor, k)))
    respond(res, 200, { canRead: read, canManage: manage, canImport: read && manage && upd })
  }))

  /* ------------------------------------------------------------ Baca */

  router.get('/bagian', handle(async (req, res) => {
    await need(req, P.read)
    if (Object.keys(req.query).length) throw new HttpError(400, 'invalid_input')
    const out = await bacaTerkunci(pool, async (c) => {
      const daftar = (await c.query(
        `SELECT ${KOLOM_BAGIAN} FROM sdl_sumda_absen_bagian ORDER BY (urutan=0), urutan, lower(nama), id`)).rows
      const per = (await c.query(`${PENEMPATAN_CTE} SELECT b_id::text AS id, ${RINGKAS_SQL} FROM baris WHERE b_id IS NOT NULL GROUP BY b_id`)).rows
      const tanpa = (await c.query(
        `${PENEMPATAN_CTE} SELECT b_nama AS nama, count(*)::int AS jumlah FROM baris WHERE b_id IS NULL GROUP BY b_nama ORDER BY lower(b_nama), b_nama`)).rows
      const total = (await c.query(`${PENEMPATAN_CTE} SELECT ${RINGKAS_SQL} FROM baris`)).rows[0]
      const peta = new Map(per.map((r) => [r.id, r]))
      return {
        items: daftar.map((b) => ({ ...mapBagian(b), ...ringkas(peta.get(b.id)) })),
        tanpaFormasi: tanpa,
        total: ringkas(total),
      }
    })
    respond(res, 200, out)
  }))

  router.get('/', handle(async (req, res) => {
    await need(req, P.read)
    const out = await bacaTerkunci(pool, async (c) => {
      const k = await kueriNominatif(c, req.query)
      const total = (await c.query(`${PENEMPATAN_CTE} SELECT count(*)::int AS n FROM baris WHERE ${k.where}`, k.args)).rows[0].n
      const rows = (await c.query(
        `${PENEMPATAN_CTE} SELECT * FROM baris WHERE ${k.where} ${URUT_SQL} LIMIT ${k.size} OFFSET ${(k.page - 1) * k.size}`, k.args)).rows
      const r = (await c.query(`${PENEMPATAN_CTE} SELECT ${RINGKAS_SQL} FROM baris WHERE ${k.lingkup}`, k.argsLingkup)).rows[0]
      return { items: rows.map(mapBaris), total, page: k.page, size: k.size, ringkasan: ringkas(r) }
    })
    respond(res, 200, out)
  }))

  // T34: HEAD tidak boleh menulis audit unduhan tanpa isi terkirim. Dipasang SEBELUM GET (Express memetakan HEAD ke GET).
  router.head('/unduh', handle(async (req, res) => {
    res.set('Allow', 'GET')
    throw new HttpError(405, 'method_not_allowed')
  }))

  router.get('/unduh', handle(async (req, res) => {
    await need(req, P.read)
    for (const [k, v] of Object.entries(req.query)) if (k !== 'bagian' || typeof v !== 'string') throw new HttpError(400, 'invalid_input')
    const bagian = req.query.bagian ?? ''
    if (bagian !== '' && !UUID_RE.test(bagian)) throw new HttpError(400, 'invalid_input')
    await jatahUnduh(req, res, async () => {
      const { daftar, rows } = await bacaTerkunci(pool, async (c) => {
        const d = (await c.query(
          `SELECT id::text, nama, nama_singkat FROM sdl_sumda_absen_bagian ${bagian ? 'WHERE id=$1::uuid' : ''}
            ORDER BY (urutan=0), urutan, lower(nama), id`, bagian ? [bagian] : [])).rows
        if (bagian && d.length === 0) throw new HttpError(404, 'not_found')
        const r = (await c.query(`${PENEMPATAN_CTE} SELECT *, b_id::text AS bid FROM baris ${bagian ? 'WHERE b_id=$1::uuid' : ''} ${URUT_SQL}`,
          bagian ? [bagian] : [])).rows
        return { daftar: d, rows: r }
      })
      // Nama sheet unik ≤ 31 karakter; "Gabungan" dicadangkan (T14).
      const unik = penamaSheet(bagian ? [] : [GABUNGAN])
      const lembar = (name, isi) => ({ name, widths: LEBAR_XLSX, rows: [JUDUL_XLSX.map((v) => ({ v, bold: true })), ...isi.map(barisXlsx)] })
      const sheets = []
      if (!bagian) sheets.push(lembar(GABUNGAN, rows))
      for (const b of daftar) sheets.push(lembar(unik(b.nama_singkat || namaSheetDari(b.nama)), rows.filter((r) => r.bid === b.id)))
      const tanpa = rows.filter((r) => r.grup === 2)
      if (!bagian && tanpa.length) sheets.push(lembar(unik('Tanpa formasi'), tanpa))
      const xlsx = buildXlsx(sheets)
      // Pola laporan.js: audit ekspor ditulis SEBELUM berkas dikirim; gagal -> 503 (handle).
      await withTransaction(pool, (c) => audit(c, req.actor, 'export', bagian || 'semua', { jumlah: rows.length, semua: !bagian }))
      res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      res.set('Content-Disposition', contentDisposition('attachment', bagian ? 'absen-bagian.xlsx' : 'absen-nominatif.xlsx'))
      res.set('X-Content-Type-Options', 'nosniff')
      res.set('Cache-Control', 'no-store')
      res.status(200).end(xlsx)
    })
  }))

  /* ------------------------------------------------------------ Formasi */

  router.get('/formasi', handle(async (req, res) => {
    await need(req, P.read)
    for (const [k, v] of Object.entries(req.query)) if (k !== 'bagian' || typeof v !== 'string') throw new HttpError(400, 'invalid_input')
    const bagian = req.query.bagian ?? ''
    if (bagian !== '' && !UUID_RE.test(bagian)) throw new HttpError(400, 'invalid_input')
    const out = await bacaTerkunci(pool, async (c) => {
      const b = (await c.query(
        `SELECT b.id::text, b.nama, b.nama_singkat, b.urutan, b.version, b.dsp_resmi, b.kelompok, b.alias,
                count(f.id)::int AS jumlah, coalesce(sum(f.dsp),0)::int AS dsp
           FROM sdl_sumda_absen_bagian b LEFT JOIN sdl_sumda_absen_formasi f ON f.bagian_id=b.id
          GROUP BY b.id ORDER BY (b.urutan=0), b.urutan, lower(b.nama), b.id`)).rows
      if (bagian && !b.some((x) => x.id === bagian)) throw new HttpError(404, 'not_found')
      const j = bagian ? (await c.query(
        `SELECT id::text, bagian_id::text, jabatan, nivelering, dsp, urutan, version FROM sdl_sumda_absen_formasi
          WHERE bagian_id=$1::uuid ORDER BY urutan, lower(jabatan), id`, [bagian])).rows : []
      const saran = (await c.query(
        `SELECT name FROM sdl_opsi_dropdown WHERE set_key='sumda-jabatan' ORDER BY lower(name), code LIMIT ${MAKS_SARAN}`)).rows
      return {
        bagian: b.map((x) => ({ ...mapBagian(x), jumlahJabatan: x.jumlah, dsp: x.dsp })),
        jabatan: j.map(mapJabatan),
        saran: { jabatan: saran.map((x) => x.name) },
      }
    })
    respond(res, 200, out)
  }))

  /** Mutasi formasi: satu transaksi + kunci yang sama dengan impor simpan (K11). */
  const mutasi = (fn) => withTransaction(pool, async (c) => { await c.query(KUNCI_FORMASI); return fn(c) })
  /** Review R5H52 D1: batas total formasi, diperiksa DI DALAM kunci formasi (tidak bisa dilewati dua permintaan serentak). */
  const totalFormasi = async (c) => (await c.query(
    `SELECT (SELECT count(*) FROM sdl_sumda_absen_bagian)::int AS bagian, count(*)::int AS jabatan, coalesce(sum(dsp),0)::int AS slot
       FROM sdl_sumda_absen_formasi`)).rows[0]
  const ambilBagian = async (c, id) => mapBagian((await c.query(
    `SELECT ${KOLOM_BAGIAN} FROM sdl_sumda_absen_bagian WHERE id=$1::uuid`, [id])).rows[0])
  const ambilJabatan = async (c, id) => mapJabatan((await c.query(
    'SELECT id::text, bagian_id::text, jabatan, nivelering, dsp, urutan, version FROM sdl_sumda_absen_formasi WHERE id=$1::uuid', [id])).rows[0])

  router.post('/formasi/bagian', hakKelola, json, handle(async (req, res) => {
    await need(req, P.manage)
    const b = body(req, ['nama', 'namaSingkat', 'urutan', 'dspResmi', 'kelompok', 'alias'])
    const nama = rapat(b.nama, 2, 200)
    const singkat = namaSingkat(b.namaSingkat ?? '')
    const urutan = b.urutan === undefined ? null : bulat(b.urutan, 0, 9999)
    const dspResmi = b.dspResmi === undefined ? null : dspResmiSah(b.dspResmi)
    const kelompok = b.kelompok === undefined ? null : kelompokSah(b.kelompok)
    const alias = b.alias === undefined ? [] : aliasSah(b.alias)
    const item = await mutasi(async (c) => {
      if ((await totalFormasi(c)).bagian >= MAKS_BAGIAN) throw new HttpError(409, 'batas_formasi')
      await cekAlias(c, null, { nama, namaSingkat: singkat, alias })
      const r = await c.query(
        `INSERT INTO sdl_sumda_absen_bagian(nama,nama_singkat,urutan,dsp_resmi,kelompok,alias,created_by,updated_by)
         VALUES($1,$2,coalesce($3::int,(SELECT least(9999,coalesce(max(urutan),0)+1) FROM sdl_sumda_absen_bagian)),$5,$6,$7::text[],$4,$4) RETURNING id::text`,
        [nama, singkat, urutan, req.actor, dspResmi, kelompok, alias])
      const id = r.rows[0].id
      await audit(c, req.actor, 'bagian.create', id, { version: 1 })
      return ambilBagian(c, id)
    })
    respond(res, 201, { item })
  }))

  router.patch('/formasi/bagian/:id', hakKelola, json, handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    const b = body(req, ['nama', 'namaSingkat', 'urutan', 'dspResmi', 'kelompok', 'alias', 'version'])
    const version = bulat(b.version, 1, 2147483647)
    const v = { nama: rapat(b.nama, 2, 200), nama_singkat: namaSingkat(b.namaSingkat ?? ''), urutan: bulat(b.urutan, 0, 9999) }
    // R5H53 (T14): tiga kunci baru opsional — tidak dikirim = nilai lama.
    const baru = {}
    if (Object.hasOwn(b, 'dspResmi')) baru.dsp_resmi = dspResmiSah(b.dspResmi)
    if (Object.hasOwn(b, 'kelompok')) baru.kelompok = kelompokSah(b.kelompok)
    if (Object.hasOwn(b, 'alias')) baru.alias = aliasSah(b.alias)
    const item = await mutasi(async (c) => {
      const cur = (await c.query('SELECT nama, nama_singkat, urutan, version, dsp_resmi, kelompok, alias FROM sdl_sumda_absen_bagian WHERE id=$1::uuid FOR UPDATE', [id])).rows[0]
      if (!cur) throw new HttpError(404, 'not_found')
      if (cur.version !== version) throw new HttpError(409, 'version_conflict')
      const akhir = { ...v, dsp_resmi: cur.dsp_resmi, kelompok: cur.kelompok, alias: cur.alias, ...baru }
      const fields = Object.keys(akhir).filter((k) => JSON.stringify(cur[k]) !== JSON.stringify(akhir[k]))
      if (fields.some((k) => ['nama', 'nama_singkat', 'alias'].includes(k))) {
        await cekAlias(c, id, { nama: akhir.nama, namaSingkat: akhir.nama_singkat, alias: akhir.alias })
      }
      await c.query(
        `UPDATE sdl_sumda_absen_bagian SET nama=$2, nama_singkat=$3, urutan=$4, dsp_resmi=$6, kelompok=$7, alias=$8::text[],
                version=version+1, updated_by=$5, updated_at=now() WHERE id=$1::uuid`,
        [id, akhir.nama, akhir.nama_singkat, akhir.urutan, req.actor, akhir.dsp_resmi, akhir.kelompok, akhir.alias])
      await audit(c, req.actor, 'bagian.update', id, { fields, version: version + 1 })
      return ambilBagian(c, id)
    })
    respond(res, 200, { item })
  }))

  router.delete('/formasi/bagian/:id', handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    const version = versiKueri(req)
    await mutasi(async (c) => {
      const cur = (await c.query('SELECT version FROM sdl_sumda_absen_bagian WHERE id=$1::uuid FOR UPDATE', [id])).rows[0]
      if (!cur) throw new HttpError(404, 'not_found')
      if (cur.version !== version) throw new HttpError(409, 'version_conflict')
      if ((await c.query('SELECT 1 FROM sdl_sumda_absen_formasi WHERE bagian_id=$1::uuid LIMIT 1', [id])).rowCount) throw new HttpError(409, 'bagian_berisi')
      await c.query('DELETE FROM sdl_sumda_absen_bagian WHERE id=$1::uuid', [id])
      await audit(c, req.actor, 'bagian.delete', id, { version })
    })
    res.set('Cache-Control', 'no-store')
    res.status(204).end()
  }))

  router.post('/formasi/jabatan', hakKelola, json, handle(async (req, res) => {
    await need(req, P.manage)
    const b = body(req, ['bagianId', 'jabatan', 'nivelering', 'dsp', 'urutan'])
    if (typeof b.bagianId !== 'string' || !UUID_RE.test(b.bagianId)) throw new HttpError(400, 'invalid_input')
    const v = {
      jabatan: rapat(b.jabatan, 1, 200), nivelering: rapat(b.nivelering ?? '', 0, 100), dsp: bulat(b.dsp, 0, MAKS_DSP),
      urutan: b.urutan === undefined ? null : bulat(b.urutan, 0, 99999),
    }
    const item = await mutasi(async (c) => {
      if (!(await c.query('SELECT 1 FROM sdl_sumda_absen_bagian WHERE id=$1::uuid FOR SHARE', [b.bagianId])).rowCount) throw new HttpError(400, 'invalid_input')
      const tot = await totalFormasi(c)
      if (tot.jabatan >= MAKS_FORMASI || tot.slot + v.dsp > MAKS_SLOT) throw new HttpError(409, 'batas_formasi')
      const r = await c.query(
        `INSERT INTO sdl_sumda_absen_formasi(bagian_id,jabatan,nivelering,dsp,urutan,created_by,updated_by)
         VALUES($1::uuid,$2,$3,$4,coalesce($5::int,(SELECT least(99999,coalesce(max(urutan),0)+10) FROM sdl_sumda_absen_formasi WHERE bagian_id=$1::uuid)),$6,$6)
         RETURNING id::text`, [b.bagianId, v.jabatan, v.nivelering, v.dsp, v.urutan, req.actor])
      const id = r.rows[0].id
      await audit(c, req.actor, 'formasi.create', id, { bagianId: b.bagianId, dsp: v.dsp, version: 1 })
      return ambilJabatan(c, id)
    })
    respond(res, 201, { item })
  }))

  router.patch('/formasi/jabatan/:id', hakKelola, json, handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    const b = body(req, ['jabatan', 'nivelering', 'dsp', 'urutan', 'version'])
    const version = bulat(b.version, 1, 2147483647)
    const v = { jabatan: rapat(b.jabatan, 1, 200), nivelering: rapat(b.nivelering ?? '', 0, 100), dsp: bulat(b.dsp, 0, MAKS_DSP), urutan: bulat(b.urutan, 0, 99999) }
    const item = await mutasi(async (c) => {
      const cur = (await c.query('SELECT bagian_id::text, jabatan, nivelering, dsp, urutan, version FROM sdl_sumda_absen_formasi WHERE id=$1::uuid FOR UPDATE', [id])).rows[0]
      if (!cur) throw new HttpError(404, 'not_found')
      if (cur.version !== version) throw new HttpError(409, 'version_conflict')
      if (v.dsp > cur.dsp && (await totalFormasi(c)).slot - cur.dsp + v.dsp > MAKS_SLOT) throw new HttpError(409, 'batas_formasi')
      const fields = Object.keys(v).filter((k) => cur[k] !== v[k])
      await c.query(
        `UPDATE sdl_sumda_absen_formasi SET jabatan=$2, nivelering=$3, dsp=$4, urutan=$5, version=version+1, updated_by=$6, updated_at=now() WHERE id=$1::uuid`,
        [id, v.jabatan, v.nivelering, v.dsp, v.urutan, req.actor])
      await audit(c, req.actor, 'formasi.update', id, { bagianId: cur.bagian_id, fields, version: version + 1 })
      return ambilJabatan(c, id)
    })
    respond(res, 200, { item })
  }))

  router.delete('/formasi/jabatan/:id', handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    const version = versiKueri(req)
    await mutasi(async (c) => {
      const cur = (await c.query('SELECT bagian_id::text, version FROM sdl_sumda_absen_formasi WHERE id=$1::uuid FOR UPDATE', [id])).rows[0]
      if (!cur) throw new HttpError(404, 'not_found')
      if (cur.version !== version) throw new HttpError(409, 'version_conflict')
      await c.query('DELETE FROM sdl_sumda_absen_formasi WHERE id=$1::uuid', [id])
      await audit(c, req.actor, 'formasi.delete', id, { bagianId: cur.bagian_id, version })
    })
    res.set('Cache-Control', 'no-store')
    res.status(204).end()
  }))

  /** Urutan: `ids` harus TEPAT seluruh bagian (tanpa bagianId) atau seluruh jabatan satu bagian; bagian 1, 2, 3 …, jabatan (i+1)×10 (I1). */
  router.post('/formasi/urutan', hakKelola, json, handle(async (req, res) => {
    await need(req, P.manage)
    const b = body(req, ['bagianId', 'ids'])
    const bagianId = b.bagianId ?? null
    if (bagianId !== null && (typeof bagianId !== 'string' || !UUID_RE.test(bagianId))) throw new HttpError(400, 'invalid_input')
    if (!Array.isArray(b.ids) || b.ids.length === 0 || b.ids.length > MAKS_URUTAN
      || b.ids.some((x) => typeof x !== 'string' || !UUID_RE.test(x)) || new Set(b.ids.map((x) => x.toLowerCase())).size !== b.ids.length) {
      throw new HttpError(400, 'invalid_input')
    }
    const ids = b.ids.map((x) => x.toLowerCase())
    const tabel = bagianId ? 'sdl_sumda_absen_formasi' : 'sdl_sumda_absen_bagian'
    await mutasi(async (c) => {
      const ada = (await c.query(
        `SELECT id::text FROM ${tabel} ${bagianId ? 'WHERE bagian_id=$1::uuid' : ''} ORDER BY id FOR UPDATE`, bagianId ? [bagianId] : [])).rows.map((r) => r.id)
      if (ada.length !== ids.length || ids.some((x) => !ada.includes(x))) throw new HttpError(409, 'urutan_tidak_lengkap')
      await c.query(
        `UPDATE ${tabel} t SET urutan=x.u, version=t.version+1, updated_by=$3, updated_at=now()
           FROM unnest($1::uuid[],$2::int[]) AS x(id,u) WHERE t.id=x.id AND t.urutan<>x.u`,
        // Bagian: 1, 2, 3, … (= URUTAN BAGIAN di Excel); jabatan: 10, 20, 30, … (ruang sisip untuk impor).
        [ids, ids.map((_, i) => (bagianId ? (i + 1) * 10 : i + 1)), req.actor])
      await audit(c, req.actor, 'urutan', bagianId ?? 'bagian', { bagianId, jumlah: ids.length })
    })
    respond(res, 200, { ok: true })
  }))

  pasangImporAbsen(router, { pool, need, handle, P })
  // R5H53: rekap, DSP golongan, tutup buku (absen-arsip.js; hak M sebelum body).
  pasangArsipAbsen(router, { pool, need, P })
  // R5H55: register Keluar-Masuk + riwayat Sprin Luar Struktur (hak M sebelum body).
  pasangKeluarMasukAbsen(router, { pool, need, P })
  pasangSprinAbsen(router, { pool, need, P })

  router.use(notFound)
  return router
}
