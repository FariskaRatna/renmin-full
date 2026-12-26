export const angka = (n: number) => n.toLocaleString('id-ID')

const RUPIAH = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })

export const rupiah = (n: number) => RUPIAH.format(n)

export const tambahTahun = (d: string, n: number) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) ? `${Number(d.slice(0, 4)) + n}${d.slice(4)}` : ''

export function bacaGaji(s: string): number | null {
  const t = s.replace(/^\s*Rp\.?\s*/i, '').replace(/[.\s]/g, '')
  if (!/^\d{1,10}$/.test(t)) return null
  const n = Number(t)
  return n >= 1 && n <= 1_000_000_000 ? n : null
}

export function sisa(n: number | null) {
  if (n === null) return '—'
  if (n === 0) return 'hari ini'
  return n > 0 ? `${angka(n)} hari lagi` : `lewat ${angka(-n)} hari`
}
