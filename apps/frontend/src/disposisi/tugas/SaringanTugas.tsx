import type { Dispatch, SetStateAction } from 'react'
import type { OwnerFilter, StatusFilter } from './tipe'

export function SaringanTugas({
  query,
  setQuery,
  workspaceTab,
  ownerFilter,
  setOwnerFilter,
  statusFilter,
  setStatusFilter,
  sortOrder,
  setSortOrder,
  fromDate,
  toDate,
  setFromDate,
  setToDate,
  pageSize,
  setPageSize,
}: {
  query: string
  setQuery: Dispatch<SetStateAction<string>>
  workspaceTab: 'mine' | 'review' | undefined
  ownerFilter: OwnerFilter
  setOwnerFilter: Dispatch<SetStateAction<OwnerFilter>>
  statusFilter: StatusFilter
  setStatusFilter: Dispatch<SetStateAction<StatusFilter>>
  sortOrder: 'latest' | 'due'
  setSortOrder: Dispatch<SetStateAction<'latest' | 'due'>>
  fromDate: string
  toDate: string
  setFromDate: Dispatch<SetStateAction<string>>
  setToDate: Dispatch<SetStateAction<string>>
  pageSize: number
  setPageSize: Dispatch<SetStateAction<number>>
}) {
  return (
    <div className="sdl-tasks-r5f3__filters">
      <label>
        <span className="sdl-sr-only">Cari tugas</span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari nomor surat, perihal atau petugas"
          aria-label="Cari tugas"
        />
      </label>
      {!workspaceTab && (
        <label>
          <span className="sdl-sr-only">Kelompok tugas</span>
          <select
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value as OwnerFilter)}
            aria-label="Kelompok tugas"
          >
            <option value="all">Semua Tugas</option>
            <option value="mine">Ditugaskan ke Saya</option>
            <option value="issued">Saya Terbitkan</option>
          </select>
        </label>
      )}
      {workspaceTab !== 'review' && (
        <label>
          <span className="sdl-sr-only">Status tugas</span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            aria-label="Status tugas"
          >
            <option value="all">Semua Status</option>
            <option value="pending">Menunggu Diterima</option>
            <option value="in_progress">Dalam Proses</option>
            <option value="completed">Selesai</option>
            <option value="awaiting_review">Menunggu Review</option>
          </select>
        </label>
      )}
      <label>
        <span className="sdl-sr-only">Urutkan tugas</span>
        <select
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value as 'latest' | 'due')}
          aria-label="Urutkan tugas"
        >
          <option value="latest">Terbaru</option>
          <option value="due">Tenggat terdekat</option>
        </select>
      </label>
      <label>
        <span className="sdl-sr-only">Tanggal surat dari</span>
        <input
          type="date"
          value={fromDate}
          max={toDate || undefined}
          onChange={(e) => setFromDate(e.target.value)}
          aria-label="Tanggal surat dari"
        />
      </label>
      <label>
        <span className="sdl-sr-only">Tanggal surat sampai</span>
        <input
          type="date"
          value={toDate}
          min={fromDate || undefined}
          onChange={(e) => setToDate(e.target.value)}
          aria-label="Tanggal surat sampai"
        />
      </label>
      {(fromDate || toDate) && (
        <button
          type="button"
          className="btn"
          onClick={() => {
            setFromDate('')
            setToDate('')
          }}
        >
          Hapus Rentang
        </button>
      )}
      <label>
        <span className="sdl-sr-only">Jumlah data per halaman</span>
        <select
          value={pageSize}
          onChange={(e) => setPageSize(Number(e.target.value))}
          aria-label="Jumlah data per halaman"
        >
          <option value={5}>5 per halaman</option>
          <option value={10}>10 per halaman</option>
          <option value={50}>50 per halaman</option>
          <option value={100}>100 per halaman</option>
        </select>
      </label>
    </div>
  )
}
