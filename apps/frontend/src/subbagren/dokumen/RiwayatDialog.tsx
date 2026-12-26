import { useEffect } from 'react'
import type { Doc } from './tipe'
import { tgl } from './format'

export function RiwayatDialog({
  versions,
  previewOpen,
  onClose,
  onPreview,
}: {
  versions: Doc[]
  previewOpen: boolean
  onClose: () => void
  onPreview: (d: Doc) => void
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !previewOpen && !e.defaultPrevented) {
        e.preventDefault()
        onClose()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [previewOpen, onClose])
  const latest = versions[versions.length - 1]
  const badge = (d: Doc) =>
    d.digantikan
      ? { cls: 'is-kosong', label: 'Digantikan' }
      : d.status === 'disahkan'
        ? { cls: 'is-disetujui', label: 'Berlaku' }
        : d.status === 'ditolak'
          ? { cls: 'is-ditolak', label: 'Ditolak' }
          : { cls: 'is-draft', label: 'Draft' }
  return (
    <div
      className="sdl-progar__shade"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <section
        className="sdl-progar__dialog sdl-progar__riwayat"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sdl-riwayat-title"
      >
        <header>
          <span className="sdl-progar__eyebrow">
            RIWAYAT VERSI · {latest.jenisLabel.toUpperCase()} {latest.tahun}
          </span>
          <h2 id="sdl-riwayat-title">{latest.judul}</h2>
          <p>{versions.length} versi, terbaru di atas.</p>
        </header>
        <ol className="sdl-progar__versions">
          {[...versions].reverse().map((d) => {
            const n = versions.indexOf(d) + 1
            const b = badge(d)
            return (
              <li key={d.id} className={d.digantikan ? 'is-old' : undefined}>
                <div className="sdl-progar__version-head">
                  <strong>
                    v{n}
                    {n === 1 ? ' · Asli' : ` · Revisi ${n - 1}`}
                  </strong>
                  <span className={`sdl-progar__badge ${b.cls}`}>{b.label}</span>
                </div>
                <small>
                  {[d.nomor, tgl(d.tanggal)].filter(Boolean).join(' · ') || 'Tanpa nomor'} · diunggah {d.createdByName},{' '}
                  {tgl(d.createdAt.slice(0, 10))}
                </small>
                {d.status === 'disahkan' && d.reviewedAt && (
                  <small>
                    Disahkan {d.reviewedByName}, {tgl(d.reviewedAt.slice(0, 10))}
                  </small>
                )}
                {d.status === 'ditolak' && (
                  <small className="sdl-progar__rejected">
                    Ditolak {d.reviewedByName}: “{d.reviewNote}”
                  </small>
                )}
                {d.keterangan && <small>Keterangan: {d.keterangan}</small>}
                {d.berkas ? (
                  <button
                    type="button"
                    className="sdl-progar__file"
                    onClick={() => onPreview(d)}
                    title={`Lihat ${d.berkas.filename}`}
                  >
                    👁 {d.berkas.filename}
                  </button>
                ) : (
                  <small className="sdl-progar__muted">Belum ada PDF</small>
                )}
              </li>
            )
          })}
        </ol>
        <footer>
          <button type="button" className="btn" autoFocus onClick={onClose}>
            Tutup
          </button>
        </footer>
      </section>
    </div>
  )
}
