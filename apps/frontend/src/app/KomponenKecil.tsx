import { useEffect, useState, type ReactNode } from 'react'
import { type IconName, Icon } from './Icon'

export function HeaderAvatar({ revision }: { revision: number }) {
  const [error, setError] = useState(false)
  useEffect(() => setError(false), [revision])
  return error ? (
    <Icon name="user" size={18} />
  ) : (
    <img
      className="header-self-avatar"
      src={`/api/v1/auth/profile/avatar?v=${revision}`}
      onError={() => setError(true)}
      alt=""
    />
  )
}

export function Brand({ compact = false }: { compact?: boolean }) {
  const [logoOK, setLogoOK] = useState(true)
  return (
    <div className={compact ? 'brand brand--compact' : 'brand'} aria-label="Siera Delta Lima">
      <span className="brand-symbol">
        {logoOK ? (
          <img src="/logo.png" alt="Logo Siera Delta Lima" onError={() => setLogoOK(false)} />
        ) : (
          <span className="sdl-logo-fallback">SDL</span>
        )}
      </span>
      <span className="brand-words">
        <strong>
          SIERA <em>DELTA LIMA</em>
        </strong>
        <small>BagRenmin Densus 88 AT Polri</small>
      </span>
    </div>
  )
}

export function EmptyState({
  title,
  description,
  icon = 'folder',
}: {
  title: string
  description: string
  icon?: IconName
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon name={icon} size={24} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      <span className="pill neutral">
        <Icon name="lock" size={12} /> Dalam persiapan
      </span>
    </div>
  )
}

export function Metric({
  name,
  icon,
  value = '—',
  hint = 'Belum ada data',
}: {
  name: string
  icon: IconName
  value?: string
  hint?: string
}) {
  return (
    <div className="metric-card">
      <div className="metric-top">
        <span>{name}</span>
        <span className="metric-icon">
          <Icon name={icon} size={19} />
        </span>
      </div>
      <div className="metric-value">{value}</div>
      <div className="metric-hint">{hint}</div>
    </div>
  )
}

export function Label({
  children,
  tone = 'neutral',
}: {
  children: ReactNode
  tone?: 'neutral' | 'amber' | 'green' | 'blue'
}) {
  return <span className={`pill ${tone}`}>{children}</span>
}
