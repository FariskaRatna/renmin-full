import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import type { PagerState } from '../umum/Pagination'
import { ApiError, Shade, tgl } from '../subbagsumda/SumdaBersama'

const kode = (e: unknown) => (e instanceof ApiError ? e.code : '')

export type Versi = {
  versi: number
  filename: string
  tipe?: string
  size: number
  sha256?: string
  catatan: string | null
  uploadedAt: string
  uploadedByName: string
}

export type Peristiwa = {
  peristiwa: string
  ringkasan: string
  detail: Record<string, { lama: unknown; baru: unknown }> | null
  tahapId?: string | null
  lampiranId: string | null
  oleh: string
  pada: string
}
export type Halaman<T> = { items: T[]; total: number; page: number; size: number }

export const TIPE: Record<string, { label: string; ext: string[]; mime: string }> = {
  pdf: { label: 'PDF', ext: ['.pdf'], mime: 'application/pdf' },
  jpg: { label: 'JPG', ext: ['.jpg', '.jpeg'], mime: 'image/jpeg' },
  png: { label: 'PNG', ext: ['.png'], mime: 'image/png' },
  docx: {
    label: 'Word',
    ext: ['.docx'],
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
  xlsx: { label: 'Excel', ext: ['.xlsx'], mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  pptx: {
    label: 'PowerPoint',
    ext: ['.pptx'],
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  },
  webp: { label: 'WEBP', ext: ['.webp'], mime: 'image/webp' },
}
export const labelTipe = (tipe: string[]) => tipe.map((t) => TIPE[t]?.label ?? t).join(', ')
export const acceptTipe = (tipe: string[]) =>
  tipe
    .flatMap((t) => [TIPE[t]?.mime, ...(TIPE[t]?.ext ?? [])])
    .filter(Boolean)
    .join(',')
export const extCocok = (nama: string, tipe: string[]) =>
  tipe.some((t) => (TIPE[t]?.ext ?? []).some((e) => nama.toLowerCase().endsWith(e)))
export const UKURAN = [10, 25, 50, 100] as const

export function waktu(iso: string | null) {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? '—'
    : new Intl.DateTimeFormat('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Jakarta',
      }).format(d)
}
export const ukuran = (n: number) =>
  n < 1024
    ? '< 1 KB'
    : n < 1024 * 1024
      ? `${Math.round(n / 1024)} KB`
      : `${(n / 1024 / 1024).toLocaleString('id-ID', { maximumFractionDigits: 1 })} MB`
export const panjang = (s: string) => [...s].length

export function usePagerServer(total: number, initial = 10) {
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(initial)
  const pager = useMemo(
    () =>
      ({
        total,
        size,
        page,
        pageCount: Math.max(1, Math.ceil(total / size)),
        start: (page - 1) * size,
        setSize: (n: number) => {
          setSize(n)
          setPage(1)
        },
        setPage,
      }) as PagerState,
    [total, size, page],
  )
  return { page, size, setPage, pager }
}

export type Pratinjau = { url: string; name: string; title: string }

export function nilai(k: string, v: unknown) {
  if (v === null || v === undefined || v === '') return <em className="sdl-sumda__muted">kosong</em>
  if (k === 'tanggal' && typeof v === 'string') return tgl(v)
  return String(v)
}

export const istilah = (t: string) => t.replace(/\bditarik\b/g, 'dihapus').replace(/\bDitarik\b/g, 'Dihapus')
export function DaftarPeristiwa({
  items,
  labelField,
  lipat = [],
}: {
  items: Peristiwa[]
  labelField: Record<string, string>
  lipat?: string[]
}) {
  return (
    <ol className="sdl-r5h38__riwayat">
      {items.map((h, i) => {
        const det = Object.entries(h.detail ?? {})
        return (
          <li key={`${h.pada}-${i}`}>
            <span className="sdl-sumda__mono">{waktu(h.pada)}</span>
            <div>
              <strong>{istilah(h.ringkasan)}</strong>
              {det.length > 0 && (
                <dl>
                  {det.map(([k, x]) => (
                    <div key={k}>
                      <dt>{labelField[k] ?? k}</dt>
                      <dd>
                        {k === 'alasan' ? (
                          nilai(k, x.baru)
                        ) : lipat.includes(k) ? (
                          <details className="sdl-r5h38__lipat">
                            <summary>Lihat perubahan</summary>
                            <span className="sdl-r5h38__lipatisi">
                              <b>Sebelumnya</b>
                              <span className="sdl-r5h38__lama">{nilai(k, x.lama)}</span>
                            </span>
                            <span className="sdl-r5h38__lipatisi">
                              <b>Menjadi</b>
                              <span>{nilai(k, x.baru)}</span>
                            </span>
                          </details>
                        ) : (
                          <>
                            <span className="sdl-r5h38__lama">{nilai(k, x.lama)}</span>
                            <span aria-label="menjadi"> → </span>
                            <span>{nilai(k, x.baru)}</span>
                          </>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
            <span className="sdl-sumda__muted">{h.oleh || '—'}</span>
          </li>
        )
      })}
    </ol>
  )
}

export function Field({
  label,
  wajib,
  wide,
  children,
  hint,
}: {
  label: string
  wajib?: boolean
  wide?: boolean
  children: ReactNode
  hint?: ReactNode
}) {
  return (
    <label className={wide ? 'sdl-sumda__wide' : undefined}>
      <span>
        {label}
        {wajib && <b aria-hidden="true"> *</b>}
      </span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  )
}
export function Kaki({ busy, onClose, label }: { busy: boolean; onClose: () => void; label: string }) {
  return (
    <footer>
      <button type="button" className="btn" disabled={busy} onClick={onClose}>
        Batal
      </button>
      <button type="submit" className="btn primary" disabled={busy}>
        {busy ? 'Menyimpan…' : label}
      </button>
    </footer>
  )
}

export type BerkasBaru = { kunci: number; file: File; jenis: string }
export type GantiBerkas = { file: File; catatan: string }
let kunciBerkas = 0
export function PilihBerkas({
  label,
  sr,
  accept,
  multiple,
  disabled,
  title,
  onPick,
}: {
  label: string
  sr: string
  accept: string
  multiple?: boolean
  disabled?: boolean
  title?: string
  onPick: (f: File[]) => void
}) {
  return (
    <label className={`btn sdl-r5h38__pilih${disabled ? ' is-off' : ''}`} title={title}>
      {label}
      <input
        type="file"
        className="sdl-sumda__sr"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        aria-label={sr}
        onChange={(e) => {
          const f = [...(e.target.files ?? [])]
          e.target.value = ''
          if (f.length) onPick(f)
        }}
      />
    </label>
  )
}

export const keBerkasBaru = (files: File[], jenis: string): BerkasBaru[] =>
  files.map((file) => ({ kunci: ++kunciBerkas, file, jenis }))

export const namaAman = (f: File) => f.name.replace(/[^\x20-\x7e]/g, '_')

export function BarisBerkasBaru({
  b,
  setBaru,
}: {
  b: BerkasBaru
  setBaru: (f: (s: BerkasBaru[]) => BerkasBaru[]) => void
}) {
  return (
    <li className="is-ubah">
      <div className="sdl-r5h38__berkas">
        <span>
          <span className="sdl-r5h38__jenislamp">Baru</span>
          <strong className="sdl-r5h38__nama">{b.file.name}</strong>
          <span className="sdl-sumda__muted"> · {ukuran(b.file.size)}</span>
        </span>
      </div>
      <span className="sdl-r5h38__aksi">
        <button
          type="button"
          className="btn"
          aria-label={`Batalkan ${b.file.name}`}
          onClick={() => setBaru((s) => s.filter((x) => x.kunci !== b.kunci))}
        >
          Batal
        </button>
      </span>
    </li>
  )
}

export function TarikDialog({
  judul,
  nama,
  penjelasan,
  kirim,
  kodeMuatUlang,
  onClose,
  onSaved,
  onGagal,
}: {
  judul: string
  nama: string
  penjelasan: string
  kirim: (alasan: string) => Promise<unknown>
  kodeMuatUlang: string[]
  onClose: () => void
  onSaved: () => void
  onGagal: (e: unknown) => void
}) {
  const [alasan, setAlasan] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const a = alasan.trim()
    if (panjang(a) > 500) return setError('Alasan paling banyak 500 karakter.')
    setBusy(true)
    setError('')
    try {
      await kirim(a)
      onSaved()
    } catch (err) {
      if (kodeMuatUlang.includes(kode(err))) onGagal(err)
      else setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label={judul} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <h2>{judul}</h2>
          <p className="sdl-r5h38__clamp">
            <strong>{nama}</strong>
          </p>
        </header>
        <p className="sdl-sumda__notice">{penjelasan}</p>
        <div className="sdl-progar__fields">
          <Field label="Alasan (opsional)" hint={`${panjang(alasan)}/500`}>
            <textarea rows={3} maxLength={500} value={alasan} autoFocus onChange={(e) => setAlasan(e.target.value)} />
          </Field>
        </div>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="btn primary sdl-progar__danger-solid" disabled={busy}>
            {busy ? 'Menghapus…' : 'Hapus'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}

export function bisaPratinjau(v: Versi) {
  return (v.tipe ?? 'pdf') === 'pdf'
}

export function BarisVersi({ v, url, onPreview }: { v: Versi; url: string; onPreview: (x: Pratinjau) => void }) {
  return (
    <li>
      <b className="sdl-r5h38__v">v{v.versi}</b>
      <div>
        <strong className="sdl-r5h38__nama">{v.filename}</strong>
        <span className="sdl-sumda__muted">
          {TIPE[v.tipe ?? 'pdf']?.label ?? v.tipe} · {ukuran(v.size)} · {v.uploadedByName || '—'} ·{' '}
          {waktu(v.uploadedAt)}
        </span>
        {v.catatan && <span className="sdl-r5h38__pre">{v.catatan}</span>}
      </div>
      <span className="sdl-r5h38__aksi">
        {bisaPratinjau(v) && (
          <button
            type="button"
            className="btn"
            onClick={() => onPreview({ url, name: v.filename, title: `${v.filename} (v${v.versi})` })}
          >
            Pratinjau
          </button>
        )}
        <a className="btn" href={url} download>
          Unduh
        </a>
      </span>
    </li>
  )
}
