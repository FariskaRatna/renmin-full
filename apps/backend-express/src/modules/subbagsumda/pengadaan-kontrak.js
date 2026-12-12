import { withTransaction } from '../../db.js'
import { respond } from '../subbagren/shared.js'
import { HttpError, body, idParam, kelompokDokumen, tanggal, teks } from './umum.js'

/**
 * R5H51 bagian D: isian tahap Kontrak / Pesanan Paket Almatsus (migrasi 098). EXPRESS SAJA.
 * Dokumen: docs/R5H51-SUMDA-ALMATSUS-PERSIAPAN.md § Bagian D (K-D1–K-D8). Dipasang di router paket lewat pengadaan.js;
 * otorisasi sama dengan Persiapan (manage untuk mutasi, diputus di SQL sebelum data dibaca).
 *
 *   PUT    /:id/kontrak                 {nomor, tanggal, nilai, version}  (tanggal/nilai boleh kosong sampai Kontrak selesai)
 *   PUT    /:id/termin                  {termin:[{persen, tanggal}], version}  ganti seluruh termin (1–12), total ≤ 100%
 *   POST   /:id/adendum                 {nomor, tanggal, uraian, nilai}  (nilai = nilai kontrak baru, opsional)
 *   PATCH  /:id/adendum/:adendumId      {nomor, tanggal, uraian, nilai, version}
 *   DELETE /:id/adendum/:adendumId      hapus lunak; PDF-nya tetap tersimpan
 *   DELETE /:id/kontrak                 kosongkan nomor/tanggal/nilai kontrak (pemilik 2026-12-12)
 *   DELETE /:id/kontrak/dokumen         hapus lunak PDF kontrak (semua versinya); PDF tetap tersimpan untuk riwayat
 *   DELETE /:id/termin                  hapus seluruh termin pembayaran
 *   PDF kontrak/addendum lewat POST /:id/berkas (butir kontrak | adendum + adendumId) di pengadaan-persiapan.js.
 *
 * Semua rute hanya saat tahap ≥ 2 (Pemilihan sudah selesai) → selain itu 409 tahap_belum_dimulai.
 * K-D7: setelah Kontrak ditandai selesai, tanggal/nilai tidak boleh dikosongkan dan termin harus tetap lengkap → 409 kontrak_terkunci.
 *   Berlaku juga untuk ketiga rute hapus; yang belum pernah diisi → 404 not_found.
 */

const MAKS_TERMIN = 12
const MAKS_ADENDUM = 20
const NILAI_RE = /^\d{1,15}$/
const PERSEN_RE = /^\d{1,3}(\.\d{1,2})?$/

/** Kelengkapan Kontrak (SQL, alias paket `p`). Termin lengkap = ada, total tepat 100%, semua bertanggal. */
export function lengkapKontrakSql(p = 'p') {
  return {
    dokumen: `EXISTS(SELECT 1 FROM sdl_sumda_pengadaan_berkas b WHERE b.paket_id=${p}.id AND b.butir='kontrak' AND b.dihapus_at IS NULL)`,
    tanggal: `EXISTS(SELECT 1 FROM sdl_sumda_pengadaan_kontrak k WHERE k.paket_id=${p}.id AND k.tanggal IS NOT NULL)`,
    nilai: `EXISTS(SELECT 1 FROM sdl_sumda_pengadaan_kontrak k WHERE k.paket_id=${p}.id AND k.nilai IS NOT NULL)`,
    termin: `coalesce((SELECT sum(t.persen)=100 AND bool_and(t.tanggal IS NOT NULL) FROM sdl_sumda_pengadaan_termin t WHERE t.paket_id=${p}.id),false)`,
  }
}

/** "12.5" → 1250 (seperseratus persen). */
function bp(persen) {
  const [a, b = ''] = String(persen).split('.')
  return Number(a) * 100 + Number(b.padEnd(2, '0'))
}
const persenTeks = (n) => (n % 100 === 0 ? String(n / 100) : (n / 100).toFixed(2).replace(/0$/, ''))

