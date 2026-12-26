import type { Dispatch, SetStateAction } from 'react'
import type { Entry, LinkedFile } from './tipe'
import { Icon } from './Ikon'
import { BerkasArsipDisposisi } from './BerkasArsipDisposisi'

export function DialogBerkasArsip({
  setArsipRecord,
  arsipRecord,
  showLinked,
  openFiles,
}: {
  setArsipRecord: Dispatch<SetStateAction<Entry | null>>
  arsipRecord: Entry
  showLinked: (file: LinkedFile) => Promise<void>
  openFiles: (id: string) => void
}) {
  return (
    <div
      className="sumda-dialog-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setArsipRecord(null)
      }}
    >
      <section
        className="sumda-dialog sdl-outgoing-workflow-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="urmin-arsip-berkas-title"
      >
        <div className="sumda-dialog-head">
          <div className="sumda-dialog-emblem">
            <Icon name="archive" size={22} />
          </div>
          <div>
            <span className="sumda-eyebrow">BERKAS ARSIP DISPOSISI</span>
            <h2 id="urmin-arsip-berkas-title">{arsipRecord.title}</h2>
            <p>{arsipRecord.fields.letterNumber || arsipRecord.code}</p>
          </div>
          <button type="button" className="sumda-dialog-close" onClick={() => setArsipRecord(null)} aria-label="Tutup">
            <Icon name="close" size={20} />
          </button>
        </div>
        <div className="sdl-outgoing-workflow-content">
          <BerkasArsipDisposisi
            incomingId={arsipRecord.fields.incomingId || ''}
            dispositionId={arsipRecord.fields.dispositionId || ''}
            onPreview={(f) => void showLinked(f)}
          />
          <div className="urmin-berkas-foot">
            <span>Berkas ditampilkan dari sumber aslinya, dengan hak akses masing-masing.</span>
            <button
              type="button"
              className="sumda-button"
              onClick={() => {
                const id = arsipRecord.workRecordId
                setArsipRecord(null)
                openFiles(id)
              }}
            >
              Buka Berkas Kerja Arsip
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
