import type { Dispatch, SetStateAction } from 'react'
import { showToast } from '../../umum/UIFeedback'
import { KirimInternalUrmin } from '../../persuratan/surat-internal'
import type { Entry, WorkflowDetail, NaskahTtd, NaskahFile, StoredFile } from './tipe'
import { Icon } from './Ikon'
import { InfoSurat } from './InfoSurat'
import { workflowLabel } from './skema'
import { NaskahBertandaTangan } from './NaskahBertandaTangan'
import { BerkasSuratKeluar } from './BerkasSuratKeluar'
import { readableDate } from './format'

export function DialogAlurSurat({
  workflowBusy,
  setWorkflowRecord,
  workflowRecord,
  workflowDetail,
  signedFiles,
  kabagOutgoing,
  workflowNote,
  setWorkflowNote,
  naskahPdf,
  workflowAction,
  naskahFiles,
  setTtdOpen,
  showSigned,
  naskahAsliOpen,
  setNaskahAsliOpen,
  showSaved,
  setNaskahPdf,
  setNaskahFiles,
}: {
  workflowBusy: boolean
  setWorkflowRecord: Dispatch<SetStateAction<Entry | null>>
  workflowRecord: Entry
  workflowDetail: WorkflowDetail | null
  signedFiles: NaskahTtd[]
  kabagOutgoing: boolean
  workflowNote: string
  setWorkflowNote: Dispatch<SetStateAction<string>>
  naskahPdf: number | null
  workflowAction: (action: 'submit' | 'approve' | 'reject') => Promise<void>
  naskahFiles: NaskahFile[]
  setTtdOpen: Dispatch<SetStateAction<boolean>>
  showSigned: (recordID: string, file: NaskahFile) => Promise<void>
  naskahAsliOpen: boolean
  setNaskahAsliOpen: Dispatch<SetStateAction<boolean>>
  showSaved: (file: StoredFile, recordID: string) => Promise<void>
  setNaskahPdf: Dispatch<SetStateAction<number | null>>
  setNaskahFiles: Dispatch<SetStateAction<NaskahFile[]>>
}) {
  return (
    <div
      className="sumda-dialog-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !workflowBusy) setWorkflowRecord(null)
      }}
    >
      <section
        className="sumda-dialog sdl-outgoing-workflow-modal sdl-outgoing-detail-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sdl-outgoing-workflow-title"
      >
        <div className="sumda-dialog-head">
          <div className="sumda-dialog-emblem">
            <Icon name="surat_keluar" size={22} />
          </div>
          <div>
            <span className="sumda-eyebrow">DETAIL SURAT KELUAR</span>
            <h2 id="sdl-outgoing-workflow-title">{workflowRecord.title}</h2>
            <p>{workflowRecord.fields.nomorSurat || workflowRecord.code}</p>
          </div>
          <button
            type="button"
            className="sumda-dialog-close"
            disabled={workflowBusy}
            onClick={() => setWorkflowRecord(null)}
            aria-label="Tutup"
          >
            <Icon name="close" size={20} />
          </button>
        </div>
        <div className="sdl-outgoing-workflow-content">
          {workflowDetail ? (
            <>
              <InfoSurat workflowRecord={workflowRecord} />
              <div className="sdl-outgoing-workflow-status">
                <strong>
                  {workflowDetail.status === 'approved' && signedFiles.length > 0
                    ? 'Disetujui · Ditandatangani Kabagrenmin'
                    : workflowLabel[workflowDetail.status] || workflowDetail.status}
                </strong>
                <span>
                  {workflowDetail.status === 'approved' && signedFiles.length > 0
                    ? 'Tanda tangan visual, bukan TTE tersertifikasi.'
                    : workflowDetail.status === 'approved'
                      ? 'Menunggu integrasi tanda tangan elektronik tersertifikasi. Surat belum dapat dikirim.'
                      : workflowDetail.status === 'submitted'
                        ? 'Menunggu keputusan Kabagrenmin.'
                        : workflowDetail.status === 'rejected'
                          ? 'Perbaiki surat dan lampiran, lalu ajukan kembali.'
                          : workflowDetail.status === 'legacy'
                            ? 'Status lama memerlukan verifikasi sebelum masuk alur resmi baru.'
                            : 'Lampirkan PDF dan ajukan untuk persetujuan.'}
                </span>
              </div>
              {((workflowDetail.canSubmit && !kabagOutgoing) || workflowDetail.canReview) && (
                <label className="sumda-field">
                  <span>{workflowDetail.canReview ? 'Catatan keputusan' : 'Catatan pengajuan (opsional)'}</span>
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={workflowNote}
                    onChange={(e) => setWorkflowNote(e.target.value)}
                    placeholder={
                      workflowDetail.canReview
                        ? 'Isi arahan atau alasan jika dikembalikan...'
                        : 'Catatan untuk Kabagrenmin...'
                    }
                  />
                </label>
              )}
              <div className="sdl-outgoing-workflow-actions">
                {workflowDetail.canSubmit && !kabagOutgoing && (
                  <button
                    type="button"
                    disabled={workflowBusy || naskahPdf === 0}
                    title={naskahPdf === 0 ? 'Unggah minimal satu PDF di bagian Naskah Surat & Lampiran.' : undefined}
                    className="sumda-button sumda-button-primary"
                    onClick={() => void workflowAction('submit')}
                  >
                    Ajukan ke Kabagrenmin
                  </button>
                )}
                {workflowDetail.canReview && (
                  <>
                    <button
                      type="button"
                      disabled={workflowBusy}
                      className="sumda-button sumda-button-primary"
                      onClick={() => {
                        if (!naskahFiles.length) {
                          showToast(
                            'Surat ini tidak memiliki naskah PDF untuk ditandatangani. Kembalikan untuk revisi.',
                            'error',
                          )
                          return
                        }
                        setTtdOpen(true)
                      }}
                    >
                      Tanda Tangani &amp; Setujui
                    </button>
                    <button
                      type="button"
                      disabled={workflowBusy}
                      className="sumda-button sumda-button-cancel"
                      onClick={() => void workflowAction('reject')}
                    >
                      Kembalikan untuk Revisi
                    </button>
                  </>
                )}
              </div>
              {!kabagOutgoing && (
                <KirimInternalUrmin
                  key={workflowRecord.id}
                  registerId={workflowRecord.id}
                  approved={workflowDetail.status === 'approved'}
                  rahasia={workflowRecord.classification === 'penting'}
                  kepada={workflowRecord.fields.tujuan}
                />
              )}
              {workflowDetail.canSubmit && !kabagOutgoing && naskahPdf === 0 && (
                <p className="urmin-upload-error" role="alert">
                  Belum bisa diajukan: unggah minimal satu <b>PDF</b> di bagian <b>Naskah Surat &amp; Lampiran</b> di
                  bawah. Berkas Pendukung tidak dihitung.
                </p>
              )}
              {signedFiles.length > 0 && (
                <NaskahBertandaTangan
                  signedFiles={signedFiles}
                  showSigned={showSigned}
                  workflowRecord={workflowRecord}
                />
              )}
              {signedFiles.length > 0 ? (
                <button
                  type="button"
                  className="sdl-naskah-asli-toggle"
                  aria-expanded={naskahAsliOpen}
                  aria-controls="sdl-naskah-asli"
                  onClick={() => setNaskahAsliOpen((v) => !v)}
                >
                  <svg
                    aria-hidden="true"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m9 6 6 6-6 6" />
                  </svg>
                  <span>{naskahAsliOpen ? 'Sembunyikan' : 'Lihat'} dokumen asli</span>
                </button>
              ) : (
                <>
                  <h3 className="sdl-outgoing-workflow-subtitle">Naskah Surat &amp; Lampiran</h3>
                  <p className="urmin-file-hint">
                    {kabagOutgoing
                      ? 'Naskah yang diajukan untuk Anda periksa.'
                      : 'Ikut diperiksa dan disetujui Kabagrenmin; terkunci setelah diajukan.'}
                  </p>
                </>
              )}
              <div id="sdl-naskah-asli" hidden={signedFiles.length > 0 && !naskahAsliOpen}>
                <BerkasSuratKeluar
                  key={`naskah-${workflowRecord.workRecordId}`}
                  mode="naskah"
                  editable={['draft', 'rejected'].includes(workflowDetail.status) && !kabagOutgoing}
                  workRecordId={workflowRecord.workRecordId}
                  onPreview={(f) => void showSaved(f, workflowRecord.workRecordId)}
                  onFiles={(list) => {
                    const pdfs = list.filter((f) => f.mediaType === 'application/pdf')
                    setNaskahPdf(pdfs.length)
                    setNaskahFiles(pdfs.map((f) => ({ id: f.id, name: f.name })))
                  }}
                />
              </div>
              {!kabagOutgoing && (
                <>
                  <h3 className="sdl-outgoing-workflow-subtitle">Berkas Pendukung</h3>
                  <p className="urmin-file-hint">Tidak ikut persetujuan dan tidak menggantikan naskah surat.</p>
                  <BerkasSuratKeluar
                    workRecordId={workflowRecord.workRecordId}
                    onPreview={(f) => void showSaved(f, workflowRecord.workRecordId)}
                  />
                </>
              )}
              <h3 className="sdl-outgoing-workflow-subtitle">Riwayat Persetujuan</h3>
              {workflowDetail.events.length === 0 ? (
                <p className="sdl-outgoing-workflow-empty">Belum ada proses persetujuan.</p>
              ) : (
                <div className="sdl-outgoing-workflow-timeline">
                  {workflowDetail.events.map((ev) => (
                    <div key={ev.id}>
                      <strong>
                        {ev.action === 'submitted'
                          ? 'Diajukan'
                          : ev.action === 'approved'
                            ? 'Disetujui'
                            : 'Dikembalikan'}
                      </strong>
                      <small>
                        {ev.actor} · {readableDate(ev.at)}
                      </small>
                      {ev.note && <p>{ev.note}</p>}
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <p className="sdl-outgoing-workflow-empty">Memuat detail surat...</p>
          )}
        </div>
      </section>
    </div>
  )
}
