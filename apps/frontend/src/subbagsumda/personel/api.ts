import { useState, useEffect, useCallback } from 'react'
import { makeApi } from '../SumdaBersama'
import type { Caps, OpsiPersonel, Rank } from './tipe'

const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Personel Aktif wajib bertanggal pensiun.',
  pilihan_tidak_dikenal:
    'Jabatan, bagian, agama, dikpol, dikbang, atau dikum harus dipilih dari daftar. Pilihan baru ditambahkan Superadmin lewat Master Data.',
  duplicate: 'Nama tersebut sudah ada di daftar.',
  code_in_use: 'Pilihan ini masih dipakai personel, jadi tidak bisa dihapus.',
  invalid_body: 'Isian tidak dapat diproses.',
  invalid_rank: 'Pilih pangkat/golongan dari daftar yang tersedia.',
  duplicate_nrp: 'NRP tersebut sudah terdaftar pada personel lain.',
  duplicate_nip: 'NIP tersebut sudah terdaftar pada personel lain.',
  nomor_beda_kolom: 'Nomor tersebut sudah terdaftar pada personel lain di kolom NRP/NIP yang berbeda.',
  version_conflict: 'Data sudah diubah orang lain. Data dimuat ulang; periksa lalu ulangi.',
  alert_berubah: 'Sebagian alert sudah berubah (tanggal atau tahap). Daftar dimuat ulang.',
  not_found: 'Data sudah tidak ada atau sudah diarsipkan.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}

export const api = makeApi(ERRORS, 'Master Personel tidak tersedia di server saat ini.')

export function useCaps() {
  const [caps, setCaps] = useState<Caps | null>(null)
  useEffect(() => {
    api<Caps>('/personel/capabilities')
      .then(setCaps)
      .catch(() => setCaps(null))
  }, [])
  return caps
}

export function useOpsi() {
  const [opsi, setOpsi] = useState<OpsiPersonel | null>(null)
  const muat = useCallback(() => {
    api<OpsiPersonel>('/personel/opsi')
      .then(setOpsi)
      .catch(() => setOpsi(null))
  }, [])
  useEffect(() => {
    muat()
  }, [muat])
  return [opsi, muat] as const
}

export function useRanks() {
  const [ranks, setRanks] = useState<Rank[]>([])
  useEffect(() => {
    api<{ items: Rank[] }>('/registry/ranks')
      .then((r) => setRanks(r.items))
      .catch(() => setRanks([]))
  }, [])
  return ranks
}
