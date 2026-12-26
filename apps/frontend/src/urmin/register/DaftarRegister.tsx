import type { FormEvent, Dispatch, SetStateAction } from 'react'
import { type PagerState, Pager } from '../../umum/Pagination'
import type { DefinisiRegister, Kind, ArsipSource, Entry, OutgoingStatus } from './tipe'
import { Icon } from './Ikon'
import { ToolbarRegister } from './ToolbarRegister'
import { outgoingTabs } from './skema'
import { outgoingStatus } from './format'
import { TabelRegister } from './TabelRegister'

export function DaftarRegister({
  def,
  kind,
  kabagOutgoing,
  newRecord,
  searchRecords,
  search,
  setSearch,
  busy,
  source,
  setSource,
  sort,
  setSort,
  run,
  load,
  appliedSearch,
  resetSearch,
  records,
  outgoingFilter,
  setOutgoingFilter,
  loading,
  countStatus,
  limited,
  displayed,
  pagedRows,
  selected,
  workflowRecord,
  openWorkflow,
  detail,
  edit,
  setBerkasRecord,
  setArsipRecord,
  openFiles,
  remove,
  pager,
}: {
  def: DefinisiRegister
  kind: Kind
  kabagOutgoing: boolean
  newRecord: () => void
  searchRecords: (e: FormEvent<HTMLFormElement>) => void
  search: string
  setSearch: Dispatch<SetStateAction<string>>
  busy: boolean
  source: ArsipSource
  setSource: Dispatch<SetStateAction<ArsipSource>>
  sort: 'latest' | 'az'
  setSort: Dispatch<SetStateAction<'latest' | 'az'>>
  run: (action: () => Promise<void>, message: string) => Promise<void>
  load: (q?: string, src?: ArsipSource) => Promise<void>
  appliedSearch: string
  resetSearch: () => void
  records: Entry[]
  outgoingFilter: OutgoingStatus
  setOutgoingFilter: Dispatch<SetStateAction<OutgoingStatus>>
  loading: boolean
  countStatus: (status: OutgoingStatus) => number
  limited: boolean
  displayed: Entry[]
  pagedRows: Entry[]
  selected: Entry | null
  workflowRecord: Entry | null
  openWorkflow: (p: Entry) => Promise<void>
  detail: (p: Entry) => string
  edit: (p: Entry) => void
  setBerkasRecord: Dispatch<SetStateAction<Entry | null>>
  setArsipRecord: Dispatch<SetStateAction<Entry | null>>
  openFiles: (id: string) => void
  remove: (p: Entry) => Promise<void>
  pager: PagerState
}) {
  return (
    <section className="sumda-card sumda-register" aria-label={`Daftar ${def.singular}`}>
      <div className="sumda-card-head">
        <div>
          {kind !== 'surat_keluar' && <span className="sumda-eyebrow">PERSURATAN & ADMINISTRASI UMUM</span>}
          <h3>{kind === 'surat_keluar' ? 'Daftar Surat Keluar' : `Daftar ${def.singular}`}</h3>
        </div>
        {!kabagOutgoing && (
          <button className="sumda-button sumda-button-primary" type="button" onClick={newRecord}>
            <Icon name="plus" size={18} /> Tambah {def.singular}
          </button>
        )}
      </div>
      <ToolbarRegister
        searchRecords={searchRecords}
        search={search}
        setSearch={setSearch}
        def={def}
        busy={busy}
        kind={kind}
        source={source}
        setSource={setSource}
        sort={sort}
        setSort={setSort}
        run={run}
        load={load}
        appliedSearch={appliedSearch}
        resetSearch={resetSearch}
      />
      {kind === 'surat_keluar' && (
        <div className="sdl-outgoing-tabs" role="group" aria-label="Filter status surat keluar">
          {outgoingTabs
            .filter((tab) => !(kabagOutgoing && tab.id === 'draft'))
            .filter((tab) => tab.id !== 'legacy' || records.some((item) => outgoingStatus(item) === 'legacy'))
            .map((tab) => (
              <button
                type="button"
                key={tab.id}
                className={outgoingFilter === tab.id ? 'is-active' : ''}
                aria-pressed={outgoingFilter === tab.id}
                onClick={() => setOutgoingFilter(tab.id)}
              >
                {tab.label}
                <span>{loading ? '–' : countStatus(tab.id)}</span>
              </button>
            ))}
        </div>
      )}

      {limited && (
        <div className="sumda-inline-note">
          <Icon name="info" size={16} /> Data yang dimuat dibatasi 100 entri; filter status hanya berlaku pada data yang
          ditampilkan. Gunakan pencarian untuk menemukan surat lain.
        </div>
      )}
      {loading ? (
        <div className="sumda-empty" role="status">
          <div className="sumda-empty-icon">
            <Icon name="refresh" size={24} />
          </div>
          <h4>Memuat data...</h4>
          <p></p>
        </div>
      ) : displayed.length === 0 ? (
        <div className="sumda-empty">
          <div className="sumda-empty-icon">
            <Icon name={appliedSearch ? 'search' : def.icon} size={30} />
          </div>
          <h4>
            {kind === 'surat_keluar' && outgoingFilter !== 'all'
              ? 'Tidak ada surat pada status ini'
              : appliedSearch
                ? 'Tidak ada hasil yang cocok'
                : 'Belum ada data terdaftar'}
          </h4>
          <p>
            {kind === 'surat_keluar' && outgoingFilter !== 'all'
              ? 'Ubah filter status atau cari menggunakan kode register.'
              : appliedSearch
                ? 'Coba kata kunci lain atau reset pencarian.'
                : 'Belum ada data. Tambahkan data pertama Anda.'}
          </p>
          <button
            type="button"
            className="sumda-button sumda-button-primary"
            onClick={
              kind === 'surat_keluar' && outgoingFilter !== 'all'
                ? () => setOutgoingFilter('all')
                : appliedSearch
                  ? resetSearch
                  : newRecord
            }
          >
            {kind === 'surat_keluar' && outgoingFilter !== 'all'
              ? 'Semua status'
              : appliedSearch
                ? 'Tampilkan semua'
                : `Tambah ${def.singular} pertama`}
          </button>
        </div>
      ) : (
        <TabelRegister
          kind={kind}
          kabagOutgoing={kabagOutgoing}
          def={def}
          pagedRows={pagedRows}
          selected={selected}
          workflowRecord={workflowRecord}
          openWorkflow={openWorkflow}
          detail={detail}
          edit={edit}
          setBerkasRecord={setBerkasRecord}
          setArsipRecord={setArsipRecord}
          openFiles={openFiles}
          remove={remove}
          busy={busy}
        />
      )}
      <Pager pager={pager} label={def.singular.toLowerCase()} />
      <footer className="sumda-list-footer">
        <span>
          <Icon name="list" size={15} />{' '}
          {loading
            ? 'Memuat...'
            : `${displayed.length} dari ${records.length} data ditampilkan${limited ? ' (hasil terbatas)' : ''}`}
        </span>
        <span></span>
      </footer>
    </section>
  )
}
