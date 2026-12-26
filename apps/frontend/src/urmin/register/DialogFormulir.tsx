import type { FormEvent, Dispatch, SetStateAction } from 'react'
import type { DefinisiRegister, Entry, Kind, Draft, Field, QueuedFile, StoredFile } from './tipe'
import { Icon } from './Ikon'
import { nomorUrut } from './format'
import { IsianRegister } from './IsianRegister'
import { LampiranFormulir } from './LampiranFormulir'

export function DialogFormulir({
  busy,
  closeEditor,
  def,
  selected,
  kind,
  save,
  form,
  pesanan,
  setForm,
  tanpaRujukan,
  chooseRujukan,
  formFields,
  RUJUKAN_KEYS,
  changeField,
  rujukanSuratLocked,
  suratOfArahan,
  stageFiles,
  queued,
  savedFiles,
  filesLoading,
  showSaved,
  deleteSaved,
  showStaged,
  unstage,
  inlineError,
  progress,
}: {
  busy: boolean
  closeEditor: () => Promise<void>
  def: DefinisiRegister
  selected: Entry | null
  kind: Kind
  save: (e: FormEvent<HTMLFormElement>) => void
  form: Draft
  pesanan: { id: string; urut: number } | null
  setForm: Dispatch<SetStateAction<Draft>>
  tanpaRujukan: boolean
  chooseRujukan: (tanpa: boolean) => void
  formFields: Field[]
  RUJUKAN_KEYS: string[]
  changeField: (key: string, value: string) => void
  rujukanSuratLocked: boolean
  suratOfArahan: Record<string, string>
  stageFiles: (files: FileList | null) => void
  queued: QueuedFile[]
  savedFiles: StoredFile[]
  filesLoading: boolean
  showSaved: (file: StoredFile, recordID: string) => Promise<void>
  deleteSaved: (file: StoredFile, recordID: string) => Promise<void>
  showStaged: (file: QueuedFile) => void
  unstage: (id: string) => void
  inlineError: string
  progress: string
}) {
  return (
    <div
      className="sumda-dialog-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) closeEditor()
      }}
    >
      <section
        className="sumda-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="urmin-dialog-title"
        aria-describedby="urmin-dialog-hint"
      >
        <div className="sumda-dialog-head">
          <div className="sumda-dialog-emblem">
            <Icon name={def.icon} size={22} />
          </div>
          <div>
            <span className="sumda-eyebrow">{selected ? 'UBAH DATA' : 'ENTRI BARU'} / URMIN</span>
            <h2 id="urmin-dialog-title">
              {selected ? 'Edit' : 'Tambah'} {def.singular}
            </h2>
            <p id="urmin-dialog-hint">
              {kind === 'surat_keluar'
                ? 'Lengkapi data dan naskah PDF, lalu ajukan dari detail surat (klik suratnya di daftar) setelah tersimpan.'
                : 'Isi data di bawah ini. Kolom dengan tanda * wajib diisi.'}
            </p>
          </div>
          <button
            type="button"
            className="sumda-dialog-close"
            onClick={closeEditor}
            aria-label="Tutup formulir"
            disabled={busy}
          >
            <Icon name="close" size={20} />
          </button>
        </div>
        <form id="urmin-register-edit-form" className="sumda-dialog-form" onSubmit={save}>
          <div className="sumda-form-block">
            <div className="sumda-form-section">
              <span className="sumda-form-step">01</span>
              <div>
                <h3>Informasi utama</h3>
                <p>Identitas dan nama {def.singular.toLowerCase()}.</p>
              </div>
            </div>
            <div className="sumda-form-grid">
              {kind === 'surat_keluar' && (
                <label className="sumda-field">
                  <span>{def.code}</span>
                  <output className="sdl-nomorsurat">
                    {nomorUrut(form.fields.nomorSurat) ||
                      (pesanan && !selected ? String(pesanan.urut) : selected ? form.code : 'Memesan nomor…')}
                  </output>
                  <small className="sdl-kodearsip__hint">
                    {pesanan && !selected
                      ? 'Sudah dipesan untuk Anda dan tidak akan dipakai orang lain. Boleh dipakai untuk naskah PDF sekarang; nomor yang sama dipakai saat surat disimpan.'
                      : 'Sama dengan nomor urut pada Nomor Surat, diambil dari satu deret untuk seluruh subbag. Tidak perlu diisi.'}
                  </small>
                </label>
              )}
              {kind !== 'agenda' && kind !== 'surat_keluar' && (
                <label className="sumda-field">
                  <span>
                    {def.code} <b aria-label="wajib diisi">*</b>
                  </span>
                  <input
                    autoFocus
                    required
                    minLength={2}
                    maxLength={64}
                    value={form.code}
                    onChange={(e) => setForm((v) => ({ ...v, code: e.target.value }))}
                    placeholder={`Masukkan ${def.code.toLowerCase()}`}
                  />
                </label>
              )}
              <label className="sumda-field">
                <span>
                  {def.name} <b aria-label="wajib diisi">*</b>
                </span>
                <input
                  required
                  minLength={3}
                  maxLength={200}
                  value={form.title}
                  onChange={(e) => setForm((v) => ({ ...v, title: e.target.value }))}
                  placeholder={`Masukkan ${def.name.toLowerCase()}`}
                />
              </label>
            </div>
          </div>
          <div className="sumda-form-block">
            <div className="sumda-form-section">
              <span className="sumda-form-step">02</span>
              <div>
                <h3>Detail {def.singular}</h3>
                <p>Lengkapi informasi pendukung yang relevan.</p>
              </div>
            </div>
            <div className="sumda-form-grid">
              {kind === 'surat_keluar' && (
                <div className="sumda-field sumda-field-wide">
                  <span id="urmin-dasar-surat">Dasar Surat</span>
                  <div className="urmin-dasar" role="radiogroup" aria-labelledby="urmin-dasar-surat">
                    {(
                      [
                        [false, 'Berdasarkan rujukan', 'Menjawab disposisi atau surat masuk'],
                        [true, 'Tanpa rujukan', 'Mis. undangan atas inisiatif sendiri'],
                      ] as const
                    ).map(([tanpa, judul, ket]) => (
                      <button
                        type="button"
                        key={judul}
                        role="radio"
                        aria-checked={tanpaRujukan === tanpa}
                        className={`urmin-dasar__opt${tanpaRujukan === tanpa ? ' is-on' : ''}`}
                        onClick={() => chooseRujukan(tanpa)}
                      >
                        <span className="urmin-dasar__dot" aria-hidden="true" />
                        <span className="urmin-dasar__text">
                          <strong>{judul}</strong>
                          <small>{ket}</small>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {formFields
                .filter((f) => !(kind === 'surat_keluar' && tanpaRujukan && RUJUKAN_KEYS.includes(f.key)))
                .map((f) => (
                  <IsianRegister
                    key={f.key}
                    f={f}
                    form={form}
                    changeField={changeField}
                    rujukanSuratLocked={rujukanSuratLocked}
                    suratOfArahan={suratOfArahan}
                  />
                ))}
            </div>
          </div>
          {kind !== 'agenda' && (
            <div className="sumda-form-block">
              <div className="sumda-form-section">
                <span className="sumda-form-step">03</span>
                <div>
                  <h3>Pengaturan akses data</h3>
                  <p>Pilih klasifikasi sesuai dokumen yang dicatat.</p>
                </div>
              </div>
              <div className="sumda-form-grid">
                <label className="sumda-field">
                  <span>Klasifikasi</span>
                  <select
                    value={form.classification}
                    onChange={(e) => setForm((v) => ({ ...v, classification: e.target.value as 'biasa' | 'penting' }))}
                  >
                    <option value="biasa">Biasa</option>
                    <option value="penting">Penting</option>
                  </select>
                </label>
                <div className="sumda-classification-help">
                  <Icon name="info" size={18} />
                  <span>Data penting hanya dapat diakses oleh akun dengan grant klasifikasi yang sesuai.</span>
                </div>
              </div>
            </div>
          )}

          {kind === 'surat_keluar' && (
            <LampiranFormulir
              busy={busy}
              stageFiles={stageFiles}
              queued={queued}
              savedFiles={savedFiles}
              filesLoading={filesLoading}
              showSaved={showSaved}
              selected={selected}
              deleteSaved={deleteSaved}
              showStaged={showStaged}
              unstage={unstage}
              inlineError={inlineError}
              progress={progress}
            />
          )}
        </form>
        <div className="sumda-dialog-foot">
          <span />
          <div className="sumda-dialog-buttons">
            <button type="button" className="sumda-button sumda-button-cancel" disabled={busy} onClick={closeEditor}>
              Batal
            </button>
            <button
              type="submit"
              form="urmin-register-edit-form"
              className="sumda-button sumda-button-primary"
              disabled={busy}
            >
              <Icon name="check" size={18} />
              {busy
                ? 'Menyimpan...'
                : selected
                  ? 'Simpan Perubahan'
                  : kind === 'surat_keluar'
                    ? 'Simpan Surat & Lampiran'
                    : 'Simpan Data'}
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
