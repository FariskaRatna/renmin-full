import { useState, useCallback, useEffect, useMemo } from 'react'
import { TidakTersedia, UUID_RE, labelNomor, tgl } from '../SumdaBersama'
import { type PagerState, Pager } from '../../umum/Pagination'
import { showToast } from '../../umum/UIFeedback'
import type { Caps, Karier } from './tipe'
import { api } from './api'
import { JENIS, JENIS_LABEL, STATUS } from './konstanta'
import { StatusBadge } from './Komponen'
import { FormPengajuan } from './FormPengajuan'
import { DetailPengajuan } from './DetailPengajuan'
import '../../subbagren/Progar.css'
import '../SumdaPersonel.css'
import '../SumdaKarier.css'

export default function SumdaKarier({ initialID, userId }: { initialID?: string; userId: string }) {
  const [unavailable, setUnavailable] = useState(false)
  const lost = useCallback(() => setUnavailable(true), [])
  const [caps, setCaps] = useState<Caps | null>(null)
  useEffect(() => {
    api<Caps>('/karier/capabilities')
      .then(setCaps)
      .catch((e) => {
        if (e instanceof TidakTersedia) lost()
      })
  }, [lost])

  const [q, setQ] = useState('')
  const [qLive, setQLive] = useState('')
  const [status, setStatus] = useState('')
  const [jenis, setJenis] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [data, setData] = useState<{ items: Karier[]; total: number } | null>(null)
  const [error, setError] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [baru, setBaru] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setQ(qLive.trim()), 300)
    return () => clearTimeout(t)
  }, [qLive])
  useEffect(() => {
    setPage(1)
  }, [q, status, jenis, size])
  const load = useCallback(async () => {
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    if (q) p.set('q', q)
    if (status) p.set('status', status)
    if (jenis) p.set('jenis', jenis)
    try {
      setData(await api(`/karier?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) lost()
      else setError((e as Error).message)
    }
  }, [q, status, jenis, page, size, lost])
  useEffect(() => {
    void load()
  }, [load])
  useEffect(() => {
    if (initialID && UUID_RE.test(initialID)) setOpenId(initialID)
  }, [initialID])

  const pager: PagerState = useMemo(() => {
    const total = data?.total ?? 0
    return {
      total,
      size,
      page,
      pageCount: Math.max(1, Math.ceil(total / size)),
      start: (page - 1) * size,
      setSize,
      setPage,
    } as PagerState
  }, [data, size, page])

  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>Karier &amp; Mutasi tidak tersedia di server saat ini.</strong>
          <p>
            Layanan ini sedang dialihkan. Data pengajuan tidak hilang; coba lagi beberapa saat lagi atau hubungi admin
            sistem.
          </p>
        </div>
      </section>
    )

  return (
    <section className="sdl-sumda">
      <div className="sdl-sumda__toolbar">
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari pengajuan</span>
          <input
            type="search"
            value={qLive}
            maxLength={100}
            placeholder="Cari nama, NRP, NIP, atau nomor referensi…"
            onChange={(e) => setQLive(e.target.value)}
          />
        </label>
        <label>
          <span className="sdl-sumda__sr">Jenis</span>
          <select value={jenis} onChange={(e) => setJenis(e.target.value)}>
            <option value="">Semua jenis</option>
            {JENIS.map((j) => (
              <option key={j.key} value={j.key}>
                {JENIS_LABEL[j.key]}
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
          <button type="button" className="btn primary" onClick={() => setBaru(true)}>
            Buat pengajuan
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
                <th>Usulan</th>
                <th className="is-num">Tgl. usulan</th>
                <th className="is-num">TMT</th>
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
                    <strong>Belum ada pengajuan yang cocok.</strong>
                  </td>
                </tr>
              ) : (
                data.items.map((k) => (
                  <tr key={k.id} className="sdl-sumda__click" onClick={() => setOpenId(k.id)}>
                    <td>
                      <div className="sdl-sumda__who">
                        <strong>{k.personel.nama}</strong>
                        <span className="sdl-sumda__mono">{labelNomor(k.personel)}</span>
                      </div>
                      {k.personel.terarsip && <span className="sdl-sumda__flag">Personel terarsip</span>}
                    </td>
                    <td>
                      {JENIS_LABEL[k.jenis]}
                      {k.nomorReferensi && <small className="sdl-sumda__sub sdl-sumda__mono">{k.nomorReferensi}</small>}
                    </td>
                    <td>{k.ringkas}</td>
                    <td className="is-num sdl-sumda__mono">{tgl(k.tanggalUsulan)}</td>
                    <td className="is-num sdl-sumda__mono">{k.tanggalEfektif ? tgl(k.tanggalEfektif) : '—'}</td>
                    <td>
                      <StatusBadge status={k.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="pengajuan" />
      </div>
      {baru && (
        <FormPengajuan
          onClose={() => setBaru(false)}
          onSaved={(k) => {
            setBaru(false)
            showToast('Pengajuan dicatat.')
            setOpenId(k.id)
            void load()
          }}
        />
      )}
      {openId && (
        <DetailPengajuan
          id={openId}
          caps={caps}
          userId={userId}
          onClose={() => setOpenId(null)}
          onChanged={() => void load()}
          onLost={lost}
        />
      )}
    </section>
  )
}
