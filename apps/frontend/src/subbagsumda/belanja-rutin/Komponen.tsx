import type { ReactNode } from 'react'
import { negatif, angka } from './format'

export function Sisa({ s }: { s: string }) {
  return negatif(s) ? (
    <span className="sdl-r5h50__lebih">
      {angka(s)}
      <small>melebihi pagu</small>
    </span>
  ) : (
    <>{angka(s)}</>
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
