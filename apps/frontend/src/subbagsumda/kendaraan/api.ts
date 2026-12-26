import { makeApi } from '../SumdaBersama'

export const ERRORS_KENDARAAN: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  self_review_forbidden:
    'Pengusul, atau orang yang mengubah kendaraan ini (data, serah terima, servis, lampiran) sejak usulan dibuat, tidak boleh memutus penghapusan ini.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  version_conflict: 'Data sudah diubah orang lain. Data dimuat ulang; periksa lalu ulangi.',
  status_tidak_sesuai:
    'Tindakan ini tidak berlaku untuk status kendaraan sekarang (selama usulan penghapusan data dibekukan, kendaraan Dihapus hanya-baca, dan SK penghapusan hanya diunggah saat usulan).',
  nomor_rangka_ganda: 'Nomor rangka sudah dipakai kendaraan lain yang belum dihapus.',
  nopol_ganda: 'Nopol dinas sudah dipakai kendaraan lain.',
  kode_nup_ganda: 'Pasangan Kode Barang dan NUP sudah dipakai kendaraan lain.',
  pakai_serah_terima: 'Pemegang tidak bisa diubah lewat formulir ini. Gunakan Serah terima (wajib BA PDF).',
  bukan_entri_terakhir:
    'Hanya entri serah terima terakhir yang bisa dikoreksi. Data dimuat ulang; periksa lalu ulangi.',
  personel_tidak_aktif:
    'Personel itu tidak berstatus Aktif atau sudah diarsipkan. Pilih personel lain atau tulis nama pemegang.',
  lampiran_wajib: 'Unggah SK/BA penghapusan (PDF) dulu. Lampiran itu harus diunggah setelah usulan penghapusan dibuat.',
  lampiran_tetap: 'BA serah terima dan SK penghapusan tidak bisa dihapus.',
  batas_lampiran: 'Batas 20 lampiran per kendaraan tercapai (BA serah terima tidak dihitung).',
  file_too_large: 'Berkas lebih dari 5 MB.',
  one_file_required: 'Unggah tepat satu berkas.',
  invalid_file_type: 'Berkas harus PDF yang sah dan tidak terkunci kata sandi (nama berakhiran .pdf).',
  evidence_encryption_unavailable: 'Penyimpanan berkas aman sedang tidak tersedia. Hubungi admin sistem.',
  evidence_integrity_failure: 'Berkas tidak lolos pemeriksaan keutuhan. Hubungi admin sistem.',
  not_found: 'Data tidak ditemukan.',
  pilihan_tidak_dikenal: 'Jenis tidak ada di daftar (mungkin baru diganti Superadmin). Muat ulang lalu pilih lagi.',
  database_unavailable: 'Server sedang tidak dapat diakses atau unduhan tidak dapat dicatat. Coba beberapa saat lagi.',
}

export const PESAN_404 = 'Kendaraan Dinas tidak tersedia di server saat ini.'

export const api = makeApi(ERRORS_KENDARAAN, PESAN_404)

export const enc = encodeURIComponent

export const namaAman = (f: File) => f.name.replace(/[^\x20-\x7e]/g, '_')

export async function unduhBlob(url: string, cadangan: string) {
  const r = await fetch(url, { credentials: 'same-origin', cache: 'no-store' })
  if (!r.ok) {
    const j: { error?: string } = (r.headers.get('content-type') ?? '').includes('application/json')
      ? await r.json().catch(() => ({}))
      : {}
    throw new Error(ERRORS_KENDARAAN[j.error ?? ''] ?? `Unduhan gagal (HTTP ${r.status}).`)
  }
  const nama = /filename="?([^";]+)"?/.exec(r.headers.get('content-disposition') ?? '')?.[1] ?? cadangan
  const href = URL.createObjectURL(await r.blob())
  const a = document.createElement('a')
  a.href = href
  a.download = nama
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
  return nama
}
