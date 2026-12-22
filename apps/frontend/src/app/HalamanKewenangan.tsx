import { type IconName, Icon } from './Icon'
import type { Screen } from './menu'
import type { Account } from './tipe'
import { Metric, Label } from './KomponenKecil'

export default function HalamanKewenangan({
  account,
  navigate,
}: {
  account: Account
  navigate: (next: Screen) => void
}) {
  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">SECURITY & ACCESS</span>
        <h1>Kewenangan & RBAC</h1>
        <p>Kelola kewenangan dan akses pengguna.</p>
      </div>
      {account.roles.includes('superadmin') && (
        <button className="btn primary" onClick={() => navigate({ view: 'roles' })} style={{ marginBottom: 16 }}>
          <Icon name="key" size={16} /> Kelola Role & Permission
        </button>
      )}
      {account.roles.includes('superadmin') && (
        <button className="btn" style={{ marginBottom: 18, marginLeft: 8 }} onClick={() => navigate({ view: 'users' })}>
          <Icon name="users" size={16} /> Kelola Pengguna & Akses
        </button>
      )}
      <div className="metric-grid">
        <Metric name="Master Unit" icon="layers" value="4" hint="Terdaftar dalam migration R2A" />
        <Metric name="Role Awal" icon="users" value="4" hint="Definisi role awal R2A" />
        <Metric name="Sesi Aktif" icon="lock" hint="Sesi aktif" />
        <Metric name="Audit Aktivitas" icon="shield" hint="Menunggu endpoint audit" />
      </div>
      <section className="panel security-panel">
        <div className="panel-title">
          <div>
            <h3>Aturan akses yang wajib diterapkan</h3>
            <p>Desain kebijakan. Ini belum merupakan hasil audit enforcement.</p>
          </div>
          <Label tone="amber">Pengaturan akses</Label>
        </div>
        <div className="rule-grid">
          {[
            {
              icon: 'lock' as IconName,
              title: 'Deny by default',
              text: 'Endpoint dan data ditolak bila tidak ada permission eksplisit.',
            },
            {
              icon: 'users' as IconName,
              title: 'Akses sesuai unit',
              text: 'Role tidak otomatis membuka data dari seluruh unit kerja.',
            },
            {
              icon: 'shield' as IconName,
              title: 'Superadmin terbatas',
              text: 'Administrasi sistem tidak identik dengan hak membaca seluruh dokumen.',
            },
            {
              icon: 'list' as IconName,
              title: 'Audit terukur',
              text: 'Perubahan user, role, session, dan dokumen tercatat sesuai hak akses.',
            },
          ].map((r) => (
            <div className="rule" key={r.title}>
              <span>
                <Icon name={r.icon} />
              </span>
              <strong>{r.title}</strong>
              <p>{r.text}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}
