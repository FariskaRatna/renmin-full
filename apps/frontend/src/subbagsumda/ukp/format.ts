export const geserPeriode = (p: string, n: number) => {
  const y = Number(p.slice(0, 4)),
    h = p.slice(5, 7) === '07' ? 1 : 0,
    i = y * 2 + h + n
  return `${Math.floor(i / 2)}-${i % 2 ? '07' : '01'}-01`
}

export const angka = (n: number) => n.toLocaleString('id-ID')

export const tanda = (n: number | null) => (n === null ? '—' : n > 0 ? `+${angka(n)}` : n < 0 ? `−${angka(-n)}` : '0')
