import { useState, type FormEvent } from 'react'
import { showToast, confirmDialog } from '../../umum/UIFeedback'
import { tgl, SUMDA_BASE, MAKS_PDF, Shade } from '../SumdaBersama'
import { LampiranPreview } from '../../umum/LampiranPreview'
import { hariIniWib } from '../SumdaCuti'
import type { PaketMini, Persiapan, TahapSelesai, Sph, Versi, Butir } from './tipe'
import { unggahButir, api, enc, tandaiSelesai, rupiah, unggahSemua, hapusDokumen, hariDurasi } from './bersama'
import {
  StatusTahap,
  KartuButir,
  BarisBerkas,
  AksiBaris,
  TombolGaris,
  DaftarDokumen,
  AksiKanan,
  Ikon,
  Field,
} from './Komponen'

export function LembarPersiapan({
  p,
  d,
  ts,
  boleh,
  onChanged,
}: {
  p: PaketMini
  d: Persiapan
  ts?: TahapSelesai
  boleh: boolean
  onChanged: () => void
}) {
  const [dialog, setDialog] = useState<
    null | { jenis: 'sph'; sph: Sph | null } | { jenis: 'hps' } | { jenis: 'durasi' }
  >(null)
  const [preview, setPreview] = useState<Versi | null>(null)
  const kurang = (Object.keys(d.lengkap) as Butir[]).filter((k) => !d.lengkap[k])
  const ok = () => {
    setDialog(null)
    onChanged()
  }
  async function unggah(butir: 'sph' | 'spektek' | 'hps', f: File, sphId?: string) {
    try {
      await unggahButir(p.id, butir, f, sphId)
      showToast('PDF diunggah sebagai versi baru.')
      onChanged()
    } catch (e) {
      showToast((e as Error).message, 'error')
    }
  }
  const bisaHapusPdf = boleh && p.tahap === 0 && p.status !== 'Selesai'
  async function hapus(s: Sph) {
    if (
      !(await confirmDialog(`Hapus SPH ${s.penyedia}? Berkas PDF-nya tetap tersimpan di riwayat.`, {
        confirmLabel: 'Hapus',
        danger: true,
      }))
    )
      return
    try {
      await api(`/pengadaan/${enc(p.id)}/sph/${enc(s.id)}`, 'DELETE')
      showToast('SPH dihapus.')
      onChanged()
    } catch (e) {
      showToast((e as Error).message, 'error')
    }
  }
  return (
    <section className="panel sdl-sumda__block sdl-r5h51__lembar" aria-labelledby="r5h51-persiapan-h">
      <header>
        <div>
          <h2 id="r5h51-persiapan-h">Persiapan</h2>
          <span className="sdl-sumda__muted">
            {d.jumlahLengkap} dari {d.jumlahButir} butir lengkap
          </span>
        </div>
        {ts?.selesai ? (
          <StatusTahap ts={ts} />
        ) : (
          boleh &&
          p.tahap === 0 && (
            <div className="sdl-r5h51__tandai">
              {!d.bisaSelesai && <small id="r5h51-kurang">Lengkapi keempat butir untuk menandai selesai</small>}
              <button
                type="button"
                className="btn primary"
                disabled={!d.bisaSelesai}
                aria-describedby={kurang.length ? 'r5h51-kurang' : undefined}
                onClick={() => void tandaiSelesai(p, 0, onChanged)}
              >
                Tandai Persiapan selesai
              </button>
            </div>
          )
        )}
      </header>

      <div className="sdl-r5h51__kartu-daftar">
        <KartuButir
          no={1}
          judul="SPH"
          sub={`Surat penawaran harga · minimal ${d.minSph} ber-PDF${d.sph.length ? ` · ${d.sph.length} SPH` : ''}`}
          ok={d.lengkap.sph}
          rata={d.sph.length > 0}
        >
          {d.sph.length === 0 ? (
            <p className="sdl-r5h51__kosong-teks">
              Belum ada SPH. Tambahkan minimal {d.minSph} SPH dari penyedia berbeda.
            </p>
          ) : (
            <div className="sdl-r5h51__gulir">
              <table className="sdl-r5h51__tabel sdl-r5h51__sph">
                <thead>
                  <tr>
                    <th>Penyedia</th>
                    <th>No. surat</th>
                    <th className="is-num">Tanggal</th>
                    <th className="is-num">Nilai penawaran</th>
                    <th>PDF</th>
                    {boleh && <th className="is-aksi">Aksi</th>}
                  </tr>
                </thead>
                <tbody>
                  {d.sph.map((s) => (
                    <tr key={s.id}>
                      <td className="is-utama">
                        <strong>{s.penyedia}</strong>
                      </td>
                      <td data-label="No. surat" className="sdl-sumda__mono">
                        {s.nomor || <span className="sdl-sumda__muted">—</span>}
                      </td>
                      <td data-label="Tanggal" className="is-num sdl-sumda__mono">
                        {tgl(s.tanggal)}
                      </td>
                      <td data-label="Nilai" className="is-num sdl-sumda__mono">
                        {rupiah(s.nilai)}
                      </td>
                      <td data-label="PDF">
                        {s.versi.length ? (
                          <ul className="sdl-r5h51__file-satu">
                            <BarisBerkas versi={s.versi} onBuka={setPreview} />
                          </ul>
                        ) : (
                          <span className="sdl-r5h51__belum">Belum ada PDF</span>
                        )}
                      </td>
                      {boleh && (
                        <td className="is-aksi">
                          <AksiBaris
                            konteks={`SPH ${s.penyedia}`}
                            aksi={[
                              {
                                label: s.versi.length ? 'Ganti PDF' : 'Unggah PDF',
                                ikon: 'unggah',
                                pdf: (f) => void unggah('sph', f, s.id),
                              },
                              { label: 'Ubah', ikon: 'ubah', onClick: () => setDialog({ jenis: 'sph', sph: s }) },
                              { label: 'Hapus', ikon: 'hapus', bahaya: true, onClick: () => void hapus(s) },
                            ]}
                          />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {boleh && (
            <div className="sdl-r5h51__kartu-kaki">
              <TombolGaris ikon="tambah" label="Tambah SPH" onClick={() => setDialog({ jenis: 'sph', sph: null })} />
            </div>
          )}
        </KartuButir>
        <KartuButir
          no={2}
          judul="Spesifikasi teknis"
          sub={`Dokumen PDF · bisa lebih dari satu${d.spektek.dokumen.length ? ` · ${d.spektek.dokumen.length} dokumen` : ''}`}
          ok={d.lengkap.spektek}
        >
          <DaftarDokumen
            docs={d.spektek.dokumen}
            onBuka={setPreview}
            bisa={boleh}
            konteks="spesifikasi teknis"
            label="dokumen spesifikasi teknis"
            onTambah={(f) => void unggahSemua(f, (x) => unggahButir(p.id, 'spektek', x), onChanged)}
            onGanti={(x, f) =>
              void unggahSemua(
                [f],
                (y) => unggahButir(p.id, 'spektek', y, undefined, undefined, undefined, x.id),
                onChanged,
              )
            }
            onHapus={
              boleh &&
              (bisaHapusPdf || d.spektek.dokumen.length > 1) &&
              ((x) => void hapusDokumen(p, x, 'spesifikasi teknis', onChanged))
            }
          />
        </KartuButir>
        <KartuButir
          no={3}
          judul="HPS"
          sub="Harga perkiraan sendiri · nilai dan PDF (bisa lebih dari satu)"
          ok={d.lengkap.hps}
        >
          <div className="sdl-r5h51__nilai-baris">
            <div className="sdl-r5h51__nilai">
              <small>Nilai HPS</small>
              {d.hps.nilai !== null ? (
                <strong className="sdl-sumda__mono">{rupiah(d.hps.nilai)}</strong>
              ) : (
                <span className="sdl-sumda__muted">Belum diisi</span>
              )}
            </div>
            {boleh && (
              <AksiKanan
                konteks="nilai HPS"
                edit={{
                  label: d.hps.nilai !== null ? 'Edit' : 'Isi nilai',
                  onClick: () => setDialog({ jenis: 'hps' }),
                }}
              />
            )}
          </div>
          <DaftarDokumen
            docs={d.hps.dokumen}
            onBuka={setPreview}
            bisa={boleh}
            konteks="HPS"
            label="dokumen HPS"
            onTambah={(f) => void unggahSemua(f, (x) => unggahButir(p.id, 'hps', x), onChanged)}
            onGanti={(x, f) =>
              void unggahSemua(
                [f],
                (y) => unggahButir(p.id, 'hps', y, undefined, undefined, undefined, x.id),
                onChanged,
              )
            }
            onHapus={
              boleh &&
              (bisaHapusPdf || d.hps.dokumen.length > 1) &&
              ((x) => void hapusDokumen(p, x, 'dokumen HPS', onChanged))
            }
          />
        </KartuButir>
        <KartuButir no={4} judul="Durasi pengadaan" sub="Tanggal mulai – selesai" ok={d.lengkap.durasi}>
          <div className="sdl-r5h51__nilai-baris">
            {d.durasi ? (
              <div>
                <span className="sdl-r5h51__tgl">
                  <Ikon n="tanggal" />
                  {tgl(d.durasi.mulai)} – {tgl(d.durasi.selesai)}
                </span>
                <span className="sdl-r5h51__mini-netral">
                  {' '}
                  · {hariDurasi(d.durasi.mulai, d.durasi.selesai)} hari kalender
                </span>
              </div>
            ) : (
              <p className="sdl-r5h51__kosong-teks">Belum diisi.</p>
            )}
            {boleh && (
              <AksiKanan
                konteks="durasi pengadaan"
                edit={{ label: d.durasi ? 'Edit' : 'Isi tanggal', onClick: () => setDialog({ jenis: 'durasi' }) }}
              />
            )}
          </div>
        </KartuButir>
      </div>
      <p className="sdl-sumda__rule">
        PDF maks. 5 MB. Mengganti PDF menyimpan versi baru; versi lama tetap bisa dibuka.
      </p>

      {dialog?.jenis === 'sph' && <DialogSph p={p} sph={dialog.sph} onClose={() => setDialog(null)} onSaved={ok} />}
      {dialog?.jenis === 'hps' && <DialogHps p={p} nilai={d.hps.nilai} onClose={() => setDialog(null)} onSaved={ok} />}
      {dialog?.jenis === 'durasi' && (
        <DialogDurasi p={p} durasi={d.durasi} onClose={() => setDialog(null)} onSaved={ok} />
      )}
      {preview && (
        <LampiranPreview
          stored={{
            url: `${SUMDA_BASE}/pengadaan/${enc(p.id)}/berkas/${enc(preview.id)}`,
            name: preview.filename,
            mime: 'application/pdf',
          }}
          maxBytes={MAKS_PDF}
          title={`${preview.filename} (versi ${preview.versi})`}
          note="Berkas Persiapan paket."
          onClose={() => setPreview(null)}
        />
      )}
    </section>
  )
}

function DialogSph({
  p,
  sph,
  onClose,
  onSaved,
}: {
  p: PaketMini
  sph: Sph | null
  onClose: () => void
  onSaved: () => void
}) {
  const [v, setV] = useState({
    penyedia: sph?.penyedia ?? '',
    nomor: sph?.nomor ?? '',
    tanggal: sph?.tanggal ?? hariIniWib(),
    nilai: sph?.nilai ?? '',
  })
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const nilai = v.nilai.replace(/\D/g, '')
    if ([...v.penyedia.trim()].length < 2) return setError('Nama penyedia wajib diisi.')
    if (!nilai) return setError('Nilai penawaran wajib diisi (angka rupiah).')
    if (file && file.size > MAKS_PDF) return setError('Berkas lebih dari 5 MB.')
    setBusy(true)
    setError('')
    try {
      const isi = { ...v, nilai }
      if (sph) {
        await api(`/pengadaan/${enc(p.id)}/sph/${enc(sph.id)}`, 'PATCH', { ...isi, version: p.version })
        showToast('SPH diperbarui.')
        onSaved()
        return
      }
      const r = await api<{ id: string }>(`/pengadaan/${enc(p.id)}/sph`, 'POST', isi)
      if (file) {
        try {
          await unggahButir(p.id, 'sph', file, r.id)
        } catch (err) {
          showToast(`SPH dicatat, tetapi PDF gagal diunggah: ${(err as Error).message}`, 'error')
          onSaved()
          return
        }
      }
      showToast('SPH dicatat.')
      onSaved()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label={sph ? 'Ubah SPH' : 'Tambah SPH'} busy={busy}>
      <form className="sdl-sumda__form sdl-r5h51__dialog" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">{p.nomor}</span>
          <h2>{sph ? 'Ubah SPH' : 'Tambah SPH'}</h2>
          <p>Surat penawaran harga dari satu penyedia.</p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <Field label="Penyedia" wajib wide>
            <input value={v.penyedia} maxLength={200} autoFocus onChange={set('penyedia')} />
          </Field>
          <Field label="No. surat">
            <input value={v.nomor} maxLength={100} onChange={set('nomor')} />
          </Field>
          <Field label="Tanggal surat" wajib>
            <input type="date" min="2000-01-01" max="2100-12-31" value={v.tanggal} onChange={set('tanggal')} />
          </Field>
          <Field
            label="Nilai penawaran (Rp)"
            wajib
            wide
            hint={v.nilai.replace(/\D/g, '') ? rupiah(v.nilai.replace(/\D/g, '')) : undefined}
          >
            <input inputMode="numeric" value={v.nilai} maxLength={20} placeholder="95000000" onChange={set('nilai')} />
          </Field>
          {!sph && (
            <Field
              label="PDF SPH (opsional, maks. 5 MB)"
              wide
              hint={
                file
                  ? `${file.name} · ${Math.max(1, Math.round(file.size / 1024))} KB`
                  : 'Bisa diunggah nanti dari tabel.'
              }
            >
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
            {busy ? 'Menyimpan…' : sph ? 'Simpan perubahan' : 'Simpan SPH'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}

function DialogHps({
  p,
  nilai: awal,
  onClose,
  onSaved,
}: {
  p: PaketMini
  nilai: string | null
  onClose: () => void
  onSaved: () => void
}) {
  const [nilai, setNilai] = useState(awal ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const n = nilai.replace(/\D/g, '')
    if (!n) return setError('Nilai HPS wajib diisi (angka rupiah).')
    setBusy(true)
    setError('')
    try {
      await api(`/pengadaan/${enc(p.id)}/hps`, 'PUT', { nilai: n, version: p.version })
      showToast('Nilai HPS disimpan.')
      onSaved()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label="Nilai HPS" busy={busy}>
      <form className="sdl-sumda__form sdl-r5h51__dialog" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">{p.nomor}</span>
          <h2>Nilai HPS</h2>
          <p>Harga perkiraan sendiri. PDF HPS diunggah dari tabel.</p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <Field
            label="Nilai HPS (Rp)"
            wajib
            wide
            hint={nilai.replace(/\D/g, '') ? rupiah(nilai.replace(/\D/g, '')) : undefined}
          >
            <input
              inputMode="numeric"
              value={nilai}
              maxLength={20}
              autoFocus
              placeholder="96000000"
              onChange={(e) => setNilai(e.target.value)}
            />
          </Field>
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
            {busy ? 'Menyimpan…' : 'Simpan'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}

function DialogDurasi({
  p,
  durasi,
  onClose,
  onSaved,
}: {
  p: PaketMini
  durasi: { mulai: string; selesai: string } | null
  onClose: () => void
  onSaved: () => void
}) {
  const [v, setV] = useState({ mulai: durasi?.mulai ?? hariIniWib(), selesai: durasi?.selesai ?? '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!v.mulai || !v.selesai) return setError('Tanggal mulai dan selesai wajib diisi.')
    if (v.selesai < v.mulai) return setError('Tanggal selesai tidak boleh sebelum tanggal mulai.')
    setBusy(true)
    setError('')
    try {
      await api(`/pengadaan/${enc(p.id)}/durasi`, 'PUT', { ...v, version: p.version })
      showToast('Durasi pengadaan disimpan.')
      onSaved()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label="Durasi pengadaan" busy={busy}>
      <form className="sdl-sumda__form sdl-r5h51__dialog" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">{p.nomor}</span>
          <h2>Durasi pengadaan</h2>
          <p>Rentang tanggal pelaksanaan pengadaan.</p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <Field label="Tanggal mulai" wajib>
            <input
              type="date"
              min="2000-01-01"
              max="2100-12-31"
              value={v.mulai}
              autoFocus
              onChange={(e) => setV((s) => ({ ...s, mulai: e.target.value }))}
            />
          </Field>
          <Field
            label="Tanggal selesai"
            wajib
            hint={
              v.mulai && v.selesai && v.selesai >= v.mulai
                ? `${hariDurasi(v.mulai, v.selesai)} hari kalender`
                : undefined
            }
          >
            <input
              type="date"
              min={v.mulai || '2000-01-01'}
              max="2100-12-31"
              value={v.selesai}
              onChange={(e) => setV((s) => ({ ...s, selesai: e.target.value }))}
            />
          </Field>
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
            {busy ? 'Menyimpan…' : 'Simpan'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
