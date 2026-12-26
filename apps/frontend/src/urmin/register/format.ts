import type { Entry, Kind, Draft } from './tipe'

export function outgoingStatus(item: Entry) {
  return item.workflowStatus || 'draft'
}

export const validFileName = (name: string) => /\.(pdf|jpe?g|png)$/i.test(name)

function agendaCode(now = new Date()): string {
  const p = (n: number, w = 2) => String(n).padStart(w, '0')
  return (
    `AGD-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}` +
    `-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`
  )
}

function suratKeluarCode(now = new Date()): string {
  const p = (n: number, w = 2) => String(n).padStart(w, '0')
  const rnd = Array.from(crypto.getRandomValues(new Uint8Array(2)), (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
  return (
    `SK-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}` +
    `-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}-${rnd}`
  )
}

export function kodeArsipTampil(p: Entry): string {
  if (p.kind === 'surat_keluar') return p.fields.nomorSurat || p.code
  if (p.fields.sumber === 'disposisi')
    return p.fields.letterNumber ? `Disp. ${p.fields.letterNumber}` : p.code.replace(/-[0-9A-F]{32}$/, '')
  return p.code
}

export function nomorUrut(nomorSurat?: string): string {
  const m = (nomorSurat || '').match(/-(\d+)\/(?:XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I)\//)
  return m ? m[1] : ''
}

export const blank = (kind: Kind): Draft => ({
  kind,
  code: kind === 'agenda' ? agendaCode() : kind === 'surat_keluar' ? suratKeluarCode() : '',
  title: '',
  classification: 'biasa',
  fields: kind === 'surat_keluar' ? { statusAdministrasi: 'Draft' } : {},
  version: 0,
})

export const readableDate = (iso: string) => {
  const date = new Date(iso)
  return Number.isNaN(date.getTime())
    ? '-'
    : date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x.charAt(0).toLocaleUpperCase('id-ID'))
    .join('') || '–'

export const clip = (s: string) => [...s].slice(0, 200).join('')
