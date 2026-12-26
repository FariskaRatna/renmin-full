import { useRef, useState, useEffect } from 'react'
import { showToast, confirmDialog } from '../../umum/UIFeedback'
import type { Surat, UnitKey, Berkas } from './tipe'
import { BASE, ERRORS, api } from './api'
import { PERAN, UNIT_LABEL, STATUS, KEPADA_UNIT } from './konstanta'
import { ukuran, tgl, tujuanText } from './format'

export function DetailSurat({
  s,
  unit,
  mode,
  canManage,
  blocked,
  onClose,
  onEdit,
  onPreview,
  run,
  extraActions,
  eyebrow,
}: {
  s: Surat
  unit: UnitKey
  mode: 'keluar' | 'masuk'
  canManage: boolean
  userId: string
  blocked: boolean
  extraActions?: React.ReactNode
  eyebrow?: string
  onClose: () => void
  onEdit: () => void
  onPreview: (url: string, name: string) => void
  run: (fn: () => Promise<unknown>, ok: string) => Promise<void>
}) {
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [peran, setPeran] = useState<'naskah' | 'lampiran'>('naskah')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !blocked && !e.defaultPrevented) {
        e.preventDefault()
        onClose()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [blocked, onClose])
  const editable = mode === 'keluar' && canManage && (s.status === 'draft' || s.status === 'ditolak')
  const base = mode === 'keluar' ? `${BASE}/${unit}/keluar/${s.id}` : `${BASE}/${unit}/masuk/${s.id}`
  const buka = (b: Berkas) => {
    const url = `${base}/berkas/${b.id}`
    if (b.jenis === 'pdf') onPreview(url, b.filename)
    else {
      const a = document.createElement('a')
      a.href = url
      a.download = b.filename
      a.click()
    }
  }
  const pilih = (p: 'naskah' | 'lampiran') => {
    setPeran(p)
    fileRef.current?.click()
  }
  async function unggah(list: FileList | null) {
    const files = list ? [...list] : []
    if (fileRef.current) fileRef.current.value = ''
    if (!files.length) return
    const salah = files.find((f) =>
      peran === 'naskah' ? !/\.pdf$/i.test(f.name) : !/\.(pdf|xlsx|docx)$/i.test(f.name),
    )
    if (salah) {
      showToast(
        peran === 'naskah'
          ? `Naskah harus PDF ("${salah.name}").`
          : `"${salah.name}" bukan PDF, Excel (.xlsx), atau Word (.docx).`,
        'error',
      )
      return
    }
    if (files.some((f) => f.size > 20 * 1024 * 1024)) {
      showToast(ERRORS.file_too_large, 'error')
      return
    }
    setBusy(true)
    await run(
      async () => {
        for (const f of peran === 'naskah' ? files.slice(0, 1) : files) {
          const fd = new FormData()
          fd.append('file', f)
          await api(`/${unit}/keluar/${s.id}/berkas?peran=${peran}`, 'POST', fd)
        }
      },
      peran === 'naskah' ? 'Naskah disimpan.' : `${files.length} lampiran ditambahkan.`,
    )
    setBusy(false)
  }
  const naskah = s.berkas.filter((b) => b.peran !== 'lampiran')
  const lampiran = s.berkas.filter((b) => b.peran === 'lampiran')
  const daftarBerkas = (list: Berkas[]) =>
    list.length ? (
      <ul className="sdl-surat__berkas">
        {list.map((b) => (
          <li key={b.id}>
            <span className={`sdl-surat__jenis is-${b.jenis}`}>{b.jenis.toUpperCase()}</span>
            <span className="sdl-surat__berkas-main">
              <button type="button" className="sdl-progar__file is-full" onClick={() => buka(b)}>
                {b.jenis === 'pdf' ? '👁' : '⬇'} {b.filename}
              </button>
              <small className="sdl-progar__muted">
                {PERAN[b.peran]} · <span className="sdl-progar__num">{ukuran(b.size)}</span>
              </small>
            </span>
            {editable && b.peran !== 'naskah_ttd' && (
              <button
                type="button"
                className="sdl-progar__mini"
                aria-label={`Hapus ${b.filename}`}
                onClick={async () => {
                  if (await confirmDialog(`Hapus "${b.filename}"?`, { confirmLabel: 'Hapus' }))
                    await run(() => api(`/${unit}/keluar/${s.id}/berkas/${b.id}`, 'DELETE'), 'Berkas dihapus.')
                }}
              >
                Hapus
              </button>
            )}
          </li>
        ))}
      </ul>
    ) : null

  return (
    <div
      className="sdl-progar__shade"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !blocked) onClose()
      }}
    >
      <div
        className="sdl-progar__dialog sdl-progar__detail"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sdl-surat-title"
      >
        <input
          ref={fileRef}
          type="file"
          hidden
          multiple={peran === 'lampiran'}
          accept={peran === 'naskah' ? 'application/pdf,.pdf' : '.pdf,.xlsx,.docx,application/pdf'}
          onChange={(e) => void unggah(e.target.files)}
        />
        <header>
          <span className="sdl-progar__eyebrow">
            {eyebrow ??
              (mode === 'masuk' ? `Surat masuk dari ${s.unitPengirimLabel}` : `Surat keluar ${UNIT_LABEL[unit]}`)}
          </span>
          <h2 id="sdl-surat-title">{s.perihal}</h2>
          <p>
            {mode === 'masuk' ? (
              s.diterimaAt ? (
                <span className="sdl-progar__badge is-disetujui">Diterima</span>
              ) : (
                <span className="sdl-progar__badge is-draft">Belum diterima</span>
              )
            ) : (
              <span className={`sdl-progar__badge ${STATUS[s.status].cls}`}>{STATUS[s.status].label}</span>
            )}
            {s.sifat === 'Kilat' && <span className="sdl-progar__tag">Kilat</span>}
          </p>
        </header>
        {mode === 'keluar' && s.status === 'ditolak' && s.reviewNote && (
          <p className="sdl-progar__rejected">
            Dikembalikan {s.reviewedByName}: “{s.reviewNote}” — perbaiki lalu ajukan lagi.
          </p>
        )}
        <dl className="sdl-progar__meta-list">
          <dt>Nomor</dt>
          <dd className="sdl-progar__num">{s.nomor || '–'}</dd>
          <dt>Tanggal surat</dt>
          <dd className="sdl-progar__num">{tgl(s.tanggal) || '–'}</dd>
          {mode === 'masuk' && (
            <>
              <dt>Dari</dt>
              <dd>{s.unitPengirimLabel}</dd>
            </>
          )}
          <dt>Tujuan</dt>
          <dd>
            {s.tujuan.length === 0 && !s.tujuanEksternal ? (
              <span className="sdl-progar__muted">Belum dipilih</span>
            ) : (
              <ul className="sdl-surat__tujuan-list">
                {s.tujuan.map((t) => (
                  <li key={t.unit}>
                    <span className={`sdl-surat__unit is-${t.unit}`}>{KEPADA_UNIT[t.unit]}</span>
                    {s.status === 'dikirim' &&
                      (t.diterimaAt ? (
                        <small className="sdl-progar__ok">
                          ✓ diterima {t.diterimaByName}, <span className="sdl-progar__num">{tgl(t.diterimaAt)}</span>
                        </small>
                      ) : (
                        <small className="sdl-progar__muted">belum diterima</small>
                      ))}
                  </li>
                ))}
                {s.tujuanEksternal && (
                  <li>
                    <span>{s.tujuanEksternal}</span>
                    <small className="sdl-progar__muted">
                      eksternal{s.status === 'dikirim' ? ' · dikirim di luar sistem' : ''}
                    </small>
                  </li>
                )}
              </ul>
            )}
          </dd>
          {s.ringkasan && (
            <>
              <dt>Ringkasan</dt>
              <dd className="sdl-progar__pre">{s.ringkasan}</dd>
            </>
          )}
          <dt>Disusun</dt>
          <dd>
            {s.createdByName}, <span className="sdl-progar__num">{tgl(s.createdAt)}</span>
          </dd>
          {s.reviewedByName && s.status !== 'ditolak' && (
            <>
              <dt>Disetujui</dt>
              <dd>
                {s.reviewedByName}, <span className="sdl-progar__num">{tgl(s.reviewedAt)}</span>
              </dd>
            </>
          )}
          {s.sentAt && (
            <>
              <dt>Dikirim</dt>
              <dd>
                {s.sentByName}, <span className="sdl-progar__num">{tgl(s.sentAt)}</span>
              </dd>
            </>
          )}
          {mode === 'masuk' && s.diterimaAt && (
            <>
              <dt>Diterima</dt>
              <dd>
                {s.diterimaByName}, <span className="sdl-progar__num">{tgl(s.diterimaAt)}</span>
              </dd>
            </>
          )}
        </dl>
        <section className="sdl-progar__detail-tahap" aria-label="Berkas surat">
          <h3>Naskah</h3>
          {daftarBerkas(naskah) ?? (
            <p className="sdl-progar__muted">
              {editable ? 'Belum ada naskah. Unggah PDF naskah surat.' : 'Tidak ada naskah.'}
            </p>
          )}
          {editable && (
            <button type="button" className="btn" disabled={busy} onClick={() => pilih('naskah')}>
              {naskah.length ? 'Ganti Naskah (PDF)' : '＋ Unggah Naskah (PDF)'}
            </button>
          )}
          <h3>
            Lampiran <span className="sdl-progar__muted sdl-progar__num">({lampiran.length})</span>
          </h3>
          {daftarBerkas(lampiran) ?? <p className="sdl-progar__muted">Tidak ada lampiran.</p>}
          {editable && (
            <button type="button" className="btn" disabled={busy} onClick={() => pilih('lampiran')}>
              ＋ Tambah Lampiran
            </button>
          )}
        </section>
        <footer className="sdl-progar__detail-actions">
          {mode === 'keluar' && canManage && s.status === 'draft' && !s.submittedAt && (
            <button
              type="button"
              className="btn sdl-progar__danger sdl-progar__footer-left"
              onClick={async () => {
                if (
                  await confirmDialog(`Hapus draf "${s.perihal}"? Nomor ${s.nomor} tidak dipakai lagi.`, {
                    confirmLabel: 'Hapus',
                    danger: true,
                  })
                ) {
                  await run(() => api(`/${unit}/keluar/${s.id}`, 'DELETE'), 'Draf dihapus.')
                  onClose()
                }
              }}
            >
              Hapus Draf
            </button>
          )}
          {editable && (
            <button type="button" className="btn" onClick={onEdit}>
              Ubah
            </button>
          )}
          {editable && (
            <button
              type="button"
              className="btn primary"
              onClick={async () => {
                if (
                  await confirmDialog(
                    `Ajukan "${s.perihal}" ke Kabagrenmin untuk disetujui? Surat tidak bisa diubah selama menunggu.`,
                    { confirmLabel: 'Ajukan' },
                  )
                )
                  await run(
                    () => api(`/${unit}/keluar/${s.id}/ajukan`, 'POST', { version: s.version }),
                    'Surat diajukan ke Kabagrenmin.',
                  )
              }}
            >
              Ajukan ke Kabagrenmin
            </button>
          )}
          {mode === 'keluar' && canManage && s.status === 'disetujui' && (
            <button
              type="button"
              className="btn primary"
              onClick={async () => {
                if (
                  await confirmDialog(
                    `Kirim "${s.perihal}" ke ${tujuanText(s)}?${s.tujuan.length ? ' Surat langsung masuk ke Surat Masuk unit tujuan.' : ''}`,
                    { confirmLabel: 'Kirim' },
                  )
                )
                  await run(
                    () => api(`/${unit}/keluar/${s.id}/kirim`, 'POST', { version: s.version }),
                    'Surat dikirim.',
                  )
              }}
            >
              Kirim
            </button>
          )}
          {mode === 'masuk' && canManage && !s.diterimaAt && (
            <button
              type="button"
              className="btn primary"
              onClick={() =>
                void run(() => api(`/${unit}/masuk/${s.id}/terima`, 'POST', {}), 'Surat ditandai diterima.')
              }
            >
              Tandai Diterima
            </button>
          )}
          {extraActions}
          <button type="button" className="btn" onClick={onClose}>
            Tutup
          </button>
        </footer>
      </div>
    </div>
  )
}
