import { useMemo, useState, useEffect, useCallback } from 'react'
import { TidakTersedia, OpsiDaftar, SUMDA_BASE, tgl } from '../SumdaBersama'
import { type PagerState, Pager } from '../../umum/Pagination'
import type { Caps, NavPengadaan, Halaman, Paket } from './tipe'
import { filterDariTab, labelBulan, rupiah, sisaTeks } from './format'
import { api } from './api'
import { STATUS, TAHAP } from './konstanta'
import { Fisik, StatusPaket } from './Komponen'
import { FormPaket } from './FormPaket'

export function DaftarPaket({
  caps,
  tab,
  onNavigate,
  onLost,
}: {
  caps: Caps
  tab?: string
  onNavigate: NavPengadaan
  onLost: () => void
}) {
  const awal = useMemo(() => filterDariTab(tab), [tab])
  const [qLive, setQLive] = useState('')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState(awal.status)
  const [jenis, setJenis] = useState('')
  const [tahap, setTahap] = useState(awal.tahap)
  const [bulan, setBulan] = useState(awal.bulan)
  const [perhatian, setPerhatian] = useState(awal.perhatian)
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [data, setData] = useState<Halaman<Paket> | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState(tab === 'baru' && caps.canManage)
  useEffect(() => {
    const t = setTimeout(() => setQ(qLive.trim()), 300)
    return () => clearTimeout(t)
  }, [qLive])
  useEffect(() => {
    setPage(1)
  }, [q, status, jenis, tahap, bulan, perhatian, size])
  const filter = useMemo(() => {
    const p = new URLSearchParams()
    if (q) p.set('q', q)
    if (status) p.set('status', status)
    if (jenis) p.set('jenis', jenis)
    if (tahap) p.set('tahap', tahap)
    if (bulan) p.set('bulan', bulan)
    if (perhatian) p.set('perhatian', '1')
    return p
  }, [q, status, jenis, tahap, bulan, perhatian])
  const load = useCallback(async () => {
    const p = new URLSearchParams(filter)
    p.set('page', String(page))
    p.set('size', String(size))
    try {
      setData(await api(`/pengadaan?${p}`))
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
  const filterDashboard = tahap !== '' || bulan !== '' || perhatian
  return (
    <section className="sdl-sumda">
      <p className="sdl-sumda__rule">
        Paket Belanja Modal Almatsus (akun 532111). Kelola paket berdasarkan penugasan atau referensi REN. Pencatatan di
        sini bukan pengajuan kebutuhan baru.
      </p>
      <div className="sdl-sumda__toolbar">
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari paket</span>
          <input
            type="search"
            value={qLive}
            maxLength={100}
            placeholder="Cari nomor, nama paket, referensi REN…"
            onChange={(e) => setQLive(e.target.value)}
          />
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
        <label>
          <span className="sdl-sumda__sr">Jenis</span>
          <select value={jenis} onChange={(e) => setJenis(e.target.value)}>
            <option value="">Semua jenis</option>
            <OpsiDaftar daftar={caps.opsi.jenis} />
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Tahap</span>
          <select value={tahap} onChange={(e) => setTahap(e.target.value)}>
            <option value="">Semua tahap</option>
            {TAHAP.map((t, i) => (
              <option key={t} value={String(i)}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <span className="sdl-sumda__grow" />
        {caps.canExport && (
          <a className="btn" href={`${SUMDA_BASE}/pengadaan/ekspor.csv${filter.size ? `?${filter}` : ''}`} download>
            Ekspor CSV
          </a>
        )}
        {caps.canManage && (
          <button type="button" className="btn primary" onClick={() => setForm(true)}>
            Registrasi paket Almatsus
          </button>
        )}
      </div>
      {filterDashboard && (
        <p className="sdl-sumda__notice">
          Filter dari dashboard aktif:{' '}
          {[
            perhatian && 'perlu perhatian',
            bulan && `mulai ${labelBulan(bulan)}`,
            tahap !== '' && `tahap ${TAHAP[Number(tahap)]}`,
          ]
            .filter(Boolean)
            .join(' · ')}
          .{' '}
          <button
            type="button"
            className="sdl-sumda__link"
            onClick={() => {
              setTahap('')
              setBulan('')
              setPerhatian(false)
            }}
          >
            Hapus filter
          </button>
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
                <th>Paket pengadaan</th>
                <th>Referensi REN</th>
                <th className="is-num">Nilai</th>
                <th>Tahap aktif</th>
                <th>Progres</th>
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
                    <strong>Tidak ada paket.</strong> Coba filter atau kata kunci lain.
                  </td>
                </tr>
              ) : (
                data.items.map((p) => (
                  <tr key={p.id} className="sdl-sumda__click" onClick={() => onNavigate('paket', { recordID: p.id })}>
                    <td>
                      <div className="sdl-sumda__who">
                        <strong>{p.nama}</strong>
                        <span className="sdl-sumda__mono">
                          {p.nomor} · {p.jenis}
                        </span>
                      </div>
                    </td>
                    <td className="sdl-sumda__mono">{p.referensiRen || <span className="sdl-sumda__muted">—</span>}</td>
                    <td className="is-num sdl-sumda__mono">{rupiah(p.nilai)}</td>
                    <td>
                      {p.tahapLabel}
                      <small className="sdl-sumda__sub">
                        Target {tgl(p.targetSelesai)}
                        {p.perhatian && (
                          <>
                            {' '}
                            ·{' '}
                            <span className="sdl-r5h36__alasan">
                              {p.status === 'Tertunda' ? 'tertunda' : sisaTeks(p.sisaHari)}
                            </span>
                          </>
                        )}
                      </small>
                    </td>
                    <td>
                      <Fisik n={p.fisik} />
                    </td>
                    <td>
                      <StatusPaket s={p.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="paket" />
      </div>
      {form && (
        <FormPaket
          caps={caps}
          item={null}
          onClose={() => setForm(false)}
          onSaved={(p) => {
            setForm(false)
            onNavigate('paket', { recordID: p.id })
          }}
        />
      )}
    </section>
  )
}
