import type { FormEvent, Dispatch, SetStateAction, ChangeEvent } from 'react'
import type { Details, Person, TaskItem } from './tipe'
import { taskNames } from './konstanta'
import { dateLabel, deadline } from './format'

export function TabTugas({
  current,
  activeTasks,
  assign,
  recipient,
  setRecipient,
  people,
  dueDate,
  setDueDate,
  instruction,
  setInstruction,
  busy,
  userID,
  demoAdmin,
  taskAction,
  replies,
  setReplies,
}: {
  current: Details
  activeTasks: number
  assign: (e: FormEvent<HTMLFormElement>) => Promise<void>
  recipient: string
  setRecipient: Dispatch<SetStateAction<string>>
  people: Person[]
  dueDate: string
  setDueDate: Dispatch<SetStateAction<string>>
  instruction: string
  setInstruction: Dispatch<SetStateAction<string>>
  busy: boolean
  userID: string
  demoAdmin: boolean
  taskAction: (task: TaskItem, action: 'receive' | 'complete' | 'cancel') => Promise<void>
  replies: Record<string, string>
  setReplies: Dispatch<SetStateAction<Record<string, string>>>
}) {
  return (
    <div className="sdl-work-details__section">
      <div className="sdl-work-section-head">
        <h3>Disposisi Internal ({current.tasks.length})</h3>
        <span>{activeTasks} tugas aktif</span>
      </div>
      <form className="sdl-work-task-form" onSubmit={(e: FormEvent<HTMLFormElement>) => void assign(e)}>
        <label>
          Penerima
          <select
            required
            value={recipient}
            onChange={(e: ChangeEvent<HTMLSelectElement>) => setRecipient(e.target.value)}
          >
            <option value="">Pilih petugas unit</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tenggat (opsional)
          <input
            type="date"
            value={dueDate}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setDueDate(e.target.value)}
          />
        </label>
        <label className="sdl-work-r5f4__task-instruction">
          Instruksi
          <textarea
            required
            minLength={5}
            maxLength={1000}
            rows={3}
            placeholder="Tuliskan arahan tindak lanjut"
            value={instruction}
            onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setInstruction(e.target.value)}
          />
        </label>
        <div className="sdl-work-task-form__submit">
          <button className="btn primary" type="submit" disabled={busy || !recipient || instruction.trim().length < 5}>
            Kirim Disposisi
          </button>
        </div>
      </form>
      {people.length === 0 && (
        <p className="sdl-work-muted">Tidak ada kandidat penerima yang tersedia untuk akun ini.</p>
      )}
      {current.tasks.length === 0 ? (
        <p className="sdl-work-muted">Belum ada disposisi internal pada berkas ini.</p>
      ) : (
        <div className="sdl-work-task-list">
          {current.tasks.map((task) => (
            <article key={task.id} className="sdl-work-task">
              <header>
                <strong>{task.toName}</strong>
                <span className={`sdl-work-r5f4__task-status status-${task.status}`}>
                  {taskNames[task.status] || 'Diperbarui'}
                </span>
              </header>
              <p className="sdl-work-r5f4__instruction">{task.instruction}</p>
              <small>
                Dikirim {dateLabel(task.createdAt)} · {deadline(task.dueDate)}
              </small>
              {task.response && (
                <p>
                  <strong>Hasil:</strong> {task.response}
                </p>
              )}
              <div className="sdl-work-task__actions">
                {(task.to === userID || demoAdmin) && task.status === 'pending' && (
                  <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    onClick={() => void taskAction(task, 'receive')}
                  >
                    Terima Tugas
                  </button>
                )}
                {(task.to === userID || demoAdmin) && task.status === 'received' && (
                  <div className="sdl-work-task-reply">
                    <label className="sdl-work-r5f4__reply-label">
                      Hasil tindak lanjut
                      <textarea
                        maxLength={1000}
                        rows={2}
                        placeholder="Tuliskan hasil pengerjaan"
                        value={replies[task.id] || ''}
                        onChange={(e: ChangeEvent<HTMLTextAreaElement>) =>
                          setReplies((prev) => ({ ...prev, [task.id]: e.target.value }))
                        }
                      />
                    </label>
                    <button
                      type="button"
                      className="btn primary"
                      disabled={busy || (replies[task.id] || '').trim().length < 3}
                      onClick={() => void taskAction(task, 'complete')}
                    >
                      Selesaikan
                    </button>
                  </div>
                )}
                {(task.from === userID || demoAdmin) && ['pending', 'received'].includes(task.status) && (
                  <button type="button" className="btn" disabled={busy} onClick={() => void taskAction(task, 'cancel')}>
                    Batalkan
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
