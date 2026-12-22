import { createHash } from 'node:crypto'

import { sealEvidence } from '../../crypto/evidence.js'
import { withTransaction } from '../../db.js'
import { readSingleFile } from '../../http/multipart.js'
import { tipeBerkasDariIsi } from '../subbagbinfung/berkas-aman.js'
import { respond } from '../subbagren/shared.js'
import { simpanLampiran } from './lampiran.js'
import { HttpError, body, idParam, kelompokDokumen, tanggal, teks } from './umum.js'

export const BUTIR_PELAKSANAAN = Object.freeze(['paparan', 'dokumentasi', 'bast'])
const BUTIR_RAPAT = Object.freeze(['paparan', 'dokumentasi'])
const JENIS_RAPAT = Object.freeze(['kickoff', 'pengendalian'])
const MAKS_BERKAS = 10 << 20
const MAKS_PENGENDALIAN = 24
const MAKS_BERKAS_RAPAT = 40
const MAKS_BERKAS_RAPAT_PAKET = 500
const MAKS_VERSI_BAST = 40
const NAMA_BERKAS = /^[\p{L}\p{N} ._()\-,]{1,150}\.(pdf|jpe?g|png|docx|xlsx|pptx)$/iu
const TIPE = Object.freeze(['pdf', 'jpg', 'png', 'docx', 'xlsx', 'pptx'])
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const LABEL = Object.freeze({
  kickoff: 'Kick off meeting',
  pengendalian: 'Rapat pengendalian kontrak',
  paparan: 'paparan',
  dokumentasi: 'dokumentasi kegiatan',
  bast: 'BAST',
})

/** Bagian F: BAST serah terima ada (berkas baru) atau dokumen R5H36 jenis SERAH_TERIMA ber-PDF (paket lama). SQL, alias paket `p`. */
export function serahTerimaAdaSql(p = 'p') {
  return `(EXISTS(SELECT 1 FROM sdl_sumda_pengadaan_berkas b WHERE b.paket_id=${p}.id AND b.butir='bast' AND b.termin_ke IS NULL AND b.dihapus_at IS NULL)
    OR EXISTS(SELECT 1 FROM sdl_sumda_pengadaan_dokumen d WHERE d.paket_id=${p}.id AND d.jenis='SERAH_TERIMA' AND d.sha256 IS NOT NULL))`
}

export function lengkapPelaksanaanSql(p = 'p') {
  const ada = (butir) =>
    `EXISTS(SELECT 1 FROM sdl_sumda_pengadaan_berkas b WHERE b.rapat_id=r.id AND b.butir='${butir}' AND b.dihapus_at IS NULL)`
  const rapat = (
    jenis,
  ) => `EXISTS(SELECT 1 FROM sdl_sumda_pengadaan_rapat r WHERE r.paket_id=${p}.id AND r.jenis='${jenis}' AND r.dihapus_at IS NULL
      AND ${ada('paparan')} AND ${ada('dokumentasi')})`
  const bastAda = `EXISTS(SELECT 1 FROM sdl_sumda_pengadaan_berkas b WHERE b.paket_id=${p}.id AND b.butir='bast' AND b.termin_ke=t.ke AND b.dihapus_at IS NULL)`
  return {
    kickoff: rapat('kickoff'),
    pengendalian: rapat('pengendalian'),
    bast: `(EXISTS(SELECT 1 FROM sdl_sumda_pengadaan_termin t WHERE t.paket_id=${p}.id)
      AND NOT EXISTS(SELECT 1 FROM sdl_sumda_pengadaan_termin t WHERE t.paket_id=${p}.id AND NOT ${bastAda}))`,
    bastPoin: `coalesce((SELECT ((10*count(*) FILTER (WHERE ${bastAda}))/nullif(count(*),0))::int FROM sdl_sumda_pengadaan_termin t WHERE t.paket_id=${p}.id),0)`,
  }
}

const tipeDari = (nama) => {
  const ext = /\.([a-z0-9]+)$/i.exec(nama)?.[1]?.toLowerCase() ?? ''
  return ext === 'jpeg' ? 'jpg' : ext
}
const petaBerkas = (b) => ({
  id: b.id,
  versi: b.versi,
  filename: b.filename,
  tipe: tipeDari(b.filename),
  size: b.size_bytes,
  uploadedAt: b.created_at,
  uploadedByName: b.display_name ?? '',
})
const urutUlang = (v) => v.map((x, j) => ({ ...x, versi: v.length - j }))

