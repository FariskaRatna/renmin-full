import type { Dispatch, SetStateAction } from 'react'
import type { Kind, DefinisiRegister, Entry } from './tipe'
import { nomorUrut, readableDate, outgoingStatus, kodeArsipTampil, initials } from './format'
import { workflowTone, workflowLabel, workflowListLabel } from './skema'
import { Icon } from './Ikon'

export function TabelRegister({
  kind,
  kabagOutgoing,
  def,
  pagedRows,
  selected,
  workflowRecord,
  openWorkflow,
  detail,
  edit,
  setBerkasRecord,
  setArsipRecord,
  openFiles,
  remove,
  busy,
}: {
  kind: Kind
  kabagOutgoing: boolean
  def: DefinisiRegister
  pagedRows: Entry[]
  selected: Entry | null
  workflowRecord: Entry | null
  openWorkflow: (p: Entry) => Promise<void>
  detail: (p: Entry) => string
  edit: (p: Entry) => void
  setBerkasRecord: Dispatch<SetStateAction<Entry | null>>
  setArsipRecord: Dispatch<SetStateAction<Entry | null>>
  openFiles: (id: string) => void
  remove: (p: Entry) => Promise<void>
  busy: boolean
}) {
  return (
    <div className="sumda-table-scroll">
      <table className="sumda-table">
        <thead>
          {kind === 'surat_keluar' ? (
            <tr>
              <th>Register / Nomor Surat</th>
              <th>Perihal</th>
              <th>Kepada</th>
              <th>Tanggal Surat</th>
              <th>Status Surat</th>
              {!kabagOutgoing && <th className="sumda-actions-title">Aksi</th>}
            </tr>
          ) : (
            <tr>
              {kind !== 'agenda' && <th>{def.code}</th>}
              <th>Judul / Keterangan</th>
              <th>Informasi</th>
              {kind !== 'agenda' && <th>Klasifikasi</th>}
              <th>Tanggal input</th>
              <th className="sumda-actions-title">Aksi</th>
            </tr>
          )}
        </thead>
        <tbody>
          {pagedRows.map((p) => (
            <tr
              key={p.id}
              className={
                [
                  selected?.id === p.id ? 'sdl-urmin-focus-row' : '',
                  kind === 'surat_keluar' || p.kind === 'surat_keluar' ? 'sdl-outgoing-row' : '',
                  kind === 'surat_keluar' && workflowRecord?.id === p.id ? 'is-open' : '',
                ]
                  .filter(Boolean)
                  .join(' ') || undefined
              }
              {...(kind === 'surat_keluar' || p.kind === 'surat_keluar'
                ? {
                    tabIndex: 0,
                    role: 'button',
                    'aria-label': `Buka detail ${p.title}`,
                    onClick: () => void openWorkflow(p),
                    onKeyDown: (e: {
                      key: string
                      target: EventTarget
                      currentTarget: EventTarget
                      preventDefault: () => void
                    }) => {
                      if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
                        e.preventDefault()
                        void openWorkflow(p)
                      }
                    },
                  }
                : {})}
            >
              {kind === 'surat_keluar' ? (
                <>
                  <td>
                    <div className="sdl-outgoing-nomor">
                      <span className="sumda-code">{nomorUrut(p.fields.nomorSurat) || p.code}</span>
                      <small className="sdl-outgoing-secondary">
                        {p.fields.nomorSurat || 'Nomor surat belum diisi'}
                      </small>
                    </div>
                  </td>
                  <td>
                    <strong className="sdl-outgoing-title">{p.title}</strong>
                    {p.classification === 'penting' && <small className="sdl-outgoing-important">Penting</small>}
                  </td>
                  <td>{p.fields.tujuan || '–'}</td>
                  <td className="sumda-secondary-cell">
                    {p.fields.tanggalSurat ? readableDate(`${p.fields.tanggalSurat}T12:00:00`) : '–'}
                  </td>
                  <td>
                    <div className="sm-status">
                      <span
                        className={`sm-badge tone-${workflowTone[outgoingStatus(p)] || 'neutral'}`}
                        title={workflowLabel[outgoingStatus(p)] || 'Draft'}
                      >
                        {workflowListLabel[outgoingStatus(p)] || 'Draft'}
                      </span>
                    </div>
                  </td>
                </>
              ) : (
                <>
                  {kind !== 'agenda' && (
                    <td>
                      {kind === 'arsip' ? (
                        <span className="sumda-code sdl-arsip-code" title={p.code}>
                          {kodeArsipTampil(p)}
                        </span>
                      ) : (
                        <span className="sumda-code">{p.code}</span>
                      )}
                    </td>
                  )}
                  <td>
                    <div className="sumda-person-cell">
                      <span className="sumda-avatar" aria-hidden="true">
                        {initials(p.title)}
                      </span>
                      <div>
                        <strong>{p.title}</strong>
                        {kind === 'arsip' && (
                          <small
                            className={`sdl-arsip-source${p.kind === 'surat_keluar' ? ' is-surat-keluar' : p.fields.sumber === 'disposisi' ? ' is-disposisi' : ''}`}
                          >
                            {p.kind === 'surat_keluar'
                              ? 'Dari Surat Keluar'
                              : p.fields.sumber === 'disposisi'
                                ? 'Dari Disposisi'
                                : 'Input Manual'}
                          </small>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="sumda-secondary-cell">
                    {p.kind === 'surat_keluar'
                      ? p.fields.tujuan
                        ? `Kepada ${p.fields.tujuan}`
                        : 'Surat keluar disetujui'
                      : detail(p) || '–'}
                  </td>
                  {kind !== 'agenda' && (
                    <td>
                      <span className={`sumda-classification ${p.classification === 'penting' ? 'is-important' : ''}`}>
                        {p.classification === 'penting' ? 'Penting' : 'Biasa'}
                      </span>
                    </td>
                  )}
                  <td
                    className="sumda-secondary-cell"
                    title={p.archivedAt ? 'Masuk arsip 7 hari setelah disetujui' : undefined}
                  >
                    {readableDate(p.archivedAt || p.createdAt)}
                  </td>
                </>
              )}
              {!kabagOutgoing && (
                <td onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                  <div className="sumda-actions">
                    {kind === 'arsip' && p.kind === 'surat_keluar' ? (
                      <button
                        type="button"
                        className="sumda-action"
                        title="Buka detail surat keluar"
                        onClick={() => void openWorkflow(p)}
                      >
                        <Icon name="eye" size={16} /> <span>Detail</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="sumda-action"
                          title="Edit data"
                          onClick={() => edit(p)}
                          disabled={kind === 'surat_keluar' && !['draft', 'rejected'].includes(outgoingStatus(p))}
                        >
                          <Icon name="edit" size={16} /> <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          className="sumda-action sumda-action-attachment"
                          title={
                            kind === 'surat_keluar' ? 'Lihat dan tambah berkas surat' : 'Buka lampiran dan disposisi'
                          }
                          onClick={() =>
                            kind === 'surat_keluar'
                              ? setBerkasRecord(p)
                              : kind === 'arsip' && p.fields.sumber === 'disposisi'
                                ? setArsipRecord(p)
                                : openFiles(p.workRecordId)
                          }
                        >
                          <Icon name="attachment" size={16} />{' '}
                          <span>{kind === 'surat_keluar' ? 'Berkas' : 'File & Disposisi'}</span>
                        </button>
                        <button
                          type="button"
                          className="sumda-action sumda-action-danger"
                          title="Arsipkan data"
                          onClick={() => remove(p)}
                          disabled={
                            busy || (kind === 'surat_keluar' && !['draft', 'rejected'].includes(outgoingStatus(p)))
                          }
                        >
                          <Icon name="archive" size={16} />
                          <span className="sumda-sr-only">Arsipkan</span>
                        </button>
                      </>
                    )}
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
