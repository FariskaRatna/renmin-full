import type { Dispatch, SetStateAction } from 'react'
import { type PagerState, Pager } from '../../umum/Pagination'
import { clickRow } from '../../umum/ClickableRow'
import type { Item } from './tipe'
import { DerajatTag, StatusCell, RowIcon } from './Komponen'
import { readableDate } from './format'

export function DaftarSurat({
  setFilter,
  search,
  setSearch,
  beginUpload,
  detail,
  isKabagrenmin,
  canCreate,
  busy,
  beginCreate,
  limited,
  pagedList,
  open,
  setError,
  selected,
  workflowStatuses,
  workflowSince,
  awaitingIds,
  pager,
  loading,
  list,
}: {
  setFilter: Dispatch<SetStateAction<string>>
  search: string
  setSearch: Dispatch<SetStateAction<string>>
  beginUpload: (id?: string) => void
  detail: Item | null
  isKabagrenmin: boolean
  canCreate: boolean
  busy: boolean
  beginCreate: () => void
  limited: boolean
  pagedList: Item[]
  open: (id: string) => Promise<void>
  setError: Dispatch<SetStateAction<string>>
  selected: string | null
  workflowStatuses: Record<string, string>
  workflowSince: Record<string, string>
  awaitingIds: Set<string>
  pager: PagerState
  loading: boolean
  list: Item[]
}) {
  return (
    <section className="panel sm-panel">
      <div className="sm-toolbar sdl-sm-r5f6__toolbar">
        <form
          className="sm-search"
          onSubmit={(e) => {
            e.preventDefault()
            setFilter(search)
          }}
        >
          <input
            className="rm-input"
            aria-label="Cari surat masuk"
            placeholder="Cari nomor, asal, perihal"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            maxLength={100}
          />
          <button className="btn" type="submit">
            Cari
          </button>
        </form>
        <div className="sdl-sm-r5f6__toolbar-actions">
          <button
            type="button"
            className="btn"
            onClick={() => beginUpload(detail?.status === 'registered' ? detail.id : undefined)}
          >
            Upload Lampiran
          </button>
          {!isKabagrenmin && (
            <button
              className="btn primary"
              disabled={!canCreate || busy}
              title={canCreate ? 'Buat draft surat masuk' : 'Tidak ada izin membuat surat'}
              onClick={beginCreate}
            >
              + Tambah Surat
            </button>
          )}
        </div>
      </div>
      {limited && (
        <p className="sm-hint">
          Daftar dibatasi 200 surat terbaru sesuai akses akun. Surat lama dapat dicari melalui kolom pencarian.
        </p>
      )}
      <div className="table-scroll">
        <table className="data-table sm-table">
          <thead>
            <tr>
              <th>Agenda</th>
              <th>Nomor Surat</th>
              <th>Surat Dari</th>
              <th>Tanggal Surat</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {pagedList.map((i) => {
              const rowProps = clickRow(
                () => {
                  open(i.id).catch((e) => setError(e instanceof Error ? e.message : 'Gagal membuka surat'))
                },
                { label: `Buka detail surat ${i.letterNumber}`, active: selected === i.id },
              )
              return (
                <tr
                  key={i.id}
                  {...rowProps}
                  className={`${rowProps.className}${selected === i.id ? ' sm-selected' : ''}`}
                >
                  <td>
                    SM-{new Date(i.createdAt).getFullYear()}-{i.agendaNo}
                  </td>
                  <td>
                    <span className="sm-title-row">
                      <strong>{i.letterNumber}</strong>
                      <DerajatTag value={i.derajat ?? 'biasa'} />
                    </span>
                  </td>
                  <td>{i.sender}</td>
                  <td>{readableDate(i.letterDate)}</td>
                  <td>
                    <StatusCell
                      workflow={workflowStatuses[i.id]}
                      registerStatus={i.status}
                      since={workflowSince[i.id]}
                      mine={awaitingIds.has(i.id)}
                    />
                  </td>
                  <td>
                    <div className="sdl-sm-r5f6__row-actions sm-row-actions">
                      {i.status === 'registered' && (
                        <button
                          className="sm-row-action sm-row-action--file"
                          type="button"
                          title="Unggah lampiran surat"
                          onClick={() => beginUpload(i.id)}
                        >
                          <RowIcon d="upload" /> Upload
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <Pager pager={pager} label="surat" />
      {!loading && list.length === 0 && <div className="sm-empty">Belum ada surat yang bisa ditampilkan.</div>}
      {loading && <div className="sm-empty">Memuat daftar surat...</div>}
    </section>
  )
}
