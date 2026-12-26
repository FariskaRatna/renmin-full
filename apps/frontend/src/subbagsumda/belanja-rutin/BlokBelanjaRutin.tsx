import { useState, useEffect } from 'react'
import { TidakTersedia, ApiError } from '../SumdaBersama'
import type { Ringkasan } from './tipe'
import { api, R } from './api'
import { rp, persen, angka } from './format'

export function BlokBelanjaRutin({ onBuka }: { onBuka: () => void }) {
  const [r, setR] = useState<Ringkasan | null>(null)
  const [keadaan, setKeadaan] = useState<'muat' | 'ok' | 'sembunyi' | 'galat'>('muat')
  useEffect(() => {
    api<Ringkasan>(`${R}/ringkasan`)
      .then((x) => {
        setR(x)
        setKeadaan('ok')
      })
      .catch((e) => {
        setKeadaan(
          e instanceof TidakTersedia || (e instanceof ApiError && e.code === 'access_denied') ? 'sembunyi' : 'galat',
        )
      })
  }, [])
  if (keadaan === 'sembunyi') return null
  const kepala = (
    <header>
      <h2 id="rutin-h">Belanja Rutin Pengadaan{r ? ` · T.A. ${r.tahun}` : ''}</h2>
      <button type="button" className="sdl-sumda__link" onClick={onBuka}>
        Buka Belanja Rutin Pengadaan
      </button>
    </header>
  )
  if (keadaan !== 'ok' || !r)
    return (
      <section className="panel sdl-sumda__block" aria-labelledby="rutin-h">
        {kepala}
        <p
          className={keadaan === 'galat' ? 'sdl-progar__error' : 'sdl-sumda__muted'}
          role={keadaan === 'galat' ? 'alert' : undefined}
        >
          {keadaan === 'galat'
            ? 'Ringkasan Belanja Rutin gagal dimuat. Bagian lain dashboard tidak terpengaruh.'
            : 'Memuat ringkasan Belanja Rutin…'}
        </p>
      </section>
    )
  return (
    <section className="panel sdl-sumda__block" aria-labelledby="rutin-h">
      {kepala}
      {r.jumlahItem === 0 ? (
        <p className="sdl-sumda__muted">Belum ada item RPD untuk T.A. {r.tahun}.</p>
      ) : (
        <>
          <p className="sdl-sumda__rule">
            {r.jumlahItem} item · pagu <strong>{rp(r.pagu)}</strong> · Total RPD {rp(r.totalRpd)} · realisasi{' '}
            {rp(r.totalRealisasi)} (penyerapan {persen(r.penyerapan)})
            {r.melebihiPagu > 0 && (
              <>
                {' '}
                · <span className="sdl-r5h36__alasan">{r.melebihiPagu} item melebihi pagu</span>
              </>
            )}
          </p>
          <div className="table-scroll">
            <table className="data-table sdl-sumda__table sdl-r5h50__ringkas">
              <thead>
                <tr>
                  <th scope="col">Kategori</th>
                  <th scope="col" className="is-num">
                    Item
                  </th>
                  <th scope="col" className="is-num">
                    Pagu (Rp)
                  </th>
                  <th scope="col" className="is-num">
                    Total RPD (Rp)
                  </th>
                  <th scope="col" className="is-num">
                    Realisasi (Rp)
                  </th>
                </tr>
              </thead>
              <tbody>
                {r.perKategori
                  .filter((k) => k.jumlah > 0)
                  .map((k) => (
                    <tr key={k.kode}>
                      <th scope="row">{k.label}</th>
                      <td className="is-num sdl-sumda__mono">{k.jumlah}</td>
                      <td className="is-num sdl-sumda__mono">{angka(k.pagu)}</td>
                      <td className="is-num sdl-sumda__mono">{angka(k.totalRpd)}</td>
                      <td className="is-num sdl-sumda__mono">{angka(k.totalRealisasi)}</td>
                    </tr>
                  ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Jumlah</th>
                  <td className="is-num sdl-sumda__mono">{r.jumlahItem}</td>
                  <td className="is-num sdl-sumda__mono">{angka(r.pagu)}</td>
                  <td className="is-num sdl-sumda__mono">{angka(r.totalRpd)}</td>
                  <td className="is-num sdl-sumda__mono">{angka(r.totalRealisasi)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </section>
  )
}
