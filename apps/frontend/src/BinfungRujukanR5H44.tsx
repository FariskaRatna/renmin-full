import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { panjang } from './BinfungBersama'
import './BinfungRujukanR5H44.css'

export type SumberArsip = 'perpol' | 'dokumen_hukum' | 'perkap'
export type Rujukan = {
  id: string
  urutan: number
  sumber: 'teks' | SumberArsip
  sumberLabel: string
  teks: string
  judul: string
  tentang: string
  tautan?: { id: string }
  berubah?: boolean
  sumberDihapus?: boolean
}
export type HasilCari = { sumber: SumberArsip; sumberLabel: string; id: string; judul: string; tentang: string }
export type ButirEdit = {
  kunci: number
  butirId?: string
  sumber: 'teks' | SumberArsip
  sumberLabel: string
  teks: string
  judul: string
  tentang: string
  pilih?: { sumber: SumberArsip; id: string }
  tautanId?: string
  berubah?: boolean
  sumberDihapus?: boolean
  diperbarui?: boolean
}

let kunciButir = 0
export const dariServer = (r: Rujukan[] = []): ButirEdit[] =>
  r.map((x) => ({
    kunci: ++kunciButir,
    butirId: x.id,
    sumber: x.sumber,
    sumberLabel: x.sumberLabel,
    teks: x.teks,
    judul: x.judul,
    tentang: x.tentang,
    tautanId: x.tautan?.id,
    berubah: x.berubah,
    sumberDihapus: x.sumberDihapus,
  }))
export const keBody = (b: ButirEdit[]) =>
  b.map((x) =>
    x.pilih ? { sumber: x.pilih.sumber, id: x.pilih.id } : x.butirId ? { butir: x.butirId } : { teks: x.teks },
  )
const kunciSumber = (x: ButirEdit) =>
  x.pilih ? `${x.pilih.sumber}:${x.pilih.id}` : x.tautanId ? `${x.sumber}:${x.tautanId}` : ''

export const RUJUKAN_ERRORS: Record<string, string> = {
  rujukan_tidak_ditemukan:
    'Salah satu rujukan dari arsip tidak ditemukan: mungkin sudah dihapus, atau akun ini tidak berhak membaca menunya. Hapus rujukan itu lalu simpan lagi.',
  rujukan_ganda: 'Dokumen arsip yang sama tercantum lebih dari sekali. Hapus salah satunya.',
}

function judulButir(b: { sumber: string; teks: string; judul: string; tentang: string }) {
  return b.sumber === 'teks' ? (
    b.teks
  ) : (
    <>
      {b.judul} <span className="sdl-r5h44__tentang">tentang {b.tentang}</span>
    </>
  )
}

function Asal({ b }: { b: { sumber: string; sumberLabel: string } }) {
  return (
    <span className="sdl-r5h44__asal">
      {b.sumber === 'teks' ? (
        'diketik sendiri'
      ) : (
        <>
          dari arsip · <b>{b.sumberLabel}</b>
        </>
      )}
    </span>
  )
}

export function DaftarRujukan({
  rujukan,
  onBuka,
}: {
  rujukan: Rujukan[]
  onBuka?: (sumber: SumberArsip, id: string) => void
}) {
  if (rujukan.length === 0) return <p className="sdl-sumda__muted">Belum ada rujukan.</p>
  return (
    <ol className="sdl-r5h44__daftar">
      {rujukan.map((b) => (
        <li key={b.id}>
          <span className="sdl-r5h44__no">{b.urutan}.</span>
          <div>
            <span className="sdl-r5h44__judul">{judulButir(b)}</span>
            <span className="sdl-r5h44__meta">
              <Asal b={b} />
              {b.sumberDihapus && <span className="sdl-r5h44__tanda is-hapus">sumber sudah dihapus</span>}
              {b.berubah && <span className="sdl-r5h44__tanda">judul di arsip sudah berubah</span>}
              {b.tautan && onBuka && b.sumber !== 'teks' && (
                <button
                  type="button"
                  className="sdl-sumda__link sdl-r5h44__buka"
                  onClick={() => onBuka(b.sumber as SumberArsip, b.tautan!.id)}
                  aria-label={`Buka ${b.judul} di menu ${b.sumberLabel}`}
                >
                  buka ↗
                </button>
              )}
            </span>
          </div>
        </li>
      ))}
    </ol>
  )
}

