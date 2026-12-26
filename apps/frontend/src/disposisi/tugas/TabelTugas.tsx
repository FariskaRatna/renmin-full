import { clickRow } from '../../umum/ClickableRow'
import type { IncomingLetter, DirectiveRow, Task } from './tipe'
import { dateOnly, datetime } from './format'
import { statusNames, slaNames, reviewNames } from './konstanta'

export function TabelTugas({
  lettersShown,
  onOpenLetter,
  directivesShown,
  openDisposition,
  openDispo,
  displayed,
  openDetail,
  busy,
  selectedID,
}: {
  lettersShown: IncomingLetter[]
  onOpenLetter: ((incomingID: string) => void) | undefined
  directivesShown: DirectiveRow[]
  openDisposition: (d: DirectiveRow) => Promise<void>
  openDispo: DirectiveRow | null
  displayed: Task[]
  openDetail: (id: string, resetForm?: boolean) => Promise<void>
  busy: boolean
  selectedID: string
}) {
  return (
    <div className="table-scroll">
      <table className="data-table sdl-tasks-r5f3__table">
        <thead>
          <tr>
            <th>Surat / Perihal</th>
            <th>Penugasan</th>
            <th>Tenggat</th>
            <th>Status</th>
            <th>Review / Target</th>
          </tr>
        </thead>
        <tbody>
          {lettersShown.map((letter) => {
            const rp = clickRow(() => onOpenLetter?.(letter.incomingId), {
              label: `Buka surat ${letter.letterNumber}`,
              disabled: !onOpenLetter,
            })
            return (
              <tr key={`letter-${letter.id}`} {...rp} className={`${rp.className} sdl-tasks-r5f3__letter-row`}>
                <td>
                  <strong>{letter.letterNumber}</strong>
                  <small>{letter.subject}</small>
                </td>
                <td>
                  <strong>Belum ditugaskan</strong>
                  <small>Dari unit {letter.unit}</small>
                </td>
                <td>—</td>
                <td>
                  <span className="r3c-status pending">Surat Masuk</span>
                </td>
                <td>
                  <span className="r3d-sla unknown">Menunggu tindakan</span>
                  <small>{dateOnly(letter.sentAt)}</small>
                </td>
              </tr>
            )
          })}
          {directivesShown.map((d) => {
            const rp = clickRow(() => void openDisposition(d), {
              label: `Buka disposisi ${d.sheet?.letterNumber || d.title}`,
              disabled: !d.incomingId,
              active: openDispo?.id === d.id,
            })
            return (
              <tr key={`arahan-${d.id}`} {...rp} className={`${rp.className} sdl-tasks-r5f3__letter-row`}>
                <td>
                  <strong>{d.sheet?.letterNumber || d.title}</strong>
                  <small>{d.sheet?.letterNumber ? d.title : d.sheet?.subject || 'Disposisi pimpinan'}</small>
                </td>
                <td>
                  <strong>Disposisi · {d.issuerName}</strong>
                  <small>{d.priority === 'kilat' ? 'Kilat' : d.priority === 'penting' ? 'Penting' : 'Biasa'}</small>
                </td>
                <td>{d.dueAt ? datetime(d.dueAt) : '—'}</td>
                <td>
                  <span
                    className={`r3c-status ${d.myAcknowledgedAt ? 'completed' : d.myReadAt ? 'in_progress' : 'pending'}`}
                  >
                    {d.myAcknowledgedAt ? 'Disposisi Diterima' : d.myReadAt ? 'Disposisi Dibaca' : 'Disposisi Baru'}
                  </span>
                </td>
                <td>
                  <span className="r3d-sla unknown">
                    {d.myAcknowledgedAt ? 'Sudah dikonfirmasi' : 'Perlu konfirmasi'}
                  </span>
                  <small>{datetime(d.createdAt)}</small>
                </td>
              </tr>
            )
          })}
          {displayed.map((t) => {
            const rp = clickRow(() => void openDetail(t.id), {
              label: `Buka detail tugas ${t.letterNumber}`,
              disabled: busy,
              active: selectedID === t.id,
            })
            return (
              <tr
                key={t.id}
                {...rp}
                className={`${rp.className}${selectedID === t.id ? ' sdl-tasks-r5f3__active' : ''}`}
              >
                <td>
                  <strong>
                    {t.depth > 0 ? `↳ L${t.depth} · ` : ''}
                    {t.letterNumber}
                  </strong>
                  <small>{t.subject}</small>
                </td>
                <td>
                  <strong>{t.assigneeName}</strong>
                  <small>Dari {t.issuerName}</small>
                </td>
                <td>{dateOnly(t.dueDate)}</td>
                <td>
                  <span className={`r3c-status ${t.status}`}>{statusNames[t.status]}</span>
                </td>
                <td>
                  <span className={`r3d-sla ${t.slaStatus}`}>{slaNames[t.slaStatus]}</span>
                  <small>{reviewNames[t.reviewStatus]}</small>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
