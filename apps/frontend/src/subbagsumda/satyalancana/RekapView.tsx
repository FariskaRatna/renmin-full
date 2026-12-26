import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia } from '../SumdaBersama'
import type { Hak, Rekap } from './tipe'
import { api } from './api'
import { angka } from './format'
import { JENIS } from './konstanta'

export function RekapView({ onLost, hak }: { onLost: () => void; hak: Hak | null }) {
  const tahunIni = hak?.tahunIni ?? new Date().getFullYear()
  const [tahun, setTahun] = useState<number | null>(null)
  const [data, setData] = useState<Rekap | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    try {
      setData(await api<Rekap>(`/satyalancana/rekap${tahun ? `?tahun=${tahun}` : ''}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [tahun, onLost])
  useEffect(() => {
    void load()
  }, [load])
  const tengah = data?.tahun[1] ?? tahunIni
  const sel = (n: number) => (n === 0 ? <span className="sdl-sumda__muted">–</span> : angka(n))
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <label>
          <span>Tahun tengah</span>
          <select value={tengah} disabled={!data} onChange={(e) => setTahun(Number(e.target.value))}>
            {Array.from({ length: 9 }, (_, i) => tahunIni + 2 - i).map((y) => (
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
      <div className="sdl-sl__rekap">
        <div className="panel table-panel">
          <div className="table-scroll">
            <table className="data-table sdl-sumda__table sdl-kgb__rekap">
              <caption>Penerimaan per tahun Kep</caption>
              <thead>
                <tr>
                  <th scope="col">Jenis</th>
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
                ) : (
                  data.perJenis.map((b) => (
                    <tr key={b.jenis}>
                      <th scope="row">SL {b.jenis} tahun</th>
                      {b.perTahun.map((n, i) => (
                        <td key={i} className="is-num sdl-sumda__mono">
                          {sel(n)}
                        </td>
                      ))}
                      <td className="is-num sdl-sumda__mono">
                        <strong>{angka(b.total)}</strong>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {data && (
                <tfoot>
                  <tr className="sdl-kgb__total">
                    <th scope="row">Jumlah</th>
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
        <div className="panel table-panel">
          <div className="table-scroll">
            <table className="data-table sdl-sumda__table sdl-kgb__rekap">
              <caption>Calon per 1 Juli {tengah} dan selisih data</caption>
              <thead>
                <tr>
                  <th scope="col">Jenis</th>
                  <th scope="col" className="is-num">
                    Calon baru
                  </th>
                  <th scope="col" className="is-num">
                    Tertunggak
                  </th>
                  <th
                    scope="col"
                    className="is-num"
                    title="Kolom SL di Master terisi, tetapi belum ada catatan Kep di register"
                  >
                    Tanpa catatan Kep
                  </th>
                  <th
                    scope="col"
                    className="is-num"
                    title="Ada catatan Kep di register, tetapi kolom SL di Master kosong lagi"
                  >
                    Master kosong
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
                ) : (
                  JENIS.map((j) => (
                    <tr key={j}>
                      <th scope="row">SL {j} tahun</th>
                      <td className="is-num sdl-sumda__mono">{sel(data.calon[j]?.baru ?? 0)}</td>
                      <td className="is-num sdl-sumda__mono">{sel(data.calon[j]?.tertunggak ?? 0)}</td>
                      <td className="is-num sdl-sumda__mono">{sel(data.tanpaCatatanKep[j] ?? 0)}</td>
                      <td
                        className={`is-num sdl-sumda__mono${(data.registerTanpaMaster[j] ?? 0) > 0 ? ' sdl-kgb__lewat' : ''}`}
                      >
                        {sel(data.registerTanpaMaster[j] ?? 0)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <p className="sdl-sumda__rule">
        Penerimaan dihitung per tahun tanggal Kep dari register (catatan yang diarsipkan tidak dihitung). "Tanpa catatan
        Kep" = kolom SL di Master Personel sudah terisi (mis. dari impor Excel) tetapi Kep-nya belum dicatat di
        register. "Master kosong" = sudah ada catatan Kep tetapi kolom SL di Master dikosongkan lagi; periksa Master
        Personel.
        {data && data.belumAdaTmt > 0
          ? ` ${angka(data.belumAdaTmt)} personel Polri Aktif belum punya TMT untuk dihitung.`
          : ''}
      </p>
    </>
  )
}
