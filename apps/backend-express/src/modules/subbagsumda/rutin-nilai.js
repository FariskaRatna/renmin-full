import { HttpError, teks } from './umum.js'

/**
 * R5H50: nilai, validasi, dan rumus Belanja Rutin Pengadaan (RPD per item per tahun anggaran).
 * Fungsi murni + potongan SQL; tidak ada I/O. Dipakai router (pengadaan-rutin.js) dan impor (rutin-impor.js).
 * Rumus K6 (pemilik 2026-12-10): Total RPD = jumlah rencana Jan–Des; sisa pagu = pagu − Total RPD. Dihitung di SQL.
 */

export const P = Object.freeze({ read: 'subbagsumda.pengadaan.read', manage: 'subbagsumda.pengadaan.manage' })
export const SUBJEK = 'subbagsumda.pengadaan.rutin'

/** K4: lima kategori, mengikuti judul tabel I Excel RPD. Urutan objek = urutan tampil. */
export const KATEGORI_RUTIN = Object.freeze({
  PEMELIHARAAN: 'Pemeliharaan', SEWA: 'Sewa', ATK: 'ATK', KONSUMSI_TAHANAN: 'Konsumsi/Perawatan Tahanan', BAHAN: 'Bahan',
})
export const MAKS_ITEM = 500
export const TAHUN_MIN = 2000
export const TAHUN_MAKS = 2100
export const BULAN = Object.freeze(['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGS', 'SEP', 'OKT', 'NOV', 'DES'])

const RUPIAH_RE = /^\d{1,15}$/
const VOLUME_RE = /^\d{1,11}(\.\d{1,3})?$/
const SATUAN_RE = /^[\p{L}\p{N} ./²³-]{0,20}$/u

/** Rupiah dari JSON: string digit (atau bilangan bulat aman) 0 ≤ n < 10^15 -> string tanpa nol di depan. */
export function rupiah(v) {
  const s = typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? String(v) : v
  if (typeof s !== 'string' || !RUPIAH_RE.test(s)) throw new HttpError(400, 'invalid_input')
  return s.replace(/^0+(?=\d)/, '')
}

/** Rupiah opsional: null/'' -> null. */
export const rupiahOpsional = (v) => (v === null || v === undefined || v === '' ? null : rupiah(v))

/** Volume dari JSON: string desimal (≤ 3 angka di belakang titik) atau angka; null/'' -> null. */
export function volume(v) {
  if (v === null || v === undefined || v === '') return null
  const s = typeof v === 'number' && Number.isFinite(v) && v >= 0 ? String(v) : v
  if (typeof s !== 'string' || !VOLUME_RE.test(s)) throw new HttpError(400, 'invalid_input')
  return s.replace(/^0+(?=\d)/, '')
}

/** Satuan: teks pendek (huruf, angka, spasi, titik, garis miring, ²/³), disimpan huruf besar. */
export function satuan(v) {
  const t = teks(v, 0, 20).toUpperCase()
  if (!SATUAN_RE.test(t)) throw new HttpError(400, 'invalid_input')
  return t
}

/**
 * Uraian: spasi Unicode (NBSP dst.) -> spasi biasa, spasi ganda -> satu, lalu teks() (kendali/bidi/surrogate ditolak).
 * Hasilnya memenuhi CHECK 093 (btrim, tanpa \s{2}); pencocokan impor memakai uraian_norm = lower(uraian) di SQL.
 */
export function rapikanUraian(v) {
  if (typeof v !== 'string') throw new HttpError(400, 'invalid_input')
  return teks(v.replace(/\p{Zs}/gu, ' ').replace(/ {2,}/g, ' '), 3, 300)
}

export function tahun(v) {
  const n = typeof v === 'string' && /^\d{4}$/.test(v) ? Number(v) : v
  if (!Number.isSafeInteger(n) || n < TAHUN_MIN || n > TAHUN_MAKS) throw new HttpError(400, 'invalid_input')
  return n
}

export function urut(v) {
  if (!Number.isSafeInteger(v) || v < 1 || v > 9999) throw new HttpError(400, 'invalid_input')
  return v
}

export function kategori(v) {
  if (typeof v !== 'string' || !Object.hasOwn(KATEGORI_RUTIN, v)) throw new HttpError(400, 'invalid_input')
  return v
}

