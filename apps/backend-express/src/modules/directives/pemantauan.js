import { lembarSql, pimpinanSql, RAHASIA_SQL, unitPimpinan, unitTerbukaSql } from './hak.js'
import { deny, isKabag, respond } from './shared.js'

/**
 * R5H58: daftar dan angka pemantauan arahan.
 * Dashboard Kabagrenmin dan ketiga daftar memakai CTE yang SAMA, supaya angka selalu cocok dengan daftarnya.
 */

export const BATAS_BARIS = 500

/** K7: laporan dihitung bila teksnya tidak kosong atau ada berkas; baris laporan kosong bukan bukti. */
export const LAPORAN_BERISI_SQL = `EXISTS(SELECT 1 FROM sdl_leadership_directive_followups f
  WHERE f.directive_id=r.directive_id AND f.recipient_id=r.recipient_id
    AND (btrim(f.isi,E' \\t\\r\\n')<>'' OR EXISTS(SELECT 1 FROM sdl_leadership_directive_followup_files b
          WHERE b.directive_id=f.directive_id AND b.recipient_id=f.recipient_id)))`

/** Saringan per status; satuannya arahan (P1). */
const SARINGAN = Object.freeze({
  belum_diterima: 'diterima<penerima',
  belum_tindak_lanjut: 'tujuan_lapor<tujuan_total',
  terlambat: 'terlambat',
})

/** `syarat` = predikat hak atas baris (d, i, r); $1 selalu pemanggil. */
function pantauCte(syarat) {
  return `WITH pimpinan AS (${pimpinanSql('$1')}),
 baris AS (
  SELECT d.id,r.section_key,COALESCE(r.section_key,r.recipient_id::text) AS kunci,u.display_name,
         r.acknowledged_at IS NOT NULL AS terima,${LAPORAN_BERISI_SQL} AS lapor,${RAHASIA_SQL} AS rahasia
    FROM sdl_leadership_directives d
    LEFT JOIN sdl_urmin_incoming i ON i.id=d.incoming_id
    JOIN sdl_leadership_directive_recipients r ON r.directive_id=d.id
    JOIN sdl_users u ON u.id=r.recipient_id
   WHERE ${syarat}),
 tujuan AS (
  SELECT id,kunci,max(section_key) AS section,CASE WHEN max(section_key) IS NULL THEN max(display_name) END AS nama,
         count(*)::int AS penerima,(count(*) FILTER (WHERE terima))::int AS diterima,bool_or(lapor) AS lapor,bool_or(rahasia) AS rahasia
    FROM baris GROUP BY id,kunci),
 ringkas AS (
  SELECT id,sum(penerima)::int AS penerima,sum(diterima)::int AS diterima,count(*)::int AS tujuan_total,
         (count(*) FILTER (WHERE lapor))::int AS tujuan_lapor,bool_or(rahasia) AS rahasia,
         json_agg(json_build_object('section',section,'nama',nama,'penerima',penerima,'diterima',diterima,'ditindaklanjuti',lapor)
                  ORDER BY section NULLS LAST,nama) AS tujuan
    FROM tujuan GROUP BY id),
 hasil AS (
  SELECT d.id,d.title,d.kind,d.priority,d.incoming_id,d.sheet,d.due_at,d.created_at,
         s.penerima,s.diterima,s.tujuan_total,s.tujuan_lapor,s.rahasia,s.tujuan,
         COALESCE(d.due_at<now(),false) AND s.tujuan_lapor<s.tujuan_total AS terlambat
    FROM ringkas s JOIN sdl_leadership_directives d ON d.id=s.id)`
}

const MILIK_KABAG = 'd.issuer_id=$1::uuid'
const BUKAN_PENERIMA = `NOT EXISTS(SELECT 1 FROM sdl_leadership_directive_recipients x
   WHERE x.directive_id=d.id AND x.recipient_id=$1::uuid)`
