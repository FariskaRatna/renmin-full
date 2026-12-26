import type { Dispatch, SetStateAction, FormEvent, ChangeEvent } from 'react'
import { type PagerState, Pager } from '../../umum/Pagination'
import type { Unit, LoadState, RecordItem } from './tipe'
import { units } from './konstanta'
import { dateLabel } from './format'

export function DaftarBerkas({
  unit,
  showNew,
  busy,
  setSubmittedQuery,
  query,
  refreshRecords,
  setQuery,
  classFilter,
  setClassFilter,
  listState,
  submittedQuery,
  limited,
  visibleRecords,
  pagedRecords,
  selectedID,
  setEditor,
  refreshDetail,
  pager,
}: {
  unit: Unit
  showNew: () => void
  busy: boolean
  setSubmittedQuery: Dispatch<SetStateAction<string>>
  query: string
  refreshRecords: (searchTerm: string) => Promise<void>
  setQuery: Dispatch<SetStateAction<string>>
  classFilter: string
  setClassFilter: Dispatch<SetStateAction<string>>
  listState: LoadState
  submittedQuery: string
  limited: boolean
  visibleRecords: RecordItem[]
  pagedRecords: RecordItem[]
  selectedID: string
  setEditor: Dispatch<SetStateAction<boolean>>
  refreshDetail: (id: string) => Promise<void>
  pager: PagerState
}) {
  return (
    <section className="panel sdl-work-register">
      <header className="sdl-work-register__header">
        <div>
          <h2>Daftar Berkas</h2>
          <p>Kelola dokumen dan penugasan internal {units[unit]}.</p>
        </div>
        <button type="button" className="btn primary" onClick={showNew} disabled={busy}>
          + Tambah Berkas
        </button>
      </header>
      <form
        className="sdl-work-r5f4__filters"
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault()
          setSubmittedQuery(query)
          void refreshRecords(query)
        }}
      >
        <label className="sdl-work-r5f4__search">
          <span className="sdl-sr-only">Cari berkas</span>
          <input
            aria-label="Cari berkas"
            value={query}
            maxLength={120}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setQuery(e.target.value)}
            placeholder="Cari judul atau kategori…"
          />
        </label>
        <label>
          <span className="sdl-sr-only">Klasifikasi</span>
          <select
            aria-label="Filter klasifikasi"
            value={classFilter}
            onChange={(e: ChangeEvent<HTMLSelectElement>) => setClassFilter(e.target.value)}
          >
            <option value="semua">Semua Klasifikasi</option>
            <option value="biasa">Biasa</option>
            <option value="penting">Penting</option>
          </select>
        </label>
        <button className="btn" type="submit" disabled={listState === 'loading'}>
          Cari
        </button>
        <button
          className="btn"
          type="button"
          disabled={listState === 'loading'}
          onClick={() => {
            setQuery('')
            setSubmittedQuery('')
            setClassFilter('semua')
            void refreshRecords('')
          }}
        >
          Reset
        </button>
        <button
          className="btn"
          type="button"
          disabled={listState === 'loading'}
          onClick={() => void refreshRecords(submittedQuery)}
        >
          Muat Ulang
        </button>
      </form>
      {limited && (
        <p className="sdl-work-r5f4__limit">
          Daftar dibatasi pada 200 berkas terbaru yang dapat diakses dari hasil pencarian. Gunakan pencarian untuk
          mempersempit data.
        </p>
      )}
      {listState === 'loading' ? (
        <div className="sdl-work-empty" role="status">
          Memuat berkas…
        </div>
      ) : listState === 'error' ? (
        <div className="sdl-work-empty">
          <strong>Daftar belum dapat dimuat.</strong>
          <button className="btn" type="button" onClick={() => void refreshRecords(submittedQuery)}>
            Coba Lagi
          </button>
        </div>
      ) : visibleRecords.length === 0 ? (
        <div className="sdl-work-empty">
          <strong>Belum ada berkas yang sesuai</strong>
          <p>Periksa pencarian atau tambahkan berkas baru.</p>
          <button type="button" className="btn" onClick={showNew}>
            Tambah Berkas
          </button>
        </div>
      ) : (
        <div className="sdl-work-records">
          {pagedRecords.map((item) => (
            <button
              type="button"
              key={item.id}
              className={`sdl-work-record ${selectedID === item.id ? 'is-selected' : ''}`}
              aria-pressed={selectedID === item.id}
              disabled={busy}
              onClick={() => {
                setEditor(false)
                void refreshDetail(item.id)
              }}
            >
              <span className="sdl-work-record__icon" aria-hidden="true">
                ▤
              </span>
              <span className="sdl-work-record__copy">
                <strong>{item.title}</strong>
                <small>
                  {item.category} · {dateLabel(item.createdAt)}
                </small>
              </span>
              <span
                className={`sdl-work-r5f4__classification ${item.classification === 'penting' ? 'is-important' : ''}`}
              >
                {item.classification === 'penting' ? 'Penting' : 'Biasa'}
              </span>
              <span className="sdl-work-record__arrow" aria-hidden="true">
                →
              </span>
            </button>
          ))}
        </div>
      )}
      <Pager pager={pager} label="berkas" />
    </section>
  )
}
