export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (method !== 'GET') {
    const response = await fetch('/api/v1/auth/csrf', { cache: 'no-store', credentials: 'same-origin' })
    if (!response.ok) throw new Error('Sesi keamanan tidak tersedia.')
    const token: { csrfToken: string } = await response.json()
    headers['X-CSRF-Token'] = token.csrfToken
  }
  const res = await fetch('/api/v1/leadership/directives' + path, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })
  if (!res.ok) {
    if (res.status === 409) throw new Error('Draft berubah di sesi lain. Muat ulang draft terbaru sebelum melanjutkan.')
    throw new Error(
      res.status === 403
        ? 'Anda tidak memiliki kewenangan untuk tindakan ini.'
        : res.status === 400
          ? 'Periksa kembali isi arahan dan penerimanya.'
          : res.status === 404
            ? 'Arahan tidak ditemukan atau bukan untuk akun Anda.'
            : 'Layanan arahan belum dapat digunakan.',
    )
  }
  return res.json() as Promise<T>
}
