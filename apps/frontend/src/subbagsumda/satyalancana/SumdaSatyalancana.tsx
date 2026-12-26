import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia } from '../SumdaBersama'
import type { TabSl, Hak } from './tipe'
import { api } from './api'
import { CalonView } from './CalonView'
import { RegisterView } from './RegisterView'
import { RekapView } from './RekapView'
import '../../subbagren/Progar.css'
import '../SumdaPersonel.css'
import '../SumdaKarier.css'
import '../SumdaLayanan.css'
import '../SumdaAnimoUkp.css'
import '../SumdaKgb.css'
import '../SumdaSatyalancana.css'

export default function SumdaSatyalancana({ tab, onTab }: { tab?: string; onTab: (t: TabSl) => void }) {
  const [unavailable, setUnavailable] = useState(false)
  const [hak, setHak] = useState<Hak | null>(null)
  const lost = useCallback(() => setUnavailable(true), [])
  useEffect(() => {
    api<Hak>('/satyalancana/capabilities')
      .then(setHak)
      .catch((e) => {
        if (e instanceof TidakTersedia) lost()
      })
  }, [lost])
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>Satyalancana tidak tersedia di server saat ini.</strong>
          <p>Layanan ini sedang dialihkan. Data Master Personel tidak terpengaruh; coba lagi beberapa saat lagi.</p>
        </div>
      </section>
    )
  if (hak && !hak.canRead)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice" role="status">
          <strong>Akun ini belum memiliki akses Satyalancana.</strong>
          <p>Hubungi administrator untuk hak baca Satyalancana Subbagsumda.</p>
        </div>
      </section>
    )
  const aktif: TabSl = tab === 'register' ? 'register' : tab === 'rekap' ? 'rekap' : 'calon'
  const tombol = (t: TabSl, label: string) => (
    <button type="button" className={aktif === t ? 'is-on' : ''} aria-pressed={aktif === t} onClick={() => onTab(t)}>
      {label}
    </button>
  )
  return (
    <section className="sdl-sumda">
      <nav className="sdl-sumda__tabs" aria-label="Bagian Satyalancana">
        {tombol('calon', 'Calon')}
        {tombol('register', 'Register penerimaan')}
        {tombol('rekap', 'Rekap')}
      </nav>
      {aktif === 'calon' ? (
        <CalonView onLost={lost} hak={hak} />
      ) : aktif === 'register' ? (
        <RegisterView onLost={lost} hak={hak} />
      ) : (
        <RekapView onLost={lost} hak={hak} />
      )}
    </section>
  )
}
