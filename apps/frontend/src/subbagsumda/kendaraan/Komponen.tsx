import type { JenisJadwal, TahapPs, TahapServis, StatusK, Pemegang, Kendaraan } from './tipe'
import { JADWAL_LABEL } from './konstanta'

export const angka = (n: number) => n.toLocaleString('id-ID')

export const sisaTeks = (n: number | null) =>
  n === null ? '' : n < 0 ? `lewat ${-n} hari` : n === 0 ? 'hari ini' : `${n} hari lagi`

export function TahapKendaraan({ jenis, t }: { jenis: JenisJadwal; t: TahapPs | TahapServis | null }) {
  if (!t) return null
  const due = t === 'JATUH_TEMPO'
  return (
    <span className={`sdl-sumda__tahap ${due ? 'is-due' : t === 'H-30' ? 'is-h-30' : 'is-h-14'}`}>
      {JADWAL_LABEL[jenis]} {due ? 'jatuh tempo' : t}
    </span>
  )
}

export function StatusBadge({ s }: { s: StatusK }) {
  const kelas = s === 'Perbaikan' ? 'pemeliharaan' : s.split(' ')[0].toLowerCase()
  return <span className={`sdl-r5h31__aset is-${kelas}`}>{s}</span>
}

export function teksPemegang(
  p:
    | Pemegang
    | { personelId: string | null; nama: string | null; pangkatLabel: string; teks: string; terarsip?: boolean },
) {
  if (!p) return ''
  if (p.personelId)
    return `${p.pangkatLabel ? `${p.pangkatLabel} ` : ''}${p.nama ?? ''}${p.terarsip ? ' (terarsip)' : ''}`
  return p.teks
}

export const judulKendaraan = (k: Kendaraan) => `${k.jenis}${k.merekTipe ? ` ${k.merekTipe}` : ''}`
