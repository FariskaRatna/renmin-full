import { withTransaction } from '../../db.js'
import { BODY_LIMITS, rawBody } from '../../http/payload.js'
import { parseGoInt, respond } from '../subbagren/shared.js'
import { UKURAN_HALAMAN, audit, like } from './absen-baca.js'
import { KUNCI_FORMASI } from './absen-impor.js'
import { kelompokEfektif } from './absen-rekap.js'
import { AMBANG_SPRIN_HARI, BATAS_SPRIN, MAKS_SPRIN_PERSONEL, STATUS_SPRIN, instansiDariJabatan, kunciSprin } from './absen-tahap3.js'
import { PENEMPATAN_CTE } from './absen-tempat.js'
import { namaRapat } from './personel-opsi.js'
import { bacaTerkunci } from './ukp.js'
import { HARI_INI, HttpError, UUID_RE, body, cariNomorSql, idParam, makeHandle, tanggal, teks } from './umum.js'

/**
 * R5H55 K3: Luar Struktur — riwayat Sprin per personel (no. Sprin, instansi, TMT mulai/berakhir), tanpa lampiran. Migrasi 104.
 * EXPRESS SAJA. Dokumen: docs/R5H55-SUMDA-ABSEN-KELUAR-MASUK.md § Rencana Implementasi (R3, R4, R5, R8, R9, R14).
 *
 *   GET    /api/v1/subbagsumda/absen/luar-struktur?status=&q=&page=&size=   R  personel di bagian berkelompok Luar Struktur
 *   GET    /api/v1/subbagsumda/absen/luar-struktur/:personelId/sprin        R  riwayat (personel Aktif saja, T19)
 *   POST   /api/v1/subbagsumda/absen/luar-struktur/sprin                    M  (hak sebelum body)
 *   PATCH  /api/v1/subbagsumda/absen/luar-struktur/sprin/:id                M  (hak sebelum body)
 *   DELETE /api/v1/subbagsumda/absen/luar-struktur/sprin/:id?version=       M  hapus lunak
 *
 * R4: daftar = personel Aktif yang PENEMPATAN-nya (absen-tempat.js, satu rumus dengan rekap R5H53) jatuh ke bagian berkelompok
 * efektif Luar Struktur. Kelompok efektif hanya ada di JS (T21): pemanggil mengirim id bagian (data konfigurasi, bukan data
 * orang) sebagai parameter; personel tetap disaring di SQL. Status Sprin dihitung di SQL (STATUS_SPRIN_SQL ≡ statusSprin).
 *
 * OTORISASI: bukan Engine A dan bukan Engine B. Guard operasional + PERMIT_SQL Sumda (umum.js), diputus sebelum data atau
 * body dibaca. Tanpa predikat visibilitas per baris (K4). Audit tanpa nomor Sprin, instansi, atau tanggal.
 */

const handle = makeHandle({ sdl_sumda_absen_sprin_kunci_uq: 'sprin_ganda' })

/** Status Sprin alias `s` (kolom tmt_mulai, tmt_berakhir, id). Padanan JS: statusSprin (absen-tahap3.js). */
export const STATUS_SPRIN_SQL = (s) => `CASE WHEN ${s}.id IS NULL THEN 'tanpa_sprin'
  WHEN ${s}.tmt_mulai IS NOT NULL AND ${s}.tmt_berakhir IS NOT NULL AND ${s}.tmt_berakhir < ${s}.tmt_mulai THEN 'periksa'
  WHEN ${s}.tmt_mulai IS NOT NULL AND ${s}.tmt_mulai > ${HARI_INI} THEN 'belum_mulai'
  WHEN ${s}.tmt_berakhir IS NULL THEN 'berlaku'
  WHEN ${s}.tmt_berakhir < ${HARI_INI} THEN 'berakhir'
  WHEN ${s}.tmt_berakhir - ${HARI_INI} <= ${AMBANG_SPRIN_HARI} THEN 'segera_berakhir'
  ELSE 'berlaku' END`
