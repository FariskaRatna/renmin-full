import type { Dispatch, SetStateAction } from 'react'
import type { SendForm, DraftStatus } from './tipe'
import { displayKind } from './konstanta'

export function PengaturanArahan({
  draftReady,
  busy,
  form,
  changeForm,
  recipientCount,
  sectionLabel,
  uploadBusy,
  draftStatus,
  loadDraft,
  flushDraft,
  hasContent,
  setDeleteConfirm,
}: {
  draftReady: boolean
  busy: boolean
  form: SendForm
  changeForm: (patch: Partial<SendForm>) => void
  recipientCount: number
  sectionLabel: Record<string, string>
  uploadBusy: boolean
  draftStatus: DraftStatus
  loadDraft: () => Promise<void>
  flushDraft: (force?: boolean) => Promise<boolean>
  hasContent: boolean
  setDeleteConfirm: Dispatch<SetStateAction<boolean>>
}) {
  return (
    <aside className="sdl-arahan__settings">
      <div className="sdl-arahan__settings-title">
        <h3>Pengaturan arahan</h3>
        <p>Lengkapi bila diperlukan.</p>
      </div>
      <div className="sdl-arahan__setting-block">
        <span className="sdl-arahan__setting-label">Prioritas</span>
        <div className="sdl-arahan__priority-switch" role="group" aria-label="Prioritas arahan">
          {[
            ['biasa', 'Biasa'],
            ['penting', 'Penting'],
            ['kilat', 'Kilat'],
          ].map(([val, label]) => (
            <button
              type="button"
              key={val}
              disabled={!draftReady || busy}
              className={form.priority === val ? `active ${val}` : ''}
              aria-pressed={form.priority === val}
              onClick={() => changeForm({ priority: val })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <label className="sdl-arahan__setting-block">
        <span className="sdl-arahan__setting-label">Jenis arahan</span>
        <select
          value={form.kind}
          onChange={(e: { target: { value: string } }) => changeForm({ kind: e.target.value })}
          disabled={!draftReady || busy}
        >
          {Object.entries(displayKind).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="sdl-arahan__setting-block">
        <span className="sdl-arahan__setting-label">
          Tenggat <i>(opsional)</i>
        </span>
        <input
          type="datetime-local"
          value={form.dueAt}
          onChange={(e: { target: { value: string } }) => changeForm({ dueAt: e.target.value })}
          disabled={!draftReady || busy}
        />
      </label>
      <div className="sdl-arahan__send-summary">
        <span>Ringkasan pengiriman</span>
        <strong>
          {form.sections.length} tujuan · {recipientCount} orang
        </strong>
        <small>
          {form.sections.length > 0
            ? form.sections.map((k) => sectionLabel[k] || k).join(' · ')
            : 'Belum ada tujuan yang dipilih.'}
        </small>
        <small>Setelah dikirim, isi arahan tidak dapat diubah.</small>
      </div>
      <button
        className="sdl-arahan__primary sdl-arahan__send"
        type="submit"
        disabled={
          busy ||
          uploadBusy ||
          !draftReady ||
          form.sections.length === 0 ||
          !form.title.trim() ||
          !form.body.trim() ||
          draftStatus === 'conflict'
        }
      >
        {busy ? 'Mengirim…' : `Kirim Arahan →`}
      </button>
      <div className="sdl-arahan__draft-actions">
        {draftStatus === 'conflict' ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void loadDraft()
            }}
          >
            Muat draft terbaru (ganti perubahan lokal)
          </button>
        ) : (
          <button
            type="button"
            disabled={busy || !draftReady}
            onClick={() => {
              void flushDraft()
            }}
          >
            Simpan sekarang
          </button>
        )}
        <button type="button" disabled={busy || !draftReady || !hasContent} onClick={() => setDeleteConfirm(true)}>
          Hapus draft
        </button>
      </div>
    </aside>
  )
}
