import type { Status, Jenis, Nilai, Rank, OpsiMaster } from './tipe'
import { FIELD, FIELD_LABEL } from './konstanta'
import { opsiPangkat } from './api'

export function StatusBadge({ status }: { status: Status }) {
  return <span className={`sdl-karier__status is-${status.toLowerCase()}`}>{status}</span>
}

export function NilaiFields({
  jenis,
  jenisPersonel,
  v,
  set,
  ranks,
  opsi,
  tetap = {},
}: {
  jenis: Jenis
  jenisPersonel: string
  v: Nilai
  set: (k: keyof Nilai, x: string) => void
  ranks: Rank[]
  opsi: OpsiMaster | null
  tetap?: Partial<Nilai>
}) {
  return (
    <>
      {FIELD[jenis].map((f) => (
        <label key={f}>
          <span>
            {FIELD_LABEL[f]} baru{(jenis === 'UKP' || jenis === 'PENYESUAIAN_JABATAN') && <b aria-hidden="true"> *</b>}
          </span>
          {f === 'pangkat' ? (
            <select value={v.pangkat} onChange={(e) => set('pangkat', e.target.value)}>
              <option value="">— Pilih —</option>
              {opsiPangkat(jenisPersonel, ranks).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          ) : (
            <select value={v[f]} onChange={(e) => set(f, e.target.value)}>
              <option value="">— Pilih —</option>
              {tetap[f] && !(opsi?.[f] ?? []).some((o) => o.name === tetap[f]) && (
                <option value={tetap[f]}>{tetap[f]} (data lama)</option>
              )}
              {(opsi?.[f] ?? []).map((o) => (
                <option key={o.code} value={o.name}>
                  {o.name}
                </option>
              ))}
            </select>
          )}
        </label>
      ))}
    </>
  )
}
