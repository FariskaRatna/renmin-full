import type { Item } from './tipe'

export function angka(s: string | null | undefined) {
  if (s === null || s === undefined || s === '') return '—'
  try {
    return BigInt(s).toLocaleString('id-ID')
  } catch {
    return '—'
  }
}

export const rp = (s: string | null | undefined) => (s === null || s === undefined || s === '' ? '—' : `Rp ${angka(s)}`)

export const digit = (s: string) => s.replace(/\D/g, '').replace(/^0+(?=\d)/, '')

export const jumlah = (xs: string[]) => xs.reduce((a, x) => a + BigInt(x || '0'), 0n)

export const negatif = (s: string) => s.startsWith('-')

export const persen = (s: string | null) =>
  s === null ? '—' : `${Number(s).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`

export const bulanIni = () =>
  Number(new Intl.DateTimeFormat('en-CA', { month: 'numeric', timeZone: 'Asia/Jakarta' }).format(new Date()))

export function isiAwal(it: Item | null) {
  return {
    kategori: it?.kategori ?? '',
    uraian: it?.uraian ?? '',
    noKontrak: it?.noKontrak ?? '',
    volume: it?.volume ?? '',
    satuan: it?.satuan ?? '',
    pagu: it?.pagu ?? '',
    nilaiKontrak: it?.nilaiKontrak ?? '',
    catatan: it?.catatan ?? '',
    urut: it ? String(it.urut) : '',
  }
}

export const bulanAwal = (it: Item | null) =>
  (it?.bulan ?? Array.from({ length: 12 }, (_, i) => ({ bulan: i + 1, rencana: '0', realisasi: '0' }))).map((b) => ({
    rencana: b.rencana === '0' ? '' : b.rencana,
    realisasi: b.realisasi === '0' ? '' : b.realisasi,
  }))