/** Urutan tampil: yang perlu perhatian dulu. */
const PRIORITAS = `array_position(ARRAY['berakhir','segera_berakhir','periksa','tanpa_sprin','belum_mulai','berlaku']::text[], status)`

/**
 * Sprin "terkini" satu personel: yang SUDAH mulai dengan TMT mulai terbaru; bila belum ada yang mulai, yang akan datang.
 * (Sprin perpanjangan yang belum mulai tidak menutupi Sprin yang sedang berjalan.)
 */
const SPRIN_TERKINI = (p) => `LEFT JOIN LATERAL (
   SELECT x.id, x.nomor, x.instansi, x.tmt_mulai, x.tmt_berakhir FROM sdl_sumda_absen_sprin x
    WHERE x.personel_id = ${p} AND x.dihapus_at IS NULL
    ORDER BY (x.tmt_mulai IS NOT NULL AND x.tmt_mulai > ${HARI_INI}), x.tmt_mulai DESC NULLS LAST, x.created_at DESC, x.id DESC LIMIT 1) s ON TRUE`

const mapSprin = (r, jabatan) => ({
  id: r.id, nomor: r.nomor, instansi: r.instansi || instansiDariJabatan(jabatan), instansiOtomatis: r.instansi === '',
  tmtMulai: r.tmt_mulai, tmtBerakhir: r.tmt_berakhir,
})

function kueriKetat(req, izin) {
  for (const [k, v] of Object.entries(req.query)) if (!izin.includes(k) || typeof v !== 'string') throw new HttpError(400, 'invalid_input')
  return (k) => req.query[k] ?? ''
}
const versiKueri = (req) => {
  const v = parseGoInt(String(req.query.version ?? ''))
  if (v === undefined || v < 1) throw new HttpError(400, 'invalid_input')
  return v
}
const rapat = (v, max) => namaRapat(teks(v, 0, max))

/** Isian Sprin dari formulir. Berakhir < mulai → 400 tmt_terbalik (R3: hanya data impor yang boleh terbalik, bertanda). */
function isiSprin(b) {
  const v = {
    nomor: rapat(b.nomor, BATAS_SPRIN.nomor), instansi: rapat(b.instansi, BATAS_SPRIN.instansi),
    tmtMulai: tanggal(b.tmtMulai, 1940, 2100), tmtBerakhir: tanggal(b.tmtBerakhir, 1940, 2100),
  }
  if (v.nomor === '' && !v.tmtMulai) throw new HttpError(400, 'invalid_input')
  if (v.tmtMulai && v.tmtBerakhir && v.tmtBerakhir < v.tmtMulai) throw new HttpError(400, 'tmt_terbalik')
  return v
}
const KUNCI_ISI = ['nomor', 'instansi', 'tmtMulai', 'tmtBerakhir']
const KOLOM_DB = { nomor: 'nomor', instansi: 'instansi', tmtMulai: 'tmt_mulai', tmtBerakhir: 'tmt_berakhir' }
const KOLOM_SPRIN = `s.id::text, s.nomor, s.instansi, s.tmt_mulai::text, s.tmt_berakhir::text, s.sumber, s.version,
  (s.tmt_mulai IS NOT NULL AND s.tmt_berakhir IS NOT NULL AND s.tmt_berakhir < s.tmt_mulai) AS terbalik, ${STATUS_SPRIN_SQL('s')} AS status,
  (s.tmt_berakhir - ${HARI_INI})::int AS sisa`
const KOLOM_PERSONEL = `p.id::text, p.nama, p.pangkat, coalesce(rm.short_name, p.pangkat) AS pangkat_label, coalesce(p.nrp,'') AS nrp,
  coalesce(p.nip,'') AS nip, coalesce(p.jabatan,'') AS jabatan`