/** K10: disposisi surat untuk Urmin dipantau Kaurmin lewat Seluruh Disposisi, bukan daftar unit. */
const UNIT_SAYA = `${unitTerbukaSql('$1')} AND ${BUKAN_PENERIMA}
   AND (d.incoming_id IS NULL OR NOT ${lembarSql('$1')})`
const DISPOSISI_SURAT = lembarSql('$1')

async function daftar(runner, aktor, syarat, saringan) {
  const { rows } = await runner.query(
    `${pantauCte(syarat)} SELECT id::text,title,kind,priority,incoming_id::text,
       NULLIF(sheet->>'letterNumber','') AS nomor_surat,NULLIF(sheet->>'subject','') AS perihal,
       NULLIF(sheet->>'derajat','') AS derajat,rahasia,due_at,created_at,tujuan,penerima,diterima,
       tujuan_total,tujuan_lapor,terlambat
      FROM hasil ${saringan ? `WHERE ${SARINGAN[saringan]}` : ''}
     ORDER BY created_at DESC,id LIMIT ${BATAS_BARIS + 1}`,
    [aktor],
  )
  return {
    items: rows.slice(0, BATAS_BARIS).map((row) => ({
      id: row.id,
      title: row.title,
      kind: row.kind,
      priority: row.priority,
      incomingId: row.incoming_id,
      nomorSurat: row.nomor_surat,
      perihal: row.perihal,
      derajat: row.derajat,
      rahasia: row.rahasia,
      dueAt: row.due_at,
      createdAt: row.created_at,
      tujuan: row.tujuan,
      penerima: row.penerima,
      diterima: row.diterima,
      tujuanTotal: row.tujuan_total,
      tujuanDitindaklanjuti: row.tujuan_lapor,
      terlambat: row.terlambat,
    })),
    limited: rows.length > BATAS_BARIS,
  }
}

/** Angka pemantauan arahan yang diterbitkan `aktor`; dipakai daftar dan dashboard Kabagrenmin. */
export async function hitungPantau(runner, aktor) {
  const { rows } = await runner.query(
    `${pantauCte(MILIK_KABAG)} SELECT count(*)::int AS semua,
       (count(*) FILTER (WHERE ${SARINGAN.belum_diterima}))::int AS belum_diterima,
       (count(*) FILTER (WHERE ${SARINGAN.belum_tindak_lanjut}))::int AS belum_tindak_lanjut,
       (count(*) FILTER (WHERE ${SARINGAN.terlambat}))::int AS terlambat FROM hasil`,
    [aktor],
  )
  const x = rows[0]
  return {
    semua: x.semua,
    belumDiterima: x.belum_diterima,
    belumTindakLanjut: x.belum_tindak_lanjut,
    terlambat: x.terlambat,
  }
}

/** Didaftarkan SEBELUM '/:id'. Galat database = 503, tidak pernah menjadi izin. */
export function registerPemantauan(router, { pool }) {
  const rute = (path, fn) =>
    router.get(path, async (req, res) => {
      try {
        await fn(req, res)
      } catch {
        deny(res, 503)
      }
    })

  rute('/pemantauan', async (req, res) => {
    if (!(await isKabag(pool, req.actor))) return deny(res, 403)
    const status = req.query.status ?? ''
    if (typeof status !== 'string' || (status !== '' && !Object.hasOwn(SARINGAN, status))) return deny(res, 400)
    const [isi, jumlah] = await Promise.all([
      daftar(pool, req.actor, MILIK_KABAG, status),
      hitungPantau(pool, req.actor),
    ])
    respond(res, 200, { items: isi.items, jumlah, limited: isi.limited })
  })

  rute('/unit', async (req, res) => {
    if ((await unitPimpinan(pool, req.actor)).length === 0) return deny(res, 403)
    respond(res, 200, await daftar(pool, req.actor, UNIT_SAYA))
  })

  rute('/disposisi-surat', async (req, res) => {
    if (!(await unitPimpinan(pool, req.actor)).includes('urmin')) return deny(res, 403)
    respond(res, 200, await daftar(pool, req.actor, DISPOSISI_SURAT))
  })
}
