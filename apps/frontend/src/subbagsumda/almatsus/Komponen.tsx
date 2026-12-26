import { type ReactNode, useRef, useState, useEffect, useId } from 'react'
import { waktu } from '../SumdaBersama'
import type { IkonNama, Aksi, TahapSelesai, VersiT, Versi, Dok } from './tipe'

const IKON: Record<IkonNama, ReactNode> = {
  unggah: (
    <>
      <path d="M12 15V4" />
      <path d="m7 9 5-5 5 5" />
      <path d="M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />
    </>
  ),
  ubah: (
    <>
      <path d="M4 20h4L19 9a2.1 2.1 0 0 0-4-4L4 16v4Z" />
      <path d="m13.5 6.5 4 4" />
    </>
  ),
  hapus: (
    <>
      <path d="M4 7h16" />
      <path d="M9 7V4h6v3" />
      <path d="M6 7l1 13h10l1-13" />
      <path d="M10 11v6M14 11v6" />
    </>
  ),
  lagi: (
    <>
      <circle cx="5" cy="12" r="1.4" />
      <circle cx="12" cy="12" r="1.4" />
      <circle cx="19" cy="12" r="1.4" />
    </>
  ),
  tanggal: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 10h16M9 3v4M15 3v4" />
    </>
  ),
  berkas: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </>
  ),
  gambar: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="1.8" />
      <path d="m21 16-5-5-9 9" />
    </>
  ),
  tambah: (
    <>
      <path d="M12 5v14M5 12h14" />
    </>
  ),
}

export function Ikon({ n }: { n: IkonNama }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {IKON[n]}
    </svg>
  )
}

