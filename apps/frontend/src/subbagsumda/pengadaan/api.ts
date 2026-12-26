import { useState, useEffect } from 'react'
import { makeApi, TidakTersedia, MAKS_PDF } from '../SumdaBersama'
import type { Ringkasan } from './tipe'

const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  target_sebelum_mulai: 'Target penyelesaian tidak boleh sebelum tanggal mulai.',
  version_conflict: 'Data sudah diubah orang lain. Data dimuat ulang; periksa lalu ulangi.',
  selesai_wajib_serah_terima: 'Paket hanya bisa Selesai lewat "Catat Hasil / Serah Terima".',
  alasan_wajib: 'Pembatalan harus disertai alasan (minimal 3 karakter).',
  tahap_belum_selesai: 'Tandai tahap Pelaksanaan selesai (Ringkasan) sebelum serah terima.',
  bast_wajib: 'Unggah PDF Berita Acara Serah Terima (dokumen berjenis "Serah terima") lebih dulu.',
  tanggal_masa_depan: 'Tanggal serah terima tidak boleh di masa depan.',
  status_tidak_sesuai: 'Tindakan ini tidak berlaku untuk status paket sekarang.',
  berkas_sudah_ada: 'Dokumen ini sudah punya berkas PDF.',
  batas_dokumen: 'Batas 50 dokumen per paket tercapai.',
  batas_lampiran: 'Batas 10 berkas PDF per paket tercapai.',
  file_too_large: 'Berkas lebih dari 5 MB.',
  one_file_required: 'Unggah tepat satu berkas.',
  invalid_file_type: 'Berkas harus PDF yang sah dan tidak terkunci kata sandi (nama berakhiran .pdf).',
  evidence_encryption_unavailable: 'Penyimpanan berkas aman sedang tidak tersedia. Hubungi admin sistem.',
  evidence_integrity_failure: 'Berkas tidak lolos pemeriksaan keutuhan. Hubungi admin sistem.',
  file_storage_unavailable: 'Penyimpanan berkas sedang tidak tersedia. Coba beberapa saat lagi.',
  nomor_ganda: 'Nomor paket bentrok. Coba simpan sekali lagi.',
  not_found: 'Data tidak ditemukan.',
  pilihan_tidak_dikenal:
    'Jenis paket tidak ada di daftar (mungkin baru diganti Superadmin). Muat ulang lalu pilih lagi.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}

export const api = makeApi(ERRORS, 'Modul Pengadaan tidak tersedia di server saat ini.')

export const enc = encodeURIComponent

export function useRingkasan(onLost: () => void) {
  const [data, setData] = useState<Ringkasan | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api<Ringkasan>('/pengadaan/ringkasan')
      .then(setData)
      .catch((e) => {
        if (e instanceof TidakTersedia) onLost()
        else setError((e as Error).message)
      })
  }, [onLost])
  return { data, error }
}

export async function unggahPdf(paketId: string, dokId: string, f: File) {
  if (f.size > MAKS_PDF) throw new Error('Berkas lebih dari 5 MB.')
  const fd = new FormData()
  fd.append('file', f, f.name.replace(/[^\x20-\x7e]/g, '_'))
  await api(`/pengadaan/${enc(paketId)}/dokumen/${enc(dokId)}/berkas`, 'POST', fd)
}
