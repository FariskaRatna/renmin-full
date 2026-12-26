import type { FormEvent, Dispatch, SetStateAction } from 'react'
import type { DefinisiRegister, Kind, ArsipSource } from './tipe'
import { Icon } from './Ikon'

export function ToolbarRegister({
  searchRecords,
  search,
  setSearch,
  def,
  busy,
  kind,
  source,
  setSource,
  sort,
  setSort,
  run,
  load,
  appliedSearch,
  resetSearch,
}: {
  searchRecords: (e: FormEvent<HTMLFormElement>) => void
  search: string
  setSearch: Dispatch<SetStateAction<string>>
  def: DefinisiRegister
  busy: boolean
  kind: Kind
  source: ArsipSource
  setSource: Dispatch<SetStateAction<ArsipSource>>
  sort: 'latest' | 'az'
  setSort: Dispatch<SetStateAction<'latest' | 'az'>>
  run: (action: () => Promise<void>, message: string) => Promise<void>
  load: (q?: string, src?: ArsipSource) => Promise<void>
  appliedSearch: string
  resetSearch: () => void
}) {
  return (
    <div className="sumda-toolbar">
      <form className="sumda-search" onSubmit={searchRecords} role="search">
        <Icon name="search" size={18} />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          maxLength={100}
          aria-label={`Cari ${def.singular}`}
          placeholder={`Cari ${def.code.toLowerCase()}, nama...`}
        />
        <button type="submit" disabled={busy}>
          {busy ? 'Memuat...' : 'Cari'}
        </button>
      </form>
      <div className="sumda-toolbar-controls">
        {kind === 'arsip' && (
          <>
            <label className="sumda-sort-label" htmlFor="urmin-arsip-source">
              Kategori
            </label>
            <select
              id="urmin-arsip-source"
              value={source}
              onChange={(e) => setSource(e.target.value as ArsipSource)}
              aria-label="Kategori arsip"
            >
              <option value="">Semua Arsip</option>
              <option value="manual">Input Manual</option>
              <option value="surat_keluar">Dari Surat Keluar</option>
              <option value="disposisi">Dari Disposisi (lama)</option>
            </select>
          </>
        )}
        <label className="sumda-sort-label" htmlFor={`urmin-sort-${kind}`}>
          Urutkan
        </label>
        <select
          id={`urmin-sort-${kind}`}
          value={sort}
          onChange={(e) => setSort(e.target.value as 'latest' | 'az')}
          aria-label="Urutan daftar"
        >
          <option value="latest">Terbaru</option>
          <option value="az">Nama A–Z</option>
        </select>
        <button
          className="sumda-icon-button"
          type="button"
          onClick={() => {
            void run(() => load(appliedSearch), '')
          }}
          disabled={busy}
          title="Muat ulang"
          aria-label="Muat ulang"
        >
          <Icon name="refresh" size={18} />
        </button>
        {(appliedSearch || search) && (
          <button className="sumda-button sumda-button-quiet" type="button" onClick={resetSearch} disabled={busy}>
            Reset
          </button>
        )}
      </div>
    </div>
  )
}
