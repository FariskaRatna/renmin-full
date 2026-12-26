import type { FilePreview } from './tipe'
import { Icon } from './Ikon'

export function DialogPratinjau({ dismissPreview, preview }: { dismissPreview: () => void; preview: FilePreview }) {
  return (
    <div
      className="urmin-preview-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) dismissPreview()
      }}
    >
      <section className="urmin-preview-dialog" role="dialog" aria-modal="true" aria-label={`Preview ${preview.name}`}>
        <header>
          <strong>{preview.name}</strong>
          <button type="button" aria-label="Tutup preview" onClick={dismissPreview}>
            <Icon name="close" size={20} />
          </button>
        </header>
        {preview.mime === 'application/pdf' ? (
          <iframe src={preview.url} title={`PDF ${preview.name}`} />
        ) : (
          <div className="urmin-preview-image">
            <img src={preview.url} alt={preview.name} />
          </div>
        )}
      </section>
    </div>
  )
}
