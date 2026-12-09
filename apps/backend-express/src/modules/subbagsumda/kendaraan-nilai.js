import { HARI_INI, HttpError, UUID_RE, tanggal, teks } from './umum.js'

/**
 * R5H46: konstanta, rumus tahap, dan normalisasi isian Kendaraan Dinas, dipakai bersama `kendaraan.js` (formulir/API)
 * dan `kendaraan-impor.js` (impor Excel DATA R4) supaya aturan identitas (R14) hanya punya SATU salinan.
 * Dokumen: docs/R5H46-SUMDA-KENDARAAN.md (K7–K13, R3, R14).
 */

export const GOLONGAN = Object.freeze(['R2', 'R4'])
export const KONDISI_KENDARAAN = Object.freeze(['Baik', 'Rusak Ringan', 'Rusak Berat'])
// Kolom "RANJEN" di DATA R4 (arti singkatan belum dipastikan pemilik; label UI "Jenis BBM").
export const BBM = Object.freeze(['PERTAMAX', 'SOLAR', 'LAINNYA'])
export const STATUS_KENDARAAN = Object.freeze(['Aktif', 'Perbaikan', 'Usulan Penghapusan', 'Dihapus'])
export const JENIS_SERVIS = Object.freeze(['RUTIN', 'PERBAIKAN', 'PEMERIKSAAN'])
export const JENIS_LAMPIRAN = Object.freeze(['BA_SERAH_TERIMA', 'SK_PENGHAPUSAN', 'STNK', 'BPKB', 'LAINNYA'])

export const P = Object.freeze({
  read: 'subbagsumda.kendaraan.read',
  manage: 'subbagsumda.kendaraan.manage',
  approve: 'subbagsumda.kendaraan.approve',
})
export const SUBJEK = 'subbagsumda.kendaraan'

/* ------------------------------------------------------------ Tahap tanggal (WIB) */

const sisaSql = (kolom, a, hari) => `(${a}.${kolom} - ${hari})`
function tahapTanggalSql(kolom, batas, label, a, hari) {
  const sisa = sisaSql(kolom, a, hari)
  return `CASE WHEN ${a}.status IN ('Aktif','Perbaikan') AND ${a}.${kolom} IS NOT NULL THEN
    CASE WHEN ${sisa} <= 0 THEN 'JATUH_TEMPO' WHEN ${sisa} <= ${batas} THEN '${label}' END END`
}
/** K12: pajak tahunan, H-30/Jatuh tempo; kolom kosong = tanpa tanda (hal terbuka b). */
export const tahapPajakSql = (a = 'k', hari = HARI_INI) => tahapTanggalSql('tanggal_pajak', 30, 'H-30', a, hari)
/** K12: STNK 5 tahunan, H-30/Jatuh tempo. */
export const tahapStnkSql = (a = 'k', hari = HARI_INI) => tahapTanggalSql('tanggal_stnk', 30, 'H-30', a, hari)
/** K13: jadwal servis berikutnya, H-14/Jatuh tempo (sama dengan tahap pemeliharaan aset). */
export const tahapServisSql = (a = 'k', hari = HARI_INI) => tahapTanggalSql('jadwal_servis', 14, 'H-14', a, hari)
export const sisaPajakSql = (a = 'k', hari = HARI_INI) => sisaSql('tanggal_pajak', a, hari)
export const sisaStnkSql = (a = 'k', hari = HARI_INI) => sisaSql('tanggal_stnk', a, hari)
export const sisaServisSql = (a = 'k', hari = HARI_INI) => sisaSql('jadwal_servis', a, hari)

/** K17: jumlah kendaraan dengan pajak ATAU STNK bertanda (dashboard/laporan Logistik). */
export const PAJAK_STNK_30_SQL = `SELECT count(*)::int AS n FROM sdl_sumda_kendaraan k
  WHERE ${tahapPajakSql()} IS NOT NULL OR ${tahapStnkSql()} IS NOT NULL`
/** K17: jumlah kendaraan dengan servis H-14/Jatuh tempo. */
export const SERVIS_14_SQL = `SELECT count(*)::int AS n FROM sdl_sumda_kendaraan k WHERE ${tahapServisSql()} IS NOT NULL`

/* ------------------------------------------------------------ Normalisasi (R14) */

/** Nomor rangka/mesin: huruf besar tanpa spasi apa pun (JS `\s`, termasuk NBSP). */
export const normNomor = (s) => s.replace(/\s+/gu, '').toUpperCase()
/** Nopol: spasi beruntun dirapikan saja (unik di DB tanpa spasi dan tanpa peka huruf). */
export const normNopol = (s) => s.replace(/\s+/gu, ' ').trim()
/** Teks pilihan bebas (jenis, subsatker): spasi dirapikan, huruf besar. */
export const normBesar = (s) => s.replace(/\s+/gu, ' ').trim().toUpperCase()
/** Kunci pembanding nomor rangka/nopol (sama dengan ekspresi indeks unik 089). */
export const kunciIdentitas = (s) => s.replace(/\s+/gu, '').toLowerCase()

const panjang = (s) => [...s].length

function bulat(v, min, max) {
  if (v === undefined || v === null || v === '') return null
  if (!Number.isSafeInteger(v) || v < min || v > max) throw new HttpError(400, 'invalid_input')
  return v
}

