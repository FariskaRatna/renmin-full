import { useState, useEffect, useCallback } from 'react'
import { TidakTersedia, UUID_RE, OpsiDaftar, tgl } from '../SumdaBersama'
import { Pager } from '../../umum/Pagination'
import { showToast } from '../../umum/UIFeedback'
import { useCaps, useJenis, api, usePager } from './api'
import type { Kegiatan } from './tipe'
import { STATUS } from './konstanta'
import { Badge } from './Komponen'
import { FormKegiatan } from './FormKegiatan'
import { DetailKegiatan } from './DetailKegiatan'

export function KegiatanView({
  initialID,
  userId,
  onLost,
  onKompetensi,
}: {
  initialID?: string
  userId: string
  onLost: () => void
  onKompetensi: () => void
}) {
  const caps = useCaps('/diklat/capabilities', onLost)
  const JENIS = useJenis()
  const [q, setQ] = useState('')
  const [qLive, setQLive] = useState('')
  const [status, setStatus] = useState('')
  const [jenis, setJenis] = useState('')
  const [tahun, setTahun] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [data, setData] = useState<{ items: Kegiatan[]; total: number } | null>(null)
  const [error, setError] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [form, setForm] = useState<{ item: Kegiatan | null } | null>(null)
  useEffect(() => {
    const t = setTimeout(() => setQ(qLive.trim()), 300)
    return () => clearTimeout(t)
  }, [qLive])
  useEffect(() => {
    setPage(1)
  }, [q, status, jenis, tahun, size])
  const load = useCallback(async () => {
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    if (q) p.set('q', q)
    if (status) p.set('status', status)
    if (jenis) p.set('jenis', jenis)
    if (tahun) p.set('tahun', tahun)
    try {
      setData(await api(`/diklat?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [q, status, jenis, tahun, page, size, onLost])
  useEffect(() => {
    void load()
  }, [load])
  useEffect(() => {
    if (initialID && UUID_RE.test(initialID)) setOpenId(initialID)
  }, [initialID])
  const pager = usePager(data?.total ?? 0, size, page, setSize, setPage)
  const thn = new Date().getFullYear()
  return (
    <>
      <div className="sdl-sumda__toolbar">
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari kegiatan</span>
          <input
            type="search"
            value={qLive}
            maxLength={100}
            placeholder="Cari nama kegiatan, penyelenggara, nomor surat…"
            onChange={(e) => setQLive(e.target.value)}
          />
        </label>
        <label>
          <span className="sdl-sumda__sr">Tahun</span>
          <select value={tahun} onChange={(e) => setTahun(e.target.value)}>
            <option value="">Semua tahun</option>
            {[thn + 1, thn, thn - 1, thn - 2, thn - 3].map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Jenis</span>
          <select value={jenis} onChange={(e) => setJenis(e.target.value)}>
            <option value="">Semua jenis</option>
            <OpsiDaftar daftar={JENIS} />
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
            Tambah kegiatan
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
                <th>Kegiatan</th>
                <th>Jenis</th>
                <th className="is-num">Tanggal</th>
                <th className="is-num">Peserta</th>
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
                    <strong>Belum ada kegiatan yang cocok.</strong>
                  </td>
                </tr>
              ) : (
                data.items.map((k) => (
                  <tr key={k.id} className="sdl-sumda__click" onClick={() => setOpenId(k.id)}>
                    <td>
                      <div className="sdl-sumda__who">
                        <strong>{k.nama}</strong>
                        <span>
                          {k.penyelenggara || '—'}
                          {k.lokasi ? ` · ${k.lokasi}` : ''}
                        </span>
                      </div>
                      {k.salinan && <span className="sdl-sumda__flag">Salinan registry lama</span>}
                    </td>
                    <td>{k.jenis}</td>
                    <td className="is-num sdl-sumda__mono">
                      {k.tanggalMulai ? tgl(k.tanggalMulai) : '—'}
                      {k.tanggalSelesai && <small>s.d. {tgl(k.tanggalSelesai)}</small>}
                    </td>
                    <td className="is-num sdl-sumda__mono">{k.jumlahPeserta}</td>
                    <td>
                      <Badge status={k.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="kegiatan" />
      </div>
      {form && (
        <FormKegiatan
          item={form.item}
          onClose={() => setForm(null)}
          onSaved={(k) => {
            setForm(null)
            showToast('Kegiatan disimpan.')
            setOpenId(k.id)
            void load()
          }}
        />
      )}
      {openId && (
        <DetailKegiatan
          id={openId}
          caps={caps}
          userId={userId}
          onClose={() => setOpenId(null)}
          onChanged={() => void load()}
          onEdit={(k) => {
            setOpenId(null)
            setForm({ item: k })
          }}
          onLost={onLost}
          onKompetensi={onKompetensi}
        />
      )}
    </>
  )
}
