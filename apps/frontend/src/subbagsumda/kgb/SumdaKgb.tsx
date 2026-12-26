import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia } from '../SumdaBersama'
import SumdaKgbImpor from '../SumdaKgbImpor'
import type { TabKgb, Hak } from './tipe'
import { api } from './api'
import { JadwalView } from './JadwalView'
import { RegisterView } from './RegisterView'
import { RekapView } from './RekapView'
import '../../subbagren/Progar.css'
import '../SumdaPersonel.css'
import '../SumdaKarier.css'
import '../SumdaLayanan.css'
import '../SumdaAnimoUkp.css'
import '../SumdaKgb.css'

export default function SumdaKgb({ tab, onTab }: { tab?: string; onTab: (t: TabKgb) => void }) {
  const [unavailable, setUnavailable] = useState(false)
  const [hak, setHak] = useState<Hak | null>(null)
  const lost = useCallback(() => setUnavailable(true), [])
  useEffect(() => {
    api<Hak>('/kgb/capabilities')
      .then(setHak)
      .catch((e) => {
        if (e instanceof TidakTersedia) lost()
      })
  }, [lost])
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>KGB tidak tersedia di server saat ini.</strong>
          <p>Layanan ini sedang dialihkan. Data Master Personel tidak terpengaruh; coba lagi beberapa saat lagi.</p>
        </div>
      </section>
    )
  if (hak && !hak.canRead)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice" role="status">
          <strong>Akun ini belum memiliki akses KGB.</strong>
          <p>Hubungi administrator untuk hak baca KGB Subbagsumda.</p>
        </div>
      </section>
    )
  const aktif: TabKgb =
    tab === 'register' ? 'register' : tab === 'rekap' ? 'rekap' : tab === 'impor' && hak?.canImport ? 'impor' : 'jadwal'
  const tombol = (t: TabKgb, label: string) => (
    <button type="button" className={aktif === t ? 'is-on' : ''} aria-pressed={aktif === t} onClick={() => onTab(t)}>
      {label}
    </button>
  )
  return (
    <section className="sdl-sumda">
      <nav className="sdl-sumda__tabs" aria-label="Bagian KGB">
        {tombol('jadwal', 'Jadwal')}
        {tombol('register', 'Register KGB selesai')}
        {tombol('rekap', 'Rekap')}
        {hak?.canImport && tombol('impor', 'Impor RAKAP')}
      </nav>
      {aktif === 'jadwal' ? (
        <JadwalView onLost={lost} hak={hak} />
      ) : aktif === 'register' ? (
        <RegisterView onLost={lost} hak={hak} onImpor={() => onTab('impor')} />
      ) : aktif === 'rekap' ? (
        <RekapView onLost={lost} />
      ) : (
        <SumdaKgbImpor onSelesai={() => onTab('register')} onLost={lost} />
      )}
    </section>
  )
}
