import { useState, type FormEvent } from 'react'
import { showToast, confirmDialog } from '../../umum/UIFeedback'
import { waktu, SUMDA_BASE, MAKS_PDF, Shade } from '../SumdaBersama'
import { LampiranPreview } from '../../umum/LampiranPreview'
import type { JenisPemilihan, PaketMini, Pemilihan, TahapSelesai, Versi, DokumenPemilihan } from './tipe'
import { unggahButir, api, enc, tandaiSelesai } from './bersama'
import { StatusTahap, KartuButir, BarisBerkas, AksiBaris, Ikon, Field } from './Komponen'

const JENIS: Record<JenisPemilihan, string> = { kualif: 'Dokumen kualifikasi', tawar: 'Dokumen penawaran' }

export function LembarPemilihan({
  p,
  d,
  ts,
  boleh,
  onChanged,
}: {
  p: PaketMini
  d: Pemilihan
  ts?: TahapSelesai
  boleh: boolean
  onChanged: () => void
}) {
  const [preview, setPreview] = useState<Versi | null>(null)
  const [dialog, setDialog] = useState<null | { x: DokumenPemilihan | null; jenis?: JenisPemilihan }>(null)
  const mulai = p.tahap >= 1 || p.status === 'Selesai'
  const bisaUbah = boleh && p.tahap >= 1
  const nama = (x: DokumenPemilihan) => x.versi[0]?.filename ?? ''
  async function ganti(x: DokumenPemilihan, f: File) {
    try {
      await unggahButir(p.id, x.jenis, f, undefined, undefined, undefined, x.id)
      showToast('PDF diunggah sebagai versi baru.')
      onChanged()
    } catch (e) {
      showToast((e as Error).message, 'error')
    }
  }
  async function hapus(x: DokumenPemilihan) {
    if (
      !(await confirmDialog(
        `Hapus ${JENIS[x.jenis].toLowerCase()} "${nama(x)}"${x.versi.length > 1 ? ` beserta ${x.versi.length} versinya` : ''}? Berkasnya tetap tersimpan di riwayat.`,
        { confirmLabel: 'Hapus', danger: true },
      ))
    )
      return
    try {
      await api(`/pengadaan/${enc(p.id)}/berkas/${enc(x.id)}`, 'DELETE')
      showToast('Dokumen dihapus.')
      onChanged()
    } catch (e) {
      showToast((e as Error).message, 'error')
    }
  }
  return (
    <section className="panel sdl-sumda__block sdl-r5h51__lembar" aria-labelledby="r5h51-pemilihan-h">
      <header>
        <div>
          <h2 id="r5h51-pemilihan-h">Pemilihan / Proses</h2>
          {mulai && (
            <span className="sdl-sumda__muted">
              {d.jumlahLengkap} dari {d.jumlahButir} butir lengkap
            </span>
          )}
        </div>
        {ts?.selesai ? (
          <StatusTahap ts={ts} />
        ) : (
          boleh &&
          p.tahap === 1 &&
          p.status !== 'Selesai' && (
            <div className="sdl-r5h51__tandai">
              {!d.bisaSelesai && (
                <small id="r5h51-kurang-pm">Minimal satu dokumen kualifikasi dan satu dokumen penawaran</small>
              )}
              <button
                type="button"
                className="btn primary"
                disabled={!d.bisaSelesai}
                aria-describedby={d.bisaSelesai ? undefined : 'r5h51-kurang-pm'}
                onClick={() => void tandaiSelesai(p, 1, onChanged)}
              >
                Tandai Pemilihan selesai
              </button>
            </div>
          )
        )}
      </header>
      {!mulai ? (
        <p className="sdl-sumda__muted">Dimulai setelah tahap Persiapan ditandai selesai.</p>
      ) : (
        <>
          <div className="sdl-r5h51__kartu-daftar">
            {(['kualif', 'tawar'] as const).map((j, i) => {
              const docs = d.dokumen.filter((x) => x.jenis === j)
              return (
                <KartuButir
                  key={j}
                  no={i + 1}
                  judul={JENIS[j]}
                  sub={`Minimal satu PDF${docs.length ? ` · ${docs.length} dokumen` : ''}`}
                  ok={d.lengkap[j]}
                >
                  {docs.length === 0 && <p className="sdl-r5h51__kosong-teks">Belum ada dokumen.</p>}
                  {docs.length > 0 && (
                    <ul className="sdl-r5h51__file-satu">
                      {docs.map((x) => (
                        <BarisBerkas
                          key={x.id}
                          versi={x.versi}
                          onBuka={setPreview}
                          ket={[
                            x.keterangan,
                            x.versi[0] &&
                              `${waktu(x.versi[0].uploadedAt)}${x.versi[0].uploadedByName ? ` · ${x.versi[0].uploadedByName}` : ''}`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                          aksi={
                            bisaUbah && (
                              <AksiBaris
                                konteks={`${JENIS[x.jenis].toLowerCase()} ${nama(x)}`}
                                maks={3}
                                aksi={[
                                  { label: 'Ganti PDF', ikon: 'unggah', pdf: (f) => void ganti(x, f) },
                                  { label: 'Ubah keterangan', ikon: 'ubah', onClick: () => setDialog({ x }) },
                                  { label: 'Hapus', ikon: 'hapus', bahaya: true, onClick: () => void hapus(x) },
                                ]}
                              />
                            )
                          }
                        />
                      ))}
                    </ul>
                  )}
                  {bisaUbah && (
                    <div>
                      <button
                        type="button"
                        className="sdl-r5h51__tambah"
                        onClick={() => setDialog({ x: null, jenis: j })}
                      >
                        <Ikon n="tambah" />
                        Tambah {JENIS[j].toLowerCase()}
                      </button>
                    </div>
                  )}
                </KartuButir>
              )
            })}
          </div>
          <p className="sdl-sumda__rule">
            PDF maks. 5 MB. "Ganti PDF" menyimpan versi baru; versi lama dan dokumen yang dihapus tetap tersimpan di
            riwayat.
          </p>
        </>
      )}
      {dialog && (
        <DialogDokumen
          p={p}
          x={dialog.x}
          jenisAwal={dialog.jenis}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null)
            onChanged()
          }}
        />
      )}
      {preview && (
        <LampiranPreview
          stored={{
            url: `${SUMDA_BASE}/pengadaan/${enc(p.id)}/berkas/${enc(preview.id)}`,
            name: preview.filename,
            mime: 'application/pdf',
          }}
          maxBytes={MAKS_PDF}
          title={preview.filename}
          note="Dokumen Pemilihan paket."
          onClose={() => setPreview(null)}
        />
      )}
    </section>
  )
}

