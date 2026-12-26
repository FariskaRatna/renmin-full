import type { FormEvent, Dispatch, SetStateAction } from 'react'
import type { DraftStatus, SendForm, Section, Attachment } from './tipe'
import { IsiArahan } from './IsiArahan'
import { PengaturanArahan } from './PengaturanArahan'

export function FormArahan({
  draftStatus,
  statusText,
  send,
  form,
  sectionList,
  sectionDetail,
  blockReason,
  sectionLabel,
  draftReady,
  busy,
  toggleSection,
  changeForm,
  flushDraft,
  draftFiles,
  showFile,
  uploadBusy,
  removeFile,
  uploadPercent,
  uploadFile,
  savedAt,
  recipientCount,
  loadDraft,
  hasContent,
  setDeleteConfirm,
}: {
  draftStatus: DraftStatus
  statusText: Record<DraftStatus, string>
  send: (e: FormEvent) => Promise<void>
  form: SendForm
  sectionList: Section[]
  sectionDetail: (s: Section) => string
  blockReason: (s: Section) => string
  sectionLabel: Record<string, string>
  draftReady: boolean
  busy: boolean
  toggleSection: (key: string) => void
  changeForm: (patch: Partial<SendForm>) => void
  flushDraft: (force?: boolean) => Promise<boolean>
  draftFiles: Attachment[]
  showFile: (file: Attachment) => Promise<void>
  uploadBusy: boolean
  removeFile: (id: string) => Promise<void>
  uploadPercent: number | null
  uploadFile: (file: File) => Promise<void>
  savedAt: string | null
  recipientCount: number
  loadDraft: () => Promise<void>
  hasContent: boolean
  setDeleteConfirm: Dispatch<SetStateAction<boolean>>
}) {
  return (
    <section className="sdl-arahan__editor" aria-label="Tulis arahan baru">
      <div className="sdl-arahan__editor-heading">
        <div>
          <span className="sdl-arahan__eyebrow">KIRIM ARAHAN</span>
          <h2>Tulis instruksi baru</h2>
          <p>Tunjuk bagiannya; sistem yang menentukan pejabatnya.</p>
        </div>
        <span className={`sdl-arahan__save-indicator ${draftStatus}`}>
          <span className="sdl-arahan__status-dot" />
          {statusText[draftStatus]}
        </span>
      </div>
      <form onSubmit={(e: FormEvent) => void send(e)} className="sdl-arahan__editor-grid">
        <IsiArahan
          form={form}
          sectionList={sectionList}
          sectionDetail={sectionDetail}
          blockReason={blockReason}
          sectionLabel={sectionLabel}
          draftReady={draftReady}
          busy={busy}
          toggleSection={toggleSection}
          changeForm={changeForm}
          flushDraft={flushDraft}
          draftFiles={draftFiles}
          showFile={showFile}
          uploadBusy={uploadBusy}
          removeFile={removeFile}
          uploadPercent={uploadPercent}
          uploadFile={uploadFile}
          savedAt={savedAt}
          draftStatus={draftStatus}
          statusText={statusText}
        />
        <PengaturanArahan
          draftReady={draftReady}
          busy={busy}
          form={form}
          changeForm={changeForm}
          recipientCount={recipientCount}
          sectionLabel={sectionLabel}
          uploadBusy={uploadBusy}
          draftStatus={draftStatus}
          loadDraft={loadDraft}
          flushDraft={flushDraft}
          hasContent={hasContent}
          setDeleteConfirm={setDeleteConfirm}
        />
      </form>
    </section>
  )
}
