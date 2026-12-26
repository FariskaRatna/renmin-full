import type { Dispatch, SetStateAction } from 'react'

export function DialogPratinjau({
  setPreview,
  preview,
}: {
  setPreview: Dispatch<SetStateAction<{ url: string; name: string; mime: string } | null>>
  preview: { url: string; name: string; mime: string }
}) {
  return (
    <div
      className="sdl-arahan__overlay"
      onMouseDown={(e: { target: EventTarget; currentTarget: EventTarget }) => {
        if (e.target === e.currentTarget) setPreview(null)
      }}
    >
      <div className="sdl-arahan__image-dialog" role="dialog" aria-modal="true" aria-label={`Foto ${preview.name}`}>
        <header>
          <strong>{preview.name}</strong>
          <div className="sdl-arahan__preview-actions">
            <a href={preview.url} download={preview.name}>
              Unduh
            </a>
            <button type="button" onClick={() => setPreview(null)}>
              Tutup
            </button>
          </div>
        </header>
        {preview.mime === 'application/pdf' ? (
          <iframe src={preview.url} title={`Pratinjau ${preview.name}`} className="sdl-arahan__pdf-frame" />
        ) : (
          <img src={preview.url} alt={preview.name} />
        )}
      </div>
    </div>
  )
}
