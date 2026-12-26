import type { Versi } from '../BinfungBersama'

type Opsi = { kode: string; label: string }

export type Caps = {
  canRead: boolean
  canManage: boolean
  canMaster: boolean
  klasifikasi: Opsi[]
  jenisOrganisasi: Opsi[]
  tipe: string[]
  maksUkuran: number
  maksBerkas: number
  maksBerkasTotal: number
  maksVersi: number
  tahunMin: number
  tahunMax: number
  tahunBerjalan: number
}

export type Org = {
  id: string
  nama: string
  jenis: string
  jenisLabel: string
  urutan: number
  aktif: boolean
  version: number
}

type Butir = { id: string; nomor: number; teks: string; aktif: boolean; version: number }

export type Uraian = {
  id: string
  kode: string
  judul: string
  urutan: number
  aktif: boolean
  version: number
  butir: Butir[]
}

type ButirRingkas = {
  id: string
  nomor: number
  teks: string
  aktif: boolean
  jumlahKegiatan: number
  jumlahBerkas: number
}

type UraianRingkas = { id: string; kode: string; judul: string; aktif: boolean; butir: ButirRingkas[] }

export type Ringkasan = {
  tahun: number
  organisasi: { id: string; nama: string; jenis: string; jenisLabel: string; aktif: boolean }
  uraian: UraianRingkas[]
}

export type Kegiatan = {
  id: string
  tahun: number
  organisasiId: string
  organisasiNama: string
  butirId: string
  butirNomor: number
  uraianId: string
  uraianKode: string
  nama: string
  klasifikasi: string
  klasifikasiLabel: string
  jumlahBerkas: number
  ditarik: boolean
  ditarikAt: string | null
  ditarikAlasan: string
  ditarikByName: string
  version: number
  createdAt: string
  createdByName: string
  updatedAt: string
  updatedByName: string
}

export type BerkasK = {
  id: string
  ditarik: boolean
  ditarikAt: string | null
  ditarikAlasan: string
  ditarikByName: string
  createdAt: string
  jumlahVersi: number
  versiTerbaru: Versi
}

export type Detail = { item: Kegiatan; berkas: BerkasK[] }

export type Pilihan = { uraian: UraianRingkas; butir: ButirRingkas }

export type NavSpip = (o?: { tab?: string; recordID?: string }) => void

export type DefField = {
  k: string
  label: string
  jenis: 'teks' | 'panjang' | 'angka' | 'pilih'
  opsi?: Opsi[]
  wajib?: boolean
  min?: number
  max?: number
  hint?: string
}

export type DialogMaster =
  | { k: 'org'; o: Org | null }
  | { k: 'uraian'; u: Uraian | null }
  | { k: 'butir'; u: Uraian; b: Butir | null }
  | { k: 'hapus'; label: string; path: string }
