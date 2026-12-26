export const BASE = '/api/v1/urmin/dispositions'

export const errText = (e: unknown) =>
  e instanceof Error ? e.message : 'Gagal memproses permintaan. Silakan coba lagi.'

export async function api<T>(url: string, method: 'GET' | 'POST' = 'GET', body?: Record<string, unknown>): Promise<T> {
  const headers: Record<string, string> = {}
  if (method === 'POST') {
    const csrf = await fetch('/api/v1/auth/csrf', { credentials: 'same-origin', cache: 'no-store' })
    if (!csrf.ok) throw new Error('Sesi berakhir. Silakan masuk kembali.')
    const { csrfToken } = (await csrf.json()) as { csrfToken: string }
    if (!csrfToken) throw new Error('Sesi tidak tersedia. Silakan masuk kembali.')
    headers['Content-Type'] = 'application/json'
    headers['X-CSRF-Token'] = csrfToken
  }
  const response = await fetch(url, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!response.ok) {
    if (response.status === 401) throw new Error('Sesi berakhir. Silakan masuk kembali.')
    if (response.status === 403 || response.status === 404)
      throw new Error('Tugas tidak tersedia atau Anda tidak memiliki akses.')
    if (response.status === 409) throw new Error('Status tugas berubah. Perbarui data sebelum mencoba lagi.')
    throw new Error('Permintaan belum berhasil. Silakan coba lagi.')
  }
  return response.json() as Promise<T>
}
