import { createHash } from 'node:crypto'

import { withTransaction } from '../../db.js'
import { contentDisposition, readSingleFile } from '../../http/multipart.js'
import { BODY_LIMITS } from '../../http/payload.js'
import { buildXlsx } from '../../http/xlsx.js'
import { BacaError, bacaXlsx } from '../../http/xlsx-baca.js'
import { respond } from '../subbagren/shared.js'
import { PANGKAT_BINTARA, normDikum } from './animo-aturan.js'
import { GalatBaris, cariJudul, nrpSel, normJudul, pangkatPolri, tanggalSel, teksSel } from './personel-normalisasi.js'
import { HttpError, makeHandle, teks } from './umum.js'

/**
 * R5H34: impor Excel "ANIMO SIP" — daftar kerja bintara, GANTI UTUH (snapshot, K7) dengan aturan tertahan (K29).
 *
 *   GET  /api/v1/subbagsumda/animo/impor/contoh                                C+U -> .xlsx judul + petunjuk
 *   POST /api/v1/subbagsumda/animo/impor?mode=pratinjau[&sheet=]               C+U multipart `file` -> ringkasan (TIDAK menulis DB)
 *   POST /api/v1/subbagsumda/animo/impor?mode=simpan&sidik=&harap=[&sheet=]    C+U berkas yang sama -> satu transaksi
 *
 * harap = `<baru>.<berubah>.<sama>.<hilang>.<galat>.<jejak>` (lihat jejakDari). Pola dua langkah R5H33 (personel-impor.js) dipakai ulang.
 * - hilang   = NRP tersimpan yang tidak muncul di berkas → DIHAPUS fisik saat simpan (K36).
 * - tertahan = NRP tersimpan yang muncul di baris GALAT → tidak diubah, tidak dihapus (K29, T15).
 * - Tanpa baris sah → 400 tidak_ada_baris_sah saat simpan (berkas kosong tidak boleh mengosongkan daftar).
 * Jabatan TIDAK masuk master jabatan (K8). Riwayat dikum disimpan apa adanya (huruf besar, ≤ 16 butir, K45), tidak dinormalkan (K28).
 */

export const SHEET_ANIMO = 'ANIMO SIP'
const MAKS_BERKAS = 5 << 20
export const MAKS_BARIS = 5000
const MAKS_GALAT = 1000
const MAKS_PERUBAHAN = 50
const MAKS_RIWAYAT = 16 // K45 (pemilik 2026-12-04): berkas asli memuat 9 jenjang; rencana K8 semula 8
const SAFE_NAME = /^[\p{L}\p{N} ._()\-,]{1,150}\.xlsx$/iu
const KUERI = new Set(['mode', 'sheet', 'sidik', 'harap'])
const kunciNrp = (s) => String(s).trim().toLowerCase()

export const KOLOM_ANIMO = Object.freeze({
  NRP: 'nrp', 'NRP/NIP': 'nrp', NAMA: 'nama', PANGKAT: 'pangkat', JABATAN: 'jabatan',
  'TMT PANGKAT': 'tmtPangkat', 'DIKUM AKHIR': 'dikumAkhir', DIKUM: 'riwayat',
})
const WAJIB_ANIMO = ['nrp', 'nama', 'pangkat', 'tmtPangkat', 'dikumAkhir']
const DIABAIKAN_ANIMO = new Set(['NO'])
/** Kode pangkat Polri (migrasi 021) untuk pembacaan tanpa DB (pembanding); router memakai master aktif. */
const KODE_POLRI_BAWAAN = new Set(['BHARADA', 'BHARATU', 'BHARAKA', 'ABRIPDA', 'ABRIPTU', 'ABRIP', 'BRIPDA', 'BRIPTU', 'BRIGPOL', 'BRIPKA',
  'AIPDA', 'AIPTU', 'IPDA', 'IPTU', 'AKP', 'KOMPOL', 'AKBP', 'KOMBES', 'BRIGJEN', 'IRJEN', 'KOMJEN', 'JENDERAL'])