export function versi(v) {
  if (!Number.isSafeInteger(v) || v < 1) throw new HttpError(400, 'invalid_input')
  return v
}

/** Isian K3 untuk POST (tahun wajib) dan PATCH (tahun tidak boleh diubah, K-R6). */
export const FIELD_ITEM = ['kategori', 'uraian', 'noKontrak', 'volume', 'satuan', 'pagu', 'nilaiKontrak', 'catatan', 'urut']
export function nilaiItem(b) {
  return {
    kategori: kategori(b.kategori),
    uraian: rapikanUraian(b.uraian),
    noKontrak: teks(b.noKontrak, 0, 100),
    volume: volume(b.volume),
    satuan: satuan(b.satuan),
    pagu: rupiah(b.pagu),
    nilaiKontrak: rupiahOpsional(b.nilaiKontrak),
    catatan: teks(b.catatan, 0, 1000, { multiline: true }),
    urut: b.urut === undefined || b.urut === null ? null : urut(b.urut),
  }
}

/** Isi PUT /:id/bulan: tepat 12 entri, bulan 1–12 unik, rencana/realisasi rupiah. Hasil berurut bulan. */
export function nilaiBulan(list) {
  if (!Array.isArray(list) || list.length !== 12) throw new HttpError(400, 'invalid_input')
  const out = new Array(12)
  for (const e of list) {
    if (!e || typeof e !== 'object' || Array.isArray(e)) throw new HttpError(400, 'invalid_input')
    for (const k of Object.keys(e)) if (!['bulan', 'rencana', 'realisasi'].includes(k)) throw new HttpError(400, 'invalid_body')
    const m = e.bulan
    if (!Number.isSafeInteger(m) || m < 1 || m > 12 || out[m - 1]) throw new HttpError(400, 'invalid_input')
    out[m - 1] = { bulan: m, rencana: rupiah(e.rencana), realisasi: rupiah(e.realisasi) }
  }
  return out
}

/* ------------------------------------------------------------------ impor: tafsir sel Excel (fungsi murni) */

/**
 * K11: volume dari sel teks seperti "18.540 M2", "2.191 PUCUK", "1.0 TAHUN", "1.000 ORG", "2,5 OH".
 * Titik diikuti tepat tiga angka (berulang) = pemisah ribuan; selain itu titik/koma = desimal. Sisa teks = satuan.
 * Sel numerik (Excel menyimpan angka) dipakai apa adanya tanpa satuan. Kosong -> {volume:null, satuan:''}.
 * Hasil `{volume, satuan}` atau `{galat}`.
 */
export function tafsirVolume(sel) {
  if (!sel || sel.v === '') return { volume: null, satuan: '' }
  const raw = sel.v.replace(/\p{Zs}/gu, ' ').trim()
  if (sel.num) {
    const n = Number(raw)
    if (!Number.isFinite(n) || n < 0 || n >= 1e11) return { galat: 'volume_tidak_sah' }
    const s = String(Math.round(n * 1000) / 1000)
    return /e/i.test(s) ? { galat: 'volume_tidak_sah' } : { volume: s, satuan: '' }
  }
  // Angka dan satuan dipisah spasi ("18.540 M2"); "1e5" atau "12ORG" ditolak, bukan ditafsir diam-diam.
  const m = /^(\d[\d.,]*)(?:\s+(.*))?$/u.exec(raw)
  if (!m) return { galat: 'volume_tidak_sah' }
  let angka = m[1]
  if (/^\d{1,3}(\.\d{3})+$/.test(angka)) angka = angka.replace(/\./g, '')
  else if (/^\d+,\d{1,3}$/.test(angka)) angka = angka.replace(',', '.')
  else if (!/^\d+(\.\d{1,3})?$/.test(angka)) return { galat: 'volume_tidak_sah' }
  const v = angka.replace(/^0+(?=\d)/, '').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')
  if (!VOLUME_RE.test(v)) return { galat: 'volume_tidak_sah' }
  const sat = (m[2] ?? '').replace(/ {2,}/g, ' ').toUpperCase()
  if (!SATUAN_RE.test(sat)) return { galat: 'satuan_tidak_sah' }
  return { volume: v, satuan: sat }
}

