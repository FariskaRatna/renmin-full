export function datetime(raw: string | null) {
  if (!raw) return '—'
  const date = new Date(raw)
  return Number.isFinite(date.getTime())
    ? date.toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—'
}

export function dateOnly(raw: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw
  const date = new Date(`${raw}T00:00:00Z`)
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString('id-ID', { timeZone: 'UTC', day: '2-digit', month: 'long', year: 'numeric' })
    : raw
}

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function eventLabel(value: string) {
  const names: Record<string, string> = {
    issued: 'Diterbitkan',
    accepted: 'Diterima',
    completed: 'Diselesaikan',
    approved: 'Hasil Disetujui',
    revision_requested: 'Perlu Tindak Lanjut',
    forwarded: 'Diteruskan',
  }
  return names[value] ?? 'Pembaruan'
}
