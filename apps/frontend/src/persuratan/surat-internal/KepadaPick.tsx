import { useState } from 'react'
import type { UnitKey } from './tipe'
import { KEPADA_INTERNAL } from './konstanta'

export function KepadaPick({
  label,
  value,
  onChange,
  kecuali,
  className,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  kecuali?: UnitKey
  className?: string
}) {
  const opsi = KEPADA_INTERNAL.filter((x) => !(kecuali && x.units.length === 1 && x.units[0] === kecuali))
  const standar = opsi.some((x) => x.label === value)
  const [lain, setLain] = useState(!standar && value.trim() !== '')
  return (
    <label className={className}>
      <span>{label}</span>
      <select
        value={lain ? '__lain' : standar ? value : ''}
        onChange={(e) => {
          const v = e.target.value
          if (v === '__lain') {
            setLain(true)
            onChange(standar ? '' : value)
          } else {
            setLain(false)
            onChange(v)
          }
        }}
      >
        <option value="">— Pilih tujuan —</option>
        <optgroup label="Internal Bagrenmin (bisa dikirim lewat aplikasi)">
          {opsi.map((x) => (
            <option key={x.label} value={x.label}>
              {x.label}
            </option>
          ))}
        </optgroup>
        <option value="__lain">Lainnya / eksternal (ketik)…</option>
      </select>
      {lain && (
        <input
          value={value}
          maxLength={200}
          placeholder="mis. Karorenmin Polri"
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      <small>
        {lain
          ? 'Tujuan di luar daftar internal; tidak dikirim lewat aplikasi.'
          : standar
            ? 'Tujuan internal: setelah disetujui, unitnya otomatis tercentang saat Kirim ke unit internal.'
            : ''}
      </small>
    </label>
  )
}
