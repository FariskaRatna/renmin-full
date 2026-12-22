import type { CSSProperties } from 'react'
import { Icon } from './Icon'
import type { Screen, SubDef, Unit } from './menu'

export default function PilihRuangKerja({
  unit,
  subList,
  navigate,
}: {
  unit: Unit
  subList: SubDef[]
  navigate: (next: Screen) => void
}) {
  return (
    <section
      className={`sdl-ren-chooser${subList.length > 2 ? ' sdl-ren-chooser--tiga' : ''}`}
      aria-label={`Pilih ruang kerja ${unit.title}`}
    >
      <div className="breadcrumb">
        <button onClick={() => navigate({ view: 'portal' })}>Portal</button>
        <Icon name="chevron" size={13} />
        <strong>{unit.title}</strong>
      </div>
      <div className="page-heading">
        <span className="eyebrow">{unit.title}</span>
        <h1>{unit.name}</h1>
        <p>Pilih ruang kerja yang ingin dibuka.</p>
      </div>
      <div className="sdl-ren-chooser__grid">
        {subList.map((g) => (
          <button
            type="button"
            key={g.id}
            className="unit-card"
            style={{ '--unit': unit.accent, '--unit-soft': unit.soft } as CSSProperties}
            onClick={() => navigate({ view: 'workspace', unit: unit.id, sub: g.id })}
          >
            <span className="unit-icon">
              <Icon name={g.icon} size={24} />
            </span>
            <strong>{g.title}</strong>
            <p>{g.description}</p>
            <span className="unit-footer">
              Buka {g.name}
              <Icon name="arrow" size={14} />
            </span>
          </button>
        ))}
      </div>
      <div className="sdl-ren-chooser__footer">
        <button type="button" className="sdl-ren-back" onClick={() => navigate({ view: 'portal' })}>
          <Icon name="back" size={15} /> Kembali ke Portal
        </button>
      </div>
    </section>
  )
}
