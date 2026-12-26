import { useState, useEffect } from 'react'
import { makeApi } from '../SumdaBersama'
import type { Rank, OpsiMaster } from './tipe'
import { GOLONGAN_PNS } from './konstanta'

export const ERRORS: Record<string, string> = {
  jenis_ditutup: 'Pengajuan KGB baru tidak lagi lewat Karier & Mutasi. Catat KGB di menu KGB.',
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  self_review_forbidden: 'Pengajuan yang Anda catat atau ubah sendiri harus diputuskan oleh orang lain.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  invalid_rank: 'Pilih pangkat/golongan dari daftar yang tersedia.',
  version_conflict: 'Pengajuan sudah diubah orang lain. Data dimuat ulang; periksa lalu ulangi.',
  status_tidak_sesuai: 'Status pengajuan sudah berubah; tindakan ini tidak berlaku lagi.',
  pengajuan_ganda: 'Personel ini masih punya pengajuan terbuka dengan jenis yang sama.',
  personel_berubah:
    'Data Master Personel berubah sejak dialog dibuka. Nilai terkini dimuat ulang; periksa lalu simpan lagi.',
  personel_terarsip: 'Personel sudah diarsipkan; pengajuan hanya bisa dibatalkan.',
  personel_tidak_aktif: 'Pengajuan hanya untuk personel berstatus Aktif.',
  pilihan_tidak_dikenal: 'Jabatan atau bagian harus dipilih dari daftar master.',
  personel_belum_lengkap: 'Lengkapi jenis personel (Polri/PNS) di Master Personel sebelum mengajukan UKP.',
  batas_lampiran: 'Batas 10 lampiran per pengajuan sudah tercapai.',
  file_too_large: 'Berkas lebih dari 5 MB.',
  one_file_required: 'Unggah tepat satu berkas.',
  invalid_file_type: 'Berkas harus PDF yang sah (nama berakhiran .pdf).',
  evidence_encryption_unavailable: 'Penyimpanan berkas aman sedang tidak tersedia. Hubungi admin sistem.',
  evidence_integrity_failure: 'Berkas tidak lolos pemeriksaan keutuhan. Hubungi admin sistem.',
  not_found: 'Data tidak ditemukan.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}

export const api = makeApi(ERRORS, 'Karier & Mutasi tidak tersedia di server saat ini.')

export function useRanks() {
  const [ranks, setRanks] = useState<Rank[]>([])
  useEffect(() => {
    api<{ items: Rank[] }>('/registry/ranks')
      .then((r) => setRanks(r.items))
      .catch(() => setRanks([]))
  }, [])
  return ranks
}

export function opsiPangkat(jenisPersonel: string, ranks: Rank[]) {
  return jenisPersonel === 'PNS'
    ? GOLONGAN_PNS.map((g) => ({ value: g, label: `Golongan ${g}` }))
    : ranks.map((r) => ({ value: r.code, label: `${r.shortName} — ${r.fullName}` }))
}

export function useOpsiMaster() {
  const [opsi, setOpsi] = useState<OpsiMaster | null>(null)
  useEffect(() => {
    api<OpsiMaster>('/personel/opsi')
      .then(setOpsi)
      .catch(() => setOpsi(null))
  }, [])
  return opsi
}
