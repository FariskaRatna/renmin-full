import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia, Shade, waktu, tgl, LampiranPdf, AlasanDialog } from '../SumdaBersama'
import { showToast } from '../../umum/UIFeedback'
import type { Caps, Detail } from './tipe'
import { api, enc } from './api'
import { StatusAsetBadge, TahapBadge, pjTeks } from './Komponen'
import { JENIS } from './konstanta'
import { FormEntri } from './FormEntri'
import { FormAset } from './FormAset'

export function DetailAset({
  id,
  caps,
  userId,
  onClose,
  onChanged,
  onLost,
  onOpenFiles,
}: {
  id: string
  caps: Caps | null
  userId: string
  onClose: () => void
  onChanged: () => void
  onLost: () => void
  onOpenFiles?: () => void
}) {
  const [d, setD] = useState<Detail | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState<null | 'usulkan' | 'tolak' | 'entri' | 'ubah'>(null)
  const muat = useCallback(async () => {
    try {
      setD(await api<Detail>(`/aset/${enc(id)}`))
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
      <Shade onClose={onClose} label="Detail aset">
        <p className="sdl-sumda__muted">{error || 'Memuat…'}</p>
        <footer>
          <button type="button" className="btn" onClick={onClose}>
            Tutup
          </button>
        </footer>
      </Shade>
    )
  const a = d.item
  const kirim = async (aksi: string, extra: Record<string, unknown> = {}, pesan = 'Status diperbarui.') => {
    setBusy(true)
    try {
      await api(`/aset/${enc(a.id)}/aksi`, 'POST', { aksi, catatan: '', version: a.version, ...extra })
      showToast(pesan)
      onChanged()
      setDialog(null)
    } catch (e) {
      showToast((e as Error).message, 'error')
    } finally {
      setBusy(false)
      void muat()
    }
  }
  const kelola = Boolean(caps?.canManage)
  const bisaUbah = kelola && ['Aktif', 'Pemeliharaan'].includes(a.status)
  const usulan = a.status === 'Usulan Penghapusan'
  const pengusul = a.usulan?.oleh === userId
  return (
    <Shade onClose={onClose} label={`Aset ${a.nama}`} busy={busy}>
      <header>
        <span className="sdl-progar__eyebrow">INVENTARIS &amp; BMN</span>
        <h2>{a.nama}</h2>
        <p>
          <StatusAsetBadge s={a.status} /> <span className="sdl-sumda__mono">{a.kodeBmn}</span> · {a.kategori}{' '}
          <TahapBadge t={a.tahap} />
        </p>
      </header>
      {a.salinan && (
        <p className="sdl-sumda__notice">
          Disalin dari registry inventaris lama.{' '}
          {onOpenFiles && (
            <button type="button" className="sdl-sumda__link" onClick={onOpenFiles}>
              Berkas lama di "Berkas, Foto &amp; Disposisi"
            </button>
          )}
        </p>
      )}
      {usulan && (
        <p className="sdl-sumda__notice is-warn">
          Diusulkan dihapus oleh {a.usulan?.olehNama} ({a.usulan ? waktu(a.usulan.pada) : ''}): {a.usulan?.alasan}.
          Unggah SK/berita acara penghapusan sebelum Kasubbagsumda memutus. Selama usulan, data aset dibekukan.
        </p>
      )}
      {a.status === 'Dihapus' && (
        <p className="sdl-sumda__notice">
          Aset sudah dihapus{a.decidedByName ? ` (diputus ${a.decidedByName})` : ''}; data hanya-baca.
        </p>
      )}
      <dl className="sdl-sumda__detail">
        <div>
          <dt>Merek / tipe</dt>
          <dd>{a.merekTipe || '—'}</dd>
        </div>
        <div>
          <dt>Tahun perolehan</dt>
          <dd className="sdl-sumda__mono">{a.tahunPerolehan ?? '—'}</dd>
        </div>
        <div>
          <dt>Jumlah</dt>
          <dd>
            {a.jumlah} {a.satuan}
          </dd>
        </div>
        <div>
          <dt>Lokasi</dt>
          <dd>{a.lokasi || '—'}</dd>
        </div>
        <div>
          <dt>Kondisi</dt>
          <dd>{a.kondisi}</dd>
        </div>
        <div>
          <dt>Penanggung jawab</dt>
          <dd>{pjTeks(a)}</dd>
        </div>
        <div>
          <dt>Jadwal pemeliharaan</dt>
          <dd className="sdl-sumda__mono">{a.jadwalPemeliharaan ? tgl(a.jadwalPemeliharaan) : '—'}</dd>
        </div>
      </dl>
      {a.catatan && (
        <div className="sdl-sumda__catatan">
          <strong>Catatan</strong>
          <p>{a.catatan}</p>
        </div>
      )}
      <section className="sdl-sumda__riwayat" aria-label="Riwayat pemeliharaan">
        <strong>Riwayat pemeliharaan{d.pemeliharaanTerpotong ? ' (200 terbaru)' : ''}</strong>
        {d.pemeliharaan.length === 0 ? (
          <p className="sdl-sumda__muted">Belum ada catatan pemeliharaan.</p>
        ) : (
          <ol>
            {d.pemeliharaan.map((e) => (
              <li key={e.id}>
                <span className="sdl-sumda__mono">{tgl(e.tanggal)}</span>
                <span>
                  {JENIS[e.jenis] ?? e.jenis} · {e.uraian}
                  {e.pelaksana && ` (${e.pelaksana})`}
                  {e.koreksiDari && ' · koreksi'}
                </span>
                <span className="sdl-sumda__muted">
                  {e.kondisi}
                  {e.jadwalBerikutnya && ` → ${tgl(e.jadwalBerikutnya)}`}
                </span>
              </li>
            ))}
          </ol>
        )}
        {bisaUbah && (
          <button type="button" className="btn" onClick={() => setDialog('entri')}>
            Catat pemeliharaan
          </button>
        )}
      </section>
      <LampiranPdf
        judul="Lampiran (SK, berita acara, faktur)"
        items={d.lampiran}
        urlUnduh={(l) => `/api/v1/subbagsumda/aset/${enc(a.id)}/lampiran/${enc(l.id)}`}
        unggah={async (fd) => {
          await api(`/aset/${enc(a.id)}/lampiran`, 'POST', fd)
          void muat()
        }}
        hapus={async (l) => {
          await api(`/aset/${enc(a.id)}/lampiran/${enc(l.id)}`, 'DELETE')
          void muat()
        }}
        bisaUnggah={kelola && a.status !== 'Dihapus'}
        bisaHapus={(l) => kelola && a.status !== 'Dihapus' && (l.uploadedBy === userId || Boolean(caps?.canApprove))}
      />
      <section className="sdl-sumda__riwayat" aria-label="Riwayat status">
        <strong>Riwayat status</strong>
        <ol>
          {d.riwayat.map((h, i) => (
            <li key={i}>
              <span className="sdl-sumda__mono">{waktu(h.pada)}</span>
              <span>
                {h.dari ? `${h.dari} → ${h.ke}` : h.ke}
                {h.catatan && ` — ${h.catatan}`}
              </span>
              <span className="sdl-sumda__muted">{h.oleh}</span>
            </li>
          ))}
        </ol>
      </section>
      <footer>
        {bisaUbah && (
          <button type="button" className="btn sdl-progar__danger" disabled={busy} onClick={() => setDialog('usulkan')}>
            Usulkan penghapusan
          </button>
        )}
        <span className="sdl-sumda__grow" />
        <button type="button" className="btn" onClick={onClose}>
          Tutup
        </button>
        {bisaUbah && (
          <button type="button" className="btn" onClick={() => setDialog('ubah')}>
            Ubah
          </button>
        )}
        {kelola && a.status === 'Aktif' && (
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => void kirim('pemeliharaan', {}, 'Aset ditandai dalam pemeliharaan.')}
          >
            Tandai pemeliharaan
          </button>
        )}
        {kelola && a.status === 'Pemeliharaan' && (
          <button
            type="button"
            className="btn primary"
            disabled={busy}
            onClick={() => void kirim('aktifkan', {}, 'Aset aktif kembali.')}
          >
            Aktifkan kembali
          </button>
        )}
        {caps?.canApprove && usulan && !pengusul && (
          <>
            <button type="button" className="btn" disabled={busy} onClick={() => setDialog('tolak')}>
              Tolak usulan
            </button>
            <button
              type="button"
              className="btn primary sdl-progar__danger"
              disabled={busy}
              onClick={() => void kirim('setujui_hapus', {}, 'Aset dihapus.')}
            >
              Setujui penghapusan
            </button>
          </>
        )}
      </footer>
      {dialog === 'usulkan' && (
        <AlasanDialog
          judul="Usulkan penghapusan BMN"
          onClose={() => setDialog(null)}
          onSubmit={(x) => kirim('usulkan_hapus', { catatan: x }, 'Usulan penghapusan dibuat.')}
        />
      )}
      {dialog === 'tolak' && (
        <AlasanDialog
          judul="Tolak usulan penghapusan"
          onClose={() => setDialog(null)}
          onSubmit={(x) => kirim('tolak_hapus', { catatan: x }, 'Usulan ditolak.')}
        />
      )}
      {dialog === 'entri' && (
        <FormEntri
          a={a}
          entri={d.pemeliharaan}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null)
            onChanged()
            void muat()
          }}
        />
      )}
      {dialog === 'ubah' && (
        <FormAset
          item={a}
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
