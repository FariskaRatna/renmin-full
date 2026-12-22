import { useCallback, useEffect, useState } from 'react'
import { UKURAN, ukuran, usePagerServer, waktu } from './BinfungBersama'
import { LampiranPreviewR5F15 } from './LampiranPreviewR5F15'
import { Pager } from './PaginationR5H5'
import { PenampilGambarR5H49 } from './PenampilGambarR5H49'
import './PetaProsesBerandaR5H49.css'

type Item = {
  id: string
  judul: string
  updatedAt: string
  berkas: { versi: number; filename: string; tipe: string; tipeLabel: string; size: number }
}
type Halaman = { items: Item[]; total: number; page: number; size: number; maksUkuran: number }

const BASE = '/api/v1/beranda/peta-proses'
const MAKS = 10 * 1024 * 1024
const urlBerkas = (id: string) => `${BASE}/${encodeURIComponent(id)}/berkas`
const PESAN: Record<number, string> = {
  401: 'Sesi berakhir. Silakan login kembali.',
  403: 'Akun ini belum memiliki akses aktif ke ruang kerja BagRenmin, sehingga Peta Proses Bisnis tidak dapat ditampilkan.',
  404: 'Peta Proses Bisnis belum tersedia di server saat ini.',
}

export default function PetaProsesBerandaR5H49() {
  const [qLive, setQLive] = useState('')
  const [q, setQ] = useState('')
  const [data, setData] = useState<Halaman | null>(null)
  const [error, setError] = useState('')
  const [lihat, setLihat] = useState<Item | null>(null)
  const { page, size, setPage, pager } = usePagerServer(data?.total ?? 0, 25)
  useEffect(() => {
    const t = setTimeout(() => setQ(qLive.trim()), 300)
    return () => clearTimeout(t)
  }, [qLive])
  useEffect(() => {
    setPage(1)
  }, [q, setPage])
  const load = useCallback(async () => {
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    if (q) p.set('q', q)
    try {
      const r = await fetch(`${BASE}/?${p}`, { credentials: 'same-origin', cache: 'no-store' })
      if (!r.ok) {
        setError(PESAN[r.status] ?? 'Daftar peta tidak dapat dimuat. Coba beberapa saat lagi.')
        return
      }
      setData((await r.json()) as Halaman)
      setError('')
    } catch {
      setError('Server sedang tidak dapat diakses. Coba beberapa saat lagi.')
    }
  }, [q, page, size])
  useEffect(() => {
    void load()
  }, [load])
  const maks = data?.maksUkuran ?? MAKS
  return (
    <div className="sdl-ppb">
      <div className="sdl-ppb__bar">
        <label className="sdl-ppb__search">
          <span className="sdl-ppb__sr">Cari peta proses bisnis</span>
          <svg
            aria-hidden="true"
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m16 16 5 5" />
          </svg>
          <input
            type="search"
            value={qLive}
            maxLength={100}
            placeholder="Cari judul peta…"
            onChange={(e) => setQLive(e.target.value)}
          />
        </label>
        <p className="sdl-ppb__note">Hanya untuk dilihat. Pengelolaan peta di menu Subbagbinfung.</p>
      </div>
      {error && (
        <p className="sdl-ppb__error" role="alert">
          {error}
        </p>
      )}
      {!error && (
        <div className="sdl-ppb__panel">
          <div className="sdl-ppb__scroll">
            <table className="sdl-ppb__table">
              <thead>
                <tr>
                  <th>Judul</th>
                  <th>Format</th>
                  <th className="is-num">Diperbarui</th>
                  <th>
                    <span className="sdl-ppb__sr">Aksi</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data === null ? (
                  <tr>
                    <td colSpan={4} className="sdl-ppb__muted" aria-live="polite">
                      Memuat…
                    </td>
                  </tr>
                ) : data.items.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="sdl-ppb__empty">
                      <strong>{q ? 'Tidak ada peta yang cocok.' : 'Belum ada peta proses bisnis.'}</strong>{' '}
                      {q ? 'Coba kata kunci lain.' : 'Peta yang diunggah Subbagbinfung akan tampil di sini.'}
                    </td>
                  </tr>
                ) : (
                  data.items.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <button
                          type="button"
                          className="sdl-ppb__judul"
                          onClick={() => setLihat(p)}
                          aria-label={`Lihat ${p.judul}`}
                        >
                          {p.judul}
                        </button>
                      </td>
                      <td>
                        <span className="sdl-ppb__format">{p.berkas.tipeLabel}</span>{' '}
                        <span className="sdl-ppb__muted">{ukuran(p.berkas.size)}</span>
                      </td>
                      <td className="is-num sdl-ppb__mono">{waktu(p.updatedAt)}</td>
                      <td className="sdl-ppb__aksi">
                        <button
                          type="button"
                          className="sdl-ppb__btn"
                          onClick={() => setLihat(p)}
                          aria-label={`Lihat ${p.judul}`}
                        >
                          Lihat
                        </button>
                        <a className="sdl-ppb__btn" href={urlBerkas(p.id)} download aria-label={`Unduh ${p.judul}`}>
                          Unduh
                        </a>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {data && data.total > 0 && <Pager pager={pager} label="Peta Proses Bisnis" sizes={UKURAN} />}
        </div>
      )}
      {lihat &&
        (lihat.berkas.tipe === 'pdf' ? (
          <LampiranPreviewR5F15
            stored={{ url: urlBerkas(lihat.id), name: lihat.berkas.filename, mime: 'application/pdf' }}
            maxBytes={maks}
            title={lihat.judul}
            note="Peta proses bisnis Subbagbinfung. Unduh lewat tombol di daftar."
            onClose={() => setLihat(null)}
          />
        ) : (
          <PenampilGambarR5H49
            url={urlBerkas(lihat.id)}
            nama={lihat.berkas.filename}
            judul={lihat.judul}
            tipe={lihat.berkas.tipe as 'png' | 'jpg' | 'webp'}
            maksUkuran={maks}
            onClose={() => setLihat(null)}
          />
        ))}
    </div>
  )
}
