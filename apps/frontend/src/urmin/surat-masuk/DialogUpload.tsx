import type { FormEvent, Dispatch, SetStateAction, DragEvent } from 'react'
import { LampiranFileCard } from '../../umum/LampiranFileCard'
import type { Item, FileSummary } from './tipe'

export function DialogUpload({
  closeUpload,
  uploadBusy,
  upload,
  uploadTarget,
  setUploadTarget,
  setFileQueue,
  setUploadProgress,
  setUploadError,
  uploadOptions,
  limited,
  uploadDoc,
  uploadChecking,
  uploadAccess,
  enqueue,
  fileQueue,
  setPreviewFile,
  previewFile,
  uploadReason,
  setUploadReason,
  uploadProgress,
  uploadError,
}: {
  closeUpload: () => void
  uploadBusy: boolean
  upload: (e: FormEvent<HTMLFormElement>) => Promise<void>
  uploadTarget: string
  setUploadTarget: Dispatch<SetStateAction<string>>
  setFileQueue: Dispatch<SetStateAction<File[]>>
  setUploadProgress: Dispatch<SetStateAction<number>>
  setUploadError: Dispatch<SetStateAction<string>>
  uploadOptions: Item[]
  limited: boolean
  uploadDoc: Item | undefined
  uploadChecking: boolean
  uploadAccess: FileSummary | null
  enqueue: (files: FileList | File[]) => void
  fileQueue: File[]
  setPreviewFile: Dispatch<SetStateAction<File | null>>
  previewFile: File | null
  uploadReason: string
  setUploadReason: Dispatch<SetStateAction<string>>
  uploadProgress: number
  uploadError: string
}) {
  return (
    <div
      className="sdl-sm-r5f6__backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeUpload()
      }}
    >
      <section
        className="sdl-sm-r5f6__dialog sdl-sm-r5f6__dialog--upload"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sdl-sm-upload-title"
      >
        <header className="sdl-sm-r5f6__modal-head">
          <div>
            <span className="eyebrow">LAMPIRAN SURAT MASUK</span>
            <h2 id="sdl-sm-upload-title">Upload Lampiran</h2>
            <p>Tambahkan dokumen PDF, JPG, atau PNG ke surat yang sudah terdaftar.</p>
          </div>
          <button
            type="button"
            className="sdl-sm-r5f6__close"
            aria-label="Tutup"
            disabled={uploadBusy}
            onClick={closeUpload}
          >
            ×
          </button>
        </header>
        <form onSubmit={upload}>
          <div className="sdl-sm-r5f6__upload-content">
            <label className="sdl-sm-r5f6__label">
              Pilih surat terdaftar
              <select
                className="rm-input"
                autoFocus
                value={uploadTarget}
                disabled={uploadBusy}
                onChange={(e) => {
                  setUploadTarget(e.target.value)
                  setFileQueue([])
                  setUploadProgress(0)
                  setUploadError('')
                }}
                required
              >
                <option value="">Pilih surat...</option>
                {uploadOptions.map((i) => (
                  <option key={i.id} value={i.id}>
                    SM-{new Date(i.createdAt).getFullYear()}-{i.agendaNo} · {i.letterNumber} · {i.subject.slice(0, 55)}
                  </option>
                ))}
              </select>
            </label>
            {uploadOptions.length === 0 && (
              <p className="sdl-sm-r5f6__hint">
                Belum ada surat terdaftar pada daftar ini. Register surat terlebih dahulu.
              </p>
            )}
            {limited && (
              <p className="sdl-sm-r5f6__hint">
                Pemilihan surat mengikuti hasil daftar (maksimal 200 surat). Gunakan pencarian pada halaman Surat Masuk
                untuk menemukan surat lainnya.
              </p>
            )}
            {uploadTarget && uploadDoc && (
              <div className="sdl-sm-r5f6__file-status">
                {uploadChecking
                  ? 'Memeriksa akses upload...'
                  : uploadAccess
                    ? `${uploadAccess.items.length} dari 10 lampiran sudah tersimpan.`
                    : 'Memeriksa surat...'}
              </div>
            )}
            {uploadAccess && !uploadAccess.canUpload && (
              <p className="sdl-sm-r5f6__warning">Akun ini tidak memiliki izin upload untuk surat yang dipilih.</p>
            )}
            {uploadAccess?.canUpload && uploadAccess.items.length < 10 && (
              <div
                className="sdl-sm-r5f6__drop"
                onDragOver={(e: DragEvent<HTMLDivElement>) => e.preventDefault()}
                onDrop={(e: DragEvent<HTMLDivElement>) => {
                  e.preventDefault()
                  if (!uploadBusy) enqueue(e.dataTransfer.files)
                }}
              >
                <span aria-hidden="true" className="sdl-sm-r5f6__drop-icon">
                  ↑
                </span>
                <strong>Pilih atau tarik file ke sini</strong>
                <span>PDF/JPG/PNG · maksimal 10 MB/file · maksimal 10 file/surat</span>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png"
                  aria-label="Pilih berkas lampiran"
                  disabled={uploadBusy}
                  onChange={(e) => {
                    if (e.target.files) enqueue(e.target.files)
                    e.target.value = ''
                  }}
                />
              </div>
            )}
            {fileQueue.length > 0 && (
              <div className="sdl-r5f16__cards">
                {fileQueue.map((f, i) => (
                  <LampiranFileCard
                    key={`${f.name}-${f.size}-${f.lastModified}`}
                    file={f}
                    busy={uploadBusy}
                    onPreview={() => setPreviewFile(f)}
                    onRemove={() => {
                      if (previewFile === f) setPreviewFile(null)
                      setFileQueue((prev) => prev.filter((_, j) => j !== i))
                    }}
                  />
                ))}
              </div>
            )}
            <label className="sdl-sm-r5f6__label">
              Keterangan upload
              <textarea
                className="rm-input"
                rows={2}
                required
                minLength={8}
                maxLength={500}
                value={uploadReason}
                disabled={uploadBusy}
                onChange={(e) => setUploadReason(e.target.value)}
                placeholder="Tuliskan alasan atau keterangan lampiran..."
              />
            </label>
            {uploadBusy && (
              <p className="sdl-sm-r5f6__file-status" aria-live="polite">
                Mengunggah {uploadProgress} dari {fileQueue.length} file...
              </p>
            )}
            {uploadError && (
              <p className="sdl-sm-r5f6__warning" role="alert">
                {uploadError}
              </p>
            )}
          </div>
          <footer className="sdl-sm-r5f6__actions">
            <button type="button" className="btn" disabled={uploadBusy} onClick={closeUpload}>
              Batal
            </button>
            <button
              type="submit"
              className="btn primary"
              disabled={
                uploadBusy ||
                uploadChecking ||
                !uploadTarget ||
                !uploadAccess?.canUpload ||
                fileQueue.length === 0 ||
                fileQueue.length + (uploadAccess?.items.length || 0) > 10 ||
                uploadReason.trim().length < 8
              }
            >
              {uploadBusy ? 'Mengunggah...' : `Upload ${fileQueue.length || ''} File`}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}
