import { createHash } from 'node:crypto'

import { sealEvidence } from '../../crypto/evidence.js'
import { withTransaction } from '../../db.js'
import { readSingleFile } from '../../http/multipart.js'
import { BODY_LIMITS } from '../../http/payload.js'
import { respond } from '../subbagren/shared.js'
import { simpanLampiran } from '../subbagsumda/lampiran.js'
import { MAKS_BERKAS, MAKS_DAFTAR, daftarKurang90, uraiBukuAbk } from './abk-urai.js'
import { tipeBerkasDariIsi } from './berkas-aman.js'
import { HttpError, teks } from './umum.js'

const KUERI = new Set(['mode', 'sheet', 'sidik', 'harap'])
const SAFE_NAME = /^[\p{L}\p{N} ._()\-,]{1,150}\.xlsx$/iu
const TABEL = 'sdl_binfung_abk_impor'

export function pasangImporAbk(router, d) {
  const { pool, store, evidenceKey, need, P, handle, audit, hakBaca, argHak, MAKS_SNAPSHOT, MAKS_SNAPSHOT_TOTAL } = d
  /** Review D3: aktif ≤ 300 DAN total (termasuk dihapus) ≤ 1000. */
  const KUOTA_SQL =
    'SELECT count(*) FILTER (WHERE ditarik_at IS NULL)::int AS aktif, count(*)::int AS semua FROM sdl_binfung_abk_impor'
  const penuh = (q) => q.aktif >= MAKS_SNAPSHOT || q.semua >= MAKS_SNAPSHOT_TOTAL

  async function konteks(c, actor, sidik, periodeTeks) {
    const args = [...argHak(actor)]
    const dup =
      (
        await c.query(
          `SELECT i.id::text,i.periode_teks,i.created_at FROM sdl_binfung_abk_impor i
        WHERE i.sha256=$3 AND i.ditarik_at IS NULL AND ${hakBaca('$1', '$2')}`,
          [...args, sidik],
        )
      ).rows[0] ?? null
    const pemb =
      (
        await c.query(
          `SELECT i.id::text,i.periode_teks,i.created_at FROM sdl_binfung_abk_impor i
        WHERE i.ditarik_at IS NULL AND ${hakBaca('$1', '$2')} ORDER BY i.periode_akhir DESC, i.created_at DESC, i.id LIMIT 1`,
          args,
        )
      ).rows[0] ?? null
    const kesatuan = pemb
      ? (
          await c.query(
            `SELECT b.kesatuan FROM sdl_binfung_abk_baris b JOIN sdl_binfung_abk_impor i ON i.id=b.impor_id
        WHERE b.impor_id=$3::uuid AND ${hakBaca('$1', '$2')}`,
            [...args, pemb.id],
          )
        ).rows.map((r) => r.kesatuan)
      : []
    const periodeSama = periodeTeks
      ? ((
          await c.query(
            `SELECT i.id::text,i.created_at FROM sdl_binfung_abk_impor i
        WHERE i.periode_teks=$3 AND i.ditarik_at IS NULL AND ${hakBaca('$1', '$2')} ORDER BY i.created_at DESC LIMIT 1`,
            [...args, periodeTeks],
          )
        ).rows[0] ?? null)
      : null
    const kuota = (await c.query(KUOTA_SQL)).rows[0]
    return { dup, pemb, kesatuan, periodeSama, kuota }
  }

  /** Hasil urai + konteks -> bentuk respons pratinjau dan `harap` (sidik isi yang akan disimpan). */
  function rakit(h, k) {
    const peringatan = [...h.peringatan]
    if (k.periodeSama && !k.dup)
      peringatan.push({ kode: 'periode_sudah_ada', id: k.periodeSama.id, createdAt: k.periodeSama.created_at })
    const kunci = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase()
    const lama = new Set(k.kesatuan.map(kunci))
    const baru = new Set(h.baris.map((b) => kunci(b.kesatuan)))
    const kesatuanBaru = k.pemb
      ? h.baris
          .filter((b) => !lama.has(kunci(b.kesatuan)))
          .map((b) => b.kesatuan)
          .slice(0, 50)
      : []
    const kesatuanHilang = k.pemb ? k.kesatuan.filter((x) => !baru.has(kunci(x))).slice(0, 50) : []
    const isi = JSON.stringify([
      h.judul,
      h.periode,
      h.total,
      h.kelompok,
      h.baris,
      k.pemb?.id ?? null,
      k.dup?.id ?? null,
    ])
    const harap = `${h.baris.length}.${h.kelompok.length}.${peringatan.length}.${createHash('sha256').update(isi).digest('hex').slice(0, 16)}`
    return {
      harap,
      peringatan,
      kesatuanBaru,
      kesatuanHilang,
      pembanding: k.pemb ? { id: k.pemb.id, periodeTeks: k.pemb.periode_teks, createdAt: k.pemb.created_at } : null,
      duplikat: k.dup ? { id: k.dup.id, periodeTeks: k.dup.periode_teks, createdAt: k.dup.created_at } : null,
    }
  }

  router.post(
    '/impor',
    handle(async (req, res) => {
      // Hak dulu, sebelum body multipart dibaca. Pratinjau memperlihatkan snapshot tersimpan -> butuh read juga.
      await need(req, P.read)
      await need(req, P.impor)
      for (const [k, v] of Object.entries(req.query))
        if (!KUERI.has(k) || typeof v !== 'string') throw new HttpError(400, 'invalid_input')
      const mode = req.query.mode
      if (mode !== 'pratinjau' && mode !== 'simpan') throw new HttpError(400, 'invalid_input')
      const sheet = teks(req.query.sheet ?? '', 0, 31)
      if (
        mode === 'simpan' &&
        (!/^[0-9a-f]{64}$/.test(req.query.sidik ?? '') ||
          !/^\d{1,4}\.\d{1,2}\.\d{1,4}\.[0-9a-f]{16}$/.test(req.query.harap ?? ''))
      ) {
        throw new HttpError(400, 'invalid_input')
      }
      if (mode === 'simpan') {
        // K11: pra-cek sebelum body (409 mendahului 413); diulang di bawah kunci.
        if (penuh((await pool.query(KUOTA_SQL)).rows[0])) throw new HttpError(409, 'batas_snapshot')
      }
      const up = await readSingleFile(req, {
        fieldName: 'file',
        maxBodyBytes: BODY_LIMITS.SUMDA_IMPOR,
        maxFileBytes: MAKS_BERKAS,
        maxFiles: 2,
      })
      if (up.bodyExceeded || up.error === 'too_large') throw new HttpError(413, 'file_too_large')
      if (up.fileCount !== 1 || !up.file) throw new HttpError(400, 'one_file_required')
      if (Object.keys(up.fields ?? {}).length > 0) throw new HttpError(400, 'invalid_body')
      const filename = up.file.filename.trim()
      if (!SAFE_NAME.test(filename)) throw new HttpError(400, 'invalid_file_type')
      const buf = up.file.buffer
      const sidik = createHash('sha256').update(buf).digest('hex')
      if (mode === 'simpan' && sidik !== req.query.sidik) throw new HttpError(409, 'berkas_berubah')
      if (buf.length === 0 || (await tipeBerkasDariIsi(buf, 'xlsx')) !== 'xlsx')
        throw new HttpError(400, 'invalid_file_type')
      const h = uraiBukuAbk(buf, { sheet })

      if (mode === 'pratinjau') {
        const k = await withTransaction(pool, async (c) => {
          await c.query('SET TRANSACTION READ ONLY')
          await c.query("SET LOCAL statement_timeout = '10s'")
          return konteks(c, req.actor, sidik, h.periode?.teks ?? null)
        })
        const r = rakit(h, k)
        respond(res, 200, {
          sidik,
          harap: r.harap,
          berkas: { filename, size: buf.length },
          sheet: h.sheet,
          sheets: h.sheets.slice(0, 50),
          judul: h.judul,
          periode: h.periode,
          total: h.total ? tanpaTeks(h.total) : null,
          kelompok: h.kelompok,
          baris: h.baris.map(tanpaTeks),
          kurang90: daftarKurang90(h.baris),
          galat: h.galat.slice(0, MAKS_DAFTAR),
          galatTerpotong: h.galat.length > MAKS_DAFTAR,
          peringatan: r.peringatan.slice(0, MAKS_DAFTAR),
          peringatanTerpotong: r.peringatan.length > MAKS_DAFTAR,
          pembanding: r.pembanding,
          kesatuanBaru: r.kesatuanBaru,
          kesatuanHilang: r.kesatuanHilang,
          duplikat: r.duplikat,
          bisaDisimpan: h.galat.length === 0 && !r.duplikat && !penuh(k.kuota),
        })
        return
      }

      if (h.galat.length > 0 || !h.periode || !h.total) throw new HttpError(400, 'berkas_bergalat')
      let sealed
      try {
        sealed = sealEvidence(evidenceKey, buf)
      } catch {
        throw new HttpError(503, 'evidence_encryption_unavailable')
      }
      const item = await simpanLampiran(store, TABEL, sealed, (s) =>
        withTransaction(pool, async (c) => {
          await c.query("SET LOCAL statement_timeout = '10s'")
          await c.query("SELECT pg_advisory_xact_lock(hashtext('sdl_binfung_abk_impor'))")
          const k = await konteks(c, req.actor, sidik, h.periode.teks)
          if (k.dup) throw new HttpError(409, 'sudah_diimpor')
          if (penuh(k.kuota)) throw new HttpError(409, 'batas_snapshot')
          const r = rakit(h, k)
          if (r.harap !== req.query.harap) throw new HttpError(409, 'pratinjau_kedaluwarsa')
          const t = h.total
          const id = (
            await c.query(
              `INSERT INTO sdl_binfung_abk_impor(judul,sheet,periode_teks,periode_awal,periode_akhir,tahun,total_kesatuan,total_beban_kerja,
           total_jumlah_waktu,total_jumlah_input,total_dsp,total_persentase,jumlah_baris,jumlah_kelompok,jumlah_peringatan,filename,
           size_bytes,sha256,body,storage_key,created_by)
         VALUES($1,$2,$3,$4::date,$5::date,$6,$7,$8::numeric,$9::numeric,$10::int,$11::int,$12::numeric,$13,$14,$15,$16,$17,$18,$19,$20,$21)
         RETURNING id::text`,
              [
                h.judul,
                h.sheet,
                h.periode.teks,
                h.periode.awal,
                h.periode.akhir,
                h.periode.tahun,
                t.kesatuan,
                t.teks.bebanKerja,
                t.teks.jumlahWaktu,
                t.teks.jumlahInput,
                t.teks.dsp,
                t.teks.persentase,
                h.baris.length,
                h.kelompok.filter((x) => x.urut > 0).length,
                Math.min(r.peringatan.length, 32767),
                filename,
                buf.length,
                sidik,
                s.body,
                s.storageKey,
                req.actor,
              ],
            )
          ).rows[0].id
          const kol = (f) =>
            h.baris.map((b) => (b.teks[f] === null || b.teks[f] === undefined ? null : String(b.teks[f])))
          await c.query(
            `INSERT INTO sdl_binfung_abk_baris(impor_id,urut,baris_excel,kelompok,kelompok_urut,nomor,kesatuan,beban_kerja,jumlah_waktu,
           jumlah_input,dsp,persentase)
         SELECT $1::uuid,u.urut,u.baris_excel,u.kelompok,u.kelompok_urut,u.nomor,u.kesatuan,u.beban::numeric,u.waktu::numeric,
                u.input::int,u.dsp::int,u.persen::numeric
           FROM unnest($2::int[],$3::int[],$4::text[],$5::int[],$6::int[],$7::text[],$8::text[],$9::text[],$10::text[],$11::text[],$12::text[])
             AS u(urut,baris_excel,kelompok,kelompok_urut,nomor,kesatuan,beban,waktu,input,dsp,persen)`,
            [
              id,
              h.baris.map((b) => b.urut),
              h.baris.map((b) => b.barisExcel),
              h.baris.map((b) => b.kelompok),
              h.baris.map((b) => b.kelompokUrut),
              h.baris.map((b) => b.nomor),
              h.baris.map((b) => b.kesatuan),
              kol('bebanKerja'),
              kol('jumlahWaktu'),
              kol('jumlahInput'),
              kol('dsp'),
              kol('persentase'),
            ],
          )
          await audit(c, req.actor, 'impor', id, { tahun: h.periode.tahun, jumlah: h.baris.length, version: 1 })
          return d.ambilImpor(c, id, req.actor)
        }),
      )
      respond(res, 201, { item })
    }),
  )
}

function tanpaTeks({ teks: _t, ...x }) {
  return x
}
