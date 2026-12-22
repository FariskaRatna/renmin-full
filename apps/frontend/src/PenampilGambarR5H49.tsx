import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as KEvent,
  type PointerEvent as PEvent,
} from 'react'
import './PenampilGambarR5H49.css'

const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' }
type Props = {
  url: string
  nama: string
  judul: string
  tipe: 'png' | 'jpg' | 'webp'
  maksUkuran: number
  onClose: () => void
}

export function PenampilGambarR5H49({ url, nama, judul, tipe, maksUkuran, onClose }: Props) {
  const [src, setSrc] = useState('')
  const [error, setError] = useState('')
  const [dim, setDim] = useState<{ w: number; h: number } | null>(null)
  const [skala, setSkala] = useState(1)
  const [pos, setPos] = useState({ x: 0, y: 0 })
  const [fit, setFit] = useState(1)
  const area = useRef<HTMLDivElement | null>(null)
  const dialog = useRef<HTMLDivElement | null>(null)
  const pointer = useRef(new Map<number, { x: number; y: number }>())
  const cubit = useRef<{ jarak: number; skala: number } | null>(null)
  const pemicu = useRef<Element | null>(null)

  useEffect(() => {
    pemicu.current = document.activeElement
    const ctrl = new AbortController()
    let objek = ''
    void (async () => {
      try {
        const r = await fetch(url, { credentials: 'same-origin', cache: 'no-store', signal: ctrl.signal })
        if (!r.ok)
          throw Error(
            r.status === 401
              ? 'Sesi berakhir. Login kembali.'
              : 'Tidak memiliki izin membuka berkas atau berkas tidak ditemukan.',
          )
        const raw = await r.arrayBuffer()
        if (raw.byteLength === 0 || raw.byteLength > maksUkuran) throw Error('Ukuran berkas tidak sesuai.')
        objek = URL.createObjectURL(new Blob([raw], { type: MIME[tipe] }))
        setSrc(objek)
      } catch (e) {
        if (!ctrl.signal.aborted) setError((e as Error).message)
      }
    })()
    return () => {
      ctrl.abort()
      if (objek) URL.revokeObjectURL(objek)
      const el = pemicu.current as HTMLElement | null
      el?.focus?.()
    }
  }, [url, tipe, maksUkuran])

  const hitungFit = useCallback(() => {
    const a = area.current
    if (!a || !dim) return
    const f = Math.min(a.clientWidth / dim.w, a.clientHeight / dim.h, 1)
    setFit(f)
    return f
  }, [dim])
  const sesuaikan = useCallback(() => {
    const f = hitungFit()
    if (f) {
      setSkala(f)
      setPos({ x: 0, y: 0 })
    }
  }, [hitungFit])
  useLayoutEffect(() => {
    sesuaikan()
  }, [sesuaikan])
  useEffect(() => {
    const a = area.current
    if (!a) return
    const ro = new ResizeObserver(() => hitungFit())
    ro.observe(a)
    return () => ro.disconnect()
  }, [hitungFit])

  const MIN = () => Math.min(fit / 4, 0.1)
  const MAX = 8
  const jepit = useCallback(
    (p: { x: number; y: number }, s: number) => {
      const a = area.current
      if (!a || !dim) return p
      const bx = Math.max(0, (dim.w * s + a.clientWidth) / 2 - 64)
      const by = Math.max(0, (dim.h * s + a.clientHeight) / 2 - 64)
      return { x: Math.max(-bx, Math.min(bx, p.x)), y: Math.max(-by, Math.min(by, p.y)) }
    },
    [dim],
  )
  const zoom = useCallback(
    (target: number, jangkar = { x: 0, y: 0 }) => {
      setSkala((s) => {
        const n = Math.max(MIN(), Math.min(MAX, target))
        setPos((p) =>
          jepit({ x: jangkar.x - ((jangkar.x - p.x) * n) / s, y: jangkar.y - ((jangkar.y - p.y) * n) / s }, n),
        )
        return n
      })
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [jepit, fit],
  )

  useEffect(() => {
    const a = area.current
    if (!a) return
    const roda = (e: WheelEvent) => {
      e.preventDefault()
      const r = a.getBoundingClientRect()
      zoom(skala * (e.deltaY < 0 ? 1.25 : 0.8), {
        x: e.clientX - r.left - r.width / 2,
        y: e.clientY - r.top - r.height / 2,
      })
    }
    a.addEventListener('wheel', roda, { passive: false })
    return () => a.removeEventListener('wheel', roda)
  }, [zoom, skala])

  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', esc, true)
    return () => window.removeEventListener('keydown', esc, true)
  }, [onClose])

  function kunciFokus(e: KEvent<HTMLDivElement>) {
    if (e.key !== 'Tab' || !dialog.current) return
    const el = [...dialog.current.querySelectorAll<HTMLElement>('button, a[href], [tabindex="0"]')].filter(
      (x) => !x.hasAttribute('disabled'),
    )
    if (el.length === 0) return
    const [awal, akhir] = [el[0], el[el.length - 1]]
    if (e.shiftKey && document.activeElement === awal) {
      e.preventDefault()
      akhir.focus()
    } else if (!e.shiftKey && document.activeElement === akhir) {
      e.preventDefault()
      awal.focus()
    }
  }
  function tombol(e: KEvent<HTMLDivElement>) {
    const langkah = e.shiftKey ? 200 : 40
    const geser = (dx: number, dy: number) => setPos((p) => jepit({ x: p.x + dx, y: p.y + dy }, skala))
    const peta: Record<string, () => void> = {
      '+': () => zoom(skala * 1.25),
      '=': () => zoom(skala * 1.25),
      '-': () => zoom(skala * 0.8),
      '0': sesuaikan,
      '1': () => zoom(1),
      ArrowLeft: () => geser(langkah, 0),
      ArrowRight: () => geser(-langkah, 0),
      ArrowUp: () => geser(0, langkah),
      ArrowDown: () => geser(0, -langkah),
    }
    if (peta[e.key]) {
      e.preventDefault()
      peta[e.key]()
    }
  }
  function turun(e: PEvent<HTMLDivElement>) {
    ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
    pointer.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointer.current.size === 2) {
      const [a, b] = [...pointer.current.values()]
      cubit.current = { jarak: Math.hypot(a.x - b.x, a.y - b.y), skala }
    }
  }
  function gerak(e: PEvent<HTMLDivElement>) {
    const lama = pointer.current.get(e.pointerId)
    if (!lama) return
    pointer.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointer.current.size === 2 && cubit.current) {
      const [a, b] = [...pointer.current.values()]
      zoom(cubit.current.skala * (Math.hypot(a.x - b.x, a.y - b.y) / cubit.current.jarak))
    } else if (pointer.current.size === 1) {
      setPos((p) => jepit({ x: p.x + e.clientX - lama.x, y: p.y + e.clientY - lama.y }, skala))
    }
  }
  function naik(e: PEvent<HTMLDivElement>) {
    pointer.current.delete(e.pointerId)
    if (pointer.current.size < 2) cubit.current = null
  }

  const persen = `${Math.round(skala * 100)}%`
  return (
    <div
      className="sdl-pg__latar"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className="sdl-pg"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sdl-pg-judul"
        ref={dialog}
        onKeyDown={kunciFokus}
      >
        <header className="sdl-pg__kepala">
          <div>
            <span className="sdl-progar__eyebrow">Peta Proses Bisnis</span>
            <h2 id="sdl-pg-judul">{judul}</h2>
            <p className="sdl-sumda__muted">
              {nama}
              {dim ? ` · ${dim.w}×${dim.h} px` : ''}
            </p>
          </div>
          <div className="sdl-pg__alat" role="toolbar" aria-label="Kontrol gambar">
            <button
              type="button"
              className="btn"
              onClick={() => zoom(skala * 0.8)}
              aria-label="Perkecil"
              disabled={!src}
            >
              −
            </button>
            <span className="sdl-pg__persen" aria-live="polite">
              {persen}
            </span>
            <button
              type="button"
              className="btn"
              onClick={() => zoom(skala * 1.25)}
              aria-label="Perbesar"
              disabled={!src}
            >
              +
            </button>
            <button type="button" className="btn" onClick={sesuaikan} disabled={!src}>
              Sesuaikan layar
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setPos({ x: 0, y: 0 })
                zoom(1)
              }}
              disabled={!src}
            >
              100%
            </button>
            {src ? (
              <a className="btn" href={src} download={nama}>
                Unduh
              </a>
            ) : (
              <span />
            )}
            <button type="button" className="btn primary" onClick={onClose} autoFocus>
              Tutup
            </button>
          </div>
        </header>
        <div
          className="sdl-pg__area"
          ref={area}
          tabIndex={0}
          onKeyDown={tombol}
          onPointerDown={turun}
          onPointerMove={gerak}
          onPointerUp={naik}
          onPointerCancel={naik}
          onDoubleClick={() => (Math.abs(skala - fit) < 0.01 ? zoom(1) : sesuaikan())}
          aria-label={`Gambar ${judul}. Gunakan + dan − untuk perbesar/perkecil, panah untuk menggeser, 0 untuk menyesuaikan layar.`}
        >
          {error ? (
            <p className="sdl-progar__error" role="alert">
              {error}
            </p>
          ) : !src ? (
            <p className="sdl-sumda__muted" aria-live="polite">
              Memuat gambar…
            </p>
          ) : (
            <img
              src={src}
              alt={`Peta proses bisnis: ${judul}`}
              draggable={false}
              decoding="async"
              onLoad={(e) => setDim({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
              onError={() => setError('Gambar tidak dapat ditampilkan. Unduh untuk membukanya.')}
              style={
                dim
                  ? {
                      width: dim.w,
                      height: dim.h,
                      transform: `translate(-50%, -50%) translate(${pos.x}px, ${pos.y}px) scale(${skala})`,
                    }
                  : { visibility: 'hidden' }
              }
            />
          )}
        </div>
      </div>
    </div>
  )
}
