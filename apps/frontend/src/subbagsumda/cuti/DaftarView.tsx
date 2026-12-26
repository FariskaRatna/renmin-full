import { useState, useEffect, useCallback, useMemo } from 'react'
import { TidakTersedia, labelNomor, StatusPengajuan } from '../SumdaBersama'
import { type PagerState, Pager } from '../../umum/Pagination'
import type { Caps, Cuti } from './tipe'
import { api } from './api'
import { JENIS_CUTI, STATUS } from './konstanta'
import { rentangTeks } from './format'
import { FormCuti } from './FormCuti'

export function DaftarView({
  caps,
  onLost,
  onOpen,
  refresh,
}: {
  caps: Caps | null
  onLost: () => void
  onOpen: (id: string) => void
  refresh: number
}) {
  const [q, setQ] = useState('')
  const [qLive, setQLive] = useState('')
  const [status, setStatus] = useState('')
  const [jenis, setJenis] = useState('')
  const [bulan, setBulan] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [data, setData] = useState<{ items: Cuti[]; total: number } | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState<{ item: Cuti | null } | null>(null)
  useEffect(() => {
    const t = setTimeout(() => setQ(qLive.trim()), 300)
    return () => clearTimeout(t)
  }, [qLive])
  useEffect(() => {
    setPage(1)
  }, [q, status, jenis, bulan, size])
  const load = useCallback(async () => {
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    if (q) p.set('q', q)
    if (status) p.set('status', status)
    if (jenis) p.set('jenis', jenis)
    if (bulan) p.set('bulan', bulan)
    try {
      setData(await api(`/cuti?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [q, status, jenis, bulan, page, size, onLost])
  useEffect(() => {
    void load()
  }, [load, refresh])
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
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari personel</span>
          <input
            type="search"
            value={qLive}
            maxLength={100}
            placeholder="Cari nama, NRP, atau NIP personel…"
            onChange={(e) => setQLive(e.target.value)}
          />
        </label>
        <label>
          <span className="sdl-sumda__sr">Bulan</span>
          <input type="month" min="2000-01" max="2100-12" value={bulan} onChange={(e) => setBulan(e.target.value)} />
        </label>
        <label>
          <span className="sdl-sumda__sr">Jenis</span>
          <select value={jenis} onChange={(e) => setJenis(e.target.value)}>
            <option value="">Semua jenis</option>
            {Object.entries(JENIS_CUTI).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Semua status</option>
            {STATUS.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <span className="sdl-sumda__grow" />
        {caps?.canManage && (
          <button type="button" className="btn primary" onClick={() => setForm({ item: null })}>
            Catat cuti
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
          <table className="data-table sdl-sumda__table">
            <thead>
              <tr>
                <th>Personel</th>
                <th>Jenis</th>
                <th className="is-num">Tanggal</th>
                <th className="is-num">Hari kerja</th>
                <th>Status</th>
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
                    <strong>Belum ada pengajuan cuti yang cocok.</strong>
                  </td>
                </tr>
              ) : (
                data.items.map((c) => (
                  <tr key={c.id} className="sdl-sumda__click" onClick={() => onOpen(c.id)}>
                    <td>
                      <div className="sdl-sumda__who">
                        <strong>{c.personel.nama}</strong>
                        <span className="sdl-sumda__mono">{labelNomor(c.personel)}</span>
                      </div>
                      {c.personel.terarsip && <span className="sdl-sumda__flag">Personel terarsip</span>}
                    </td>
                    <td>{JENIS_CUTI[c.jenis] ?? c.jenis}</td>
                    <td className="is-num sdl-sumda__mono">{rentangTeks(c)}</td>
                    <td className="is-num sdl-sumda__mono">
                      {c.jumlahHari}
                      {c.hariDisesuaikan && <small>disesuaikan</small>}
                    </td>
                    <td>
                      <StatusPengajuan status={c.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="pengajuan" />
      </div>
      {form && (
        <FormCuti
          item={form.item}
          onClose={() => setForm(null)}
          onSaved={(c) => {
            setForm(null)
            onOpen(c.id)
            void load()
          }}
        />
      )}
    </>
  )
}
