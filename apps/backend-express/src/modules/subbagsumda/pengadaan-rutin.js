import { Router } from 'express'

import { withTransaction } from '../../db.js'
import { notFound } from '../../http/middleware.js'
import { BODY_LIMITS, rawBody } from '../../http/payload.js'
import { createFileStore } from '../../storage/files.js'
import { respond } from '../subbagren/shared.js'
import { berkasCsv, pasangHeaderCsv } from './csv.js'
import { MAKS_PDF, bacaPdf, bukaPdfDari, pasangHeaderUnduh, simpanLampiran } from './lampiran.js'
import { pasangImporRutin } from './rutin-impor.js'
import {
  BULAN,
  DARI_ITEM,
  FIELD_ITEM,
  KATEGORI_RUTIN,
  KOLOM_ITEM,
  MAKS_ITEM,
  P,
  SUBJEK,
  URUT_ITEM,
  kategori as kategoriSah,
  mapItem,
  mapSubtotal,
  nilaiBulan,
  nilaiItem,
  subtotalSql,
  tahun as tahunSah,
  versi,
} from './rutin-nilai.js'
import { HARI_INI, HttpError, body, idParam, makeHandle, permit, teks } from './umum.js'

const TABEL = 'sdl_sumda_rutin_item'
const BATAS_EKSPOR = 20000
const KUERI_DAFTAR = ['tahun', 'kategori', 'q']
const handle = makeHandle({ sdl_sumda_rutin_item_uraian_uq: 'uraian_ganda' })

/** Audit tanpa uraian, rupiah, atau nama berkas: hanya kunci daftar putih. */
async function audit(c, actor, event, subject, meta = {}) {
  const out = {}
  for (const k of ['tahun', 'kategori', 'version', 'jumlah', 'baru', 'ubah', 'sama', 'filter'])
    if (Object.hasOwn(meta, k)) out[k] = meta[k]
  await c.query(
    'INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
    [actor, `${SUBJEK}.${event}`, SUBJEK, subject, out],
  )
}

async function ambil(c, id) {
  const r = await c.query(`SELECT ${KOLOM_ITEM} ${DARI_ITEM} WHERE i.id=$1::uuid`, [id])
  if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
  return mapItem(r.rows[0])
}

async function kunci(c, id) {
  const r = await c.query('SELECT id::text,tahun,version FROM sdl_sumda_rutin_item WHERE id=$1::uuid FOR UPDATE', [id])
  if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
  return r.rows[0]
}

/** K-R2: tahun berjalan (WIB) bila punya data; bila tidak, tahun terbaru yang punya data; bila kosong, tahun berjalan. */
async function infoTahun(c) {
  const r = (
    await c.query(
      `SELECT extract(year FROM ${HARI_INI})::int AS berjalan,
            ARRAY(SELECT DISTINCT tahun FROM sdl_sumda_rutin_item ORDER BY tahun DESC)::int[] AS ada`,
    )
  ).rows[0]
  const ada = r.ada ?? []
  return { berjalan: r.berjalan, ada, bawaan: ada.includes(r.berjalan) ? r.berjalan : (ada[0] ?? r.berjalan) }
}

/** Kueri strict daftar/ekspor -> {where, args, tahun, filter}. Semua penyaringan di SQL. */
async function filterDaftar(c, query, boleh = KUERI_DAFTAR) {
  for (const [k, v] of Object.entries(query))
    if (!boleh.includes(k) || typeof v !== 'string') throw new HttpError(400, 'invalid_input')
  const tahun = query.tahun === undefined || query.tahun === '' ? (await infoTahun(c)).bawaan : tahunSah(query.tahun)
  const kategori = query.kategori === undefined || query.kategori === '' ? '' : kategoriSah(query.kategori)
  const q = teks(query.q ?? '', 0, 100)
  const args = [tahun]
  const where = ['i.tahun=$1']
  if (kategori) {
    args.push(kategori)
    where.push(`i.kategori=$${args.length}`)
  }
  if (q) {
    args.push(`%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`)
    where.push(`(i.uraian ILIKE $${args.length} OR i.no_kontrak ILIKE $${args.length})`)
  }
  return { where: where.join(' AND '), args, tahun, filter: { kategori: kategori || null, q: q !== '' } }
}

