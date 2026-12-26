import type { SendForm, Section, Attachment, DraftStatus } from './tipe'
import { ChipPicker } from './ChipPicker'
import { sizeFmt, fmt } from './format'

export function IsiArahan({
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
  draftStatus,
  statusText,
}: {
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
  draftStatus: DraftStatus
  statusText: Record<DraftStatus, string>
}) {
  return (
    <div className="sdl-arahan__compose-card">
      <div className="sdl-arahan__receiver-head">
        <span>
          Kepada{' '}
          <b>
            {form.sections.length}/{sectionList.length || 11}
          </b>
        </span>
        <span className="sdl-arahan__small">Jabatan, seluruh bagian, atau Paur</span>
      </div>
      <ChipPicker
        ariaLabel="Bagian tujuan arahan"
        cap="TUJUAN ARAHAN"
        placeholder={form.sections.length ? 'Tambah tujuan…' : 'Ketik atau pilih Kasubbag, bagian, atau Paur…'}
        empty={sectionList.length === 0 ? 'Daftar tujuan belum dapat dimuat.' : 'Semua tujuan sudah dipilih.'}
        options={sectionList.map((s) => ({
          key: s.key,
          label: s.label,
          detail: sectionDetail(s),
          blocked: blockReason(s),
        }))}
        picked={form.sections}
        labelOf={(key) => sectionLabel[key] || key}
        disabled={!draftReady || busy}
        onToggle={toggleSection}
      />
      <div className="sdl-arahan__compose-body">
        <label className="sdl-arahan__sr-only" htmlFor="sdl-directive-title">
          Judul Arahan
        </label>
        <input
          id="sdl-directive-title"
          className="sdl-arahan__title-input"
          required
          minLength={3}
          maxLength={160}
          value={form.title}
          onChange={(e: { target: { value: string } }) => changeForm({ title: e.target.value })}
          onBlur={() => {
            if (draftReady && !busy) void flushDraft()
          }}
          disabled={!draftReady || busy}
          placeholder="Judul arahan…"
        />
        <label className="sdl-arahan__sr-only" htmlFor="sdl-directive-body">
          Isi Arahan
        </label>
        <textarea
          id="sdl-directive-body"
          className="sdl-arahan__body-input"
          required
          minLength={8}
          maxLength={4000}
          rows={7}
          value={form.body}
          onChange={(e: { target: { value: string } }) => changeForm({ body: e.target.value })}
          onBlur={() => {
            if (draftReady && !busy) void flushDraft()
          }}
          disabled={!draftReady || busy}
          placeholder="Tulis arahan singkat dan jelas untuk staf yang dituju…"
        />
        <span className="sdl-arahan__character">{form.body.length}/4.000 karakter</span>
      </div>
      <div className="sdl-arahan__attachments-editor">
        <div className="sdl-arahan__attach-heading">
          <strong>📎 Lampiran</strong>
          <span>{draftFiles.length}/5 · JPG, PNG, PDF · maks. 100 MB/file</span>
        </div>
        {draftFiles.length > 0 && (
          <div className="sdl-arahan__file-list">
            {draftFiles.map((file) => (
              <div className="sdl-arahan__file-row" key={file.id}>
                <span className="sdl-arahan__file-icon">{file.mime === 'application/pdf' ? 'PDF' : 'FOTO'}</span>
                <span className="sdl-arahan__file-info">
                  <strong>{file.name}</strong>
                  <small>{sizeFmt(file.size)}</small>
                </span>
                <button type="button" onClick={() => void showFile(file)} disabled={busy || uploadBusy}>
                  Lihat
                </button>
                <button
                  type="button"
                  onClick={() => void removeFile(file.id)}
                  disabled={busy || uploadBusy}
                  aria-label={`Hapus ${file.name}`}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
        {draftFiles.length < 5 && (
          <label className="sdl-arahan__upload-button">
            {uploadBusy ? `Mengunggah ${uploadPercent ?? 0}%…` : '＋ Tambah Foto / PDF'}
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
              disabled={uploadBusy || busy || !draftReady}
              onChange={(e: { currentTarget: { files: FileList | null; value: string } }) => {
                const selected = e.currentTarget.files?.[0]
                if (selected) void uploadFile(selected)
                e.currentTarget.value = ''
              }}
            />
          </label>
        )}
        {uploadBusy && (
          <div className="sdl-arahan__upload-progress">
            <span style={{ width: `${uploadPercent || 0}%` }} />
          </div>
        )}
      </div>
      <div className="sdl-arahan__composer-foot">
        <span>Pesan satu arah · Penerima wajib konfirmasi</span>
        <span className="sdl-arahan__save-inline">
          {savedAt && draftStatus === 'saved' ? `Disimpan ${fmt(savedAt)}` : statusText[draftStatus]}
        </span>
      </div>
    </div>
  )
}
