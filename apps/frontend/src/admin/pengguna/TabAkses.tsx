import type { Dispatch, SetStateAction } from 'react'
import type { User, Draft, Grant, Role, Unit } from './tipe'
import { scopes, blankGrant } from './konstanta'
import { localDateTime, humanUnit } from './format'

export function TabAkses({
  current,
  draft,
  busy,
  setDraft,
  updateGrant,
  safeRoles,
  units,
  reason,
  setReason,
}: {
  current: User
  draft: Draft
  busy: boolean
  setDraft: Dispatch<SetStateAction<Draft | null>>
  updateGrant: (i: number, next: Partial<Grant>) => void
  safeRoles: Role[]
  units: Unit[]
  reason: string
  setReason: Dispatch<SetStateAction<string>>
}) {
  return (
    <div className="r2d3-form">
      <p className="r2d3-helper">
        Setiap assignment adalah satu role pada satu unit dengan scope dan klasifikasi. Akses dokumen tetap diperiksa Go
        API per objek.
      </p>
      {!current.protected && (
        <>
          <div className="r2d3-grant-stack">
            {draft.grants.map((g, i) => (
              <div className="r2d3-grant" key={i}>
                <div className="r2d3-grant-head">
                  <strong>Assignment {i + 1}</strong>
                  <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    onClick={() => setDraft((d) => (d ? { ...d, grants: d.grants.filter((_, j) => j !== i) } : d))}
                  >
                    Hapus
                  </button>
                </div>
                <div className="r2d3-fields">
                  <label>
                    Role
                    <select
                      className="rm-input"
                      disabled={busy}
                      value={g.roleKey}
                      onChange={(e) => updateGrant(i, { roleKey: e.target.value })}
                    >
                      <option value="">Pilih role</option>
                      {safeRoles.map((r) => (
                        <option value={r.key} key={r.key}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Unit
                    <select
                      className="rm-input"
                      disabled={busy}
                      value={g.unitKey}
                      onChange={(e) => updateGrant(i, { unitKey: e.target.value })}
                    >
                      <option value="">Pilih unit</option>
                      {units
                        .filter((u) => u.active)
                        .map((u) => (
                          <option key={u.key} value={u.key}>
                            {u.name}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>
                <div className="r2d2-abac-field">
                  <span className="r2d2-abac-label">Cakupan data</span>
                  <div className="r2d2-choice-row">
                    {scopes.map((s) => (
                      <button
                        type="button"
                        key={s.key}
                        className={g.scope === s.key ? 'selected' : ''}
                        aria-pressed={g.scope === s.key}
                        disabled={busy}
                        onClick={() => updateGrant(i, { scope: s.key })}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="r2d2-abac-field">
                  <span className="r2d2-abac-label">Klasifikasi maksimum</span>
                  <div className="r2d2-choice-row">
                    {(['biasa', 'penting'] as const).map((k) => (
                      <button
                        type="button"
                        key={k}
                        className={g.classificationLimit === k ? 'selected' : ''}
                        aria-pressed={g.classificationLimit === k}
                        disabled={busy}
                        onClick={() => updateGrant(i, { classificationLimit: k })}
                      >
                        {k === 'biasa' ? 'Biasa' : 'Penting'}
                      </button>
                    ))}
                  </div>
                </div>
                <label>
                  Masa berlaku (opsional)
                  <input
                    type="datetime-local"
                    className="rm-input"
                    disabled={busy}
                    value={localDateTime(g.expiresAt)}
                    onChange={(e) =>
                      updateGrant(i, {
                        expiresAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                      })
                    }
                  />
                </label>
              </div>
            ))}
          </div>
          <button
            type="button"
            className="btn"
            disabled={busy || draft.grants.length >= 30}
            onClick={() => setDraft((d) => (d ? { ...d, grants: [...d.grants, { ...blankGrant }] } : d))}
          >
            ＋ Tambah Assignment
          </button>
          <label>
            Unit utama
            <select
              className="rm-input"
              disabled={busy}
              value={draft.primaryUnit}
              onChange={(e) => setDraft((d) => (d ? { ...d, primaryUnit: e.target.value } : d))}
            >
              <option value="">{draft.grants.length ? 'Pilih unit utama' : 'Tanpa unit'}</option>
              {[...new Set(draft.grants.map((g) => g.unitKey).filter(Boolean))].map((k) => (
                <option key={k} value={k}>
                  {humanUnit(k, units)}
                </option>
              ))}
            </select>
          </label>
          <label className="r2d3-reason">
            Alasan perubahan akses *
            <textarea
              className="rm-input"
              rows={2}
              minLength={8}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <p className="r2d3-helper">
            Simpan assignment akan mencabut session pengguna. Akses tidak otomatis berlaku ke semua dokumen unit.
          </p>
        </>
      )}
    </div>
  )
}
