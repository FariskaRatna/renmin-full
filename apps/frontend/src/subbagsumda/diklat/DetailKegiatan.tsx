import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia, Shade, tgl, labelNomor, LampiranPdf, waktu } from '../SumdaBersama'
import { showToast, confirmDialog } from '../../umum/UIFeedback'
import type { Caps, Kegiatan, DetailK, Peserta, StatusK, Lampiran } from './tipe'
import { api, enc } from './api'
import { Badge } from './Komponen'
import { TambahPeserta, SatuIsian, HasilPeserta } from './Peserta'
import { FormKompetensi } from './FormKompetensi'

export function DetailKegiatan({
  id,
  caps,
  userId,
  onClose,
  onChanged,
  onEdit,
  onLost,
  onKompetensi,
}: {
  id: string
  caps: Caps | null
  userId: string
  onClose: () => void
  onChanged: () => void
  onEdit: (k: Kegiatan) => void
  onLost: () => void
  onKompetensi: () => void
}) {
  const [d, setD] = useState<DetailK | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState<
    null | { jenis: 'selesai' | 'batal' } | { jenis: 'hasil' | 'kompetensi'; p: Peserta } | { jenis: 'peserta' }
  >(null)
  const muat = useCallback(async () => {
    try {
      setD(await api<DetailK>(`/diklat/${enc(id)}`))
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
      <Shade onClose={onClose} label="Detail kegiatan">
        <p className="sdl-sumda__muted">{error || 'Memuat…'}</p>
        <footer>
          <button type="button" className="btn" onClick={onClose}>
            Tutup
          </button>
        </footer>
      </Shade>
    )
  const k = d.item
  const berjalan = k.status === 'Terjadwal' || k.status === 'Berjalan'
  const ubahStatus = async (ke: StatusK, extra: Record<string, string> = {}) => {
    setBusy(true)
    try {
      await api(`/diklat/${enc(k.id)}/status`, 'POST', { status: ke, catatan: '', version: k.version, ...extra })
      showToast(`Kegiatan ${ke.toLowerCase()}.`)
      onChanged()
    } catch (e) {
      showToast((e as Error).message, 'error')
    } finally {
      setBusy(false)
      void muat()
    }
  }
  const arsip = async () => {
    if (
      !(await confirmDialog(`Arsipkan kegiatan ${k.nama}? Kegiatan tidak tampil lagi; kompetensi turunannya tetap.`, {
        confirmLabel: 'Arsipkan',
        danger: true,
      }))
    )
      return
    try {
      await api(`/diklat/${enc(k.id)}?version=${k.version}`, 'DELETE')
      showToast('Kegiatan diarsipkan.')
      onChanged()
      onClose()
    } catch (e) {
      showToast((e as Error).message, 'error')
    }
  }
  const hapusPeserta = async (p: Peserta) => {
    if (!(await confirmDialog(`Keluarkan ${p.nama} dari peserta?`, { confirmLabel: 'Keluarkan', danger: true }))) return
    try {
      await api(`/diklat/${enc(k.id)}/peserta/${enc(p.id)}?version=${p.version}`, 'DELETE')
      showToast('Peserta dikeluarkan.')
      onChanged()
    } catch (e) {
      showToast((e as Error).message, 'error')
    }
    void muat()
  }
  const bisaHapus = (l: Lampiran) => Boolean(caps?.canManage && (l.uploadedBy === userId || caps.canArchive))
  return (
    <Shade onClose={onClose} label={`Kegiatan ${k.nama}`} busy={busy}>
      <header>
        <span className="sdl-progar__eyebrow">DIKLAT &amp; KOMPETENSI</span>
        <h2>{k.nama}</h2>
        <p>
          <Badge status={k.status} /> {k.jenis}
          {k.nomorSurat && (
            <>
              {' '}
              · <span className="sdl-sumda__mono">{k.nomorSurat}</span>
            </>
          )}
        </p>
      </header>
      {k.salinan && (
        <p className="sdl-sumda__notice">
          Disalin dari registry pendidikan lama. Peserta lama ada di catatan; tambahkan peserta dari Master Personel
          bila perlu.
        </p>
      )}
      <dl className="sdl-sumda__detail">
        <div>
          <dt>Tanggal</dt>
          <dd className="sdl-sumda__mono">
            {k.tanggalMulai ? tgl(k.tanggalMulai) : '—'}
            {k.tanggalSelesai ? ` s.d. ${tgl(k.tanggalSelesai)}` : ''}
          </dd>
        </div>
        <div>
          <dt>Penyelenggara / lokasi</dt>
          <dd>
            {k.penyelenggara || '—'}
            {k.lokasi ? ` · ${k.lokasi}` : ''}
          </dd>
        </div>
      </dl>
      {k.catatan && (
        <div className="sdl-sumda__catatan">
          <strong>Catatan</strong>
          <p>{k.catatan}</p>
        </div>
      )}

      <section className="sdl-sumda__riwayat" aria-label="Peserta">
        <strong>Peserta ({d.peserta.length}/200)</strong>
        {d.peserta.length === 0 ? (
          <p className="sdl-sumda__muted">Belum ada peserta.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table sdl-sumda__table sdl-diklat__peserta">
              <thead>
                <tr>
                  <th>Personel</th>
                  <th>Hasil</th>
                  <th>Sertifikat</th>
                  <th>
                    <span className="sdl-sumda__sr">Aksi</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {d.peserta.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div className="sdl-sumda__who">
                        <strong>{p.nama}</strong>
                        <span className="sdl-sumda__mono">{labelNomor(p)}</span>
                      </div>
                      {p.terarsip && <span className="sdl-sumda__flag">Personel terarsip</span>}
                    </td>
                    <td>
                      <span className={`sdl-diklat__hasil is-${p.hasil.replace(' ', '-').toLowerCase()}`}>
                        {p.hasil}
                      </span>
                      {p.kompetensiId && <small className="sdl-sumda__sub">Sudah jadi kompetensi</small>}
                    </td>
                    <td>
                      <span className="sdl-sumda__mono">{p.nomorSertifikat || '—'}</span>
                      {p.lampiran.length > 0 && <small className="sdl-sumda__sub">{p.lampiran.length} PDF</small>}
                    </td>
                    <td className="sdl-sumda__actions">
                      {caps?.canManage && k.status === 'Selesai' && !p.terarsip && (
                        <button type="button" className="btn" onClick={() => setDialog({ jenis: 'hasil', p })}>
                          Hasil
                        </button>
                      )}
                      {caps?.canManage &&
                        k.status === 'Selesai' &&
                        p.hasil === 'Lulus' &&
                        !p.kompetensiId &&
                        !p.terarsip && (
                          <button type="button" className="btn" onClick={() => setDialog({ jenis: 'kompetensi', p })}>
                            Jadikan kompetensi
                          </button>
                        )}
                      {caps?.canManage && berjalan && !p.terarsip && (
                        <button type="button" className="btn sdl-progar__danger" onClick={() => void hapusPeserta(p)}>
                          Keluarkan
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {caps?.canManage && berjalan && d.peserta.length < 200 && (
          <button type="button" className="btn" onClick={() => setDialog({ jenis: 'peserta' })}>
            Tambah peserta
          </button>
        )}
      </section>

      <LampiranPdf
        judul="Lampiran kegiatan (surat perintah, jadwal)"
        items={d.lampiran}
        urlUnduh={(l) => `/api/v1/subbagsumda/diklat/${enc(k.id)}/lampiran/${enc(l.id)}`}
        unggah={async (fd) => {
          await api(`/diklat/${enc(k.id)}/lampiran`, 'POST', fd)
          void muat()
        }}
        hapus={async (l) => {
          await api(`/diklat/${enc(k.id)}/lampiran/${enc(l.id)}`, 'DELETE')
          void muat()
        }}
        bisaUnggah={Boolean(caps?.canManage) && k.status !== 'Dibatalkan'}
        bisaHapus={(l) => bisaHapus(l as Lampiran) && k.status !== 'Dibatalkan'}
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
        {caps?.canArchive && (
          <button type="button" className="btn sdl-progar__danger" onClick={() => void arsip()}>
            Arsipkan
          </button>
        )}
        {caps?.canManage && berjalan && (
          <button
            type="button"
            className="btn sdl-progar__danger"
            disabled={busy}
            onClick={() => setDialog({ jenis: 'batal' })}
          >
            Batalkan
          </button>
        )}
        <span className="sdl-sumda__grow" />
        <button type="button" className="btn" onClick={onClose}>
          Tutup
        </button>
        {caps?.canManage && (
          <button type="button" className="btn" onClick={() => onEdit(k)}>
            Ubah
          </button>
        )}
        {caps?.canManage && k.status === 'Terjadwal' && (
          <button type="button" className="btn primary" disabled={busy} onClick={() => void ubahStatus('Berjalan')}>
            Mulai
          </button>
        )}
        {caps?.canManage && k.status === 'Berjalan' && (
          <button type="button" className="btn primary" disabled={busy} onClick={() => setDialog({ jenis: 'selesai' })}>
            Tandai selesai…
          </button>
        )}
      </footer>

      {dialog?.jenis === 'peserta' && (
        <TambahPeserta
          k={k}
          terpilih={d.peserta.map((p) => p.personelId)}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null)
            onChanged()
            void muat()
          }}
        />
      )}
      {dialog?.jenis === 'selesai' && (
        <SatuIsian
          judul="Tandai selesai"
          label="Tanggal selesai"
          tipe="date"
          awal={k.tanggalSelesai}
          wajib
          onClose={() => setDialog(null)}
          onSubmit={async (v) => {
            setDialog(null)
            await ubahStatus('Selesai', { tanggalSelesai: v })
          }}
        />
      )}
      {dialog?.jenis === 'batal' && (
        <SatuIsian
          judul="Batalkan kegiatan"
          label="Alasan (min. 8 karakter)"
          tipe="textarea"
          min={8}
          wajib
          onClose={() => setDialog(null)}
          onSubmit={async (v) => {
            setDialog(null)
            await ubahStatus('Dibatalkan', { catatan: v })
          }}
        />
      )}
      {dialog?.jenis === 'hasil' && (
        <HasilPeserta
          k={k}
          p={dialog.p}
          caps={caps}
          userId={userId}
          onClose={() => {
            setDialog(null)
            void muat()
          }}
        />
      )}
      {dialog?.jenis === 'kompetensi' && (
        <FormKompetensi
          dari={{ peserta: dialog.p, kegiatan: k }}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null)
            showToast('Kompetensi dicatat.')
            void muat()
            onKompetensi()
          }}
        />
      )}
    </Shade>
  )
}
