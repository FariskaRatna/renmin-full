import type { FormEvent, Dispatch, SetStateAction } from 'react'
import { LampiranFileCard } from '../../umum/LampiranFileCard'
import type { Draft, IntakeExtra, Kind, Derajat } from './tipe'

export function DialogFormulir({
  closeForm,
  creating,
  busy,
  save,
  form,
  change,
  extra,
  setExtra,
  queueSurat,
  intakeSurat,
  setPreviewFile,
  previewFile,
  setIntakeSurat,
  queueIntake,
  intakeFiles,
  setIntakeFiles,
  intakeError,
  requestSubmit,
}: {
  closeForm: () => void
  creating: boolean
  busy: boolean
  save: (e: FormEvent<HTMLFormElement>) => void
  form: Draft
  change: <K extends keyof Draft>(key: K, val: Draft[K]) => void
  extra: IntakeExtra
  setExtra: Dispatch<SetStateAction<IntakeExtra>>
  queueSurat: (files: FileList | File[]) => void
  intakeSurat: File[]
  setPreviewFile: Dispatch<SetStateAction<File | null>>
  previewFile: File | null
  setIntakeSurat: Dispatch<SetStateAction<File[]>>
  queueIntake: (files: FileList | File[]) => void
  intakeFiles: File[]
  setIntakeFiles: Dispatch<SetStateAction<File[]>>
  intakeError: string
  requestSubmit: () => void
}) {
  return (
    <div
      className="sdl-sm-r5f6__backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeForm()
      }}
    >
      <section
        className="sdl-sm-r5f6__dialog sdl-sm-r5f7__dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sdl-sm-form-title"
      >
        <header className="sdl-sm-r5f6__modal-head">
          <div>
            <span className="eyebrow">SURAT MASUK</span>
            <h2 id="sdl-sm-form-title">{creating ? 'Tambah Surat Masuk' : 'Lengkapi Draft Surat'}</h2>
            <p>Isi informasi surat, lampiran, dan tentukan alur pengajuan.</p>
          </div>
          <button type="button" className="sdl-sm-r5f6__close" aria-label="Tutup" disabled={busy} onClick={closeForm}>
            ×
          </button>
        </header>
        <form onSubmit={save}>
          <div className="sdl-sm-r5f6__fields sdl-sm-r5f7__fields">
            <h3 className="sdl-sm-r5f6__wide">Informasi Surat</h3>
            <label>
              Nomor Surat
              <input
                autoFocus
                required
                className="rm-input"
                maxLength={120}
                minLength={3}
                value={form.letterNumber}
                onChange={(e) => change('letterNumber', e.target.value)}
              />
            </label>
            <label>
              Surat Dari
              <input
                required
                className="rm-input"
                maxLength={240}
                minLength={3}
                value={form.sender}
                onChange={(e) => change('sender', e.target.value)}
              />
            </label>
            <label>
              Tanggal Surat
              <input
                required
                className="rm-input"
                type="date"
                value={form.letterDate}
                onChange={(e) => change('letterDate', e.target.value)}
              />
            </label>
            <label>
              Tanggal Diinput
              <input
                required
                className="rm-input"
                type="date"
                value={form.receivedDate}
                onChange={(e) => change('receivedDate', e.target.value)}
              />
            </label>
            <label>
              Jenis Surat
              <select
                className="rm-input"
                value={extra.letterKind}
                onChange={(e) => setExtra((x) => ({ ...x, letterKind: e.target.value as Kind }))}
              >
                <option value="undangan">Undangan</option>
                <option value="permintaan">Permintaan Data / Dokumen</option>
                <option value="pemberitahuan">Pemberitahuan</option>
                <option value="lainnya">Lainnya</option>
              </select>
            </label>
            <label>
              Klasifikasi
              <select
                className="rm-input"
                value={form.classification}
                onChange={(e) => change('classification', e.target.value as 'biasa' | 'penting')}
              >
                <option value="biasa">Biasa</option>
                <option value="penting">Rahasia</option>
              </select>
            </label>
            <label>
              Derajat
              <select
                className="rm-input"
                value={form.derajat}
                onChange={(e) => change('derajat', e.target.value as Derajat)}
              >
                <option value="biasa">Biasa</option>
                <option value="kilat">Kilat</option>
              </select>
            </label>
            <label className="sdl-sm-r5f6__wide">
              Perihal
              <textarea
                required
                className="rm-input"
                rows={2}
                minLength={3}
                maxLength={1000}
                value={form.subject}
                onChange={(e) => change('subject', e.target.value)}
              />
            </label>
            <h3 className="sdl-sm-r5f6__wide">Tanggal Penting</h3>
            {(extra.letterKind === 'undangan' || extra.letterKind === 'lainnya') && (
              <>
                <label>
                  Tanggal & Waktu Kegiatan {extra.letterKind === 'undangan' ? '*' : ''}
                  <input
                    className="rm-input"
                    type="datetime-local"
                    value={extra.eventStart}
                    onChange={(e) => setExtra((x) => ({ ...x, eventStart: e.target.value }))}
                  />
                </label>
                <label>
                  Waktu Selesai (opsional)
                  <input
                    className="rm-input"
                    type="datetime-local"
                    value={extra.eventEnd}
                    onChange={(e) => setExtra((x) => ({ ...x, eventEnd: e.target.value }))}
                  />
                </label>
                <label>
                  Lokasi / Link Meeting
                  <input
                    className="rm-input"
                    maxLength={240}
                    value={extra.eventLocation}
                    onChange={(e) => setExtra((x) => ({ ...x, eventLocation: e.target.value }))}
                  />
                </label>
                <label>
                  Agenda Kegiatan
                  <input
                    className="rm-input"
                    maxLength={500}
                    value={extra.eventAgenda}
                    onChange={(e) => setExtra((x) => ({ ...x, eventAgenda: e.target.value }))}
                  />
                </label>
              </>
            )}
            <label>
              {extra.letterKind === 'undangan'
                ? 'Batas Konfirmasi Kehadiran'
                : extra.letterKind === 'permintaan'
                  ? 'Batas Waktu Respons *'
                  : 'Batas Waktu Respons (opsional)'}
              <input
                className="rm-input"
                type="date"
                value={extra.responseDue}
                onChange={(e) => setExtra((x) => ({ ...x, responseDue: e.target.value }))}
              />
            </label>
            <label className="sdl-sm-r5f6__wide">
              Informasi Tambahan
              <textarea
                className="rm-input"
                rows={2}
                maxLength={1000}
                value={extra.details}
                onChange={(e) => setExtra((x) => ({ ...x, details: e.target.value }))}
              />
            </label>
            <h3 className="sdl-sm-r5f6__wide">Berkas Surat</h3>
            <div
              className="sdl-sm-r5f6__wide sdl-sm-r5f6__drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                queueSurat(e.dataTransfer.files)
              }}
            >
              <span aria-hidden="true" className="sdl-sm-r5f6__drop-icon">
                ↑
              </span>
              <strong>Pilih atau tarik naskah surat ke sini</strong>
              <span>PDF, JPG, PNG · satu berkas · maksimal 10 MB</span>
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                aria-label="Pilih naskah surat masuk"
                disabled={busy}
                onChange={(e) => {
                  if (e.target.files) queueSurat(e.target.files)
                  e.target.value = ''
                }}
              />
            </div>
            <div className="sdl-sm-r5f6__wide sdl-r5f16__selection" aria-live="polite">
              {intakeSurat.length === 0
                ? 'Belum ada naskah surat dipilih.'
                : 'Naskah surat siap diajukan · Belum tersimpan'}
            </div>
            {intakeSurat.length > 0 && (
              <div className="sdl-sm-r5f6__wide sdl-r5f16__cards">
                {intakeSurat.map((f) => (
                  <LampiranFileCard
                    key={`${f.name}-${f.size}-${f.lastModified}`}
                    file={f}
                    busy={busy}
                    onPreview={() => setPreviewFile(f)}
                    onRemove={() => {
                      if (previewFile === f) setPreviewFile(null)
                      setIntakeSurat([])
                    }}
                  />
                ))}
              </div>
            )}
            <h3 className="sdl-sm-r5f6__wide">Lampiran Surat</h3>
            <div
              className="sdl-sm-r5f6__wide sdl-sm-r5f6__drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                queueIntake(e.dataTransfer.files)
              }}
            >
              <span aria-hidden="true" className="sdl-sm-r5f6__drop-icon">
                ↑
              </span>
              <strong>Pilih atau tarik file ke sini</strong>
              <span>PDF, JPG, PNG · maksimal 10 file · maksimal 10 MB/file</span>
              <input
                type="file"
                multiple
                accept=".pdf,.jpg,.jpeg,.png"
                aria-label="Pilih lampiran surat masuk"
                disabled={busy}
                onChange={(e) => {
                  if (e.target.files) queueIntake(e.target.files)
                  e.target.value = ''
                }}
              />
            </div>
            <div className="sdl-sm-r5f6__wide sdl-r5f16__selection" aria-live="polite">
              {intakeFiles.length === 0
                ? 'Belum ada lampiran dipilih. Preview akan muncul setelah memilih file.'
                : `${intakeFiles.length} dari 10 lampiran siap diajukan · Belum tersimpan`}
            </div>
            {intakeFiles.length > 0 && (
              <div className="sdl-sm-r5f6__wide sdl-r5f16__cards">
                {intakeFiles.map((f, i) => (
                  <LampiranFileCard
                    key={`${f.name}-${f.size}-${f.lastModified}`}
                    file={f}
                    busy={busy}
                    onPreview={() => setPreviewFile(f)}
                    onRemove={() => {
                      if (previewFile === f) setPreviewFile(null)
                      setIntakeFiles((x) => x.filter((_, j) => j !== i))
                    }}
                  />
                ))}
              </div>
            )}
            <h3 className="sdl-sm-r5f6__wide">Alur Surat</h3>
            <fieldset className="sdl-sm-r5f6__wide sdl-sm-r5f7__choices">
              <legend>Apakah perlu disposisi?</legend>
              <label>
                <input
                  type="radio"
                  name="needDispo"
                  checked={extra.needsDisposition}
                  onChange={() => setExtra((x) => ({ ...x, needsDisposition: true }))}
                />{' '}
                Ya, kirim ke Kabagrenmin
              </label>
              <label>
                <input
                  type="radio"
                  name="needDispo"
                  checked={!extra.needsDisposition}
                  onChange={() => setExtra((x) => ({ ...x, needsDisposition: false }))}
                />{' '}
                Tidak, cukup dicatat
              </label>
            </fieldset>
            <div className="sdl-sm-r5f6__wide sdl-sm-r5f7__next" aria-live="polite">
              {extra.needsDisposition
                ? 'Setelah diajukan, surat dan lampiran masuk ke Surat Masuk Kabagrenmin untuk didisposisikan.'
                : 'Setelah diajukan, surat tercatat tanpa antrean disposisi. Pimpinan dapat melihatnya sesuai hak akses.'}
            </div>
            {intakeError && (
              <div className="sdl-sm-r5f6__wide sdl-sm-r5f6__warning" role="alert">
                {intakeError}
              </div>
            )}
            <p className="sdl-sm-r5f6__wide sdl-sm-r5f6__note">
              Simpan Draft hanya menyimpan informasi surat. File baru disimpan bersama pengajuan supaya tidak ada
              lampiran tanpa proses yang jelas.
            </p>
          </div>
          <footer className="sdl-sm-r5f6__actions">
            <button type="button" className="btn" disabled={busy} onClick={closeForm}>
              Batal
            </button>
            <button type="submit" className="btn" disabled={busy}>
              {busy ? 'Menyimpan...' : 'Simpan Draft'}
            </button>
            <button
              type="button"
              className="btn primary"
              disabled={busy || form.reason.trim().length < 8}
              onClick={requestSubmit}
            >
              Ajukan Surat
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}
