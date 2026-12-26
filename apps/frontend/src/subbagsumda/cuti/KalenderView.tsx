import { useState, useEffect } from 'react'
import { TidakTersedia, BULAN } from '../SumdaBersama'
import { hariIniWib } from './format'
import type { Kalender } from './tipe'
import { api } from './api'
import { JENIS_CUTI } from './konstanta'

export function KalenderView({
  onLost,
  onOpen,
  refresh,
}: {
  onLost: () => void
  onOpen: (id: string) => void
  refresh: number
}) {
  const [bulan, setBulan] = useState(() => hariIniWib().slice(0, 7))
  const [data, setData] = useState<Kalender | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    setData(null)
    api<Kalender>(`/cuti/kalender?bulan=${bulan}`)
      .then((r) => {
        setData(r)
        setError('')
      })
      .catch((e) => {
        if (e instanceof TidakTersedia) onLost()
        else setError((e as Error).message)
      })
  }, [bulan, onLost, refresh])
  const geser = (n: number) => {
    const [y, m] = bulan.split('-').map(Number)
    const d = new Date(Date.UTC(y, m - 1 + n, 1))
    setBulan(d.toISOString().slice(0, 7))
  }
  const hariIni = hariIniWib()
  const awal = data ? (new Date(`${data.hari[0].tanggal}T00:00:00Z`).getUTCDay() + 6) % 7 : 0
  return (
    <div className="panel sdl-layanan__kalender">
      <div className="sdl-sumda__toolbar">
        <button type="button" className="btn" onClick={() => geser(-1)} aria-label="Bulan sebelumnya">
          ‹
        </button>
        <strong className="sdl-layanan__bulan">
          {BULAN[Number(bulan.slice(5, 7)) - 1]} {bulan.slice(0, 4)}
        </strong>
        <button type="button" className="btn" onClick={() => geser(1)} aria-label="Bulan berikutnya">
          ›
        </button>
        <button type="button" className="btn" onClick={() => setBulan(hariIniWib().slice(0, 7))}>
          Bulan ini
        </button>
        <span className="sdl-sumda__grow" />
        <span className="sdl-layanan__legenda">
          <i className="is-disetujui" /> Disetujui/Selesai <i className="is-diproses" /> Belum diputus
        </span>
      </div>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      {data?.terpotong && (
        <p className="sdl-sumda__notice is-warn">Lebih dari 1000 cuti di bulan ini; sebagian tidak ditampilkan.</p>
      )}
      <div className="sdl-layanan__grid" role="grid" aria-label={`Kalender cuti ${bulan}`}>
        {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((h) => (
          <div key={h} className="sdl-layanan__hari" role="columnheader">
            {h}
          </div>
        ))}
        {Array.from({ length: awal }, (_, i) => (
          <div key={`k${i}`} className="sdl-layanan__sel is-kosong" />
        ))}
        {data === null ? (
          <div className="sdl-sumda__muted">Memuat…</div>
        ) : (
          data.hari.map((h, i) => {
            const libur = (awal + i) % 7 >= 5
            return (
              <div
                key={h.tanggal}
                role="gridcell"
                className={`sdl-layanan__sel${libur ? ' is-libur' : ''}${h.tanggal === hariIni ? ' is-hariini' : ''}`}
              >
                <span className="sdl-layanan__tgl">{Number(h.tanggal.slice(8))}</span>
                {h.items.slice(0, 3).map((x) => (
                  <button
                    key={x.id}
                    type="button"
                    className={`sdl-layanan__cuti ${x.status === 'Diproses' ? 'is-diproses' : 'is-disetujui'}`}
                    title={`${x.nama} · ${JENIS_CUTI[x.jenis] ?? x.jenis} · ${x.status}`}
                    onClick={() => onOpen(x.id)}
                  >
                    {x.nama}
                  </button>
                ))}
                {h.items.length > 3 && <small className="sdl-sumda__muted">+{h.items.length - 3} lagi</small>}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
