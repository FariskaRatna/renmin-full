import type { Tahap, StatusAset, Aset } from './tipe'

export function TahapBadge({ t }: { t: Tahap | null }) {
  if (!t) return null
  return (
    <span className={`sdl-sumda__tahap ${t === 'JATUH_TEMPO' ? 'is-due' : 'is-h-7'}`}>
      {t === 'JATUH_TEMPO' ? 'Jatuh tempo' : 'H-14'}
    </span>
  )
}

export function StatusAsetBadge({ s }: { s: StatusAset }) {
  return <span className={`sdl-r5h31__aset is-${s.split(' ')[0].toLowerCase()}`}>{s}</span>
}

export const pjTeks = (a: Aset) =>
  a.penanggungJawab.id
    ? `${a.penanggungJawab.nama}${a.penanggungJawab.terarsip ? ' (terarsip)' : ''}`
    : a.penanggungJawab.teks || '—'
