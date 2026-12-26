import { type ReactNode, useState, useCallback } from 'react'
import SumdaPersonelImpor from '../SumdaPersonelImpor'
import type { Mode, SumdaNav } from './tipe'
import { DashboardView } from './DashboardView'
import { PensiunView } from './PensiunView'
import { MasterView } from './MasterView'
import '../../subbagren/Progar.css'
import '../SumdaPersonel.css'

export default function SumdaPersonel({
  mode,
  tab,
  initialID,
  onNavigate,
  legacy,
}: {
  mode: Mode
  tab?: string
  initialID?: string
  onNavigate: SumdaNav
  legacy?: ReactNode
}) {
  const [unavailable, setUnavailable] = useState(false)
  const [showLegacy, setShowLegacy] = useState(false)
  const lost = useCallback(() => setUnavailable(true), [])
  if (unavailable) {
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>Master Personel tidak tersedia di server saat ini.</strong>
          <p>
            Layanan ini sedang dialihkan. Data personel tidak hilang; coba lagi beberapa saat lagi atau hubungi admin
            sistem.
          </p>
          {legacy && (
            <button type="button" className="btn" onClick={() => setShowLegacy((v) => !v)}>
              {showLegacy ? 'Sembunyikan' : 'Buka'} data registry lama (darurat)
            </button>
          )}
        </div>
        {showLegacy && legacy}
      </section>
    )
  }
  return mode === 'dashboard' ? (
    <DashboardView onNavigate={onNavigate} onLost={lost} />
  ) : mode === 'pensiun' ? (
    <PensiunView onNavigate={onNavigate} onLost={lost} />
  ) : tab === 'impor' ? (
    <SumdaPersonelImpor onBack={() => onNavigate('personel')} onLost={lost} />
  ) : (
    <MasterView initialID={initialID} onLost={lost} onNavigate={onNavigate} />
  )
}
