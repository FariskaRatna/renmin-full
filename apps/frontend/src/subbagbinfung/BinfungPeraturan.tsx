import { createContext, useCallback, useContext, useEffect, useState, type FormEvent } from 'react'
import {
  BarisBerkasBaru,
  BarisVersi,
  DaftarPeristiwa,
  Field,
  Kaki,
  PilihBerkas,
  TIPE,
  TarikDialog,
  UKURAN,
  acceptTipe,
  bisaPratinjau,
  extCocok,
  keBerkasBaru,
  labelTipe,
  namaAman,
  panjang,
  ukuran,
  usePagerServer,
  waktu,
  type BerkasBaru,
  type GantiBerkas,
  type Halaman,
  type Peristiwa,
  type Pratinjau,
  type Versi,
} from './BinfungBersama'
import { LampiranPreview } from '../umum/LampiranPreview'
import { Pager } from '../umum/Pagination'
import { ApiError, Shade, TidakTersedia, UUID_RE, makeApi } from '../subbagsumda/SumdaBersama'
import { showToast } from '../umum/UIFeedback'
import '../subbagren/Progar.css'
import '../subbagsumda/SumdaPersonel.css'
import '../subbagsumda/SumdaKarier.css'
import '../subbagsumda/SumdaPengadaan.css'
import './BinfungPerkasatfung.css'

type Dok = {
  id: string
  judul: string
  tentang: string
  materiPokok?: string
  jumlahLampiran: number
  dihapus: boolean
  dihapusAt: string | null
  dihapusByName: string
  dihapusAlasan: string
  version: number
  createdAt: string
  createdByName: string
  updatedAt: string
  updatedByName: string
}
type Lampiran = {
  id: string
  dihapus: boolean
  dihapusAt: string | null
  dihapusAlasan: string
  dihapusByName: string
  createdAt: string
  jumlahVersi: number
  versiTerbaru: Versi
}
type Detail = { item: Dok; lampiran: Lampiran[] }
type Caps = {
  canRead: boolean
  canManage: boolean
  maksLampiran: number
  maksLampiranTotal: number
  maksVersi: number
  maksUkuran: number
  tipe: string[]
  maksJudul: number
  maksTentang: number
  maksMateri: number
}
export type NavPeraturan = (o?: { recordID?: string }) => void

const BASE = '/api/v1/subbagbinfung'
const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  not_found: 'Data tidak ditemukan.',
  sudah_dihapus: 'Data ini sudah dihapus sebelumnya.',
  version_conflict:
    'Data sudah berubah sejak terakhir dimuat (oleh Anda di bagian lain atau pengguna lain). Data dimuat ulang; periksa lalu ulangi.',
  batas_versi: 'Batas versi untuk berkas ini sudah tercapai.',
  batas_lampiran: 'Batas berkas untuk dokumen ini sudah tercapai (berkas aktif, atau total termasuk yang dihapus).',
  invalid_file_type:
    'Isi berkas tidak sesuai jenisnya atau rusak. Terima: PDF (tidak terkunci kata sandi) dan Word tanpa makro (.docx).',
  file_too_large: 'Berkas lebih dari 10 MB.',
  one_file_required: 'Unggah tepat satu berkas.',
  evidence_encryption_unavailable: 'Penyimpanan berkas aman sedang tidak tersedia. Hubungi admin sistem.',
  evidence_integrity_failure: 'Berkas tidak lolos pemeriksaan keutuhan. Hubungi admin sistem.',
  file_storage_unavailable: 'Penyimpanan berkas sedang tidak tersedia. Coba beberapa saat lagi.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}
