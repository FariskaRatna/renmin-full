import type { Dispatch, SetStateAction } from 'react'
import type { User, Draft } from './tipe'

export function TabProfil({
  current,
  busy,
  draft,
  setDraft,
  reason,
  setReason,
}: {
  current: User
  busy: boolean
  draft: Draft
  setDraft: Dispatch<SetStateAction<Draft | null>>
  reason: string
  setReason: Dispatch<SetStateAction<string>>
}) {
  return (
    <div className="r2d3-form">
      <div className="r2d3-fields">
        <label>
          Username
          <input className="rm-input" readOnly value={current.username} />
        </label>
        <label>
          Nama tampilan
          <input
            className="rm-input"
            disabled={busy || current.protected}
            maxLength={160}
            value={draft.displayName}
            onChange={(e) => setDraft((d) => (d ? { ...d, displayName: e.target.value } : d))}
          />
        </label>
        <label className="r2d3-wide">
          Email OTP
          <input
            className="rm-input"
            type="email"
            disabled={busy || current.protected}
            maxLength={254}
            value={draft.email}
            onChange={(e) => setDraft((d) => (d ? { ...d, email: e.target.value } : d))}
          />
        </label>
      </div>
      <label className="r2d3-account-switch">
        <span>
          <strong>Status akun</strong>
          <small>{draft.active ? 'Akun dapat login sesuai kebijakan' : 'Akun tidak dapat login'}</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          disabled={busy || current.protected}
          checked={draft.active}
          onChange={(e) => setDraft((d) => (d ? { ...d, active: e.target.checked } : d))}
        />
      </label>
      {!current.protected && (
        <>
          <label className="r2d3-reason">
            Alasan perubahan *
            <textarea
              className="rm-input"
              minLength={8}
              maxLength={500}
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <p className="r2d3-helper">Perubahan nama, email, atau status akan mencabut sesi akun ini.</p>
        </>
      )}
    </div>
  )
}
