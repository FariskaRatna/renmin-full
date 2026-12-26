import type { FormEvent, Dispatch, SetStateAction } from 'react'
import type { Task, Candidate } from './tipe'

export function FormTeruskan({
  task,
  forward,
  busy,
  forwardTo,
  setForwardTo,
  forwardPeople,
  forwardDue,
  setForwardDue,
  forwardInstruction,
  setForwardInstruction,
}: {
  task: Task
  forward: (event: FormEvent, task: Task) => Promise<void>
  busy: boolean
  forwardTo: string
  setForwardTo: Dispatch<SetStateAction<string>>
  forwardPeople: Candidate[]
  forwardDue: string
  setForwardDue: Dispatch<SetStateAction<string>>
  forwardInstruction: string
  setForwardInstruction: Dispatch<SetStateAction<string>>
}) {
  return (
    <div className="sdl-tasks-r5f3__section">
      <h3>Teruskan ke Petugas · Level {task.depth + 1}</h3>
      <form onSubmit={(event) => void forward(event, task)} className="sdl-tasks-r5f3__forward">
        <label className="sdl-tasks-r5f3__field">
          Petugas Tujuan
          <select
            className="rm-input"
            required
            disabled={busy}
            value={forwardTo}
            onChange={(e) => setForwardTo(e.target.value)}
          >
            <option value="">Pilih petugas</option>
            {forwardPeople.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
        </label>
        <label className="sdl-tasks-r5f3__field">
          Tenggat
          <input
            className="rm-input"
            type="date"
            required
            disabled={busy}
            max={task.dueDate}
            value={forwardDue}
            onChange={(e) => setForwardDue(e.target.value)}
          />
        </label>
        <label className="sdl-tasks-r5f3__field sdl-tasks-r5f3__wide">
          Arahan untuk Petugas
          <textarea
            className="rm-input"
            required
            minLength={8}
            maxLength={1000}
            rows={3}
            disabled={busy}
            value={forwardInstruction}
            onChange={(e) => setForwardInstruction(e.target.value)}
          />
        </label>
        <button
          type="submit"
          className="btn primary"
          disabled={
            busy || !forwardTo || forwardInstruction.trim().length < 8 || !forwardDue || forwardDue > task.dueDate
          }
        >
          {busy ? 'Memproses...' : 'Teruskan Tugas'}
        </button>
        {forwardPeople.length === 0 && <p className="sdl-tasks-r5f3__message">Belum ada petugas yang dapat dipilih.</p>}
      </form>
    </div>
  )
}
