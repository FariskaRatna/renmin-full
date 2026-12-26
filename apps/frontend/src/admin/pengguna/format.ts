import type { User, Draft, Unit } from './tipe'

export function draftOf(u: User): Draft {
  return {
    email: u.email,
    displayName: u.displayName,
    active: u.active,
    version: u.version,
    primaryUnit: u.primaryUnit,
    grants: u.grants.map((g) => ({ ...g })),
  }
}

export function localDateTime(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? ''
    : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((x) => x.charAt(0).toUpperCase())
      .join('') || 'U'
  )
}

export function humanUnit(unitKey: string, units: Unit[]) {
  return units.find((u) => u.key === unitKey)?.name || unitKey || '—'
}
