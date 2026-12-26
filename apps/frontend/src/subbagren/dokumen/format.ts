import type { Tahap, Katalog } from '../DokumenTahap'
import type { Doc } from './tipe'

export const ukuran = (n: number) =>
  n >= 1048576
    ? `${(n / 1048576).toLocaleString('id-ID', { maximumFractionDigits: 1 })} MB`
    : `${Math.max(1, Math.round(n / 1024))} KB`

export function buildChains(docs: Doc[]): Map<string, Doc[]> {
  const byId = new Map(docs.map((d) => [d.id, d]))
  const rootOf = (d: Doc) => {
    let cur = d
    const seen = new Set<string>()
    while (cur.penggantiDari && byId.has(cur.penggantiDari) && !seen.has(cur.id)) {
      seen.add(cur.id)
      cur = byId.get(cur.penggantiDari)!
    }
    return cur.id
  }
  const chains = new Map<string, Doc[]>()
  for (const d of docs) {
    const r = rootOf(d)
    chains.set(r, [...(chains.get(r) ?? []), d])
  }
  for (const list of chains.values()) list.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  return chains
}

export const tgl = (d: string | null) =>
  d ? new Date(`${d}T12:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : ''

export function orderedIsian(t: Tahap, katalog: Katalog | null): [string, string][] {
  const order = katalog?.pekerjaan[t.pekerjaan]?.fields.map((f) => f.key) ?? []
  const rank = (k: string) => {
    const i = order.indexOf(k)
    return i < 0 ? order.length : i
  }
  return Object.entries(t.isian).sort((a, b) => rank(a[0]) - rank(b[0]))
}
