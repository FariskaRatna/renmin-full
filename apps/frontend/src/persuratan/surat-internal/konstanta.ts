import type { UnitKey, Status, Berkas } from './tipe'

export const UNITS: UnitKey[] = ['urmin', 'subbagren', 'subbagsumda', 'subbagbinfung']

export const UNIT_LABEL: Record<UnitKey, string> = {
  urmin: 'Urmin',
  subbagren: 'Subbagren',
  subbagsumda: 'Subbagsumda',
  subbagbinfung: 'Subbagbinfung',
}

export const KEPADA_UNIT: Record<UnitKey, string> = UNIT_LABEL

export const KEPADA_INTERNAL: { label: string; units: UnitKey[] }[] = [
  ...UNITS.map((u) => ({ label: KEPADA_UNIT[u], units: [u] })),
  { label: 'Seluruh Subbag', units: ['subbagren', 'subbagsumda', 'subbagbinfung'] },
]

export const STATUS: Record<Status, { label: string; cls: string }> = {
  draft: { label: 'Draf', cls: 'is-draft' },
  diajukan: { label: 'Menunggu persetujuan', cls: 'is-draft' },
  ditolak: { label: 'Dikembalikan', cls: 'is-ditolak' },
  disetujui: { label: 'Disetujui · siap dikirim', cls: 'is-disetujui' },
  dikirim: { label: 'Dikirim', cls: 'is-disetujui' },
}

export const PERAN: Record<Berkas['peran'], string> = {
  naskah: 'Naskah',
  naskah_ttd: 'Naskah bertanda tangan',
  lampiran: 'Lampiran',
}
