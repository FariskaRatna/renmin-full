import { createHash } from 'node:crypto'

import { withTransaction } from '../../db.js'
import { readSingleFile } from '../../http/multipart.js'
import { BODY_LIMITS } from '../../http/payload.js'
import { BacaError, bacaXlsx, daftarSheet } from '../../http/xlsx-baca.js'
import { respond } from '../subbagren/shared.js'
import {
  KATEGORI_RUTIN, MAKS_ITEM, P, SUBJEK, rapikanUraian, rupiahSel, tafsirVolume, tahun as tahunSah, tebakKategori,
} from './rutin-nilai.js'
import { HttpError, teks } from './umum.js'

/**
 * R5H50 K8/K9: impor tabel I "BELANJA RUTIN" dari Excel RPD Pengadaan (acuan RPD_PENGADAAN_DENSUS_2027.xlsx).
 *
 *   POST /api/v1/subbagsumda/pengadaan/rutin/impor/pratinjau?tahun=&sheet=                 M  multipart `file` (TIDAK menulis DB)
 *   POST /api/v1/subbagsumda/pengadaan/rutin/impor/terapkan?tahun=&sheet=&sidik=&harap=    M  berkas yang sama + field `koreksi`
 *
 * - Tabel dicari lewat judul berawalan "I. BELANJA RUTIN"; kolom dipetakan menurut TEKS judul, bukan huruf kolom. Baris dibaca
 *   sampai SUBTOTAL/JUMLAH/TOTAL atau sampai judul "II." (tabel II Belanja Modal Almatsus tidak pernah dibaca).
 * - Kolom bulan Excel = RENCANA. Realisasi TIDAK PERNAH ditulis impor (K9): tidak ada di daftar SET mana pun di berkas ini.
 * - Cocok = (tahun, uraian ternormal) di SQL (uraian_norm = lower(uraian)). Item yang tidak ada di berkas tidak dihapus.
 * - K-R3: no kontrak / volume+satuan / nilai kontrak kosong tidak menghapus nilai tersimpan; bulan kosong = 0 dan menimpa
 *   rencana; pagu kosong = galat. K-R5: kategori dan urut item lama tidak diubah impor.
 * - Berkas Excel tidak disimpan; hanya sidiknya (SHA-256) yang masuk audit.
 */

const MAKS_BERKAS = 5 << 20
const MAKS_BARIS = 600
const MAKS_KOLOM_JUDUL = 64
const MAKS_KOREKSI = MAKS_ITEM
const SAFE_NAME = /^[\p{L}\p{N} ._()\-,]{1,150}\.xlsx$/iu
const HARAP_RE = /^\d{1,4}(\.\d{1,4}){3}\.[0-9a-f]{16}$/
const BULAN_JUDUL = [
  ['JAN', 'JANUARI'], ['FEB', 'FEBRUARI', 'PEB', 'PEBRUARI'], ['MAR', 'MARET'], ['APR', 'APRIL'], ['MEI'], ['JUN', 'JUNI'],
  ['JUL', 'JULI'], ['AGS', 'AGU', 'AGT', 'AGUSTUS'], ['SEP', 'SEPT', 'SEPTEMBER'], ['OKT', 'OKTOBER'], ['NOV', 'NOP', 'NOVEMBER', 'NOPEMBER'],
  ['DES', 'DESEMBER'],
]

const normJudul = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
const normTeks = (s) => String(s ?? '').toUpperCase().replace(/\s+/g, ' ').trim()

/** Judul kolom ternormal -> isian. */
function petaJudul(n) {
  if (n === 'NO' || n === 'NOMOR') return 'no'
  if (n.startsWith('URAIAN')) return 'uraian'
  if (n === 'NOKONTRAK' || n === 'NOMORKONTRAK') return 'noKontrak'
  if (n.startsWith('VOLUME')) return 'volume'
  if (n.startsWith('PAGU')) return 'pagu'
  if (n === 'NILAIKONTRAK') return 'nilaiKontrak'
  if (n === 'TOTALRPD' || n === 'JUMLAHRPD') return 'totalRpd'
  if (n === 'SISAPAGU') return 'sisaPagu'
  const b = BULAN_JUDUL.findIndex((alias) => alias.includes(n))
  return b >= 0 ? `b${b + 1}` : null
}

