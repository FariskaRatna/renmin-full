import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia, UUID_RE } from '../SumdaBersama'
import type { Caps } from './tipe'
import { api } from './api'
import { DaftarView } from './DaftarView'
import { KalenderView } from './KalenderView'
import { DetailCuti } from './DetailCuti'
import '../../subbagren/Progar.css'
import '../SumdaPersonel.css'
import '../SumdaKarier.css'
import '../SumdaLayanan.css'

export default function SumdaCuti({
  tab,
  onTab,
  initialID,
  userId,
}: {
  tab?: string
  onTab: (t: 'daftar' | 'kalender') => void
  initialID?: string
  userId: string
}) {
  const [unavailable, setUnavailable] = useState(false)
  const lost = useCallback(() => setUnavailable(true), [])
  const [caps, setCaps] = useState<Caps | null>(null)
  useEffect(() => {
    api<Caps>('/cuti/capabilities')
      .then(setCaps)
      .catch((e) => {
        if (e instanceof TidakTersedia) lost()
      })
  }, [lost])
  const [openId, setOpenId] = useState<string | null>(initialID && UUID_RE.test(initialID) ? initialID : null)
  const [refresh, setRefresh] = useState(0)
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>Cuti &amp; Perizinan tidak tersedia di server saat ini.</strong>
          <p>
            Layanan ini sedang dialihkan. Data tidak hilang; coba lagi beberapa saat lagi atau hubungi admin sistem.
          </p>
        </div>
      </section>
    )
  const aktif = tab === 'kalender' ? 'kalender' : 'daftar'
  return (
    <section className="sdl-sumda">
      <p className="sdl-sumda__notice">
        Versi untuk paparan: aturan jatah, hitungan hari kerja, dan alur persetujuan masih bisa berubah setelah dibahas
        bersama pengguna.
      </p>
      <nav className="sdl-sumda__tabs" aria-label="Bagian Cuti & Perizinan">
        <button
          type="button"
          className={aktif === 'daftar' ? 'is-on' : ''}
          aria-pressed={aktif === 'daftar'}
          onClick={() => onTab('daftar')}
        >
          Daftar pengajuan
        </button>
        <button
          type="button"
          className={aktif === 'kalender' ? 'is-on' : ''}
          aria-pressed={aktif === 'kalender'}
          onClick={() => onTab('kalender')}
        >
          Kalender ketidakhadiran
        </button>
      </nav>
      {aktif === 'daftar' ? (
        <DaftarView caps={caps} onLost={lost} onOpen={setOpenId} refresh={refresh} />
      ) : (
        <KalenderView onLost={lost} onOpen={setOpenId} refresh={refresh} />
      )}
      {openId && (
        <DetailCuti
          id={openId}
          caps={caps}
          userId={userId}
          onClose={() => setOpenId(null)}
          onChanged={() => setRefresh((n) => n + 1)}
          onLost={lost}
        />
      )}
    </section>
  )
}
