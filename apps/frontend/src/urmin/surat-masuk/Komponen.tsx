import type { Derajat } from './tipe'
import { derajatLabel, waitingDays, statusTone, waitingLabel } from './format'
import { routeLabels, REMIND_AFTER_DAYS, listLabels } from './konstanta'

export function DerajatTag({ value }: { value: Derajat }) {
  return (
    <span className={`sm-derajat ${value}`} title={value === 'kilat' ? 'Perlu penanganan segera' : 'Penanganan normal'}>
      {derajatLabel(value).toUpperCase()}
    </span>
  )
}

export function StatusCell({
  workflow,
  registerStatus,
  since,
  mine,
}: {
  workflow?: string
  registerStatus: string
  since?: string
  mine: boolean
}) {
  const full = routeLabels[workflow || ''] || (registerStatus === 'draft' ? 'Draft' : 'Terdaftar')
  if (mine)
    return (
      <div className="sm-status">
        <span
          className="sm-badge tone-warn"
          title={`${full}. Surat ini ditujukan kepada Anda dan belum dikonfirmasi diterima.`}
        >
          Perlu Tindakan Anda
        </span>
      </div>
    )
  const days = workflow === 'awaiting_kabag' ? waitingDays(since) : null
  const overdue = days !== null && days >= REMIND_AFTER_DAYS
  const label = listLabels[workflow || ''] || (registerStatus === 'draft' ? 'Draft' : 'Terdaftar')
  return (
    <div className="sm-status">
      <span
        className={`sm-badge tone-${statusTone(workflow, registerStatus)}`}
        title={
          days !== null
            ? `${full}. Diajukan ${waitingLabel(days)} lalu${overdue ? '; pertimbangkan untuk mengingatkan.' : '.'}`
            : full
        }
      >
        {label}
      </span>
      {days !== null && days >= 1 && (
        <span className={`sm-meta${overdue ? ' is-overdue' : ''}`}>Menunggu {waitingLabel(days)}</span>
      )}
    </div>
  )
}

export function RowIcon({ d }: { d: 'info' | 'upload' }) {
  return (
    <svg
      aria-hidden="true"
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {d === 'info' ? (
        <>
          <circle cx="12" cy="12" r="10" />
          <path d="M12 11v6m0-10h.01" />
        </>
      ) : (
        <path d="M12 16V3m-5 5 5-5 5 5M4 16v4h16v-4" />
      )}
    </svg>
  )
}