function bacaBerkas(buf, namaSheet) {
  const budget = { sisa: 40 << 20 } // R5H48 W1: satu anggaran inflate untuk seluruh permintaan
  try {
    const sheets = daftarSheet(buf, { budget }).map((s) => s.name)
    let pilih = namaSheet
    if (!pilih) pilih = sheets.find((s) => /^RPD/i.test(s.trim())) ?? (sheets.length === 1 ? sheets[0] : null)
    if (!pilih) throw new HttpError(400, 'sheet_tidak_ditemukan', { sheets })
    return bacaXlsx(buf, { sheet: pilih, maxBaris: MAKS_BARIS, budget })
  } catch (e) {
    if (e instanceof HttpError) throw e
    if (e instanceof BacaError) {
      if (e.code === 'terlalu_banyak') throw new HttpError(413, 'terlalu_banyak')
      throw new HttpError(400, e.code, e.extra)
    }
    throw new HttpError(400, 'bukan_xlsx')
  }
}

const isiPertama = (sel) => {
  const k = [...sel.keys()].sort((a, b) => a - b)
  return k.length ? sel.get(k[0]).v : ''
}

/**
 * Berkas -> {sheet, sheets, tahunJudul, kolom, baris[], peringatan[]}. Fungsi murni atas isi berkas; tidak menyentuh DB.
 * Setiap baris: {barisExcel, uraian, no, noKontrak, volume, satuan, volumeTeks, pagu, nilaiKontrak, rencana[12],
 * kategoriTebakan} atau {barisExcel, uraian, galat:{kode, kolom}}.
 */
export function uraiRpd(buf, namaSheet) {
  const x = bacaBerkas(buf, namaSheet)
  const urut = [...x.rows.keys()].sort((a, b) => a - b)
  const judulTabel = urut.find((r) => [...x.rows.get(r).values()].some((s) => /^I\s*\.\s*BELANJA\s+RUTIN\b/.test(normTeks(s.v))))
  if (judulTabel === undefined) throw new HttpError(400, 'tabel_rutin_tidak_ditemukan')

  let tahunJudul = null
  for (const r of urut.filter((n) => n <= judulTabel)) {
    for (const s of x.rows.get(r).values()) {
      const m = /\bT\.?\s*A\.?\s*(\d{4})\b/.exec(normTeks(s.v))
      if (m && !tahunJudul) tahunJudul = Number(m[1])
    }
  }

  // Baris judul kolom: baris pertama sesudah judul tabel (maks 5 baris) yang memuat URAIAN dan PAGU.
  const hr = urut.filter((n) => n > judulTabel && n <= judulTabel + 5).find((r) => {
    const j = [...x.rows.get(r).values()].map((s) => normJudul(s.v))
    return j.some((n) => n.startsWith('URAIAN')) && j.some((n) => n.startsWith('PAGU'))
  })
  if (hr === undefined) throw new HttpError(400, 'kolom_wajib_hilang')
  const peta = new Map()
  const diabaikan = []
  let mulai = hr + 1
  const pasang = (row, bolehGanda = false) => {
    const sel = x.rows.get(row)
    if (!sel) return 0
    if (sel.size > MAKS_KOLOM_JUDUL) throw new HttpError(400, 'kolom_terlalu_banyak')
    let n = 0
    for (const [c, s] of sel) {
      const f = petaJudul(normJudul(s.v))
      if (!f) { if (!bolehGanda) diabaikan.push(s.v.slice(0, 60)); continue }
      if ([...peta.values()].includes(f)) throw new HttpError(400, 'kolom_ganda')
      if (peta.has(c)) continue
      peta.set(c, f)
      n++
    }
    return n
  }
  pasang(hr)
  // Bulan di sub-judul (judul dua baris): baris tepat di bawah judul yang berisi nama bulan.
  if (!['b1', 'b12'].every((f) => [...peta.values()].includes(f)) && x.rows.has(hr + 1)) {
    const bawah = [...x.rows.get(hr + 1).values()].map((s) => petaJudul(normJudul(s.v)))
    if (bawah.filter((f) => f && f.startsWith('b')).length >= 6) { pasang(hr + 1, true); mulai = hr + 2 }
  }
  const ada = new Set(peta.values())
  if (!['uraian', 'pagu', ...Array.from({ length: 12 }, (_, i) => `b${i + 1}`)].every((f) => ada.has(f))) {
    throw new HttpError(400, 'kolom_wajib_hilang')
  }
  const kol = Object.fromEntries([...peta].map(([c, f]) => [f, c]))

  const baris = []
  const peringatan = []
  let berakhir = false
  for (const r of urut.filter((n) => n >= mulai)) {
    const sel = x.rows.get(r)
    const awal = normTeks(isiPertama(sel))
    if (/^(SUB\s*TOTAL|SUBTOTAL|JUMLAH|TOTAL)\b/.test(awal)) { berakhir = true; break }
    if (/^II\s*\./.test(awal)) { peringatan.push({ barisExcel: r, kode: 'subtotal_tidak_ditemukan' }); berakhir = true; break }
    const ur = sel.get(kol.uraian)
    if (!ur || ur.v === '') continue
    const adaAngka = ['pagu', 'nilaiKontrak', 'volume', ...Array.from({ length: 12 }, (_, i) => `b${i + 1}`)]
      .some((f) => kol[f] && sel.get(kol[f]) && sel.get(kol[f]).v !== '')
    if (!adaAngka) { peringatan.push({ barisExcel: r, kode: 'baris_tanpa_nilai' }); continue }
    if (baris.length >= MAKS_ITEM) throw new HttpError(413, 'terlalu_banyak')
    baris.push(uraiBaris(r, sel, kol, peringatan))
  }
  if (!berakhir) peringatan.push({ barisExcel: null, kode: 'subtotal_tidak_ditemukan' })
  return {
    sheet: x.sheet, sheets: x.sheets, tahunJudul,
    kolom: { dikenali: [...new Set(peta.values())], diabaikan: diabaikan.slice(0, 20) },
    baris, peringatan,
  }
}

