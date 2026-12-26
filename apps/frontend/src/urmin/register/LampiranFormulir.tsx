import type { QueuedFile, StoredFile, Entry } from './tipe'
import { Icon } from './Ikon'
import { ACCEPTED } from './skema'
import { workURL } from './api'

export function LampiranFormulir({
  busy,
  stageFiles,
  queued,
  savedFiles,
  filesLoading,
  showSaved,
  selected,
  deleteSaved,
  showStaged,
  unstage,
  inlineError,
  progress,
}: {
  busy: boolean
  stageFiles: (files: FileList | null) => void
  queued: QueuedFile[]
  savedFiles: StoredFile[]
  filesLoading: boolean
  showSaved: (file: StoredFile, recordID: string) => Promise<void>
  selected: Entry | null
  deleteSaved: (file: StoredFile, recordID: string) => Promise<void>
  showStaged: (file: QueuedFile) => void
  unstage: (id: string) => void
  inlineError: string
  progress: string
}) {
  return (
    <div className="sumda-form-block urmin-attachment-block">
      <div className="sumda-form-section">
        <span className="sumda-form-step">04</span>
        <div>
          <h3>File Surat & Lampiran</h3>
          <p>Upload PDF atau foto langsung saat membuat surat. Maksimal 5 MiB per file dan 10 lampiran aktif.</p>
        </div>
      </div>
      <label
        className="urmin-upload-zone"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          if (!busy) stageFiles(e.dataTransfer.files)
        }}
      >
        <Icon name="upload" size={24} />
        <strong>Pilih file PDF atau gambar</strong>
        <span>PDF · JPG · JPEG · PNG · bisa pilih beberapa file sekaligus</span>
        <input
          type="file"
          multiple
          accept={ACCEPTED}
          disabled={busy || queued.length + savedFiles.length >= 10}
          onChange={(e) => {
            stageFiles(e.target.files)
            e.currentTarget.value = ''
          }}
          aria-label="Pilih file surat dan lampiran"
        />
      </label>
      {filesLoading && <p className="urmin-file-hint">Memuat lampiran tersimpan...</p>}
      {savedFiles.length > 0 && (
        <div className="urmin-file-section">
          <strong>Lampiran tersimpan ({savedFiles.length})</strong>
          <div className="urmin-file-grid">
            {savedFiles.map((file) => (
              <div className="urmin-file-card" key={file.id}>
                <div className="urmin-file-thumb">
                  <Icon name={file.mediaType === 'application/pdf' ? 'file' : 'image'} size={26} />
                  <span>{file.mediaType === 'application/pdf' ? 'PDF' : 'FOTO'}</span>
                </div>
                <div className="urmin-file-name" title={file.name}>
                  {file.name}
                </div>
                <small>{(file.size / 1024).toFixed(0)} KB</small>
                <div className="urmin-file-actions">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void showSaved(file, selected?.workRecordId || '')}
                  >
                    <Icon name="eye" size={15} /> Preview
                  </button>
                  <a
                    href={`${workURL}${encodeURIComponent(selected?.workRecordId || '')}/files/${encodeURIComponent(file.id)}`}
                    download={file.name}
                  >
                    Unduh
                  </a>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Hapus ${file.name}`}
                    onClick={() => void deleteSaved(file, selected?.workRecordId || '')}
                  >
                    <Icon name="trash" size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {queued.length > 0 && (
        <div className="urmin-file-section">
          <strong>Siap diunggah saat Simpan ({queued.length})</strong>
          <div className="urmin-file-grid">
            {queued.map((item) => (
              <div className="urmin-file-card" key={item.id}>
                <div className="urmin-file-thumb">
                  {item.file.type.startsWith('image/') ? (
                    <img src={item.url} alt={`Pratinjau ${item.file.name}`} />
                  ) : (
                    <>
                      <Icon name="file" size={26} />
                      <span>PDF</span>
                    </>
                  )}
                </div>
                <div className="urmin-file-name" title={item.file.name}>
                  {item.file.name}
                </div>
                <small>{(item.file.size / 1024).toFixed(0)} KB · belum disimpan</small>
                <div className="urmin-file-actions">
                  <button type="button" disabled={busy} onClick={() => showStaged(item)}>
                    <Icon name="eye" size={15} /> Preview
                  </button>
                  <button type="button" disabled={busy} onClick={() => unstage(item.id)}>
                    <Icon name="trash" size={15} /> Hapus
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {!queued.length && !savedFiles.length && (
        <p className="urmin-file-hint">Belum ada lampiran. File dapat ditambahkan sekarang atau saat mengedit surat.</p>
      )}
      {inlineError && (
        <p className="urmin-upload-error" role="alert">
          {inlineError}
        </p>
      )}
      {progress && (
        <p className="urmin-file-progress" role="status">
          {progress}
        </p>
      )}
    </div>
  )
}
