import { useState, useEffect, useCallback, useMemo } from 'react'
import { TidakTersedia, unduhCsv as unduhCsvSumda, labelNomor, tgl } from '../SumdaBersama'
import { type PagerState, Pager } from '../../umum/Pagination'
import type { Hak, Kgb } from './tipe'
import { api, ERRORS } from './api'
import { rupiah } from './format'
import { FormKgb } from './FormKgb'
import { DetailKgb } from './DetailKgb'

export function RegisterView({ onLost, hak, onImpor }: { onLost: () => void; hak: Hak | null; onImpor: () => void }) {
  const thn = new Date().getFullYear()
  const [q, setQ] = useState('')
  const [cari, setCari] = useState('')
  const [tahun, setTahun] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(25)
  const [data, setData] = useState<{ items: Kgb[]; total: number } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [form, setForm] = useState<{ item: Kgb | null } | null>(null)
  useEffect(() => {
    const t = setTimeout(() => setCari(q.trim()), 300)
    return () => clearTimeout(t)
  }, [q])
  useEffect(() => {
    setPage(1)
  }, [cari, tahun, size])
  const load = useCallback(async () => {
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    if (cari) p.set('q', cari)
    if (tahun) p.set('tahun', tahun)
    try {
      setData(await api(`/kgb?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [cari, tahun, page, size, onLost])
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
    try {
      await unduhCsvSumda('kgb', tahun ? `?tahun=${tahun}` : '', ERRORS)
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
            placeholder="Cari nama, NRP, NIP, atau nomor SK gaji"
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <label>
          <span className="sdl-sumda__sr">Tahun SK gaji</span>
          <select value={tahun} onChange={(e) => setTahun(e.target.value)}>
            <option value="">Semua tahun</option>
            {Array.from({ length: 8 }, (_, i) => thn + 1 - i).map((y) => (
              <option key={y}>{y}</option>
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
            Catat KGB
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
          <table className="data-table sdl-sumda__table sdl-kgb__register">
            <thead>
              <tr>
                <th>Personel</th>
                <th>Pangkat/golongan</th>
                <th className="is-num">TMT</th>
                <th className="is-num">MKG</th>
                <th className="is-num">Gaji baru</th>
                <th>SK gaji</th>
                <th className="is-num">Berikutnya</th>
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={7} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="sdl-sumda__empty">
                    <strong>Belum ada KGB yang cocok.</strong>
                    <span>
                      {hak?.canImport ? (
                        <>
                          Isi dari berkas RAKAP lewat{' '}
                          <button type="button" className="sdl-sumda__link" onClick={onImpor}>
                            Impor RAKAP
                          </button>
                          , atau catat dari tab Jadwal.
                        </>
                      ) : (
                        'KGB dicatat dari tab Jadwal atau impor RAKAP oleh operator yang berwenang.'
                      )}
                    </span>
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
                    <td>
                      {x.pangkatGolongan}
                      {x.sumber === 'impor' && <small>dari impor RAKAP</small>}
                    </td>
                    <td className="is-num sdl-sumda__mono">
                      <strong>{tgl(x.tmt)}</strong>
                    </td>
                    <td className="is-num sdl-sumda__mono">{x.mkg}</td>
                    <td className="is-num sdl-sumda__mono">
                      {rupiah(x.gajiBaru)}
                      <small>dari {rupiah(x.gajiLama)}</small>
                    </td>
                    <td>
                      {x.skGajiNomor ? (
                        <span className="sdl-sumda__mono">{x.skGajiNomor}</span>
                      ) : (
                        <span className="sdl-sumda__muted">—</span>
                      )}
                      {x.skGajiTanggal && <small className="sdl-sumda__mono">{tgl(x.skGajiTanggal)}</small>}
                    </td>
                    <td className="is-num sdl-sumda__mono sdl-sumda__muted">
                      {x.sudahMaksimal ? 'Sudah maksimal' : tgl(x.berikutnya)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="KGB" />
      </div>
      <p className="sdl-sumda__rule">
        Register berisi KGB yang sudah selesai (SK gaji terbit). Tahun = tahun SK gaji, atau tahun TMT bila SK gaji
        belum diisi. Mencatat dari tab Jadwal dapat sekaligus memajukan TMT KGB dan MKG di Master Personel; koreksi dan
        arsip di sini tidak mengubah Master.
      </p>
      {form && (
        <FormKgb
          item={form.item}
          onClose={() => setForm(null)}
          onReload={() => {
            setForm(null)
            void load()
          }}
          onSaved={(id) => {
            setForm(null)
            setOpenId(id)
            void load()
          }}
        />
      )}
      {openId && (
        <DetailKgb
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