function uraiBaris(r, sel, kol, peringatan) {
  const g = (f) => (kol[f] ? sel.get(kol[f]) : undefined)
  const galat = (kode, kolom, uraian) => ({ barisExcel: r, uraian: uraian ?? String(g('uraian')?.v ?? '').slice(0, 120), galat: { kode, kolom } })
  let uraian
  try { uraian = rapikanUraian(g('uraian').v) } catch { return galat('uraian_tidak_sah', 'uraian') }
  let noKontrak = ''
  try { noKontrak = teks(g('noKontrak')?.v ?? '', 0, 100) } catch { return galat('nilai_tidak_sah', 'noKontrak', uraian) }
  const vol = tafsirVolume(g('volume'))
  if (vol.galat) return galat(vol.galat, 'volume', uraian)
  const pagu = rupiahSel(g('pagu'))
  if (pagu === null) return galat('pagu_kosong', 'pagu', uraian)
  if (typeof pagu !== 'string') return galat(pagu.galat, 'pagu', uraian)
  const nk = rupiahSel(g('nilaiKontrak'))
  if (nk !== null && typeof nk !== 'string') return galat(nk.galat, 'nilaiKontrak', uraian)
  const rencana = []
  for (let b = 1; b <= 12; b++) {
    const v = rupiahSel(g(`b${b}`))
    if (v !== null && typeof v !== 'string') return galat(v.galat, `b${b}`, uraian)
    rencana.push(v ?? '0')
  }
  const no = g('no')
  const nomor = no && no.num && /^\d{1,4}$/.test(no.v) && Number(no.v) >= 1 ? Number(no.v) : null
  // Cek silang dengan nilai cache Excel (rumus tidak pernah dievaluasi): hanya peringatan.
  const total = rencana.reduce((a, v) => a + BigInt(v), 0n)
  const tExcel = rupiahSel(g('totalRpd'))
  if (typeof tExcel === 'string' && BigInt(tExcel) !== total) peringatan.push({ barisExcel: r, kode: 'total_rpd_beda' })
  const sExcel = g('sisaPagu')
  if (sExcel && sExcel.num && /^-?\d+(\.\d+)?$/.test(sExcel.v) && BigInt(Math.round(Number(sExcel.v))) !== BigInt(pagu) - total) {
    peringatan.push({ barisExcel: r, kode: 'sisa_pagu_beda' })
  }
  if (total > BigInt(pagu)) peringatan.push({ barisExcel: r, kode: 'melebihi_pagu' })
  return {
    barisExcel: r, uraian, no: nomor, noKontrak, volume: vol.volume, satuan: vol.satuan, volumeTeks: g('volume')?.v ?? '',
    pagu, nilaiKontrak: nk, rencana, kategoriTebakan: tebakKategori(uraian),
  }
}

