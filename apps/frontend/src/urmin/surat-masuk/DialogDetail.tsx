import { DisposisiSurat } from '../../disposisi/DisposisiSurat'
import { DistribusiSurat } from '../../persuratan/DistribusiSurat'
import type { Item, IntakeRecord, History } from './tipe'
import { DerajatTag } from './Komponen'
import { routeLabels, kindLabels } from './konstanta'
import { classificationLabel, readableDate } from './format'

export function DialogDetail({
  closeDetail,
  detail,
  intakeRecord,
  canEdit,
  beginEdit,
  beginUpload,
  awaitingIds,
  reload,
  open,
  attachmentRevision,
  history,
}: {
  closeDetail: () => void
  detail: Item
  intakeRecord: IntakeRecord | null
  canEdit: boolean
  beginEdit: () => void
  beginUpload: (id?: string) => void
  awaitingIds: Set<string>
  reload: () => Promise<void>
  open: (id: string) => Promise<void>
  attachmentRevision: number
  history: History[]
}) {
  return (
    <div
      className="sdl-sm-r5f6__backdrop sdl-sm-detail-shade"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeDetail()
      }}
    >
      <section
        className="sdl-sm-r5f6__dialog sdl-sm-detail-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={`Detail surat masuk ${detail.letterNumber}`}
      >
        <div className="panel sm-panel sdl-sm-detail-body">
          <div className="sm-section-title sdl-sm-r5f6__detail-head">
            <div>
              <span className="eyebrow">DETAIL SURAT MASUK</span>
              <span className="sm-title-row">
                <h3>{detail.letterNumber}</h3>
                <DerajatTag value={detail.derajat ?? 'biasa'} />
              </span>
              <p>
                Agenda SM-{new Date(detail.createdAt).getFullYear()}-{detail.agendaNo} · Versi {detail.version} ·{' '}
                {routeLabels[intakeRecord?.workflowStatus || ''] || (detail.status === 'draft' ? 'Draft' : 'Terdaftar')}
              </p>
            </div>
            <div className="sdl-sm-r5f6__row-actions">
              {canEdit && (
                <button className="btn" type="button" onClick={beginEdit}>
                  Edit Draft
                </button>
              )}
              {detail.status === 'registered' && (
                <button className="btn primary" type="button" onClick={() => beginUpload(detail.id)}>
                  Upload Lampiran
                </button>
              )}
              <button type="button" className="sdl-sm-r5f6__close" aria-label="Tutup detail" onClick={closeDetail}>
                ×
              </button>
            </div>
          </div>
          <dl className="sm-details">
            <div>
              <dt>Surat Dari</dt>
              <dd>{detail.sender}</dd>
            </div>
            <div>
              <dt>Tanggal Surat</dt>
              <dd>{detail.letterDate}</dd>
            </div>
            <div>
              <dt>Tanggal Diinput</dt>
              <dd>{detail.receivedDate}</dd>
            </div>
            <div>
              <dt>Klasifikasi</dt>
              <dd>{classificationLabel(detail.classification)}</dd>
            </div>
            {intakeRecord && (
              <>
                <div>
                  <dt>Jenis Surat</dt>
                  <dd>{kindLabels[intakeRecord.letterKind] || intakeRecord.letterKind}</dd>
                </div>
                <div>
                  <dt>Batas Respons</dt>
                  <dd>{intakeRecord.responseDue ? readableDate(intakeRecord.responseDue) : 'Tanpa batas respons'}</dd>
                </div>
                {intakeRecord.eventStart && (
                  <div className="sm-span">
                    <dt>Pelaksanaan</dt>
                    <dd>
                      {intakeRecord.eventStart.replace('T', ' ').slice(0, 16)} WIB ·{' '}
                      {intakeRecord.eventLocation || 'Lokasi belum dicatat'}
                    </dd>
                  </div>
                )}
              </>
            )}
            <div className="sm-span">
              <dt>Perihal</dt>
              <dd>{detail.subject}</dd>
            </div>
          </dl>
          {detail.status === 'draft' && canEdit && (
            <div className="sm-register">
              <strong>Draft Surat</strong>
              <p>Lengkapi informasi, pilihan disposisi dan lampiran dalam satu form sebelum pengajuan.</p>
              <button className="btn primary" type="button" onClick={beginEdit}>
                Lengkapi & Ajukan
              </button>
            </div>
          )}
          {detail.status === 'registered' && (
            <DisposisiSurat
              key={`${detail.id}:${awaitingIds.has(detail.id)}`}
              letter={detail}
              onChanged={() => {
                void reload().catch(() => {})
                void open(detail.id).catch(() => {})
              }}
            />
          )}
          <DistribusiSurat
            key={`${detail.id}:${attachmentRevision}`}
            incomingId={detail.id}
            registered={detail.status === 'registered'}
            onRequestUpload={() => beginUpload(detail.id)}
          />
          <h4 className="sm-history-title">Riwayat Surat</h4>
          <div className="sm-history">
            {history.map((h, i) => (
              <div className="sm-history-row" key={`${h.version}-${i}`}>
                <span className="sm-history-dot" />
                <div>
                  <strong>
                    {h.action === 'created'
                      ? 'Draft dibuat'
                      : h.action === 'edited'
                        ? 'Draft diperbarui'
                        : 'Surat diregister'}
                  </strong>
                  <small>
                    {h.actor} · {new Date(h.at).toLocaleString('id-ID')} · Versi {h.version}
                  </small>
                  <p>{h.reason}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
