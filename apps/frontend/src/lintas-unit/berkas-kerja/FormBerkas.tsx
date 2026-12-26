import type { Dispatch, SetStateAction, FormEvent, ChangeEvent } from 'react'
import type { Details, FormDataItem } from './tipe'

export function FormBerkas({
  busy,
  setEditor,
  current,
  save,
  form,
  setForm,
}: {
  busy: boolean
  setEditor: Dispatch<SetStateAction<boolean>>
  current: Details | null
  save: (e: FormEvent<HTMLFormElement>) => Promise<void>
  form: FormDataItem
  setForm: Dispatch<SetStateAction<FormDataItem>>
}) {
  return (
    <div
      className="sdl-work-modal-backdrop"
      role="presentation"
      onMouseDown={(e: { target: EventTarget; currentTarget: EventTarget }) => {
        if (e.target === e.currentTarget && !busy) setEditor(false)
      }}
    >
      <section className="sdl-work-modal" role="dialog" aria-modal="true" aria-labelledby="sdl-work-modal-title">
        <div className="sdl-work-modal__heading">
          <div>
            <span className="sdl-work-kicker">BERKAS UNIT</span>
            <h2 id="sdl-work-modal-title">{current ? 'Edit Berkas' : 'Tambah Berkas'}</h2>
            <p>Lengkapi informasi berkas.</p>
          </div>
          <button
            type="button"
            className="sdl-work-modal__close"
            aria-label="Tutup formulir"
            disabled={busy}
            onClick={() => setEditor(false)}
          >
            ×
          </button>
        </div>
        <form onSubmit={(e: FormEvent<HTMLFormElement>) => void save(e)}>
          <div className="sdl-work-fields">
            <label>
              Kategori
              <input
                required
                minLength={2}
                maxLength={100}
                value={form.category}
                onChange={(e: ChangeEvent<HTMLInputElement>) =>
                  setForm((prev) => ({ ...prev, category: e.target.value }))
                }
              />
            </label>
            <label>
              Judul Berkas
              <input
                required
                minLength={3}
                maxLength={240}
                value={form.title}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setForm((prev) => ({ ...prev, title: e.target.value }))}
              />
            </label>
            <label className="sdl-work-fields__wide">
              Uraian
              <textarea
                rows={4}
                maxLength={4000}
                value={form.description}
                onChange={(e: ChangeEvent<HTMLTextAreaElement>) =>
                  setForm((prev) => ({ ...prev, description: e.target.value }))
                }
              />
            </label>
            <label>
              Klasifikasi
              <select
                value={form.classification}
                onChange={(e: ChangeEvent<HTMLSelectElement>) =>
                  setForm((prev) => ({ ...prev, classification: e.target.value as FormDataItem['classification'] }))
                }
              >
                <option value="biasa">Biasa</option>
                <option value="penting">Penting</option>
              </select>
            </label>
          </div>
          <div className="sdl-work-modal__actions">
            <button className="btn" type="button" disabled={busy} onClick={() => setEditor(false)}>
              Batal
            </button>
            <button className="btn primary" type="submit" disabled={busy}>
              {busy ? 'Menyimpan…' : 'Simpan Berkas'}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}
