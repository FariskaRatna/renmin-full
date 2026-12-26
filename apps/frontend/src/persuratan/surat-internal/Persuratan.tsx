import { useState, useRef, useCallback, useEffect, useMemo } from 'react'
import { showToast } from '../../umum/UIFeedback'
import { LampiranPreview } from '../../umum/LampiranPreview'
import type { UnitKey, Caps, Surat, Status } from './tipe'
import { api, changed } from './api'
import { tujuanText, tgl } from './format'
import { UNIT_LABEL, STATUS } from './konstanta'
import { DetailSurat } from './DetailSurat'
import { EditorSurat } from './EditorSurat'
import '../../subbagren/Progar.css'
import '../Persuratan.css'

export default function Persuratan({
  unit,
  mode,
  userId,
  onOpenDisposisi,
  initialID,
}: {
  unit: UnitKey
  mode: 'keluar' | 'masuk'
  userId: string
  onOpenDisposisi?: () => void
  initialID?: string
}) {
  const [caps, setCaps] = useState<Caps | null>(null)
  const [items, setItems] = useState<Surat[] | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [filter, setFilter] = useState<'' | 'aktif' | Status | 'belum' | 'sudah'>('')
  const [cari, setCari] = useState('')
  const [detailId, setDetailId] = useState<string | null>(null)
  const [editor, setEditor] = useState<{ surat?: Surat } | null>(null)
  const [preview, setPreview] = useState<{ url: string; name: string } | null>(null)
  const seq = useRef(0)

  const load = useCallback(async () => {
    const n = ++seq.current
    setLoading(true)
    setError('')
    try {
      const [c, d] = await Promise.all([api<Caps>('/capabilities'), api<{ items: Surat[] }>(`/${unit}/${mode}`)])
      if (n !== seq.current) return
      setCaps(c)
      setItems(d.items)
    } catch (e) {
      if (n === seq.current) setError(e instanceof Error ? e.message : 'Data tidak dapat dimuat.')
    } finally {
      if (n === seq.current) setLoading(false)
    }
  }, [unit, mode])
  useEffect(() => {
    setItems(null)
    setFilter('')
    setDetailId(initialID ?? null)
    void load()
  }, [load, initialID])

  const canManage = Boolean(caps?.units[unit]?.manage)
  const bisaBuat = mode === 'keluar' && canManage && unit !== 'urmin'
  const shown = useMemo(
    () =>
      (items ?? []).filter((s) => {
        if (mode === 'masuk') {
          if (filter === 'belum' && s.diterimaAt) return false
          if (filter === 'sudah' && !s.diterimaAt) return false
        } else if (filter === 'aktif') {
          if (s.status === 'dikirim') return false
        } else if (filter && s.status !== filter) return false
        const q = cari.trim().toLowerCase()
        return !q || `${s.nomor} ${s.perihal} ${tujuanText(s)} ${s.unitPengirimLabel}`.toLowerCase().includes(q)
      }),
    [items, filter, cari, mode],
  )

  async function run(fn: () => Promise<unknown>, ok: string) {
    try {
      await fn()
      showToast(ok, 'success')
      changed()
      await load()
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal.', 'error')
    }
  }

  if (caps && !caps.units[unit]?.read)
    return (
      <div className="sdl-progar">
        <div className="panel sdl-progar__empty">
          <strong>Tidak ada akses</strong>
          <p>Akun ini belum diberi kewenangan membaca persuratan unit ini.</p>
        </div>
      </div>
    )
  const detail = detailId ? items?.find((s) => s.id === detailId) : undefined
  const belum = mode === 'masuk' ? (items ?? []).filter((s) => !s.diterimaAt).length : 0

  return (
    <div className="sdl-progar sdl-surat">
      <div className="sdl-progar__toolbar">
        <label className="sdl-progar__year">
          Tampilkan
          {mode === 'masuk' ? (
            <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
              <option value="">Semua surat</option>
              <option value="belum">Belum diterima{belum ? ` (${belum})` : ''}</option>
              <option value="sudah">Sudah diterima</option>
            </select>
          ) : (
            <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
              <option value="">Semua surat</option>
              <option value="aktif">Belum dikirim</option>
              <option value="draft">Draf</option>
              <option value="diajukan">Menunggu persetujuan</option>
              <option value="ditolak">Dikembalikan</option>
              <option value="disetujui">Siap dikirim</option>
              <option value="dikirim">Dikirim</option>
            </select>
          )}
        </label>
        <label className="sdl-progar__year sdl-surat__cari">
          Cari
          <input
            type="search"
            value={cari}
            placeholder="Nomor, perihal, unit…"
            onChange={(e) => setCari(e.target.value)}
          />
        </label>
        <span className="sdl-progar__grow" />
        <button type="button" className="btn" onClick={() => void load()}>
          Muat ulang
        </button>
        {bisaBuat && (
          <button type="button" className="btn primary" onClick={() => setEditor({})}>
            ＋ Surat Keluar Baru
          </button>
        )}
      </div>
      <p className="sdl-progar__hint">
        {mode === 'masuk' ? (
          <>
            Semua staf {UNIT_LABEL[unit]} bisa membaca surat di sini; tandai <strong>Diterima</strong> setelah dibaca.
            Disposisi Kabagrenmin ada di menu{' '}
            {onOpenDisposisi ? (
              <button type="button" className="sdl-progar__link" onClick={onOpenDisposisi}>
                Disposisi
              </button>
            ) : (
              'Disposisi'
            )}
            .
          </>
        ) : (
          <>
            Susun surat, lampirkan naskah PDF, lalu <strong>Ajukan</strong> ke Kabagrenmin. Setelah disetujui, tekan{' '}
            <strong>Kirim</strong>: surat masuk ke Surat Masuk unit tujuan. Tujuan eksternal dikirim di luar sistem.
          </>
        )}
      </p>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}

      {loading && !items ? (
        <div className="panel sdl-progar__empty">
          <p>Memuat…</p>
        </div>
      ) : items && shown.length === 0 ? (
        <div className="panel sdl-progar__empty">
          <strong>
            {items.length
              ? 'Tidak ada surat untuk saringan ini'
              : mode === 'masuk'
                ? 'Belum ada surat masuk'
                : 'Belum ada surat keluar'}
          </strong>
          <p>
            {mode === 'masuk'
              ? 'Surat yang dikirim unit lain ke unit ini akan tampil di sini.'
              : bisaBuat
                ? 'Tekan “＋ Surat Keluar Baru” untuk menyusun surat.'
                : 'Surat keluar unit ini akan tampil di sini.'}
          </p>
        </div>
      ) : (
        items && (
          <section
            className="panel sdl-progar__program sdl-progar__doclist"
            aria-label={mode === 'masuk' ? 'Daftar surat masuk' : 'Daftar surat keluar'}
          >
            <div className="table-scroll">
              <table className="data-table sdl-progar__table sdl-surat__table">
                <thead>
                  <tr>
                    <th>Nomor · Perihal</th>
                    <th>{mode === 'masuk' ? 'Dari' : 'Tujuan'}</th>
                    <th>{mode === 'masuk' ? 'Dikirim' : 'Tanggal'}</th>
                    <th>Status</th>
                    <th>
                      <span className="sdl-progar__sr">Aksi</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((s) => (
                    <tr
                      key={s.id}
                      className="sdl-progar__row-link"
                      onClick={(e) => {
                        if (!(e.target as HTMLElement).closest('button')) setDetailId(s.id)
                      }}
                    >
                      <td>
                        <span className="sdl-surat__nomor">{s.nomor || '–'}</span>
                        <button type="button" className="sdl-progar__open" onClick={() => setDetailId(s.id)}>
                          {s.perihal}
                        </button>
                        {s.sifat === 'Kilat' && <span className="sdl-progar__tag">Kilat</span>}
                      </td>
                      <td>
                        {mode === 'masuk' ? (
                          <span className={`sdl-surat__unit is-${s.unitPengirim}`}>{s.unitPengirimLabel}</span>
                        ) : (
                          <span className="sdl-surat__tujuan">
                            {tujuanText(s) || <span className="sdl-progar__muted">Belum dipilih</span>}
                          </span>
                        )}
                      </td>
                      <td className="sdl-progar__num sdl-progar__nowrap">
                        {tgl(mode === 'masuk' ? s.sentAt : (s.tanggal ?? s.createdAt))}
                      </td>
                      <td>
                        {mode === 'masuk' ? (
                          s.diterimaAt ? (
                            <span className="sdl-progar__badge is-disetujui">Diterima</span>
                          ) : (
                            <span className="sdl-progar__badge is-draft">Belum diterima</span>
                          )
                        ) : (
                          <>
                            <span className={`sdl-progar__badge ${STATUS[s.status].cls}`}>
                              {STATUS[s.status].label}
                            </span>
                            {s.status === 'dikirim' && s.tujuan.length > 0 && (
                              <small className="sdl-progar__muted sdl-surat__terima">
                                {s.tujuan.filter((t) => t.diterimaAt).length}/{s.tujuan.length} unit menerima
                              </small>
                            )}
                          </>
                        )}
                      </td>
                      <td>
                        <button type="button" className="sdl-progar__mini" onClick={() => setDetailId(s.id)}>
                          Buka
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )
      )}

      {detail && (
        <DetailSurat
          key={detail.id}
          s={detail}
          unit={unit}
          mode={mode}
          canManage={canManage}
          userId={userId}
          blocked={Boolean(editor || preview)}
          onClose={() => setDetailId(null)}
          onEdit={() => setEditor({ surat: detail })}
          onPreview={(url, name) => setPreview({ url, name })}
          run={run}
        />
      )}
      {editor && (
        <EditorSurat
          unit={unit}
          surat={editor.surat}
          onClose={() => setEditor(null)}
          onSaved={async (id, msg) => {
            setEditor(null)
            showToast(msg, 'success')
            await load()
            setDetailId(id)
          }}
        />
      )}
      {preview && (
        <LampiranPreview
          stored={{ url: preview.url, name: preview.name, mime: 'application/pdf' }}
          maxBytes={20 * 1024 * 1024}
          title={mode === 'masuk' ? 'Surat Masuk' : 'Surat Keluar'}
          note="Pratinjau berkas surat."
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  )
}
