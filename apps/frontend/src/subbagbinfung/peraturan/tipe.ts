import type { Versi } from '../BinfungBersama'
import { makeApi } from '../../subbagsumda/SumdaBersama'

export type Dok = {
  id: string
  judul: string
  tentang: string
  materiPokok?: string
  jumlahLampiran: number
  dihapus: boolean
  dihapusAt: string | null
  dihapusByName: string
  dihapusAlasan: string
  version: number
  createdAt: string
  createdByName: string
  updatedAt: string
  updatedByName: string
}

export type Lampiran = {
  id: string
  dihapus: boolean
  dihapusAt: string | null
  dihapusAlasan: string
  dihapusByName: string
  createdAt: string
  jumlahVersi: number
  versiTerbaru: Versi
}

export type Detail = { item: Dok; lampiran: Lampiran[] }

export type Caps = {
  canRead: boolean
  canManage: boolean
  maksLampiran: number
  maksLampiranTotal: number
  maksVersi: number
  maksUkuran: number
  tipe: string[]
  maksJudul: number
  maksTentang: number
  maksMateri: number
}

export type NavPeraturan = (o?: { recordID?: string }) => void

export type Menu = {
  path: 'dokumen-hukum' | 'perpol'
  nama: string
  contohJudul: string
  contohTentang: string
  tidakTersedia: string
  api: ReturnType<typeof makeApi>
}

export type Dialog = { k: 'form'; id: string | null } | { k: 'revisi'; d: Dok } | { k: 'hapus'; d: Dok }
