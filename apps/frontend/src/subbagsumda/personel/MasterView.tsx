import { useState, useEffect, useCallback, useMemo } from 'react'
import { TidakTersedia, UUID_RE, labelNomor, ApiError, tgl } from '../SumdaBersama'
import { showToast, confirmDialog } from '../../umum/UIFeedback'
import { type PagerState, Pager } from '../../umum/Pagination'
import type { FilterKey, SumdaNav, ListResp, Personel } from './tipe'
import { useCaps, useOpsi, useRanks, api } from './api'
import { GOLONGAN_PNS, TANDA, AGAMA, STATUS } from './konstanta'
import { TahapBadge, sisaTeks, StatusBadge } from './Komponen'
import { DetailDialog } from './DetailDialog'
import { PersonelForm } from './PersonelForm'

const FILTER_LAIN: { key: Exclude<FilterKey, 'bagian'>; label: string }[] = [
  { key: 'pangkat', label: 'Pangkat' },
  { key: 'jenis', label: 'Jenis' },
  { key: 'jabatan', label: 'Jabatan' },
  { key: 'nivelering', label: 'Nivelering' },
  { key: 'tanda', label: 'Polwan / PNS wanita' },
  { key: 'agama', label: 'Agama' },
  { key: 'dikum', label: 'Dikum' },
  { key: 'dikbang', label: 'Dikbang' },
]

const FILTER_KOSONG: Record<FilterKey, string> = {
  bagian: '',
  pangkat: '',
  jenis: '',
  jabatan: '',
  nivelering: '',
  tanda: '',
  agama: '',
  dikum: '',
  dikbang: '',
}