function DialogDokumen({
  p,
  x,
  jenisAwal,
  onClose,
  onSaved,
}: {
  p: PaketMini
  x: DokumenPemilihan | null
  jenisAwal?: JenisPemilihan
  onClose: () => void
  onSaved: () => void
}) {
  const [jenis, setJenis] = useState<JenisPemilihan>(x?.jenis ?? jenisAwal ?? 'kualif')
  const [keterangan, setKeterangan] = useState(x?.keterangan ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!x && !file) return setError('Pilih berkas PDF.')
    setBusy(true)
    setError('')
    try {
      if (x) {
        await api(`/pengadaan/${enc(p.id)}/berkas/${enc(x.id)}`, 'PATCH', {
          keterangan: keterangan.trim(),
          version: p.version,
        })
        showToast('Keterangan disimpan.')
      } else {
        await unggahButir(p.id, jenis, file as File, undefined, keterangan.trim())
        showToast('Dokumen ditambahkan.')
      }
      onSaved()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label={x ? 'Ubah keterangan dokumen Pemilihan' : 'Tambah dokumen Pemilihan'} busy={busy}>
      <form className="sdl-sumda__form sdl-r5h51__dialog" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">{p.nomor}</span>
          <h2>{x ? 'Ubah keterangan' : 'Tambah dokumen'}</h2>
          <p>
            {x
              ? `${JENIS[x.jenis]} · ${x.versi[0]?.filename ?? ''}. Untuk mengganti PDF, pakai ikon unggah di baris dokumen.`
              : 'Tahap Pemilihan / Proses.'}
          </p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          {!x && (
            <Field label="Jenis dokumen" wajib wide>
              <select value={jenis} onChange={(e) => setJenis(e.target.value as JenisPemilihan)}>
                <option value="kualif">Dokumen kualifikasi</option>
                <option value="tawar">Dokumen penawaran</option>
              </select>
            </Field>
          )}
          <Field label="Keterangan" wide hint="Opsional, mis. nama penyedia.">
            <input value={keterangan} maxLength={200} onChange={(e) => setKeterangan(e.target.value)} />
          </Field>
          {!x && (
            <Field label="Berkas PDF" wajib wide hint="Maks. 5 MB.">
              <input type="file" accept="application/pdf,.pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </Field>
          )}
        </div>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? (x ? 'Menyimpan…' : 'Mengunggah…') : x ? 'Simpan' : 'Tambah'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