const handle = makeHandle({ sdl_sumda_animo_nrp_idx: 'duplicate_nrp' })

/** Letak blok riwayat (K8, T1): dari = kolom berjudul DIKUM; sampai = sebelum kolom berjudul berikutnya, ≤ 16 kolom (K45). */
function blokRiwayat(rows) {
  const urut = [...rows.keys()].sort((a, b) => a - b).slice(0, 10)
  for (const r of urut) {
    const judul = new Map([...rows.get(r).entries()].map(([c, s]) => [c, normJudul(s.v)]).filter(([, j]) => j !== ''))
    const ada = new Set(judul.values())
    if (!ada.has('NAMA') || !(ada.has('NRP') || ada.has('NRP/NIP'))) continue
    const dari = [...judul].find(([, j]) => j === 'DIKUM')?.[0]
    if (dari === undefined) return null
    const berikut = [...judul.keys()].filter((c) => c > dari).sort((a, b) => a - b)[0] ?? Infinity
    return { dari, sampai: Math.min(dari + MAKS_RIWAYAT - 1, berikut - 1) }
  }
  return null
}

function bacaBaris(sel, peta, riwayat, ctx) {
  const kol = (f) => [...peta].find(([, x]) => x === f)?.[0]
  const s = (f) => sel.get(kol(f))
  const nama = teksSel(s('nama'), 200, 'NAMA', 3)
  const nrp = nrpSel(s('nrp'))
  const rawPangkat = s('pangkat')?.v ?? ''
  const kode = rawPangkat === '' ? null : pangkatPolri(rawPangkat, ctx.kodePolri)
  if (!kode) throw new GalatBaris('pangkat_tidak_dikenal', 'PANGKAT')
  if (!PANGKAT_BINTARA.includes(kode)) throw new GalatBaris('pangkat_bukan_bintara', 'PANGKAT')
  const jabatan = kol('jabatan') === undefined ? '' : teksSel(s('jabatan'), 200, 'JABATAN')
  const tmtPangkat = tanggalSel(s('tmtPangkat'), ctx.date1904, 'TMT PANGKAT')
  const dikumAkhir = normDikum(s('dikumAkhir')?.v ?? '')
  if (dikumAkhir === null) throw new GalatBaris('nilai_tidak_dikenal', 'DIKUM AKHIR')
  const riwayatDikum = []
  if (riwayat) {
    for (let c = riwayat.dari; c <= riwayat.sampai; c++) {
      const x = sel.get(c)
      if (!x || x.v.trim() === '') break
      riwayatDikum.push(teksSel(x, 40, 'DIKUM', 1).toUpperCase().replace(/\s+/g, ' ').trim())
    }
    const lebih = sel.get(riwayat.sampai + 1)
    if (riwayatDikum.length === MAKS_RIWAYAT && riwayat.lanjutTanpaJudul && lebih && lebih.v.trim() !== '') {
      throw new GalatBaris('riwayat_terlalu_panjang', 'DIKUM')
    }
  }
  return { nrp, nama, pangkat: kode, jabatan, tmtPangkat, dikumAkhir, riwayatDikum }
}

/**
 * MURNI (tanpa DB). Berkas -> {sheet, sheets, kolom:{dikenali, diabaikan, riwayat:{dari,sampai}|null},
 * hasil:[{baris, nrp?, galat?:{kode,kolom,...}, isi?}]}. Dipakai router dan pembanding Excel (K37).
 */
