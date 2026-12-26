import { labelNomor, tgl } from '../SumdaBersama'
import type { Tahap, Status, Personel } from './tipe'

export function sisaTeks(n: number | null) {
  if (n === null) return ''
  return n > 0 ? `${n} hari lagi` : n === 0 ? 'Hari ini' : `Lewat ${-n} hari`
}

export function TahapBadge({ tahap }: { tahap: Tahap | null }) {
  if (!tahap) return null
  return (
    <span className={`sdl-sumda__tahap is-${tahap === 'JATUH_TEMPO' ? 'due' : tahap.toLowerCase()}`}>
      {tahap === 'JATUH_TEMPO' ? 'Jatuh tempo' : tahap}
    </span>
  )
}

export function StatusBadge({ status }: { status: Status }) {
  return <span className={`sdl-sumda__status is-${status.toLowerCase().replace(/\s+/g, '-')}`}>{status}</span>
}

export function NamaSel({ p }: { p: Personel }) {
  return (
    <div className="sdl-sumda__who">
      <strong>{p.nama}</strong>
      <span className="sdl-sumda__mono">{labelNomor(p)}</span>
    </div>
  )
}

export const isi = (v: string | null | undefined) => (v ? v : '—')

export const tglIsi = (v: string | null | undefined) => (v ? <span className="sdl-sumda__mono">{tgl(v)}</span> : '—')
