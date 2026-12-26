export type Jenis = 'UKP' | 'KGB' | 'MUTASI' | 'PENYESUAIAN_JABATAN'

export type Status = 'Diajukan' | 'Diproses' | 'Disetujui' | 'Ditolak' | 'Selesai' | 'Dibatalkan'

export type PersonelRingkas = {
  id: string
  nrp: string
  nip?: string
  nama: string
  jenis: '' | 'Polri' | 'PNS'
  pangkat: string
  pangkatLabel: string
  jabatan: string
  bagian: string
  status: string
  version: number
  terarsip?: boolean
}

export type Nilai = { pangkat: string; jabatan: string; bagian: string }

export type OpsiMaster = { jabatan: { code: string; name: string }[]; bagian: { code: string; name: string }[] }

export type Karier = {
  id: string
  jenis: Jenis
  nomorReferensi: string
  tanggalUsulan: string
  tanggalEfektif: string
  status: Status
  catatan: string
  version: number
  usulan: Nilai & { pangkatLabel: string }
  ringkas: string
  diterapkan: { fields?: Record<string, { lama: string; baru: string }>; dikoreksi?: string[] } | null
  createdBy: string
  createdByName: string
  updatedBy: string
  decidedByName: string | null
  decidedAt: string | null
  selesaiAt: string | null
  personel: PersonelRingkas
}

export type Lampiran = {
  id: string
  filename: string
  size: number
  uploadedBy: string
  uploadedByName: string
  uploadedAt: string
}

type Riwayat = { dari: string | null; ke: string; catatan: string; oleh: string; pada: string }

export type Detail = { item: Karier; lampiran: Lampiran[]; riwayat: Riwayat[] }

export type Caps = { canRead: boolean; canManage: boolean; canApprove: boolean }

export type Rank = { code: string; shortName: string; fullName: string }
