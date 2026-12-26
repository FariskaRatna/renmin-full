import type { Dispatch, SetStateAction } from 'react'
import type { Entry, StoredFile } from './tipe'
import { Icon } from './Ikon'
import { BerkasSuratKeluar } from './BerkasSuratKeluar'

export function DialogBerkasSurat({
  setBerkasRecord,
  berkasRecord,
  showSaved,
  openFiles,
}: {
  setBerkasRecord: Dispatch<SetStateAction<Entry | null>>
  berkasRecord: Entry
  showSaved: (file: StoredFile, recordID: string) => Promise<void>
  openFiles: (id: string) => void
}) {
  return (
    <div
      className="sumda-dialog-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setBerkasRecord(null)
      }}
    >
      <section
        className="sumda-dialog sdl-outgoing-workflow-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="urmin-berkas-title"
      >
        <div className="sumda-dialog-head">
          <div className="sumda-dialog-emblem">
            <Icon name="attachment" size={22} />
          </div>
          <div>
            <span className="sumda-eyebrow">BERKAS SURAT KELUAR</span>
            <h2 id="urmin-berkas-title">{berkasRecord.title}</h2>
            <p>{berkasRecord.fields.nomorSurat || berkasRecord.code}</p>
          </div>
          <button type="button" className="sumda-dialog-close" onClick={() => setBerkasRecord(null)} aria-label="Tutup">
            <Icon name="close" size={20} />
          </button>
        </div>
        <div className="sdl-outgoing-workflow-content">
          <BerkasSuratKeluar
            workRecordId={berkasRecord.workRecordId}
            onPreview={(f) => void showSaved(f, berkasRecord.workRecordId)}
          />
          <div className="urmin-berkas-foot">
            <span>
              Berkas pendukung tersimpan otomatis di Berkas Kerja surat ini dan tidak memengaruhi persetujuan surat.
            </span>
            <button
              type="button"
              className="sumda-button"
              onClick={() => {
                const id = berkasRecord.workRecordId
                setBerkasRecord(null)
                openFiles(id)
              }}
            >
              Buka di Berkas Kerja
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
