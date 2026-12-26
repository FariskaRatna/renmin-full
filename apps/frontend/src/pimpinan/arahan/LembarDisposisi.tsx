import type { Sheet, Directive } from './tipe'
import { fmtDate } from './format'
import { displayClass } from './konstanta'

export function LembarDisposisi({
  detail,
  dispositionName,
  sheet,
}: {
  sheet: Sheet
  detail: Directive
  dispositionName: Record<string, string>
}) {
  return (
    <dl className="sdl-arahan__sheet-detail" aria-label="Lembar disposisi">
      <div>
        <dt>No. Agenda</dt>
        <dd>{detail.agendaSurat ?? sheet.agendaNo ?? 'Belum terisi'}</dd>
      </div>
      <div>
        <dt>Surat dari</dt>
        <dd>{sheet.letterFrom || '—'}</dd>
      </div>
      <div>
        <dt>Nomor surat</dt>
        <dd>{sheet.letterNumber || '—'}</dd>
      </div>
      <div>
        <dt>Tanggal</dt>
        <dd>{fmtDate(sheet.directiveDate)}</dd>
      </div>
      <div>
        <dt>Tanggal dibuat surat</dt>
        <dd>{fmtDate(sheet.letterDate)}</dd>
      </div>
      <div>
        <dt>Klasifikasi · Derajat</dt>
        <dd>
          {displayClass[sheet.classification] || sheet.classification} · {sheet.derajat === 'kilat' ? 'Kilat' : 'Biasa'}
        </dd>
      </div>
      <div className="is-wide">
        <dt>Perihal</dt>
        <dd>{sheet.subject || '—'}</dd>
      </div>
      <div className="is-wide">
        <dt>Disposisi Kabagrenmin</dt>
        <dd>
          {sheet.dispositions.length ? sheet.dispositions.map((c) => dispositionName[c] || c).join(' · ') : '—'}
          {sheet.dispositionNote && <span className="sdl-arahan__sheet-note-text">{sheet.dispositionNote}</span>}
        </dd>
      </div>
    </dl>
  )
}
