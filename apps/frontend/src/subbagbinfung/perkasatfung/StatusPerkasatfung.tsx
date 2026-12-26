import type { Status } from './tipe'

export function StatusPerkasatfung({ s, label }: { s: Status; label?: string }) {
  return (
    <span className={`sdl-r5h38__status is-${s}`}>
      {label || { konsep: 'Konsep', proses: 'Dalam Proses', sah: 'Sah' }[s]}
    </span>
  )
}
