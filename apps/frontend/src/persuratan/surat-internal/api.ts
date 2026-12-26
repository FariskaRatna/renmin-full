import { useState, useEffect } from 'react'
import type { UnitKey, Surat } from './tipe'

export const BASE = '/api/v1/persuratan'

export const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak sesuai. Muat ulang halaman lalu coba lagi.',
  version_conflict: 'Surat sudah diubah orang lain. Muat ulang lalu coba lagi.',
  surat_terkunci: 'Surat sudah diajukan atau dikirim; tidak bisa diubah lagi.',
  naskah_belum_ada: 'Unggah naskah surat (PDF) dulu.',
  tujuan_belum_ada: 'Pilih minimal satu tujuan: unit internal atau eksternal.',
  tujuan_tidak_sah: 'Tujuan tidak sah (tidak boleh unit sendiri).',
  surat_belum_disetujui: 'Surat belum disetujui Kabagrenmin.',
  surat_bukan_diajukan: 'Surat tidak sedang menunggu persetujuan.',
  sudah_diterima: 'Surat ini sudah ditandai diterima.',
  naskah_harus_pdf: 'Naskah surat harus PDF.',
  invalid_file_type: 'Berkas tidak valid. Naskah harus PDF; lampiran boleh PDF, Excel (.xlsx), atau Word (.docx).',
  file_too_large: 'Ukuran berkas maksimal 20 MB.',
  batas_lampiran: 'Lampiran paling banyak 10 berkas.',
  jenis_surat_tidak_dikenal: 'Jenis surat tidak dikenal. Pilih dari daftar.',
  kode_arsip_tidak_dikenal: 'Kode arsip tidak dikenal. Pilih dari daftar.',
  pakai_surat_keluar_urmin: 'Urmin memakai menu Surat Keluar Urmin.',
  surat_rahasia: 'Surat berklasifikasi Rahasia tidak dikirim ke seluruh staf unit lain.',
  sudah_dikirim: 'Surat ini sudah dikirim ke unit internal.',
  placements_mismatch: 'Setiap naskah PDF wajib diberi minimal satu tanda tangan.',
  no_saved_signature: 'Belum ada tanda tangan tersimpan. Coret tanda tangan baru.',
  not_found: 'Surat tidak ditemukan atau bukan untuk unit ini.',
  evidence_integrity_failure: 'Berkas gagal diverifikasi. Hubungi admin.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}

export async function api<T>(
  path: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET',
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = {}
  if (method !== 'GET') {
    const c = await fetch('/api/v1/auth/csrf', { credentials: 'same-origin', cache: 'no-store' })
    if (!c.ok) throw Error('Sesi keamanan tidak tersedia. Silakan login kembali.')
    headers['X-CSRF-Token'] = ((await c.json()) as { csrfToken: string }).csrfToken
  }
  const form = body instanceof FormData
  if (body !== undefined && !form) headers['Content-Type'] = 'application/json'
  const r = await fetch(path.startsWith('/api/') ? path : `${BASE}${path}`, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers,
    ...(body !== undefined ? { body: form ? body : JSON.stringify(body) } : {}),
  })
  if (!r.ok) {
    const e: { error?: string } = await r.json().catch(() => ({}))
    throw Error(ERRORS[e.error || ''] || `Permintaan gagal (HTTP ${r.status}).`)
  }
  return r.json() as Promise<T>
}

export function usePersuratanBadge(unit: UnitKey | null): number {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!unit) {
      setN(0)
      return
    }
    let live = true
    api<{ items: Surat[] }>(`/${unit}/masuk`)
      .then((d) => {
        if (live) setN(d.items.filter((x) => !x.diterimaAt).length)
      })
      .catch(() => {
        if (live) setN(0)
      })
    const onChange = () => {
      api<{ items: Surat[] }>(`/${unit}/masuk`)
        .then((d) => {
          if (live) setN(d.items.filter((x) => !x.diterimaAt).length)
        })
        .catch(() => undefined)
    }
    window.addEventListener('sdl-persuratan-changed', onChange)
    return () => {
      live = false
      window.removeEventListener('sdl-persuratan-changed', onChange)
    }
  }, [unit])
  return n
}

export const changed = () => window.dispatchEvent(new Event('sdl-persuratan-changed'))

export async function loadPersetujuanSurat(): Promise<Surat[]> {
  try {
    const r = await fetch(`${BASE}/persetujuan`, { credentials: 'same-origin', cache: 'no-store' })
    return r.ok ? ((await r.json()) as { items: Surat[] }).items : []
  } catch {
    return []
  }
}
