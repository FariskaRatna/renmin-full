import { useState, useEffect } from 'react'
import { TidakTersedia, SUMDA_BASE } from '../SumdaBersama'
import { showToast } from '../../umum/UIFeedback'
import type { Rekap } from './tipe'
import { api, unduhBlob } from './api'
import { angka } from './Komponen'

export function RekapKendaraan({ onLost, refresh }: { onLost: () => void; refresh: number }) {
  const [d, setD] = useState<Rekap | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    api<Rekap>('/kendaraan/rekap')
      .then((r) => {
        setD(r)
        setError('')
      })
      .catch((e) => {
        if (e instanceof TidakTersedia) onLost()
        else setError((e as Error).message)
      })
  }, [onLost, refresh])
  async function unduh() {
    if (busy) return
    setBusy(true)
    try {
      showToast(
        `${await unduhBlob(`${SUMDA_BASE}/kendaraan/rekap?format=xlsx`, 'rekap-kendaraan-dinas.xlsx')} diunduh.`,
      )
    } catch (e) {
      showToast((e as Error).message, 'error')
    } finally {
      setBusy(false)
    }
  }
  if (error)
    return (
      <p className="sdl-progar__error" role="alert">
        {error}
      </p>
    )
  if (!d)
    return (
      <p className="sdl-sumda__muted" aria-live="polite">
        Memuat rekap…
      </p>
    )
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <span className="sdl-sumda__muted">
          Kendaraan yang belum dihapus. Berkas Excel berisi sheet Rekap dan sheet Daftar R4/R2 berformat DATA R4 (bisa
          diimpor ulang); unduhan dicatat di audit.
        </span>
        <span className="sdl-sumda__grow" />
        <button type="button" className="btn" disabled={busy} onClick={() => void unduh()}>
          {busy ? 'Mengunduh…' : 'Unduh Excel'}
        </button>
      </div>
      <dl className="sdl-sumda__summary" aria-label="Ringkasan kendaraan">
        <div>
          <dt>Jumlah kendaraan</dt>
          <dd>{angka(d.total)}</dd>
          <small>
            R2 {angka(d.perGolongan.R2)} · R4 {angka(d.perGolongan.R4)}
          </small>
        </div>
        <div>
          <dt>Luar Satker</dt>
          <dd>{angka(d.luarSatker)}</dd>
          <small>Dipegang di luar satker</small>
        </div>
        <div className={d.tanpaNup ? 'is-attention' : ''}>
          <dt>Belum ber-NUP</dt>
          <dd>{angka(d.tanpaNup)}</dd>
          <small>Kode Barang/NUP kosong</small>
        </div>
      </dl>
      <div className="sdl-sumda__split">
        <section className="panel sdl-sumda__block" aria-labelledby="kendaraan-rekap-sub">
          <header>
            <h2 id="kendaraan-rekap-sub">Per subsatker</h2>
          </header>
          {d.perSubsatker.length === 0 ? (
            <p className="sdl-sumda__muted">Belum ada data.</p>
          ) : (
            <div className="table-scroll">
              <table className="data-table sdl-sumda__table">
                <thead>
                  <tr>
                    <th>Subsatker</th>
                    <th className="is-num">R2</th>
                    <th className="is-num">R4</th>
                    <th className="is-num">Jumlah</th>
                  </tr>
                </thead>
                <tbody>
                  {d.perSubsatker.map((s) => (
                    <tr key={s.subsatker}>
                      <td>{s.subsatker || <span className="sdl-sumda__muted">(tanpa subsatker)</span>}</td>
                      <td className="is-num sdl-sumda__mono">{angka(s.R2)}</td>
                      <td className="is-num sdl-sumda__mono">{angka(s.R4)}</td>
                      <td className="is-num sdl-sumda__mono">
                        <strong>{angka(s.total)}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="panel sdl-sumda__block" aria-labelledby="kendaraan-rekap-jenis">
          <header>
            <h2 id="kendaraan-rekap-jenis">Per jenis</h2>
          </header>
          {d.perJenis.length === 0 ? (
            <p className="sdl-sumda__muted">Belum ada data.</p>
          ) : (
            <div className="table-scroll">
              <table className="data-table sdl-sumda__table">
                <thead>
                  <tr>
                    <th>Gol.</th>
                    <th>Jenis</th>
                    <th className="is-num">Jumlah</th>
                  </tr>
                </thead>
                <tbody>
                  {d.perJenis.map((j) => (
                    <tr key={`${j.golongan}:${j.jenis}`}>
                      <td className="sdl-sumda__mono">{j.golongan}</td>
                      <td>{j.jenis}</td>
                      <td className="is-num sdl-sumda__mono">{angka(j.jumlah)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <table className="sdl-sumda__bars sdl-r5h32__bars--label">
            <caption>Per kondisi</caption>
            <tbody>
              {d.perKondisi.map((k) => (
                <tr key={k.kondisi}>
                  <th scope="row">{k.kondisi}</th>
                  <td>
                    <span
                      className="sdl-sumda__bar"
                      style={{ width: `${(k.jumlah / Math.max(1, ...d.perKondisi.map((x) => x.jumlah))) * 100}%` }}
                    />
                  </td>
                  <td className="is-num sdl-sumda__mono">{angka(k.jumlah)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </>
  )
}