export function bacaAnimo(buf, { sheet = SHEET_ANIMO, kodePolri = KODE_POLRI_BAWAAN } = {}) {
  let x
  try {
    x = bacaXlsx(buf, { sheet, maxBaris: MAKS_BARIS + 11 })
  } catch (e) {
    if (e instanceof BacaError) {
      if (e.code === 'terlalu_banyak') throw new HttpError(413, 'terlalu_banyak')
      throw new HttpError(400, e.code, e.extra)
    }
    throw new HttpError(400, 'bukan_xlsx')
  }
  const blok = blokRiwayat(x.rows)
  const judul = cariJudul(x.rows, { kolom: KOLOM_ANIMO, wajib: WAJIB_ANIMO, diabaikan: DIABAIKAN_ANIMO, kolomMaks: blok ? blok.sampai : Infinity })
  // Sel isi di kanan blok penuh hanya galat bila kolom itu memang tidak berjudul (bukan awal tabel ringkasan).
  const barisJudul = x.rows.get(judul.barisJudul)
  const riwayat = blok && { ...blok, lanjutTanpaJudul: blok.sampai - blok.dari + 1 === MAKS_RIWAYAT && !(barisJudul.get(blok.sampai + 1)?.v ?? '').trim() }
  const ctx = { kodePolri, date1904: x.date1904 }
  const kolNrp = [...judul.peta].find(([, f]) => f === 'nrp')[0]
  const kolNama = [...judul.peta].find(([, f]) => f === 'nama')[0]
  const hasil = []
  const nomor = [...x.rows.keys()].filter((r) => r > judul.barisJudul).sort((a, b) => a - b)
  for (const r of nomor) {
    const sel = x.rows.get(r)
    const rawNrp = (sel.get(kolNrp)?.v ?? '').trim()
    if (rawNrp === '' && (sel.get(kolNama)?.v ?? '').trim() === '') continue // baris kosong/ringkasan (K9)
    if (hasil.length >= MAKS_BARIS) throw new HttpError(413, 'terlalu_banyak')
    try {
      hasil.push({ baris: r, nrp: rawNrp, isi: bacaBaris(sel, judul.peta, riwayat, ctx) })
    } catch (e) {
      if (!(e instanceof GalatBaris)) throw e
      hasil.push({ baris: r, nrp: rawNrp || undefined, galat: { kode: e.kode, kolom: e.kolom } })
    }
  }
  // NRP ganda di dalam berkas -> semua barisnya galat (pola R5H33 K9).
  const kelompok = new Map()
  for (const h of hasil) if (h.isi) kelompok.set(kunciNrp(h.isi.nrp), [...(kelompok.get(kunciNrp(h.isi.nrp)) ?? []), h])
  for (const [, g] of kelompok) {
    if (g.length === 1) continue
    for (const h of g) {
      const lain = g.map((o) => o.baris).filter((n) => n !== h.baris)
      h.nrp = h.isi.nrp
      h.galat = { kode: 'nrp_ganda', kolom: 'NRP', barisLain: lain.slice(0, 5), barisLainJumlah: lain.length }
      delete h.isi
    }
  }
  return {
    sheet: x.sheet, sheets: x.sheets,
    kolom: { dikenali: judul.dikenali, diabaikan: judul.diabaikan, riwayat: blok ? { dari: blok.dari, sampai: blok.sampai } : null },
    hasil,
  }
}

