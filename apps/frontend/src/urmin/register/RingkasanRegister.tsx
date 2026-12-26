import type { DefinisiRegister, Entry } from './tipe'
import { Icon } from './Ikon'

export function RingkasanRegister({
  def,
  loading,
  records,
  flagged,
}: {
  def: DefinisiRegister
  loading: boolean
  records: Entry[]
  flagged: number
}) {
  return (
    <section className="sumda-overview" aria-label="Ringkasan data">
      <div className="sumda-overview-mark">
        <Icon name={def.icon} size={24} />
      </div>
      <div className="sumda-overview-title">
        <span className="sumda-eyebrow">REGISTER / URMIN</span>
        <h2>{def.title}</h2>
      </div>
      <div className="sumda-overview-stats">
        <div className="sumda-stat">
          <span>Data ditampilkan</span>
          <strong>{loading ? '–' : records.length}</strong>
        </div>
        <div className="sumda-stat">
          <span>Klasifikasi penting</span>
          <strong>{loading ? '–' : flagged}</strong>
        </div>
      </div>
    </section>
  )
}
