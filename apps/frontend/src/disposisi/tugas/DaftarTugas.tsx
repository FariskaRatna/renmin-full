import type { Dispatch, SetStateAction } from 'react'
import type { OwnerFilter, StatusFilter, Task, IncomingLetter, DirectiveRow } from './tipe'
import { dateOnly } from './format'
import { SaringanTugas } from './SaringanTugas'
import { TabelTugas } from './TabelTugas'

export function DaftarTugas({
  loadState,
  totalRows,
  workspaceTab,
  busy,
  refresh,
  fromDate,
  toDate,
  summary,
  query,
  setQuery,
  ownerFilter,
  setOwnerFilter,
  statusFilter,
  setStatusFilter,
  sortOrder,
  setSortOrder,
  setFromDate,
  setToDate,
  pageSize,
  setPageSize,
  items,
  hasAnyRow,
  lettersShown,
  onOpenLetter,
  directivesShown,
  openDisposition,
  openDispo,
  displayed,
  openDetail,
  selectedID,
  pageStart,
  pageEnd,
  safePage,
  setPage,
  pageCount,
}: {
  loadState: 'loading' | 'ready' | 'error'
  totalRows: number
  workspaceTab: 'mine' | 'review' | undefined
  busy: boolean
  refresh: () => Promise<void>
  fromDate: string
  toDate: string
  summary: { pending: number; overdue: number; limited: boolean }
  query: string
  setQuery: Dispatch<SetStateAction<string>>
  ownerFilter: OwnerFilter
  setOwnerFilter: Dispatch<SetStateAction<OwnerFilter>>
  statusFilter: StatusFilter
  setStatusFilter: Dispatch<SetStateAction<StatusFilter>>
  sortOrder: 'latest' | 'due'
  setSortOrder: Dispatch<SetStateAction<'latest' | 'due'>>
  setFromDate: Dispatch<SetStateAction<string>>
  setToDate: Dispatch<SetStateAction<string>>
  pageSize: number
  setPageSize: Dispatch<SetStateAction<number>>
  items: Task[]
  hasAnyRow: boolean
  lettersShown: IncomingLetter[]
  onOpenLetter: ((incomingID: string) => void) | undefined
  directivesShown: DirectiveRow[]
  openDisposition: (d: DirectiveRow) => Promise<void>
  openDispo: DirectiveRow | null
  displayed: Task[]
  openDetail: (id: string, resetForm?: boolean) => Promise<void>
  selectedID: string
  pageStart: number
  pageEnd: number
  safePage: number
  setPage: Dispatch<SetStateAction<number>>
  pageCount: number
}) {
  return (
    <section className="panel sdl-tasks-r5f3__panel" aria-label="Daftar tugas disposisi">
      <div className="sdl-tasks-r5f11__toolbar">
        <div>
          <strong>{loadState === 'ready' ? `${totalRows} tugas` : 'Daftar tugas'}</strong>
          <span>
            {workspaceTab === 'mine'
              ? 'Ditugaskan kepada Anda'
              : workspaceTab === 'review'
                ? 'Hasil yang memerlukan keputusan Anda'
                : 'Tugas yang dapat Anda akses'}
          </span>
        </div>
        <button type="button" className="btn" disabled={busy || loadState === 'loading'} onClick={() => void refresh()}>
          {loadState === 'loading' ? 'Memuat...' : 'Perbarui'}
        </button>
      </div>
      <p className="sdl-tasks-r5f3__limit">
        {fromDate && toDate
          ? `Rentang tanggal surat ${dateOnly(fromDate)} sampai ${dateOnly(toDate)}.`
          : 'Menampilkan surat bertanggal 15 hari ke belakang sampai 15 hari ke depan yang belum selesai. Yang sudah disetujui tercatat di menu Arsip.'}
      </p>
      {summary.limited && (
        <p className="sdl-tasks-r5f3__limit">
          Menampilkan maksimal 200 tugas terbaru. Ringkasan pencarian dan jumlah review hanya mencakup data yang
          ditampilkan.
        </p>
      )}
      <SaringanTugas
        query={query}
        setQuery={setQuery}
        workspaceTab={workspaceTab}
        ownerFilter={ownerFilter}
        setOwnerFilter={setOwnerFilter}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        sortOrder={sortOrder}
        setSortOrder={setSortOrder}
        fromDate={fromDate}
        toDate={toDate}
        setFromDate={setFromDate}
        setToDate={setToDate}
        pageSize={pageSize}
        setPageSize={setPageSize}
      />
      {loadState === 'loading' && !items.length ? (
        <div className="sdl-tasks-r5f3__empty" role="status">
          Memuat tugas...
        </div>
      ) : loadState === 'error' ? (
        <div className="sdl-tasks-r5f3__empty" role="alert">
          <strong>Daftar tugas belum tersedia.</strong>
          <p>Periksa sesi dan coba kembali.</p>
          <button type="button" className="btn" onClick={() => void refresh()}>
            Coba Lagi
          </button>
        </div>
      ) : totalRows === 0 ? (
        <div className="sdl-tasks-r5f3__empty">
          <strong>{hasAnyRow ? 'Tidak ada tugas sesuai filter' : 'Belum ada surat atau tugas disposisi'}</strong>
          <p>
            {hasAnyRow
              ? 'Coba ubah pencarian atau filter.'
              : 'Surat yang ditujukan kepada Anda akan muncul di sini begitu didistribusikan.'}
          </p>
        </div>
      ) : (
        <TabelTugas
          lettersShown={lettersShown}
          onOpenLetter={onOpenLetter}
          directivesShown={directivesShown}
          openDisposition={openDisposition}
          openDispo={openDispo}
          displayed={displayed}
          openDetail={openDetail}
          busy={busy}
          selectedID={selectedID}
        />
      )}
      {loadState === 'ready' && totalRows > 0 && (
        <div className="sdl-tasks-r5f3__pager">
          <span>
            Menampilkan {pageStart + 1}–{Math.min(pageEnd, totalRows)} dari {totalRows}
          </span>
          <div>
            <button type="button" className="btn" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>
              Sebelumnya
            </button>
            <span aria-live="polite">
              Halaman {safePage} dari {pageCount}
            </span>
            <button
              type="button"
              className="btn"
              disabled={safePage >= pageCount}
              onClick={() => setPage(safePage + 1)}
            >
              Berikutnya
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
