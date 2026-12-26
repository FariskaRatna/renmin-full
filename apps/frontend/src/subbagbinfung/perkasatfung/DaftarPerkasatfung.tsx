import { useState, useEffect, useCallback } from 'react'
import { type Halaman, usePagerServer, waktu, UKURAN } from '../BinfungBersama'
import { TidakTersedia } from '../../subbagsumda/SumdaBersama'
import { Pager } from '../../umum/Pagination'
import type { Caps, NavPerkasatfung, Dok } from './tipe'
import { useMenu } from './menu'
import { StatusPerkasatfung } from './StatusPerkasatfung'
import { FormDok } from './FormDok'

export function DaftarPerkasatfung({
  caps,
  onNavigate,
  onLost,
}: {
  caps: Caps
  onNavigate: NavPerkasatfung
  onLost: () => void
}) {
  const m = useMenu()
  const [qLive, setQLive] = useState('')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [tahunLive, setTahunLive] = useState('')
  const [data, setData] = useState<Halaman<Dok> | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState(false)
  const { page, size, setPage, pager } = usePagerServer(data?.total ?? 0)
  useEffect(() => {
    const t = setTimeout(() => setQ(qLive.trim()), 300)
    return () => clearTimeout(t)
  }, [qLive])
  const tahun = /^\d{4}$/.test(tahunLive) && Number(tahunLive) >= 2000 && Number(tahunLive) <= 2100 ? tahunLive : ''
  useEffect(() => {
    setPage(1)
  }, [q, status, tahun, setPage])
  const load = useCallback(async () => {
    const p = new URLSearchParams()
    if (q) p.set('q', q)
    if (status) p.set('status', status)
    if (tahun) p.set('tahun', tahun)
    p.set('page', String(page))
    p.set('size', String(size))
    try {
      setData(await m.api(`${m.path}?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [q, status, tahun, page, size, onLost])
  useEffect(() => {
    void load()
  }, [load])
  const tahunSalah = tahunLive !== '' && tahun === ''
  return (
    <section className="sdl-sumda">
      <div className="sdl-sumda__toolbar">
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari {m.label}</span>
          <input
            type="search"
            value={qLive}
            maxLength={100}
            placeholder="Cari tentang atau nomor…"
            onChange={(e) => setQLive(e.target.value)}
          />
        </label>
        <label>
          <span className="sdl-sumda__sr">Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Semua status</option>
            {caps.opsi.status.map((s) => (
              <option key={s.kode} value={s.kode}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className="sdl-r5h38__tahun">
          <span className="sdl-sumda__sr">Tahun</span>
          <input
            type="search"
            inputMode="numeric"
            value={tahunLive}
            maxLength={4}
            placeholder="Tahun"
            aria-invalid={tahunSalah || undefined}
            title={tahunSalah ? 'Tahun 4 digit, 2000–2100' : undefined}
            onChange={(e) => setTahunLive(e.target.value.replace(/\D/g, ''))}
          />
        </label>
        <span className="sdl-sumda__grow" />
        {caps.canManage && (
          <button type="button" className="btn primary" onClick={() => setForm(true)}>
            Buat {m.label}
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
                <th>Nomor</th>
                <th className="is-num">Tahun</th>
                <th>Tentang</th>
                <th>Status</th>
                <th className="is-num">Tahapan</th>
                <th className="is-num">Diubah</th>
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
                    <strong>
                      {q || status || tahun ? `Tidak ada ${m.label} yang cocok.` : `Belum ada ${m.label}.`}
                    </strong>{' '}
                    {q || status || tahun
                      ? 'Coba filter atau kata kunci lain.'
                      : caps.canManage
                        ? `Mulai dengan "Buat ${m.label}".`
                        : ''}
                  </td>
                </tr>
              ) : (
                data.items.map((p) => (
                  <tr key={p.id} className="sdl-sumda__click" onClick={() => onNavigate({ recordID: p.id })}>
                    <td className="sdl-sumda__mono">
                      {p.nomor || <span className="sdl-sumda__muted">Belum bernomor</span>}
                    </td>
                    <td className="is-num sdl-sumda__mono">{p.tahun ?? '—'}</td>
                    <td>
                      <button
                        type="button"
                        className="sdl-sumda__rowlink"
                        onClick={(e) => {
                          e.stopPropagation()
                          onNavigate({ recordID: p.id })
                        }}
                      >
                        <span className="sdl-sumda__who">
                          <strong>{p.tentang}</strong>
                          <span>{p.hierarkiLabel}</span>
                        </span>
                      </button>
                    </td>
                    <td>
                      <StatusPerkasatfung s={p.status} label={p.statusLabel} />
                    </td>
                    <td className="is-num sdl-sumda__mono">{p.jumlahTahapan}</td>
                    <td className="is-num">
                      <span className="sdl-sumda__mono">{waktu(p.updatedAt)}</span>
                      {p.updatedByName && <small className="sdl-sumda__sub">{p.updatedByName}</small>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label={m.label} sizes={UKURAN} />
      </div>
      {form && (
        <FormDok
          caps={caps}
          item={null}
          onClose={() => setForm(false)}
          onSaved={(d) => {
            setForm(false)
            onNavigate({ recordID: d.id })
          }}
        />
      )}
    </section>
  )
}