/** Kode Barang (10 digit SIMAN) + NUP: keduanya atau tidak sama sekali (R3). */
export function kodeNup(kodeRaw, nupRaw) {
  const kode = teks(kodeRaw, 0, 10)
  const nup = bulat(nupRaw, 1, 999999)
  if ((kode === '') !== (nup === null)) throw new HttpError(400, 'invalid_input')
  if (kode !== '' && !/^[0-9]{10}$/.test(kode)) throw new HttpError(400, 'invalid_input')
  return { kodeBarang: kode || null, nup }
}

export function nomorRangka(v) {
  const n = normNomor(teks(v, 0, 80))
  if (panjang(n) < 3 || panjang(n) > 40) throw new HttpError(400, 'invalid_input')
  return n
}
export function nomorMesin(v) {
  const n = normNomor(teks(v, 0, 80))
  if (panjang(n) > 40) throw new HttpError(400, 'invalid_input')
  return n
}
export function nopolDinas(v) {
  const n = normNopol(teks(v, 0, 40))
  if (panjang(n) > 20) throw new HttpError(400, 'invalid_input')
  return n || null
}
export function jenisKendaraan(v) {
  const n = normBesar(teks(v, 0, 120))
  if (panjang(n) < 2 || panjang(n) > 60) throw new HttpError(400, 'invalid_input')
  return n
}
export function subsatker(v) {
  const n = normBesar(teks(v, 0, 240))
  if (panjang(n) > 120) throw new HttpError(400, 'invalid_input')
  return n
}

function pilih(v, list) {
  if (typeof v !== 'string' || !list.includes(v)) throw new HttpError(400, 'invalid_input')
  return v
}
function bool(v) {
  if (v === undefined || v === null) return false
  if (typeof v !== 'boolean') throw new HttpError(400, 'invalid_input')
  return v
}

/** Isian data kendaraan K8 (tanpa pemegang). */
export function nilaiKendaraan(b) {
  const bbm = b.bbm === undefined || b.bbm === null || b.bbm === '' ? null : pilih(b.bbm, BBM)
  return {
    golongan: pilih(b.golongan, GOLONGAN),
    jenis: jenisKendaraan(b.jenis),
    merekTipe: teks(b.merekTipe, 0, 120),
    nopolDinas: nopolDinas(b.nopolDinas),
    nomorMesin: nomorMesin(b.nomorMesin),
    nomorRangka: nomorRangka(b.nomorRangka),
    tahun: bulat(b.tahun, 1950, 2100),
    cc: bulat(b.cc, 1, 20000),
    kondisi: pilih(b.kondisi, KONDISI_KENDARAAN),
    bbm,
    ...kodeNup(b.kodeBarang, b.nup),
    subsatker: subsatker(b.subsatker),
    luarSatker: bool(b.luarSatker),
    tanggalPajak: tanggal(b.tanggalPajak, 2000, 2100),
    tanggalStnk: tanggal(b.tanggalStnk, 2000, 2100),
    jadwalServis: tanggal(b.jadwalServis, 2000, 2100),
    catatan: teks(b.catatan, 0, 2000, { multiline: true }),
  }
}
export const FIELD_KENDARAAN = Object.freeze(['golongan', 'jenis', 'merekTipe', 'nopolDinas', 'nomorMesin', 'nomorRangka', 'tahun', 'cc',
  'kondisi', 'bbm', 'kodeBarang', 'nup', 'subsatker', 'luarSatker', 'tanggalPajak', 'tanggalStnk', 'jadwalServis', 'catatan'])
export const FIELD_PEMEGANG = Object.freeze(['pemegangPersonelId', 'pemegangTeks', 'pemegangJabatan'])

/** K10: personel (UUID) ATAU teks bebas, tidak keduanya; jabatan hanya bila ada pemegang. */
export function nilaiPemegang(b) {
  let personelId = null
  if (b.pemegangPersonelId !== undefined && b.pemegangPersonelId !== null && b.pemegangPersonelId !== '') {
    if (typeof b.pemegangPersonelId !== 'string' || !UUID_RE.test(b.pemegangPersonelId)) throw new HttpError(400, 'invalid_input')
    personelId = b.pemegangPersonelId.toLowerCase()
  }
  const t = teks(b.pemegangTeks, 0, 200)
  const jabatan = teks(b.pemegangJabatan, 0, 200)
  if (personelId && t) throw new HttpError(400, 'invalid_input')
  if (!personelId && !t && jabatan) throw new HttpError(400, 'invalid_input')
  return { personelId, teks: t, jabatan }
}

/** Personel pemegang baru: ada (400), Aktif dan belum terarsip (409). FOR SHARE, sesudah kunci kendaraan (T24). */
export async function cekPemegang(c, personelId) {
  if (!personelId) return
  const p = (await c.query('SELECT status, deleted_at IS NOT NULL AS terarsip FROM sdl_sumda_personel WHERE id=$1::uuid FOR SHARE', [personelId])).rows[0]
  if (!p) throw new HttpError(400, 'invalid_input')
  if (p.status !== 'Aktif' || p.terarsip) throw new HttpError(409, 'personel_tidak_aktif')
}
