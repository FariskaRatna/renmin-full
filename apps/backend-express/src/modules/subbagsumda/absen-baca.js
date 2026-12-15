import { KEADAAN_XLSX } from './absen-urai.js'
import { urutanPangkatUnduh, TANPA_FORMASI } from './absen-tempat.js'
import { TANDA } from './personel.js'
import { parseGoInt } from '../subbagren/shared.js'
import { HttpError, UUID_RE, cariNomorSql, teks } from './umum.js'

/**
 * R5H53 § 1.1: bagian baca Absen yang dipakai bersama nominatif hidup (absen.js) dan arsip tutup buku (absen-arsip.js).
 * Dipindah dari absen.js TANPA mengubah perilaku (regresi: verify r5h52 + x31), supaya absen-arsip.js tidak meng-import
 * absen.js (yang meng-import balik absen-arsip.js).
 */

export const SUBJEK = 'subbagsumda.absen'

/**
 * R5H54 D4 (review R5H53): unduhan xlsx Absen menyusun berkas secara sinkron di event loop (arsip bisa 40.000 baris × 2 + 5 rekap).
 * Jatah per proses: satu unduhan per aktor dan paling banyak MAKS_UNDUH serentak; sibuk → 429 `try_later` + Retry-After, TANPA
 * query dan tanpa audit. Dipanggil SESUDAH hak + validasi kueri (galat 400/403 tetap lebih dulu). Jatah selalu dilepas (finally).
 */
export const MAKS_UNDUH = 2
const unduhAktif = new Set()
export async function jatahUnduh(req, res, fn) {
  if (unduhAktif.has(req.actor) || unduhAktif.size >= MAKS_UNDUH) {
    res.set('Retry-After', '5')
    throw new HttpError(429, 'try_later')
  }
  unduhAktif.add(req.actor)
  try { return await fn() } finally { unduhAktif.delete(req.actor) }
}
export const KEADAAN = Object.freeze(['terisi', 'lowong', 'lebih', 'luar'])
export const UKURAN_HALAMAN = new Set([5, 10, 50, 100])
export const KUERI_DAFTAR = new Set(['bagian', 'pangkat', 'keadaan', 'tanda', 'status', 'q', 'page', 'size'])

export const JUDUL_XLSX = ['NAMA', 'PANGKAT', 'NRP', 'JABATAN', 'NIVELERING', 'BAGIAN', 'TANDA POLWAN/PNS WANITA', 'STATUS',
  'URUTAN PANGKAT', 'URUTAN BAGIAN', 'JABATAN LAMA', 'KEADAAN']
export const LEBAR_XLSX = [34, 12, 20, 40, 14, 26, 14, 14, 10, 10, 40, 16]
export const TANDA_XLSX = { Polwan: 'POLWAN', 'PNS Wanita': 'PNS WANITA' }

export const like = (q) => `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`

/** Audit formasi: metadata daftar putih (K12) — id, nama field, versi, angka. Tanpa nama bagian/jabatan/orang. */
export async function audit(c, actor, event, subject, metadata = {}) {
  await c.query('INSERT INTO sdl_audit_events(actor_id,event_key,subject_type,subject_id,metadata) VALUES($1,$2,$3,$4,$5)',
    [actor, `${SUBJEK}.${event}`, SUBJEK, subject, metadata])
}

/** Bawaan: bagian ada di tabel hidup. Arsip memakai varian sendiri (bagian bisa saja sudah dihapus). */
const cekBagianHidup = async (db, id) => (await db.query('SELECT 1 FROM sdl_sumda_absen_bagian WHERE id=$1::uuid', [id])).rowCount > 0

/**
 * Kueri nominatif → saringan SQL atas CTE `baris` (SESUDAH penempatan). `lingkup` hanya bagian (untuk ringkasan);
 * `where` = lingkup + saringan lain (untuk items/total).
 */
