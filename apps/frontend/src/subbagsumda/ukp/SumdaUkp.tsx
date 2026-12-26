import { useState, useCallback } from 'react'
import type { Tab } from './tipe'
import { useHak } from './api'
import { PrediksiView } from './PrediksiView'
import { BintaraView } from './BintaraView'
import { BerkasView } from './BerkasView'
import { RekapView } from './RekapView'
import '../../subbagren/Progar.css'
import '../SumdaPersonel.css'
import '../SumdaAnimoUkp.css'

export default function SumdaUkp({ tab, onTab }: { tab?: string; onTab: (t: Tab) => void }) {
  const [unavailable, setUnavailable] = useState(false)
  const lost = useCallback(() => setUnavailable(true), [])
  const hak = useHak(lost)
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>Prediksi &amp; Rekap UKP tidak tersedia di server saat ini.</strong>
          <p>Layanan ini sedang dialihkan. Data Master Personel tidak terpengaruh; coba lagi beberapa saat lagi.</p>
        </div>
      </section>
    )
  const aktif: Tab = tab === 'rekap' || tab === 'bintara' || tab === 'berkas' ? tab : 'prediksi'
  const TABS: [Tab, string][] = [
    ['prediksi', 'Perwira'],
    ['bintara', 'Bintara'],
    ['rekap', 'Rekap UKP'],
    ['berkas', 'Berkas UKP'],
  ]
  return (
    <section className="sdl-sumda">
      <nav className="sdl-sumda__tabs" aria-label="Bagian UKP">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={aktif === id ? 'is-on' : ''}
            aria-pressed={aktif === id}
            onClick={() => onTab(id)}
          >
            {label}
          </button>
        ))}
      </nav>
      {aktif === 'prediksi' ? (
        <PrediksiView onLost={lost} ekspor={hak?.ekspor === true} />
      ) : aktif === 'bintara' ? (
        <BintaraView onLost={lost} ekspor={hak?.eksporBintara === true} />
      ) : aktif === 'berkas' ? (
        <BerkasView onLost={lost} hak={hak} />
      ) : (
        <RekapView onLost={lost} hak={hak} />
      )}
    </section>
  )
}
