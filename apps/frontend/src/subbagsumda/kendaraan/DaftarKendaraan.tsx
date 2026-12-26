import { useState, useEffect, useCallback, useMemo } from 'react'
import { TidakTersedia } from '../SumdaBersama'
import { type PagerState, Pager } from '../../umum/Pagination'
import type { Caps, Opsi, Kendaraan } from './tipe'
import { api } from './api'
import { GOLONGAN, LABEL_GOLONGAN, KONDISI, STATUS } from './konstanta'
import { teksPemegang, TahapKendaraan, StatusBadge } from './Komponen'
import { FormKendaraan } from './FormKendaraan'

export function DaftarKendaraan({
  caps,
  opsi,
  onLost,
  onOpen,
  refresh,
  onChanged,
}: {
  caps: Caps | null
  opsi: Opsi
  onLost: () => void
  onOpen: (id: string) => void
  refresh: number
  onChanged: () => void
}) {
  const [q, setQ] = useState('')
  const [qLive, setQLive] = useState('')
  const [f, setF] = useState({
    golongan: '',
    kondisi: '',
    status: '',
    jenis: '',
    subsatker: '',
    luarSatker: '',
    jadwal: '',
    tahap: '',
  })
  const [tanpaNup, setTanpaNup] = useState(false)
  const [lainTerbuka, setLainTerbuka] = useState(false)
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [data, setData] = useState<{ items: Kendaraan[]; total: number } | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setQ(qLive.trim()), 300)
    return () => clearTimeout(t)
  }, [qLive])
  useEffect(() => {
    setPage(1)
  }, [q, f, tanpaNup, size])
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF((s) => ({ ...s, [k]: e.target.value, ...(k === 'jadwal' ? { tahap: '' } : {}) }))
  const load = useCallback(async () => {
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    if (q) p.set('q', q)
    for (const [k, v] of Object.entries(f)) if (v) p.set(k, v)
    if (tanpaNup) p.set('tanpaNup', '1')
    try {
      setData(await api(`/kendaraan?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [q, f, tanpaNup, page, size, onLost])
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
  const jumlahLain = [f.jenis, f.subsatker, f.luarSatker, f.jadwal].filter(Boolean).length + (tanpaNup ? 1 : 0)
  const tahapPilihan = f.jadwal === 'servis' ? ['H-14', 'JATUH_TEMPO'] : f.jadwal ? ['H-30', 'JATUH_TEMPO'] : []
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari kendaraan</span>
          <input
            type="search"
            value={qLive}
            maxLength={100}
            placeholder="Cari nopol, nomor rangka/mesin, merek, jenis, atau pemegang…"
            onChange={(e) => setQLive(e.target.value)}
          />
        </label>
        <label>
          <span className="sdl-sumda__sr">Golongan</span>
          <select value={f.golongan} onChange={set('golongan')}>
            <option value="">Semua golongan</option>
            {GOLONGAN.map((g) => (
              <option key={g} value={g}>
                {LABEL_GOLONGAN[g]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Kondisi</span>
          <select value={f.kondisi} onChange={set('kondisi')}>
            <option value="">Semua kondisi</option>
            {KONDISI.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Status</span>
          <select value={f.status} onChange={set('status')}>
            <option value="">Belum dihapus</option>
            {STATUS.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={`btn sdl-sumda__more${jumlahLain ? ' is-on' : ''}`}
          aria-expanded={lainTerbuka}
          aria-controls="kendaraan-filter-lain"
          onClick={() => setLainTerbuka((v) => !v)}
        >
          Filter lain{jumlahLain ? <span className="sdl-sumda__mono"> ({jumlahLain})</span> : null}
        </button>
        <span className="sdl-sumda__grow" />
        {caps?.canManage && (
          <button type="button" className="btn primary" onClick={() => setForm(true)}>
            Tambah kendaraan
          </button>
        )}
      </div>
      {lainTerbuka && (
        <div id="kendaraan-filter-lain" className="sdl-sumda__filters" role="group" aria-label="Filter lain">
          <label>
            <span>Jenis</span>
            <select value={f.jenis} onChange={set('jenis')}>
              <option value="">Semua</option>
              {[...opsi.jenis, ...opsi.jenisLama].map((j) => (
                <option key={j}>{j}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Subsatker</span>
            <select value={f.subsatker} onChange={set('subsatker')}>
              <option value="">Semua</option>
              {opsi.subsatker.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Luar Satker</span>
            <select value={f.luarSatker} onChange={set('luarSatker')}>
              <option value="">Semua</option>
              <option value="1">Luar Satker saja</option>
              <option value="0">Dalam satker saja</option>
            </select>
          </label>
          <label>
            <span>Jadwal</span>
            <select value={f.jadwal} onChange={set('jadwal')}>
              <option value="">Semua</option>
              <option value="pajak">Pajak bertanda</option>
              <option value="stnk">STNK bertanda</option>
              <option value="servis">Servis bertanda</option>
            </select>
          </label>
          {f.jadwal && (
            <label>
              <span>Tahap</span>
              <select value={f.tahap} onChange={set('tahap')}>
                <option value="">H-{f.jadwal === 'servis' ? 14 : 30} dan jatuh tempo</option>
                {tahapPilihan.map((t) => (
                  <option key={t} value={t}>
                    {t === 'JATUH_TEMPO' ? 'Jatuh tempo' : t}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="sdl-sumda__check">
            <input type="checkbox" checked={tanpaNup} onChange={(e) => setTanpaNup(e.target.checked)} /> Belum ber-NUP
            saja
          </label>
          {jumlahLain > 0 && (
            <button
              type="button"
              className="sdl-sumda__link"
              onClick={() => {
                setF((s) => ({ ...s, jenis: '', subsatker: '', luarSatker: '', jadwal: '', tahap: '' }))
                setTanpaNup(false)
              }}
            >
              Hapus filter lain
            </button>
          )}
        </div>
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
                <th>Gol.</th>
                <th>Jenis / merek</th>
                <th>Nopol dinas</th>
                <th>Nomor rangka</th>
                <th>Kondisi</th>
                <th>Pemegang</th>
                <th>Subsatker</th>
                <th>Tanda</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={9} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="sdl-sumda__empty">
                    <strong>Belum ada kendaraan yang cocok.</strong>
                  </td>
                </tr>
              ) : (
                data.items.map((k) => (
                  <tr key={k.id} className="sdl-sumda__click" onClick={() => onOpen(k.id)}>
                    <td className="sdl-sumda__mono">{k.golongan}</td>
                    <td>
                      <div className="sdl-sumda__who">
                        <strong>{k.jenis}</strong>
                        {k.merekTipe && <span>{k.merekTipe}</span>}
                      </div>
                      {k.tanpaNup && <span className="sdl-sumda__flag">Belum ber-NUP</span>}
                    </td>
                    <td className="sdl-sumda__mono">{k.nopolDinas || '—'}</td>
                    <td className="sdl-sumda__mono">{k.nomorRangka}</td>
                    <td>{k.kondisi}</td>
                    <td>
                      {teksPemegang(k.pemegang) || <span className="sdl-sumda__muted">—</span>}
                      {k.pemegang?.jabatan && <small className="sdl-sumda__sub">{k.pemegang.jabatan}</small>}
                    </td>
                    <td>
                      {k.subsatker || <span className="sdl-sumda__muted">—</span>}
                      {k.luarSatker && <span className="sdl-sumda__flag">Luar Satker</span>}
                    </td>
                    <td>
                      <TahapKendaraan jenis="pajak" t={k.tahapPajak} /> <TahapKendaraan jenis="stnk" t={k.tahapStnk} />{' '}
                      <TahapKendaraan jenis="servis" t={k.tahapServis} />
                    </td>
                    <td>
                      <StatusBadge s={k.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="kendaraan" />
      </div>
      {form && (
        <FormKendaraan
          item={null}
          opsi={opsi}
          onClose={() => setForm(false)}
          onSaved={(id) => {
            setForm(false)
            onChanged()
            onOpen(id)
          }}
        />
      )}
    </>
  )
}