export function KotakRujukan({
  value,
  onChange,
  cari,
  maks,
  maksTeks,
}: {
  value: ButirEdit[]
  onChange: (v: ButirEdit[]) => void
  cari: (q: string, signal: AbortSignal) => Promise<HasilCari[]>
  maks: number
  maksTeks: number
}) {
  const [q, setQ] = useState('')
  const [hasil, setHasil] = useState<HasilCari[]>([])
  const [status, setStatus] = useState<'diam' | 'mencari' | 'gagal'>('diam')
  const [buka, setBuka] = useState(false)
  const [aktif, setAktif] = useState(-1)
  const input = useRef<HTMLInputElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const id = useId()
  const listId = `${id}-list`
  const penuh = value.length >= maks
  const teks = q.trim()
  const teksSah = teks !== '' && panjang(teks) <= maksTeks

  useEffect(() => {
    if (panjang(teks) < 2) {
      setHasil([])
      setStatus('diam')
      return
    }
    const ctl = new AbortController()
    const t = window.setTimeout(() => {
      setStatus('mencari')
      cari(teks, ctl.signal)
        .then((r) => {
          setHasil(r)
          setStatus('diam')
        })
        .catch((e) => {
          if ((e as Error).name !== 'AbortError') {
            setHasil([])
            setStatus('gagal')
          }
        })
    }, 250)
    return () => {
      window.clearTimeout(t)
      ctl.abort()
    }
  }, [teks, cari])
  useEffect(() => {
    setAktif(-1)
  }, [hasil, teks])
  useEffect(() => {
    if (!buka) return
    const luar = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setBuka(false)
    }
    document.addEventListener('mousedown', luar)
    return () => document.removeEventListener('mousedown', luar)
  }, [buka])

  const sudah = new Set(value.map(kunciSumber).filter(Boolean))
  const opsi: ({ k: 'arsip'; h: HasilCari; mati: boolean } | { k: 'teks'; mati: boolean })[] = [
    ...hasil.map((h) => ({ k: 'arsip' as const, h, mati: sudah.has(`${h.sumber}:${h.id}`) })),
    ...(teks ? [{ k: 'teks' as const, mati: !teksSah }] : []),
  ]
  const tampil = buka && teks !== ''

  function tambah(b: Omit<ButirEdit, 'kunci'>) {
    onChange([...value, { kunci: ++kunciButir, ...b }])
    setQ('')
    setHasil([])
    setBuka(false)
    window.setTimeout(() => input.current?.focus(), 0)
  }
  function pilih(i: number) {
    const o = opsi[i]
    if (!o || o.mati || penuh) return
    if (o.k === 'arsip')
      tambah({
        sumber: o.h.sumber,
        sumberLabel: o.h.sumberLabel,
        teks: '',
        judul: o.h.judul,
        tentang: o.h.tentang,
        pilih: { sumber: o.h.sumber, id: o.h.id },
      })
    else tambah({ sumber: 'teks', sumberLabel: 'Diketik sendiri', teks, judul: '', tentang: '' })
  }
  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setBuka(true)
      setAktif((i) => Math.min(i + 1, opsi.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setAktif((i) => Math.max(i - 1, -1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (teks) pilih(aktif >= 0 ? aktif : opsi.length - 1)
    } else if (e.key === 'Escape') {
      if (tampil) {
        e.preventDefault()
        e.stopPropagation()
        setBuka(false)
      }
    } else if (e.key === 'Tab') setBuka(false)
  }

  const geser = (i: number, d: -1 | 1) => {
    const v = [...value]
    ;[v[i], v[i + d]] = [v[i + d], v[i]]
    onChange(v)
  }
  const hapus = (i: number) => onChange(value.filter((_, j) => j !== i))
  const perbarui = (i: number) =>
    onChange(
      value.map((b, j) =>
        j === i && b.tautanId && b.sumber !== 'teks'
          ? {
              ...b,
              butirId: undefined,
              pilih: { sumber: b.sumber as SumberArsip, id: b.tautanId },
              berubah: false,
              diperbarui: true,
            }
          : b,
      ),
    )

  return (
    <div className="sdl-r5h44" ref={wrap}>
      {value.length > 0 && (
        <ol className="sdl-r5h44__edit" aria-label="Daftar rujukan">
          {value.map((b, i) => (
            <li key={b.kunci}>
              <span className="sdl-r5h44__no">{i + 1}.</span>
              <div>
                <span className="sdl-r5h44__judul">{judulButir(b)}</span>
                <span className="sdl-r5h44__meta">
                  <Asal b={b} />
                  {b.sumberDihapus && <span className="sdl-r5h44__tanda is-hapus">sumber sudah dihapus</span>}
                  {b.berubah && (
                    <>
                      <span className="sdl-r5h44__tanda">judul di arsip sudah berubah</span>
                      <button type="button" className="sdl-sumda__link" onClick={() => perbarui(i)}>
                        pakai judul terbaru
                      </button>
                    </>
                  )}
                  {b.diperbarui && <span className="sdl-r5h44__tanda">judul terbaru diambil saat disimpan</span>}
                </span>
              </div>
              <span className="sdl-r5h44__aksi">
                <button
                  type="button"
                  className="sdl-r5h44__ikon"
                  disabled={i === 0}
                  onClick={() => geser(i, -1)}
                  aria-label={`Naikkan rujukan ${i + 1}`}
                  title="Naikkan"
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="sdl-r5h44__ikon"
                  disabled={i === value.length - 1}
                  onClick={() => geser(i, 1)}
                  aria-label={`Turunkan rujukan ${i + 1}`}
                  title="Turunkan"
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="sdl-r5h44__ikon is-hapus"
                  onClick={() => hapus(i)}
                  aria-label={`Hapus rujukan ${i + 1}`}
                  title="Hapus"
                >
                  ✕
                </button>
              </span>
            </li>
          ))}
        </ol>
      )}
      <div className="sdl-r5h44__cari">
        <input
          ref={input}
          type="text"
          value={q}
          maxLength={maksTeks + 50}
          disabled={penuh}
          autoComplete="off"
          placeholder={penuh ? `Sudah ${maks} rujukan (batas)` : 'Tambah rujukan: ketik nomor, tahun, atau judul…'}
          role="combobox"
          aria-expanded={tampil}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-label="Tambah rujukan"
          aria-activedescendant={tampil && aktif >= 0 ? `${id}-o${aktif}` : undefined}
          aria-describedby={`${id}-hint`}
          onChange={(e) => {
            setQ(e.target.value)
            setBuka(true)
          }}
          onFocus={() => setBuka(true)}
          onKeyDown={onKey}
        />
        {tampil && (
          <ul className="sdl-r5h44__opsi" role="listbox" id={listId} aria-label="Pilihan rujukan">
            {hasil.length > 0 && (
              <li role="presentation" className="sdl-r5h44__grup">
                Ditemukan di arsip
              </li>
            )}
            {status === 'mencari' && hasil.length === 0 && (
              <li role="presentation" className="sdl-r5h44__info">
                Mencari di arsip…
              </li>
            )}
            {status === 'gagal' && (
              <li role="presentation" className="sdl-r5h44__info">
                Pencarian arsip tidak tersedia. Anda tetap bisa mengetik sendiri.
              </li>
            )}
            {opsi.map((o, i) => (
              <li
                key={o.k === 'arsip' ? `${o.h.sumber}:${o.h.id}` : 'teks'}
                id={`${id}-o${i}`}
                role="option"
                aria-selected={i === aktif}
                aria-disabled={o.mati || undefined}
                className={`${o.k === 'teks' ? 'sdl-r5h44__ketik' : ''}${i === aktif ? ' is-aktif' : ''}${o.mati ? ' is-mati' : ''}`}
                onMouseEnter={() => setAktif(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pilih(i)}
              >
                {o.k === 'arsip' ? (
                  <>
                    <span className="sdl-r5h44__judul">
                      {o.h.judul} <span className="sdl-r5h44__tentang">tentang {o.h.tentang}</span>
                    </span>
                    <span className="sdl-r5h44__label">{o.mati ? '✓ Sudah ditambahkan' : o.h.sumberLabel}</span>
                  </>
                ) : (
                  <span>
                    + Tambahkan “{teks}”{' '}
                    <span className="sdl-r5h44__label">
                      · {teksSah ? 'diketik sendiri' : `paling banyak ${maksTeks} karakter`}
                    </span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <small id={`${id}-hint`} className="sdl-r5h44__hint">
        {penuh
          ? `Batas ${maks} rujukan tercapai; hapus salah satu untuk menambah.`
          : `Dicari di Perkap (Sah), Perpol, dan Dokumen Hukum. Tidak ada di arsip? Tekan Enter untuk menambahkannya sebagai ketikan sendiri. ${value.length}/${maks}`}
      </small>
    </div>
  )
}
