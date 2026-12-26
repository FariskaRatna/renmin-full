import type { Dispatch, SetStateAction } from 'react'
import type { Draft, IntakeExtra } from './tipe'

export function DialogKonfirmasi({
  intakeFiles,
  form,
  extra,
  busy,
  setSubmitConfirm,
  sendIntake,
}: {
  intakeFiles: File[]
  form: Draft
  extra: IntakeExtra
  busy: boolean
  setSubmitConfirm: Dispatch<SetStateAction<boolean>>
  sendIntake: (mode: 'draft' | 'submit') => Promise<void>
}) {
  return (
    <div className="sdl-sm-r5f6__backdrop sdl-sm-r5f7__confirm" role="presentation">
      <section
        className="sdl-sm-r5f6__dialog sdl-sm-r5f6__dialog--compact"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sdl-r5f7-confirm-title"
      >
        <header className="sdl-sm-r5f6__modal-head">
          <div>
            <span className="eyebrow">KONFIRMASI PENGAJUAN</span>
            <h2 id="sdl-r5f7-confirm-title">Ajukan Surat Masuk?</h2>
            <p>Surat, metadata dan {intakeFiles.length} lampiran akan disimpan bersama-sama.</p>
          </div>
        </header>
        <div className="sdl-sm-r5f6__confirm-text">
          <strong>{form.letterNumber}</strong>
          <span>
            {extra.needsDisposition
              ? 'Tujuan: Kabagrenmin · Menunggu Disposisi'
              : 'Tujuan: Register URMIN · Tanpa Disposisi'}
          </span>
          <span>Setelah diajukan, data utama tidak dapat diedit seperti draft.</span>
        </div>
        <footer className="sdl-sm-r5f6__actions">
          <button className="btn" type="button" disabled={busy} onClick={() => setSubmitConfirm(false)}>
            Kembali
          </button>
          <button className="btn primary" type="button" disabled={busy} onClick={() => void sendIntake('submit')}>
            {busy ? 'Memproses...' : 'Ya, Ajukan Surat'}
          </button>
        </footer>
      </section>
    </div>
  )
}
