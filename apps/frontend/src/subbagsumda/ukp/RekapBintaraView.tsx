import { useState, useEffect } from 'react'
import { TidakTersedia } from '../SumdaBersama'
import type { RekapBintara } from './tipe'
import { api } from './api'
import { angka } from './format'

export function RekapBintaraView({ dari, onLost }: { dari: number; onLost: () => void }) {
  const [data, setData] = useState<RekapBintara | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api<RekapBintara>(`/ukp/bintara/rekap?dari=${dari}`)
      .then((d) => {
        setData(d)
        setError('')
      })
      .catch((e) => {
        if (e instanceof TidakTersedia) onLost()
        else setError((e as Error).message)
      })
  }, [dari, onLost])
  return (
    <section className="sdl-ukp__bagian" aria-labelledby="ukp-rekap-bintara">
      <h3 id="ukp-rekap-bintara">Rekap UKP bintara</h3>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      <div className="panel table-panel">
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table sdl-ukp__rekap">
            <caption className="sdl-sumda__sr">
              Jumlah UKP bintara per transisi pangkat, reguler dan dengan percepatan
            </caption>
            <thead>
              <tr>
                <th rowSpan={2} scope="col">
                  Transisi
                </th>
                {data?.tahun.map((y) => (
                  <th key={y} colSpan={2} scope="colgroup" className="sdl-ukp__tahun">
                    {y}
                  </th>
                ))}
              </tr>
              <tr>
                {data?.tahun.map((y) => [
                  <th key={`${y}r`} scope="col" className="is-num sdl-ukp__awal">
                    Reguler
                  </th>,
                  <th key={`${y}p`} scope="col" className="is-num">
                    Dengan percepatan
                  </th>,
                ])}
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={9} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : (
                data.baris.map((b) => (
                  <tr key={b.transisi}>
                    <th scope="row">
                      {b.asal}{' '}
                      <span className="sdl-sumda__muted" aria-label="ke">
                        →
                      </span>{' '}
                      {b.tujuan}
                    </th>
                    {b.perTahun.map((t) => [
                      <td key={`${t.tahun}r`} className="is-num sdl-sumda__mono sdl-ukp__awal">
                        {angka(t.reguler)}
                      </td>,
                      <td key={`${t.tahun}p`} className="is-num sdl-sumda__mono">
                        <strong>{angka(t.percepatan)}</strong>
                      </td>,
                    ])}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      {data && (
        <div className="sdl-ukp__catatan">
          <p className="sdl-sumda__rule">
            Reguler = bintara yang TMT reguler jatuh di tahun itu. Dengan percepatan = memakai tanggal percepatan bila
            berhak (sama dengan reguler bila tidak). Tanpa RILL/DSP untuk bintara.
            {data.catatan.dataKurang > 0 && ` ${angka(data.catatan.dataKurang)} bintara data kurang (tidak dihitung).`}
          </p>
          <details className="sdl-sumda__lipat">
            <summary>Aturan UKP bintara</summary>
            <ul className="sdl-ukp__aturan">
              {data.aturan.map((a) => (
                <li key={a.kode}>
                  <span className="sdl-sumda__mono">{a.kode}.</span> {a.teks}
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}
    </section>
  )
}
