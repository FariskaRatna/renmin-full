import { useState, useEffect } from 'react'
import type { LinkedFile, LinkedGroup } from './tipe'
import { getJSON } from './api'
import { Icon } from './Ikon'

export function BerkasArsipDisposisi({
  incomingId,
  dispositionId,
  onPreview,
}: {
  incomingId: string
  dispositionId: string
  onPreview: (file: LinkedFile) => void
}) {
  const [groups, setGroups] = useState<LinkedGroup[]>([
    { title: 'Lampiran Surat Masuk', state: 'loading', files: [] },
    { title: 'Bukti Tindak Lanjut', state: 'loading', files: [] },
    { title: 'Lampiran Arahan', state: 'loading', files: [] },
  ])
  useEffect(() => {
    let alive = true
    const set = (i: number, g: Omit<LinkedGroup, 'title'>) => {
      if (alive) setGroups((prev) => prev.map((x, j) => (j === i ? { ...x, ...g } : x)))
    }
    const letter = `/api/v1/urmin/surat-masuk/${encodeURIComponent(incomingId)}`
    if (incomingId)
      getJSON<{ items: { id: string; filename: string; mime: string; size: number }[] }>(`${letter}/attachments`)
        .then((d) =>
          set(0, {
            state: 'ready',
            files: (d.items || []).map((f) => ({
              key: `sm-${f.id}`,
              name: f.filename,
              mime: f.mime,
              size: f.size,
              url: `${letter}/attachments/${encodeURIComponent(f.id)}/download`,
            })),
          }),
        )
        .catch(() => set(0, { state: 'denied', files: [] }))
    else set(0, { state: 'ready', files: [] })
    const task = `/api/v1/urmin/dispositions/${encodeURIComponent(dispositionId)}`
    if (dispositionId)
      getJSON<{ items: { id: string; filename: string; mimeType: string; sizeBytes: number }[] }>(`${task}/attachments`)
        .then((d) =>
          set(1, {
            state: 'ready',
            files: (d.items || []).map((f) => ({
              key: `bt-${f.id}`,
              name: f.filename,
              mime: f.mimeType,
              size: f.sizeBytes,
              url: `${task}/attachments/${encodeURIComponent(f.id)}/download`,
            })),
          }),
        )
        .catch(() => set(1, { state: 'denied', files: [] }))
    else set(1, { state: 'ready', files: [] })
    void (async () => {
      if (!incomingId) {
        set(2, { state: 'ready', files: [] })
        return
      }
      const base = '/api/v1/leadership/directives'
      const lists = await Promise.allSettled([
        getJSON<{ items: { id: string; incomingId?: string }[] }>(`${base}/inbox`),
        getJSON<{ items: { id: string; incomingId?: string }[] }>(`${base}/sent`),
      ])
      const ids = [
        ...new Set(
          lists
            .flatMap((r) => (r.status === 'fulfilled' ? r.value.items || [] : []))
            .filter((d) => d.incomingId === incomingId)
            .map((d) => d.id),
        ),
      ]
      const files = await Promise.allSettled(
        ids.map((id) =>
          getJSON<{ items: { id: string; name: string; mime: string; size: number }[] }>(
            `${base}/${encodeURIComponent(id)}/attachments`,
          ),
        ),
      )
      set(2, {
        state: 'ready',
        files: files
          .flatMap((r) => (r.status === 'fulfilled' ? r.value.items || [] : []))
          .map((f) => ({
            key: `ar-${f.id}`,
            name: f.name,
            mime: f.mime,
            size: f.size,
            url: `${base}/attachments/${encodeURIComponent(f.id)}/download`,
          })),
      })
    })().catch(() => set(2, { state: 'denied', files: [] }))
    return () => {
      alive = false
    }
  }, [incomingId, dispositionId])
  return (
    <div className="urmin-berkas-panel">
      {groups.map((g) => (
        <div className="urmin-file-section" key={g.title}>
          <strong>
            {g.title}
            {g.state === 'ready' ? ` (${g.files.length})` : ''}
          </strong>
          {g.state === 'loading' ? (
            <p className="urmin-file-hint">Memuat…</p>
          ) : g.state === 'denied' ? (
            <p className="urmin-file-hint">Tidak dapat diakses dengan hak akses akun ini.</p>
          ) : g.files.length === 0 ? (
            <p className="urmin-file-hint">Tidak ada berkas.</p>
          ) : (
            <div className="urmin-file-grid">
              {g.files.map((file) => (
                <div className="urmin-file-card" key={file.key}>
                  <div className="urmin-file-thumb">
                    <Icon name={file.mime === 'application/pdf' ? 'file' : 'image'} size={26} />
                    <span>{file.mime === 'application/pdf' ? 'PDF' : 'FOTO'}</span>
                  </div>
                  <div className="urmin-file-name" title={file.name}>
                    {file.name}
                  </div>
                  <small>{(file.size / 1024).toFixed(0)} KB</small>
                  <div className="urmin-file-actions">
                    <button type="button" onClick={() => onPreview(file)}>
                      <Icon name="eye" size={15} /> Lihat
                    </button>
                    <a href={file.url} download={file.name}>
                      Unduh
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
