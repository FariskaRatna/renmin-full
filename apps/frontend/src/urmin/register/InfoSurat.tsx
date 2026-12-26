import type { Entry } from './tipe'
import { readableDate } from './format'

export function InfoSurat({ workflowRecord }: { workflowRecord: Entry }) {
  return (
    <dl className="sm-details sdl-outgoing-info">
      <div>
        <dt>Nomor Surat</dt>
        <dd>{workflowRecord.fields.nomorSurat || '—'}</dd>
      </div>
      <div>
        <dt>Kepada</dt>
        <dd>{workflowRecord.fields.tujuan || '—'}</dd>
      </div>
      <div>
        <dt>Tanggal Naskah Dinas</dt>
        <dd>{workflowRecord.fields.tanggalSurat ? readableDate(workflowRecord.fields.tanggalSurat) : '—'}</dd>
      </div>
      <div>
        <dt>Derajat · Klasifikasi</dt>
        <dd>
          {workflowRecord.fields.sifatSurat || 'Biasa'} ·{' '}
          {workflowRecord.classification === 'penting' ? 'Rahasia' : 'Biasa'}
        </dd>
      </div>
      <div>
        <dt>Jenis Surat</dt>
        <dd>{workflowRecord.fields.jenisSurat || '—'}</dd>
      </div>
      <div>
        <dt>KKA</dt>
        <dd>{workflowRecord.fields.kodeArsip || '—'}</dd>
      </div>
      <div>
        <dt>Pemberi Tanda Tangan</dt>
        <dd>{workflowRecord.fields.penandatangan || '—'}</dd>
      </div>
      <div>
        <dt>Dibuat</dt>
        <dd>{readableDate(workflowRecord.createdAt)}</dd>
      </div>
      <div className="sm-span">
        <dt>Dasar Surat</dt>
        <dd>
          {workflowRecord.fields.rujukanArahan || workflowRecord.fields.rujukanSurat ? (
            <>
              {workflowRecord.fields.rujukanArahan && (
                <span className="sdl-outgoing-ref">Disposisi: {workflowRecord.fields.rujukanArahan}</span>
              )}
              {workflowRecord.fields.rujukanSurat && (
                <span className="sdl-outgoing-ref">Surat: {workflowRecord.fields.rujukanSurat}</span>
              )}
            </>
          ) : (
            'Tanpa rujukan'
          )}
        </dd>
      </div>
      <div className="sm-span">
        <dt>Perihal</dt>
        <dd>{workflowRecord.fields.perihal || workflowRecord.title}</dd>
      </div>
    </dl>
  )
}
