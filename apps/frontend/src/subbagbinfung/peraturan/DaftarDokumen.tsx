import { useState, useEffect, useCallback } from 'react'
import { type Halaman, type Pratinjau, usePagerServer, waktu, UKURAN } from '../BinfungBersama'
import { TidakTersedia } from '../../subbagsumda/SumdaBersama'
import { showToast } from '../../umum/UIFeedback'
import { Pager } from '../../umum/Pagination'
import { LampiranPreview } from '../../umum/LampiranPreview'
import type { Caps, NavPeraturan, Dok, Dialog } from './tipe'
import { useMenu } from './menu'
import { MUAT_ULANG, kode } from './format'
import { FormDokumen } from './FormDokumen'
import { RiwayatRevisi } from './RiwayatRevisi'
import { HapusDialog } from './HapusDialog'

export function DaftarDokumen({
  caps,
  onNavigate,
  onLost,
}: {
  caps: Caps
  onNavigate: NavPeraturan
  onLost: () => void
}) {
  const m = useMenu()
  const [qLive, setQLive] = useState('')
  const [q, setQ] = useState('')
  const [dihapus, setDihapus] = useState(false)
  const [data, setData] = useState<Halaman<Dok> | null>(null)
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [preview, setPreview] = useState<Pratinjau | null>(null)
  const { page, size, setPage, pager } = usePagerServer(data?.total ?? 0)
  useEffect(() => {
    const t = setTimeout(() => setQ(qLive.trim()), 300)
    return () => clearTimeout(t)
  }, [qLive])
  useEffect(() => {
    setPage(1)
  }, [q, dihapus, setPage])
  const load = useCallback(async () => {
    const p = new URLSearchParams()
    if (q) p.set('q', q)
    if (dihapus) p.set('dihapus', '1')
    p.set('page', String(page))
    p.set('size', String(size))
    try {
      setData(await m.api(`/${m.path}?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [q, dihapus, page, size, onLost, m])
  useEffect(() => {
    void load()
  }, [load])
  const selesai = () => {
    setDialog(null)
    void load()
  }
  const gagal = (e: unknown) => {
    showToast((e as Error).message, 'error')
    if (MUAT_ULANG.includes(kode(e))) selesai()
  }
  return (
    <section className="sdl-sumda">
      <div className="sdl-sumda__toolbar">
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari {m.nama}</span>
          <input
            type="search"
            value={qLive}
            maxLength={100}
            placeholder="Cari judul, tentang, atau materi pokok…"
            onChange={(e) => setQLive(e.target.value)}
          />
        </label>
        <label className="sdl-r5h38__sakelar">
          <input type="checkbox" checked={dihapus} onChange={(e) => setDihapus(e.target.checked)} /> Tampilkan yang
          dihapus
        </label>
        <span className="sdl-sumda__grow" />
        {caps.canManage && (
          <button type="button" className="btn primary" onClick={() => setDialog({ k: 'form', id: null })}>
            Tambah {m.nama}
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
          <table className="data-table sdl-sumda__table sdl-r5h41__tabel">
            <thead>
              <tr>
                <th>Judul</th>
                <th>Tentang</th>
                <th className="is-num">Berkas</th>
                <th className="is-num">Diubah</th>
                <th>Aksi</th>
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
                    <strong>{q ? `Tidak ada ${m.nama} yang cocok.` : `Belum ada ${m.nama}.`}</strong>{' '}
                    {q ? 'Coba kata kunci lain.' : caps.canManage ? `Mulai dengan "Tambah ${m.nama}".` : ''}
                  </td>
                </tr>
              ) : (
                data.items.map((d) => {
                  const bisa = caps.canManage && !d.dihapus
                  return (
                    <tr key={d.id} className={d.dihapus ? 'is-ditarik' : undefined}>
                      <td>
                        <div className="sdl-r5h38__sel">
                          <button
                            type="button"
                            className="sdl-sumda__rowlink sdl-r5h41__judul"
                            onClick={() => onNavigate({ recordID: d.id })}
                          >
                            {d.judul}
                          </button>
                          {d.dihapus && <span className="sdl-r5h38__ditarik">Dihapus</span>}
                          {d.dihapus && (
                            <p className="sdl-r5h38__alasan">
                              Dihapus {waktu(d.dihapusAt)}
                              {d.dihapusByName && ` oleh ${d.dihapusByName}`}
                              {d.dihapusAlasan ? ` — ${d.dihapusAlasan}` : ''}
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="sdl-r5h41__tentang">{d.tentang}</td>
                      <td className="is-num sdl-sumda__mono">{d.jumlahLampiran}</td>
                      <td className="is-num">
                        <span className="sdl-sumda__mono">{waktu(d.updatedAt)}</span>
                        {d.updatedByName && <small className="sdl-sumda__sub">{d.updatedByName}</small>}
                      </td>
                      <td className="sdl-r5h38__aksisel">
                        <span className="sdl-r5h38__aksi">
                          {bisa && (
                            <button
                              type="button"
                              className="btn"
                              aria-label={`Edit ${d.judul}`}
                              onClick={() => setDialog({ k: 'form', id: d.id })}
                            >
                              Edit
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn"
                            aria-label={`Riwayat revisi ${d.judul}`}
                            onClick={() => setDialog({ k: 'revisi', d })}
                          >
                            Riwayat revisi
                          </button>
                          {bisa && (
                            <button
                              type="button"
                              className="btn sdl-progar__danger"
                              aria-label={`Hapus ${d.judul}`}
                              onClick={() => setDialog({ k: 'hapus', d })}
                            >
                              Hapus
                            </button>
                          )}
                        </span>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label={m.nama} sizes={UKURAN} />
      </div>
      {dialog?.k === 'form' && (
        <FormDokumen
          caps={caps}
          id={dialog.id}
          onClose={() => setDialog(null)}
          onGagal={gagal}
          onSaved={(id) => {
            if (dialog.id) selesai()
            else {
              setDialog(null)
              onNavigate({ recordID: id })
            }
          }}
        />
      )}
      {dialog?.k === 'revisi' && <RiwayatRevisi d={dialog.d} onClose={() => setDialog(null)} onPreview={setPreview} />}
      {dialog?.k === 'hapus' && (
        <HapusDialog d={dialog.d} onClose={() => setDialog(null)} onSaved={selesai} onGagal={gagal} />
      )}
      {preview && (
        <LampiranPreview
          stored={{ url: preview.url, name: preview.name, mime: 'application/pdf' }}
          maxBytes={caps.maksUkuran}
          title={preview.title}
          note={`Berkas ${m.nama}.`}
          onClose={() => setPreview(null)}
        />
      )}
    </section>
  )
}
