import type { Rujukan, SumberArsip } from '../BinfungRujukan'
import type { Versi } from '../BinfungBersama'
import { makeApi } from '../../subbagsumda/SumdaBersama'

export type Status = 'konsep' | 'proses' | 'sah'

export type Dok = {
  id: string
  hierarki: string
  hierarkiLabel: string
  nomor: string
  tahun: number | null
  tentang: string
  rujukan?: Rujukan[]
  jumlahRujukan: number
  status: Status
  statusLabel: string
  disahkanAt: string | null
  disahkanByName: string
  jumlahTahapan: number
  version: number
  createdAt: string
  createdByName: string
  updatedAt: string
  updatedByName: string
}

export type Lampiran = {
  id: string
  jenis: string
  jenisLabel: string
  ditarik: boolean
  ditarikAt: string | null
  ditarikAlasan: string | null
  jumlahVersi: number
  versiTerbaru: Versi
}

export type Tahap = {
  id: string
  jenis: string
  jenisLabel: string
  nama: string
  tanggal: string
  catatan: string | null
  isian: unknown
  ditarik: boolean
  ditarikAt: string | null
  ditarikAlasan: string | null
  ditarikByName: string
  version: number
  createdAt: string
  createdByName: string
  lampiran: Lampiran[]
}

export type Detail = { item: Dok; tahapan: Tahap[] }

export type Opsi = { kode: string; label: string }

export type Caps = {
  canRead: boolean
  canManage: boolean
  canSahkan: boolean
  maksLampiran: number
  maksLampiranTotal: number
  maksVersi: number
  maksTahapan: number
  maksUkuran: number
  tipePerJenis: Record<string, string[]>
  maksRujukan: number
  maksTeksRujukan: number
  opsi: { hierarki: Opsi[]; jenisTahapan: Opsi[]; status: Opsi[]; jenisLampiran: Opsi[] }
}

export type NavPerkasatfung = (o?: { recordID?: string; tab?: string }) => void

export type BukaArsip = (sumber: SumberArsip, id: string) => void

export type MenuId = 'perkap' | 'perkasatfung' | 'sop'

export type MenuDokumen = {
  id: MenuId
  path: string
  label: string
  hierarki: string
  hintHierarki: string
  api: ReturnType<typeof makeApi>
}

export type Dialog =
  | { k: 'ubah' }
  | { k: 'sahkan' }
  | { k: 'tahap'; t: Tahap | null }
  | { k: 'tarikTahap'; t: Tahap }
  | { k: 'versi'; t: Tahap; l: Lampiran }
  | { k: 'revisi'; t: Tahap }
