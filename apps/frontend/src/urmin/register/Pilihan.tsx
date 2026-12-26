import { useState, useRef, useEffect } from 'react'
import { SearchSelect } from '../../umum/SearchSelect'
import type { Field, KodeArsip } from './tipe'
import { Icon } from './Ikon'
import { call } from './api'

export function MultiPick({ field, value, onChange }: { field: Field; value: string; onChange: (v: string) => void }) {
  const [term, setTerm] = useState('')
  const picked = value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const choices = field.choices || []
  const stale = picked.filter((p) => !choices.includes(p))
  const toggle = (choice: string) => {
    const next = picked.includes(choice) ? picked.filter((x) => x !== choice) : [...picked, choice]
    onChange([...choices.filter((c) => next.includes(c)), ...stale.filter((c) => next.includes(c))].join(', '))
  }
  const needle = term.trim().toLocaleLowerCase('id-ID')
  const shown = [...choices, ...stale].filter((c) => !needle || c.toLocaleLowerCase('id-ID').includes(needle))
  return (
    <div className="sumda-field sumda-field-wide">
      <span>{field.label}</span>
      {choices.length > 5 && (
        <div className="sdl-multipick__search">
          <Icon name="search" size={15} />
          <input
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder={`Cari ${field.label.toLowerCase()}...`}
            maxLength={100}
            aria-label={`Cari ${field.label}`}
          />
        </div>
      )}
      <div className="sdl-multipick" role="group" aria-label={field.label}>
        {shown.length === 0 && <small className="sdl-multipick__hint">Tidak ada yang cocok.</small>}
        {shown.map((choice) => {
          const on = picked.includes(choice)
          return (
            <button
              type="button"
              key={choice}
              className={`sdl-multipick__chip${on ? ' is-on' : ''}`}
              aria-pressed={on}
              onClick={() => toggle(choice)}
            >
              <Icon name={on ? 'check' : 'plus'} size={15} /> {choice}
              {stale.includes(choice) ? ' (nilai lama)' : ''}
            </button>
          )
        })}
      </div>
      <small className="sdl-multipick__hint">
        {picked.length === 0
          ? 'Belum ada yang dipilih. Boleh lebih dari satu.'
          : `${picked.length} dipilih: ${picked.join(', ')}`}
      </small>
    </div>
  )
}

export function KodeArsipPick({
  field,
  value,
  onChange,
}: {
  field: Field
  value: string
  onChange: (v: string) => void
}) {
  const [term, setTerm] = useState('')
  const [hits, setHits] = useState<KodeArsip[]>([])
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [open, setOpen] = useState(false)
  const seq = useRef(0)

  useEffect(() => {
    const needle = term.trim()
    if (!open || needle.length < 2) {
      setHits([])
      setState('idle')
      return
    }
    const mine = ++seq.current
    const timer = setTimeout(() => {
      setState('loading')
      call<{ items: KodeArsip[]; limited: boolean }>(`/api/v1/urmin/kode-arsip/?q=${encodeURIComponent(needle)}`)
        .then((d) => {
          if (seq.current === mine) {
            setHits(d.items)
            setState('idle')
          }
        })
        .catch(() => {
          if (seq.current === mine) {
            setHits([])
            setState('error')
          }
        })
    }, 250)
    return () => clearTimeout(timer)
  }, [term, open])

  return (
    <label className="sumda-field sumda-field-wide">
      <span>{field.label}</span>
      {value ? (
        <div className="sdl-kodearsip__picked">
          <strong>{value}</strong>
          <button
            type="button"
            className="sumda-button sumda-button-quiet"
            onClick={() => {
              onChange('')
              setOpen(true)
              setTerm('')
            }}
          >
            Ganti
          </button>
        </div>
      ) : (
        <>
          <input
            value={term}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setTerm(e.target.value)
              setOpen(true)
            }}
            placeholder={field.placeholder || ''}
            maxLength={100}
          />
          {open && term.trim().length >= 2 && (
            <div className="sdl-kodearsip__hits">
              {state === 'loading' ? (
                <small>Mencari...</small>
              ) : state === 'error' ? (
                <small>Daftar kode belum bisa dimuat.</small>
              ) : hits.length === 0 ? (
                <small>Tidak ada kode yang cocok.</small>
              ) : (
                hits.slice(0, 12).map((h) => (
                  <button
                    type="button"
                    key={h.code}
                    onClick={() => {
                      onChange(h.code)
                      setOpen(false)
                    }}
                  >
                    <strong>{h.code}</strong>
                    <span>{h.name}</span>
                  </button>
                ))
              )}
            </div>
          )}
          <small className="sdl-kodearsip__hint">
            Ketik minimal 2 huruf nama perkaranya. Kode inilah yang masuk ke nomor surat.
          </small>
        </>
      )}
    </label>
  )
}

export function JenisSuratPick({
  field,
  value,
  onChange,
}: {
  field: Field
  value: string
  onChange: (v: string) => void
}) {
  const [items, setItems] = useState<{ code: string; name: string }[]>([])
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    call<{ items: { code: string; name: string }[] }>('/api/v1/urmin/jenis-surat/')
      .then((d) => {
        if (live) setItems(d.items)
      })
      .catch(() => {
        if (live) setFailed(true)
      })
    return () => {
      live = false
    }
  }, [])
  return (
    <label className="sumda-field">
      <span>{field.label}</span>
      <SearchSelect
        value={value}
        onChange={onChange}
        placeholder="Pilih jenis surat"
        ariaLabel={field.label}
        options={items.map((i) => ({ value: i.code, label: `${i.code} — ${i.name}` }))}
      />
      <small className="sdl-kodearsip__hint">
        {failed
          ? 'Daftar jenis surat belum bisa dimuat.'
          : items.length === 0
            ? 'Belum ada jenis surat. Superadmin dapat menambahkannya di Master Data.'
            : 'Kode inilah yang masuk ke nomor surat.'}
      </small>
    </label>
  )
}