type Menu = {
  path: 'dokumen-hukum' | 'perpol'
  nama: string
  contohJudul: string
  contohTentang: string
  tidakTersedia: string
  api: ReturnType<typeof makeApi>
}
function menu(path: Menu['path'], nama: string, contohJudul: string, contohTentang: string): Menu {
  const tidakTersedia = `Modul ${nama} tidak tersedia di server saat ini.`
  return { path, nama, contohJudul, contohTentang, tidakTersedia, api: makeApi(ERRORS, tidakTersedia, BASE) }
}
export const MENU_DOKUMEN_HUKUM = menu(
  'dokumen-hukum',
  'Dokumen Hukum',
  'Undang-Undang Nomor 2 Tahun 2002',
  'Kepolisian Negara Republik Indonesia',
)
export const MENU_PERPOL = menu(
  'perpol',
  'Perpol',
  'Peraturan Kepolisian Negara Republik Indonesia Nomor 7 Tahun 2022',
  'Kode Etik Profesi dan Komisi Kode Etik Kepolisian Negara Republik Indonesia',
)
const MenuCtx = createContext<Menu>(MENU_DOKUMEN_HUKUM)
const useMenu = () => useContext(MenuCtx)
const enc = encodeURIComponent
const kode = (e: unknown) => (e instanceof ApiError ? e.code : '')
const MUAT_ULANG = ['version_conflict', 'sudah_dihapus', 'not_found']
const LABEL_FIELD: Record<string, string> = {
  judul: 'Judul',
  tentang: 'Tentang',
  materiPokok: 'Materi pokok',
  alasan: 'Alasan',
}
const urlBerkas = (m: Menu, id: string, lampId: string, versi: number | 'terbaru') =>
  `${BASE}/${m.path}/${enc(id)}/lampiran/${enc(lampId)}/versi/${versi}/berkas`

export default function BinfungPeraturan({
  menu: m,
  initialID,
  onNavigate,
}: {
  menu: Menu
  initialID?: string
  onNavigate: NavPeraturan
}) {
  return (
    <MenuCtx.Provider value={m}>
      <HalamanPeraturan initialID={initialID} onNavigate={onNavigate} />
    </MenuCtx.Provider>
  )
}

function HalamanPeraturan({ initialID, onNavigate }: { initialID?: string; onNavigate: NavPeraturan }) {
  const m = useMenu()
  const [caps, setCaps] = useState<Caps | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const lost = useCallback(() => setUnavailable(true), [])
  useEffect(() => {
    m.api<Caps>(`/${m.path}/capabilities`)
      .then(setCaps)
      .catch((e) => {
        if (e instanceof TidakTersedia) lost()
        else showToast((e as Error).message, 'error')
      })
  }, [lost, m])
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>{m.tidakTersedia}</strong>
          <p>Data tidak hilang; coba lagi beberapa saat lagi atau hubungi admin sistem.</p>
        </div>
      </section>
    )
  if (caps && !caps.canRead)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice" role="note">
          <strong>Akun ini tidak memegang hak baca {m.nama}.</strong>
          <p>Menu Subbagbinfung lain tetap bisa dibuka dari menu samping.</p>
        </div>
      </section>
    )
  if (!caps)
    return (
      <p className="sdl-sumda__muted" aria-live="polite">
        Memuat…
      </p>
    )
  const id = initialID && UUID_RE.test(initialID) ? initialID : undefined
  if (id) return <DetailDokumen key={id} id={id} caps={caps} onNavigate={onNavigate} onLost={lost} />
  return <DaftarDokumen caps={caps} onNavigate={onNavigate} onLost={lost} />
}

type Dialog = { k: 'form'; id: string | null } | { k: 'revisi'; d: Dok } | { k: 'hapus'; d: Dok }

