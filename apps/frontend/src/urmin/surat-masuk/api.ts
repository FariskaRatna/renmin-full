import type { Item } from './tipe'

export async function submitIntake(
  payload: Record<string, unknown>,
  files: File[],
  surat: File[] = [],
): Promise<{ item: Item; routeStatus: string; filesSaved: number }> {
  const tokenResp = await fetch('/api/v1/auth/csrf', { credentials: 'same-origin', cache: 'no-store' })
  if (!tokenResp.ok) throw Error('Sesi keamanan tidak tersedia.')
  const token: { csrfToken: string } = await tokenResp.json()
  const data = new FormData()
  data.set('payload', JSON.stringify(payload))
  surat.forEach((f) => data.append('surat', f))
  files.forEach((f) => data.append('files', f))
  const response = await fetch('/api/v1/urmin/surat-masuk/intake', {
    method: 'POST',
    body: data,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'X-CSRF-Token': token.csrfToken },
  })
  if (!response.ok) {
    const e: { error?: string } = await response.json().catch(() => ({}))
    if (response.status === 409 && e.error === 'kabagrenmin_not_available_or_ambiguous')
      throw Error('Akun Kabagrenmin aktif yang sesuai belum tersedia atau lebih dari satu. Hubungi administrator.')
    if (response.status === 409 && e.error === 'kabagrenmin_not_eligible')
      throw Error(
        'Kabagrenmin belum memiliki izin penerimaan surat untuk klasifikasi ini. Minta administrator memeriksa role dan klasifikasi.',
      )
    if (response.status === 403 && e.error === 'attachment_permission_required')
      throw Error(
        'Akun Anda belum memiliki izin unggah lampiran pada Surat Masuk. Hubungi administrator untuk memeriksa grant aktif.',
      )
    if (response.status === 403 && e.error === 'access_denied')
      throw Error(
        'Akun Anda belum memiliki izin membuat atau mengajukan Surat Masuk pada klasifikasi ini. Periksa kewenangan unit dan klasifikasi.',
      )
    if (response.status === 403)
      throw Error('Pengajuan ditolak oleh pengaturan hak akses. Periksa izin membuat surat dan unggah lampiran.')
    if (response.status === 409) throw Error('Data surat atau penerima telah berubah. Muat ulang dan coba kembali.')
    if (response.status === 413) throw Error('Total lampiran terlalu besar. Maksimal 10 file, masing-masing 10 MB.')
    if (response.status === 400 && e.error === 'invalid_file_type')
      throw Error(
        'Lampiran ditolak. Pastikan file PDF/JPG/PNG asli, utuh, dan nama file hanya memakai huruf/angka/tanda umum.',
      )
    if (response.status === 400 && e.error === 'invalid_intake')
      throw Error(
        'Informasi surat belum sesuai. Periksa nomor, tanggal, perihal, jenis surat, deadline, dan alasan minimal 8 karakter.',
      )
    if (response.status === 400 && e.error === 'draft_files_not_supported')
      throw Error('Lampiran baru tersimpan saat Ajukan Surat, bukan ketika Simpan Draft.')
    if (response.status === 400) throw Error('Periksa data, tanggal penting, format file dan kelengkapan surat.')
    if (response.status === 503)
      throw Error('Server belum berhasil menyimpan surat. Coba kembali dan laporkan waktu kejadian jika berulang.')
    throw Error('Gagal menyimpan surat. Silakan coba lagi.')
  }
  return response.json()
}

export async function api<T>(path: string, method: 'GET' | 'POST' | 'PATCH' = 'GET', body?: unknown): Promise<T> {
  const headers: Record<string, string> = {}
  if (method !== 'GET') {
    const c = await fetch('/api/v1/auth/csrf', { cache: 'no-store', credentials: 'same-origin' })
    if (!c.ok) throw Error('Sesi keamanan tidak tersedia.')
    const token: { csrfToken: string } = await c.json()
    headers['Content-Type'] = 'application/json'
    headers['X-CSRF-Token'] = token.csrfToken
  }
  const r = await fetch(path, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!r.ok) {
    const e: { error?: string } = await r.json().catch(() => ({}))
    if (r.status === 403 || r.status === 404) throw Error('Tidak ada izin atau data tidak tersedia.')
    if (r.status === 409) throw Error('Data berubah atau status sudah dikunci. Muat ulang.')
    if (r.status === 401) throw Error('Sesi berakhir. Silakan login lagi.')
    throw Error(`Permintaan gagal (${r.status}: ${e.error || 'unavailable'})`)
  }
  return r.json() as Promise<T>
}

export async function postAttachment(id: string, file: File, reason: string) {
  const csrfResp = await fetch('/api/v1/auth/csrf', { cache: 'no-store', credentials: 'same-origin' })
  if (!csrfResp.ok) throw Error('Sesi keamanan tidak tersedia.')
  const { csrfToken }: { csrfToken: string } = await csrfResp.json()
  const payload = new FormData()
  payload.set('file', file)
  payload.set('reason', reason)
  const resp = await fetch(`/api/v1/urmin/surat-masuk/${id}/attachments`, {
    method: 'POST',
    body: payload,
    cache: 'no-store',
    credentials: 'same-origin',
    headers: { 'X-CSRF-Token': csrfToken },
  })
  if (!resp.ok) {
    const data: { error?: string } = await resp.json().catch(() => ({}))
    if (resp.status === 413) throw Error('File melebihi 10 MB atau tidak dapat diterima.')
    if (resp.status === 409) throw Error('Surat berubah atau batas lampiran sudah tercapai.')
    if (resp.status === 401) throw Error('Sesi berakhir. Silakan login lagi.')
    if (resp.status === 403 || resp.status === 404) throw Error('Akses unggah tidak diizinkan.')
    if (resp.status === 400) throw Error('Format/nama file atau keterangan tidak valid.')
    throw Error(`Gagal mengunggah (${data.error || resp.status}).`)
  }
}
