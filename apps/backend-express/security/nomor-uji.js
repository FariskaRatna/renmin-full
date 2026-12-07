import { createHash } from 'node:crypto'

/**
 * R5H37 (K4, R9; pemilik 2026-12-06): nomor personel uji = ANGKA sintetis yang mustahil untuk NRP asli.
 * Awalan `9927<rilis>`: tahun 99, bulan 27 (NRP = YYMM + urut). Pembersihan data uji tetap lewat awalan,
 * di kolom NRP dan NIP. Label diubah ke huruf kecil supaya label beda huruf menghasilkan nomor yang sama
 * (uji "NRP ganda").
 */
export const awalanUji = (rilis) => `9927${rilis}`
const angka = (label, digit) => String(BigInt(`0x${createHash('sha256').update(String(label).toLowerCase()).digest('hex').slice(0, 16)}`) % (10n ** BigInt(digit))).padStart(digit, '0')
/** NRP uji: awalan (6) + 8 digit = 14 digit (lolos format NRP baru 8–18 angka). */
export const nrpUji = (awalan, label) => awalan + angka(label, 8)
/** NIP uji: awalan (6) + 12 digit = 18 digit. */
export const nipUji = (awalan, label) => awalan + angka(`nip:${label}`, 12)
/** Potongan WHERE pembersihan: personel ber-NRP ATAU ber-NIP dengan awalan (tanpa parameter; awalan hanya angka). */
export const sqlNomorUji = (awalan, alias = '') => {
  if (!/^\d+$/.test(awalan)) throw new Error('awalan uji harus angka')
  const a = alias ? `${alias}.` : ''
  return `(${a}nrp LIKE '${awalan}%' OR ${a}nip LIKE '${awalan}%')`
}