export async function muatPelaksanaan(q, id, item, termin) {
  const rapat = (
    await q.query(
      `SELECT id::text,jenis,tanggal::text AS tanggal,uraian FROM sdl_sumda_pengadaan_rapat
      WHERE paket_id=$1::uuid AND dihapus_at IS NULL ORDER BY tanggal,created_at,id`,
      [id],
    )
  ).rows
  const berkas = (
    await q.query(
      `SELECT b.id::text,b.butir,b.rapat_id::text AS rapat_id,b.termin_ke,b.induk_id::text AS induk_id,b.versi,b.filename,b.size_bytes,b.created_at,
            u.display_name
       FROM sdl_sumda_pengadaan_berkas b LEFT JOIN sdl_users u ON u.id=b.created_by
      WHERE b.paket_id=$1::uuid AND b.butir IN ('paparan','dokumentasi','bast') AND b.dihapus_at IS NULL
      ORDER BY b.versi DESC,b.created_at DESC,b.id`,
      [id],
    )
  ).rows
  // Urutan unggah dokumen rapat ditetapkan SQL (created_at bisa berupa string dari driver).
  const urut = new Map(
    (
      await q.query(
        `SELECT id::text FROM sdl_sumda_pengadaan_berkas WHERE paket_id=$1::uuid AND butir IN ('paparan','dokumentasi','bast') AND dihapus_at IS NULL
      ORDER BY created_at,id`,
        [id],
      )
    ).rows.map((r, i) => [r.id, i]),
  )
  const dokumen = (rid, butir) =>
    berkas
      .filter((b) => b.rapat_id === rid && b.butir === butir && b.induk_id === null)
      .sort((x, y) => urut.get(x.id) - urut.get(y.id))
      .map((b) => ({
        id: b.id,
        versi: urutUlang(berkas.filter((v) => v.id === b.id || v.induk_id === b.id).map(petaBerkas)),
      }))
  let nPengendalian = 0
  const peta = (r) => {
    const paparan = dokumen(r.id, 'paparan')
    const dokumentasi = dokumen(r.id, 'dokumentasi')
    return {
      id: r.id,
      jenis: r.jenis,
      ke: r.jenis === 'pengendalian' ? ++nPengendalian : 1,
      tanggal: r.tanggal,
      uraian: r.uraian,
      paparan,
      dokumentasi,
      lengkap: paparan.length > 0 && dokumentasi.length > 0,
    }
  }
  const semua = rapat.map(peta)
  const kickoff = semua.find((r) => r.jenis === 'kickoff') ?? null
  const pengendalian = semua.filter((r) => r.jenis === 'pengendalian')
  const bastDari = (ke) => berkas.filter((b) => b.butir === 'bast' && b.termin_ke === ke)
  const daftarTermin = termin.map((t) => ({
    ...t,
    bast: urutUlang(bastDari(t.ke).map(petaBerkas)),
    bastDokumen: kelompokDokumen(bastDari(t.ke), urut, petaBerkas),
  }))
  const lengkap = {
    kickoff: Boolean(kickoff?.lengkap),
    pengendalian: pengendalian.some((r) => r.lengkap),
    bast: daftarTermin.length > 0 && daftarTermin.every((t) => t.bast.length > 0),
  }
  const jumlahLengkap = Object.values(lengkap).filter(Boolean).length
  const bastAkhir = urutUlang(berkas.filter((b) => b.butir === 'bast' && b.termin_ke === null).map(petaBerkas))
  const dokumenLama = (
    await q.query(
      "SELECT EXISTS(SELECT 1 FROM sdl_sumda_pengadaan_dokumen WHERE paket_id=$1::uuid AND jenis='SERAH_TERIMA' AND sha256 IS NOT NULL) AS ada",
      [id],
    )
  ).rows[0].ada
  const lengkapST = bastAkhir.length > 0 || dokumenLama
  return {
    serahTerima: {
      bast: bastAkhir,
      dokumen: kelompokDokumen(bastDari(null), urut, petaBerkas),
      dokumenLama,
      lengkap: lengkapST,
      tanggal: item.tanggalSerahTerima || null,
      bisaSelesai: item.tahap === 4 && lengkapST && !['Selesai', 'Dibatalkan'].includes(item.status),
    },
    pelaksanaan: {
      kickoff,
      pengendalian,
      termin: daftarTermin,
      lengkap,
      jumlahLengkap,
      jumlahButir: 3,
      bastAda: daftarTermin.filter((t) => t.bast.length > 0).length,
      bisaSelesai: item.tahap === 3 && jumlahLengkap === 3 && !['Selesai', 'Dibatalkan'].includes(item.status),
    },
  }
}