async function bacaTahunan(pool, query) {
  return withTransaction(pool, async (c) => {
    await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY')
    await c.query("SET LOCAL statement_timeout = '10s'")
    const f = await filterDaftar(c, query)
    const items = (
      await c.query(`SELECT ${KOLOM_ITEM} ${DARI_ITEM} WHERE ${f.where} ${URUT_ITEM} LIMIT ${BATAS_EKSPOR + 1}`, f.args)
    ).rows
    if (items.length > BATAS_EKSPOR) throw new HttpError(413, 'terlalu_banyak')
    const subtotal = (await c.query(subtotalSql(f.where), f.args)).rows[0]
    return { ...f, items: items.map(mapItem), subtotal: mapSubtotal(subtotal) }
  })
}

export function createSumdaRutinRouter({ pool, config, files: store = createFileStore(config) }) {
  const evidenceKey = config?.evidenceKey
  const router = Router()
  const json = rawBody(BODY_LIMITS.SUMDA)
  const { can, need } = permit(pool)

  /** K16 R5H36: manage juga memberi hak baca. Diputus di SQL sebelum data dibaca. */
  async function needRead(req) {
    const [r, m] = await Promise.all([can(req.actor, P.read), can(req.actor, P.manage)])
    if (!r && !m) throw new HttpError(403, 'access_denied')
  }

  router.get(
    '/opsi',
    handle(async (req, res) => {
      if (Object.keys(req.query).length) throw new HttpError(400, 'invalid_input')
      const [read, manage] = await Promise.all([P.read, P.manage].map((k) => can(req.actor, k)))
      const baca = read || manage
      const t = await infoTahun(pool)
      respond(res, 200, {
        canRead: baca,
        canManage: manage,
        canExport: baca,
        kategori: Object.entries(KATEGORI_RUTIN).map(([kode, label]) => ({ kode, label })),
        // Daftar tahun = data; hanya untuk pemegang hak baca.
        tahun: baca ? t.ada : [],
        tahunBerjalan: t.berjalan,
        tahunBawaan: baca ? t.bawaan : t.berjalan,
        maksItem: MAKS_ITEM,
        maksPdf: MAKS_PDF,
      })
    }),
  )

  router.get(
    '/ringkasan',
    handle(async (req, res) => {
      await needRead(req)
      for (const [k, v] of Object.entries(req.query))
        if (k !== 'tahun' || typeof v !== 'string') throw new HttpError(400, 'invalid_input')
      const out = await withTransaction(pool, async (c) => {
        await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY')
        await c.query("SET LOCAL statement_timeout = '5s'")
        const t = await infoTahun(c)
        const tahun = req.query.tahun ? tahunSah(req.query.tahun) : t.bawaan
        const sub = mapSubtotal((await c.query(subtotalSql('i.tahun=$1'), [tahun])).rows[0])
        const per = (
          await c.query(
            `SELECT i.kategori, count(*)::int AS jumlah, sum(i.pagu)::text AS pagu, sum(b.r)::text AS total_rpd, sum(b.z)::text AS total_realisasi
           FROM sdl_sumda_rutin_item i
           LEFT JOIN LATERAL (SELECT coalesce(sum(x.rencana),0) AS r, coalesce(sum(x.realisasi),0) AS z
                                FROM sdl_sumda_rutin_bulan x WHERE x.item_id=i.id) b ON TRUE
          WHERE i.tahun=$1 GROUP BY i.kategori`,
            [tahun],
          )
        ).rows
        const peta = new Map(per.map((r) => [r.kategori, r]))
        return {
          tahun,
          tahunTersedia: t.ada,
          tahunBerjalan: t.berjalan,
          jumlahItem: sub.jumlah,
          pagu: sub.pagu,
          totalRpd: sub.totalRpd,
          totalRealisasi: sub.totalRealisasi,
          sisaPagu: sub.sisaPagu,
          penyerapan: sub.penyerapan,
          melebihiPagu: sub.melebihiPagu,
          perBulan: sub.bulan,
          perKategori: Object.entries(KATEGORI_RUTIN).map(([kode, label]) => {
            const r = peta.get(kode)
            return {
              kode,
              label,
              jumlah: r?.jumlah ?? 0,
              pagu: r?.pagu ?? '0',
              totalRpd: r?.total_rpd ?? '0',
              totalRealisasi: r?.total_realisasi ?? '0',
            }
          }),
        }
      })
      respond(res, 200, out)
    }),
  )

  router.get(
    '/ekspor.csv',
    handle(async (req, res) => {
      await needRead(req)
      const d = await bacaTahunan(pool, req.query)
      // T15: rupiah sebagai BigInt supaya sisa negatif tidak diberi awalan ' oleh penangkal formula.
      const rp = (s) => (s === null || s === undefined ? null : BigInt(s))
      const header = [
        'NO',
        'URAIAN',
        'KATEGORI',
        'NO KONTRAK',
        'VOLUME',
        'SATUAN',
        `PAGU RKAKL ${d.tahun}`,
        'NILAI KONTRAK',
        ...BULAN.map((b) => `${b} (RENCANA)`),
        'TOTAL RPD',
        'SISA PAGU',
        ...BULAN.map((b) => `${b} (REALISASI)`),
        'TOTAL REALISASI',
        'PENYERAPAN %',
      ]
      const rows = d.items.map((it, i) => [
        i + 1,
        it.uraian,
        it.kategoriLabel,
        it.noKontrak,
        it.volume ?? '',
        it.satuan,
        rp(it.pagu),
        rp(it.nilaiKontrak),
        ...it.bulan.map((b) => rp(b.rencana)),
        rp(it.totalRpd),
        rp(it.sisaPagu),
        ...it.bulan.map((b) => rp(b.realisasi)),
        rp(it.totalRealisasi),
        it.penyerapan ?? '',
      ])
      const s = d.subtotal
      rows.push([
        '',
        'SUBTOTAL',
        '',
        '',
        '',
        '',
        rp(s.pagu),
        rp(s.nilaiKontrak),
        ...s.bulan.map((b) => rp(b.rencana)),
        rp(s.totalRpd),
        rp(s.sisaPagu),
        ...s.bulan.map((b) => rp(b.realisasi)),
        rp(s.totalRealisasi),
        s.penyerapan ?? '',
      ])
      const buf = berkasCsv(header, rows)
      const tgl = (await pool.query(`SELECT to_char(${HARI_INI},'YYYYMMDD') AS d`)).rows[0].d
      // Pola R5H32 K43: audit LEBIH DULU; gagal -> 503 tanpa data.
      try {
        await withTransaction(pool, (c) =>
          audit(c, req.actor, 'export', 'ekspor', { tahun: d.tahun, jumlah: d.items.length, filter: d.filter }),
        )
      } catch {
        throw new HttpError(503, 'database_unavailable')
      }
      pasangHeaderCsv(res, `sumda-belanja-rutin-${d.tahun}-${tgl}.csv`)
      res.status(200).end(buf)
    }),
  )

  pasangImporRutin(router, { pool, need, handle })

  router.get(
    '/',
    handle(async (req, res) => {
      await needRead(req)
      const d = await bacaTahunan(pool, req.query)
      respond(res, 200, { tahun: d.tahun, items: d.items, subtotal: d.subtotal, jumlah: d.items.length })
    }),
  )

  router.post(
    '/',
    json,
    handle(async (req, res) => {
      await need(req, P.manage)
      const b = body(req, ['tahun', ...FIELD_ITEM])
      const tahun = tahunSah(b.tahun)
      const v = nilaiItem(b)
      const item = await withTransaction(pool, async (c) => {
        await c.query("SELECT pg_advisory_xact_lock(hashtext('sdl_sumda_rutin'), $1::int)", [tahun])
        const r = (
          await c.query(
            'SELECT count(*)::int AS n, coalesce(max(urut),0)::int AS m FROM sdl_sumda_rutin_item WHERE tahun=$1',
            [tahun],
          )
        ).rows[0]
        if (r.n >= MAKS_ITEM) throw new HttpError(409, 'batas_item')
        const id = (
          await c.query(
            `INSERT INTO sdl_sumda_rutin_item(tahun,urut,kategori,uraian,no_kontrak,volume,satuan,pagu,nilai_kontrak,catatan,created_by,updated_by)
         VALUES($1,$2,$3,$4,$5,$6::numeric,$7,$8::numeric,$9::numeric,$10,$11,$11) RETURNING id::text`,
            [
              tahun,
              v.urut ?? Math.min(9999, r.m + 1),
              v.kategori,
              v.uraian,
              v.noKontrak,
              v.volume,
              v.satuan,
              v.pagu,
              v.nilaiKontrak,
              v.catatan,
              req.actor,
            ],
          )
        ).rows[0].id
        await c.query(
          'INSERT INTO sdl_sumda_rutin_bulan(item_id,bulan) SELECT $1::uuid, g FROM generate_series(1,12) g',
          [id],
        )
        await audit(c, req.actor, 'create', id, { tahun, kategori: v.kategori })
        return ambil(c, id)
      })
      respond(res, 201, { item })
    }),
  )

  router.get(
    '/:id',
    handle(async (req, res) => {
      await needRead(req)
      const id = idParam(req.params.id)
      respond(res, 200, { item: await ambil(pool, id) })
    }),
  )

  router.patch(
    '/:id',
    json,
    handle(async (req, res) => {
      await need(req, P.manage)
      const id = idParam(req.params.id)
      const b = body(req, [...FIELD_ITEM, 'version'])
      const version = versi(b.version)
      const v = nilaiItem(b)
      const item = await withTransaction(pool, async (c) => {
        const k = await kunci(c, id)
        if (k.version !== version) throw new HttpError(409, 'version_conflict')
        await c.query(
          `UPDATE sdl_sumda_rutin_item SET kategori=$2,uraian=$3,no_kontrak=$4,volume=$5::numeric,satuan=$6,pagu=$7::numeric,
                nilai_kontrak=$8::numeric,catatan=$9,urut=coalesce($10,urut),updated_by=$11,updated_at=now(),version=version+1
          WHERE id=$1::uuid`,
          [
            id,
            v.kategori,
            v.uraian,
            v.noKontrak,
            v.volume,
            v.satuan,
            v.pagu,
            v.nilaiKontrak,
            v.catatan,
            v.urut,
            req.actor,
          ],
        )
        await audit(c, req.actor, 'update', id, { tahun: k.tahun, kategori: v.kategori, version: version + 1 })
        return ambil(c, id)
      })
      respond(res, 200, { item })
    }),
  )

  router.put(
    '/:id/bulan',
    json,
    handle(async (req, res) => {
      await need(req, P.manage)
      const id = idParam(req.params.id)
      const b = body(req, ['version', 'bulan'])
      const version = versi(b.version)
      const bulan = nilaiBulan(b.bulan)
      const item = await withTransaction(pool, async (c) => {
        const k = await kunci(c, id)
        if (k.version !== version) throw new HttpError(409, 'version_conflict')
        await c.query(
          `INSERT INTO sdl_sumda_rutin_bulan(item_id,bulan,rencana,realisasi)
         SELECT $1::uuid, g, ($2::text[])[g]::numeric, ($3::text[])[g]::numeric FROM generate_series(1,12) g
         ON CONFLICT (item_id,bulan) DO UPDATE SET rencana=EXCLUDED.rencana, realisasi=EXCLUDED.realisasi`,
          [id, bulan.map((x) => x.rencana), bulan.map((x) => x.realisasi)],
        )
        await c.query(
          'UPDATE sdl_sumda_rutin_item SET updated_by=$2,updated_at=now(),version=version+1 WHERE id=$1::uuid',
          [id, req.actor],
        )
        await audit(c, req.actor, 'bulan', id, { tahun: k.tahun, version: version + 1 })
        return ambil(c, id)
      })
      respond(res, 200, { item })
    }),
  )

  router.delete(
    '/:id',
    handle(async (req, res) => {
      await need(req, P.manage)
      const id = idParam(req.params.id)
      for (const [k, v] of Object.entries(req.query))
        if (k !== 'version' || typeof v !== 'string') throw new HttpError(400, 'invalid_input')
      if (!/^\d{1,9}$/.test(req.query.version ?? '')) throw new HttpError(400, 'invalid_input')
      const version = versi(Number(req.query.version))
      await withTransaction(pool, async (c) => {
        const k = await kunci(c, id)
        if (k.version !== version) throw new HttpError(409, 'version_conflict')
        // K13: di bawah kunci item. Baris bulan ikut terhapus (FK CASCADE 093); objek kontrak (s3) disapu pembersih R6C.
        const ada = (
          await c.query(
            'SELECT EXISTS(SELECT 1 FROM sdl_sumda_rutin_bulan WHERE item_id=$1::uuid AND realisasi>0) AS ok',
            [id],
          )
        ).rows[0].ok
        if (ada) throw new HttpError(409, 'ada_realisasi')
        await c.query('DELETE FROM sdl_sumda_rutin_item WHERE id=$1::uuid', [id])
        await audit(c, req.actor, 'delete', id, { tahun: k.tahun, version })
      })
      respond(res, 200, { ok: true })
    }),
  )

  /** Satu PDF kontrak per item, mengganti yang lama. Hak diperiksa SEBELUM body dibaca (403 mendahului 413). */
  router.post(
    '/:id/kontrak',
    handle(async (req, res) => {
      await need(req, P.manage)
      const id = idParam(req.params.id)
      if ((await pool.query('SELECT 1 FROM sdl_sumda_rutin_item WHERE id=$1::uuid', [id])).rowCount !== 1)
        throw new HttpError(404, 'not_found')
      const { blob, filename, sealed, digest } = await bacaPdf(req, evidenceKey)
      const item = await simpanLampiran(store, TABEL, sealed, (s) =>
        withTransaction(pool, async (c) => {
          const k = await kunci(c, id)
          await c.query(
            `UPDATE sdl_sumda_rutin_item SET filename=$2,size_bytes=$3,sha256=$4,body=$5,storage_key=$6,berkas_by=$7,berkas_at=now(),
                updated_by=$7,updated_at=now(),version=version+1 WHERE id=$1::uuid`,
            [id, filename, blob.length, digest, s.body, s.storageKey, req.actor],
          )
          await audit(c, req.actor, 'kontrak.add', id, { tahun: k.tahun, version: k.version + 1 })
          return ambil(c, id)
        }),
      )
      respond(res, 201, { item })
    }),
  )

  // R5H49b D2: HEAD tidak boleh menulis audit unduhan tanpa isi terkirim. Dipasang sebelum GET (Express memetakan HEAD ke GET).
  router.head(
    '/:id/kontrak',
    handle(async (req, res) => {
      res.set('Allow', 'GET')
      throw new HttpError(405, 'method_not_allowed')
    }),
  )

  router.get(
    '/:id/kontrak',
    handle(async (req, res) => {
      await needRead(req)
      const id = idParam(req.params.id)
      const r = await pool.query(
        'SELECT tahun,filename,sha256,body,storage_key FROM sdl_sumda_rutin_item WHERE id=$1::uuid AND sha256 IS NOT NULL',
        [id],
      )
      if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
      const plain = await bukaPdfDari(store, TABEL, r.rows[0], evidenceKey)
      pasangHeaderUnduh(res, r.rows[0].filename)
      await withTransaction(pool, (c) => audit(c, req.actor, 'kontrak.download', id, { tahun: r.rows[0].tahun }))
      res.status(200).end(plain)
    }),
  )

  router.delete(
    '/:id/kontrak',
    handle(async (req, res) => {
      await need(req, P.manage)
      const id = idParam(req.params.id)
      const item = await withTransaction(pool, async (c) => {
        const k = await kunci(c, id)
        const r = await c.query(
          `UPDATE sdl_sumda_rutin_item SET filename=NULL,size_bytes=NULL,sha256=NULL,body=NULL,storage_key=NULL,berkas_by=NULL,berkas_at=NULL,
                updated_by=$2,updated_at=now(),version=version+1 WHERE id=$1::uuid AND sha256 IS NOT NULL`,
          [id, req.actor],
        )
        if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
        await audit(c, req.actor, 'kontrak.delete', id, { tahun: k.tahun, version: k.version + 1 })
        return ambil(c, id)
      })
      respond(res, 200, { item })
    }),
  )

  // T2: path /rutin/... yang tidak dikenal berhenti di sini, tidak jatuh ke router paket `/:id`.
  router.use(notFound)
  return router
}
