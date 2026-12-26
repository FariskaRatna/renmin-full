import { useState, useRef, useEffect, useCallback } from 'react'
import { showToast, confirmDialog } from '../../umum/UIFeedback'
import type { StoredFile } from './tipe'
import { call, workURL, uploadAttachment } from './api'
import { validFileName } from './format'
import { MAX_FILE_SIZE, ACCEPTED } from './skema'
import { Icon } from './Ikon'

export function BerkasSuratKeluar({
  workRecordId,
  onPreview,
  mode = 'pendukung',
  editable = true,
  onFiles,
}: {
  workRecordId: string
  onPreview: (file: StoredFile) => void
  mode?: 'pendukung' | 'naskah'
  editable?: boolean
  onFiles?: (files: StoredFile[]) => void
}) {
  const naskah = mode === 'naskah'
  const [files, setFiles] = useState<StoredFile[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [issue, setIssue] = useState('')
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const refresh = useCallback(async () => {
    const result = await call<{ files: StoredFile[] }>(`${workURL}${encodeURIComponent(workRecordId)}`)
    const mine = result.files.filter((f) => (naskah ? f.purpose !== 'pendukung' : f.purpose === 'pendukung'))
    if (alive.current) {
      setFiles(mine)
      onFiles?.(mine)
    }
  }, [workRecordId, naskah])
  useEffect(() => {
    setFiles(null)
    setIssue('')
    refresh().catch((e) => {
      if (alive.current) {
        setFiles([])
        setIssue(e instanceof Error ? e.message : 'Berkas tidak bisa dimuat')
      }
    })
  }, [refresh])
  async function add(list: FileList | null) {
    if (!list || busy) return
    setIssue('')
    const room = 10 - (files?.length ?? 0)
    const problems: string[] = []
    const ok = Array.from(list).filter((f) => {
      if (!validFileName(f.name) || !['application/pdf', 'image/jpeg', 'image/png', ''].includes(f.type)) {
        problems.push(`Format tidak didukung: ${f.name}.`)
        return false
      }
      if (f.size === 0 || f.size > MAX_FILE_SIZE) {
        problems.push(`${f.name}: ukuran harus 1 byte–5 MiB.`)
        return false
      }
      return true
    })
    if (ok.length > room) {
      problems.push(`Maksimal 10 berkas per surat; ${ok.length - room} berkas tidak diunggah.`)
      ok.splice(room)
    }
    setBusy(true)
    let done = 0
    try {
      for (const f of ok) {
        setProgress(`Mengunggah ${done + 1} dari ${ok.length}: ${f.name}`)
        try {
          await uploadAttachment(workRecordId, f, naskah ? undefined : 'pendukung')
          done++
        } catch (e) {
          problems.push(`${f.name}: ${e instanceof Error ? e.message : 'gagal diunggah'}.`)
        }
      }
      await refresh()
      if (done)
        showToast(
          naskah
            ? `${done} berkas ditambahkan ke naskah surat.`
            : `${done} berkas ditambahkan dan tersimpan di Berkas Kerja.`,
          'success',
        )
    } catch (e) {
      problems.push(e instanceof Error ? e.message : 'Berkas tidak bisa dimuat ulang')
    } finally {
      if (alive.current) {
        setBusy(false)
        setProgress('')
        setIssue(problems.join(' '))
      }
    }
  }
  async function remove(file: StoredFile) {
    if (busy) return
    if (!(await confirmDialog(`Hapus berkas ${file.name}?`, { confirmLabel: 'Hapus', danger: true }))) return
    setBusy(true)
    setIssue('')
    try {
      await call(`${workURL}${encodeURIComponent(workRecordId)}/files/${encodeURIComponent(file.id)}`, 'DELETE', {})
      await refresh()
      showToast('Berkas dihapus.', 'success')
    } catch (e) {
      if (alive.current) setIssue(e instanceof Error ? e.message : 'Gagal menghapus berkas')
    } finally {
      if (alive.current) setBusy(false)
    }
  }
  return (
    <div className="urmin-berkas-panel">
      {editable && (
        <label
          className="urmin-upload-zone"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            void add(e.dataTransfer.files)
          }}
        >
          <Icon name="upload" size={24} />
          <strong>
            {busy ? 'Mengunggah…' : naskah ? 'Tambah PDF naskah surat atau lampiran' : 'Tambah berkas PDF atau foto'}
          </strong>
          <span>Seret file ke sini atau klik · PDF, JPG, PNG · maks. 5 MiB · 10 berkas per surat</span>
          <input
            type="file"
            multiple
            accept={ACCEPTED}
            disabled={busy || (files?.length ?? 0) >= 10}
            onChange={(e) => {
              void add(e.target.files)
              e.currentTarget.value = ''
            }}
            aria-label="Pilih berkas surat keluar"
          />
        </label>
      )}
      {progress && (
        <p className="urmin-file-progress" role="status">
          {progress}
        </p>
      )}
      {issue && (
        <p className="urmin-upload-error" role="alert">
          {issue}
        </p>
      )}
      {files === null ? (
        <p className="urmin-file-hint">Memuat berkas…</p>
      ) : files.length === 0 ? (
        <p className="urmin-file-hint">
          {naskah
            ? 'Belum ada naskah surat. Unggah minimal satu PDF agar surat bisa diajukan.'
            : 'Belum ada berkas pendukung.'}
        </p>
      ) : (
        <div className="urmin-file-section">
          <strong>
            {naskah ? 'Naskah surat & lampiran' : 'Berkas pendukung'} ({files.length})
          </strong>
          <div className="urmin-file-grid">
            {files.map((file) => (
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
                  <button type="button" disabled={busy} onClick={() => onPreview(file)}>
                    <Icon name="eye" size={15} /> Lihat
                  </button>
                  <a
                    href={`${workURL}${encodeURIComponent(workRecordId)}/files/${encodeURIComponent(file.id)}`}
                    download={file.name}
                  >
                    Unduh
                  </a>
                  {editable && (
                    <button type="button" disabled={busy} onClick={() => void remove(file)}>
                      Hapus
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