const ISIAN = ['nrp', 'nama', 'pangkat', 'jabatan', 'tmtPangkat', 'dikumAkhir', 'riwayatDikum']
const sama = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** Klasifikasi snapshot: baru/berubah/sama/hilang/tertahan + galat. `lock` = di dalam transaksi simpan. */
async function klasifikasiAnimo(db, baca, { lock = false } = {}) {
  const ada = (await db.query(
    `SELECT id::text, lower(btrim(nrp)) AS k, nrp, nama, pangkat, jabatan, tmt_pangkat::text AS "tmtPangkat",
            dikum_akhir AS "dikumAkhir", riwayat_dikum AS "riwayatDikum", version
       FROM sdl_sumda_animo ORDER BY id${lock ? ' FOR UPDATE' : ''}`)).rows
  const tersimpan = new Map(ada.map((r) => [r.k, r]))
  const sah = baca.hasil.filter((h) => h.isi)
  const galat = baca.hasil.filter((h) => h.galat).map((h) => ({ baris: h.baris, nrp: h.nrp, ...h.galat }))
  const kunciGalat = new Set(galat.filter((g) => g.nrp).map((g) => kunciNrp(g.nrp)))
  const kunciSah = new Set(sah.map((h) => kunciNrp(h.isi.nrp)))
  const out = { baru: [], berubah: [], sama: 0, hilang: [], tertahan: 0, galat }
  for (const h of sah) {
    const cur = tersimpan.get(kunciNrp(h.isi.nrp))
    if (!cur) { out.baru.push({ baris: h.baris, isi: h.isi }); continue }
    const fields = ISIAN.filter((f) => !sama(cur[f], h.isi[f])).map((f) => ({ kolom: f, lama: cur[f], baru: h.isi[f] }))
    if (fields.length) out.berubah.push({ baris: h.baris, id: cur.id, version: cur.version, nrp: h.isi.nrp, isi: h.isi, fields })
    else out.sama++
  }
  for (const [k, r] of tersimpan) {
    if (kunciSah.has(k)) continue
    if (kunciGalat.has(k)) out.tertahan++
    else out.hilang.push({ id: r.id, version: r.version, nrp: r.nrp, nama: r.nama })
  }
  out.hilang.sort((a, b) => a.nrp.localeCompare(b.nrp))
  return out
}

const ringkasan = (k, baris) => ({ baris, baru: k.baru.length, berubah: k.berubah.length, sama: k.sama, hilang: k.hilang.length, tertahan: k.tertahan, galat: k.galat.length })
/**
 * harap = `<baru>.<berubah>.<sama>.<hilang>.<galat>.<jejak>`. `jejak` (16 hex) = SHA-256 id:version baris yang akan
 * DIHAPUS dan DIUBAH, terurut. Review D2: hitungan saja tidak cukup — bila tabel berubah di antara pratinjau dan simpan
 * dengan jumlah yang kebetulan sama, simpan bisa menghapus NRP yang tidak pernah tampil di pratinjau. Jejak berbeda → 409.
 */
function jejakDari(k) {
  const isi = [...k.hilang.map((h) => `h:${h.id}:${h.version}`), ...k.berubah.map((b) => `u:${b.id}:${b.version}`)].sort().join('|')
  return createHash('sha256').update(isi).digest('hex').slice(0, 16)
}
const harapDari = (r, k) => `${r.baru}.${r.berubah}.${r.sama}.${r.hilang}.${r.galat}.${jejakDari(k)}`
const keJson = (i) => ({ nrp: i.nrp, nama: i.nama, pangkat: i.pangkat, jabatan: i.jabatan, tmt: i.tmtPangkat, dikum: i.dikumAkhir, riwayat: i.riwayatDikum })
const RECORD = 'nrp text, nama text, pangkat text, jabatan text, tmt date, dikum text, riwayat jsonb'
// Urutan riwayat dijaga eksplisit (WITH ORDINALITY), tidak bergantung pada urutan keluaran fungsi.
const RIWAYAT_SQL = 'ARRAY(SELECT e FROM jsonb_array_elements_text(x.riwayat) WITH ORDINALITY AS t(e, o) ORDER BY o)'

