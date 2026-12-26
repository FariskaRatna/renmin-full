import type { Dispatch, SetStateAction, RefObject, DragEvent, ChangeEvent } from 'react'
import type { Details, FileItem } from './tipe'
import { MAX_FILES } from './konstanta'
import { dateLabel } from './format'

export function TabLampiran({
  current,
  dragging,
  busy,
  setDragging,
  uploadFiles,
  fileInput,
  uploadProgress,
  previewBusy,
  openPreview,
  download,
  deleteFile,
}: {
  current: Details
  dragging: boolean
  busy: boolean
  setDragging: Dispatch<SetStateAction<boolean>>
  uploadFiles: (selected: FileList | File[]) => Promise<void>
  fileInput: RefObject<HTMLInputElement | null>
  uploadProgress: string
  previewBusy: boolean
  openPreview: (file: FileItem) => Promise<void>
  download: (file: FileItem) => Promise<void>
  deleteFile: (fileID: string) => Promise<void>
}) {
  return (
    <div className="sdl-work-details__section">
      <div className="sdl-work-section-head">
        <h3>
          Foto & Dokumen ({current.files.filter((f) => f.purpose !== 'pendukung').length}/{MAX_FILES})
          {current.files.filter((f) => f.purpose === 'pendukung').length > 0 &&
            ` · ${current.files.filter((f) => f.purpose === 'pendukung').length} pendukung`}
        </h3>
        <span>PDF, JPG, PNG · Maksimal 5 MiB per lampiran</span>
      </div>
      <div
        className={`sdl-work-r5f4__drop ${dragging ? 'is-dragging' : ''}`}
        onDragOver={(e: DragEvent<HTMLDivElement>) => {
          e.preventDefault()
          if (!busy) setDragging(true)
        }}
        onDragLeave={(e: DragEvent<HTMLDivElement>) => {
          if (e.target === e.currentTarget) setDragging(false)
        }}
        onDrop={(e: DragEvent<HTMLDivElement>) => {
          e.preventDefault()
          setDragging(false)
          if (!busy) void uploadFiles(e.dataTransfer.files)
        }}
      >
        <div>
          <strong>Tarik berkas ke sini</strong>
          <small>
            atau pilih hingga {MAX_FILES - current.files.filter((f) => f.purpose !== 'pendukung').length} lampiran
            tambahan
          </small>
        </div>
        <button
          className="btn"
          type="button"
          disabled={busy || current.files.filter((f) => f.purpose !== 'pendukung').length >= MAX_FILES}
          onClick={() => fileInput.current?.click()}
        >
          Pilih Berkas
        </button>
        <input
          ref={fileInput}
          className="sdl-sr-only"
          type="file"
          multiple
          accept=".pdf,.jpg,.jpeg,.png"
          aria-label="Pilih lampiran PDF atau foto"
          disabled={busy}
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            const files = e.target.files
            if (files) void uploadFiles(files)
            e.target.value = ''
          }}
        />
      </div>
      {uploadProgress && (
        <p className="sdl-work-r5f4__progress" role="status">
          {uploadProgress}
        </p>
      )}
      {current.files.length === 0 ? (
        <p className="sdl-work-muted">Belum ada lampiran pada berkas ini.</p>
      ) : (
        <div className="sdl-work-files">
          {current.files.map((file) => (
            <article key={file.id} className="sdl-work-file sdl-work-r5f4__file">
              <div className="sdl-work-r5f4__file-icon" aria-hidden="true">
                {file.mediaType === 'application/pdf' ? 'PDF' : 'FOTO'}
              </div>
              {file.purpose === 'pendukung' && (
                <span
                  className="sdl-work-r5h5__tag"
                  title="Berkas pendukung surat keluar. Tidak ikut ditinjau dalam persetujuan surat."
                >
                  Pendukung
                </span>
              )}
              <strong title={file.name}>{file.name}</strong>
              <small>
                {(file.size / 1024).toLocaleString('id-ID', { maximumFractionDigits: 0 })} KB ·{' '}
                {dateLabel(file.createdAt)}
              </small>
              <div className="sdl-work-r5f4__file-actions">
                <button
                  className="btn"
                  type="button"
                  disabled={busy || previewBusy}
                  onClick={() => void openPreview(file)}
                >
                  Preview
                </button>
                <button className="btn" type="button" disabled={busy} onClick={() => void download(file)}>
                  Unduh
                </button>
                <button className="btn" type="button" disabled={busy} onClick={() => void deleteFile(file.id)}>
                  Hapus
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
