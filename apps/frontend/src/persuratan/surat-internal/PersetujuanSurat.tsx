import { useState, useCallback, useEffect } from 'react'
import { type Dialog, FormDialog } from '../../subbagren/Progar'
import { showToast } from '../../umum/UIFeedback'
import { TtdNaskah } from '../TtdNaskah'
import { LampiranPreview } from '../../umum/LampiranPreview'
import type { Surat } from './tipe'
import { api, changed, ERRORS, BASE } from './api'
import { tujuanText, tgl } from './format'
import { DetailSurat } from './DetailSurat'

export function PersetujuanSurat({ userId, initialID }: { userId: string; initialID?: string }) {
  const [items, setItems] = useState<Surat[] | null>(null)
  const [error, setError] = useState('')
  const [detailId, setDetailId] = useState<string | null>(initialID ?? null)
  const [preview, setPreview] = useState<{ url: string; name: string } | null>(null)
  const [ttd, setTtd] = useState<Surat | null>(null)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const load = useCallback(async () => {
    setError('')
    try {
      setItems((await api<{ items: Surat[] }>('/persetujuan')).items)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Data tidak dapat dimuat.')
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])
  async function run(fn: () => Promise<unknown>, ok: string) {
    try {
      await fn()
      showToast(ok, 'success')
      changed()
      window.dispatchEvent(new Event('sdl:inbox-changed'))
      await load()
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal.', 'error')
    }
  }
  const detail = detailId ? items?.find((x) => x.id === detailId) : undefined
  const kembalikan = (s: Surat) =>
    setDialog({
      title: 'Kembalikan Surat',
      eyebrow: 'PERSETUJUAN SURAT',
      danger: true,
      context: `${s.unitPengirimLabel} — ${s.perihal}`,
      fields: [
        {
          key: 'catatan',
          label: 'Apa yang perlu diperbaiki?',
          type: 'textarea',
          required: true,
          max: 500,
          hint: 'Minimal 8 karakter.',
        },
      ],
      values: { catatan: '' },
      submitLabel: 'Kembalikan',
      onSubmit: async (v) => {
        await api(`/keluar/${s.id}/tolak`, 'POST', { catatan: v.catatan, version: s.version })
        showToast('Surat dikembalikan ke pengirim.', 'success')
        changed()
        window.dispatchEvent(new Event('sdl:inbox-changed'))
        setDetailId(null)
        await load()
      },
    })

  return (
    <div className="sdl-progar sdl-surat">
      <div className="sdl-progar__toolbar">
        <span className="sdl-progar__grow" />
        <button type="button" className="btn" onClick={() => void load()}>
          Muat ulang
        </button>
      </div>
      <p className="sdl-progar__hint">
        Surat keluar Subbagren, Subbagsumda, dan Subbagbinfung yang menunggu keputusan Anda. Periksa naskahnya, lalu{' '}
        <strong>Tanda Tangani &amp; Setujui</strong> atau <strong>Kembalikan</strong> dengan catatan. Setelah disetujui,
        pengirim yang menekan Kirim.
      </p>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      {!items ? (
        <div className="panel sdl-progar__empty">
          <p>Memuat…</p>
        </div>
      ) : items.length === 0 ? (
        <div className="panel sdl-progar__empty">
          <strong>Tidak ada surat yang menunggu</strong>
          <p>Surat keluar subbag yang diajukan akan tampil di sini.</p>
        </div>
      ) : (
        <section className="panel sdl-progar__program sdl-progar__doclist" aria-label="Surat menunggu persetujuan">
          <div className="table-scroll">
            <table className="data-table sdl-progar__table sdl-surat__table">
              <thead>
                <tr>
                  <th>Nomor · Perihal</th>
                  <th>Dari</th>
                  <th>Tujuan</th>
                  <th>Diajukan</th>
                  <th>
                    <span className="sdl-progar__sr">Aksi</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((s) => (
                  <tr
                    key={s.id}
                    className="sdl-progar__row-link"
                    onClick={(e) => {
                      if (!(e.target as HTMLElement).closest('button')) setDetailId(s.id)
                    }}
                  >
                    <td>
                      <span className="sdl-surat__nomor">{s.nomor}</span>
                      <button type="button" className="sdl-progar__open" onClick={() => setDetailId(s.id)}>
                        {s.perihal}
                      </button>
                      {s.sifat === 'Kilat' && <span className="sdl-progar__tag">Kilat</span>}
                    </td>
                    <td>
                      <span className={`sdl-surat__unit is-${s.unitPengirim}`}>{s.unitPengirimLabel}</span>
                    </td>
                    <td className="sdl-surat__tujuan">{tujuanText(s)}</td>
                    <td className="sdl-progar__num sdl-progar__nowrap">{tgl(s.submittedAt)}</td>
                    <td>
                      <button type="button" className="sdl-progar__mini" onClick={() => setDetailId(s.id)}>
                        Periksa
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {detail && !ttd && (
        <DetailSurat
          key={detail.id}
          s={detail}
          unit={detail.unitPengirim}
          mode="keluar"
          canManage={false}
          userId={userId}
          blocked={Boolean(preview || ttd || dialog)}
          eyebrow={`Persetujuan · surat keluar ${detail.unitPengirimLabel}`}
          onClose={() => setDetailId(null)}
          onEdit={() => undefined}
          onPreview={(url, name) => setPreview({ url, name })}
          run={run}
          extraActions={
            <>
              <button type="button" className="btn sdl-progar__danger" onClick={() => kembalikan(detail)}>
                Kembalikan
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  if (!detail.berkas.some((b) => b.peran === 'naskah')) {
                    showToast(ERRORS.naskah_belum_ada, 'error')
                    return
                  }
                  setTtd(detail)
                }}
              >
                Tanda Tangani &amp; Setujui
              </button>
            </>
          }
        />
      )}
      {ttd && (
        <TtdNaskah
          registerId={ttd.id}
          workRecordId=""
          version={ttd.version}
          title={ttd.perihal}
          files={ttd.berkas.filter((b) => b.peran === 'naskah').map((b) => ({ id: b.id, name: b.filename }))}
          fileUrl={(fid) => `${BASE}/${ttd.unitPengirim}/keluar/${ttd.id}/berkas/${fid}`}
          signUrl={`${BASE}/keluar/${ttd.id}/ttd-setujui`}
          onClose={() => setTtd(null)}
          onDone={(msg) => {
            setTtd(null)
            setDetailId(null)
            showToast(msg, 'success')
            changed()
            window.dispatchEvent(new Event('sdl:inbox-changed'))
            void load()
          }}
        />
      )}
      {dialog && <FormDialog dialog={dialog} onClose={() => setDialog(null)} />}
      {preview && (
        <LampiranPreview
          stored={{ url: preview.url, name: preview.name, mime: 'application/pdf' }}
          maxBytes={20 * 1024 * 1024}
          title="Persetujuan Surat"
          note="Periksa isi naskah sebelum menandatangani."
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  )
}
