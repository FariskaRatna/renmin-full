import { useState, useEffect, useCallback } from 'react'
import { TidakTersedia, UUID_RE, OpsiDaftar, labelNomor, tgl } from '../SumdaBersama'
import { Pager } from '../../umum/Pagination'
import { showToast } from '../../umum/UIFeedback'
import { useCaps, useKategori, api, usePager } from './api'
import type { Tahap, Kompetensi } from './tipe'
import { TAHAP } from './konstanta'
import { TahapBadge, sisaTeks } from './Komponen'
import { FormKompetensi } from './FormKompetensi'
import { DetailKompetensi } from './DetailKompetensi'

export function KompetensiView({
  initialID,
  userId,
  onLost,
}: {
  initialID?: string
  userId: string
  onLost: () => void
}) {
  const caps = useCaps('/kompetensi/capabilities', onLost)
  const KATEGORI = useKategori()
  const [q, setQ] = useState('')
  const [qLive, setQLive] = useState('')
  const [tahap, setTahap] = useState<Tahap | ''>('')
  const [kategori, setKategori] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [data, setData] = useState<{ items: Kompetensi[]; total: number } | null>(null)
  const [ringkas, setRingkas] = useState<Record<Tahap, number> | null>(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [form, setForm] = useState<{ item?: Kompetensi } | null>(null)
  useEffect(() => {
    const t = setTimeout(() => setQ(qLive.trim()), 300)
    return () => clearTimeout(t)
  }, [qLive])
  useEffect(() => {
    setPage(1)
  }, [q, tahap, kategori, size])
  const load = useCallback(async () => {
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    if (q) p.set('q', q)
    if (tahap) p.set('tahap', tahap)
    if (kategori) p.set('kategori', kategori)
    try {
      setData(await api(`/kompetensi?${p}`))
      setError('')
      setRingkas((await api<{ ringkas: Record<Tahap, number> }>('/kompetensi/alert')).ringkas)
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [q, tahap, kategori, page, size, onLost])
  useEffect(() => {
    void load()
  }, [load])
  useEffect(() => {
    if (initialID && UUID_RE.test(initialID)) setOpen(initialID)
  }, [initialID])
  const pager = usePager(data?.total ?? 0, size, page, setSize, setPage)
  return (
    <>
      <nav className="sdl-sumda__tabs sdl-diklat__alert" aria-label="Saring tahap kedaluwarsa">
        <button
          type="button"
          className={tahap === '' ? 'is-on' : ''}
          aria-pressed={tahap === ''}
          onClick={() => setTahap('')}
        >
          Semua
        </button>
        {TAHAP.map((t) => (
          <button
            key={t.key}
            type="button"
            className={tahap === t.key ? 'is-on' : ''}
            aria-pressed={tahap === t.key}
            onClick={() => setTahap(t.key)}
          >
            {t.label} <span>{ringkas?.[t.key] ?? '–'}</span>
          </button>
        ))}
      </nav>
      <p className="sdl-sumda__rule">
        Alert dihitung dari tanggal "berlaku sampai" untuk personel Aktif: H-60 (31–60 hari), H-30 (1–30), Kedaluwarsa
        (hari ini atau terlewat). Kompetensi tanpa batas tidak masuk alert; yang sudah punya pengganti bernama sama
        dengan masa berlaku lebih lama juga tidak.
      </p>
      <div className="sdl-sumda__toolbar">
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari kompetensi</span>
          <input
            type="search"
            value={qLive}
            maxLength={100}
            placeholder="Cari kompetensi, nomor, penerbit, nama/NRP/NIP personel…"
            onChange={(e) => setQLive(e.target.value)}
          />
        </label>
        <label>
          <span className="sdl-sumda__sr">Kategori</span>
          <select value={kategori} onChange={(e) => setKategori(e.target.value)}>
            <option value="">Semua kategori</option>
            <OpsiDaftar daftar={KATEGORI} />
          </select>
        </label>
        <span className="sdl-sumda__grow" />
        {caps?.canManage && (
          <button type="button" className="btn primary" onClick={() => setForm({})}>
            Catat kompetensi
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
                <th>Kompetensi</th>
                <th>Kategori</th>
                <th className="is-num">Berlaku sampai</th>
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={4} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={4} className="sdl-sumda__empty">
                    <strong>Belum ada kompetensi yang cocok.</strong>
                  </td>
                </tr>
              ) : (
                data.items.map((x) => (
                  <tr key={x.id} className="sdl-sumda__click" onClick={() => setOpen(x.id)}>
                    <td>
                      <div className="sdl-sumda__who">
                        <strong>{x.personel.nama}</strong>
                        <span className="sdl-sumda__mono">{labelNomor(x.personel)}</span>
                      </div>
                      {x.personel.terarsip && <span className="sdl-sumda__flag">Personel terarsip</span>}
                    </td>
                    <td>
                      <strong>{x.nama}</strong>
                      {x.nomor && <small className="sdl-sumda__sub sdl-sumda__mono">{x.nomor}</small>}
                    </td>
                    <td>{x.kategori}</td>
                    <td className="is-num">
                      <span className="sdl-sumda__mono">{x.berlakuSampai ? tgl(x.berlakuSampai) : 'Tanpa batas'}</span>
                      <small className="sdl-sumda__sub">
                        {x.tahap ? <TahapBadge tahap={x.tahap} /> : x.berlakuSampai ? sisaTeks(x.sisaHari) : ''}
                      </small>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="kompetensi" />
      </div>
      {form && (
        <FormKompetensi
          item={form.item}
          onClose={() => setForm(null)}
          onSaved={(x) => {
            setForm(null)
            showToast('Kompetensi disimpan.')
            setOpen(x.id)
            void load()
          }}
        />
      )}
      {open && (
        <DetailKompetensi
          id={open}
          caps={caps}
          userId={userId}
          onClose={() => setOpen(null)}
          onChanged={() => void load()}
          onEdit={(x) => {
            setOpen(null)
            setForm({ item: x })
          }}
          onLost={onLost}
        />
      )}
    </>
  )
}
