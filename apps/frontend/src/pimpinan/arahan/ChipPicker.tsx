import { useState } from 'react'
import type { ChipOption } from './tipe'
import { initialsOf } from './format'

export function ChipPicker({
  ariaLabel,
  cap,
  placeholder,
  empty,
  options,
  picked,
  labelOf,
  disabled,
  onToggle,
}: {
  ariaLabel: string
  cap: string
  placeholder: string
  empty: string
  options: ChipOption[]
  picked: string[]
  labelOf: (key: string) => string
  disabled: boolean
  onToggle: (key: string) => void
}) {
  const [query, setQuery] = useState(''),
    [open, setOpen] = useState(false)
  const q = query.trim().toLowerCase()
  const available = options.filter(
    (o) => !picked.includes(o.key) && (!q || o.label.toLowerCase().includes(q) || o.detail.toLowerCase().includes(q)),
  )
  return (
    <div className="sdl-arahan__chip-area" role="group" aria-label={ariaLabel}>
      {picked.map((key) => {
        const label = labelOf(key)
        return (
          <span className="sdl-arahan__chip" key={key}>
            <span className="sdl-arahan__chip-avatar" aria-hidden="true">
              {initialsOf(label)}
            </span>
            <span title={label}>{label}</span>
            <button type="button" disabled={disabled} onClick={() => onToggle(key)} aria-label={`Lepas ${label}`}>
              ×
            </button>
          </span>
        )
      })}
      <div className="sdl-arahan__picker-wrap">
        <input
          className="sdl-arahan__search"
          value={query}
          disabled={disabled}
          placeholder={placeholder}
          aria-label={placeholder}
          onFocus={() => setOpen(true)}
          onChange={(e: { target: { value: string } }) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          onKeyDown={(e: { key: string }) => {
            if (e.key === 'Escape') setOpen(false)
          }}
        />
        {open && !disabled && (
          <div className="sdl-arahan__picker" role="listbox" aria-label={ariaLabel}>
            <div className="sdl-arahan__picker-cap">{cap}</div>
            {available.length === 0 ? (
              <p className="sdl-arahan__no-people">{empty}</p>
            ) : (
              available.map((o) => (
                <button
                  type="button"
                  role="option"
                  aria-selected={false}
                  className="sdl-arahan__candidate"
                  key={o.key}
                  disabled={Boolean(o.blocked)}
                  onClick={() => {
                    onToggle(o.key)
                    setQuery('')
                  }}
                >
                  <span className="sdl-arahan__candidate-avatar" aria-hidden="true">
                    {initialsOf(o.label)}
                  </span>
                  <span>
                    <strong>{o.label}</strong>
                    <small>{o.blocked || o.detail}</small>
                  </span>
                  <span className="sdl-arahan__candidate-plus" aria-hidden="true">
                    ＋
                  </span>
                </button>
              ))
            )}
            <button type="button" className="sdl-arahan__picker-close" onClick={() => setOpen(false)}>
              Tutup
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