export function AksiBaris({
  aksi,
  konteks,
  maks = 2,
  terima = 'application/pdf,.pdf',
}: {
  aksi: (Aksi | false | null | undefined)[]
  konteks: string
  maks?: number
  terima?: string
}) {
  const daftar = aksi.filter((a): a is Aksi => !!a)
  const file = useRef<Record<string, HTMLInputElement | null>>({})
  const tombol = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [buka, setBuka] = useState<null | { top: number; right: number }>(null)
  const tampil = daftar.length > maks ? daftar.slice(0, maks - 1) : daftar
  const lain = daftar.length > maks ? daftar.slice(maks - 1) : []
  const jalankan = (a: Aksi) => {
    setBuka(null)
    if (a.pdf) file.current[a.label]?.click()
    else a.onClick?.()
  }
  useEffect(() => {
    if (!buka) return
    menu.current?.querySelector<HTMLButtonElement>('[role=menuitem]')?.focus()
    const tutup = () => setBuka(null)
    const luar = (e: MouseEvent) => {
      if (!menu.current?.contains(e.target as Node) && !tombol.current?.contains(e.target as Node)) tutup()
    }
    const kunci = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        tutup()
        tombol.current?.focus()
        return
      }
      if (e.key === 'Tab') {
        tutup()
        return
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      e.preventDefault()
      const item = [...(menu.current?.querySelectorAll<HTMLButtonElement>('[role=menuitem]') ?? [])]
      const i = item.indexOf(document.activeElement as HTMLButtonElement)
      item[(i + (e.key === 'ArrowDown' ? 1 : -1) + item.length) % item.length]?.focus()
    }
    document.addEventListener('mousedown', luar)
    document.addEventListener('keydown', kunci, true)
    window.addEventListener('scroll', tutup, true)
    window.addEventListener('resize', tutup)
    return () => {
      document.removeEventListener('mousedown', luar)
      document.removeEventListener('keydown', kunci, true)
      window.removeEventListener('scroll', tutup, true)
      window.removeEventListener('resize', tutup)
    }
  }, [buka])
  if (daftar.length === 0) return null
  return (
    <div className="sdl-r5h51__aksi">
      {daftar
        .filter((a) => a.pdf)
        .map((a) => (
          <input
            key={a.label}
            type="file"
            accept={terima}
            hidden
            tabIndex={-1}
            ref={(el) => {
              file.current[a.label] = el
            }}
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) a.pdf?.(f)
            }}
          />
        ))}
      {tampil.map((a) => (
        <button
          key={a.label}
          type="button"
          className={`sdl-r5h51__ikon${a.bahaya ? ' is-bahaya' : ''}`}
          aria-label={`${a.label} ${konteks}`}
          title={a.label}
          onClick={() => jalankan(a)}
        >
          <Ikon n={a.ikon} />
        </button>
      ))}
      {lain.length > 0 && (
        <button
          ref={tombol}
          type="button"
          className="sdl-r5h51__ikon"
          aria-haspopup="menu"
          aria-expanded={!!buka}
          aria-label={`Aksi lain ${konteks}`}
          title="Aksi lain"
          onClick={() => {
            if (buka) {
              setBuka(null)
              return
            }
            const r = tombol.current!.getBoundingClientRect()
            setBuka({ top: r.bottom + 4, right: window.innerWidth - r.right })
          }}
        >
          <Ikon n="lagi" />
        </button>
      )}
      {buka && (
        <div
          ref={menu}
          className="sdl-r5h51__menu"
          role="menu"
          aria-label={`Aksi ${konteks}`}
          style={{ top: buka.top, right: buka.right }}
        >
          {lain.map((a) => (
            <button
              key={a.label}
              type="button"
              role="menuitem"
              className={a.bahaya ? 'is-bahaya' : undefined}
              onClick={() => jalankan(a)}
            >
              <Ikon n={a.ikon} />
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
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

export function StatusTahap({ ts }: { ts?: TahapSelesai }) {
  if (!ts?.selesai) return null
  return (
    <span className="sdl-r5h51__selesai">
      Selesai{ts.dataLama ? ' (data lama)' : ` · ${waktu(ts.pada ?? '')}${ts.oleh && ` · ${ts.oleh}`}`}
    </span>
  )
}

function Pil({ ok }: { ok: boolean | null }) {
  return (
    <span className={`sdl-r5h51__pil${ok === null ? ' is-opsional' : ok ? ' is-ok' : ''}`}>
      {ok === null ? 'Opsional' : ok ? 'Lengkap' : 'Belum lengkap'}
    </span>
  )
}

export function KartuButir({
  no,
  judul,
  sub,
  ok,
  rata,
  children,
}: {
  no: number
  judul: string
  sub: string
  ok: boolean | null
  rata?: boolean
  children: ReactNode
}) {
  const id = useId()
  return (
    <section className="sdl-r5h51__kartu" aria-labelledby={id}>
      <header>
        <span className="sdl-r5h51__no" aria-hidden="true">
          {String(no).padStart(2, '0')}
        </span>
        <div>
          <h3 id={id}>{judul}</h3>
          <small>{sub}</small>
        </div>
        <Pil ok={ok} />
      </header>
      <div className={`sdl-r5h51__kartu-isi${rata ? ' is-rata' : ''}`}>{children}</div>
    </section>
  )
}

export function BarisBerkas<V extends VersiT>({
  versi,
  onBuka,
  aksi,
  ket,
}: {
  versi: V[]
  onBuka: (v: V) => void
  aksi?: ReactNode
  ket?: string
}) {
  const [baru, ...lama] = versi
  if (!baru) return null
  return (
    <li className="sdl-r5h51__file">
      <div>
        <Ikon n={baru.tipe === 'jpg' || baru.tipe === 'png' ? 'gambar' : 'berkas'} />
        <span className="sdl-r5h51__file-teks">
          <button type="button" className="sdl-r5h51__file-nama" title={baru.filename} onClick={() => onBuka(baru)}>
            {baru.filename}
          </button>
          {ket && <small>{ket}</small>}
        </span>
        <small className="sdl-r5h51__versi">v{baru.versi}</small>
        {aksi}
      </div>
      {lama.length > 0 && (
        <details>
          <summary>{lama.length} versi lama</summary>
          <ul>
            {lama.map((v) => (
              <li key={v.id}>
                <button type="button" className="sdl-sumda__link" onClick={() => onBuka(v)}>
                  v{v.versi} · {v.filename}
                </button>
                <span className="sdl-sumda__muted">
                  {' '}
                  {waktu(v.uploadedAt)}
                  {v.uploadedByName && ` · ${v.uploadedByName}`}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  )
}

export function TombolGaris({
  ikon,
  label,
  aria,
  onClick,
  berkas,
  terima = 'application/pdf,.pdf',
}: {
  ikon: IkonNama
  label: string
  aria?: string
  onClick?: () => void
  berkas?: (f: File) => void
  terima?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <button
        type="button"
        className="sdl-r5h51__btn-garis"
        aria-label={aria}
        onClick={() => (berkas ? input.current?.click() : onClick?.())}
      >
        <Ikon n={ikon} />
        {label}
      </button>
      {berkas && (
        <input
          ref={input}
          type="file"
          accept={terima}
          hidden
          tabIndex={-1}
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) berkas(f)
          }}
        />
      )}
    </>
  )
}

export function AksiKanan({
  konteks,
  edit,
  hapus,
}: {
  konteks: string
  edit?: { label: string; onClick: () => void }
  hapus?: (() => void) | false
}) {
  if (!edit && !hapus) return null
  return (
    <div className="sdl-r5h51__rapat-aksi">
      {edit && <TombolGaris ikon="ubah" label={edit.label} aria={`${edit.label} ${konteks}`} onClick={edit.onClick} />}
      {hapus && (
        <button
          type="button"
          className="sdl-r5h51__ikon is-bahaya"
          aria-label={`Hapus ${konteks}`}
          title="Hapus"
          onClick={hapus}
        >
          <Ikon n="hapus" />
        </button>
      )}
    </div>
  )
}

export function BerkasTunggal({
  versi,
  onBuka,
  bisa,
  konteks,
  onFile,
  onHapus,
}: {
  versi: Versi[]
  onBuka: (v: Versi) => void
  bisa: boolean
  konteks: string
  onFile: (f: File) => void
  onHapus?: (() => void) | false
}) {
  if (versi.length === 0)
    return (
      <div className="sdl-r5h51__kosong-baris">
        <p className="sdl-r5h51__kosong-teks">Belum ada PDF.</p>
        {bisa && <TombolGaris ikon="unggah" label="Unggah PDF" aria={`Unggah PDF ${konteks}`} berkas={onFile} />}
      </div>
    )
  return (
    <ul className="sdl-r5h51__file-satu">
      <BarisBerkas
        versi={versi}
        onBuka={onBuka}
        aksi={
          bisa && (
            <AksiBaris
              konteks={konteks}
              aksi={[
                { label: 'Ganti PDF', ikon: 'unggah', pdf: onFile },
                onHapus && { label: 'Hapus PDF', ikon: 'hapus', bahaya: true, onClick: onHapus },
              ]}
            />
          )
        }
      />
    </ul>
  )
}

export function DaftarDokumen<D extends Dok>({
  docs,
  onBuka,
  bisa,
  konteks,
  label,
  terima = 'application/pdf,.pdf',
  onTambah,
  onGanti,
  onHapus,
}: {
  docs: D[]
  onBuka: (v: D['versi'][number]) => void
  bisa: boolean
  konteks: string
  label: string
  terima?: string
  onTambah: (f: File[]) => void
  onGanti: (x: D, f: File) => void
  onHapus?: ((x: D) => void) | false
}) {
  const tambah = useRef<HTMLInputElement>(null)
  return (
    <div className="sdl-r5h51__pel-berkas">
      {docs.length === 0 && <p className="sdl-r5h51__kosong-teks">Belum ada {label}.</p>}
      {docs.length > 0 && (
        <ul>
          {docs.map((x) => (
            <BarisBerkas
              key={x.id}
              versi={x.versi}
              onBuka={onBuka}
              aksi={
                bisa && (
                  <AksiBaris
                    konteks={`${konteks} ${x.versi[0]?.filename ?? ''}`}
                    terima={terima}
                    aksi={[
                      { label: 'Ganti berkas', ikon: 'unggah', pdf: (f) => onGanti(x, f) },
                      onHapus && { label: 'Hapus', ikon: 'hapus', bahaya: true, onClick: () => onHapus(x) },
                    ]}
                  />
                )
              }
            />
          ))}
        </ul>
      )}
      {bisa && (
        <div>
          <button type="button" className="sdl-r5h51__tambah" onClick={() => tambah.current?.click()}>
            <Ikon n="tambah" />
            Tambah {label}
          </button>
          <input
            ref={tambah}
            type="file"
            accept={terima}
            multiple
            hidden
            tabIndex={-1}
            onChange={(e) => {
              const f = [...(e.target.files ?? [])]
              e.target.value = ''
              if (f.length) onTambah(f)
            }}
          />
        </div>
      )}
    </div>
  )
}
