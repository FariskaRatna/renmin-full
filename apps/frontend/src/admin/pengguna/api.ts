export const apiPath = '/api/v1/admin'

export async function request<T>(
  path: string,
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' = 'GET',
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = {}
  if (method !== 'GET') {
    const csrf = await fetch('/api/v1/auth/csrf', { cache: 'no-store', credentials: 'same-origin' })
    if (!csrf.ok) throw new Error('Gagal mengambil token CSRF. Silakan login kembali.')
    const data: { csrfToken: string } = await csrf.json()
    headers['X-CSRF-Token'] = data.csrfToken
    headers['Content-Type'] = 'application/json'
  }
  const res = await fetch(path, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) {
    const fail: { error?: string } = await res.json().catch(() => ({}))
    if (res.status === 409) throw new Error('Data sudah berubah atau duplikat. Muat ulang sebelum menyimpan.')
    if (res.status === 403) throw new Error('Akses ditolak.')
    if (res.status === 401) throw new Error('Sesi berakhir. Silakan login kembali.')
    throw new Error(`Permintaan gagal (${res.status} · ${fail.error || 'unavailable'}).`)
  }
  return res.json() as Promise<T>
}
