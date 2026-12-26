import type { Dispatch, SetStateAction } from 'react'
import { DisposisiSurat } from '../DisposisiSurat'
import { DistribusiSurat } from '../../persuratan/DistribusiSurat'
import type { DirectiveRow, DispoLetter, IncomingLetter } from './tipe'
import { dateOnly, datetime } from './format'
import { letterKindNames } from './konstanta'

export function DialogDisposisi({
  setOpenDispo,
  refresh,
  openDispo,
  dispoLetter,
  incomingLetters,
  incomingId,
}: {
  setOpenDispo: Dispatch<SetStateAction<DirectiveRow | null>>
  refresh: () => Promise<void>
  openDispo: DirectiveRow
  dispoLetter: DispoLetter | null
  incomingLetters: IncomingLetter[]
  incomingId: string
}) {
  return (
    <div
      className="sdl-tasks-r5f11__backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          setOpenDispo(null)
          void refresh()
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setOpenDispo(null)
          void refresh()
        }
      }}
    >
      <section
        className="sdl-tasks-r5f11__dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sdl-dispo-r5h6-title"
      >
        <div className="sdl-tasks-r5f11__modal-head">
          <div>
            <span className="sdl-work-kicker">DETAIL DISPOSISI</span>
            <h2 id="sdl-dispo-r5h6-title">{openDispo.sheet?.letterNumber || openDispo.title}</h2>
            <p>{openDispo.sheet?.subject || openDispo.title}</p>
          </div>
          <button
            type="button"
            className="btn"
            autoFocus
            onClick={() => {
              setOpenDispo(null)
              void refresh()
            }}
            aria-label="Tutup detail disposisi"
          >
            Tutup
          </button>
        </div>
        <div className="sdl-tasks-r5f11__modal-body">
          {(() => {
            const L = dispoLetter?.item,
              I = dispoLetter?.intake,
              sh = openDispo.sheet
            const klas = (L?.classification ?? sh?.classification) === 'penting' ? 'Rahasia' : 'Biasa'
            const derajat = (L?.derajat ?? sh?.derajat) === 'kilat' ? 'Kilat' : 'Biasa'
            const when = (v?: string) => (v ? v.replace('T', ' ').slice(0, 16) + ' WIB' : '')
            return (
              <>
                <h4 className="sm-history-title" style={{ marginTop: 0, borderTop: 0, paddingTop: 0 }}>
                  Informasi Surat
                </h4>
                <div className="sdl-tasks-r5f3__facts">
                  <div>
                    <span>No. Agenda Surat Masuk</span>
                    <strong>{L ? `SM-${new Date(L.createdAt).getFullYear()}-${L.agendaNo}` : '—'}</strong>
                  </div>
                  <div>
                    <span>Nomor Surat</span>
                    <strong>{L?.letterNumber || sh?.letterNumber || '—'}</strong>
                  </div>
                  <div>
                    <span>Surat Dari</span>
                    <strong>{L?.sender || sh?.letterFrom || '—'}</strong>
                  </div>
                  <div>
                    <span>Tanggal Surat</span>
                    <strong>
                      {L?.letterDate || sh?.letterDate ? dateOnly((L?.letterDate || sh?.letterDate)!) : '—'}
                    </strong>
                  </div>
                  <div>
                    <span>Tanggal Diterima</span>
                    <strong>{L?.receivedDate ? dateOnly(L.receivedDate) : '—'}</strong>
                  </div>
                  <div>
                    <span>Klasifikasi</span>
                    <strong>{klas}</strong>
                  </div>
                  <div>
                    <span>Derajat</span>
                    <strong>{derajat}</strong>
                  </div>
                  <div>
                    <span>Jenis Surat</span>
                    <strong>{I ? (letterKindNames[I.letterKind] ?? I.letterKind) : '—'}</strong>
                  </div>
                  <div>
                    <span>Batas Respons</span>
                    <strong>{I?.responseDue ? dateOnly(I.responseDue) : 'Tanpa batas respons'}</strong>
                  </div>
                  <div>
                    <span>Tenggat Disposisi</span>
                    <strong>{openDispo.dueAt ? datetime(openDispo.dueAt) : '—'}</strong>
                  </div>
                  <div>
                    <span>Dikirim Oleh</span>
                    <strong>{openDispo.issuerName}</strong>
                  </div>
                  <div>
                    <span>Tanggal Dikirim</span>
                    <strong>{datetime(openDispo.createdAt)}</strong>
                  </div>
                  {I?.eventStart && (
                    <div style={{ gridColumn: '1 / -1' }}>
                      <span>Pelaksanaan Kegiatan</span>
                      <strong>
                        {when(I.eventStart)}
                        {I.eventEnd ? ` s.d. ${when(I.eventEnd)}` : ''} · {I.eventLocation || 'Lokasi belum dicatat'}
                        {I.eventAgenda ? ` · ${I.eventAgenda}` : ''}
                      </strong>
                    </div>
                  )}
                  <div style={{ gridColumn: '1 / -1' }}>
                    <span>Perihal</span>
                    <strong>{L?.subject || sh?.subject || openDispo.title}</strong>
                  </div>
                  {I?.details && (
                    <div style={{ gridColumn: '1 / -1' }}>
                      <span>Informasi Tambahan</span>
                      <strong style={{ whiteSpace: 'pre-wrap' }}>{I.details}</strong>
                    </div>
                  )}
                </div>
              </>
            )
          })()}
          <DisposisiSurat
            key={openDispo.id}
            letter={{
              id: incomingId,
              letterNumber: openDispo.sheet?.letterNumber || '',
              sender: openDispo.sheet?.letterFrom || '',
              letterDate: openDispo.sheet?.letterDate || '',
              subject: openDispo.sheet?.subject || openDispo.title,
              classification: openDispo.sheet?.classification === 'penting' ? 'penting' : 'biasa',
              derajat: openDispo.sheet?.derajat === 'kilat' ? 'kilat' : 'biasa',
            }}
            onChanged={() => void refresh()}
          />
          {incomingLetters.some((l) => l.incomingId === incomingId) ? (
            <DistribusiSurat incomingId={incomingId} registered={true} />
          ) : (
            <p className="sdl-tasks-r5f3__message">
              Naskah surat tidak diserahkan ke akun Anda karena klasifikasinya. Lembar disposisi di atas tetap berlaku.
            </p>
          )}
        </div>
      </section>
    </div>
  )
}
