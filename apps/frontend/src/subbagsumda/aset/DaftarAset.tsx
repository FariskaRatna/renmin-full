import { useState, useEffect, useCallback, useMemo } from 'react'
import { TidakTersedia, OpsiDaftar, tgl } from '../SumdaBersama'
import { type PagerState, Pager } from '../../umum/Pagination'
import type { Caps, Aset } from './tipe'
import { useOpsiAset, api } from './api'
import { STATUS } from './konstanta'
import { TahapBadge, StatusAsetBadge } from './Komponen'
import { FormAset } from './FormAset'

export function DaftarAset({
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
  const opsi = useOpsiAset()
  const [q, setQ] = useState('')
  const [qLive, setQLive] = useState('')
  const [kategori, setKategori] = useState('')
  const [kondisi, setKondisi] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [data, setData] = useState<{ items: Aset[]; total: number } | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState<{ item: Aset | null } | null>(null)
  useEffect(() => {
    const t = setTimeout(() => setQ(qLive.trim()), 300)
    return () => clearTimeout(t)
  }, [qLive])
  useEffect(() => {
    setPage(1)
  }, [q, kategori, kondisi, status, size])
  const load = useCallback(async () => {
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    if (q) p.set('q', q)
    if (kategori) p.set('kategori', kategori)
    if (kondisi) p.set('kondisi', kondisi)
    if (status) p.set('status', status)
    try {
      setData(await api(`/aset?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [q, kategori, kondisi, status, page, size, onLost])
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
          <span className="sdl-sumda__sr">Cari aset</span>
          <input
            type="search"
            value={qLive}
            maxLength={100}
            placeholder="Cari kode BMN, nama, atau lokasi…"
            onChange={(e) => setQLive(e.target.value)}
          />
        </label>
        <label>
          <span className="sdl-sumda__sr">Kategori</span>
          <select value={kategori} onChange={(e) => setKategori(e.target.value)}>
            <option value="">Semua kategori</option>
            <OpsiDaftar daftar={opsi.kategori} />
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Kondisi</span>
          <select value={kondisi} onChange={(e) => setKondisi(e.target.value)}>
            <option value="">Semua kondisi</option>
            <OpsiDaftar daftar={opsi.kondisi} />
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Belum dihapus</option>
            {STATUS.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <span className="sdl-sumda__grow" />
        {caps?.canManage && (
          <button type="button" className="btn primary" onClick={() => setForm({ item: null })}>
            Tambah aset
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
                <th>Aset</th>
                <th>Kategori</th>
                <th>Lokasi</th>
                <th>Kondisi</th>
                <th className="is-num">Pemeliharaan</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={6} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="sdl-sumda__empty">
                    <strong>Belum ada aset yang cocok.</strong>
                  </td>
                </tr>
              ) : (
                data.items.map((a) => (
                  <tr key={a.id} className="sdl-sumda__click" onClick={() => onOpen(a.id)}>
                    <td>
                      <div className="sdl-sumda__who">
                        <strong>{a.nama}</strong>
                        <span className="sdl-sumda__mono">{a.kodeBmn}</span>
                      </div>
                      {a.salinan && <span className="sdl-sumda__flag">Salinan registry lama</span>}
                    </td>
                    <td>{a.kategori}</td>
                    <td>{a.lokasi || '—'}</td>
                    <td>{a.kondisi}</td>
                    <td className="is-num">
                      <span className="sdl-sumda__mono">{a.jadwalPemeliharaan ? tgl(a.jadwalPemeliharaan) : '—'}</span>
                      {a.tahap && (
                        <small className="sdl-sumda__sub">
                          <TahapBadge t={a.tahap} />
                        </small>
                      )}
                    </td>
                    <td>
                      <StatusAsetBadge s={a.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="aset" />
      </div>
      {form && (
        <FormAset
          item={form.item}
          onClose={() => setForm(null)}
          onSaved={(id) => {
            setForm(null)
            onOpen(id)
            void load()
          }}
        />
      )}
    </>
  )
}