export function MasterView({
  initialID,
  onLost,
  onNavigate,
}: {
  initialID?: string
  onLost: () => void
  onNavigate: SumdaNav
}) {
  const caps = useCaps()
  const [opsi, muatOpsi] = useOpsi()
  const ranks = useRanks()
  const [q, setQ] = useState('')
  const [qLive, setQLive] = useState('')
  const [status, setStatus] = useState('')
  const [filter, setFilter] = useState<Record<FilterKey, string>>(FILTER_KOSONG)
  const [lainTerbuka, setLainTerbuka] = useState(false)
  const [belum, setBelum] = useState(false)
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [data, setData] = useState<ListResp | null>(null)
  const [error, setError] = useState('')
  const [detail, setDetail] = useState<Personel | null>(null)
  const [form, setForm] = useState<{ item: Personel | null } | null>(null)
  const kunciFilter = JSON.stringify(filter)
  const jumlahLain = FILTER_LAIN.filter((f) => filter[f.key]).length
  const adaFilter = Boolean(q || status || belum || Object.values(filter).some(Boolean))

  useEffect(() => {
    const t = setTimeout(() => setQ(qLive.trim()), 300)
    return () => clearTimeout(t)
  }, [qLive])
  useEffect(() => {
    setPage(1)
  }, [q, status, kunciFilter, belum, size])

  const load = useCallback(async () => {
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    if (q) p.set('q', q)
    if (status) p.set('status', status)
    for (const [k, v] of Object.entries(JSON.parse(kunciFilter) as Record<string, string>)) if (v) p.set(k, v)
    if (belum) p.set('lengkap', 'belum')
    try {
      setData(await api<ListResp>(`/personel?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [q, status, kunciFilter, belum, page, size, onLost])
  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!initialID) return
    if (!UUID_RE.test(initialID)) {
      showToast('Tautan personel tidak valid.', 'error')
      return
    }
    api<{ item: Personel }>(`/personel/${encodeURIComponent(initialID)}`)
      .then((r) => setDetail(r.item))
      .catch((e) => {
        if (e instanceof TidakTersedia) onLost()
        else showToast((e as Error).message, 'error')
      })
  }, [initialID, onLost])

  const pager: PagerState = useMemo(() => {
    const total = data?.total ?? 0
    const pageCount = Math.max(1, Math.ceil(total / size))
    return { total, size, page, pageCount, start: (page - 1) * size, setSize, setPage } as PagerState
  }, [data, size, page])

  async function arsip(p: Personel) {
    if (
      !(await confirmDialog(
        `Arsipkan ${p.nama} (${labelNomor(p)}) dari Master Personel? Data tidak tampil lagi di daftar dan alert.`,
        { confirmLabel: 'Arsipkan', danger: true },
      ))
    )
      return
    try {
      await api(`/personel/${p.id}?version=${p.version}`, 'DELETE')
      showToast('Personel diarsipkan.')
      setDetail(null)
      void load()
    } catch (e) {
      showToast((e as Error).message, 'error')
      if (e instanceof ApiError && e.code === 'version_conflict') {
        setDetail(null)
        void load()
      }
    }
  }

  const setF = (k: FilterKey) => (e: { target: { value: string } }) => setFilter((s) => ({ ...s, [k]: e.target.value }))
  const pilihanFilter = (k: Exclude<FilterKey, 'bagian'>): { value: string; label: string }[] => {
    const teks = (xs: string[]) => xs.map((x) => ({ value: x, label: x }))
    switch (k) {
      case 'pangkat':
        return [
          ...ranks.map((r) => ({ value: r.code, label: r.shortName })),
          ...GOLONGAN_PNS.map((g) => ({ value: g, label: `Golongan ${g}` })),
        ]
      case 'jenis':
        return teks(['Polri', 'PNS'])
      case 'jabatan':
        return teks((opsi?.jabatan ?? []).map((o) => o.name))
      case 'nivelering':
        return teks(opsi?.filter.nivelering ?? [])
      case 'tanda':
        return teks(opsi?.filter.tanda ?? TANDA)
      case 'agama':
        return teks(opsi?.filter.agama ?? AGAMA)
      case 'dikum':
        return teks(opsi?.filter.dikum ?? [])
      case 'dikbang':
        return teks(opsi?.filter.dikbang ?? [])
    }
  }
  function hapusFilter() {
    setQLive('')
    setQ('')
    setStatus('')
    setFilter(FILTER_KOSONG)
    setBelum(false)
  }

  return (
    <section className="sdl-sumda">
      <div className="sdl-sumda__toolbar">
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari personel</span>
          <input
            type="search"
            value={qLive}
            maxLength={100}
            placeholder="Cari nama, NRP, NIP, pangkat, jabatan, bagian…"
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
          <span className="sdl-sumda__sr">Bagian</span>
          <select value={filter.bagian} onChange={setF('bagian')}>
            <option value="">Semua bagian</option>
            {(opsi?.bagian ?? []).map((o) => (
              <option key={o.code}>{o.name}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={`btn sdl-sumda__more${jumlahLain ? ' is-on' : ''}`}
          aria-expanded={lainTerbuka}
          aria-controls="sumda-filter-lain"
          onClick={() => setLainTerbuka((v) => !v)}
        >
          Filter lain{jumlahLain ? <span className="sdl-sumda__mono"> ({jumlahLain})</span> : null}
        </button>
        <span className="sdl-sumda__grow" />
        {caps?.canImport && (
          <button type="button" className="btn" onClick={() => onNavigate('personel', { tab: 'impor' })}>
            Impor Excel
          </button>
        )}
        {caps?.canCreate && (
          <button type="button" className="btn primary" onClick={() => setForm({ item: null })}>
            Tambah personel
          </button>
        )}
      </div>
      {lainTerbuka && (
        <div id="sumda-filter-lain" className="sdl-sumda__filters" role="group" aria-label="Filter lain">
          {FILTER_LAIN.map((f) => (
            <label key={f.key}>
              <span>{f.label}</span>
              <select value={filter[f.key]} onChange={setF(f.key)}>
                <option value="">Semua</option>
                {pilihanFilter(f.key).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label className="sdl-sumda__check">
            <input type="checkbox" checked={belum} onChange={(e) => setBelum(e.target.checked)} /> Belum lengkap saja
          </label>
          {adaFilter && (
            <button type="button" className="sdl-sumda__link" onClick={hapusFilter}>
              Hapus semua filter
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
                <th>Personel</th>
                <th className="is-num">NRP</th>
                <th className="is-num">NIP</th>
                <th>Pangkat / jabatan</th>
                <th>Bagian</th>
                <th>Nivelering</th>
                <th className="is-num">Tanggal pensiun</th>
                <th>Status</th>
                <th>
                  <span className="sdl-sumda__sr">Aksi</span>
                </th>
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
                    <strong>Tidak ada personel yang cocok.</strong>{' '}
                    {adaFilter ? 'Ubah kata kunci atau filter.' : caps?.canImport ? 'Mulai dengan Impor Excel.' : ''}
                  </td>
                </tr>
              ) : (
                data.items.map((p) => (
                  <tr key={p.id} className="sdl-sumda__click" onClick={() => setDetail(p)}>
                    <td>
                      <strong>{p.nama}</strong>
                      {p.perluDilengkapi && <span className="sdl-sumda__flag">Perlu dilengkapi</span>}
                    </td>
                    <td className="is-num">
                      <span className="sdl-sumda__mono">{p.nrp || <span className="sdl-sumda__muted">—</span>}</span>
                    </td>
                    <td className="is-num">
                      <span className="sdl-sumda__mono">{p.nip || <span className="sdl-sumda__muted">—</span>}</span>
                    </td>
                    <td>
                      {p.pangkatLabel ? (
                        <>
                          <span>{p.pangkatLabel}</span>
                          {p.jabatan && <small className="sdl-sumda__sub">{p.jabatan}</small>}
                        </>
                      ) : (
                        p.jabatan || <span className="sdl-sumda__muted">—</span>
                      )}
                    </td>
                    <td>{p.bagian || <span className="sdl-sumda__muted">—</span>}</td>
                    <td>{p.nivelering || <span className="sdl-sumda__muted">—</span>}</td>
                    <td className="is-num">
                      <span className="sdl-sumda__mono">
                        {p.tanggalPensiun ? tgl(p.tanggalPensiun) : 'Belum diisi'}
                      </span>
                      <small className="sdl-sumda__sub">
                        {p.tahap ? <TahapBadge tahap={p.tahap} /> : sisaTeks(p.sisaHari)}
                      </small>
                    </td>
                    <td>
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="sdl-sumda__actions" onClick={(e) => e.stopPropagation()}>
                      {caps?.canUpdate && (
                        <button type="button" className="btn" onClick={() => setForm({ item: p })}>
                          Ubah
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="personel" />
      </div>
      {detail && (
        <DetailDialog
          p={detail}
          caps={caps}
          onClose={() => setDetail(null)}
          onEdit={(full) => {
            setForm({ item: full })
            setDetail(null)
          }}
          onArchive={() => void arsip(detail)}
        />
      )}
      {form && (
        <PersonelForm
          item={form.item}
          opsi={opsi}
          ranks={ranks}
          bolehTambahOpsi={Boolean(caps?.canManageOpsi)}
          onOpsiBerubah={muatOpsi}
          onClose={() => setForm(null)}
          onSaved={(saved, conflict) => {
            setForm(null)
            if (!conflict) {
              showToast(form.item ? 'Perubahan disimpan.' : 'Personel ditambahkan.')
              setDetail(saved)
            }
            void load()
          }}
        />
      )}
    </section>
  )
}