/**
 * Rupiah dari sel Excel. Numerik: harus bulat (toleransi 1e-6 untuk sisa pecahan float). Teks: "150.000.000" atau digit.
 * Kosong/"-" -> null (pemanggil menentukan artinya). Hasil string digit, atau {galat}.
 */
export function rupiahSel(sel) {
  if (!sel || sel.v === '' || /^[-–]$/.test(sel.v)) return null
  if (sel.galat) return { galat: 'nilai_tidak_sah' }
  if (sel.num) {
    const n = Number(sel.v)
    const b = Math.round(n)
    if (!Number.isFinite(n) || Math.abs(n - b) > 1e-6 || !Number.isSafeInteger(b) || b < 0 || b >= 1e15) return { galat: 'nilai_tidak_sah' }
    return String(b)
  }
  const t = sel.v.replace(/\p{Zs}/gu, '').replace(/^Rp\.?/i, '')
  if (/^\d{1,3}(\.\d{3})+$/.test(t) || /^\d{1,15}$/.test(t)) {
    const s = t.replace(/\./g, '').replace(/^0+(?=\d)/, '')
    return s.length <= 15 ? s : { galat: 'nilai_tidak_sah' }
  }
  return { galat: 'nilai_tidak_sah' }
}

/**
 * K10: tebakan kategori dari kata kunci uraian (kata utuh, berurutan). TAHANAN/MAKAN diperiksa sebelum PERAWATAN, sehingga
 * "PENGADAAN PERAWATAN TAHANAN" -> KONSUMSI_TAHANAN. Tidak cocok -> null (wajib dikoreksi di pratinjau).
 */
const ATURAN_KATEGORI = [
  [/\bSEWA\b/, 'SEWA'],
  [/\bATK\b/, 'ATK'],
  [/\b(MAKAN|MAKANAN|KONSUMSI|TAHANAN)\b/, 'KONSUMSI_TAHANAN'],
  [/\b(PEMELIHARAAN|PERAWATAN)\b/, 'PEMELIHARAAN'],
  [/\bBAHAN\b/, 'BAHAN'],
]
export function tebakKategori(uraian) {
  const u = String(uraian ?? '').toUpperCase()
  for (const [re, k] of ATURAN_KATEGORI) if (re.test(u)) return k
  return null
}

/* ------------------------------------------------------------------ SQL */

/**
 * Kolom item + rumus K6. Satu sumber untuk daftar, detail, dan ekspor. Bulan diagregasi di LATERAL (selalu 12 baris
 * per item, invarian 093); rupiah dikirim sebagai teks (pg mengembalikan numeric sebagai string, T14).
 */
export const KOLOM_ITEM = `i.id::text,i.tahun,i.urut,i.kategori,i.uraian,i.no_kontrak,trim_scale(i.volume)::text AS volume,i.satuan,
  i.pagu::text AS pagu,i.nilai_kontrak::text AS nilai_kontrak,i.catatan,i.filename,i.size_bytes,i.berkas_at,bu.display_name AS berkas_name,
  i.version,i.created_at,i.updated_at,cu.display_name AS created_name,uu.display_name AS updated_name,
  b.rencana,b.realisasi,b.total_rpd::text AS total_rpd,b.total_realisasi::text AS total_realisasi,
  (i.pagu - b.total_rpd)::text AS sisa_pagu,(b.total_rpd > i.pagu) AS melebihi,
  CASE WHEN i.pagu > 0 THEN round(100 * b.total_realisasi / i.pagu, 2)::text END AS penyerapan`
export const DARI_ITEM = `FROM sdl_sumda_rutin_item i
  LEFT JOIN LATERAL (SELECT array_agg(x.rencana::text ORDER BY x.bulan) AS rencana, array_agg(x.realisasi::text ORDER BY x.bulan) AS realisasi,
                            coalesce(sum(x.rencana),0) AS total_rpd, coalesce(sum(x.realisasi),0) AS total_realisasi
                       FROM sdl_sumda_rutin_bulan x WHERE x.item_id=i.id) b ON TRUE
  LEFT JOIN sdl_users cu ON cu.id=i.created_by
  LEFT JOIN sdl_users uu ON uu.id=i.updated_by
  LEFT JOIN sdl_users bu ON bu.id=i.berkas_by`
