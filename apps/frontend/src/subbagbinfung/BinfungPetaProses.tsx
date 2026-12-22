import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  DaftarPeristiwa,
  Field,
  Kaki,
  PilihBerkas,
  TIPE,
  TarikDialog,
  UKURAN,
  acceptTipe,
  extCocok,
  labelTipe,
  namaAman,
  panjang,
  ukuran,
  usePagerServer,
  waktu,
  type Halaman,
  type Peristiwa,
} from './BinfungBersama'
import { LampiranPreview } from '../umum/LampiranPreview'
import { Pager } from '../umum/Pagination'
import { PenampilGambar } from '../umum/PenampilGambar'
import { ApiError, Shade, TidakTersedia, UUID_RE, makeApi } from '../subbagsumda/SumdaBersama'
import { showToast } from '../umum/UIFeedback'
import '../subbagren/Progar.css'
import '../subbagsumda/SumdaPersonel.css'
import '../subbagsumda/SumdaKarier.css'
import '../subbagsumda/SumdaPengadaan.css'
import './BinfungPerkasatfung.css'
import './BinfungPetaProses.css'

type Caps = {
  canRead: boolean
  canManage: boolean
  tipe: string[]
  maksUkuran: number
  maksVersi: number
  maksJudul: number
}
type Berkas = {
  versi: number
  filename: string
  tipe: string
  tipeLabel: string
  size: number
  catatan: string
  uploadedAt: string
  uploadedByName: string
}
type Peta = {
  id: string
  judul: string
  berkas: Berkas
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
type Versi = Berkas & { sha256: string }
type Lihat = { peta: Peta; versi: number; filename: string; tipe: string }
export type NavPeta = (o?: { recordID?: string }) => void

const BASE = '/api/v1/subbagbinfung/peta-proses'
const TIDAK_TERSEDIA = 'Modul Peta Proses Bisnis tidak tersedia di server saat ini.'
const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  not_found: 'Data tidak ditemukan.',
  sudah_dihapus: 'Peta ini sudah dihapus sebelumnya.',
  version_conflict: 'Data sudah berubah sejak terakhir dimuat. Muat ulang lalu ulangi.',
  batas_versi: 'Batas versi untuk peta ini sudah tercapai.',
  batas_peta: 'Batas jumlah peta proses bisnis sudah tercapai. Hubungi admin sistem.',
  invalid_file_type:
    'Isi berkas tidak sesuai jenisnya, rusak, atau terlalu besar resolusinya. Terima: PDF (tidak terkunci kata sandi), PNG, JPG, WEBP (bukan animasi), maks. 40 megapiksel.',
  file_too_large: 'Berkas lebih dari 10 MB.',
  one_file_required: 'Unggah tepat satu berkas.',
  evidence_encryption_unavailable: 'Penyimpanan berkas aman sedang tidak tersedia. Hubungi admin sistem.',
  evidence_integrity_failure: 'Berkas tidak lolos pemeriksaan keutuhan. Hubungi admin sistem.',
  file_storage_unavailable: 'Penyimpanan berkas sedang tidak tersedia. Coba beberapa saat lagi.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}
const api = makeApi(ERRORS, TIDAK_TERSEDIA, BASE)
const enc = encodeURIComponent
const kode = (e: unknown) => (e instanceof ApiError ? e.code : '')
const MUAT_ULANG = ['version_conflict', 'sudah_dihapus', 'not_found']
const urlBerkas = (id: string, versi: number | 'terbaru') => `${BASE}/${enc(id)}/versi/${versi}/berkas`
const LABEL_FIELD: Record<string, string> = {
  judul: 'Judul',
  berkas: 'Berkas',
  catatan: 'Catatan versi',
  alasan: 'Alasan',
}

export default function BinfungPetaProses({ initialID, onNavigate }: { initialID?: string; onNavigate: NavPeta }) {
  const [caps, setCaps] = useState<Caps | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const lost = useCallback(() => setUnavailable(true), [])
  useEffect(() => {
    api<Caps>('/capabilities')
      .then(setCaps)
      .catch((e) => {
        if (e instanceof TidakTersedia) lost()
        else showToast((e as Error).message, 'error')
      })
  }, [lost])
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>{TIDAK_TERSEDIA}</strong>
          <p>Data tidak hilang; coba lagi beberapa saat lagi atau hubungi admin sistem.</p>
        </div>
      </section>
    )
  if (!caps)
    return (
      <p className="sdl-sumda__muted" aria-live="polite">
        Memuat…
      </p>
    )
  if (!caps.canRead)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice" role="note">
          <strong>Akun ini tidak memegang hak baca Peta Proses Bisnis.</strong>
          <p>Menu Subbagbinfung lain tetap bisa dibuka dari menu samping.</p>
        </div>
      </section>
    )
  return (
    <DaftarPeta
      caps={caps}
      initialID={initialID && UUID_RE.test(initialID) ? initialID : undefined}
      onNavigate={onNavigate}
      onLost={lost}
    />
  )
}