/** Rupiah per termin dari nilai berlaku (BigInt); bila total 100%, sisa pembulatan masuk termin terakhir. */
export function hitungTermin(rows, berlaku) {
  const total = rows.reduce((s, r) => s + bp(r.persen), 0)
  const n = berlaku === null ? null : BigInt(berlaku)
  let pakai = 0n
  return {
    total,
    termin: rows.map((r, i) => {
      let jumlah = null
      if (n !== null) {
        jumlah = (n * BigInt(bp(r.persen))) / 10000n
        if (total === 10000 && i === rows.length - 1) jumlah = n - pakai
        pakai += jumlah
      }
      return { ke: r.ke, persen: persenTeks(bp(r.persen)), tanggal: r.tanggal, jumlah: jumlah === null ? null : String(jumlah) }
    }),
  }
}

const petaBerkas = (b) => ({
  id: b.id, versi: b.versi, filename: b.filename, size: b.size_bytes, uploadedAt: b.created_at, uploadedByName: b.display_name ?? '',
})

/** Isian Kontrak untuk detail paket. `item` = paket hasil mapPaket (nilai = pagu paket). */
export async function muatKontrak(q, id, item) {
  const k = (await q.query(
    'SELECT nomor,tanggal::text AS tanggal,nilai::text AS nilai FROM sdl_sumda_pengadaan_kontrak WHERE paket_id=$1::uuid', [id])).rows[0]
  const termin = (await q.query(
    'SELECT ke,persen::text AS persen,tanggal::text AS tanggal FROM sdl_sumda_pengadaan_termin WHERE paket_id=$1::uuid ORDER BY ke', [id])).rows
  const adendum = (await q.query(
    `SELECT id::text,nomor,tanggal::text AS tanggal,uraian,nilai::text AS nilai FROM sdl_sumda_pengadaan_adendum
      WHERE paket_id=$1::uuid AND dihapus_at IS NULL ORDER BY tanggal,created_at,id`, [id])).rows
  const berkas = (await q.query(
    `SELECT b.id::text,b.butir,b.adendum_id::text AS adendum_id,b.induk_id::text AS induk_id,b.versi,b.filename,b.size_bytes,b.created_at,u.display_name
       FROM sdl_sumda_pengadaan_berkas b LEFT JOIN sdl_users u ON u.id=b.created_by
      WHERE b.paket_id=$1::uuid AND b.butir IN ('kontrak','adendum') AND b.dihapus_at IS NULL ORDER BY b.versi DESC,b.created_at DESC`, [id])).rows
  // Versi PDF kontrak dinomori ulang dari yang aktif (setelah dihapus lalu diunggah lagi, mulai dari v1 lagi).
  const dokumen = berkas.filter((b) => b.butir === 'kontrak').map((b, j, all) => ({ ...petaBerkas(b), versi: all.length - j }))
  // Bagian G: dokumen kontrak berupa daftar (bisa lebih dari satu), tiap dokumen berversi.
  const urut = new Map((await q.query(
    "SELECT id::text FROM sdl_sumda_pengadaan_berkas WHERE paket_id=$1::uuid AND butir='kontrak' AND dihapus_at IS NULL ORDER BY created_at,id", [id])).rows.map((r, i) => [r.id, i]))
  const daftarDokumen = kelompokDokumen(berkas.filter((b) => b.butir === 'kontrak'), urut, petaBerkas)
  // K-D5: nilai berlaku = nilai addendum terakhir yang mengubah nilai; selain itu nilai kontrak.
  const ubahNilai = adendum.filter((a) => a.nilai !== null)
  const berlaku = ubahNilai.length ? ubahNilai[ubahNilai.length - 1].nilai : (k?.nilai ?? null)
  const t = hitungTermin(termin, berlaku)
  const lengkap = {
    dokumen: dokumen.length > 0, tanggal: k?.tanggal != null, nilai: k?.nilai != null,
    termin: termin.length > 0 && t.total === 10000 && termin.every((r) => r.tanggal !== null),
  }
  const jumlahLengkap = Object.values(lengkap).filter(Boolean).length
  return {
    kontrak: {
      nomor: k?.nomor ?? '', tanggal: k?.tanggal ?? null, nilai: k?.nilai ?? null, dokumen, daftarDokumen,
      nilaiBerlaku: berlaku, sisaPagu: berlaku === null ? null : String(BigInt(item.nilai) - BigInt(berlaku)),
      termin: t.termin, totalPersen: persenTeks(t.total),
      // Nomor versi PDF addendum dihitung per addendum untuk tampilan (kolom versi di DB unik per paket+butir).
      adendum: adendum.map((a, i) => {
        const v = berkas.filter((b) => b.adendum_id === a.id)
        return { ...a, ke: i + 1, versi: v.map((b, j) => ({ ...petaBerkas(b), versi: v.length - j })) }
      }),
      lengkap, jumlahLengkap, jumlahButir: 4,
      bisaSelesai: item.tahap === 2 && jumlahLengkap === 4 && !['Selesai', 'Dibatalkan'].includes(item.status),
    },
  }
}

