import type { Dispatch, SetStateAction, RefObject, FormEvent } from 'react'
import type { Details, FileItem, Person, TaskItem } from './tipe'
import { dateLabel } from './format'
import { TabLampiran } from './TabLampiran'
import { TabTugas } from './TabTugas'
import { TabRiwayat } from './TabRiwayat'

export function DetailBerkas({
  current,
  busy,
  reloadDetail,
  editRecord,
  archive,
  closeDetail,
  detailTab,
  setDetailTab,
  dragging,
  setDragging,
  uploadFiles,
  fileInput,
  uploadProgress,
  previewBusy,
  openPreview,
  download,
  deleteFile,
  activeTasks,
  assign,
  recipient,
  setRecipient,
  people,
  dueDate,
  setDueDate,
  instruction,
  setInstruction,
  userID,
  demoAdmin,
  taskAction,
  replies,
  setReplies,
}: {
  current: Details
  busy: boolean
  reloadDetail: (id: string) => Promise<void>
  editRecord: () => void
  archive: () => Promise<void>
  closeDetail: () => void
  detailTab: 'files' | 'tasks' | 'history'
  setDetailTab: Dispatch<SetStateAction<'files' | 'tasks' | 'history'>>
  dragging: boolean
  setDragging: Dispatch<SetStateAction<boolean>>
  uploadFiles: (selected: FileList | File[]) => Promise<void>
  fileInput: RefObject<HTMLInputElement | null>
  uploadProgress: string
  previewBusy: boolean
  openPreview: (file: FileItem) => Promise<void>
  download: (file: FileItem) => Promise<void>
  deleteFile: (fileID: string) => Promise<void>
  activeTasks: number
  assign: (e: FormEvent<HTMLFormElement>) => Promise<void>
  recipient: string
  setRecipient: Dispatch<SetStateAction<string>>
  people: Person[]
  dueDate: string
  setDueDate: Dispatch<SetStateAction<string>>
  instruction: string
  setInstruction: Dispatch<SetStateAction<string>>
  userID: string
  demoAdmin: boolean
  taskAction: (task: TaskItem, action: 'receive' | 'complete' | 'cancel') => Promise<void>
  replies: Record<string, string>
  setReplies: Dispatch<SetStateAction<Record<string, string>>>
}) {
  return (
    <section className="panel sdl-work-details">
      <header className="sdl-work-details__header">
        <div>
          <span className="sdl-work-kicker">DETAIL BERKAS</span>
          <h2>{current.record.title}</h2>
          <p>
            {current.record.category} · {current.record.classification === 'penting' ? 'Penting' : 'Biasa'} ·{' '}
            {dateLabel(current.record.createdAt)}
          </p>
        </div>
        <div className="sdl-work-details__actions">
          <button type="button" className="btn" disabled={busy} onClick={() => void reloadDetail(current.record.id)}>
            Muat Ulang
          </button>
          <button type="button" className="btn" disabled={busy} onClick={editRecord}>
            Edit
          </button>
          <button type="button" className="btn" disabled={busy} onClick={() => void archive()}>
            Arsipkan
          </button>
          <button type="button" className="btn" disabled={busy} onClick={closeDetail}>
            Tutup
          </button>
        </div>
      </header>
      {current.record.description && <p className="sdl-work-description">{current.record.description}</p>}
      <nav className="sdl-r5f5-tabs sdl-r5f5-tabs--detail" aria-label="Bagian detail berkas">
        {(
          [
            { id: 'files', label: 'Lampiran' },
            { id: 'tasks', label: 'Tugas Internal' },
            { id: 'history', label: 'Riwayat' },
          ] as const
        ).map((tab) => (
          <button
            type="button"
            key={tab.id}
            className={`sdl-r5f5-tab ${detailTab === tab.id ? 'is-active' : ''}`}
            aria-current={detailTab === tab.id ? 'page' : undefined}
            onClick={() => setDetailTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>
      {detailTab === 'files' && (
        <TabLampiran
          current={current}
          dragging={dragging}
          busy={busy}
          setDragging={setDragging}
          uploadFiles={uploadFiles}
          fileInput={fileInput}
          uploadProgress={uploadProgress}
          previewBusy={previewBusy}
          openPreview={openPreview}
          download={download}
          deleteFile={deleteFile}
        />
      )}
      {detailTab === 'tasks' && (
        <TabTugas
          current={current}
          activeTasks={activeTasks}
          assign={assign}
          recipient={recipient}
          setRecipient={setRecipient}
          people={people}
          dueDate={dueDate}
          setDueDate={setDueDate}
          instruction={instruction}
          setInstruction={setInstruction}
          busy={busy}
          userID={userID}
          demoAdmin={demoAdmin}
          taskAction={taskAction}
          replies={replies}
          setReplies={setReplies}
        />
      )}
      {detailTab === 'history' && <TabRiwayat current={current} />}
    </section>
  )
}
