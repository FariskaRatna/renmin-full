import type { Tahap } from '../DokumenTahap'

export type LampiranDok = {
  id: string
  jenis: 'pdf' | 'xlsx' | 'docx'
  filename: string
  size: number
  uploadedAt: string
  uploadedByName: string
}

export type Doc = {
  id: string
  tahun: number
  jenis: string
  jenisLabel: string
  periode: string
  judul: string
  nomor: string
  tanggal: string | null
  keterangan: string
  status: 'draft' | 'disahkan' | 'ditolak'
  version: number
  penggantiDari: string | null
  digantikan: boolean
  createdBy: string
  createdByName: string
  createdAt: string
  reviewedByName: string | null
  reviewedAt: string | null
  reviewNote: string
  program: { id: string; kode: string } | null
  kegiatan: { id: string; kode: string; nama: string } | null
  berkas: { filename: string; size: number } | null
  tahap: Tahap[]
  final: boolean
  finalAt: string | null
  finalByName: string | null
  anggaran: string | null
  anggaranNote: string
  anggaranAt: string | null
  anggaranByName: string | null
  hibah: boolean
  dipaId: string | null
  lampiran: LampiranDok[]
}

export type Caps = { canRead: boolean; canManage: boolean; canSahkan: boolean }

export type Tree = {
  programs: { id: string; kode: string; nama: string; kegiatan: { id: string; kode: string; nama: string }[] }[]
}
