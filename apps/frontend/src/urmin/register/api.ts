export const url = '/api/v1/urmin/registry/'

export const workURL = '/api/v1/unit-work/urmin/records/'

function errorMessage(raw: string) {
  return (
    (
      {
        access_denied: 'Akun belum memiliki akses aktif ke data ini. Periksa grant Urmin.',
        duplicate_code: 'Kode sudah digunakan untuk kategori data ini.',
        stale_version: 'Data telah berubah di sesi lain. Muat ulang data lalu coba lagi.',
        active_disposition: 'Masih ada disposisi aktif. Selesaikan tugas tersebut sebelum mengarsipkan.',
        outgoing_locked:
          'Surat sudah diajukan. Jika memerlukan perubahan, Kabagrenmin harus mengembalikan surat untuk revisi.',
        pdf_required_before_submit:
          'Lampirkan minimal satu PDF di bagian Naskah Surat & Lampiran sebelum diajukan. Berkas Pendukung tidak dihitung.',
        recipient_required: 'Isi tujuan/penerima surat sebelum diajukan.',
        derajat_required: 'Pilih Derajat surat; dibutuhkan untuk menyusun nomor surat.',
        jenis_surat_required: 'Pilih Jenis Surat; dibutuhkan untuk menyusun nomor surat.',
        kode_arsip_required: 'Pilih KKA (Kode Klasifikasi Arsip); dibutuhkan untuk menyusun nomor surat.',
        unit_nomor_required: 'Pilih Lingkup Surat; dibutuhkan untuk menyusun nomor surat.',
        workflow_state_changed: 'Status surat berubah. Muat ulang dan coba lagi.',
        reservation_invalid:
          'Kode register yang dipesan sudah tidak berlaku (terpakai atau berganti tahun). Tutup form lalu tekan Tambah lagi.',
        invalid_urminregister_record: 'Periksa kode, nama, tanggal, jumlah, dan panjang isian.',
        not_found: 'Data tidak ditemukan atau sudah diarsipkan.',
        file_limit_5mib: 'Maksimal 5 MiB untuk setiap foto atau PDF.',
        unsupported_file_type: 'Hanya file PDF, JPG, JPEG, atau PNG yang didukung.',
        max_10_files: 'Maksimal 10 lampiran aktif per surat.',
      } as Record<string, string>
    )[raw] || raw
  )
}

export async function call<T>(endpoint: string, method = 'GET', payload?: unknown): Promise<T> {
  const headers: Record<string, string> = {}
  if (method !== 'GET') {
    const csrf = await fetch('/api/v1/auth/csrf', { credentials: 'same-origin', cache: 'no-store' })
    if (!csrf.ok) throw Error('Sesi/CSRF tidak tersedia. Silakan login kembali.')
    const token: { csrfToken: string } = await csrf.json()
    headers['X-CSRF-Token'] = token.csrfToken
    headers['Content-Type'] = 'application/json'
  }
  const r = await fetch(endpoint, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers,
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
  })
  if (!r.ok) {
    const e: { error?: string } = await r.json().catch(() => ({}))
    throw Error(errorMessage(e.error || `Permintaan gagal (HTTP ${r.status})`))
  }
  return r.json() as Promise<T>
}

export async function uploadAttachment(recordID: string, file: File, purpose?: 'pendukung'): Promise<void> {
  const csrf = await fetch('/api/v1/auth/csrf', { credentials: 'same-origin', cache: 'no-store' })
  if (!csrf.ok) throw Error('Sesi/CSRF tidak tersedia. Silakan login kembali.')
  const token: { csrfToken: string } = await csrf.json()
  const body = new FormData()
  body.append('file', file)
  if (purpose) body.append('purpose', purpose)
  const r = await fetch(`${workURL}${encodeURIComponent(recordID)}/files`, {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'X-CSRF-Token': token.csrfToken },
    body,
  })
  if (!r.ok) {
    const e: { error?: string } = await r.json().catch(() => ({}))
    throw Error(errorMessage(e.error || `Upload gagal (HTTP ${r.status})`))
  }
}

export async function getJSON<T>(url: string): Promise<T> {
  const r = await fetch(url, { credentials: 'same-origin', cache: 'no-store' })
  if (!r.ok) throw Error(String(r.status))
  return r.json() as Promise<T>
}