function DaftarDokumen({ caps, onNavigate, onLost }: { caps: Caps; onNavigate: NavPeraturan; onLost: () => void }) {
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

function HapusDialog({
  d,
  onClose,
  onSaved,
  onGagal,
}: {
  d: Dok
  onClose: () => void
  onSaved: () => void
  onGagal: (e: unknown) => void
}) {
  const m = useMenu()
  return (
    <TarikDialog
      judul={`Hapus ${m.nama}`}
      nama={d.judul}
      kodeMuatUlang={MUAT_ULANG}
      penjelasan={
        'Dokumen hilang dari daftar, tetapi tidak dimusnahkan: isi dan seluruh berkasnya tetap tersimpan, bisa dilihat lewat "Tampilkan yang dihapus", dan tercatat di Riwayat revisi.'
      }
      onClose={onClose}
      onGagal={onGagal}
      kirim={(alasan) =>
        m.api(`/${m.path}/${enc(d.id)}/hapus`, 'POST', { ...(alasan ? { alasan } : {}), version: d.version })
      }
      onSaved={() => {
        showToast(`${m.nama} dihapus.`)
        onSaved()
      }}
    />
  )
}

function DetailDokumen({
  id,
  caps,
  onNavigate,
  onLost,
}: {
  id: string
  caps: Caps
  onNavigate: NavPeraturan
  onLost: () => void
}) {
  const m = useMenu()
  const [d, setD] = useState<Detail | null>(null)
  const [error, setError] = useState('')
  const [dihapus, setDihapus] = useState(false)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [preview, setPreview] = useState<Pratinjau | null>(null)
  const muat = useCallback(async () => {
    try {
      setD(await m.api<Detail>(`/${m.path}/${enc(id)}${dihapus ? '?dihapus=1' : ''}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [id, dihapus, onLost, m])
  useEffect(() => {
    void muat()
  }, [muat])
  const kembali = (
    <button type="button" className="sdl-r5h36__kembali" onClick={() => onNavigate()}>
      ← Kembali ke daftar {m.nama}
    </button>
  )
  if (!d)
    return (
      <section className="sdl-sumda">
        {kembali}
        <p className={error ? 'sdl-progar__error' : 'sdl-sumda__muted'} role={error ? 'alert' : undefined}>
          {error || 'Memuat…'}
        </p>
      </section>
    )
  const p = d.item
  const kelola = caps.canManage && !p.dihapus
  const selesai = () => {
    setDialog(null)
    void muat()
  }
  const gagal = (e: unknown) => {
    showToast((e as Error).message, 'error')
    if (MUAT_ULANG.includes(kode(e))) selesai()
  }
  return (
    <section className="sdl-sumda">
      {kembali}
      <div className="sdl-r5h36__head">
        <div>
          <span className="sdl-progar__eyebrow">{m.nama}</span>
          <h2 className="sdl-r5h38__clamp">{p.judul}</h2>
          <p>
            {p.dihapus && <span className="sdl-r5h38__ditarik">Dihapus</span>}
            <span>
              diperbarui {waktu(p.updatedAt)}
              {p.updatedByName && ` oleh ${p.updatedByName}`}
            </span>
          </p>
        </div>
        <div className="sdl-r5h36__aksi">
          {kelola && (
            <button type="button" className="btn sdl-progar__danger" onClick={() => setDialog({ k: 'hapus', d: p })}>
              Hapus
            </button>
          )}
          <button type="button" className="btn" onClick={() => setDialog({ k: 'revisi', d: p })}>
            Riwayat revisi
          </button>
          {kelola && (
            <button type="button" className="btn primary" onClick={() => setDialog({ k: 'form', id: p.id })}>
              Edit
            </button>
          )}
        </div>
      </div>
      {p.dihapus && (
        <div className="sdl-sumda__notice is-warn sdl-r5h38__kunci" role="status">
          <strong>Dihapus.</strong> {waktu(p.dihapusAt)}
          {p.dihapusByName ? ` oleh ${p.dihapusByName}` : ''}
          {p.dihapusAlasan ? ` — ${p.dihapusAlasan}` : ''}. Isi dan berkas tetap tersimpan dan bisa diunduh, tetapi
          tidak dapat diubah.
        </div>
      )}
      <section className="panel sdl-sumda__block" aria-labelledby={`${m.path}-isi-h`}>
        <header>
          <h2 id={`${m.path}-isi-h`}>Isi</h2>
        </header>
        <div className="sdl-sumda__catatan">
          <strong>Tentang</strong>
          <p className="sdl-r5h38__clamp">{p.tentang}</p>
        </div>
        <div className="sdl-sumda__catatan">
          <strong>Materi pokok peraturan</strong>
          {p.materiPokok ? (
            <p className="sdl-r5h38__pre">{p.materiPokok}</p>
          ) : (
            <p className="sdl-sumda__muted">Belum diisi.</p>
          )}
        </div>
        <dl className="sdl-sumda__detail">
          <div>
            <dt>Ditambahkan</dt>
            <dd>
              {waktu(p.createdAt)}
              {p.createdByName && ` · ${p.createdByName}`}
            </dd>
          </div>
          <div>
            <dt>Diubah</dt>
            <dd>
              {waktu(p.updatedAt)}
              {p.updatedByName && ` · ${p.updatedByName}`}
            </dd>
          </div>
        </dl>
      </section>
      <section className="panel sdl-sumda__block" aria-labelledby={`${m.path}-berkas-h`}>
        <header>
          <h2 id={`${m.path}-berkas-h`}>Berkas</h2>
          <span className="sdl-r5h38__alat">
            <label className="sdl-r5h38__sakelar">
              <input type="checkbox" checked={dihapus} onChange={(e) => setDihapus(e.target.checked)} /> Tampilkan yang
              dihapus
            </label>
          </span>
        </header>
        {d.lampiran.length === 0 ? (
          <p className="sdl-sumda__muted">
            {dihapus
              ? 'Belum ada berkas, termasuk yang dihapus.'
              : kelola
                ? 'Belum ada berkas. Tambahkan lewat Edit.'
                : 'Belum ada berkas.'}
          </p>
        ) : (
          <ul className="sdl-r5h38__berkaslist sdl-r5h41__berkas">
            {d.lampiran.map((l) => (
              <BarisBerkas key={l.id} id={p.id} l={l} onPreview={setPreview} />
            ))}
          </ul>
        )}
      </section>
      {dialog?.k === 'form' && (
        <FormDokumen caps={caps} id={p.id} onClose={() => setDialog(null)} onSaved={selesai} onGagal={gagal} />
      )}
      {dialog?.k === 'revisi' && <RiwayatRevisi d={p} onClose={() => setDialog(null)} onPreview={setPreview} />}
      {dialog?.k === 'hapus' && <HapusDialog d={p} onClose={() => setDialog(null)} onSaved={selesai} onGagal={gagal} />}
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

function BarisBerkas({ id, l, onPreview }: { id: string; l: Lampiran; onPreview: (x: Pratinjau) => void }) {
  const m = useMenu()
  const v = l.versiTerbaru
  const url = urlBerkas(m, id, l.id, v.versi)
  return (
    <li className={l.dihapus ? 'is-ditarik' : ''}>
      {bisaPratinjau(v) ? (
        <button
          type="button"
          className="sdl-sumda__link"
          onClick={() => onPreview({ url, name: v.filename, title: `${v.filename} (v${v.versi})` })}
        >
          {v.filename}
        </button>
      ) : (
        <a className="sdl-sumda__link" href={url} download>
          {v.filename}
        </a>
      )}
      <span className="sdl-sumda__muted">
        {' '}
        · v{v.versi}
        {l.jumlahVersi > 1 ? ` dari ${l.jumlahVersi}` : ''} · {TIPE[v.tipe ?? 'pdf']?.label ?? v.tipe} ·{' '}
        {ukuran(v.size)} · {waktu(v.uploadedAt)}
      </span>
      {l.dihapus && (
        <span className="sdl-r5h38__alasan">
          {' '}
          · Dihapus {waktu(l.dihapusAt)}
          {l.dihapusAlasan ? ` — ${l.dihapusAlasan}` : ''}
        </span>
      )}
    </li>
  )
}

function FormDokumen({
  caps,
  id,
  onClose,
  onSaved,
  onGagal,
}: {
  caps: Caps
  id: string | null
  onClose: () => void
  onSaved: (id: string) => void
  onGagal: (e: unknown) => void
}) {
  const m = useMenu()
  const [awal, setAwal] = useState<Detail | null>(null)
  const [v, setV] = useState({ judul: '', tentang: '', materi: '' })
  const [baru, setBaru] = useState<BerkasBaru[]>([])
  const [ganti, setGanti] = useState<Record<string, GantiBerkas>>({})
  const [hapus, setHapus] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!id) return
    m.api<Detail>(`/${m.path}/${enc(id)}?dihapus=1`)
      .then((r) => {
        setAwal(r)
        setV({ judul: r.item.judul, tentang: r.item.tentang, materi: r.item.materiPokok ?? '' })
      })
      .catch((e) => {
        if (MUAT_ULANG.includes(kode(e))) onGagal(e)
        else setError((e as Error).message)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  const mb = Math.round(caps.maksUkuran / 1048576)
  const ada = awal ? awal.lampiran.filter((l) => !l.dihapus) : []
  const nHapus = Object.keys(hapus).length
  const sisa = Math.max(
    0,
    Math.min(
      caps.maksLampiran - (ada.length - nHapus + baru.length),
      caps.maksLampiranTotal - (awal?.lampiran.length ?? 0) - baru.length,
    ),
  )
  const tanpaKey = <T,>(o: Record<string, T>, k: string) => {
    const n = { ...o }
    delete n[k]
    return n
  }

  function tambah(files: File[]) {
    const ambil = files.slice(0, sisa)
    setBaru((s) => [...s, ...keBerkasBaru(ambil, 'umum')])
    setError(
      files.length > ambil.length
        ? `Hanya ${sisa} berkas lagi yang dapat ditambahkan ke dokumen ini; sisanya diabaikan.`
        : '',
    )
  }

  const barisLama = (l: Lampiran) => {
    const lv = l.versiTerbaru
    const g = ganti[l.id]
    const hp = Object.hasOwn(hapus, l.id)
    const penuh = l.jumlahVersi >= caps.maksVersi
    return (
      <li key={l.id} className={hp ? 'is-tarik' : g ? 'is-ubah' : ''}>
        <div className="sdl-r5h38__berkas">
          <span>
            <strong className="sdl-r5h38__nama">{lv.filename}</strong>
            <span className="sdl-sumda__muted">
              {' '}
              · v{lv.versi} · {ukuran(lv.size)}
            </span>
          </span>
          {g && (
            <>
              <span>
                Diganti dengan <strong className="sdl-r5h38__nama">{g.file.name}</strong> ({ukuran(g.file.size)}),
                disimpan sebagai v{lv.versi + 1}. Versi lama tetap tersimpan.
              </span>
              <input
                value={g.catatan}
                maxLength={500}
                placeholder="Catatan revisi (opsional)"
                aria-label={`Catatan revisi ${lv.filename}`}
                onChange={(e) => setGanti((s) => ({ ...s, [l.id]: { ...g, catatan: e.target.value } }))}
              />
            </>
          )}
          {hp && (
            <>
              <span className="sdl-r5h38__alasan">
                Dihapus saat disimpan. Berkas tetap tersimpan dan bisa dilihat lewat "Tampilkan yang dihapus".
              </span>
              <input
                value={hapus[l.id]}
                maxLength={500}
                placeholder="Alasan hapus (opsional)"
                aria-label={`Alasan hapus ${lv.filename}`}
                onChange={(e) => setHapus((s) => ({ ...s, [l.id]: e.target.value }))}
              />
            </>
          )}
        </div>
        <span className="sdl-r5h38__aksi">
          {!g && !hp && (
            <PilihBerkas
              label="Ganti…"
              sr={`Ganti berkas ${lv.filename}`}
              accept={acceptTipe(caps.tipe)}
              disabled={penuh}
              title={penuh ? `Batas ${caps.maksVersi} versi tercapai` : undefined}
              onPick={(f) => setGanti((s) => ({ ...s, [l.id]: { file: f[0], catatan: '' } }))}
            />
          )}
          {!g && !hp && (
            <button
              type="button"
              className="btn sdl-progar__danger"
              aria-label={`Hapus ${lv.filename}`}
              onClick={() => setHapus((s) => ({ ...s, [l.id]: '' }))}
            >
              Hapus
            </button>
          )}
          {g && (
            <button type="button" className="btn" onClick={() => setGanti((s) => tanpaKey(s, l.id))}>
              Batal ganti
            </button>
          )}
          {hp && (
            <button type="button" className="btn" onClick={() => setHapus((s) => tanpaKey(s, l.id))}>
              Batal hapus
            </button>
          )}
        </span>
      </li>
    )
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || (id && !awal)) return
    const judul = v.judul.trim()
    const tentang = v.tentang.trim()
    const materi = v.materi.trim()
    if (panjang(judul) < 3 || panjang(judul) > caps.maksJudul)
      return setError(`Judul wajib diisi, 3–${caps.maksJudul} karakter.`)
    if (panjang(tentang) < 3 || panjang(tentang) > caps.maksTentang)
      return setError(`Tentang wajib diisi, 3–${caps.maksTentang} karakter.`)
    if (panjang(materi) > caps.maksMateri)
      return setError(`Materi pokok paling banyak ${caps.maksMateri.toLocaleString('id-ID')} karakter.`)
    for (const f of [...baru.map((b) => b.file), ...Object.values(ganti).map((g) => g.file)]) {
      if (!extCocok(f.name, caps.tipe)) return setError(`"${f.name}": format berkas harus ${labelTipe(caps.tipe)}.`)
      if (f.size > caps.maksUkuran) return setError(`"${f.name}" lebih dari ${mb} MB.`)
    }
    for (const g of Object.values(ganti))
      if (panjang(g.catatan.trim()) > 500) return setError('Catatan revisi paling banyak 500 karakter.')
    for (const a of Object.values(hapus))
      if (panjang(a.trim()) > 500) return setError('Alasan hapus paling banyak 500 karakter.')
    const adaBerkas = baru.length + nHapus + Object.keys(ganti).length > 0
    setBusy(true)
    setError('')
    let dokId = id ?? ''
    try {
      if (awal) {
        const p = awal.item
        const ubah: Record<string, unknown> = {}
        if (judul !== p.judul) ubah.judul = judul
        if (tentang !== p.tentang) ubah.tentang = tentang
        if (materi !== (p.materiPokok ?? '')) ubah.materiPokok = materi
        if (Object.keys(ubah).length === 0 && !adaBerkas) {
          onClose()
          return
        }
        if (Object.keys(ubah).length > 0)
          await m.api(`/${m.path}/${enc(p.id)}`, 'PATCH', { ...ubah, version: p.version })
      } else {
        const r = await m.api<{ item: Dok }>(`/${m.path}`, 'POST', {
          judul,
          tentang,
          ...(materi ? { materiPokok: materi } : {}),
        })
        dokId = r.item.id
      }
    } catch (err) {
      setBusy(false)
      if (MUAT_ULANG.includes(kode(err))) onGagal(err)
      else setError((err as Error).message)
      return
    }
    const base = `/${m.path}/${enc(dokId)}/lampiran`
    const gagal: string[] = []
    const coba = async (label: string, f: () => Promise<unknown>) => {
      try {
        await f()
      } catch (err) {
        gagal.push(`${label}: ${(err as Error).message.replace(/\.$/, '')}`)
      }
    }
    for (const l of ada)
      if (Object.hasOwn(hapus, l.id)) {
        const a = hapus[l.id].trim()
        await coba(`Hapus ${l.versiTerbaru.filename}`, () =>
          m.api(`${base}/${enc(l.id)}/hapus`, 'POST', a ? { alasan: a } : {}),
        )
      }
    for (const l of ada)
      if (ganti[l.id]) {
        const g = ganti[l.id]
        const fd = new FormData()
        if (g.catatan.trim()) fd.append('catatan', g.catatan.trim())
        fd.append('file', g.file, namaAman(g.file))
        await coba(`Ganti ${l.versiTerbaru.filename}`, () => m.api(`${base}/${enc(l.id)}/versi`, 'POST', fd))
      }
    for (const b of baru) {
      const fd = new FormData()
      fd.append('file', b.file, namaAman(b.file))
      await coba(`Unggah ${b.file.name}`, () => m.api(base, 'POST', fd))
    }
    setBusy(false)
    if (gagal.length)
      showToast(
        `Dokumen tersimpan, tetapi ${gagal.length} perubahan berkas gagal — ${gagal.join('; ')}. Ulangi lewat Edit.`,
        'error',
      )
    else showToast(id ? `${m.nama} diperbarui.` : `${m.nama} ditambahkan.`)
    onSaved(dokId)
  }

  return (
    <Shade onClose={onClose} label={id ? `Edit ${m.nama}` : `Tambah ${m.nama}`} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">{m.nama}</span>
          <h2>{id ? `Edit ${m.nama}` : `Tambah ${m.nama}`}</h2>
          {id && <p>Perubahan tercatat di Riwayat revisi dengan nilai lama dan baru.</p>}
        </header>
        {id && !awal && !error ? (
          <p className="sdl-sumda__muted" aria-live="polite">
            Memuat…
          </p>
        ) : (
          <div className="sdl-progar__fields sdl-sumda__grid">
            <Field
              label="Judul"
              wajib
              wide
              hint={`Nomor dan tahun ditulis di judul, mis. "${m.contohJudul}". ${panjang(v.judul.trim())}/${caps.maksJudul}`}
            >
              <textarea rows={2} maxLength={caps.maksJudul} value={v.judul} autoFocus onChange={set('judul')} />
            </Field>
            <Field label="Tentang" wajib wide hint={`${panjang(v.tentang.trim())}/${caps.maksTentang}`}>
              <textarea
                rows={2}
                maxLength={caps.maksTentang}
                value={v.tentang}
                placeholder={`mis. ${m.contohTentang}`}
                onChange={set('tentang')}
              />
            </Field>
            <Field
              label="Materi pokok peraturan"
              wide
              hint={`Opsional. Satu pokok per baris. ${panjang(v.materi).toLocaleString('id-ID')}/${caps.maksMateri.toLocaleString('id-ID')}`}
            >
              <textarea rows={8} value={v.materi} onChange={set('materi')} />
            </Field>
            <fieldset className="sdl-r5h38__lampform">
              <legend>Berkas</legend>
              {ada.length + baru.length > 0 && (
                <ul className="sdl-r5h38__berkasform">
                  {ada.map(barisLama)}
                  {baru.map((b) => (
                    <BarisBerkasBaru key={b.kunci} b={b} setBaru={setBaru} />
                  ))}
                </ul>
              )}
              {sisa > 0 && (
                <span>
                  <PilihBerkas
                    label={ada.length + baru.length > 0 ? '+ Tambah berkas' : 'Pilih berkas…'}
                    sr={`Pilih berkas ${m.nama}`}
                    multiple
                    accept={acceptTipe(caps.tipe)}
                    onPick={tambah}
                  />
                </span>
              )}
              <small className="sdl-sumda__muted">
                {sisa > 0
                  ? `Opsional. ${labelTipe(caps.tipe)}, maks. ${mb} MB per berkas; boleh pilih beberapa berkas sekaligus.`
                  : `Batas ${caps.maksLampiran} berkas aktif (total ${caps.maksLampiranTotal}) tercapai. Ganti berkas yang ada, atau hapus yang tidak dipakai.`}
              </small>
            </fieldset>
          </div>
        )}
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <Kaki busy={busy} onClose={onClose} label={id ? 'Simpan perubahan' : `Tambah ${m.nama}`} />
      </form>
    </Shade>
  )
}

function RiwayatRevisi({ d, onClose, onPreview }: { d: Dok; onClose: () => void; onPreview: (x: Pratinjau) => void }) {
  const m = useMenu()
  const [lamp, setLamp] = useState<Lampiran[] | null>(null)
  const [versi, setVersi] = useState<Record<string, Versi[]> | null>(null)
  const [peristiwa, setPeristiwa] = useState<Peristiwa[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let batal = false
    void (async () => {
      try {
        const det = await m.api<Detail>(`/${m.path}/${enc(d.id)}?dihapus=1`)
        if (batal) return
        setLamp(det.lampiran)
        const v: Record<string, Versi[]> = {}
        await Promise.all(
          det.lampiran.map(async (l) => {
            v[l.id] = (await m.api<{ items: Versi[] }>(`/${m.path}/${enc(d.id)}/lampiran/${enc(l.id)}/versi`)).items
          }),
        )
        if (!batal) setVersi(v)
        const semua: Peristiwa[] = []
        for (let page = 1; page <= 20; page++) {
          const r = await m.api<Halaman<Peristiwa>>(`/${m.path}/${enc(d.id)}/riwayat?page=${page}&size=100`)
          semua.push(...r.items)
          if (page * 100 >= r.total) break
        }
        if (!batal) setPeristiwa(semua)
      } catch (e) {
        if (!batal) setError((e as Error).message)
      }
    })()
    return () => {
      batal = true
    }
  }, [d.id, m])
  return (
    <Shade onClose={onClose} label={`Riwayat revisi ${m.nama}`}>
      <div className="sdl-sumda__form sdl-r5h38__versi">
        <header>
          <span className="sdl-progar__eyebrow">Riwayat revisi</span>
          <h2 className="sdl-r5h38__clamp">{d.judul}</h2>
          <p>Setiap versi berkas tersimpan utuh dan bisa diunduh.</p>
        </header>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <section className="sdl-r5h38__revbagian" aria-labelledby={`${m.path}-rv-berkas-h`}>
          <h3 id={`${m.path}-rv-berkas-h`}>Berkas dan versinya</h3>
          {(lamp === null || versi === null) && !error ? (
            <p className="sdl-sumda__muted">Memuat…</p>
          ) : lamp && lamp.length === 0 ? (
            <p className="sdl-sumda__muted">Belum ada berkas.</p>
          ) : (
            lamp && (
              <ul className="sdl-r5h38__revberkas">
                {lamp.map((l) => (
                  <li key={l.id}>
                    <div className="sdl-r5h38__revkepala">
                      <strong className="sdl-r5h38__nama">{l.versiTerbaru.filename}</strong>
                      <span className="sdl-sumda__muted">{l.jumlahVersi} versi</span>
                      {l.dihapus && <span className="sdl-r5h38__ditarik">Dihapus</span>}
                    </div>
                    <ol className="sdl-r5h38__daftarversi">
                      {(versi?.[l.id] ?? []).map((v) => (
                        <BarisVersi key={v.versi} v={v} url={urlBerkas(m, d.id, l.id, v.versi)} onPreview={onPreview} />
                      ))}
                    </ol>
                  </li>
                ))}
              </ul>
            )
          )}
        </section>
        <section className="sdl-r5h38__revbagian" aria-labelledby={`${m.path}-rv-ubah-h`}>
          <h3 id={`${m.path}-rv-ubah-h`}>Catatan perubahan</h3>
          {peristiwa === null && !error ? (
            <p className="sdl-sumda__muted">Memuat…</p>
          ) : (
            peristiwa &&
            (peristiwa.length === 0 ? (
              <p className="sdl-sumda__muted">Belum ada perubahan.</p>
            ) : (
              <DaftarPeristiwa items={peristiwa} labelField={LABEL_FIELD} lipat={['materiPokok']} />
            ))
          )}
        </section>
        <footer>
          <button type="button" className="btn" onClick={onClose}>
            Tutup
          </button>
        </footer>
      </div>
    </Shade>
  )
}
