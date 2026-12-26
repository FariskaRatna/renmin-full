import { useState, useEffect, useCallback, useMemo } from 'react'
import { TidakTersedia, unduhCsv as unduhCsvSumda, labelNomor, tgl } from '../SumdaBersama'
import { type PagerState, Pager } from '../../umum/Pagination'
import type { Hak, Sl } from './tipe'
import { api, ERRORS } from './api'
import { JENIS } from './konstanta'
import { FormSl } from './FormSl'
import { DetailSl } from './DetailSl'

export function RegisterView({ onLost, hak }: { onLost: () => void; hak: Hak | null }) {
  const thn = hak?.tahunIni ?? new Date().getFullYear()
  const [q, setQ] = useState('')
  const [cari, setCari] = useState('')
  const [tahun, setTahun] = useState('')
  const [jenis, setJenis] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(25)
  const [data, setData] = useState<{ items: Sl[]; total: number } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [form, setForm] = useState<{ item: Sl | null } | null>(null)
  useEffect(() => {
    const h = setTimeout(() => setCari(q.trim()), 300)
    return () => clearTimeout(h)
  }, [q])
  useEffect(() => {
    setPage(1)
  }, [cari, tahun, jenis, size])
  const load = useCallback(async () => {
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    if (cari) p.set('q', cari)
    if (tahun) p.set('tahun', tahun)
    if (jenis) p.set('jenis', jenis)
    try {
      setData(await api(`/satyalancana?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [cari, tahun, jenis, page, size, onLost])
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
  async function unduh() {
    setBusy(true)
    const p = new URLSearchParams()
    if (tahun) p.set('tahun', tahun)
    if (jenis) p.set('jenis', jenis)
    try {
      await unduhCsvSumda('satyalancana', p.size ? `?${p}` : '', ERRORS)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari</span>
          <input
            type="search"
            value={q}
            maxLength={100}
            placeholder="Cari nama, NRP, NIP, atau nomor Kep"
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <label>
          <span className="sdl-sumda__sr">Tahun Kep</span>
          <select value={tahun} onChange={(e) => setTahun(e.target.value)}>
            <option value="">Semua tahun</option>
            {Array.from({ length: 8 }, (_, i) => thn + 1 - i).map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Jenis</span>
          <select value={jenis} onChange={(e) => setJenis(e.target.value)}>
            <option value="">Semua jenis</option>
            {JENIS.map((j) => (
              <option key={j} value={j}>
                SL {j} tahun
              </option>
            ))}
          </select>
        </label>
        <span className="sdl-sumda__grow" />
        {hak?.canExport && (
          <button type="button" className="btn" disabled={busy} onClick={() => void unduh()}>
            {busy ? 'Mengunduh…' : 'Unduh CSV'}
          </button>
        )}
        {hak?.canManage && (
          <button type="button" className="btn primary" onClick={() => setForm({ item: null })}>
            Catat penerimaan
          </button>
        )}
      </div>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      <div className="panel table-panel">
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table sdl-sl__register">
            <thead>
              <tr>
                <th>Personel</th>
                <th>Pangkat</th>
                <th>Jenis</th>
                <th>Nomor Kep</th>
                <th className="is-num">Tanggal Kep</th>
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={5} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="sdl-sumda__empty">
                    <strong>Belum ada penerimaan yang cocok.</strong>
                    <span>Penerimaan dicatat dari tab Calon atau tombol "Catat penerimaan".</span>
                  </td>
                </tr>
              ) : (
                data.items.map((x) => (
                  <tr key={x.id} className="sdl-sumda__click" onClick={() => setOpenId(x.id)}>
                    <td>
                      <div className="sdl-sumda__who">
                        <button
                          type="button"
                          className="sdl-sumda__link"
                          onClick={(e) => {
                            e.stopPropagation()
                            setOpenId(x.id)
                          }}
                        >
                          <strong>{x.nama}</strong>
                        </button>
                        <span className="sdl-sumda__mono">
                          {labelNomor(x)}
                          {x.bagian ? ` · ${x.bagian}` : ''}
                        </span>
                      </div>
                    </td>
                    <td>{x.pangkatLabel || x.pangkat || '—'}</td>
                    <td className="sdl-sl__jenis">
                      <strong>SL {x.jenis}</strong>
                    </td>
                    <td className="sdl-sumda__mono">{x.kepNomor}</td>
                    <td className="is-num sdl-sumda__mono">{tgl(x.kepTanggal)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="penerimaan" />
      </div>
      <p className="sdl-sumda__rule">
        Register berisi penerimaan Satyalancana yang Kep-nya sudah terbit. Mencatat penerimaan sekaligus mengisi kolom
        SL jenis itu di Master Personel dengan "Ada" bila masih kosong. Koreksi dan arsip di sini tidak mengubah Master.
      </p>
      {form && (
        <FormSl
          item={form.item}
          onClose={() => setForm(null)}
          onSaved={(id) => {
            setForm(null)
            setOpenId(id)
            void load()
          }}
        />
      )}
      {openId && (
        <DetailSl
          id={openId}
          hak={hak}
          onClose={() => setOpenId(null)}
          onChanged={() => void load()}
          onLost={onLost}
          onEdit={(k) => {
            setOpenId(null)
            setForm({ item: k })
          }}
        />
      )}
    </>
  )
}
