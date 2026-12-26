import { makeApi, SUMDA_BASE } from '../SumdaBersama'
import { ERRORS_ABSEN } from '../SumdaAbsenGalat'

export const api = makeApi(ERRORS_ABSEN, 'Rekap Absen tidak tersedia di server saat ini.')

const enc = encodeURIComponent

export async function unduh(periode: string, versi: number | null) {
  const q = periode ? `?periode=${enc(periode)}${versi ? `&versi=${versi}` : ''}` : ''
  const r = await fetch(`${SUMDA_BASE}/absen/rekap/unduh${q}`, { credentials: 'same-origin', cache: 'no-store' })
  if (!r.ok) {
    const e = (r.headers.get('content-type') ?? '').includes('application/json')
      ? ((await r.json().catch(() => ({}))) as { error?: string })
      : {}
    throw Error(ERRORS_ABSEN[e.error ?? ''] ?? `Unduhan gagal (HTTP ${r.status}).`)
  }
  const nama = /filename="?([^";]+)"?/.exec(r.headers.get('content-disposition') ?? '')?.[1] ?? 'absen-rekap.xlsx'
  const url = URL.createObjectURL(await r.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = nama
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
