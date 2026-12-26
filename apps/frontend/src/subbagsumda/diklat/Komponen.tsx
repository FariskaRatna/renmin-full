import type { StatusK, Tahap } from './tipe'

export function Badge({ status }: { status: StatusK }) {
  return <span className={`sdl-diklat__status is-${status.toLowerCase()}`}>{status}</span>
}

export function TahapBadge({ tahap }: { tahap: Tahap | null }) {
  if (!tahap) return null
  return (
    <span
      className={`sdl-sumda__tahap ${tahap === 'KEDALUWARSA' ? 'is-due' : tahap === 'H-30' ? 'is-h-7' : 'is-h-30'}`}
    >
      {tahap === 'KEDALUWARSA' ? 'Kedaluwarsa' : tahap}
    </span>
  )
}

export function sisaTeks(n: number | null) {
  return n === null ? '' : n > 0 ? `${n} hari lagi` : n === 0 ? 'Hari ini' : `Lewat ${-n} hari`
}