export const URUT_ITEM = 'ORDER BY i.urut, i.uraian_norm, i.id'

export function mapItem(r) {
  const rencana = r.rencana ?? []
  const realisasi = r.realisasi ?? []
  return {
    id: r.id, tahun: r.tahun, urut: r.urut, kategori: r.kategori, kategoriLabel: KATEGORI_RUTIN[r.kategori],
    uraian: r.uraian, noKontrak: r.no_kontrak, volume: r.volume, satuan: r.satuan, pagu: r.pagu, nilaiKontrak: r.nilai_kontrak,
    catatan: r.catatan,
    bulan: BULAN.map((_, i) => ({ bulan: i + 1, rencana: rencana[i] ?? '0', realisasi: realisasi[i] ?? '0' })),
    totalRpd: r.total_rpd, totalRealisasi: r.total_realisasi, sisaPagu: r.sisa_pagu, melebihiPagu: r.melebihi === true,
    penyerapan: r.penyerapan ?? null,
    kontrak: r.filename ? { filename: r.filename, size: r.size_bytes, uploadedAt: r.berkas_at, uploadedByName: r.berkas_name ?? '' } : null,
    version: r.version, createdAt: r.created_at, createdByName: r.created_name ?? '', updatedAt: r.updated_at, updatedByName: r.updated_name ?? '',
  }
}

/**
 * Subtotal per kolom untuk sekumpulan item (`where`/`args` sama dengan daftar), seluruhnya di SQL.
 * Hasil: {jumlah, pagu, nilaiKontrak, bulan[12], totalRpd, totalRealisasi, sisaPagu, penyerapan, melebihiPagu}.
 */
export const subtotalSql = (where) => `WITH it AS (SELECT i.id,i.pagu,i.nilai_kontrak FROM sdl_sumda_rutin_item i WHERE ${where}),
  bt AS (SELECT x.item_id, sum(x.rencana) AS r FROM sdl_sumda_rutin_bulan x JOIN it ON it.id=x.item_id GROUP BY x.item_id),
  bl AS (SELECT x.bulan, sum(x.rencana) AS r, sum(x.realisasi) AS z FROM sdl_sumda_rutin_bulan x JOIN it ON it.id=x.item_id GROUP BY x.bulan),
  s AS (SELECT (SELECT count(*) FROM it)::int AS jumlah, (SELECT coalesce(sum(pagu),0) FROM it) AS pagu,
               (SELECT coalesce(sum(nilai_kontrak),0) FROM it) AS nilai_kontrak,
               (SELECT coalesce(sum(r),0) FROM bl) AS total_rpd, (SELECT coalesce(sum(z),0) FROM bl) AS total_realisasi,
               (SELECT count(*) FROM it LEFT JOIN bt ON bt.item_id=it.id WHERE coalesce(bt.r,0) > it.pagu)::int AS melebihi)
  SELECT s.jumlah, s.pagu::text AS pagu, s.nilai_kontrak::text AS nilai_kontrak, s.total_rpd::text AS total_rpd,
         s.total_realisasi::text AS total_realisasi, (s.pagu - s.total_rpd)::text AS sisa_pagu, s.melebihi,
         CASE WHEN s.pagu > 0 THEN round(100 * s.total_realisasi / s.pagu, 2)::text END AS penyerapan,
         (SELECT array_agg(coalesce(bl.r,0)::text ORDER BY g) FROM generate_series(1,12) g LEFT JOIN bl ON bl.bulan=g) AS rencana,
         (SELECT array_agg(coalesce(bl.z,0)::text ORDER BY g) FROM generate_series(1,12) g LEFT JOIN bl ON bl.bulan=g) AS realisasi
    FROM s`

export function mapSubtotal(r) {
  return {
    jumlah: r.jumlah, pagu: r.pagu, nilaiKontrak: r.nilai_kontrak, totalRpd: r.total_rpd, totalRealisasi: r.total_realisasi,
    sisaPagu: r.sisa_pagu, penyerapan: r.penyerapan ?? null, melebihiPagu: r.melebihi,
    bulan: BULAN.map((_, i) => ({ bulan: i + 1, rencana: r.rencana[i], realisasi: r.realisasi[i] })),
  }
}
