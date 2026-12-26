import { MAX_SIZE } from './konstanta'

export function failText(e: unknown) {
  return e instanceof Error ? e.message : 'Permintaan belum berhasil. Silakan coba lagi.'
}

function readableError(code: string, status: number) {
  if (status === 401) return 'Sesi berakhir. Silakan masuk kembali.'
  if (status === 403 || status === 404) return 'Data tidak tersedia atau Anda tidak memiliki akses.'
  const errors: Record<string, string> = {
    invalid_input: 'Periksa kembali data yang diisi.',
    invalid_record: 'Kategori dan judul belum sesuai ketentuan.',
    file_required_or_too_large: 'Lampiran tidak terbaca atau melebihi 5 MiB.',
    file_limit_5mib: 'Ukuran lampiran maksimal 5 MiB.',
    unsupported_file_type: 'Hanya PDF, JPG, JPEG atau PNG yang didukung.',
    max_10_files: 'Maksimal 10 lampiran aktif per berkas.',
    recipient_not_allowed: 'Penerima belum memenuhi syarat akses unit.',
    active_disposition: 'Masih ada disposisi aktif. Selesaikan atau batalkan sebelum mengarsipkan.',
    stale_version: 'Berkas telah berubah. Muat ulang sebelum mengedit.',
    invalid_task_transition: 'Status tugas telah berubah. Muat ulang detail dan coba lagi.',
    response_required: 'Hasil tindak lanjut minimal 3 karakter.',
    invalid_assignment: 'Penerima dan arahan disposisi harus valid.',
    invalid_date: 'Tanggal tenggat belum valid.',
    already_removed: 'Berkas sudah diarsipkan.',
    integrity_mismatch: 'Integritas lampiran tidak dapat diverifikasi.',
  }
  return errors[code] || `Permintaan belum berhasil (${status}). Silakan coba lagi.`
}

export async function request<T>(
  url: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE' = 'GET',
  body?: unknown,
  upload = false,
): Promise<T> {
  const headers: Record<string, string> = {}
  if (method !== 'GET') {
    const response = await fetch('/api/v1/auth/csrf', { credentials: 'same-origin', cache: 'no-store' })
    if (!response.ok) throw Error('Sesi tidak tersedia. Silakan masuk kembali.')
    const { csrfToken } = (await response.json()) as { csrfToken: string }
    if (!csrfToken) throw Error('Sesi tidak tersedia. Silakan masuk kembali.')
    headers['X-CSRF-Token'] = csrfToken
    if (!upload) headers['Content-Type'] = 'application/json'
  }
  const response = await fetch(url, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers,
    ...(body === undefined ? {} : { body: upload ? (body as FormData) : JSON.stringify(body) }),
  })
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as { error?: string }
    throw Error(readableError(data.error || 'server_error', response.status))
  }
  return (await response.json()) as T
}

export function checkFile(file: File): string | null {
  if (file.size === 0) return `${file.name}: berkas kosong.`
  if (file.size > MAX_SIZE) return `${file.name}: maksimal 5 MiB.`
  if (!/\.(pdf|png|jpe?g)$/i.test(file.name)) return `${file.name}: format harus PDF, JPG atau PNG.`
  return null
}
