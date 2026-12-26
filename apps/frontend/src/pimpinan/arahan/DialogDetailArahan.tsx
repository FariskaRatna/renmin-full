import type { Dispatch, SetStateAction } from 'react'
import { TindakLanjut } from '../../disposisi/TindakLanjut'
import type { Directive, Attachment } from './tipe'
import { fmt, sizeFmt } from './format'
import { LembarDisposisi } from './LembarDisposisi'
import { displayKind } from './konstanta'
import { DeliverySteps } from './DeliverySteps'

export function DialogDetailArahan({
  setDetail,
  detail,
  detailDirection,
  detailSections,
  dispositionName,
  detailFiles,
  showFile,
  busy,
  sectionLabel,
  confirm,
}: {
  setDetail: Dispatch<SetStateAction<Directive | null>>
  detail: Directive
  detailDirection: 'sent' | 'received'
  detailSections: string[]
  dispositionName: Record<string, string>
  detailFiles: Attachment[]
  showFile: (file: Attachment) => Promise<void>
  busy: boolean
  sectionLabel: Record<string, string>
  confirm: () => Promise<void>
}) {
  return (
    <div
      className="sdl-arahan__overlay"
      onMouseDown={(e: { target: EventTarget; currentTarget: EventTarget }) => {
        if (e.target === e.currentTarget) setDetail(null)
      }}
    >
      <article className="sdl-arahan__dialog" role="dialog" aria-modal="true" aria-label="Detail arahan">
        <header>
          <div>
            <span className={`sdl-arahan__priority ${detail.priority}`}>{detail.priority.toUpperCase()}</span>
            <h2>{detail.title}</h2>
          </div>
          <button type="button" onClick={() => setDetail(null)} aria-label="Tutup">
            ×
          </button>
        </header>
        <div className="sdl-arahan__detail-meta">
          <div className="sdl-arahan__meta-block">
            <span>Dikirim oleh</span>
            <strong>{detail.issuerName}</strong>
            <small>{fmt(detail.createdAt)}</small>
          </div>
          <div className="sdl-arahan__meta-block">
            <span>Ditujukan kepada</span>
            <strong>
              {detailDirection === 'sent'
                ? detailSections.length
                  ? detailSections.join(' · ')
                  : detail.recipients?.length === 1
                    ? detail.recipients[0].name
                    : `${detail.total} staf BagRenmin`
                : 'Akun Anda'}
            </strong>
            {detailDirection === 'sent' && detail.recipients && detail.recipients.length > 1 && (
              <small>{detail.recipients.map((r) => r.name).join(' · ')}</small>
            )}
          </div>
        </div>
        {detail.sheet && <LembarDisposisi sheet={detail.sheet} detail={detail} dispositionName={dispositionName} />}
        <p className="sdl-arahan__body">{detail.body}</p>
        <div className="sdl-arahan__facts">
          <span>Jenis: {displayKind[detail.kind] || detail.kind}</span>
          {detail.dueAt && <span>Tenggat: {fmt(detail.dueAt)}</span>}
        </div>
        {detailFiles.length > 0 && (
          <div className="sdl-arahan__attachments-detail">
            <h3>Lampiran · {detailFiles.length}</h3>
            <div className="sdl-arahan__file-pills">
              {detailFiles.map((file) => (
                <button
                  type="button"
                  key={file.id}
                  className="sdl-arahan__file-pill"
                  title={`${file.name} · ${sizeFmt(file.size)}`}
                  onClick={() => void showFile(file)}
                  disabled={busy}
                >
                  <span className="sdl-arahan__file-mini-icon" aria-hidden="true">
                    {file.mime === 'application/pdf' ? 'PDF' : 'IMG'}
                  </span>
                  <span className="sdl-arahan__file-pill-label">
                    <strong>{file.name}</strong>
                    <small>{sizeFmt(file.size)}</small>
                  </span>
                  <span className="sdl-arahan__file-pill-arrow" aria-hidden="true">
                    ↗
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
        <TindakLanjut key={`${detail.id}:${detail.myAcknowledgedAt ?? ''}`} directiveId={detail.id} />
        {detailDirection === 'sent' ? (
          <div>
            <h3>
              Konfirmasi Penerima · {detail.acknowledged}/{detail.total}
            </h3>
            <DeliverySteps total={detail.total} read={detail.read} accepted={detail.acknowledged} />
            <div className="sdl-arahan__recipientrows">
              {detail.recipients?.map((p) => (
                <div key={p.id}>
                  <span>
                    <strong>{p.name}</strong>
                    <small>
                      {p.section
                        ? `${sectionLabel[p.section] || p.section} · ${p.unit.toUpperCase()}`
                        : p.unit.toUpperCase()}
                    </small>
                  </span>
                  <span className="sdl-arahan__recipient-state">
                    <span
                      className="sdl-arahan__recipient-mini-steps"
                      aria-label={`Status ${p.name}: ${p.acknowledgedAt ? 'Diterima' : p.readAt ? 'Dibaca' : 'Dikirim'}`}
                    >
                      <i className="sent active" title="Terkirim" />
                      <i className={`read ${p.readAt || p.acknowledgedAt ? 'active' : ''}`} title="Dibaca" />
                      <i className={`accepted ${p.acknowledgedAt ? 'active' : ''}`} title="Diterima" />
                    </span>
                    <span
                      className={`sdl-arahan__status-badge ${p.acknowledgedAt ? 'accepted' : p.readAt ? 'read' : 'sent'}`}
                    >
                      {p.acknowledgedAt ? 'Diterima' : p.readAt ? 'Dibaca' : 'Dikirim'}
                    </span>
                    <small>Dikirim {fmt(detail.createdAt)}</small>
                    {p.readAt && <small>Dibaca {fmt(p.readAt)}</small>}
                    {p.acknowledgedAt && <small>Diterima {fmt(p.acknowledgedAt)}</small>}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="sdl-arahan__confirm">
            <DeliverySteps
              total={1}
              read={detail.myReadAt || detail.myAcknowledgedAt ? 1 : 0}
              accepted={detail.myAcknowledgedAt ? 1 : 0}
            />
            {detail.myAcknowledgedAt ? (
              <p className="sdl-arahan__status-badge accepted">✓ Diterima {fmt(detail.myAcknowledgedAt)}</p>
            ) : (
              <>
                <p>
                  {detail.myReadAt ? 'Dibaca ' + fmt(detail.myReadAt) : 'Belum dibaca'}. Tekan tombol untuk konfirmasi
                  penerimaan.
                </p>
                <button type="button" className="sdl-arahan__primary" disabled={busy} onClick={() => void confirm()}>
                  {busy ? 'Memproses…' : '✓ Terima Arahan'}
                </button>
              </>
            )}
          </div>
        )}
      </article>
    </div>
  )
}
