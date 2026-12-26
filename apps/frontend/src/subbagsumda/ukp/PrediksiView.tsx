import { useState, useEffect, useCallback, useMemo } from 'react'
import { TidakTersedia, labelNomor, tgl } from '../SumdaBersama'
import { type PagerState, Pager } from '../../umum/Pagination'
import type { Daftar, Keterangan, PrediksiBintara } from './tipe'
import { api, unduhCsv } from './api'
import { PANGKAT, KET, CABANG, KURANG_PENDIDIKAN, ESELON, KURANG } from './konstanta'
import { angka } from './format'

export function PrediksiView({ onLost, ekspor }: { onLost: () => void; ekspor: boolean }) {
  const [pangkat, setPangkat] = useState('')
  const [tahun, setTahun] = useState('')
  const [ket, setKet] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [data, setData] = useState<Daftar | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    setPage(1)
  }, [pangkat, tahun, ket, size])
  const load = useCallback(async () => {
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    if (pangkat) p.set('pangkat', pangkat)
    if (tahun) p.set('tahun', tahun)
    if (ket) p.set('keterangan', ket)
    try {
      setData(await api<Daftar>(`/ukp?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [pangkat, tahun, ket, page, size, onLost])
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
    const p = new URLSearchParams()
    if (pangkat) p.set('pangkat', pangkat)
    if (tahun) p.set('tahun', tahun)
    if (ket) p.set('keterangan', ket)
    try {
      await unduhCsv('ukp', p.size ? `?${p}` : '')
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
            {PANGKAT.map((x) => (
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
            {(Object.keys(KET) as Keterangan[]).map((k) => (
              <option key={k} value={k}>
                {KET[k]}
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
          Perwira Aktif IPDA–AKBP: <strong>{angka(r.ok)}</strong> bisa diprediksi ·{' '}
          <strong>{angka(r.tidakBisa)}</strong> tidak bisa
          {r.dataKurang > 0 && (
            <>
              {' '}
              · <strong className="is-perhatian">{angka(r.dataKurang)}</strong> data kurang (lengkapi TMT di Master
              Personel)
            </>
          )}
          {(r.pendidikanKurang ?? 0) > 0 && (
            <>
              {' '}
              · <strong className="is-perhatian">{angka(r.pendidikanKurang!)}</strong> data pendidikan kurang
              (status/akreditasi S2–S3)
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
                <th>Dikbang / Dikum</th>
                <th>Eselon</th>
                <th className="is-num">MDP</th>
                <th className="is-num">MDDP</th>
                <th className="is-num">TMT berikutnya</th>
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
                    <strong>Tidak ada perwira yang cocok.</strong>
                  </td>
                </tr>
              ) : (
                data.items.map((p) => (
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
                      {p.dikbangAkhir || '—'}
                      <small className="sdl-sumda__muted">
                        {p.dikum
                          ? ` · ${[p.dikum, p.dikumStatus, p.dikumAkreditasi && `akreditasi ${p.dikumAkreditasi}`].filter(Boolean).join(' ')}`
                          : ''}
                        {p.cabang && CABANG[p.cabang] ? ` · aturan ${CABANG[p.cabang]}` : ''}
                      </small>
                      {p.kurangPendidikan.length > 0 && (
                        <small className="sdl-ukp__kurang">
                          Lengkapi {p.kurangPendidikan.map((k) => KURANG_PENDIDIKAN[k] ?? k).join(' dan ')}
                        </small>
                      )}
                    </td>
                    <td>
                      {p.syaratEselon === null ? (
                        <span className="sdl-sumda__muted">—</span>
                      ) : (
                        <>
                          <span className="sdl-sumda__mono">{p.eselon ?? (p.nivelering || '—')}</span>
                          <small className={`sdl-ukp__eselon${p.syaratEselon === 'memenuhi' ? '' : ' is-perhatian'}`}>
                            {ESELON[p.syaratEselon]} · min. <span className="sdl-sumda__mono">{p.eselonMinimal}</span>
                          </small>
                        </>
                      )}
                    </td>
                    <td className="is-num sdl-sumda__mono">{p.mdp ? tgl(p.mdp) : '—'}</td>
                    <td className="is-num sdl-sumda__mono">{p.mddp ? tgl(p.mddp) : '—'}</td>
                    <td className="is-num sdl-sumda__mono">
                      <strong>{p.tmtBerikutnya ? tgl(p.tmtBerikutnya) : '—'}</strong>
                    </td>
                    <td className={p.keterangan === 'ok' ? '' : 'sdl-ukp__ket'}>
                      {KET[p.keterangan]}
                      {p.kurang.length > 0 && <small> ({p.kurang.map((k) => KURANG[k] ?? k).join(', ')})</small>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="perwira" />
      </div>
      <p className="sdl-sumda__rule">
        Aturan mengikuti Pedoman Cek UKP. MDP dihitung dari TMT MDS (bila ada) atau TMT pangkat perwira; MDDP dari TMT
        pangkat terakhir. TMT berikutnya = periode UKP 1 Januari atau 1 Juli pada atau setelah MDP dan MDDP terpenuhi.
        Syarat eselon dibaca dari Nivelering dan tidak menggeser tanggal. Aturan lengkap ada di tab Rekap UKP.
      </p>
    </>
  )
}

export function teksPercepatan(c: PrediksiBintara['percepatan']) {
  if (c.bulan === 0) return null
  return `${c.bulan} bulan (${[c.dikjur && 'Dikjur', c.ijazah && 'ijazah'].filter(Boolean).join(' + ')})`
}
