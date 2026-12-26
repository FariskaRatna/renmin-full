import { useState, useEffect } from 'react'
import { TidakTersedia, tgl } from '../SumdaBersama'
import type { JenisJadwal, Jadwal } from './tipe'
import { api } from './api'
import { JADWAL_LABEL } from './konstanta'
import { sisaTeks, TahapKendaraan, judulKendaraan, teksPemegang } from './Komponen'

export function JadwalKendaraan({
  onLost,
  onOpen,
  refresh,
}: {
  onLost: () => void
  onOpen: (id: string) => void
  refresh: number
}) {
  const [jenis, setJenis] = useState<JenisJadwal | ''>('')
  const [data, setData] = useState<Jadwal | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api<Jadwal>('/kendaraan/jadwal')
      .then((d) => {
        setData(d)
        setError('')
      })
      .catch((e) => {
        if (e instanceof TidakTersedia) onLost()
        else setError((e as Error).message)
      })
  }, [onLost, refresh])
  const jumlah = (j: JenisJadwal) => (data ? Object.values(data.ringkas[j]).reduce((a, b) => a + b, 0) : null)
  const items = (data?.items ?? []).filter((i) => !jenis || i.jenisJadwal === jenis)
  return (
    <>
      <nav className="sdl-sumda__tabs" aria-label="Saring jenis jadwal">
        <button
          type="button"
          className={jenis === '' ? 'is-on' : ''}
          aria-pressed={jenis === ''}
          onClick={() => setJenis('')}
        >
          Semua
        </button>
        {(['pajak', 'stnk', 'servis'] as JenisJadwal[]).map((j) => (
          <button
            type="button"
            key={j}
            className={jenis === j ? 'is-on' : ''}
            aria-pressed={jenis === j}
            onClick={() => setJenis(j)}
          >
            {JADWAL_LABEL[j]} <span>{jumlah(j) ?? '–'}</span>
          </button>
        ))}
      </nav>
      {data && (
        <p className="sdl-sumda__rule">
          Pajak: <strong className="sdl-sumda__mono">{data.ringkas.pajak.JATUH_TEMPO}</strong> jatuh tempo,{' '}
          <span className="sdl-sumda__mono">{data.ringkas.pajak['H-30']}</span> dalam 30 hari · STNK:{' '}
          <strong className="sdl-sumda__mono">{data.ringkas.stnk.JATUH_TEMPO}</strong> jatuh tempo,{' '}
          <span className="sdl-sumda__mono">{data.ringkas.stnk['H-30']}</span> dalam 30 hari · Servis:{' '}
          <strong className="sdl-sumda__mono">{data.ringkas.servis.JATUH_TEMPO}</strong> jatuh tempo,{' '}
          <span className="sdl-sumda__mono">{data.ringkas.servis['H-14']}</span> dalam 14 hari. Dihitung (WIB) untuk
          kendaraan Aktif/Perbaikan; tanggal yang kosong tidak diberi tanda.
        </p>
      )}
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      <div className="panel table-panel">
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table">
            <thead>
              <tr>
                <th className="is-num">Tanggal</th>
                <th>Jadwal</th>
                <th>Kendaraan</th>
                <th>Nopol dinas</th>
                <th>Pemegang</th>
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={5} className="sdl-sumda__muted">
                    {error ? '—' : 'Memuat…'}
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="sdl-sumda__empty">
                    <strong>Tidak ada jadwal yang mendekat.</strong>
                  </td>
                </tr>
              ) : (
                items.map((i) => (
                  <tr
                    key={`${i.jenisJadwal}:${i.kendaraan.id}`}
                    className="sdl-sumda__click"
                    onClick={() => onOpen(i.kendaraan.id)}
                  >
                    <td className="is-num sdl-sumda__mono">
                      {tgl(i.tanggal)}
                      <small className="sdl-sumda__sub">{sisaTeks(i.sisaHari)}</small>
                    </td>
                    <td>
                      <TahapKendaraan jenis={i.jenisJadwal} t={i.tahap} />
                    </td>
                    <td>
                      <div className="sdl-sumda__who">
                        <strong>{judulKendaraan(i.kendaraan)}</strong>
                        <span className="sdl-sumda__mono">{i.kendaraan.golongan}</span>
                      </div>
                    </td>
                    <td className="sdl-sumda__mono">{i.kendaraan.nopolDinas || '—'}</td>
                    <td>{teksPemegang(i.kendaraan.pemegang) || <span className="sdl-sumda__muted">—</span>}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      {data && data.items.length >= 500 && (
        <p className="sdl-sumda__muted">Hanya 500 jadwal terdekat yang ditampilkan.</p>
      )}
    </>
  )
}
