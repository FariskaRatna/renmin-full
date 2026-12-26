import { useState, useEffect, useMemo } from 'react'
import { makeApi, useDaftar, TidakTersedia } from '../SumdaBersama'
import type { PagerState } from '../../umum/Pagination'
import type { Caps } from './tipe'

const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  version_conflict: 'Data sudah diubah orang lain. Data dimuat ulang; periksa lalu ulangi.',
  status_tidak_sesuai: 'Status sudah berubah; tindakan ini tidak berlaku lagi.',
  peserta_ganda: 'Sebagian personel sudah menjadi peserta kegiatan ini.',
  batas_peserta: 'Batas 200 peserta per kegiatan tercapai.',
  personel_tidak_aktif: 'Peserta hanya personel berstatus Aktif.',
  personel_terarsip: 'Personel sudah diarsipkan; datanya tidak bisa diubah lagi.',
  hasil_belum_boleh: 'Hasil peserta baru bisa diisi setelah kegiatan Selesai.',
  kompetensi_ganda: 'Peserta ini sudah punya kompetensi aktif dari kegiatan ini.',
  kompetensi_terkait: 'Hasil Lulus tidak bisa diubah karena sudah dijadikan kompetensi. Arsipkan kompetensinya dulu.',
  batas_lampiran: 'Batas 10 lampiran tercapai.',
  file_too_large: 'Berkas lebih dari 5 MB.',
  one_file_required: 'Unggah tepat satu berkas.',
  invalid_file_type: 'Berkas harus PDF yang sah (nama berakhiran .pdf).',
  evidence_encryption_unavailable: 'Penyimpanan berkas aman sedang tidak tersedia. Hubungi admin sistem.',
  evidence_integrity_failure: 'Berkas tidak lolos pemeriksaan keutuhan. Hubungi admin sistem.',
  not_found: 'Data tidak ditemukan.',
  pilihan_tidak_dikenal: 'Pilihan tidak ada di daftar (mungkin baru diganti Superadmin). Muat ulang lalu pilih lagi.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}

export const api = makeApi(ERRORS, 'Diklat & Kompetensi tidak tersedia di server saat ini.')

export const enc = encodeURIComponent

export const useJenis = () =>
  useDaftar(() => api<{ jenis: string[] }>('/diklat/opsi').then((r) => r.jenis), [] as string[])

export const useKategori = () =>
  useDaftar(() => api<{ kategori: string[] }>('/kompetensi/opsi').then((r) => r.kategori), [] as string[])

export function useCaps(path: string, onLost: () => void) {
  const [caps, setCaps] = useState<Caps | null>(null)
  useEffect(() => {
    api<Caps>(path)
      .then(setCaps)
      .catch((e) => {
        if (e instanceof TidakTersedia) onLost()
      })
  }, [path, onLost])
  return caps
}

export function usePager(
  total: number,
  size: number,
  page: number,
  setSize: (n: number) => void,
  setPage: (n: number) => void,
): PagerState {
  return useMemo(
    () =>
      ({
        total,
        size,
        page,
        pageCount: Math.max(1, Math.ceil(total / size)),
        start: (page - 1) * size,
        setSize,
        setPage,
      }) as PagerState,
    [total, size, page, setSize, setPage],
  )
}
