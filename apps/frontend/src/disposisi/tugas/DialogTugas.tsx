import type { RefObject, Dispatch, SetStateAction, FormEvent } from 'react'
import { DisposisiAutoComplete } from '../DisposisiAutoComplete'
import type { Task, Detail, FileList, Candidate } from './tipe'
import { unitNames, statusNames, reviewNames, slaNames } from './konstanta'
import { dateOnly, eventLabel, datetime, fileSize } from './format'
import { BASE } from './api'
import { FormTeruskan } from './FormTeruskan'

export function DialogTugas({
  dialogRef,
  task,
  closeButtonRef,
  clearDetail,
  busy,
  detailState,
  openDetail,
  selectedID,
  detail,
  onOpenLetter,
  canAct,
  reason,
  setReason,
  files,
  uploadFile,
  noteValid,
  action,
  currentUserId,
  forwardPeople,
  forward,
  forwardTo,
  setForwardTo,
  forwardDue,
  setForwardDue,
  forwardInstruction,
  setForwardInstruction,
  canReview,
}: {
  dialogRef: RefObject<HTMLElement | null>
  task: Task | null
  closeButtonRef: RefObject<HTMLButtonElement | null>
  clearDetail: () => void
  busy: boolean
  detailState: 'loading' | 'ready' | 'error' | 'idle'
  openDetail: (id: string, resetForm?: boolean) => Promise<void>
  selectedID: string
  detail: Detail | null
  onOpenLetter: ((incomingID: string) => void) | undefined
  canAct: boolean
  reason: string
  setReason: Dispatch<SetStateAction<string>>
  files: FileList
  uploadFile: (task: Task, file: File) => Promise<void>
  noteValid: boolean
  action: (task: Task, choice: 'accept' | 'complete' | 'approved' | 'revision_requested') => Promise<void>
  currentUserId: string
  forwardPeople: Candidate[] | null
  forward: (event: FormEvent, task: Task) => Promise<void>
  forwardTo: string
  setForwardTo: Dispatch<SetStateAction<string>>
  forwardDue: string
  setForwardDue: Dispatch<SetStateAction<string>>
  forwardInstruction: string
  setForwardInstruction: Dispatch<SetStateAction<string>>
  canReview: boolean
}) {
  return (
    <div className="sdl-tasks-r5f11__backdrop" role="presentation">
      <section
        ref={dialogRef}
        className="sdl-tasks-r5f11__dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sdl-tasks-r5f11-title"
        aria-describedby="sdl-tasks-r5f11-subtitle"
      >
        <div className="sdl-tasks-r5f11__modal-head">
          <div>
            <span className="sdl-work-kicker">DETAIL DISPOSISI</span>
            <h2 id="sdl-tasks-r5f11-title">{task ? task.letterNumber : 'Detail Tugas'}</h2>
            <p id="sdl-tasks-r5f11-subtitle">{task?.subject ?? 'Memuat informasi tugas...'}</p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="btn"
            onClick={clearDetail}
            disabled={busy}
            aria-label="Tutup detail disposisi"
          >
            Tutup
          </button>
        </div>
        <div className="sdl-tasks-r5f11__modal-body">
          {detailState === 'loading' ? (
            <p role="status" className="sdl-tasks-r5f3__message">
              Memuat detail dan riwayat...
            </p>
          ) : detailState === 'error' ? (
            <div role="alert" className="sdl-tasks-r5f3__message">
              Detail tidak tersedia.{' '}
              <button type="button" className="btn" onClick={() => void openDetail(selectedID)}>
                Coba Lagi
              </button>
            </div>
          ) : (
            task &&
            detail && (
              <>
                <div className="sdl-tasks-r5f3__facts">
                  <div>
                    <span>Dari</span>
                    <strong>{task.issuerName}</strong>
                  </div>
                  <div>
                    <span>Ditugaskan Kepada</span>
                    <strong>{task.assigneeName}</strong>
                  </div>
                  <div>
                    <span>Unit</span>
                    <strong>{unitNames[task.unit] ?? task.unit}</strong>
                  </div>
                  <div>
                    <span>Tenggat</span>
                    <strong>{dateOnly(task.dueDate)}</strong>
                  </div>
                  <div>
                    <span>Status</span>
                    <strong>{statusNames[task.status]}</strong>
                  </div>
                  <div>
                    <span>Review</span>
                    <strong>{reviewNames[task.reviewStatus]}</strong>
                  </div>
                  <div>
                    <span>Target</span>
                    <strong>{slaNames[task.slaStatus]}</strong>
                  </div>
                  <div>
                    <span>Hierarki</span>
                    <strong>{task.parentTaskId ? `Turunan Level ${task.depth}` : 'Disposisi Utama'}</strong>
                  </div>
                </div>
                <div className="sdl-tasks-r5f11__detail-actions">
                  {onOpenLetter && (
                    <button type="button" className="btn" disabled={busy} onClick={() => onOpenLetter(task.incomingId)}>
                      Buka Surat & Lampiran
                    </button>
                  )}
                  {task.parentTaskId && (
                    <button
                      type="button"
                      className="btn"
                      disabled={busy}
                      onClick={() => void openDetail(task.parentTaskId!)}
                    >
                      Lihat Tugas Induk
                    </button>
                  )}
                </div>
                <div className="sdl-tasks-r5f3__section">
                  <h3>Arahan</h3>
                  <p className="sdl-tasks-r5f3__copy">{task.instruction}</p>
                </div>
                {task.completionNote && (
                  <div className="sdl-tasks-r5f3__section">
                    <h3>Hasil Tindak Lanjut</h3>
                    <p className="sdl-tasks-r5f3__copy">{task.completionNote}</p>
                  </div>
                )}
                {task.reviewReason && (
                  <div className="sdl-tasks-r5f3__section">
                    <h3>Catatan Review</h3>
                    <p className="sdl-tasks-r5f3__copy">{task.reviewReason}</p>
                  </div>
                )}
                <div className="sdl-tasks-r5f3__section">
                  <h3>Riwayat Disposisi</h3>
                  {detail.events.length === 0 ? (
                    <p className="sdl-tasks-r5f3__message">Belum ada riwayat.</p>
                  ) : (
                    <ol className="sdl-tasks-r5f3__events">
                      {detail.events.map((ev, i) => (
                        <li key={`${ev.at}-${ev.action}-${i}`}>
                          <strong>{eventLabel(ev.action)}</strong>
                          <small>
                            {ev.actor} · {datetime(ev.at)}
                          </small>
                          <p>{ev.reason}</p>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
                {canAct && (
                  <div className="sdl-tasks-r5f3__section">
                    <h3>{task.status === 'pending' ? 'Terima Tugas' : 'Selesaikan Tugas'}</h3>
                    <label className="sdl-tasks-r5f3__field">
                      {task.status === 'pending' ? 'Keterangan Penerimaan' : 'Hasil Tindak Lanjut'}
                      <textarea
                        className="rm-input"
                        rows={3}
                        minLength={8}
                        maxLength={1000}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        disabled={busy}
                        placeholder="Tuliskan keterangan minimal 8 karakter"
                      />
                    </label>
                    {task.status !== 'pending' && files.canUpload && (
                      <label className="sdl-tasks-r5f3__field">
                        Lampiran Bukti (opsional)
                        <input
                          type="file"
                          accept="application/pdf,image/png,image/jpeg"
                          disabled={busy}
                          onChange={(e) => {
                            const picked = e.target.files?.[0]
                            e.target.value = ''
                            if (picked) void uploadFile(task, picked)
                          }}
                        />
                        <small className="sdl-tasks-r5f3__hint">
                          PDF, PNG, atau JPG · maksimal 10 MB · paling banyak 10 berkas. Unggah dulu, lalu tekan
                          Selesaikan Tugas.
                        </small>
                      </label>
                    )}
                    <button
                      type="button"
                      className="btn primary"
                      disabled={busy || !noteValid}
                      onClick={() => void action(task, task.status === 'pending' ? 'accept' : 'complete')}
                    >
                      {busy ? 'Memproses...' : task.status === 'pending' ? 'Terima Tugas' : 'Selesaikan Tugas'}
                    </button>
                  </div>
                )}
                {files.items.length > 0 && (
                  <div className="sdl-tasks-r5f3__section">
                    <h3>Lampiran Bukti</h3>
                    <ul className="sdl-tasks-r5f3__files">
                      {files.items.map((f) => (
                        <li key={f.id}>
                          <a
                            href={`${BASE}/${encodeURIComponent(task.id)}/attachments/${encodeURIComponent(f.id)}/download`}
                            download={f.filename}
                          >
                            {f.filename}
                          </a>
                          <small>
                            {fileSize(f.sizeBytes)} · {f.uploadedBy} · {datetime(f.createdAt)}
                          </small>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {task.assigneeId === currentUserId &&
                  task.status === 'in_progress' &&
                  task.depth < 2 &&
                  forwardPeople !== null && (
                    <FormTeruskan
                      task={task}
                      forward={forward}
                      busy={busy}
                      forwardTo={forwardTo}
                      setForwardTo={setForwardTo}
                      forwardPeople={forwardPeople}
                      forwardDue={forwardDue}
                      setForwardDue={setForwardDue}
                      forwardInstruction={forwardInstruction}
                      setForwardInstruction={setForwardInstruction}
                    />
                  )}
                {canReview && (
                  <div className="sdl-tasks-r5f3__section">
                    <h3>Review Hasil Tugas</h3>
                    <label className="sdl-tasks-r5f3__field">
                      Catatan Review
                      <textarea
                        className="rm-input"
                        minLength={8}
                        maxLength={1000}
                        rows={3}
                        disabled={busy}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Tuliskan hasil penilaian minimal 8 karakter"
                      />
                    </label>
                    <div className="sdl-tasks-r5f3__buttons">
                      <button
                        type="button"
                        className="btn primary"
                        disabled={busy || !noteValid}
                        onClick={() => void action(task, 'approved')}
                      >
                        Setujui Hasil
                      </button>
                      <button
                        type="button"
                        className="btn"
                        disabled={busy || !noteValid}
                        onClick={() => void action(task, 'revision_requested')}
                      >
                        Perlu Tindak Lanjut
                      </button>
                    </div>
                  </div>
                )}
                {task.depth === 0 && (
                  <div className="sdl-tasks-r5f3__section">
                    <DisposisiAutoComplete
                      key={`${task.id}-${task.version}-${task.reviewStatus}`}
                      taskId={task.id}
                      version={task.version}
                      issuerId={task.issuerId}
                      currentUserId={currentUserId}
                      reviewStatus={task.reviewStatus}
                      status={task.status}
                    />
                  </div>
                )}
              </>
            )
          )}
        </div>
      </section>
    </div>
  )
}
