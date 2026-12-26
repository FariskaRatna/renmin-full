import type { User, Unit, Role, PaurMember, Paur, Tab } from './tipe'
import { initials, humanUnit } from './format'

export function TabelPengguna({
  loading,
  visible,
  units,
  roles,
  paurOf,
  paurs,
  openEdit,
}: {
  loading: boolean
  visible: User[]
  units: Unit[]
  roles: Role[]
  paurOf: (id: string) => PaurMember | undefined
  paurs: Paur[]
  openEdit: (u: User, t?: Tab) => void
}) {
  return (
    <div className="r2d3-table-scroller">
      <table className="r2d3-table">
        <thead>
          <tr>
            <th scope="col">Pengguna</th>
            <th scope="col">Unit utama</th>
            <th scope="col">Role aktif</th>
            <th scope="col">Status</th>
            <th scope="col">OTP</th>
            <th scope="col">Aksi</th>
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr>
              <td colSpan={6} className="r2d3-empty">
                Memuat data pengguna...
              </td>
            </tr>
          ) : visible.length === 0 ? (
            <tr>
              <td colSpan={6} className="r2d3-empty">
                Tidak ada pengguna sesuai pencarian atau filter.
              </td>
            </tr>
          ) : (
            visible.map((u) => (
              <tr key={u.id}>
                <td>
                  <div className="r2d3-identity">
                    <span className={`r2d3-avatar${u.protected ? ' protected' : ''}`}>{initials(u.displayName)}</span>
                    <div>
                      <strong>{u.displayName}</strong>
                      <small>
                        @{u.username} · {u.email}
                      </small>
                    </div>
                  </div>
                </td>
                <td>
                  {u.protected ? (
                    <span className="r2d3-muted">Administrasi sistem</span>
                  ) : (
                    humanUnit(u.primaryUnit, units)
                  )}
                </td>
                <td>
                  <div className="r2d3-role-tags">
                    {u.protected ? (
                      <span className="r2d3-tag gold">Superadmin</span>
                    ) : u.grants.length ? (
                      u.grants.slice(0, 2).map((g, i) => (
                        <span
                          className="r2d3-tag"
                          key={`${g.unitKey}-${g.roleKey}-${i}`}
                          title={`Unit: ${g.unitKey} · Scope: ${g.scope}`}
                        >
                          {roles.find((r) => r.key === g.roleKey)?.name || g.roleKey}
                        </span>
                      ))
                    ) : (
                      <span className="r2d3-muted">Belum ditetapkan</span>
                    )}
                    {u.grants.length > 2 && <span className="r2d3-tag">+{u.grants.length - 2}</span>}
                    {paurOf(u.id) && (
                      <span className="r2d3-tag gold" title="Keanggotaan Paur">
                        {(paurs.find((p) => p.key === paurOf(u.id)?.paurKey)?.label || paurOf(u.id)?.paurKey) +
                          (paurOf(u.id)?.isHead ? ' · Kepala' : '')}
                      </span>
                    )}
                  </div>
                </td>
                <td>
                  <span className={`r2d3-status ${u.active ? 'active' : 'inactive'}`}>
                    {u.active ? 'Aktif' : 'Nonaktif'}
                  </span>
                </td>
                <td>
                  <span className={`r2d3-status ${u.protected || u.otpEnabled ? 'active' : 'inactive'}`}>
                    {u.protected || u.otpEnabled ? 'ON' : 'OFF'}
                  </span>
                </td>
                <td>
                  <button
                    type="button"
                    className="btn r2d3-edit"
                    onClick={() => openEdit(u)}
                    aria-label={`Lihat atau edit ${u.displayName}`}
                  >
                    {u.protected ? 'Lihat' : 'Edit'}
                  </button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}
