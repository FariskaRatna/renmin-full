import { useState, useEffect, useMemo, useCallback } from 'react'
import { TidakTersedia, labelNomor, tgl } from '../SumdaBersama'
import { type PagerState, Pager } from '../../umum/Pagination'
import type { DaftarBintara, KetBintara } from './tipe'
import { api, unduhCsv } from './api'
import { PANGKAT_BINTARA, KET_BINTARA, KURANG } from './konstanta'
import { angka } from './format'
import { teksPercepatan } from './PrediksiView'

export function BintaraView({ onLost, ekspor }: { onLost: () => void; ekspor: boolean }) {
  const [pangkat, setPangkat] = useState('')
  const [tahun, setTahun] = useState('')
  const [ket, setKet] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [data, setData] = useState<DaftarBintara | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    setPage(1)
  }, [pangkat, tahun, ket, size])
  const filter = useMemo(() => {
    const p = new URLSearchParams()
    if (pangkat) p.set('pangkat', pangkat)
    if (tahun) p.set('tahun', tahun)
    if (ket) p.set('keterangan', ket)
    return p
  }, [pangkat, tahun, ket])
  const load = useCallback(async () => {
    const p = new URLSearchParams(filter)
    p.set('page', String(page))
    p.set('size', String(size))
    try {
      setData(await api<DaftarBintara>(`/ukp/bintara?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [filter, page, size, onLost])
  useEffect(() => {
    void load()
  }, [load])
  const pager = useMemo(
    () =>
      ({
        total: data?.total ?? 0,
        size,
        page,
        pageCount: Math.max(1, Math.ceil((data?.total ?? 0) / size)),
        start: (page - 1) * size,
        setSize,
        setPage,
      }) as PagerState,
    [data, size, page],
  )
  const t0 = data?.tahunIni ?? new Date().getFullYear()
  async function unduh() {
    setBusy(true)
    try {
      await unduhCsv('ukp-bintara', filter.size ? `?${filter}` : '')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const r = data?.ringkasan
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <label>
          <span className="sdl-sumda__sr">Pangkat</span>
          <select value={pangkat} onChange={(e) => setPangkat(e.target.value)}>
            <option value="">Semua pangkat</option>
            {PANGKAT_BINTARA.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Tahun naik pangkat</span>
          <select value={tahun} onChange={(e) => setTahun(e.target.value)}>
            <option value="">Semua tahun</option>
            {Array.from({ length: 6 }, (_, i) => t0 + i).map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Keterangan</span>
          <select value={ket} onChange={(e) => setKet(e.target.value)}>
            <option value="">Semua keterangan</option>
            {(Object.keys(KET_BINTARA) as KetBintara[]).map((k) => (
              <option key={k} value={k}>
                {KET_BINTARA[k]}
              </option>
            ))}
          </select>
        </label>
        <span className="sdl-sumda__grow" />
        {ekspor && (
          <button type="button" className="btn" disabled={busy} onClick={() => void unduh()}>
            {busy ? 'Mengunduh…' : 'Unduh CSV'}
          </button>
        )}
      </div>
      {r && (
        <p className="sdl-ukp__ringkas">
          Bintara Aktif BRIPDA–AIPDA: <strong>{angka(r.ok)}</strong> bisa diprediksi ·{' '}
          <strong>{angka(r.berhakPercepatan)}</strong> berhak percepatan
          {r.dataKurang > 0 && (
            <>
              {' '}
              · <strong className="is-perhatian">{angka(r.dataKurang)}</strong> data kurang (lengkapi TMT pangkat
              terakhir di Master Personel)
            </>
          )}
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
                <th>Personel</th>
                <th>Pangkat</th>
                <th>Dikum / Dikjur</th>
                <th className="is-num">MDDP</th>
                <th className="is-num">TMT reguler</th>
                <th>Percepatan</th>
                <th className="is-num">TMT dengan percepatan</th>
                <th>Keterangan</th>
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={8} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="sdl-sumda__empty">
                    <strong>Tidak ada bintara yang cocok.</strong>
                  </td>
                </tr>
              ) : (
                data.items.map((p) => {
                  const cepat = teksPercepatan(p.percepatan)
                  return (
                    <tr key={p.id}>
                      <td>
                        <div className="sdl-sumda__who">
                          <strong>{p.nama}</strong>
                          <span className="sdl-sumda__mono">
                            {labelNomor(p)}
                            {p.bagian ? ` · ${p.bagian}` : ''}
                          </span>
                        </div>
                      </td>
                      <td>
                        {p.pangkatLabel}
                        {p.pangkatTujuan && <small className="sdl-sumda__muted"> → {p.pangkatTujuan}</small>}
                      </td>
                      <td>
                        {[p.dikum, p.dikumAkreditasi && `akreditasi ${p.dikumAkreditasi}`].filter(Boolean).join(' ') ||
                          '—'}
                        {p.dikjur && <small className="sdl-sumda__muted"> · {p.dikjur}</small>}
                      </td>
                      <td className="is-num sdl-sumda__mono">{p.mddp ? tgl(p.mddp) : '—'}</td>
                      <td className="is-num sdl-sumda__mono">
                        {p.tmtReguler ? (
                          p.tmtPercepatan ? (
                            tgl(p.tmtReguler)
                          ) : (
                            <strong>{tgl(p.tmtReguler)}</strong>
                          )
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>{cepat ?? <span className="sdl-sumda__muted">—</span>}</td>
                      <td className="is-num sdl-sumda__mono">
                        {p.tmtPercepatan ? (
                          <strong>{tgl(p.tmtPercepatan)}</strong>
                        ) : (
                          <span className="sdl-sumda__muted">—</span>
                        )}
                      </td>
                      <td className={p.keterangan === 'ok' ? '' : 'sdl-ukp__ket'}>
                        {KET_BINTARA[p.keterangan]}
                        {p.kurang.length > 0 && <small> ({p.kurang.map((k) => KURANG[k] ?? k).join(', ')})</small>}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="bintara" />
      </div>
      <p className="sdl-sumda__rule">
        MDDP dihitung dari TMT pangkat terakhir (BRIPDA, BRIPTU, AIPDA 5 tahun; BRIGPOL, BRIPKA 6 tahun). Tanggal UKP =
        periode 1 Januari atau 1 Juli pada atau setelahnya. Percepatan berlaku sekali dalam golongan bintara: Dikjur 6
        bulan, ijazah S1–S3 akreditasi minimal B 12 bulan, paling banyak 18 bulan. Percepatan yang sudah dipakai
        ditandai di Master Personel.
      </p>
    </>
  )
}