async function simpanAnimo(c, k, actor) {
  if (k.hilang.length) {
    const r = await c.query('DELETE FROM sdl_sumda_animo WHERE id = ANY($1::uuid[])', [k.hilang.map((h) => h.id)])
    if (r.rowCount !== k.hilang.length) throw new HttpError(409, 'pratinjau_kedaluwarsa')
  }
  if (k.baru.length) {
    await c.query(
      `INSERT INTO sdl_sumda_animo(nrp,nama,pangkat,jabatan,tmt_pangkat,dikum_akhir,riwayat_dikum,created_by,updated_by)
       SELECT x.nrp, x.nama, x.pangkat, x.jabatan, x.tmt, x.dikum, ${RIWAYAT_SQL}, $2::uuid, $2::uuid
         FROM jsonb_to_recordset($1::jsonb) AS x(${RECORD})`,
      [JSON.stringify(k.baru.map((b) => keJson(b.isi))), actor])
  }
  if (k.berubah.length) {
    const r = await c.query(
      `UPDATE sdl_sumda_animo a SET nrp=x.nrp, nama=x.nama, pangkat=x.pangkat, jabatan=x.jabatan, tmt_pangkat=x.tmt,
              dikum_akhir=x.dikum, riwayat_dikum=${RIWAYAT_SQL}, version=a.version+1, updated_by=$2::uuid, updated_at=now()
         FROM jsonb_to_recordset($1::jsonb) AS x(id uuid, v int, ${RECORD})
        WHERE a.id=x.id AND a.version=x.v`,
      [JSON.stringify(k.berubah.map((b) => ({ id: b.id, v: b.version, ...keJson(b.isi) }))), actor])
    if (r.rowCount !== k.berubah.length) throw new HttpError(409, 'pratinjau_kedaluwarsa')
  }
}