export async function kueriNominatif(db, query, { cekBagian = cekBagianHidup } = {}) {
  for (const [k, v] of Object.entries(query)) if (!KUERI_DAFTAR.has(k) || typeof v !== 'string') throw new HttpError(400, 'invalid_input')
  const s = (k) => query[k] ?? ''
  const args = []
  const lingkup = []
  const where = []
  const tambah = (daftar, v, f) => { args.push(v); daftar.push(f(`$${args.length}`)) }
  const bagian = s('bagian')
  if (bagian === TANPA_FORMASI) lingkup.push('b_id IS NULL')
  else if (bagian !== '') {
    if (!UUID_RE.test(bagian)) throw new HttpError(400, 'invalid_input')
    if (!(await cekBagian(db, bagian))) throw new HttpError(404, 'not_found')
    tambah(lingkup, bagian, (n) => `b_id=${n}::uuid`)
  }
  const nLingkup = args.length
  const pangkat = teks(s('pangkat'), 0, 40)
  if (pangkat !== '') tambah(where, pangkat, (n) => `(pangkat=${n} OR pangkat_label=${n})`)
  const keadaan = s('keadaan')
  if (keadaan !== '') {
    if (!KEADAAN.includes(keadaan)) throw new HttpError(400, 'invalid_input')
    tambah(where, keadaan, (n) => `keadaan=${n}`)
  }
  const tanda = s('tanda')
  if (tanda !== '') {
    if (!TANDA.includes(tanda)) throw new HttpError(400, 'invalid_input')
    tambah(where, tanda, (n) => `tanda=${n}`)
  }
  const status = s('status')
  if (status === 'ada') where.push("coalesce(status_penugasan,'')<>''")
  else if (status === 'kosong') where.push("p_id IS NOT NULL AND coalesce(status_penugasan,'')=''")
  else if (status !== '') throw new HttpError(400, 'invalid_input')
  const q = teks(s('q'), 0, 100)
  if (q !== '') tambah(where, like(q), (n) => `(nama ILIKE ${n} OR ${cariNomorSql('baris', n)} OR jabatan ILIKE ${n})`)
  const page = query.page === undefined ? 1 : parseGoInt(String(query.page))
  const size = query.size === undefined ? 10 : parseGoInt(String(query.size))
  if (page === undefined || page < 1 || page > 100000 || !UKURAN_HALAMAN.has(size)) throw new HttpError(400, 'invalid_input')
  return {
    args, argsLingkup: args.slice(0, nLingkup), page, size,
    lingkup: lingkup.length ? lingkup.join(' AND ') : 'TRUE',
    where: [...lingkup, ...where].join(' AND ') || 'TRUE',
  }
}

export const RINGKAS_SQL = `count(*) FILTER (WHERE keadaan IN ('terisi','lowong'))::int AS dsp,
  count(*) FILTER (WHERE keadaan='terisi')::int AS terisi, count(*) FILTER (WHERE keadaan='lowong')::int AS lowong,
  count(*) FILTER (WHERE keadaan='lebih')::int AS lebih, count(*) FILTER (WHERE keadaan='luar')::int AS luar`
export const ringkas = (r) => ({ dsp: r?.dsp ?? 0, terisi: r?.terisi ?? 0, lowong: r?.lowong ?? 0, lebih: r?.lebih ?? 0, diLuarFormasi: r?.luar ?? 0 })

/** Baris unduhan (11 kolom Excel + KEADAAN). Tanpa awalan ' (R2): sel teks ditulis inlineStr tanpa <f>, tidak pernah dijalankan. */
export function barisXlsx(r) {
  const nomor = r.p_id ? (r.nrp || r.nip || '') : ''
  const bagianTulis = r.grup === 2 ? (r.unit_master ?? '') : r.b_nama
  return [r.nama ?? '', r.p_id ? (r.pangkat ?? '') : '', nomor, r.jabatan ?? '', r.nivelering ?? '', bagianTulis ?? '',
    TANDA_XLSX[r.tanda] ?? '', r.status_penugasan ?? '', urutanPangkatUnduh(r), r.b_urut ? r.b_urut : '', r.jabatan_lama ?? '',
    KEADAAN_XLSX[r.keadaan]]
}

/** Nama sheet unik ≤ 31 karakter (tanpa peka huruf); `cadangan` = nama yang tidak boleh dipakai bagian (mis. Gabungan, REKAP …). */
export function penamaSheet(cadangan = []) {
  const dipakai = new Set(cadangan.map((x) => x.toLowerCase()))
  return (nama) => {
    let s = nama
    for (let i = 2; dipakai.has(s.toLowerCase()); i++) s = `${[...nama].slice(0, 31 - ` (${i})`.length).join('')} (${i})`
    dipakai.add(s.toLowerCase())
    return s
  }
}