/**
 * Bandingkan baris berkas dengan item tersimpan tahun itu. Pencocokan berwenang di SQL (uraian_norm = lower(uraian)).
 * `lock` = FOR UPDATE item yang cocok (saat terapkan). Hasil: {baris[], ringkasan, harap, ada}.
 */
export async function klasifikasi(c, hasil, tahun, { lock = false } = {}) {
  const valid = hasil.baris.filter((b) => !b.galat)
  const hitung = new Map()
  for (const b of valid) hitung.set(b.uraian.toLowerCase(), (hitung.get(b.uraian.toLowerCase()) ?? 0) + 1)
  const r = valid.length ? (await c.query(
    `SELECT u.raw, i.id::text, i.version, i.kategori, i.urut, i.no_kontrak, trim_scale(i.volume)::text AS volume, i.satuan,
            i.pagu::text AS pagu, i.nilai_kontrak::text AS nilai_kontrak,
            ARRAY(SELECT x.rencana::text FROM sdl_sumda_rutin_bulan x WHERE x.item_id=i.id ORDER BY x.bulan) AS rencana
       FROM unnest($2::text[]) AS u(raw)
       JOIN sdl_sumda_rutin_item i ON i.tahun=$1 AND i.uraian_norm=lower(u.raw)${lock ? ' FOR UPDATE OF i' : ''}`,
    [tahun, valid.map((b) => b.uraian)])).rows : []
  const cocok = new Map(r.map((x) => [x.raw, x]))
  const ada = (await c.query('SELECT count(*)::int AS n FROM sdl_sumda_rutin_item WHERE tahun=$1', [tahun])).rows[0].n

  const out = hasil.baris.map((b) => {
    if (b.galat) return { ...b, status: 'galat' }
    if (hitung.get(b.uraian.toLowerCase()) > 1) return { ...b, status: 'galat', galat: { kode: 'uraian_ganda_berkas', kolom: 'uraian' } }
    const m = cocok.get(b.uraian)
    if (!m) return { ...b, status: 'baru', kategori: b.kategoriTebakan }
    // K-R3: kosong di berkas = pertahankan nilai tersimpan.
    const baru = {
      noKontrak: b.noKontrak || m.no_kontrak,
      volume: b.volume ?? m.volume, satuan: b.volume === null && b.satuan === '' ? m.satuan : b.satuan,
      pagu: b.pagu, nilaiKontrak: b.nilaiKontrak ?? m.nilai_kontrak, rencana: b.rencana,
    }
    const lama = { noKontrak: m.no_kontrak, volume: m.volume, satuan: m.satuan, pagu: m.pagu, nilaiKontrak: m.nilai_kontrak, rencana: m.rencana }
    const perubahan = []
    for (const k of ['noKontrak', 'volume', 'satuan', 'pagu', 'nilaiKontrak']) {
      if ((lama[k] ?? null) !== (baru[k] ?? null)) perubahan.push({ kolom: k, lama: lama[k] ?? null, baru: baru[k] ?? null })
    }
    for (let i = 0; i < 12; i++) {
      if (lama.rencana[i] !== baru.rencana[i]) perubahan.push({ kolom: `b${i + 1}`, lama: lama.rencana[i], baru: baru.rencana[i] })
    }
    return {
      ...b, status: perubahan.length ? 'ubah' : 'sama', kategori: m.kategori, itemId: m.id, version: m.version,
      nilaiBaru: baru, perubahan,
    }
  })
  const n = (s) => out.filter((b) => b.status === s).length
  const ringkasan = { baris: out.length, baru: n('baru'), ubah: n('ubah'), sama: n('sama'), galat: n('galat'), peringatan: hasil.peringatan.length }
  // Sidik isi: baris ternormal + item cocok (id+version). Kategori baris baru TIDAK ikut (dikoreksi saat terapkan).
  const isi = out.map((b) => [b.barisExcel, b.status, b.uraian, b.pagu, b.noKontrak, b.volume, b.satuan, b.nilaiKontrak, b.rencana,
    b.itemId ?? null, b.version ?? null, b.galat?.kode ?? null])
  const hash = createHash('sha256').update(JSON.stringify([tahun, isi])).digest('hex').slice(0, 16)
  return { baris: out, ringkasan, harap: `${ringkasan.baru}.${ringkasan.ubah}.${ringkasan.sama}.${ringkasan.galat}.${hash}`, ada }
}

