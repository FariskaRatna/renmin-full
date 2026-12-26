import { useState } from 'react'
import { makeApi, SUMDA_BASE, ApiError } from '../SumdaBersama'
import { ERRORS_ABSEN } from '../SumdaAbsenGalat'
import { showToast } from '../../umum/UIFeedback'

export const api = makeApi(ERRORS_ABSEN, 'Absen tidak tersedia di server saat ini.')

export const enc = encodeURIComponent

export const angka = (n: number) => n.toLocaleString('id-ID')

export async function unduhXlsx(bagian: string) {
  const r = await fetch(`${SUMDA_BASE}/absen/unduh${bagian ? `?bagian=${enc(bagian)}` : ''}`, {
    credentials: 'same-origin',
    cache: 'no-store',
  })
  if (!r.ok) {
    const e = (r.headers.get('content-type') ?? '').includes('application/json')
      ? ((await r.json().catch(() => ({}))) as { error?: string })
      : {}
    throw Error(ERRORS_ABSEN[e.error ?? ''] ?? `Unduhan gagal (HTTP ${r.status}).`)
  }
  const nama = /filename="?([^";]+)"?/.exec(r.headers.get('content-disposition') ?? '')?.[1] ?? 'absen-nominatif.xlsx'
  const url = URL.createObjectURL(await r.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = nama
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function useKirim(onConflict: () => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function kirim(fn: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      if (e instanceof ApiError && ['version_conflict', 'urutan_tidak_lengkap', 'not_found'].includes(e.code)) {
        showToast(e.message)
        onConflict()
        return
      }
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, kirim }
}
