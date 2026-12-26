import { useState, useEffect } from 'react'
import { labelNomor } from '../SumdaBersama'
import type { PersonelCari } from './tipe'
import { api } from './api'

export function CariPersonel({
  onPilih,
  statusAktif,
  multi = false,
  terpilih = [],
}: {
  onPilih: (p: PersonelCari) => void
  statusAktif: boolean
  multi?: boolean
  terpilih?: string[]
}) {
  const [cari, setCari] = useState('')
  const [hasil, setHasil] = useState<PersonelCari[]>([])
  useEffect(() => {
    const t = setTimeout(() => {
      const term = cari.trim()
      if (term.length < 2) {
        setHasil([])
        return
      }
      api<{ items: PersonelCari[] }>(
        `/personel?${new URLSearchParams({ q: term, size: '10', ...(statusAktif ? { status: 'Aktif' } : {}) })}`,
      )
        .then((r) => setHasil(r.items.slice(0, 10)))
        .catch(() => setHasil([]))
    }, 300)
    return () => clearTimeout(t)
  }, [cari, statusAktif])
  return (
    <>
      <input
        type="search"
        value={cari}
        placeholder="Ketik nama, NRP, atau NIP (min. 2 huruf)…"
        onChange={(e) => setCari(e.target.value)}
      />
      {hasil.length > 0 && (
        <ul className="sdl-karier__hasil" role="listbox" aria-label="Hasil pencarian personel">
          {hasil.map((p) => {
            const sudah = terpilih.includes(p.id)
            return (
              <li key={p.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={sudah}
                  disabled={sudah}
                  onClick={() => {
                    onPilih(p)
                    if (!multi) setHasil([])
                  }}
                >
                  <strong>{p.nama}</strong> <span className="sdl-sumda__mono">{labelNomor(p)}</span>
                  <small>{sudah ? 'dipilih' : p.status}</small>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
