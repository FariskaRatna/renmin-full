import type { NaskahTtd, NaskahFile, Entry } from './tipe'
import { readableDate } from './format'
import { Icon } from './Ikon'
import { url } from './api'

export function NaskahBertandaTangan({
  signedFiles,
  showSigned,
  workflowRecord,
}: {
  signedFiles: NaskahTtd[]
  showSigned: (recordID: string, file: NaskahFile) => Promise<void>
  workflowRecord: Entry
}) {
  return (
    <div className="sdl-signed-block">
      <h3 className="sdl-outgoing-workflow-subtitle">Naskah Bertanda Tangan</h3>
      <p className="urmin-file-hint">
        Ditandatangani {signedFiles[0].signer} · {readableDate(signedFiles[0].signedAt)}
      </p>
      <div className="urmin-file-grid">
        {signedFiles.map((f) => (
          <div className="urmin-file-card" key={f.id}>
            <div className="urmin-file-thumb">
              <Icon name="file" size={26} />
              <span>PDF</span>
            </div>
            <div className="urmin-file-name" title={f.name}>
              {f.name}
            </div>
            <small>
              {f.marks} tanda tangan · {(f.size / 1024).toFixed(0)} KB
            </small>
            <div className="urmin-file-actions">
              <button type="button" onClick={() => void showSigned(workflowRecord.id, f)}>
                <Icon name="eye" size={15} /> Lihat
              </button>
              <a
                href={`${url}${encodeURIComponent(workflowRecord.id)}/signed-files/${encodeURIComponent(f.id)}`}
                download={f.name}
              >
                Unduh
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