export function pasangPelaksanaan(router, d) {
  const {
    pool,
    store,
    evidenceKey,
    json,
    handle,
    need,
    kunci,
    naikVersi,
    riwayat,
    audit,
    versi,
    ambil,
    segarkanProgres,
  } = d

  async function kunciPelaksanaan(c, id, version = null) {
    const k = await kunci(c, id)
    if (version !== null && k.version !== version) throw new HttpError(409, 'version_conflict')
    if (k.status === 'Dibatalkan') throw new HttpError(409, 'status_tidak_sesuai')
    if (k.tahap < 3) throw new HttpError(409, 'tahap_belum_dimulai')
    return k
  }
  /** K-E7: setelah Pelaksanaan selesai, butir yang disentuh harus tetap lengkap (transaksi dibatalkan). */
  async function terkunciBila(c, id, k, kolom) {
    if (k.tahap <= 3 && k.status !== 'Selesai') return
    const r = (
      await c.query(
        `SELECT ${lengkapPelaksanaanSql('p')[kolom]} AS ok FROM sdl_sumda_pengadaan p WHERE p.id=$1::uuid`,
        [id],
      )
    ).rows[0]
    if (!r.ok) throw new HttpError(409, 'pelaksanaan_terkunci')
  }
  async function selesai(c, id, actor, ringkas, catatan, event, meta = {}) {
    await naikVersi(c, id, actor)
    await segarkanProgres(c, id)
    await riwayat(c, id, 'ubah', ringkas, catatan, actor)
    await audit(c, actor, event, id, meta)
    return ambil(c, id)
  }
  async function rapatAktif(c, id, rid) {
    const r = await c.query(
      'SELECT jenis,tanggal::text AS tanggal FROM sdl_sumda_pengadaan_rapat WHERE id=$1::uuid AND paket_id=$2::uuid AND dihapus_at IS NULL FOR UPDATE',
      [rid, id],
    )
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    return r.rows[0]
  }
  const namaRapat = (r) => `${LABEL[r.jenis]} ${r.tanggal}`

  router.post(
    '/:id/rapat',
    json,
    handle(async (req, res) => {
      await need(req, d.P.manage)
      const id = idParam(req.params.id)
      const b = body(req, ['jenis', 'tanggal', 'uraian'])
      if (!JENIS_RAPAT.includes(b.jenis)) throw new HttpError(400, 'invalid_input')
      const tgl = tanggal(b.tanggal, 2000, 2100)
      if (!tgl) throw new HttpError(400, 'invalid_input')
      const uraian = teks(b.uraian, 0, 500, { multiline: true })
      const out = await withTransaction(pool, async (c) => {
        await kunciPelaksanaan(c, id)
        const n = (
          await c.query(
            'SELECT count(*)::int AS n FROM sdl_sumda_pengadaan_rapat WHERE paket_id=$1::uuid AND jenis=$2 AND dihapus_at IS NULL',
            [id, b.jenis],
          )
        ).rows[0].n
        if (b.jenis === 'kickoff' && n > 0) throw new HttpError(409, 'kickoff_sudah_ada')
        if (n >= MAKS_PENGENDALIAN) throw new HttpError(409, 'batas_rapat')
        const rid = (
          await c.query(
            `INSERT INTO sdl_sumda_pengadaan_rapat(paket_id,jenis,tanggal,uraian,created_by,updated_by) VALUES($1::uuid,$2,$3,$4,$5,$5) RETURNING id::text`,
            [id, b.jenis, tgl, uraian, req.actor],
          )
        ).rows[0].id
        const item = await selesai(
          c,
          id,
          req.actor,
          `${LABEL[b.jenis]} dicatat: ${tgl}`,
          uraian,
          'subbagsumda.pengadaan.pelaksanaan.rapat.add',
          { jenis: b.jenis },
        )
        return { id: rid, item }
      })
      respond(res, 201, out)
    }),
  )

  router.patch(
    '/:id/rapat/:rapatId',
    json,
    handle(async (req, res) => {
      await need(req, d.P.manage)
      const id = idParam(req.params.id)
      const rid = idParam(req.params.rapatId)
      const b = body(req, ['tanggal', 'uraian', 'version'])
      const version = versi(b.version)
      const tgl = tanggal(b.tanggal, 2000, 2100)
      if (!tgl) throw new HttpError(400, 'invalid_input')
      const uraian = teks(b.uraian, 0, 500, { multiline: true })
      const item = await withTransaction(pool, async (c) => {
        await kunciPelaksanaan(c, id, version)
        const r = await rapatAktif(c, id, rid)
        await c.query(
          'UPDATE sdl_sumda_pengadaan_rapat SET tanggal=$3,uraian=$4,updated_by=$5,updated_at=now() WHERE id=$1::uuid AND paket_id=$2::uuid',
          [rid, id, tgl, uraian, req.actor],
        )
        return selesai(
          c,
          id,
          req.actor,
          `${LABEL[r.jenis]} diperbarui: ${tgl}`,
          uraian,
          'subbagsumda.pengadaan.pelaksanaan.rapat.update',
          { jenis: r.jenis, version: version + 1 },
        )
      })
      respond(res, 200, { item })
    }),
  )

  router.delete(
    '/:id/rapat/:rapatId',
    handle(async (req, res) => {
      await need(req, d.P.manage)
      const id = idParam(req.params.id)
      const rid = idParam(req.params.rapatId)
      if (Object.keys(req.query).length) throw new HttpError(400, 'invalid_input')
      const item = await withTransaction(pool, async (c) => {
        const k = await kunciPelaksanaan(c, id)
        const r = await rapatAktif(c, id, rid)
        await c.query(
          'UPDATE sdl_sumda_pengadaan_rapat SET dihapus_at=now(),dihapus_by=$3 WHERE id=$1::uuid AND paket_id=$2::uuid',
          [rid, id, req.actor],
        )
        await c.query(
          'UPDATE sdl_sumda_pengadaan_berkas SET dihapus_at=now(),dihapus_by=$3 WHERE rapat_id=$1::uuid AND paket_id=$2::uuid AND dihapus_at IS NULL',
          [rid, id, req.actor],
        )
        await terkunciBila(c, id, k, r.jenis)
        return selesai(
          c,
          id,
          req.actor,
          `${namaRapat(r)} dihapus`,
          '',
          'subbagsumda.pengadaan.pelaksanaan.rapat.delete',
          { jenis: r.jenis },
        )
      })
      respond(res, 200, { item })
    }),
  )

  /** Satu berkas (≤ 10 MB) dari multipart `file`: tipe dari isi, cocok dengan ekstensi, lalu disegel. Kunci tidak sah → 503. */
  async function bacaBerkas(req) {
    const up = await readSingleFile(req, {
      fieldName: 'file',
      maxBodyBytes: MAKS_BERKAS + 65536,
      maxFileBytes: MAKS_BERKAS,
      maxFiles: 2,
    })
    if (up.bodyExceeded || up.error === 'too_large') throw new HttpError(413, 'file_too_large')
    if (up.fileCount !== 1 || !up.file) throw new HttpError(400, 'one_file_required')
    const blob = up.file.buffer
    const filename = up.file.filename.trim()
    const m = NAMA_BERKAS.exec(filename)
    if (!m || blob.length === 0) throw new HttpError(400, 'invalid_file_type')
    const tipe = await tipeBerkasDariIsi(blob, m[1].toLowerCase())
    if (!TIPE.includes(tipe)) throw new HttpError(400, 'invalid_file_type')
    let sealed
    try {
      sealed = sealEvidence(evidenceKey, blob)
    } catch {
      throw new HttpError(503, 'evidence_encryption_unavailable')
    }
    return { blob, filename, sealed, digest: createHash('sha256').update(blob).digest('hex'), fields: up.fields ?? {} }
  }

  router.post(
    '/:id/pelaksanaan/berkas',
    handle(async (req, res) => {
      await need(req, d.P.manage)
      const id = idParam(req.params.id)
      if ((await pool.query('SELECT 1 FROM sdl_sumda_pengadaan WHERE id=$1::uuid', [id])).rowCount !== 1)
        throw new HttpError(404, 'not_found')
      const { blob, filename, sealed, digest, fields } = await bacaBerkas(req)
      for (const k of Object.keys(fields))
        if (!['butir', 'rapatId', 'terminKe', 'gantiId'].includes(k)) throw new HttpError(400, 'invalid_input')
      const butir = fields.butir
      if (!BUTIR_PELAKSANAAN.includes(butir)) throw new HttpError(400, 'invalid_input')
      const keRapat = BUTIR_RAPAT.includes(butir)
      // Isian body: bentuk salah = 400 (bukan 404 seperti idParam).
      if (keRapat && (typeof fields.rapatId !== 'string' || !UUID_RE.test(fields.rapatId)))
        throw new HttpError(400, 'invalid_input')
      if (!keRapat && fields.rapatId !== undefined) throw new HttpError(400, 'invalid_input')
      if (fields.gantiId !== undefined && (typeof fields.gantiId !== 'string' || !UUID_RE.test(fields.gantiId)))
        throw new HttpError(400, 'invalid_input')
      if (butir === 'bast' && (typeof fields.terminKe !== 'string' || !/^(?:[1-9]|1[0-2])$/.test(fields.terminKe)))
        throw new HttpError(400, 'invalid_input')
      if (butir !== 'bast' && fields.terminKe !== undefined) throw new HttpError(400, 'invalid_input')
      const rapatId = keRapat ? fields.rapatId : null
      const gantiId = fields.gantiId ?? null
      const terminKe = butir === 'bast' ? Number(fields.terminKe) : null
      const out = await simpanLampiran(store, 'sdl_sumda_pengadaan_berkas', sealed, (s) =>
        withTransaction(pool, async (c) => {
          await kunciPelaksanaan(c, id)
          let ringkas
          if (keRapat) {
            const r = await rapatAktif(c, id, rapatId)
            if (gantiId) {
              const induk = (
                await c.query(
                  `SELECT butir FROM sdl_sumda_pengadaan_berkas WHERE id=$1::uuid AND paket_id=$2::uuid AND rapat_id=$3::uuid AND induk_id IS NULL
                AND dihapus_at IS NULL FOR UPDATE`,
                  [gantiId, id, rapatId],
                )
              ).rows[0]
              if (!induk) throw new HttpError(404, 'not_found')
              if (induk.butir !== butir) throw new HttpError(400, 'invalid_input')
            }
            const n = (
              await c.query(
                `SELECT count(*) FILTER (WHERE rapat_id=$2::uuid)::int AS n, count(*)::int AS total FROM sdl_sumda_pengadaan_berkas
            WHERE paket_id=$1::uuid AND rapat_id IS NOT NULL`,
                [id, rapatId],
              )
            ).rows[0]
            if (n.n >= MAKS_BERKAS_RAPAT || n.total >= MAKS_BERKAS_RAPAT_PAKET) throw new HttpError(409, 'batas_berkas')
            ringkas = `${namaRapat(r)}: ${LABEL[butir]} ${gantiId ? 'diganti' : 'ditambahkan'} (${filename})`
          } else {
            if (
              (
                await c.query('SELECT 1 FROM sdl_sumda_pengadaan_termin WHERE paket_id=$1::uuid AND ke=$2', [
                  id,
                  terminKe,
                ])
              ).rowCount !== 1
            ) {
              throw new HttpError(404, 'not_found')
            }
            // Bagian G: gantiId = versi baru salah satu BAST termin ini; tanpa gantiId = BAST tambahan untuk termin ini.
            if (
              gantiId &&
              (
                await c.query(
                  `SELECT 1 FROM sdl_sumda_pengadaan_berkas WHERE id=$1::uuid AND paket_id=$2::uuid AND butir='bast' AND termin_ke=$3 AND induk_id IS NULL
              AND dihapus_at IS NULL FOR UPDATE`,
                  [gantiId, id, terminKe],
                )
              ).rowCount !== 1
            )
              throw new HttpError(404, 'not_found')
            const n = (
              await c.query(
                "SELECT count(*)::int AS n FROM sdl_sumda_pengadaan_berkas WHERE paket_id=$1::uuid AND butir='bast' AND termin_ke=$2",
                [id, terminKe],
              )
            ).rows[0].n
            if (n >= MAKS_VERSI_BAST) throw new HttpError(409, 'batas_berkas')
            ringkas = `BAST termin ${terminKe} ${gantiId ? 'diganti' : 'diunggah'} (${filename})`
          }
          const ke = (
            await c.query(
              'SELECT coalesce(max(versi),0)+1 AS v FROM sdl_sumda_pengadaan_berkas WHERE paket_id=$1::uuid AND butir=$2 AND sph_id IS NULL',
              [id, butir],
            )
          ).rows[0].v
          const berkasId = (
            await c.query(
              `INSERT INTO sdl_sumda_pengadaan_berkas(paket_id,butir,versi,filename,size_bytes,sha256,body,storage_key,created_by,rapat_id,termin_ke,induk_id)
         VALUES($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,$10::uuid,$11,$12::uuid) RETURNING id::text`,
              [
                id,
                butir,
                ke,
                filename,
                blob.length,
                digest,
                s.body,
                s.storageKey,
                req.actor,
                rapatId,
                terminKe,
                gantiId,
              ],
            )
          ).rows[0].id
          await naikVersi(c, id, req.actor)
          await segarkanProgres(c, id)
          await riwayat(c, id, 'berkas_unggah', ringkas, '', req.actor)
          await audit(c, req.actor, 'subbagsumda.pengadaan.pelaksanaan.berkas.add', id, {
            butir,
            ...(terminKe ? { termin: terminKe } : {}),
            ...(gantiId ? { ganti: true } : {}),
          })
          return { id: berkasId, item: await ambil(c, id) }
        }),
      )
      respond(res, 201, out)
    }),
  )

  /** Bagian F: BAST serah terima (≤ 10 MB, bebas format). Unggah ulang = versi baru; tidak ada hapus (pemilik: cukup unggah). */
  router.post(
    '/:id/serah-terima/berkas',
    handle(async (req, res) => {
      await need(req, d.P.manage)
      const id = idParam(req.params.id)
      if ((await pool.query('SELECT 1 FROM sdl_sumda_pengadaan WHERE id=$1::uuid', [id])).rowCount !== 1)
        throw new HttpError(404, 'not_found')
      const { blob, filename, sealed, digest, fields } = await bacaBerkas(req)
      // Bagian G: satu-satunya field = gantiId (versi baru salah satu BAST); tanpa field = BAST tambahan.
      for (const k of Object.keys(fields)) if (k !== 'gantiId') throw new HttpError(400, 'invalid_input')
      if (fields.gantiId !== undefined && (typeof fields.gantiId !== 'string' || !UUID_RE.test(fields.gantiId)))
        throw new HttpError(400, 'invalid_input')
      const gantiId = fields.gantiId ?? null
      const out = await simpanLampiran(store, 'sdl_sumda_pengadaan_berkas', sealed, (s) =>
        withTransaction(pool, async (c) => {
          const k = await kunci(c, id)
          if (k.status === 'Dibatalkan') throw new HttpError(409, 'status_tidak_sesuai')
          if (k.tahap < 4) throw new HttpError(409, 'tahap_belum_dimulai')
          if (
            gantiId &&
            (
              await c.query(
                `SELECT 1 FROM sdl_sumda_pengadaan_berkas WHERE id=$1::uuid AND paket_id=$2::uuid AND butir='bast' AND termin_ke IS NULL AND induk_id IS NULL
            AND dihapus_at IS NULL FOR UPDATE`,
                [gantiId, id],
              )
            ).rowCount !== 1
          )
            throw new HttpError(404, 'not_found')
          const n = (
            await c.query(
              "SELECT count(*)::int AS n FROM sdl_sumda_pengadaan_berkas WHERE paket_id=$1::uuid AND butir='bast' AND termin_ke IS NULL",
              [id],
            )
          ).rows[0].n
          if (n >= MAKS_VERSI_BAST) throw new HttpError(409, 'batas_berkas')
          const ke = (
            await c.query(
              "SELECT coalesce(max(versi),0)+1 AS v FROM sdl_sumda_pengadaan_berkas WHERE paket_id=$1::uuid AND butir='bast' AND sph_id IS NULL",
              [id],
            )
          ).rows[0].v
          const berkasId = (
            await c.query(
              `INSERT INTO sdl_sumda_pengadaan_berkas(paket_id,butir,versi,filename,size_bytes,sha256,body,storage_key,created_by,induk_id)
         VALUES($1::uuid,'bast',$2,$3,$4,$5,$6,$7,$8,$9::uuid) RETURNING id::text`,
              [id, ke, filename, blob.length, digest, s.body, s.storageKey, req.actor, gantiId],
            )
          ).rows[0].id
          await naikVersi(c, id, req.actor)
          await segarkanProgres(c, id)
          await riwayat(
            c,
            id,
            'berkas_unggah',
            `BAST serah terima ${gantiId ? 'diganti' : 'diunggah'} (${filename})`,
            '',
            req.actor,
          )
          await audit(c, req.actor, 'subbagsumda.pengadaan.serah_terima.berkas.add', id, {
            jumlah: n + 1,
            ...(gantiId ? { ganti: true } : {}),
          })
          return { id: berkasId, item: await ambil(c, id) }
        }),
      )
      respond(res, 201, out)
    }),
  )

  router.delete(
    '/:id/pelaksanaan/berkas/:berkasId',
    handle(async (req, res) => {
      await need(req, d.P.manage)
      const id = idParam(req.params.id)
      const bid = idParam(req.params.berkasId)
      if (Object.keys(req.query).length) throw new HttpError(400, 'invalid_input')
      const item = await withTransaction(pool, async (c) => {
        const k = await kunciPelaksanaan(c, id)
        const r = await c.query(
          `SELECT b.butir,b.filename,b.induk_id,r.jenis,r.tanggal::text AS tanggal FROM sdl_sumda_pengadaan_berkas b
           JOIN sdl_sumda_pengadaan_rapat r ON r.id=b.rapat_id AND r.dihapus_at IS NULL
          WHERE b.id=$1::uuid AND b.paket_id=$2::uuid AND b.dihapus_at IS NULL FOR UPDATE OF b`,
          [bid, id],
        )
        if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
        const x = r.rows[0]
        // Hapus lewat id dokumen (baris induk), bukan id salah satu versi pengganti.
        if (x.induk_id !== null) throw new HttpError(409, 'status_tidak_sesuai')
        await c.query(
          `UPDATE sdl_sumda_pengadaan_berkas SET dihapus_at=now(),dihapus_by=$3
                      WHERE paket_id=$2::uuid AND (id=$1::uuid OR induk_id=$1::uuid) AND dihapus_at IS NULL`,
          [bid, id, req.actor],
        )
        await terkunciBila(c, id, k, x.jenis)
        return selesai(
          c,
          id,
          req.actor,
          `${namaRapat(x)}: ${LABEL[x.butir]} dihapus (${x.filename})`,
          '',
          'subbagsumda.pengadaan.pelaksanaan.berkas.delete',
          { butir: x.butir },
        )
      })
      respond(res, 200, { item })
    }),
  )

  router.delete(
    '/:id/pelaksanaan/bast/:ke',
    handle(async (req, res) => {
      await need(req, d.P.manage)
      const id = idParam(req.params.id)
      if (!/^(?:[1-9]|1[0-2])$/.test(req.params.ke)) throw new HttpError(404, 'not_found')
      const ke = Number(req.params.ke)
      if (Object.keys(req.query).length) throw new HttpError(400, 'invalid_input')
      const item = await withTransaction(pool, async (c) => {
        const k = await kunciPelaksanaan(c, id)
        const r = await c.query(
          `UPDATE sdl_sumda_pengadaan_berkas SET dihapus_at=now(),dihapus_by=$3
          WHERE paket_id=$1::uuid AND butir='bast' AND termin_ke=$2 AND dihapus_at IS NULL RETURNING id`,
          [id, ke, req.actor],
        )
        if (r.rowCount === 0) throw new HttpError(404, 'not_found')
        await terkunciBila(c, id, k, 'bast')
        return selesai(
          c,
          id,
          req.actor,
          `BAST termin ${ke} dihapus`,
          '',
          'subbagsumda.pengadaan.pelaksanaan.bast.delete',
          { termin: ke, jumlah: r.rowCount },
        )
      })
      respond(res, 200, { item })
    }),
  )
}
