import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia, UUID_RE } from '../../subbagsumda/SumdaBersama'
import { showToast } from '../../umum/UIFeedback'
import type { NavPeraturan, Caps } from './tipe'
import { useMenu } from './menu'
import { DetailDokumen } from './DetailDokumen'
import { DaftarDokumen } from './DaftarDokumen'

export function HalamanPeraturan({ initialID, onNavigate }: { initialID?: string; onNavigate: NavPeraturan }) {
  const m = useMenu()
  const [caps, setCaps] = useState<Caps | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const lost = useCallback(() => setUnavailable(true), [])
  useEffect(() => {
    m.api<Caps>(`/${m.path}/capabilities`)
      .then(setCaps)
      .catch((e) => {
        if (e instanceof TidakTersedia) lost()
        else showToast((e as Error).message, 'error')
      })
  }, [lost, m])
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>{m.tidakTersedia}</strong>
          <p>Data tidak hilang; coba lagi beberapa saat lagi atau hubungi admin sistem.</p>
        </div>
      </section>
    )
  if (caps && !caps.canRead)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice" role="note">
          <strong>Akun ini tidak memegang hak baca {m.nama}.</strong>
          <p>Menu Subbagbinfung lain tetap bisa dibuka dari menu samping.</p>
        </div>
      </section>
    )
  if (!caps)
    return (
      <p className="sdl-sumda__muted" aria-live="polite">
        Memuat…
      </p>
    )
  const id = initialID && UUID_RE.test(initialID) ? initialID : undefined
  if (id) return <DetailDokumen key={id} id={id} caps={caps} onNavigate={onNavigate} onLost={lost} />
  return <DaftarDokumen caps={caps} onNavigate={onNavigate} onLost={lost} />
}
