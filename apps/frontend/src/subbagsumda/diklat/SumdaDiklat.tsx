import { type ReactNode, useState, useCallback } from 'react'
import { KegiatanView } from './KegiatanView'
import { KompetensiView } from './KompetensiView'
import '../../subbagren/Progar.css'
import '../SumdaPersonel.css'
import '../SumdaKarier.css'
import '../SumdaDiklat.css'

export default function SumdaDiklat({
  tab,
  onTab,
  initialID,
  userId,
  legacy,
}: {
  tab?: string
  onTab: (t: 'kegiatan' | 'kompetensi') => void
  initialID?: string
  userId: string
  legacy?: ReactNode
}) {
  const [unavailable, setUnavailable] = useState(false)
  const [showLegacy, setShowLegacy] = useState(false)
  const lost = useCallback(() => setUnavailable(true), [])
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>Diklat &amp; Kompetensi tidak tersedia di server saat ini.</strong>
          <p>
            Layanan ini sedang dialihkan. Data tidak hilang; coba lagi beberapa saat lagi atau hubungi admin sistem.
          </p>
          {legacy && (
            <button type="button" className="btn" onClick={() => setShowLegacy((v) => !v)}>
              {showLegacy ? 'Sembunyikan' : 'Buka'} data registry pendidikan lama (darurat)
            </button>
          )}
        </div>
        {showLegacy && legacy}
      </section>
    )
  const aktif = tab === 'kompetensi' ? 'kompetensi' : 'kegiatan'
  return (
    <section className="sdl-sumda">
      <nav className="sdl-sumda__tabs" aria-label="Bagian Diklat & Kompetensi">
        <button
          type="button"
          className={aktif === 'kegiatan' ? 'is-on' : ''}
          aria-pressed={aktif === 'kegiatan'}
          onClick={() => onTab('kegiatan')}
        >
          Kegiatan diklat
        </button>
        <button
          type="button"
          className={aktif === 'kompetensi' ? 'is-on' : ''}
          aria-pressed={aktif === 'kompetensi'}
          onClick={() => onTab('kompetensi')}
        >
          Kompetensi
        </button>
      </nav>
      {aktif === 'kegiatan' ? (
        <KegiatanView initialID={initialID} userId={userId} onLost={lost} onKompetensi={() => onTab('kompetensi')} />
      ) : (
        <KompetensiView initialID={initialID} userId={userId} onLost={lost} />
      )}
    </section>
  )
}
