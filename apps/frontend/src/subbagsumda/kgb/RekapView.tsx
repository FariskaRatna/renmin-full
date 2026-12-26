import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia } from '../SumdaBersama'
import type { Rekap } from './tipe'
import { api } from './api'
import { angka } from './format'

export function RekapView({ onLost }: { onLost: () => void }) {
  const [tahun, setTahun] = useState<number | null>(null)
  const [data, setData] = useState<Rekap | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    try {
      setData(await api<Rekap>(`/kgb/rekap${tahun ? `?tahun=${tahun}` : ''}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [tahun, onLost])
  useEffect(() => {
    void load()
  }, [load])
  const tengah = data?.tahun[1] ?? new Date().getFullYear()
  const sel = (n: number) => (n === 0 ? <span className="sdl-sumda__muted">–</span> : angka(n))
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <label>
          <span>Tahun tengah</span>
          <select value={tengah} disabled={!data} onChange={(e) => setTahun(Number(e.target.value))}>
            {Array.from({ length: 9 }, (_, i) => new Date().getFullYear() + 2 - i).map((y) => (
              <option key={y} value={y}>
                {y - 1}–{y + 1}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      <div className="panel table-panel">
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table sdl-kgb__rekap">
            <caption className="sdl-sumda__sr">
              Rekap KGB selesai per pangkat, {data?.tahun[0]}–{data?.tahun[2]}
            </caption>
            <thead>
              <tr>
                <th scope="col">Pangkat/golongan</th>
                {data?.tahun.map((y) => (
                  <th key={y} scope="col" className="is-num">
                    {y}
                  </th>
                ))}
                <th scope="col" className="is-num">
                  Jumlah
                </th>
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={5} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : data.kelompok.length === 0 ? (
                <tr>
                  <td colSpan={5} className="sdl-sumda__empty">
                    <strong>
                      Belum ada KGB di register untuk {data.tahun[0]}–{data.tahun[2]}.
                    </strong>
                  </td>
                </tr>
              ) : (
                data.kelompok.map((k) => [
                  <tr key={k.kode} className="sdl-kgb__kelompok">
                    <th scope="colgroup" colSpan={5}>
                      {k.kode}
                    </th>
                  </tr>,
                  ...k.baris.map((b) => (
                    <tr key={`${k.kode}-${b.pangkatKode}`}>
                      <th scope="row">{b.label}</th>
                      {b.perTahun.map((n, i) => (
                        <td key={i} className="is-num sdl-sumda__mono">
                          {sel(n)}
                        </td>
                      ))}
                      <td className="is-num sdl-sumda__mono">
                        <strong>{angka(b.total)}</strong>
                      </td>
                    </tr>
                  )),
                  <tr key={`${k.kode}-sub`} className="sdl-kgb__subtotal">
                    <th scope="row">Jumlah {k.kode}</th>
                    {k.subtotal.perTahun.map((n, i) => (
                      <td key={i} className="is-num sdl-sumda__mono">
                        {angka(n)}
                      </td>
                    ))}
                    <td className="is-num sdl-sumda__mono">{angka(k.subtotal.total)}</td>
                  </tr>,
                ])
              )}
            </tbody>
            {data && data.kelompok.length > 0 && (
              <tfoot>
                <tr className="sdl-kgb__total">
                  <th scope="row">Jumlah seluruhnya</th>
                  {data.total.perTahun.map((n, i) => (
                    <td key={i} className="is-num sdl-sumda__mono">
                      {angka(n)}
                    </td>
                  ))}
                  <td className="is-num sdl-sumda__mono">{angka(data.total.total)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
      <p className="sdl-sumda__rule">
        Jumlah KGB selesai di register per tahun SK gaji (atau tahun TMT bila SK gaji belum diisi
        {data && data.tanpaSkGaji > 0
          ? `; ${angka(data.tanpaSkGaji)} KGB di rentang ini belum punya tanggal SK gaji`
          : ''}
        ). Polri dikelompokkan PATI/PAMEN/PAMA/BINTARA/TAMTAMA, PNS menurut golongan (PEMBINA/PENATA/PENGATUR/JURU).
      </p>
    </>
  )
}
