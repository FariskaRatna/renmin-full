import type { Dispatch, SetStateAction } from 'react'
import type { User, Paur, Unit } from './tipe'
import { humanUnit } from './format'

export function TabPaur({
  busy,
  paurDraft,
  setPaurDraft,
  paurChoices,
  current,
  units,
  reason,
  setReason,
}: {
  busy: boolean
  paurDraft: { paurKey: string; isHead: boolean }
  setPaurDraft: Dispatch<SetStateAction<{ paurKey: string; isHead: boolean }>>
  paurChoices: (u: User) => Paur[]
  current: User
  units: Unit[]
  reason: string
  setReason: Dispatch<SetStateAction<string>>
}) {
  return (
    <div className="r2d3-form">
      <p className="r2d3-helper">
        Paur hanya menentukan siapa yang ikut menerima arahan Kabagrenmin saat Paur itu dipilih. Ia tidak menambah atau
        mengurangi akses dokumen.
      </p>
      <div className="r2d3-fields">
        <label>
          Paur
          <select
            className="rm-input"
            disabled={busy}
            value={paurDraft.paurKey}
            onChange={(e) =>
              setPaurDraft((d) => ({
                paurKey: e.target.value,
                isHead: e.target.value ? d.isHead : false,
              }))
            }
          >
            <option value="">Tidak masuk Paur</option>
            {paurChoices(current).map((p) => (
              <option key={p.key} value={p.key}>
                {p.label} · {humanUnit(p.unit, units)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="r2d3-account-switch">
        <span>
          <strong>Kepala Paur</strong>
          <small>{paurDraft.paurKey ? 'Ditandai sebagai kepala Paur ini.' : 'Pilih Paur terlebih dahulu.'}</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          disabled={busy || !paurDraft.paurKey}
          checked={paurDraft.isHead}
          onChange={(e) => setPaurDraft((d) => ({ ...d, isHead: e.target.checked }))}
        />
      </label>
      <label className="r2d3-reason">
        Alasan perubahan *
        <textarea
          className="rm-input"
          rows={2}
          minLength={8}
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
    </div>
  )
}