type Dialog = { k: 'form'; p: Peta | null } | { k: 'riwayat'; p: Peta } | { k: 'hapus'; p: Peta }

function DaftarPeta({
  caps,
  initialID,
  onNavigate,
  onLost,
}: {
  caps: Caps
  initialID?: string
  onNavigate: NavPeta
  onLost: () => void
}) {
  const [qLive, setQLive] = useState('')
  const [q, setQ] = useState('')
  const [dihapus, setDihapus] = useState(false)
  const [data, setData] = useState<Halaman<Peta> | null>(null)
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [lihat, setLihat] = useState<Lihat | null>(null)
  const { page, size, setPage, pager } = usePagerServer(data?.total ?? 0, 25)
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
      setData(await api(`/?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [q, dihapus, page, size, onLost])
  useEffect(() => {
    void load()
  }, [load])
  useEffect(() => {
    if (!initialID) return
    api<{ item: Peta }>(`/${enc(initialID)}`)
      .then((r) =>
        setLihat({
          peta: r.item,
          versi: r.item.berkas.versi,
          filename: r.item.berkas.filename,
          tipe: r.item.berkas.tipe,
        }),
      )
      .catch((e) => showToast((e as Error).message, 'error'))
  }, [initialID])
  const tutupLihat = () => {
    setLihat(null)
    if (initialID) onNavigate()
  }
  const selesai = () => {
    setDialog(null)
    void load()
  }
  const gagal = (e: unknown) => {
    showToast((e as Error).message, 'error')
    if (MUAT_ULANG.includes(kode(e))) selesai()
  }
  const buka = (p: Peta) =>
    setLihat({ peta: p, versi: p.berkas.versi, filename: p.berkas.filename, tipe: p.berkas.tipe })
  return (
    <section className="sdl-sumda">
      <div className="sdl-sumda__toolbar">
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari peta proses bisnis</span>
          <input
            type="search"
            value={qLive}
            maxLength={100}
            placeholder="Cari judul peta…"
            onChange={(e) => setQLive(e.target.value)}
          />
        </label>
        <label className="sdl-r5h38__sakelar">
          <input type="checkbox" checked={dihapus} onChange={(e) => setDihapus(e.target.checked)} /> Tampilkan yang
          dihapus
        </label>
        <span className="sdl-sumda__grow" />
        {caps.canManage && (
          <button type="button" className="btn primary" onClick={() => setDialog({ k: 'form', p: null })}>
            Tambah peta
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
          <table className="data-table sdl-sumda__table sdl-pp__tabel">
            <thead>
              <tr>
                <th>Judul</th>
                <th>Format</th>
                <th className="is-num">Versi</th>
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
                    <strong>{q ? 'Tidak ada peta yang cocok.' : 'Belum ada peta proses bisnis.'}</strong>{' '}
                    {q ? 'Coba kata kunci lain.' : caps.canManage ? 'Mulai dengan "Tambah peta".' : ''}
                  </td>
                </tr>
              ) : (
                data.items.map((p) => {
                  const kelola = caps.canManage && !p.dihapus
                  return (
                    <tr key={p.id} className={p.dihapus ? 'is-ditarik' : undefined}>
                      <td>
                        <div className="sdl-r5h38__sel">
                          <button
                            type="button"
                            className="sdl-sumda__rowlink sdl-pp__judul"
                            onClick={() => buka(p)}
                            aria-label={`Lihat ${p.judul}`}
                          >
                            {p.judul}
                          </button>
                          {p.dihapus && <span className="sdl-r5h38__ditarik">Dihapus</span>}
                          {p.dihapus && (
                            <p className="sdl-r5h38__alasan">
                              Dihapus {waktu(p.dihapusAt)}
                              {p.dihapusByName && ` oleh ${p.dihapusByName}`}
                              {p.dihapusAlasan ? ` — ${p.dihapusAlasan}` : ''}
                            </p>
                          )}
                        </div>
                      </td>
                      <td>
                        <span className="sdl-pp__format">{p.berkas.tipeLabel}</span>{' '}
                        <span className="sdl-sumda__muted">{ukuran(p.berkas.size)}</span>
                      </td>
                      <td className="is-num sdl-sumda__mono">v{p.berkas.versi}</td>
                      <td className="is-num">
                        <span className="sdl-sumda__mono">{waktu(p.updatedAt)}</span>
                        {p.updatedByName && <small className="sdl-sumda__sub">{p.updatedByName}</small>}
                      </td>
                      <td className="sdl-r5h38__aksisel">
                        <span className="sdl-r5h38__aksi">
                          <a
                            className="btn"
                            href={urlBerkas(p.id, p.berkas.versi)}
                            download
                            aria-label={`Unduh ${p.judul}`}
                          >
                            Unduh
                          </a>
                          {kelola && (
                            <button
                              type="button"
                              className="btn"
                              aria-label={`Edit ${p.judul}`}
                              onClick={() => setDialog({ k: 'form', p })}
                            >
                              Edit
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn"
                            aria-label={`Riwayat ${p.judul}`}
                            onClick={() => setDialog({ k: 'riwayat', p })}
                          >
                            Riwayat
                          </button>
                          {kelola && (
                            <button
                              type="button"
                              className="btn sdl-progar__danger"
                              aria-label={`Hapus ${p.judul}`}
                              onClick={() => setDialog({ k: 'hapus', p })}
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
        <Pager pager={pager} label="Peta Proses Bisnis" sizes={UKURAN} />
      </div>
      {dialog?.k === 'form' && (
        <FormPeta caps={caps} p={dialog.p} onClose={() => setDialog(null)} onGagal={gagal} onSaved={selesai} />
      )}
      {dialog?.k === 'riwayat' && (
        <RiwayatPeta
          p={dialog.p}
          onClose={() => setDialog(null)}
          onLihat={(v) => setLihat({ peta: dialog.p, versi: v.versi, filename: v.filename, tipe: v.tipe })}
        />
      )}
      {dialog?.k === 'hapus' && (
        <TarikDialog
          judul="Hapus peta proses bisnis"
          nama={dialog.p.judul}
          kodeMuatUlang={MUAT_ULANG}
          penjelasan={
            'Peta hilang dari daftar, tetapi tidak dimusnahkan: berkas dan seluruh versinya tetap tersimpan dan bisa dilihat lewat "Tampilkan yang dihapus".'
          }
          onClose={() => setDialog(null)}
          onGagal={gagal}
          kirim={(alasan) =>
            api(`/${enc(dialog.p.id)}/hapus`, 'POST', { ...(alasan ? { alasan } : {}), version: dialog.p.version })
          }
          onSaved={() => {
            showToast('Peta dihapus.')
            selesai()
          }}
        />
      )}
      {lihat &&
        (lihat.tipe === 'pdf' ? (
          <LampiranPreview
            stored={{ url: urlBerkas(lihat.peta.id, lihat.versi), name: lihat.filename, mime: 'application/pdf' }}
            maxBytes={caps.maksUkuran}
            title={`${lihat.peta.judul} (v${lihat.versi})`}
            note="Peta proses bisnis. Unduh lewat tombol di daftar atau riwayat."
            onClose={tutupLihat}
          />
        ) : (
          <PenampilGambar
            url={urlBerkas(lihat.peta.id, lihat.versi)}
            nama={lihat.filename}
            judul={`${lihat.peta.judul} (v${lihat.versi})`}
            tipe={lihat.tipe as 'png' | 'jpg' | 'webp'}
            maksUkuran={caps.maksUkuran}
            onClose={tutupLihat}
          />
        ))}
    </section>
  )
}

function FormPeta({
  caps,
  p,
  onClose,
  onSaved,
  onGagal,
}: {
  caps: Caps
  p: Peta | null
  onClose: () => void
  onSaved: () => void
  onGagal: (e: unknown) => void
}) {
  const [judul, setJudul] = useState(p?.judul ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [catatan, setCatatan] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const mb = Math.round(caps.maksUkuran / 1048576)
  const penuh = p ? p.berkas.versi >= caps.maksVersi : false
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const j = judul.trim()
    if (panjang(j) < 3 || panjang(j) > caps.maksJudul)
      return setError(`Judul wajib diisi, 3–${caps.maksJudul} karakter.`)
    if (!p && !file) return setError('Pilih berkas peta (PDF, PNG, JPG, atau WEBP).')
    if (file && !extCocok(file.name, caps.tipe)) return setError(`Format berkas harus ${labelTipe(caps.tipe)}.`)
    if (file && file.size > caps.maksUkuran) return setError(`Berkas lebih dari ${mb} MB.`)
    if (panjang(catatan.trim()) > 500) return setError('Catatan versi paling banyak 500 karakter.')
    setBusy(true)
    setError('')
    try {
      if (!p) {
        const fd = new FormData()
        fd.append('judul', j)
        fd.append('file', file!, namaAman(file!))
        await api('/', 'POST', fd)
        showToast('Peta proses bisnis ditambahkan.')
      } else {
        if (j === p.judul && !file) {
          onClose()
          return
        }
        if (j !== p.judul) await api(`/${enc(p.id)}`, 'PATCH', { judul: j, version: p.version })
        if (file) {
          const fd = new FormData()
          if (catatan.trim()) fd.append('catatan', catatan.trim())
          fd.append('file', file, namaAman(file))
          try {
            await api(`/${enc(p.id)}/versi`, 'POST', fd)
          } catch (err) {
            showToast(
              `${j !== p.judul ? 'Judul tersimpan, tetapi ' : ''}berkas gagal diganti — ${(err as Error).message}`,
              'error',
            )
            onSaved()
            return
          }
        }
        showToast('Peta proses bisnis diperbarui.')
      }
      onSaved()
    } catch (err) {
      if (MUAT_ULANG.includes(kode(err))) onGagal(err)
      else setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label={p ? 'Edit peta proses bisnis' : 'Tambah peta proses bisnis'} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">Peta Proses Bisnis</span>
          <h2>{p ? 'Edit peta' : 'Tambah peta'}</h2>
          {p && <p>Mengganti berkas menyimpan versi baru; versi lama tetap tersimpan di Riwayat.</p>}
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <Field
            label="Judul"
            wajib
            wide
            hint={`mis. "Alur pengadaan barang/jasa". ${panjang(judul.trim())}/${caps.maksJudul}`}
          >
            <input value={judul} maxLength={caps.maksJudul} autoFocus onChange={(e) => setJudul(e.target.value)} />
          </Field>
          <fieldset className="sdl-r5h38__lampform sdl-sumda__wide">
            <legend>{p ? 'Ganti berkas (opsional)' : 'Berkas'}</legend>
            {p && (
              <p className="sdl-sumda__muted">
                Sekarang: {p.berkas.filename} · v{p.berkas.versi} · {p.berkas.tipeLabel} · {ukuran(p.berkas.size)}
              </p>
            )}
            {file && (
              <p>
                <strong className="sdl-r5h38__nama">{file.name}</strong>{' '}
                <span className="sdl-sumda__muted">
                  · {ukuran(file.size)}
                  {p ? ` · disimpan sebagai v${p.berkas.versi + 1}` : ''}
                </span>{' '}
                <button type="button" className="btn" onClick={() => setFile(null)}>
                  Batal
                </button>
              </p>
            )}
            {!file && (
              <span>
                <PilihBerkas
                  label={p ? 'Ganti berkas…' : 'Pilih berkas…'}
                  sr="Pilih berkas peta proses bisnis"
                  accept={acceptTipe(caps.tipe)}
                  disabled={penuh}
                  title={penuh ? `Batas ${caps.maksVersi} versi tercapai` : undefined}
                  onPick={(f) => setFile(f[0])}
                />
              </span>
            )}
            <small className="sdl-sumda__muted">
              {labelTipe(caps.tipe)}, maks. {mb} MB. Gambar maks. 40 megapiksel; WEBP animasi tidak diterima.
            </small>
            {p && file && (
              <Field label="Catatan versi (opsional)" wide hint={`${panjang(catatan)}/500`}>
                <textarea rows={2} maxLength={500} value={catatan} onChange={(e) => setCatatan(e.target.value)} />
              </Field>
            )}
          </fieldset>
        </div>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <Kaki busy={busy} onClose={onClose} label={p ? 'Simpan perubahan' : 'Tambah peta'} />
      </form>
    </Shade>
  )
}

function RiwayatPeta({ p, onClose, onLihat }: { p: Peta; onClose: () => void; onLihat: (v: Versi) => void }) {
  const [versi, setVersi] = useState<Versi[] | null>(null)
  const [peristiwa, setPeristiwa] = useState<Peristiwa[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let batal = false
    void (async () => {
      try {
        const v = (await api<{ items: Versi[] }>(`/${enc(p.id)}/versi`)).items
        if (!batal) setVersi(v)
        const semua: Peristiwa[] = []
        for (let page = 1; page <= 20; page++) {
          const r = await api<Halaman<Peristiwa>>(`/${enc(p.id)}/riwayat?page=${page}&size=100`)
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
  }, [p.id])
  return (
    <Shade onClose={onClose} label="Riwayat peta proses bisnis">
      <div className="sdl-sumda__form sdl-r5h38__versi">
        <header>
          <span className="sdl-progar__eyebrow">Riwayat</span>
          <h2 className="sdl-r5h38__clamp">{p.judul}</h2>
          <p>Setiap versi berkas tersimpan utuh.</p>
        </header>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <section className="sdl-r5h38__revbagian" aria-labelledby="pp-rv-versi-h">
          <h3 id="pp-rv-versi-h">Versi berkas</h3>
          {versi === null && !error ? (
            <p className="sdl-sumda__muted">Memuat…</p>
          ) : (
            versi && (
              <ol className="sdl-r5h38__daftarversi">
                {versi.map((v) => (
                  <li key={v.versi}>
                    <b className="sdl-r5h38__v">v{v.versi}</b>
                    <div>
                      <strong className="sdl-r5h38__nama">{v.filename}</strong>
                      <span className="sdl-sumda__muted">
                        {TIPE[v.tipe]?.label ?? v.tipeLabel} · {ukuran(v.size)} · {v.uploadedByName || '—'} ·{' '}
                        {waktu(v.uploadedAt)}
                      </span>
                      {v.catatan && <span className="sdl-r5h38__pre">{v.catatan}</span>}
                    </div>
                    <span className="sdl-r5h38__aksi">
                      <button type="button" className="btn" onClick={() => onLihat(v)}>
                        Lihat
                      </button>
                      <a className="btn" href={urlBerkas(p.id, v.versi)} download>
                        Unduh
                      </a>
                    </span>
                  </li>
                ))}
              </ol>
            )
          )}
        </section>
        <section className="sdl-r5h38__revbagian" aria-labelledby="pp-rv-ubah-h">
          <h3 id="pp-rv-ubah-h">Catatan perubahan</h3>
          {peristiwa === null && !error ? (
            <p className="sdl-sumda__muted">Memuat…</p>
          ) : (
            peristiwa &&
            (peristiwa.length === 0 ? (
              <p className="sdl-sumda__muted">Belum ada perubahan.</p>
            ) : (
              <DaftarPeristiwa items={peristiwa} labelField={LABEL_FIELD} />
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
