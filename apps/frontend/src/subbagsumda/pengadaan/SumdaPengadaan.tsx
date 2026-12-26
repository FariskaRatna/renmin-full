import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia, UUID_RE } from '../SumdaBersama'
import type { ViewPengadaan, NavPengadaan, Caps } from './tipe'
import { api } from './api'
import { DetailPaket } from './DetailPaket'
import { DaftarPaket } from './DaftarPaket'
import { Rekap } from './Rekap'
import { Dashboard } from './Dashboard'
import '../../subbagren/Progar.css'
import '../SumdaPersonel.css'
import '../SumdaKarier.css'
import '../SumdaKinerjaAset.css'
import '../SumdaPengadaan.css'

export default function SumdaPengadaan({
  view,
  tab,
  initialID,
  onNavigate,
}: {
  view: ViewPengadaan
  tab?: string
  initialID?: string
  onNavigate: NavPengadaan
}) {
  const [caps, setCaps] = useState<Caps | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const lost = useCallback(() => setUnavailable(true), [])
  useEffect(() => {
    api<Caps>('/pengadaan/capabilities')
      .then(setCaps)
      .catch((e) => {
        if (e instanceof TidakTersedia) lost()
      })
  }, [lost])
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>Modul Pengadaan tidak tersedia di server saat ini.</strong>
          <p>Data tidak hilang; coba lagi beberapa saat lagi atau hubungi admin sistem.</p>
        </div>
      </section>
    )
  if (caps && !caps.canRead)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice" role="note">
          <strong>Akun ini tidak memegang hak baca Pengadaan.</strong>
          <p>Persuratan &amp; Arsip tetap bisa dibuka dari menu samping.</p>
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
  if (view === 'paket' && id)
    return <DetailPaket key={id} id={id} caps={caps} tab={tab} onNavigate={onNavigate} onLost={lost} />
  if (view === 'paket')
    return <DaftarPaket key={tab ?? ''} caps={caps} tab={tab} onNavigate={onNavigate} onLost={lost} />
  if (view === 'rekap') return <Rekap caps={caps} onNavigate={onNavigate} onLost={lost} />
  return <Dashboard caps={caps} onNavigate={onNavigate} onLost={lost} />
}
