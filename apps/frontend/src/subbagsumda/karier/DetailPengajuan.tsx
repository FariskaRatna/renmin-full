import { useState, useRef, useCallback, useEffect } from 'react'
import { TidakTersedia, Shade, labelNomor, tgl, waktu } from '../SumdaBersama'
import { confirmDialog, showToast } from '../../umum/UIFeedback'
import { LampiranPreview } from '../../umum/LampiranPreview'
import type { Caps, Detail, Lampiran } from './tipe'
import { api, ERRORS } from './api'
import { JENIS_LABEL, MAKS_PDF, FIELD, FIELD_LABEL } from './konstanta'
import { StatusBadge } from './Komponen'
import { SelesaiDialog } from './SelesaiDialog'
import { AlasanDialog } from './AlasanDialog'

type Aksi = 'proses' | 'setujui' | 'tolak' | 'batalkan' | 'selesai'

export function DetailPengajuan({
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
  const [selesai, setSelesai] = useState(false)
  const [alasanFor, setAlasanFor] = useState<'tolak' | 'batalkan' | null>(null)
  const [preview, setPreview] = useState<{ url: string; name: string } | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const muat = useCallback(async () => {
    try {
      setD(await api<Detail>(`/karier/${encodeURIComponent(id)}`))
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
      <Shade onClose={onClose} label="Detail pengajuan">
        <p className="sdl-sumda__muted">{error || 'Memuat…'}</p>
        <footer>
          <button type="button" className="btn" onClick={onClose}>
            Tutup
          </button>
        </footer>
      </Shade>
    )
  const k = d.item
  const terbuka = ['Diajukan', 'Diproses', 'Disetujui'].includes(k.status)
  const sayaPencatat = k.createdBy === userId || k.updatedBy === userId

  async function jalankan(aksi: Aksi, catatan = '') {
    if (
      aksi === 'setujui' &&
      !(await confirmDialog(`Setujui pengajuan ${JENIS_LABEL[k.jenis]} untuk ${k.personel.nama}?`, {
        confirmLabel: 'Setujui',
      }))
    )
      return
    setBusy(true)
    try {
      await api(`/karier/${encodeURIComponent(k.id)}/aksi`, 'POST', { aksi, catatan, version: k.version })
      showToast(
        {
          proses: 'Pengajuan diproses.',
          setujui: 'Pengajuan disetujui.',
          tolak: 'Pengajuan ditolak.',
          batalkan: 'Pengajuan dibatalkan.',
          selesai: '',
        }[aksi],
      )
      onChanged()
    } catch (e) {
      showToast((e as Error).message, 'error')
    } finally {
      setBusy(false)
      void muat()
    }
  }

  async function unggah(f: File) {
    if (f.size > MAKS_PDF) {
      showToast(ERRORS.file_too_large, 'error')
      return
    }
    const fd = new FormData()
    fd.append('file', f, f.name.replace(/[^\x20-\x7e]/g, '_'))
    setBusy(true)
    try {
      await api(`/karier/${encodeURIComponent(k.id)}/lampiran`, 'POST', fd)
      showToast('Lampiran diunggah.')
    } catch (e) {
      showToast((e as Error).message, 'error')
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
      void muat()
    }
  }
  async function hapus(l: Lampiran) {
    if (!(await confirmDialog(`Hapus lampiran ${l.filename}?`, { confirmLabel: 'Hapus', danger: true }))) return
    try {
      await api(`/karier/${encodeURIComponent(k.id)}/lampiran/${encodeURIComponent(l.id)}`, 'DELETE')
      showToast('Lampiran dihapus.')
    } catch (e) {
      showToast((e as Error).message, 'error')
    }
    void muat()
  }

  const bisaHapusLampiran = (l: Lampiran) =>
    caps?.canManage && ['Diajukan', 'Diproses'].includes(k.status) && (l.uploadedBy === userId || caps.canApprove)
  return (
    <Shade onClose={onClose} label={`Pengajuan ${k.personel.nama}`} busy={busy}>
      <header>
        <span className="sdl-progar__eyebrow">KARIER &amp; MUTASI</span>
        <h2>
          {JENIS_LABEL[k.jenis]} · {k.personel.nama}
        </h2>
        <p>
          <StatusBadge status={k.status} /> <span className="sdl-sumda__mono">{labelNomor(k.personel)}</span>
          {k.nomorReferensi && (
            <>
              {' '}
              · Ref. <span className="sdl-sumda__mono">{k.nomorReferensi}</span>
            </>
          )}
        </p>
      </header>
      {k.personel.terarsip && (
        <p className="sdl-sumda__notice is-warn">Personel sudah diarsipkan; pengajuan ini hanya bisa dibatalkan.</p>
      )}
      {k.status === 'Diproses' && caps?.canApprove && sayaPencatat && (
        <p className="sdl-sumda__notice">
          Anda mencatat atau terakhir mengubah pengajuan ini, jadi keputusannya harus diambil pemegang hak setuju lain.
        </p>
      )}

      {k.jenis !== 'KGB' && (
        <table className="sdl-karier__banding">
          <thead>
            <tr>
              <th></th>
              <th>Sekarang (Master Personel)</th>
              <th>{k.status === 'Selesai' ? 'Diterapkan' : 'Usulan'}</th>
            </tr>
          </thead>
          <tbody>
            {FIELD[k.jenis].map((f) => {
              const now =
                f === 'pangkat' ? k.personel.pangkatLabel : f === 'jabatan' ? k.personel.jabatan : k.personel.bagian
              const ditr = k.diterapkan?.fields?.[f]
              const usul = f === 'pangkat' ? k.usulan.pangkatLabel : k.usulan[f]
              const baru =
                ditr && f === 'pangkat' && ditr.baru === k.usulan.pangkat ? k.usulan.pangkatLabel : ditr?.baru
              const koreksi = k.diterapkan?.dikoreksi?.includes(f)
              return (
                <tr key={f}>
                  <th scope="row">{FIELD_LABEL[f]}</th>
                  <td>{now || '—'}</td>
                  <td>
                    {ditr ? `${ditr.lama || '—'} → ${baru}` : usul || '—'}
                    {koreksi && (
                      <small
                        className="sdl-sumda__flag"
                        title="Nilai yang diterapkan berbeda dari usulan yang disetujui"
                      >
                        Dikoreksi saat selesai
                      </small>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <dl className="sdl-sumda__detail">
        <div>
          <dt>Tanggal usulan</dt>
          <dd className="sdl-sumda__mono">{tgl(k.tanggalUsulan)}</dd>
        </div>
        <div>
          <dt>Tanggal efektif (TMT)</dt>
          <dd className="sdl-sumda__mono">{k.tanggalEfektif ? tgl(k.tanggalEfektif) : '—'}</dd>
        </div>
        <div>
          <dt>Dicatat oleh</dt>
          <dd>{k.createdByName || '—'}</dd>
        </div>
        <div>
          <dt>Diputus oleh</dt>
          <dd>{k.decidedByName ? `${k.decidedByName}, ${waktu(k.decidedAt ?? '')}` : '—'}</dd>
        </div>
      </dl>
      {k.catatan && (
        <div className="sdl-sumda__catatan">
          <strong>Catatan</strong>
          <p>{k.catatan}</p>
        </div>
      )}

      <section className="sdl-sumda__riwayat" aria-label="Lampiran">
        <strong>Lampiran PDF ({d.lampiran.length}/10)</strong>
        {d.lampiran.length === 0 ? (
          <p className="sdl-sumda__muted">Belum ada lampiran.</p>
        ) : (
          <ol className="sdl-karier__lampiran">
            {d.lampiran.map((l) => (
              <li key={l.id}>
                <button
                  type="button"
                  className="sdl-sumda__link"
                  onClick={() =>
                    setPreview({
                      url: `/api/v1/subbagsumda/karier/${encodeURIComponent(k.id)}/lampiran/${encodeURIComponent(l.id)}`,
                      name: l.filename,
                    })
                  }
                >
                  {l.filename}
                </button>
                <span className="sdl-sumda__muted">
                  {l.size < 1024 ? '< 1 KB' : `${Math.round(l.size / 1024)} KB`} · {l.uploadedByName}
                </span>
                {bisaHapusLampiran(l) ? (
                  <button type="button" className="btn sdl-progar__danger" onClick={() => void hapus(l)}>
                    Hapus
                  </button>
                ) : (
                  <span />
                )}
              </li>
            ))}
          </ol>
        )}
        {caps?.canManage && terbuka && d.lampiran.length < 10 && (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="application/pdf,.pdf"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void unggah(f)
              }}
            />
            <button type="button" className="btn" disabled={busy} onClick={() => fileRef.current?.click()}>
              Unggah PDF (maks. 5 MB)
            </button>
          </>
        )}
      </section>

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
        {caps?.canManage &&
          ['Diajukan', 'Diproses'].includes(k.status) &&
          (k.createdBy === userId || caps.canApprove) && (
            <button
              type="button"
              className="btn sdl-progar__danger"
              disabled={busy}
              onClick={() => setAlasanFor('batalkan')}
            >
              Batalkan
            </button>
          )}
        <span className="sdl-sumda__grow" />
        <button type="button" className="btn" onClick={onClose}>
          Tutup
        </button>
        {caps?.canManage && k.status === 'Diajukan' && !k.personel.terarsip && (
          <button type="button" className="btn primary" disabled={busy} onClick={() => void jalankan('proses')}>
            Proses
          </button>
        )}
        {caps?.canApprove && k.status === 'Diproses' && !sayaPencatat && !k.personel.terarsip && (
          <>
            <button
              type="button"
              className="btn sdl-progar__danger"
              disabled={busy}
              onClick={() => setAlasanFor('tolak')}
            >
              Tolak
            </button>
            <button type="button" className="btn primary" disabled={busy} onClick={() => void jalankan('setujui')}>
              Setujui
            </button>
          </>
        )}
        {caps?.canManage && k.status === 'Disetujui' && !k.personel.terarsip && (
          <button type="button" className="btn primary" disabled={busy} onClick={() => setSelesai(true)}>
            Tandai selesai…
          </button>
        )}
      </footer>
      {selesai && (
        <SelesaiDialog
          k={k}
          onClose={() => setSelesai(false)}
          onDone={() => {
            setSelesai(false)
            showToast('Pengajuan selesai; Master Personel diperbarui.')
            onChanged()
            void muat()
          }}
          onReload={() => void muat()}
        />
      )}
      {alasanFor && (
        <AlasanDialog
          judul={alasanFor === 'tolak' ? 'Tolak pengajuan' : 'Batalkan pengajuan'}
          onClose={() => setAlasanFor(null)}
          onSubmit={async (alasan) => {
            const a = alasanFor
            setAlasanFor(null)
            await jalankan(a, alasan)
          }}
        />
      )}
      {preview && (
        <LampiranPreview
          stored={{ url: preview.url, name: preview.name, mime: 'application/pdf' }}
          maxBytes={MAKS_PDF}
          title="Lampiran Karier & Mutasi"
          note="Pratinjau berkas pendukung pengajuan."
          onClose={() => setPreview(null)}
        />
      )}
    </Shade>
  )
}
