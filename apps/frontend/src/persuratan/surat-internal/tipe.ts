export type UnitKey = 'urmin' | 'subbagren' | 'subbagsumda' | 'subbagbinfung'

export type Berkas = {
  id: string
  peran: 'naskah' | 'lampiran' | 'naskah_ttd'
  jenis: 'pdf' | 'xlsx' | 'docx'
  filename: string
  size: number
  uploadedAt: string
}

type Tujuan = { unit: UnitKey; label: string; diterimaAt: string | null; diterimaByName: string | null }

export type Status = 'draft' | 'diajukan' | 'ditolak' | 'disetujui' | 'dikirim'

export type Surat = {
  id: string
  unitPengirim: UnitKey
  unitPengirimLabel: string
  nomor: string
  tanggal: string | null
  perihal: string
  sifat: 'Biasa' | 'Kilat'
  jenisSurat: string
  kodeArsip: string
  ringkasan: string
  tujuanEksternal: string
  status: Status
  reviewNote: string
  version: number
  createdAt: string
  submittedAt: string | null
  reviewedAt: string | null
  sentAt: string | null
  createdBy: string
  createdByName: string
  reviewedByName: string | null
  sentByName: string | null
  tujuan: Tujuan[]
  berkas: Berkas[]
  diterimaAt?: string | null
  diterimaByName?: string | null
}

export type Caps = { units: Record<UnitKey, { read: boolean; manage: boolean }>; canApprove: boolean }
