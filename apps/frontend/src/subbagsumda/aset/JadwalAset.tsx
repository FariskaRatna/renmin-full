import { useState, useEffect } from 'react'
import { TidakTersedia, tgl } from '../SumdaBersama'
import type { Tahap, Aset } from './tipe'
import { api } from './api'
import { TahapBadge } from './Komponen'

export function JadwalAset({
  onLost,
  onOpen,
  refresh,
}: {
  onLost: () => void
  onOpen: (id: string) => void
  refresh: number
}) {
  const [tahap, setTahap] = useState<Tahap | ''>('')
  const [data, setData] = useState<{ ringkas: Record<Tahap, number>; items: Aset[] } | null>(null)
  useEffect(() => {
    api<{ ringkas: Record<Tahap, number>; items: Aset[] }>(`/aset/jadwal${tahap ? `?tahap=${tahap}` : ''}`)
      .then(setData)
      .catch((e) => {
        if (e instanceof TidakTersedia) onLost()
      })
  }, [tahap, onLost, refresh])
  return (
    <>
      <nav className="sdl-sumda__tabs" aria-label="Saring tahap pemeliharaan">
        <button
          type="button"
          className={tahap === '' ? 'is-on' : ''}
          aria-pressed={tahap === ''}
          onClick={() => setTahap('')}
        >
          Semua
        </button>
        <button
          type="button"
          className={tahap === 'H-14' ? 'is-on' : ''}
          aria-pressed={tahap === 'H-14'}
          onClick={() => setTahap('H-14')}
        >
          H-14 <span>{data?.ringkas['H-14'] ?? '–'}</span>
        </button>
        <button
          type="button"
          className={tahap === 'JATUH_TEMPO' ? 'is-on' : ''}
          aria-pressed={tahap === 'JATUH_TEMPO'}
          onClick={() => setTahap('JATUH_TEMPO')}
        >
          Jatuh tempo <span>{data?.ringkas.JATUH_TEMPO ?? '–'}</span>
        </button>
      </nav>
      <p className="sdl-sumda__rule">
        Dihitung dari jadwal pemeliharaan (WIB) untuk aset Aktif/Pemeliharaan: H-14 = 1–14 hari lagi, Jatuh tempo = hari
        ini atau terlewat.
      </p>
      <div className="panel table-panel">
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table">
            <thead>
              <tr>
                <th>Aset</th>
                <th>Lokasi</th>
                <th className="is-num">Jadwal</th>
                <th>Tahap</th>
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={4} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={4} className="sdl-sumda__empty">
                    <strong>Tidak ada pemeliharaan yang mendekat.</strong>
                  </td>
                </tr>
              ) : (
                data.items.map((a) => (
                  <tr key={a.id} className="sdl-sumda__click" onClick={() => onOpen(a.id)}>
                    <td>
                      <div className="sdl-sumda__who">
                        <strong>{a.nama}</strong>
                        <span className="sdl-sumda__mono">{a.kodeBmn}</span>
                      </div>
                    </td>
                    <td>{a.lokasi || '—'}</td>
                    <td className="is-num sdl-sumda__mono">{tgl(a.jadwalPemeliharaan)}</td>
                    <td>
                      <TahapBadge t={a.tahap} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
