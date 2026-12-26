import type { Dispatch, SetStateAction } from 'react'
import type { User, Unit, Role, PaurMember, Paur, Tab } from './tipe'
import { TabelPengguna } from './TabelPengguna'
import { PAGE_SIZE } from './konstanta'

export function DaftarPengguna({
  filtered,
  users,
  loading,
  busy,
  setLoading,
  setError,
  refresh,
  query,
  setQuery,
  setPage,
  unitFilter,
  setUnitFilter,
  units,
  statusFilter,
  setStatusFilter,
  otpFilter,
  setOtpFilter,
  visible,
  roles,
  paurOf,
  paurs,
  openEdit,
  safePage,
  totalPages,
}: {
  filtered: User[]
  users: User[]
  loading: boolean
  busy: boolean
  setLoading: Dispatch<SetStateAction<boolean>>
  setError: Dispatch<SetStateAction<string>>
  refresh: () => Promise<User[]>
  query: string
  setQuery: Dispatch<SetStateAction<string>>
  setPage: Dispatch<SetStateAction<number>>
  unitFilter: string
  setUnitFilter: Dispatch<SetStateAction<string>>
  units: Unit[]
  statusFilter: string
  setStatusFilter: Dispatch<SetStateAction<string>>
  otpFilter: string
  setOtpFilter: Dispatch<SetStateAction<string>>
  visible: User[]
  roles: Role[]
  paurOf: (id: string) => PaurMember | undefined
  paurs: Paur[]
  openEdit: (u: User, t?: Tab) => void
  safePage: number
  totalPages: number
}) {
  return (
    <section className="panel r2d3-users-panel" aria-label="Daftar pengguna">
      <div className="r2d3-table-head">
        <div>
          <h2>Daftar Pengguna</h2>
          <p>
            {filtered.length} dari {users.length} akun ditampilkan · maks. 500 akun terbaru dari API
          </p>
        </div>
        <button
          type="button"
          className="btn"
          disabled={loading || busy}
          onClick={() => {
            setLoading(true)
            setError('')
            void refresh()
              .catch((e) => setError(e instanceof Error ? e.message : 'Gagal memuat'))
              .finally(() => setLoading(false))
          }}
        >
          ↻ Refresh
        </button>
      </div>
      <div className="r2d3-filters">
        <label className="r2d3-search">
          Cari pengguna
          <input
            type="search"
            className="rm-input"
            placeholder="Nama, username, email, role..."
            aria-label="Cari pengguna"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setPage(1)
            }}
          />
        </label>
        <label>
          Unit
          <select
            className="rm-input"
            value={unitFilter}
            onChange={(e) => {
              setUnitFilter(e.target.value)
              setPage(1)
            }}
          >
            <option value="all">Semua unit</option>
            {units.map((u) => (
              <option key={u.key} value={u.key}>
                {u.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select
            className="rm-input"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setPage(1)
            }}
          >
            <option value="all">Semua status</option>
            <option value="active">Aktif</option>
            <option value="inactive">Nonaktif</option>
          </select>
        </label>
        <label>
          OTP
          <select
            className="rm-input"
            value={otpFilter}
            onChange={(e) => {
              setOtpFilter(e.target.value)
              setPage(1)
            }}
          >
            <option value="all">Semua kebijakan</option>
            <option value="on">OTP ON</option>
            <option value="off">OTP OFF</option>
          </select>
        </label>
      </div>
      <TabelPengguna
        loading={loading}
        visible={visible}
        units={units}
        roles={roles}
        paurOf={paurOf}
        paurs={paurs}
        openEdit={openEdit}
      />
      <div className="r2d3-table-foot">
        <span>
          {filtered.length
            ? `Menampilkan ${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, filtered.length)} dari ${filtered.length}`
            : 'Tidak ada hasil'}
        </span>
        <div className="r2d3-pages">
          <button
            type="button"
            className="btn"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            aria-label="Halaman sebelumnya"
          >
            ←
          </button>
          <span>
            Halaman {safePage} / {totalPages}
          </span>
          <button
            type="button"
            className="btn"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            aria-label="Halaman berikutnya"
          >
            →
          </button>
        </div>
      </div>
    </section>
  )
}
