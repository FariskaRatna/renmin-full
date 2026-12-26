import { useState, useCallback, useEffect } from 'react'
import {
  TidakTersedia,
  Shade,
  StatusPengajuan,
  labelNomor,
  tgl,
  LampiranPdf,
  waktu,
  AlasanDialog,
} from '../SumdaBersama'
import { showToast } from '../../umum/UIFeedback'
import type { Caps, Detail } from './tipe'
import { api, enc } from './api'
import { hariIniWib } from './format'
import { JENIS_CUTI, PETUNJUK_SAKIT } from './konstanta'
import { SelesaiCuti } from './SelesaiCuti'
import { FormCuti } from './FormCuti'

export function DetailCuti({
  id,
  caps,
  userId,
  onClose,
  onChanged,
  onLost,
}: {
  id: string
  caps: Caps | null
  userId: string
  onClose: () => void
  onChanged: () => void
  onLost: () => void
}) {
  const [d, setD] = useState<Detail | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState<null | 'tolak' | 'batalkan' | 'selesai' | 'ubah'>(null)
  const muat = useCallback(async () => {
    try {
      setD(await api<Detail>(`/cuti/${enc(id)}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [id, onLost])
  useEffect(() => {
    void muat()
  }, [muat])
  if (!d)
    return (
      <Shade onClose={onClose} label="Detail cuti">
        <p className="sdl-sumda__muted">{error || 'Memuat…'}</p>
        <footer>
          <button type="button" className="btn" onClick={onClose}>
            Tutup
          </button>
        </footer>
      </Shade>
    )
  const c = d.item
  const kirim = async (aksi: string, extra: Record<string, unknown> = {}, pesan = 'Status diperbarui.') => {
    setBusy(true)
    try {
      await api(`/cuti/${enc(c.id)}/aksi`, 'POST', { aksi, catatan: '', version: c.version, ...extra })
      showToast(pesan)
      onChanged()
    } catch (e) {
      showToast((e as Error).message, 'error')
    } finally {
      setBusy(false)
      setDialog(null)
      void muat()
    }
  }
  const pemutusSendiri = c.createdBy === userId || c.updatedBy === userId
  const bisaBatal =
    Boolean(caps?.canManage) &&
    ['Diajukan', 'Diproses', 'Disetujui'].includes(c.status) &&
    (c.createdBy === userId || Boolean(caps?.canApprove))
  const sudahMulai = hariIniWib() >= c.tanggalMulai
  return (
    <Shade onClose={onClose} label={`Cuti ${c.personel.nama}`} busy={busy}>
      <header>
        <span className="sdl-progar__eyebrow">CUTI &amp; PERIZINAN</span>
        <h2>{c.personel.nama}</h2>
        <p>
          <StatusPengajuan status={c.status} /> Cuti {JENIS_CUTI[c.jenis]?.toLowerCase() ?? c.jenis} ·{' '}
          <span className="sdl-sumda__mono">{labelNomor(c.personel)}</span>
        </p>
      </header>
      {c.personel.terarsip && (
        <p className="sdl-sumda__notice is-warn">Personel sudah diarsipkan; pengajuan ini hanya bisa dibatalkan.</p>
      )}
      {c.status === 'Diproses' && caps?.canApprove && pemutusSendiri && (
        <p className="sdl-sumda__notice">
          Anda pencatat atau pengubah terakhir pengajuan ini, jadi keputusan harus diambil pemutus lain.
        </p>
      )}
      <dl className="sdl-sumda__detail">
        <div>
          <dt>Tanggal</dt>
          <dd className="sdl-sumda__mono">
            {tgl(c.tanggalMulai)} – {tgl(c.tanggalSelesai)}
          </dd>
        </div>
        <div>
          <dt>Jumlah hari</dt>
          <dd>
            {c.jumlahHari} {c.hariDisesuaikan ? 'hari (disesuaikan)' : 'hari kerja'}
          </dd>
        </div>
        {c.tanggalKembali && (
          <div>
            <dt>Hari terakhir dijalani</dt>
            <dd className="sdl-sumda__mono">{tgl(c.tanggalKembali)}</dd>
          </div>
        )}
        <div>
          <dt>Dicatat oleh</dt>
          <dd>{c.createdByName || '—'}</dd>
        </div>
        {c.decidedByName && (
          <div>
            <dt>Diputus oleh</dt>
            <dd>{c.decidedByName}</dd>
          </div>
        )}
        {c.jenis === 'TAHUNAN' && (
          <div>
            <dt>Jatah {d.jatah.tahun}</dt>
            <dd>
              Terpakai {d.jatah.terpakai} · dalam proses {d.jatah.dalamProses} · sisa {d.jatah.sisa} dari{' '}
              {d.jatah.jatah}
            </dd>
          </div>
        )}
      </dl>
      {c.catatan && (
        <div className="sdl-sumda__catatan">
          <strong>Catatan</strong>
          <p>{c.catatan}</p>
        </div>
      )}
      {c.catatanDibatasi && (
        <p className="sdl-sumda__muted">Catatan cuti sakit hanya dapat dibaca pencatat dan Kasubbag.</p>
      )}
      <LampiranPdf
        judul={c.jenis === 'SAKIT' ? 'Lampiran (dibatasi untuk Kasubbag & pengunggah)' : 'Lampiran'}
        items={d.lampiran}
        urlUnduh={(l) => `/api/v1/subbagsumda/cuti/${enc(c.id)}/lampiran/${enc(l.id)}`}
        unggah={async (fd) => {
          await api(`/cuti/${enc(c.id)}/lampiran`, 'POST', fd)
          void muat()
        }}
        hapus={async (l) => {
          await api(`/cuti/${enc(c.id)}/lampiran/${enc(l.id)}`, 'DELETE')
          void muat()
        }}
        bisaUnggah={
          Boolean(caps?.canManage) &&
          !c.personel.terarsip &&
          ['Diajukan', 'Diproses', 'Disetujui', 'Selesai'].includes(c.status)
        }
        bisaHapus={(l) =>
          Boolean(caps?.canManage) &&
          !c.personel.terarsip &&
          ['Diajukan', 'Diproses'].includes(c.status) &&
          (l.uploadedBy === userId || Boolean(caps?.canApprove))
        }
      />
      <section className="sdl-sumda__riwayat" aria-label="Riwayat status">
        <strong>Riwayat status</strong>
        <ol>
          {d.riwayat.map((h, i) => (
            <li key={i}>
              <span className="sdl-sumda__mono">{waktu(h.pada)}</span>
              <span>
                {h.dari ? `${h.dari} → ${h.ke}` : h.ke}
                {h.catatan ? ` — ${h.catatan}` : h.catatan === null ? ' — (alasan dibatasi)' : ''}
              </span>
              <span className="sdl-sumda__muted">{h.oleh}</span>
            </li>
          ))}
        </ol>
      </section>
      <footer>
        {bisaBatal && (
          <button
            type="button"
            className="btn sdl-progar__danger"
            disabled={busy}
            onClick={() => setDialog('batalkan')}
          >
            Batalkan
          </button>
        )}
        <span className="sdl-sumda__grow" />
        <button type="button" className="btn" onClick={onClose}>
          Tutup
        </button>
        {caps?.canManage && c.status === 'Diajukan' && !c.personel.terarsip && (
          <button type="button" className="btn" onClick={() => setDialog('ubah')}>
            Ubah
          </button>
        )}
        {caps?.canManage && c.status === 'Diajukan' && !c.personel.terarsip && (
          <button
            type="button"
            className="btn primary"
            disabled={busy}
            onClick={() => void kirim('proses', {}, 'Cuti diteruskan untuk diputus.')}
          >
            Proses
          </button>
        )}
        {caps?.canApprove && c.status === 'Diproses' && !pemutusSendiri && !c.personel.terarsip && (
          <>
            <button type="button" className="btn sdl-progar__danger" disabled={busy} onClick={() => setDialog('tolak')}>
              Tolak
            </button>
            <button
              type="button"
              className="btn primary"
              disabled={busy}
              onClick={() => void kirim('setujui', {}, 'Cuti disetujui.')}
            >
              Setujui
            </button>
          </>
        )}
        {caps?.canManage && c.status === 'Disetujui' && !c.personel.terarsip && (
          <button
            type="button"
            className="btn primary"
            disabled={busy || !sudahMulai}
            title={sudahMulai ? undefined : 'Bisa ditandai selesai mulai hari pertama cuti.'}
            onClick={() => setDialog('selesai')}
          >
            Tandai selesai…
          </button>
        )}
      </footer>
      {dialog === 'tolak' && (
        <AlasanDialog
          judul="Tolak cuti"
          petunjuk={c.jenis === 'SAKIT' ? PETUNJUK_SAKIT : undefined}
          onClose={() => setDialog(null)}
          onSubmit={(a) => kirim('tolak', { catatan: a }, 'Cuti ditolak.')}
        />
      )}
      {dialog === 'batalkan' && (
        <AlasanDialog
          judul="Batalkan cuti"
          petunjuk={c.jenis === 'SAKIT' ? PETUNJUK_SAKIT : undefined}
          onClose={() => setDialog(null)}
          onSubmit={(a) => kirim('batalkan', { catatan: a }, 'Cuti dibatalkan.')}
        />
      )}
      {dialog === 'selesai' && (
        <SelesaiCuti
          c={c}
          onClose={() => setDialog(null)}
          onSubmit={(extra) => kirim('selesai', extra, 'Cuti ditandai selesai.')}
        />
      )}
      {dialog === 'ubah' && (
        <FormCuti
          item={c}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null)
            onChanged()
            void muat()
          }}
        />
      )}
    </Shade>
  )
}
