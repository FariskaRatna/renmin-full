import type { Dispatch, SetStateAction } from 'react'
import type { Audit } from './tipe'

export function RiwayatAudit({
  auditOpen,
  setAuditOpen,
  audit,
}: {
  auditOpen: boolean
  setAuditOpen: Dispatch<SetStateAction<boolean>>
  audit: Audit[]
}) {
  return (
    <section className="panel r2d3-audit-panel">
      <div className="r2d3-table-head">
        <div>
          <h2>Audit perubahan akun</h2>
          <p>100 event terbaru; tanpa password ataupun kode OTP</p>
        </div>
        <button type="button" className="btn" aria-expanded={auditOpen} onClick={() => setAuditOpen((v) => !v)}>
          {auditOpen ? 'Tutup' : 'Tampilkan'} riwayat
        </button>
      </div>
      {auditOpen && (
        <div className="um-audit-list">
          {audit.length === 0 ? (
            <p className="r2d3-muted">Belum ada event yang tersedia.</p>
          ) : (
            audit.map((ev) => (
              <div key={ev.id}>
                <strong>{ev.key}</strong>
                <small>
                  {new Date(ev.at).toLocaleString('id-ID')} · oleh {ev.actor} · {ev.type} {ev.subject}
                  {ev.reason ? ' · Alasan: ' + ev.reason : ''}
                </small>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  )
}
