import type { Preview } from './tipe'

export function PratinjauBerkas({
  closePreview,
  preview,
  previewBusy,
  isPreviewImage,
}: {
  closePreview: () => void
  preview: Preview | null
  previewBusy: boolean
  isPreviewImage: boolean | undefined
}) {
  return (
    <div
      className="sdl-work-r5f4__preview-backdrop"
      role="presentation"
      onMouseDown={(e: { target: EventTarget; currentTarget: EventTarget }) => {
        if (e.target === e.currentTarget) closePreview()
      }}
    >
      <section className="sdl-work-r5f4__preview" role="dialog" aria-modal="true" aria-label="Preview lampiran">
        <header>
          <strong>{preview?.name || 'Membuka lampiran…'}</strong>
          <button type="button" className="btn" onClick={closePreview}>
            Tutup
          </button>
        </header>
        {previewBusy ? (
          <div role="status" className="sdl-work-r5f4__preview-wait">
            Memuat lampiran…
          </div>
        ) : isPreviewImage ? (
          <img src={preview?.url} alt={preview?.name || 'Foto lampiran'} />
        ) : preview?.type === 'application/pdf' ? (
          <iframe title={`Preview ${preview.name}`} src={preview.url} sandbox="allow-same-origin" />
        ) : null}
        <p>Jika dokumen tidak dapat ditampilkan, gunakan tombol Unduh pada daftar lampiran.</p>
      </section>
    </div>
  )
}
