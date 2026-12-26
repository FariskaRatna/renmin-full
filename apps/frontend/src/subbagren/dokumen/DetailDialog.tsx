import { type ReactNode, useState, useEffect, useRef, useMemo, Fragment } from 'react'
import {
  type Katalog,
  type Tahap,
  cekLabel,
  ulangKe,
  tahapNonaktif,
  periodeLabel,
  tanggalTahap,
  ringkasTahap,
} from '../DokumenTahap'
import { type Sumber, SUMBER_LABEL } from '../SumberSurat'
import { rupiah } from '../Progar'
import type { Doc, LampiranDok } from './tipe'
import { tgl, orderedIsian, ukuran } from './format'
import { BASE } from './konstanta'

export function DetailDialog({
  doc,
  lampiranDok,
  tanpaSah,
  showApprovalDetails,
  showAnggaran,
  onAnggaran,
  katalog,
  blocked,
  statusOf,
  actions,
  extra,
  tautan,
  onClose,
  onPreview,
  onRiwayat,
  signed,
  tahapActions,
  onUbahTahap,
  onOpenSumber,
}: {
  doc: Doc
  lampiranDok?: { canEdit: boolean; busy: boolean; onAdd: () => void; onDelete: (l: LampiranDok) => void }
  tanpaSah: boolean
  showAnggaran: boolean
  onAnggaran?: () => void
  katalog: Katalog | null
  blocked: boolean
  statusOf: (d: Doc) => { cls: string; label: string }
  actions: ReactNode
  extra?: ReactNode
  tautan?: ReactNode
  showApprovalDetails: boolean
  signed: { t: Tahap; b: Tahap['berkas'][number] }[]
  tahapActions: (t: Tahap) => ReactNode
  onUbahTahap?: (t: Tahap) => void
  onOpenSumber?: (s: Sumber) => void
  onClose: () => void
  onPreview: (url: string, name: string) => void
  onRiwayat?: () => void
}) {
  const [lihat, setLihat] = useState<string | null>(null)
  const [saring, setSaring] = useState('')
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || blocked || e.defaultPrevented) return
      e.preventDefault()
      if (lihat) setLihat(null)
      else onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [blocked, onClose, lihat])
  const dialogRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    dialogRef.current?.scrollTo({ top: 0 })
  }, [lihat])
  const st = statusOf(doc)
  const fieldLabel = (pekerjaan: string, key: string) =>
    katalog?.pekerjaan[pekerjaan]?.fields.find((f) => f.key === key)
  const jumlahPekerjaan = useMemo(() => {
    const m = new Map<string, [string, string, number]>()
    for (const t of doc.tahap) {
      const e = m.get(t.pekerjaan)
      if (e) e[2]++
      else m.set(t.pekerjaan, [t.pekerjaan, t.pekerjaanLabel, 1])
    }
    return [...m.values()]
  }, [doc.tahap])
  const belum = doc.tahap.filter((t) => t.cekStatus !== 'diterima').length
  const shown =
    saring === ''
      ? doc.tahap
      : saring === 'belum'
        ? doc.tahap.filter((t) => t.cekStatus !== 'diterima')
        : doc.tahap.filter((t) => t.pekerjaan === saring)
  const badgeCek = (t: Tahap) => (
    <span
      className={`sdl-progar__badge ${t.cekStatus === 'diterima' ? 'is-disetujui' : t.cekStatus === 'dikembalikan' ? 'is-ditolak' : 'is-draft'}`}
    >
      {cekLabel(t.cekStatus)}
    </span>
  )
  const judulTahap = (t: Tahap) => {
    const u = ulangKe(doc.tahap, t)
    return `${t.pekerjaanLabel}${u.total > 1 ? ` ke-${u.ke}` : ''}`
  }

  const tv = lihat ? doc.tahap.find((t) => t.id === lihat) : undefined
  if (lihat && tv) {
    const nav = shown.includes(tv) ? shown : doc.tahap
    const i = nav.indexOf(tv)
    const prev = nav[i - 1]
    const next = nav[i + 1]
    const slots = katalog?.pekerjaan[tv.pekerjaan]?.berkas ?? []
    const bySlot = [
      ...slots.map((s) => ({ s, files: tv.berkas.filter((b) => b.slot === s.slot) })),
      ...[...new Set(tv.berkas.map((b) => b.slot))]
        .filter((x) => !slots.some((s) => s.slot === x))
        .map((x) => ({
          s: { slot: x, label: x } as { slot: string; label: string; utama?: boolean },
          files: tv.berkas.filter((b) => b.slot === x),
        })),
    ]
    return (
      <div
        className="sdl-progar__shade"
        role="presentation"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget && !blocked) onClose()
        }}
      >
        <div
          ref={dialogRef}
          className="sdl-progar__dialog sdl-progar__detail"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sdl-tahap-title"
        >
          <div className="sdl-progar__backbar">
            <button type="button" className="btn sdl-progar__back" onClick={() => setLihat(null)}>
              ← Kembali
            </button>
            <span className="sdl-progar__muted sdl-progar__num">
              Tahap {doc.tahap.indexOf(tv) + 1} dari {doc.tahap.length}
            </span>
          </div>
          <header className="sdl-progar__tahap-head">
            <span className="sdl-progar__eyebrow">
              {doc.jenisLabel} · {doc.judul}
            </span>
            <h2 id="sdl-tahap-title">{judulTahap(tv)}</h2>
            <p>
              {badgeCek(tv)}
              <span className="sdl-progar__muted">
                Diperbarui {tv.updatedByName}, <span className="sdl-progar__num">{tgl(tv.updatedAt.slice(0, 10))}</span>
              </span>
            </p>
          </header>
          {tv.cekStatus === 'dikembalikan' && tv.cekNote && (
            <p className="sdl-progar__rejected">
              Dikembalikan {tv.cekByName}: “{tv.cekNote}”
            </p>
          )}
          {tv.sumber && (
            <p className="sdl-sumber-link">
              <span>Sumber: {SUMBER_LABEL[tv.sumber.jenis]}</span>
              {onOpenSumber ? (
                <button type="button" className="sdl-progar__link" onClick={() => onOpenSumber(tv.sumber!)}>
                  {tv.sumber.label}
                </button>
              ) : (
                <strong>{tv.sumber.label}</strong>
              )}
              <small className="sdl-progar__muted">PDF surat dibuka dari sumbernya.</small>
            </p>
          )}
          <section className="sdl-progar__detail-tahap" aria-label="Isian">
            <h3>Isian</h3>
            {Object.keys(tv.isian).length === 0 ? (
              <p className="sdl-progar__muted">Belum ada isian.</p>
            ) : (
              <dl className="sdl-progar__meta-list">
                {orderedIsian(tv, katalog).map(([k, v]) => {
                  const f = fieldLabel(tv.pekerjaan, k)
                  return (
                    <Fragment key={k}>
                      <dt>{f?.label ?? k}</dt>
                      <dd
                        className={f?.type === 'date' || f?.type === 'number' ? 'sdl-progar__num' : 'sdl-progar__pre'}
                      >
                        {f?.type === 'date' ? tgl(v) : v}
                      </dd>
                    </Fragment>
                  )
                })}
              </dl>
            )}
          </section>
          <section className="sdl-progar__detail-tahap" aria-label="Lampiran">
            <h3>
              Lampiran <span className="sdl-progar__muted sdl-progar__num">({tv.berkas.length})</span>
            </h3>
            <dl className="sdl-progar__meta-list">
              {bySlot.map(({ s, files }) => (
                <Fragment key={s.slot}>
                  <dt>
                    {s.label}
                    {s.utama && <small className="sdl-progar__muted"> · bukti utama</small>}
                  </dt>
                  <dd>
                    {files.length ? (
                      files.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          className="sdl-progar__file"
                          title={`Lihat ${b.filename}`}
                          onClick={() =>
                            onPreview(`${BASE}/dokumen/${doc.id}/tahap/${tv.id}/lampiran/${b.id}`, b.filename)
                          }
                        >
                          👁 {b.filename}
                        </button>
                      ))
                    ) : (
                      <span className="sdl-progar__muted">{s.utama ? 'Belum dilampirkan' : '–'}</span>
                    )}
                  </dd>
                </Fragment>
              ))}
            </dl>
          </section>
          <section className="sdl-progar__detail-tahap" aria-label="Pemeriksaan">
            <h3>Pemeriksaan Kasubbagren</h3>
            <p className="sdl-progar__cek-line">
              {badgeCek(tv)}
              {tv.cekByName && tv.cekStatus !== 'menunggu' && (
                <span className="sdl-progar__muted">
                  {tv.cekByName}, <span className="sdl-progar__num">{tgl(tv.cekAt?.slice(0, 10) ?? null)}</span>
                </span>
              )}
              {tahapActions(tv)}
            </p>
          </section>
          <footer className="sdl-progar__detail-actions">
            <span className="sdl-progar__footer-left sdl-progar__pager">
              <button
                type="button"
                className="btn"
                disabled={!prev}
                onClick={() => prev && setLihat(prev.id)}
                title={prev ? judulTahap(prev) : undefined}
              >
                ‹ Sebelumnya
              </button>
              <button
                type="button"
                className="btn"
                disabled={!next}
                onClick={() => next && setLihat(next.id)}
                title={next ? judulTahap(next) : undefined}
              >
                Berikutnya ›
              </button>
            </span>
            {onUbahTahap && (
              <button type="button" className="btn" onClick={() => onUbahTahap(tv)}>
                Ubah Tahap
              </button>
            )}
          </footer>
        </div>
      </div>
    )
  }

  return (
    <div
      className="sdl-progar__shade"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !blocked) onClose()
      }}
    >
      <div
        ref={dialogRef}
        className="sdl-progar__dialog sdl-progar__detail"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sdl-detail-title"
      >
        <header>
          <span className="sdl-progar__eyebrow">
            {doc.jenisLabel} · TA {doc.tahun}
          </span>
          <h2 id="sdl-detail-title">{doc.judul}</h2>
          <p>
            <span className={`sdl-progar__badge ${st.cls}`}>{st.label}</span>
            {doc.penggantiDari && <span className="sdl-progar__tag">Revisi</span>}
          </p>
        </header>
        <dl className="sdl-progar__meta-list">
          <dt>Nomor</dt>
          <dd>{doc.nomor || '–'}</dd>
          <dt>Tanggal</dt>
          <dd className="sdl-progar__num">{tgl(doc.tanggal) || '–'}</dd>
          <dt>Diunggah</dt>
          <dd>
            {doc.createdByName}, <span className="sdl-progar__num">{tgl(doc.createdAt.slice(0, 10))}</span>
          </dd>
          {doc.reviewedByName && (showApprovalDetails || doc.status === 'ditolak') && (
            <>
              <dt>{doc.status === 'ditolak' ? 'Ditolak' : 'Disahkan'}</dt>
              <dd>
                {doc.reviewedByName},{' '}
                <span className="sdl-progar__num">{tgl(doc.reviewedAt?.slice(0, 10) ?? null)}</span>
                {doc.reviewNote && ` — “${doc.reviewNote}”`}
              </dd>
            </>
          )}
          {doc.final && (
            <>
              <dt>{tanpaSah ? 'Selesai' : 'Final'}</dt>
              <dd>
                {doc.finalByName}, <span className="sdl-progar__num">{tgl(doc.finalAt?.slice(0, 10) ?? null)}</span>
              </dd>
            </>
          )}
          {showApprovalDetails &&
            (tanpaSah ? (
              <>
                <dt>Pengesahan</dt>
                <dd className="sdl-progar__muted">
                  Tidak diperlukan — dokumen ditandai Selesai setelah semua tahap diterima Kasubbagren.
                </dd>
              </>
            ) : (
              <>
                <dt>PDF dokumen</dt>
                <dd>
                  {doc.berkas && (
                    <button
                      type="button"
                      className="sdl-progar__file"
                      onClick={() => onPreview(`${BASE}/dokumen/${doc.id}/berkas`, doc.berkas!.filename)}
                    >
                      👁 {doc.berkas.filename}
                    </button>
                  )}
                  {signed.map(({ t, b }) => (
                    <button
                      key={b.id}
                      type="button"
                      className="sdl-progar__file"
                      onClick={() => onPreview(`${BASE}/dokumen/${doc.id}/tahap/${t.id}/lampiran/${b.id}`, b.filename)}
                    >
                      👁 {b.filename}
                    </button>
                  ))}
                  {!doc.berkas && !signed.length && (
                    <span className="sdl-progar__muted">
                      {(() => {
                        const sah = (katalog?.jenis[doc.jenis] ?? []).find(
                          (p) =>
                            !tahapNonaktif(katalog, doc.jenis, p) &&
                            katalog?.pekerjaan[p]?.berkas.some((s) => s.slot === 'dokumen_sah'),
                        )
                        return sah
                          ? `Belum ada — lampirkan “Dokumen yang sudah ditandatangani” di tahap ${katalog!.pekerjaan[sah].label}`
                          : katalog?.jenis[doc.jenis]?.length
                            ? 'Belum ada — unggah PDF bertanda tangan ke dokumen ini'
                            : 'Belum ada'
                      })()}
                    </span>
                  )}
                </dd>
              </>
            ))}
          {doc.periode && (
            <>
              <dt>Periode</dt>
              <dd>
                {periodeLabel(doc.periode)} {doc.tahun}
              </dd>
            </>
          )}
          {showAnggaran && (
            <>
              <dt>Anggaran (estimasi)</dt>
              <dd className="sdl-progar__anggaran">
                <span>
                  {doc.anggaran ? (
                    <strong className="sdl-progar__num">{rupiah(doc.anggaran)}</strong>
                  ) : (
                    <span className="sdl-progar__muted">Belum diisi</span>
                  )}
                  {onAnggaran && (
                    <button type="button" className="sdl-progar__mini" onClick={onAnggaran}>
                      {doc.anggaran ? 'Ubah' : 'Isi'}
                    </button>
                  )}
                </span>
                {doc.anggaran && doc.hibah && (
                  <small>
                    <span className="sdl-progar__tag">Dana hibah</span>
                  </small>
                )}
                {doc.anggaran && doc.anggaranNote && <small>{doc.anggaranNote}</small>}
                {doc.anggaran && doc.anggaranByName && (
                  <small className="sdl-progar__muted">
                    Diperbarui {doc.anggaranByName},{' '}
                    <span className="sdl-progar__num">{tgl(doc.anggaranAt?.slice(0, 10) ?? null)}</span>
                  </small>
                )}
              </dd>
            </>
          )}
          {tautan}
          {doc.keterangan && (
            <>
              <dt>Keterangan</dt>
              <dd>{doc.keterangan}</dd>
            </>
          )}
        </dl>
        {onRiwayat && (
          <button type="button" className="sdl-progar__history" onClick={onRiwayat}>
            🕘 Lihat riwayat versi
          </button>
        )}
        {lampiranDok && (
          <section className="sdl-progar__detail-tahap" aria-label="Lampiran dokumen">
            <h3>
              Lampiran Dokumen <span className="sdl-progar__muted sdl-progar__num">({doc.lampiran.length})</span>
            </h3>
            <p className="sdl-progar__muted sdl-progar__lampdok-note">
              {lampiranDok.canEdit
                ? 'Berkas pendukung di luar tahap pekerjaan: PDF, Excel (.xlsx), atau Word (.docx), maks 20 MB per berkas.'
                : doc.final
                  ? 'Terkunci: dokumen sudah final.'
                  : 'Berkas pendukung di luar tahap pekerjaan.'}
            </p>
            {doc.lampiran.length > 0 && (
              <ul className="sdl-progar__lampdok">
                {doc.lampiran.map((l) => (
                  <li key={l.id}>
                    <span className={`sdl-progar__lampdok-jenis is-${l.jenis}`}>{l.jenis.toUpperCase()}</span>
                    <span className="sdl-progar__lampdok-main">
                      <button
                        type="button"
                        className="sdl-progar__file is-full"
                        title={l.jenis === 'pdf' ? `Lihat ${l.filename}` : `Unduh ${l.filename}`}
                        onClick={() => onPreview(`${BASE}/dokumen/${doc.id}/lampiran/${l.id}`, l.filename)}
                      >
                        {l.jenis === 'pdf' ? '👁' : '⬇'} {l.filename}
                      </button>
                      <small className="sdl-progar__muted">
                        {l.uploadedByName},{' '}
                        <span className="sdl-progar__num">
                          {tgl(l.uploadedAt.slice(0, 10))} · {ukuran(l.size)}
                        </span>
                      </small>
                    </span>
                    {lampiranDok.canEdit && (
                      <button
                        type="button"
                        className="sdl-progar__mini"
                        aria-label={`Hapus ${l.filename}`}
                        onClick={() => lampiranDok.onDelete(l)}
                      >
                        Hapus
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {lampiranDok.canEdit ? (
              <button type="button" className="btn" disabled={lampiranDok.busy} onClick={lampiranDok.onAdd}>
                {lampiranDok.busy ? 'Mengunggah…' : '＋ Tambah Lampiran'}
              </button>
            ) : (
              doc.lampiran.length === 0 && <p className="sdl-progar__muted">Tidak ada lampiran dokumen.</p>
            )}
          </section>
        )}
        {extra}
        <section className="sdl-progar__detail-tahap" aria-label="Tahap pekerjaan">
          <h3>Tahap Pekerjaan</h3>
          {doc.tahap.length === 0 ? (
            <p className="sdl-progar__muted">Belum ada tahap pekerjaan yang dicatat.</p>
          ) : (
            <>
              {(jumlahPekerjaan.length > 1 || belum > 0) && doc.tahap.length > 3 && (
                <div className="sdl-progar__filters" role="group" aria-label="Saring tahap">
                  <button
                    type="button"
                    className={saring === '' ? 'is-on' : undefined}
                    aria-pressed={saring === ''}
                    onClick={() => setSaring('')}
                  >
                    Semua <span className="sdl-progar__num">{doc.tahap.length}</span>
                  </button>
                  {belum > 0 && (
                    <button
                      type="button"
                      className={saring === 'belum' ? 'is-on' : undefined}
                      aria-pressed={saring === 'belum'}
                      onClick={() => setSaring('belum')}
                    >
                      Belum diterima <span className="sdl-progar__num">{belum}</span>
                    </button>
                  )}
                  {jumlahPekerjaan.length > 1 &&
                    jumlahPekerjaan.map(([k, label, n]) => (
                      <button
                        key={k}
                        type="button"
                        className={saring === k ? 'is-on' : undefined}
                        aria-pressed={saring === k}
                        onClick={() => setSaring(k)}
                      >
                        {label} <span className="sdl-progar__num">{n}</span>
                      </button>
                    ))}
                </div>
              )}
              <div className="table-scroll">
                <table className="data-table sdl-progar__table sdl-progar__register">
                  <thead>
                    <tr>
                      <th className="sdl-progar__num">No</th>
                      <th>Tanggal</th>
                      <th>Pekerjaan</th>
                      <th className="sdl-progar__ringkas">Ringkasan</th>
                      <th className="sdl-progar__col-lamp">Lampiran</th>
                      <th>Pemeriksaan</th>
                      <th scope="col">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((t) => {
                      const no = doc.tahap.indexOf(t) + 1
                      const u = ulangKe(doc.tahap, t)
                      const tg = tanggalTahap(t, katalog)
                      return (
                        <tr
                          key={t.id}
                          className="sdl-progar__row-link"
                          onClick={(e) => {
                            if (!(e.target as HTMLElement).closest('button')) setLihat(t.id)
                          }}
                        >
                          <td className="sdl-progar__num">{no}</td>
                          <td className="sdl-progar__num sdl-progar__nowrap">
                            {tg ? tgl(tg) : <span className="sdl-progar__muted">–</span>}
                          </td>
                          <td>
                            <button
                              type="button"
                              className="sdl-progar__open"
                              onClick={() => setLihat(t.id)}
                              title="Buka detail tahap"
                            >
                              {t.pekerjaanLabel}
                            </button>
                            {u.total > 1 && <span className="sdl-progar__ke"> ke-{u.ke}</span>}
                            {tahapNonaktif(katalog, doc.jenis, t.pekerjaan) && (
                              <span
                                className="sdl-progar__tag sdl-progar__tag-off"
                                title="Tahap ini sudah tidak ditawarkan untuk dokumen baru. Data yang tercatat tetap bisa diubah."
                              >
                                nonaktif di Master Data
                              </span>
                            )}
                          </td>
                          <td className="sdl-progar__ringkas">
                            {t.sumber && (
                              <span className="sdl-progar__tag sdl-sumber-tag" title={t.sumber.label}>
                                🔗 {SUMBER_LABEL[t.sumber.jenis]}
                              </span>
                            )}
                            {ringkasTahap(t, katalog) || <span className="sdl-progar__muted">–</span>}
                          </td>
                          <td className="sdl-progar__num sdl-progar__col-lamp">
                            {t.berkas.length ? `📎 ${t.berkas.length}` : <span className="sdl-progar__muted">–</span>}
                          </td>
                          <td>
                            {badgeCek(t)}
                            {t.cekStatus === 'dikembalikan' && t.cekNote && (
                              <small className="sdl-progar__rejected">“{t.cekNote}”</small>
                            )}
                            {tahapActions(t)}
                          </td>
                          <td>
                            <div className="sdl-progar__reg-actions">
                              {onUbahTahap && (
                                <button type="button" className="sdl-progar__mini" onClick={() => onUbahTahap(t)}>
                                  Ubah
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              {shown.length === 0 && <p className="sdl-progar__muted">Tidak ada tahap untuk saringan ini.</p>}
            </>
          )}
        </section>
        <footer className="sdl-progar__detail-actions">
          {actions}
          <button type="button" className="btn" onClick={onClose}>
            Tutup
          </button>
        </footer>
      </div>
    </div>
  )
}