function bacaKoreksi(raw, baris) {
  if (raw === undefined) return {}
  let o
  try { o = JSON.parse(raw) } catch { throw new HttpError(400, 'invalid_input') }
  if (!o || typeof o !== 'object' || Array.isArray(o) || Object.getPrototypeOf(o) !== Object.prototype) throw new HttpError(400, 'invalid_input')
  const entri = Object.entries(o)
  if (entri.length > MAKS_KOREKSI) throw new HttpError(400, 'invalid_input')
  const baru = new Set(baris.filter((b) => b.status === 'baru').map((b) => String(b.barisExcel)))
  for (const [k, v] of entri) {
    if (!/^\d{1,6}$/.test(k) || !baru.has(k) || typeof v !== 'string' || !Object.hasOwn(KATEGORI_RUTIN, v)) throw new HttpError(400, 'invalid_input')
  }
  return o
}

const auditImpor = (c, actor, event, subject, meta) => c.query(
  'INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
  [actor, `${SUBJEK}.${event}`, SUBJEK, subject, meta])

async function terapkan(c, k, tahun, koreksi, actor) {
  const baru = k.baris.filter((b) => b.status === 'baru').map((b) => ({ ...b, kategori: koreksi[String(b.barisExcel)] ?? b.kategori }))
  if (baru.some((b) => !b.kategori)) throw new HttpError(400, 'kategori_wajib')
  if (k.ada + baru.length > MAKS_ITEM) throw new HttpError(409, 'batas_item')
  let maks = (await c.query('SELECT coalesce(max(urut),0)::int AS m FROM sdl_sumda_rutin_item WHERE tahun=$1', [tahun])).rows[0].m
  for (const b of baru) {
    const urut = b.no ?? Math.min(9999, ++maks)
    const id = (await c.query(
      `INSERT INTO sdl_sumda_rutin_item(tahun,urut,kategori,uraian,no_kontrak,volume,satuan,pagu,nilai_kontrak,created_by,updated_by)
       VALUES($1,$2,$3,$4,$5,$6::numeric,$7,$8::numeric,$9::numeric,$10,$10) RETURNING id::text`,
      [tahun, urut, b.kategori, b.uraian, b.noKontrak, b.volume, b.satuan, b.pagu, b.nilaiKontrak, actor])).rows[0].id
    await c.query(
      `INSERT INTO sdl_sumda_rutin_bulan(item_id,bulan,rencana)
       SELECT $1::uuid, g, ($2::text[])[g]::numeric FROM generate_series(1,12) g`, [id, b.rencana])
    await auditImpor(c, actor, 'impor_create', id, { tahun, kategori: b.kategori })
  }
  for (const b of k.baris.filter((x) => x.status === 'ubah')) {
    const v = b.nilaiBaru
    await c.query(
      `UPDATE sdl_sumda_rutin_item SET no_kontrak=$2,volume=$3::numeric,satuan=$4,pagu=$5::numeric,nilai_kontrak=$6::numeric,
              updated_by=$7,updated_at=now(),version=version+1 WHERE id=$1::uuid`,
      [b.itemId, v.noKontrak, v.volume, v.satuan, v.pagu, v.nilaiKontrak, actor])
    // K9: hanya rencana. Kolom realisasi sengaja tidak pernah disebut di sini.
    await c.query(
      `INSERT INTO sdl_sumda_rutin_bulan(item_id,bulan,rencana)
       SELECT $1::uuid, g, ($2::text[])[g]::numeric FROM generate_series(1,12) g
       ON CONFLICT (item_id,bulan) DO UPDATE SET rencana=EXCLUDED.rencana`, [b.itemId, v.rencana])
    await auditImpor(c, actor, 'impor_update', b.itemId, { tahun, version: b.version + 1 })
  }
}

/** Bentuk baris untuk respons pratinjau (tanpa field internal). */
const barisRespons = (b) => ({
  barisExcel: b.barisExcel, status: b.status, uraian: b.uraian, kategori: b.kategori ?? null, kategoriTebakan: b.kategoriTebakan ?? null,
  volumeTeks: b.volumeTeks ?? '', volume: b.volume ?? null, satuan: b.satuan ?? '', pagu: b.pagu ?? null, nilaiKontrak: b.nilaiKontrak ?? null,
  noKontrak: b.noKontrak ?? '', rencana: b.rencana ?? null, perubahan: b.perubahan ?? undefined, galat: b.galat ?? undefined,
})