const JOIN_PANGKAT = "LEFT JOIN sdl_polri_rank_master rm ON p.jenis IS DISTINCT FROM 'PNS' AND rm.code = p.pangkat"
const mapPersonel = (r) => ({ id: r.id, nama: r.nama, pangkat: r.pangkat ?? '', pangkatLabel: r.pangkat_label ?? '', nrp: r.nrp, nip: r.nip, jabatan: r.jabatan })
const itemSprin = (r, jabatan) => ({ ...mapSprin(r, jabatan), tanggalTerbalik: r.terbalik, status: r.status, sisaHari: r.sisa, sumber: r.sumber, version: r.version })

export function pasangSprinAbsen(router, { pool, need, P }) {
  const json = rawBody(BODY_LIMITS.SUMDA)
  const hakKelola = (req, res, next) => {
    need(req, P.manage).then(() => next(), (e) => handle(async () => { throw e })(req, res))
  }
  const mutasi = (fn) => withTransaction(pool, async (c) => { await c.query(KUNCI_FORMASI); return fn(c) })
  /** Sprin + jabatan personelnya; personel harus Aktif dan belum diarsipkan (R14), selain itu null. */
  const ambil = async (c, id) => {
    const r = (await c.query(
      `SELECT ${KOLOM_SPRIN}, s.personel_id::text AS pid, p.jabatan AS p_jabatan FROM sdl_sumda_absen_sprin s JOIN sdl_sumda_personel p ON p.id = s.personel_id
        WHERE s.id = $1::uuid AND s.dihapus_at IS NULL AND p.deleted_at IS NULL AND p.status = 'Aktif'`, [id])).rows[0]
    return r ? { ...itemSprin(r, r.p_jabatan), personelId: r.pid } : null
  }

  router.get('/luar-struktur', handle(async (req, res) => {
    await need(req, P.read)
    const s = kueriKetat(req, ['status', 'q', 'page', 'size'])
    const status = s('status')
    if (status !== '' && !STATUS_SPRIN.includes(status)) throw new HttpError(400, 'invalid_input')
    const q = teks(s('q'), 0, 100)
    const page = s('page') === '' ? 1 : parseGoInt(s('page'))
    const size = s('size') === '' ? 10 : parseGoInt(s('size'))
    if (page === undefined || page < 1 || page > 100000 || !UKURAN_HALAMAN.has(size)) throw new HttpError(400, 'invalid_input')
    const out = await bacaTerkunci(pool, async (c) => {
      const bagian = (await c.query('SELECT id::text, nama, kelompok FROM sdl_sumda_absen_bagian')).rows
      const ids = bagian.filter((b) => kelompokEfektif({ nama: b.nama, kelompok: b.kelompok ?? null }) === 'Luar Struktur').map((b) => b.id)
      const cte = `${PENEMPATAN_CTE},
 ls AS (
  SELECT baris.p_id, baris.nama, baris.pangkat, baris.pangkat_label, baris.nrp, baris.nip, baris.jabatan, baris.b_id, baris.b_nama,
         s.id AS s_id, s.nomor AS s_nomor, s.instansi AS s_instansi, s.tmt_mulai::text AS s_mulai, s.tmt_berakhir::text AS s_berakhir,
         ${STATUS_SPRIN_SQL('s')} AS status, (s.tmt_berakhir - ${HARI_INI})::int AS sisa
    FROM baris ${SPRIN_TERKINI('baris.p_id')}
   WHERE baris.p_id IS NOT NULL AND baris.b_id = ANY($1::uuid[]))`
      const args = [ids]
      const where = ['TRUE']
      if (status) { args.push(status); where.push(`status = $${args.length}`) }
      if (q) { args.push(like(q)); where.push(`(nama ILIKE $${args.length} OR ${cariNomorSql('ls', `$${args.length}`)})`) }
      const w = where.join(' AND ')
      const total = (await c.query(`${cte} SELECT count(*)::int AS n FROM ls WHERE ${w}`, args)).rows[0].n
      const rows = (await c.query(
        `${cte} SELECT * FROM ls WHERE ${w} ORDER BY ${PRIORITAS}, s_berakhir NULLS LAST, lower(nama), p_id LIMIT ${size} OFFSET ${(page - 1) * size}`, args)).rows
      const per = (await c.query(`${cte} SELECT status, count(*)::int AS n FROM ls GROUP BY status`, [ids])).rows
      const ringkasan = Object.fromEntries(STATUS_SPRIN.map((k) => [k, per.find((x) => x.status === k)?.n ?? 0]))
      return {
        items: rows.map((r) => ({
          personel: { id: r.p_id, nama: r.nama, pangkat: r.pangkat ?? '', pangkatLabel: r.pangkat_label ?? '', nrp: r.nrp ?? '', nip: r.nip ?? '', jabatan: r.jabatan ?? '' },
          bagian: { id: r.b_id, nama: r.b_nama },
          sprin: r.s_id ? { ...mapSprin({ id: r.s_id, nomor: r.s_nomor, instansi: r.s_instansi, tmt_mulai: r.s_mulai, tmt_berakhir: r.s_berakhir }, r.jabatan),
            sisaHari: r.sisa } : null,
          status: r.status,
        })),
        total, page, size, ringkasan, ambangHari: AMBANG_SPRIN_HARI,
      }
    })
    respond(res, 200, out)
  }))

  router.get('/luar-struktur/:personelId/sprin', handle(async (req, res) => {
    await need(req, P.read)
    const pid = idParam(req.params.personelId)
    kueriKetat(req, [])
    const out = await bacaTerkunci(pool, async (c) => {
      const p = (await c.query(`SELECT ${KOLOM_PERSONEL} FROM sdl_sumda_personel p ${JOIN_PANGKAT}
        WHERE p.id = $1::uuid AND p.deleted_at IS NULL AND p.status = 'Aktif'`, [pid])).rows[0]
      if (!p) throw new HttpError(404, 'not_found')
      const items = (await c.query(
        `SELECT ${KOLOM_SPRIN} FROM sdl_sumda_absen_sprin s WHERE s.personel_id = $1::uuid AND s.dihapus_at IS NULL
          ORDER BY s.tmt_mulai DESC NULLS LAST, s.created_at DESC, s.id DESC LIMIT ${MAKS_SPRIN_PERSONEL}`, [pid])).rows
      return { personel: mapPersonel(p), items: items.map((r) => itemSprin(r, p.jabatan)) }
    })
    respond(res, 200, out)
  }))

  router.post('/luar-struktur/sprin', hakKelola, json, handle(async (req, res) => {
    await need(req, P.manage)
    const b = body(req, ['personelId', ...KUNCI_ISI])
    if (typeof b.personelId !== 'string' || !UUID_RE.test(b.personelId)) throw new HttpError(400, 'invalid_input')
    const v = isiSprin(b)
    const personelId = b.personelId.toLowerCase()
    const kunci = kunciSprin({ personelId, nomor: v.nomor, tmtMulai: v.tmtMulai })
    const item = await mutasi(async (c) => {
      const p = (await c.query(`SELECT 1 FROM sdl_sumda_personel WHERE id=$1::uuid AND deleted_at IS NULL AND status='Aktif' FOR SHARE`, [personelId])).rowCount
      if (!p) throw new HttpError(400, 'personel_tidak_aktif')
      const n = (await c.query('SELECT count(*)::int AS n FROM sdl_sumda_absen_sprin WHERE personel_id=$1::uuid AND dihapus_at IS NULL', [personelId])).rows[0].n
      if (n >= MAKS_SPRIN_PERSONEL) throw new HttpError(409, 'batas_sprin')
      if ((await c.query('SELECT 1 FROM sdl_sumda_absen_sprin WHERE kunci=$1 AND dihapus_at IS NULL', [kunci])).rowCount) throw new HttpError(409, 'sprin_ganda')
      const id = (await c.query(
        `INSERT INTO sdl_sumda_absen_sprin(personel_id,nomor,instansi,tmt_mulai,tmt_berakhir,kunci,sumber,created_by,updated_by)
         VALUES($1::uuid,$2,$3,$4::date,$5::date,$6,'manual',$7,$7) RETURNING id::text`,
        [personelId, v.nomor, v.instansi, v.tmtMulai, v.tmtBerakhir, kunci, req.actor])).rows[0].id
      await audit(c, req.actor, 'sprin.create', id, { personelId, version: 1 })
      return ambil(c, id)
    })
    respond(res, 201, { item })
  }))

  router.patch('/luar-struktur/sprin/:id', hakKelola, json, handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    const b = body(req, [...KUNCI_ISI, 'version'])
    if (!Number.isSafeInteger(b.version) || b.version < 1 || b.version > 2147483647) throw new HttpError(400, 'invalid_input')
    const v = isiSprin(b)
    const item = await mutasi(async (c) => {
      const cur = (await c.query(
        `SELECT s.personel_id::text, s.nomor, s.instansi, s.tmt_mulai::text, s.tmt_berakhir::text, s.version
           FROM sdl_sumda_absen_sprin s JOIN sdl_sumda_personel p ON p.id = s.personel_id
          WHERE s.id=$1::uuid AND s.dihapus_at IS NULL AND p.deleted_at IS NULL AND p.status='Aktif' FOR UPDATE OF s`, [id])).rows[0]
      if (!cur) throw new HttpError(404, 'not_found')
      if (cur.version !== b.version) throw new HttpError(409, 'version_conflict')
      const fields = KUNCI_ISI.filter((k) => (cur[KOLOM_DB[k]] ?? null) !== v[k])
      // `kunci` tidak dihitung ulang (pola R19).
      await c.query(
        `UPDATE sdl_sumda_absen_sprin SET nomor=$2, instansi=$3, tmt_mulai=$4::date, tmt_berakhir=$5::date, version=version+1, updated_by=$6, updated_at=now()
          WHERE id=$1::uuid`, [id, v.nomor, v.instansi, v.tmtMulai, v.tmtBerakhir, req.actor])
      await audit(c, req.actor, 'sprin.update', id, { personelId: cur.personel_id, fields, version: b.version + 1 })
      return ambil(c, id)
    })
    respond(res, 200, { item })
  }))

  router.delete('/luar-struktur/sprin/:id', handle(async (req, res) => {
    await need(req, P.manage)
    const id = idParam(req.params.id)
    for (const k of Object.keys(req.query)) if (k !== 'version') throw new HttpError(400, 'invalid_input')
    const version = versiKueri(req)
    await mutasi(async (c) => {
      const cur = (await c.query(
        `SELECT s.personel_id::text, s.version FROM sdl_sumda_absen_sprin s JOIN sdl_sumda_personel p ON p.id = s.personel_id
          WHERE s.id=$1::uuid AND s.dihapus_at IS NULL AND p.deleted_at IS NULL AND p.status='Aktif' FOR UPDATE OF s`, [id])).rows[0]
      if (!cur) throw new HttpError(404, 'not_found')
      if (cur.version !== version) throw new HttpError(409, 'version_conflict')
      await c.query('UPDATE sdl_sumda_absen_sprin SET dihapus_at=now(), dihapus_by=$2, version=version+1, updated_by=$2, updated_at=now() WHERE id=$1::uuid',
        [id, req.actor])
      await audit(c, req.actor, 'sprin.delete', id, { personelId: cur.personel_id, version })
    })
    res.set('Cache-Control', 'no-store')
    res.status(204).end()
  }))
}
