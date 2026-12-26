import { ApiError } from '../../subbagsumda/SumdaBersama'
import type { Menu } from './tipe'
import { BASE } from './menu'

export const enc = encodeURIComponent

export const kode = (e: unknown) => (e instanceof ApiError ? e.code : '')

export const MUAT_ULANG = ['version_conflict', 'sudah_dihapus', 'not_found']

export const LABEL_FIELD: Record<string, string> = {
  judul: 'Judul',
  tentang: 'Tentang',
  materiPokok: 'Materi pokok',
  alasan: 'Alasan',
}

export const urlBerkas = (m: Menu, id: string, lampId: string, versi: number | 'terbaru') =>
  `${BASE}/${m.path}/${enc(id)}/lampiran/${enc(lampId)}/versi/${versi}/berkas`