export function pasangImporRutin(router, { pool, need, handle }) {
  async function masukan(req, mode) {
    // Hak dulu, sebelum body multipart dibaca (403 mendahului 413). Manage memberi hak baca (K16 R5H36).
    await need(req, P.manage)
    const boleh = mode === 'pratinjau' ? ['tahun', 'sheet'] : ['tahun', 'sheet', 'sidik', 'harap']
    for (const [k, v] of Object.entries(req.query)) if (!boleh.includes(k) || typeof v !== 'string') throw new HttpError(400, 'invalid_input')
    const tahunQ = req.query.tahun === undefined || req.query.tahun === '' ? null : tahunSah(req.query.tahun)
    const sheet = teks(req.query.sheet ?? '', 0, 31)
    if (mode === 'terapkan' && (!/^[0-9a-f]{64}$/.test(req.query.sidik ?? '') || !HARAP_RE.test(req.query.harap ?? ''))) {
      throw new HttpError(400, 'invalid_input')
    }
    const up = await readSingleFile(req, { fieldName: 'file', maxBodyBytes: BODY_LIMITS.SUMDA_IMPOR, maxFileBytes: MAKS_BERKAS, maxFiles: 2 })
    if (up.bodyExceeded || up.error === 'too_large') throw new HttpError(413, 'file_too_large')
    if (up.unparsable) throw new HttpError(400, 'one_file_required')
    if (up.kelebihan) throw new HttpError(400, 'invalid_body')
    for (const [nama, n] of up.jumlahField ?? []) {
      if (nama !== 'koreksi' || mode !== 'terapkan' || n !== 1) throw new HttpError(400, 'invalid_body')
    }
    if (up.fileCount !== 1 || !up.file) throw new HttpError(400, 'one_file_required')
    if (!SAFE_NAME.test(up.file.filename.trim())) throw new HttpError(400, 'invalid_file_type')
    const buf = up.file.buffer
    const sidik = createHash('sha256').update(buf).digest('hex')
    if (mode === 'terapkan' && sidik !== req.query.sidik) throw new HttpError(409, 'berkas_berubah')
    const hasil = uraiRpd(buf, sheet || null)
    const tahun = tahunQ ?? hasil.tahunJudul
    if (!tahun || tahun < 2000 || tahun > 2100) throw new HttpError(400, 'tahun_wajib')
    if (tahunQ && hasil.tahunJudul && tahunQ !== hasil.tahunJudul) hasil.peringatan.unshift({ barisExcel: null, kode: 'tahun_judul_beda' })
    return { hasil, tahun, sidik, koreksiMentah: up.fields?.koreksi }
  }

  router.post('/impor/pratinjau', handle(async (req, res) => {
    const { hasil, tahun, sidik } = await masukan(req, 'pratinjau')
    const k = await klasifikasi(pool, hasil, tahun)
    respond(res, 200, {
      sidik, harap: k.harap, tahun, tahunJudul: hasil.tahunJudul, sheet: hasil.sheet, sheets: hasil.sheets, kolom: hasil.kolom,
      ringkasan: k.ringkasan, itemTersimpan: k.ada, baris: k.baris.map(barisRespons), peringatan: hasil.peringatan,
    })
  }))

  router.post('/impor/terapkan', handle(async (req, res) => {
    const { hasil, tahun, sidik, koreksiMentah } = await masukan(req, 'terapkan')
    const out = await withTransaction(pool, async (c) => {
      await c.query("SET LOCAL statement_timeout = '10s'")
      await c.query("SELECT pg_advisory_xact_lock(hashtext('sdl_sumda_rutin'), $1::int)", [tahun])
      const k = await klasifikasi(c, hasil, tahun, { lock: true })
      if (k.harap !== req.query.harap) throw new HttpError(409, 'pratinjau_kedaluwarsa')
      if (k.ringkasan.galat > 0) throw new HttpError(400, 'berkas_bergalat')
      const koreksi = bacaKoreksi(koreksiMentah, k.baris)
      await terapkan(c, k, tahun, koreksi, req.actor)
      const r = { baru: k.ringkasan.baru, ubah: k.ringkasan.ubah, sama: k.ringkasan.sama }
      await auditImpor(c, req.actor, 'impor', sidik, { tahun, ...r })
      return { tahun, ...r }
    })
    respond(res, 200, out)
  }))
}
