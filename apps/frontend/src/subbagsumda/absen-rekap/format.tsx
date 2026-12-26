import { BULAN } from './konstanta'

export const labelPeriode = (p: string) => `${BULAN[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}`

export const waktu = (iso: string) =>
  new Date(iso).toLocaleString('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

export const n = (v: number | null | undefined) => (v === null || v === undefined ? '–' : v.toLocaleString('id-ID'))

export const sel = (v: number | null | undefined) => (
  <td className={`is-num sdl-sumda__mono${v === 0 ? ' sdl-rekap__nol' : ''}`}>{n(v)}</td>
)

export const beda = (v: number | null) => (
  <td className={`is-num sdl-sumda__mono${v !== null && v < 0 ? ' sdl-rekap__kurang' : ''}`}>
    {v === null ? '–' : v > 0 ? `+${n(v)}` : n(v)}
  </td>
)

export const pct = (v: number | null) => (
  <td className="is-num sdl-sumda__mono">
    {v === null ? '–' : `${v.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`}
  </td>
)
