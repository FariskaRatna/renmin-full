import type { ReactNode } from 'react'
import type { Status, Ringkasan, NavPengadaan } from './tipe'
import { rupiahRingkas } from './format'

export function StatusPaket({ s }: { s: Status }) {
  return <span className={`sdl-r5h36__status is-${s.toLowerCase()}`}>{s}</span>
}

export function Fisik({ n }: { n: number }) {
  return (
    <span className="sdl-r5h36__fisik" role="img" aria-label={`Progres ${n}%`}>
      <span>
        <i style={{ width: `${n}%` }} />
      </span>
      <b>{n}%</b>
    </span>
  )
}

export function Batang({
  label,
  n,
  max,
  sub,
  onClick,
}: {
  label: string
  n: number
  max: number
  sub?: ReactNode
  onClick?: () => void
}) {
  return (
    <tr
      className={onClick ? 'is-click' : ''}
      onClick={onClick}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          onClick()
        }
      }}
    >
      <th scope="row">
        {label}
        {sub && <span className="sdl-r5h36__nilai">{sub}</span>}
      </th>
      <td>
        <span className="sdl-sumda__bar" style={{ width: `${(n / Math.max(1, max)) * 100}%` }} />
      </td>
      <td className="is-num sdl-sumda__mono">{n}</td>
    </tr>
  )
}

export function Ringkas4({ r, onNavigate }: { r: Ringkasan; onNavigate: NavPengadaan }) {
  return (
    <dl className="sdl-sumda__summary" aria-label="Ringkasan pengadaan">
      <div>
        <dt>Total pengadaan</dt>
        <dd>{r.total.paket}</dd>
        <small>{rupiahRingkas(r.total.nilai)} nilai paket</small>
      </div>
      <div>
        <dt>Sedang berjalan</dt>
        <dd>{r.aktif}</dd>
        <small>Termasuk tahap persiapan</small>
      </div>
      <div className={r.perluPerhatian ? 'is-attention' : ''}>
        <dt>Perlu perhatian</dt>
        <dd>{r.perluPerhatian}</dd>
        <small>
          <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('paket', { tab: 'perhatian' })}>
            Tertunda / lewat target
          </button>
        </small>
      </div>
      <div>
        <dt>Selesai</dt>
        <dd>{r.selesai.jumlah}</dd>
        <small>{r.selesai.persen}% dari seluruh paket</small>
      </div>
    </dl>
  )
}

export function PilihPdf({ label, onPilih }: { label: string; onPilih: (f: File) => void }) {
  return (
    <label className="btn" style={{ cursor: 'pointer' }}>
      {label}
      <input
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) onPilih(f)
        }}
      />
    </label>
  )
}

export function Field({
  label,
  wajib,
  wide,
  children,
  hint,
}: {
  label: string
  wajib?: boolean
  wide?: boolean
  children: ReactNode
  hint?: ReactNode
}) {
  return (
    <label className={wide ? 'sdl-sumda__wide' : undefined}>
      <span>
        {label}
        {wajib && <b aria-hidden="true"> *</b>}
      </span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  )
}