export function pasangImporAnimo(router, { pool, need, P }) {
  router.get('/impor/contoh', handle(async (req, res) => {
    await need(req, P.create)
    await need(req, P.update)
    const judul = ['NO', 'NAMA', 'PANGKAT', 'NRP', 'JABATAN', 'TMT PANGKAT', 'DIKUM AKHIR', 'DIKUM']
    const xlsx = buildXlsx([
      { name: SHEET_ANIMO, widths: [...judul.map((j) => Math.max(10, j.length + 2)), 10, 10, 10, 10, 10, 10, 10],
        rows: [judul.map((j) => ({ v: j, bold: true })), ['1', 'CONTOH NAMA', 'BRIGPOL', '93100245', 'BANIT', '01/01/2022', 'SMA', 'SD', 'SMP', 'SMA']] },
      { name: 'Petunjuk', widths: [28, 90], rows: [
        [{ v: 'Kolom', bold: true }, { v: 'Isian', bold: true }],
        ['NAMA, NRP, PANGKAT', 'Wajib. NRP ditulis sebagai teks. Pangkat bintara: BRIPDA, BRIPTU, BRIGPOL, BRIPKA, AIPDA, AIPTU.'],
        ['TMT PANGKAT', 'Tanggal Excel atau teks dd/mm/yyyy. Boleh kosong (tidak masuk rekap: data kurang).'],
        ['DIKUM AKHIR', 'SD, SMP, SMA (MA/SMK/STM/SLTA), D1–D4, S1, S2, S3. Boleh kosong (data kurang).'],
        ['DIKUM + kolom di kanannya', 'Riwayat dikum berurutan, satu jenjang per kolom, paling banyak 16 kolom, tanpa judul selain DIKUM.'],
        ['NO', 'Diabaikan.'],
        ['Ganti utuh', 'Isi berkas MENGGANTIKAN daftar Animo. NRP yang tidak ada di berkas akan DIHAPUS dari daftar (terlihat di pratinjau).'],
        ['Baris galat', 'Tidak disimpan. NRP yang sudah tersimpan dan barisnya galat tetap dipertahankan (tertahan).'],
      ] },
    ])
    res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.set('Content-Disposition', contentDisposition('attachment', 'contoh-impor-animo-sip.xlsx'))
    res.set('X-Content-Type-Options', 'nosniff')
    res.set('Cache-Control', 'no-store')
    res.status(200).end(xlsx)
  }))

  router.post('/impor', handle(async (req, res) => {
    // Hak dulu, sebelum body multipart dibaca (pola R5H33 K1).
    // Review R5H34 D1: pratinjau memperlihatkan data tersimpan (nilai lama, daftar hilang, kecocokan master),
    // jadi impor juga menuntut hak baca. PERMIT_SQL tidak menurunkan read dari create/update.
    await need(req, P.read)
    await need(req, P.create)
    await need(req, P.update)
    for (const [k, v] of Object.entries(req.query)) if (!KUERI.has(k) || typeof v !== 'string') throw new HttpError(400, 'invalid_input')
    const mode = req.query.mode
    if (mode !== 'pratinjau' && mode !== 'simpan') throw new HttpError(400, 'invalid_input')
    const sheet = teks(req.query.sheet ?? '', 0, 31) || SHEET_ANIMO
    if (mode === 'simpan' && (!/^[0-9a-f]{64}$/.test(req.query.sidik ?? '') || !/^\d{1,5}(\.\d{1,5}){4}\.[0-9a-f]{16}$/.test(req.query.harap ?? ''))) {
      throw new HttpError(400, 'invalid_input')
    }
    const up = await readSingleFile(req, { fieldName: 'file', maxBodyBytes: BODY_LIMITS.SUMDA_IMPOR, maxFileBytes: MAKS_BERKAS, maxFiles: 2 })
    if (up.bodyExceeded || up.error === 'too_large') throw new HttpError(413, 'file_too_large')
    if (up.fileCount !== 1 || !up.file) throw new HttpError(400, 'one_file_required')
    if (!SAFE_NAME.test(up.file.filename.trim())) throw new HttpError(400, 'invalid_file_type')
    const buf = up.file.buffer
    const sidik = createHash('sha256').update(buf).digest('hex')
    if (mode === 'simpan' && sidik !== req.query.sidik) throw new HttpError(409, 'berkas_berubah')
    const kodePolri = new Set((await pool.query('SELECT code FROM sdl_polri_rank_master WHERE is_active')).rows.map((r) => r.code))
    const baca = bacaAnimo(buf, { sheet, kodePolri })
    const jumlahBaris = baca.hasil.length

    if (mode === 'pratinjau') {
      const k = await klasifikasiAnimo(pool, baca)
      const r = ringkasan(k, jumlahBaris)
      const nrpSah = baca.hasil.filter((h) => h.isi).map((h) => kunciNrp(h.isi.nrp))
      const diMaster = Number((await pool.query(
        'SELECT count(DISTINCT lower(btrim(nrp))) AS n FROM sdl_sumda_personel WHERE deleted_at IS NULL AND lower(btrim(nrp)) = ANY($1)', [nrpSah])).rows[0].n)
      respond(res, 200, {
        sidik, harap: harapDari(r, k), sheet: baca.sheet, sheets: baca.sheets, kolom: baca.kolom, ringkasan: r,
        galat: k.galat.slice(0, MAKS_GALAT), galatTerpotong: k.galat.length > MAKS_GALAT,
        perubahan: k.berubah.slice(0, MAKS_PERUBAHAN).map((b) => ({ baris: b.baris, nrp: b.nrp, kolom: b.fields })),
        hilang: k.hilang.slice(0, MAKS_PERUBAHAN).map((h) => ({ nrp: h.nrp, nama: h.nama })),
        belumDiMaster: nrpSah.length - diMaster,
      })
      return
    }

    if (!baca.hasil.some((h) => h.isi)) throw new HttpError(400, 'tidak_ada_baris_sah') // K29
    const out = await withTransaction(pool, async (c) => {
      await c.query("SET LOCAL statement_timeout = '10s'")
      await c.query("SELECT pg_advisory_xact_lock(hashtext('sdl_sumda_animo_impor'))")
      const k = await klasifikasiAnimo(c, baca, { lock: true })
      const r = ringkasan(k, jumlahBaris)
      if (harapDari(r, k) !== req.query.harap) throw new HttpError(409, 'pratinjau_kedaluwarsa')
      await simpanAnimo(c, k, req.actor)
      // K21/K36: satu event ringkasan, tanpa nama/NRP.
      await c.query('INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
        [req.actor, 'subbagsumda.animo.impor', 'subbagsumda.animo', sidik, r])
      return r
    })
    respond(res, 200, out)
  }))
}