function nilaiOpsional(v) {
  if (v === undefined || v === null || v === '') return null
  const s = typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? String(v) : v
  if (typeof s !== 'string' || !NILAI_RE.test(s)) throw new HttpError(400, 'invalid_input')
  return s.replace(/^0+(?=\d)/, '')
}

/** Pasang rute Kontrak. `d` = alat bersama milik pengadaan.js (+ segarkanProgres). */
export function pasangKontrak(router, d) {
  const { pool, json, handle, need, kunci, naikVersi, riwayat, audit, versi, ambil, segarkanProgres } = d

  async function kunciKontrak(c, id, version = null) {
    const k = await kunci(c, id)
    if (version !== null && k.version !== version) throw new HttpError(409, 'version_conflict')
    if (k.status === 'Dibatalkan') throw new HttpError(409, 'status_tidak_sesuai')
    if (k.tahap < 2) throw new HttpError(409, 'tahap_belum_dimulai')
    return k
  }
  async function terkunciBila(c, id, k, kolom) {
    if (k.tahap <= 2 && k.status !== 'Selesai') return
    const r = (await c.query(`SELECT ${lengkapKontrakSql('p')[kolom]} AS ok FROM sdl_sumda_pengadaan p WHERE p.id=$1::uuid`, [id])).rows[0]
    if (!r.ok) throw new HttpError(409, 'kontrak_terkunci')
  }
  async function selesai(c, id, actor, ringkas, event, meta = {}) {
    await naikVersi(c, id, actor)
    await segarkanProgres(c, id)
    await riwayat(c, id, 'ubah', ringkas, '', actor)
    await audit(c, actor, event, id, meta)
    return ambil(c, id)
  }

  router.put('/:id/kontrak', json, handle(async (req, res) => {
    await need(req, d.P.manage)
    const id = idParam(req.params.id)
    const b = body(req, ['nomor', 'tanggal', 'nilai', 'version'])
    const version = versi(b.version)
    const nomor = teks(b.nomor, 0, 100)
    const tgl = tanggal(b.tanggal, 2000, 2100)
    const nilai = nilaiOpsional(b.nilai)
    const item = await withTransaction(pool, async (c) => {
      const k = await kunciKontrak(c, id, version)
      await c.query(
        `INSERT INTO sdl_sumda_pengadaan_kontrak(paket_id,nomor,tanggal,nilai,updated_by) VALUES($1::uuid,$2,$3,$4::numeric,$5)
         ON CONFLICT(paket_id) DO UPDATE SET nomor=EXCLUDED.nomor,tanggal=EXCLUDED.tanggal,nilai=EXCLUDED.nilai,
           updated_by=EXCLUDED.updated_by,updated_at=now()`, [id, nomor, tgl, nilai, req.actor])
      await terkunciBila(c, id, k, 'tanggal'); await terkunciBila(c, id, k, 'nilai')
      return selesai(c, id, req.actor, 'Data kontrak diperbarui', 'subbagsumda.pengadaan.kontrak.update', { version: version + 1 })
    })
    respond(res, 200, { item })
  }))

  /** Pemilik 2026-12-12: hapus isian Kontrak (data, PDF, termin). Tanpa `version`, seperti hapus addendum. */
  function ruteHapus(path, jalankan) {
    router.delete(path, handle(async (req, res) => {
      await need(req, d.P.manage)
      const id = idParam(req.params.id)
      if (Object.keys(req.query).length) throw new HttpError(400, 'invalid_input')
      const item = await withTransaction(pool, async (c) => {
        const k = await kunciKontrak(c, id)
        return jalankan(c, id, k, req.actor)
      })
      respond(res, 200, { item })
    }))
  }

  ruteHapus('/:id/kontrak', async (c, id, k, actor) => {
    const r = await c.query('DELETE FROM sdl_sumda_pengadaan_kontrak WHERE paket_id=$1::uuid', [id])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    await terkunciBila(c, id, k, 'tanggal'); await terkunciBila(c, id, k, 'nilai')
    return selesai(c, id, actor, 'Data kontrak dihapus', 'subbagsumda.pengadaan.kontrak.delete')
  })

  ruteHapus('/:id/kontrak/dokumen', async (c, id, k, actor) => {
    const r = await c.query(
      `UPDATE sdl_sumda_pengadaan_berkas SET dihapus_at=now(),dihapus_by=$2
        WHERE paket_id=$1::uuid AND butir='kontrak' AND dihapus_at IS NULL RETURNING filename,versi`, [id, actor])
    if (r.rowCount === 0) throw new HttpError(404, 'not_found')
    await terkunciBila(c, id, k, 'dokumen')
    const baru = r.rows.reduce((a, x) => (x.versi > a.versi ? x : a))
    return selesai(c, id, actor, `Dokumen kontrak dihapus: ${baru.filename}`, 'subbagsumda.pengadaan.kontrak.dokumen.delete', { jumlah: r.rowCount })
  })

  ruteHapus('/:id/termin', async (c, id, k, actor) => {
    const r = await c.query('DELETE FROM sdl_sumda_pengadaan_termin WHERE paket_id=$1::uuid', [id])
    if (r.rowCount === 0) throw new HttpError(404, 'not_found')
    await terkunciBila(c, id, k, 'termin')
    return selesai(c, id, actor, 'Termin pembayaran dihapus', 'subbagsumda.pengadaan.kontrak.termin.delete', { jumlah: r.rowCount })
  })

  router.put('/:id/termin', json, handle(async (req, res) => {
    await need(req, d.P.manage)
    const id = idParam(req.params.id)
    const b = body(req, ['termin', 'version'])
    const version = versi(b.version)
    if (!Array.isArray(b.termin) || b.termin.length < 1 || b.termin.length > MAKS_TERMIN) throw new HttpError(400, 'invalid_input')
    const rows = b.termin.map((t, i) => {
      if (t === null || typeof t !== 'object' || Array.isArray(t)) throw new HttpError(400, 'invalid_input')
      for (const key of Object.keys(t)) if (!['persen', 'tanggal'].includes(key)) throw new HttpError(400, 'invalid_body')
      const s = typeof t.persen === 'number' && Number.isFinite(t.persen) ? String(t.persen) : t.persen
      if (typeof s !== 'string' || !PERSEN_RE.test(s)) throw new HttpError(400, 'invalid_input')
      const n = bp(s)
      if (n < 1 || n > 10000) throw new HttpError(400, 'invalid_input')
      return { ke: i + 1, persen: persenTeks(n), tanggal: tanggal(t.tanggal, 2000, 2100) }
    })
    if (rows.reduce((s, r) => s + bp(r.persen), 0) > 10000) throw new HttpError(400, 'termin_lebih_100')
    const item = await withTransaction(pool, async (c) => {
      const k = await kunciKontrak(c, id, version)
      await c.query('DELETE FROM sdl_sumda_pengadaan_termin WHERE paket_id=$1::uuid', [id])
      for (const r of rows) {
        await c.query('INSERT INTO sdl_sumda_pengadaan_termin(paket_id,ke,persen,tanggal) VALUES($1::uuid,$2,$3::numeric,$4)', [id, r.ke, r.persen, r.tanggal])
      }
      await terkunciBila(c, id, k, 'termin')
      // Bagian E (K-E5): termin yang sudah ber-BAST tidak boleh hilang karena jumlah termin dikurangi.
      if ((await c.query(
        "SELECT 1 FROM sdl_sumda_pengadaan_berkas WHERE paket_id=$1::uuid AND butir='bast' AND dihapus_at IS NULL AND termin_ke > $2 LIMIT 1",
        [id, rows.length])).rowCount) throw new HttpError(409, 'termin_ber_bast')
      return selesai(c, id, req.actor, `Termin pembayaran diperbarui: ${rows.length} termin`, 'subbagsumda.pengadaan.kontrak.termin',
        { jumlah: rows.length, version: version + 1 })
    })
    respond(res, 200, { item })
  }))

  function isiAdendum(b) {
    const tgl = tanggal(b.tanggal, 2000, 2100)
    if (!tgl) throw new HttpError(400, 'invalid_input')
    return { nomor: teks(b.nomor, 0, 100), tanggal: tgl, uraian: teks(b.uraian, 0, 500, { multiline: true }), nilai: nilaiOpsional(b.nilai) }
  }
  async function adendumAktif(c, id, aid) {
    const r = await c.query(
      'SELECT nomor FROM sdl_sumda_pengadaan_adendum WHERE id=$1::uuid AND paket_id=$2::uuid AND dihapus_at IS NULL FOR UPDATE', [aid, id])
    if (r.rowCount !== 1) throw new HttpError(404, 'not_found')
    return r.rows[0]
  }

  router.post('/:id/adendum', json, handle(async (req, res) => {
    await need(req, d.P.manage)
    const id = idParam(req.params.id)
    const v = isiAdendum(body(req, ['nomor', 'tanggal', 'uraian', 'nilai']))
    const out = await withTransaction(pool, async (c) => {
      await kunciKontrak(c, id)
      const n = (await c.query('SELECT count(*)::int AS n FROM sdl_sumda_pengadaan_adendum WHERE paket_id=$1::uuid AND dihapus_at IS NULL', [id])).rows[0].n
      if (n >= MAKS_ADENDUM) throw new HttpError(409, 'batas_adendum')
      const aid = (await c.query(
        `INSERT INTO sdl_sumda_pengadaan_adendum(paket_id,nomor,tanggal,uraian,nilai,created_by,updated_by)
         VALUES($1::uuid,$2,$3,$4,$5::numeric,$6,$6) RETURNING id::text`, [id, v.nomor, v.tanggal, v.uraian, v.nilai, req.actor])).rows[0].id
      const item = await selesai(c, id, req.actor, `Addendum kontrak ditambahkan${v.nomor ? `: ${v.nomor}` : ''}`,
        'subbagsumda.pengadaan.kontrak.adendum.add', { jumlah: n + 1 })
      return { id: aid, item }
    })
    respond(res, 201, out)
  }))

  router.patch('/:id/adendum/:adendumId', json, handle(async (req, res) => {
    await need(req, d.P.manage)
    const id = idParam(req.params.id); const aid = idParam(req.params.adendumId)
    const b = body(req, ['nomor', 'tanggal', 'uraian', 'nilai', 'version'])
    const version = versi(b.version)
    const v = isiAdendum(b)
    const item = await withTransaction(pool, async (c) => {
      await kunciKontrak(c, id, version)
      await adendumAktif(c, id, aid)
      await c.query(
        `UPDATE sdl_sumda_pengadaan_adendum SET nomor=$3,tanggal=$4,uraian=$5,nilai=$6::numeric,updated_by=$7,updated_at=now()
          WHERE id=$1::uuid AND paket_id=$2::uuid`, [aid, id, v.nomor, v.tanggal, v.uraian, v.nilai, req.actor])
      return selesai(c, id, req.actor, `Addendum kontrak diperbarui${v.nomor ? `: ${v.nomor}` : ''}`,
        'subbagsumda.pengadaan.kontrak.adendum.update', { version: version + 1 })
    })
    respond(res, 200, { item })
  }))

  router.delete('/:id/adendum/:adendumId', handle(async (req, res) => {
    await need(req, d.P.manage)
    const id = idParam(req.params.id); const aid = idParam(req.params.adendumId)
    if (Object.keys(req.query).length) throw new HttpError(400, 'invalid_input')
    const item = await withTransaction(pool, async (c) => {
      await kunciKontrak(c, id)
      const a = await adendumAktif(c, id, aid)
      await c.query('UPDATE sdl_sumda_pengadaan_adendum SET dihapus_at=now(),dihapus_by=$3 WHERE id=$1::uuid AND paket_id=$2::uuid', [aid, id, req.actor])
      return selesai(c, id, req.actor, `Addendum kontrak dihapus${a.nomor ? `: ${a.nomor}` : ''}`, 'subbagsumda.pengadaan.kontrak.adendum.delete')
    })
    respond(res, 200, { item })
  }))
}
