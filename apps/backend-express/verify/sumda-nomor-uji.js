import { createHash } from 'node:crypto'

export const awalanUji = (rilis) => `9927${rilis}`
const angka = (label, digit) =>
  String(
    BigInt(`0x${createHash('sha256').update(String(label).toLowerCase()).digest('hex').slice(0, 16)}`) %
      10n ** BigInt(digit),
  ).padStart(digit, '0')
export const nrpUji = (awalan, label) => awalan + angka(label, 8)
export const nipUji = (awalan, label) => awalan + angka(`nip:${label}`, 12)
/** Potongan WHERE pembersihan: personel ber-NRP ATAU ber-NIP dengan awalan (tanpa parameter; awalan hanya angka). */
export const sqlNomorUji = (awalan, alias = '') => {
  if (!/^\d+$/.test(awalan)) throw new Error('awalan uji harus angka')
  const a = alias ? `${alias}.` : ''
  return `(${a}nrp LIKE '${awalan}%' OR ${a}nip LIKE '${awalan}%')`
}
