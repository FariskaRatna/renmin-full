export function dateLabel(value: string) {
  const d = new Date(value)
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' })
}

export function deadline(value: string | null) {
  if (!value) return 'Tanpa tenggat'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const d = new Date(value + 'T00:00:00Z')
  return Number.isNaN(d.getTime())
    ? value
    : d.toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' })
}
