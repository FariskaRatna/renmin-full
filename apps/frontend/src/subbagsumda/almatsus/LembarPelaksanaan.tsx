import { useRef, useState, type FormEvent } from 'react'
import { showToast, confirmDialog } from '../../umum/UIFeedback'
import { tgl, SUMDA_BASE, Shade } from '../SumdaBersama'
import { LampiranPreview } from '../../umum/LampiranPreview'
import { hariIniWib } from '../SumdaCuti'
import type { DokPel, VersiPel, PaketMini, Rapat, Pelaksanaan, TahapSelesai } from './tipe'
import { BarisBerkas, AksiBaris, Ikon, AksiKanan, StatusTahap, KartuButir, Field } from './Komponen'
import { TERIMA_PEL, unggahPel, api, enc, unduhBerkas, KURANG, tandaiSelesai, rupiah, MAKS_PEL } from './bersama'

const LABEL_RAPAT = { kickoff: 'Kick off meeting', pengendalian: 'Rapat pengendalian kontrak' } as const

function DaftarBerkasRapat({
  judul,
  docs,
  bisaUbah,
  konteks,
  onBuka,
  onGanti,
  onTambah,
}: {
  judul: string
  docs: DokPel[]
  bisaUbah: boolean
  konteks: string
  onBuka: (v: VersiPel) => void
  onGanti: (x: DokPel, f: File) => void
  onTambah: (f: File[]) => void
}) {
  const tambah = useRef<HTMLInputElement>(null)
  return (
    <div className="sdl-r5h51__pel-berkas">
      <h4>{judul}</h4>
      {docs.length === 0 && !bisaUbah && <p className="sdl-r5h51__belum">Belum ada</p>}
      {docs.length > 0 && (
        <ul>
          {docs.map((x) => (
            <BarisBerkas
              key={x.id}
              versi={x.versi}
              onBuka={onBuka}
              aksi={
                bisaUbah && (
                  <AksiBaris
                    konteks={`${judul.toLowerCase()} ${x.versi[0]?.filename ?? ''} ${konteks}`}
                    terima={TERIMA_PEL}
                    aksi={[{ label: 'Ganti berkas', ikon: 'unggah', pdf: (f) => onGanti(x, f) }]}
                  />
                )
              }
            />
          ))}
        </ul>
      )}
      {bisaUbah && (
        <div>
          <button type="button" className="sdl-r5h51__tambah" onClick={() => tambah.current?.click()}>
            <Ikon n="tambah" />
            Tambah {judul.toLowerCase()}
          </button>
          <input
            ref={tambah}
            type="file"
            accept={TERIMA_PEL}
            multiple
            hidden
            tabIndex={-1}
            onChange={(e) => {
              const f = [...(e.target.files ?? [])]
              e.target.value = ''
              if (f.length) onTambah(f)
            }}
          />
        </div>
      )}
    </div>
  )
}

function BlokRapat({
  p,
  r,
  judul,
  bisaUbah,
  bisaHapus,
  onBuka,
  onUbah,
  onChanged,
}: {
  p: PaketMini
  r: Rapat
  judul: string
  bisaUbah: boolean
  bisaHapus: boolean
  onBuka: (v: VersiPel) => void
  onUbah: () => void
  onChanged: () => void
}) {
  async function unggahBanyak(butir: 'paparan' | 'dokumentasi', files: File[]) {
    let ok = 0
    for (const f of files) {
      try {
        await unggahPel(p.id, { butir, rapatId: r.id }, f)
        ok++
      } catch (e) {
        showToast((e as Error).message, 'error')
      }
    }
    if (ok) showToast(`${ok} berkas diunggah.`)
    onChanged()
  }
  async function ganti(butir: 'paparan' | 'dokumentasi', x: DokPel, f: File) {
    try {
      await unggahPel(p.id, { butir, rapatId: r.id, gantiId: x.id }, f)
      showToast('Berkas diunggah sebagai versi baru.')
      onChanged()
    } catch (e) {
      showToast((e as Error).message, 'error')
    }
  }
  async function hapusRapat() {
    if (
      !(await confirmDialog(
        `Hapus ${judul.toLowerCase()} tanggal ${tgl(r.tanggal)} beserta berkasnya? Berkas tetap tersimpan di riwayat.`,
        { confirmLabel: 'Hapus', danger: true },
      ))
    )
      return
    try {
      await api(`/pengadaan/${enc(p.id)}/rapat/${enc(r.id)}`, 'DELETE')
      showToast(`${judul} dihapus.`)
      onChanged()
    } catch (e) {
      showToast((e as Error).message, 'error')
    }
  }
  const konteks = `${judul.toLowerCase()} ${tgl(r.tanggal)}`
  return (
    <article className="sdl-r5h51__rapat">
      <header>
        <div>
          {r.jenis === 'pengendalian' && <strong>{judul}</strong>}
          <span className="sdl-r5h51__tgl">
            <Ikon n="tanggal" />
            {tgl(r.tanggal)}
          </span>
          <span className={`sdl-r5h51__mini${r.lengkap ? ' is-ok' : ''}`}>
            · {r.lengkap ? 'Lengkap' : 'Belum lengkap'}
          </span>
        </div>
        {bisaUbah && (
          <AksiKanan
            konteks={konteks}
            edit={{ label: 'Edit', onClick: onUbah }}
            hapus={bisaHapus && (() => void hapusRapat())}
          />
        )}
      </header>
      {r.uraian && <p className="sdl-r5h51__uraian">{r.uraian}</p>}
      <div className="sdl-r5h51__pel-duo">
        <DaftarBerkasRapat
          judul="Paparan"
          docs={r.paparan}
          bisaUbah={bisaUbah}
          konteks={konteks}
          onBuka={onBuka}
          onGanti={(x, f) => void ganti('paparan', x, f)}
          onTambah={(f) => void unggahBanyak('paparan', f)}
        />
        <DaftarBerkasRapat
          judul="Dokumentasi kegiatan"
          docs={r.dokumentasi}
          bisaUbah={bisaUbah}
          konteks={konteks}
          onBuka={onBuka}
          onGanti={(x, f) => void ganti('dokumentasi', x, f)}
          onTambah={(f) => void unggahBanyak('dokumentasi', f)}
        />
      </div>
    </article>
  )
}

export function LembarPelaksanaan({
  p,
  d,
  ts,
  boleh,
  onChanged,
}: {
  p: PaketMini
  d: Pelaksanaan
  ts?: TahapSelesai
  boleh: boolean
  onChanged: () => void
}) {
  const [dialog, setDialog] = useState<null | { jenis: 'kickoff' | 'pengendalian'; r: Rapat | null }>(null)
  const [preview, setPreview] = useState<VersiPel | null>(null)
  const mulai = p.tahap >= 3 || p.status === 'Selesai'
  const bisaUbah = boleh && p.tahap >= 3
  const aktif = p.tahap === 3 && p.status !== 'Selesai'
  const ok = () => {
    setDialog(null)
    onChanged()
  }
  function buka(v: VersiPel) {
    if (['pdf', 'jpg', 'png'].includes(v.tipe)) setPreview(v)
    else unduhBerkas(p.id, v).catch((e) => showToast((e as Error).message, 'error'))
  }
  async function unggahBast(ke: number, f: File, gantiId?: string) {
    try {
      await unggahPel(p.id, { butir: 'bast', terminKe: String(ke), ...(gantiId ? { gantiId } : {}) }, f)
      showToast(`BAST termin ${ke} ${gantiId ? 'diganti' : 'diunggah'}.`)
      onChanged()
    } catch (e) {
      showToast((e as Error).message, 'error')
    }
  }
  const kurang = (Object.keys(d.lengkap) as (keyof Pelaksanaan['lengkap'])[]).filter((k) => !d.lengkap[k])
  const lengkapPengendalian = d.pengendalian.filter((r) => r.lengkap).length
  return (
    <section className="panel sdl-sumda__block sdl-r5h51__lembar" aria-labelledby="r5h51-pelaksanaan-h">
      <header>
        <div>
          <h2 id="r5h51-pelaksanaan-h">Pelaksanaan</h2>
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
          aktif && (
            <div className="sdl-r5h51__tandai">
              {!d.bisaSelesai && (
                <small id="r5h51-kurang-pl">
                  Belum: {kurang.map((k) => KURANG[k].replace(/ \(.*\)$/, '')).join(', ')}
                </small>
              )}
              <button
                type="button"
                className="btn primary"
                disabled={!d.bisaSelesai}
                aria-describedby={d.bisaSelesai ? undefined : 'r5h51-kurang-pl'}
                onClick={() => void tandaiSelesai(p, 3, onChanged)}
              >
                Tandai Pelaksanaan selesai
              </button>
            </div>
          )
        )}
      </header>
      {!mulai ? (
        <p className="sdl-sumda__muted">Dimulai setelah tahap Kontrak ditandai selesai.</p>
      ) : (
        <>
          <div className="sdl-r5h51__kartu-daftar">
            <KartuButir no={1} judul="Kick off meeting" sub="Paparan dan dokumentasi kegiatan" ok={d.lengkap.kickoff}>
              {d.kickoff ? (
                <BlokRapat
                  p={p}
                  r={d.kickoff}
                  judul={LABEL_RAPAT.kickoff}
                  bisaUbah={bisaUbah}
                  bisaHapus={aktif}
                  onBuka={buka}
                  onUbah={() => setDialog({ jenis: 'kickoff', r: d.kickoff })}
                  onChanged={onChanged}
                />
              ) : (
                <div className="sdl-r5h51__kosong-baris">
                  <p className="sdl-r5h51__kosong-teks">Belum dicatat.</p>
                  {bisaUbah && (
                    <button
                      type="button"
                      className="sdl-r5h51__btn-garis"
                      onClick={() => setDialog({ jenis: 'kickoff', r: null })}
                    >
                      <Ikon n="tambah" />
                      Catat kick off meeting
                    </button>
                  )}
                </div>
              )}
            </KartuButir>
            <KartuButir
              no={2}
              judul="Rapat pengendalian kontrak"
              sub={`Bisa lebih dari satu kali${d.pengendalian.length ? ` · ${lengkapPengendalian} dari ${d.pengendalian.length} lengkap` : ''}`}
              ok={d.lengkap.pengendalian}
            >
              {d.pengendalian.length === 0 && <p className="sdl-r5h51__kosong-teks">Belum ada rapat.</p>}
              {d.pengendalian.map((r) => (
                <BlokRapat
                  key={r.id}
                  p={p}
                  r={r}
                  judul={`Rapat ke-${r.ke}`}
                  bisaUbah={bisaUbah}
                  bisaHapus={aktif || d.pengendalian.filter((x) => x.lengkap && x.id !== r.id).length > 0}
                  onBuka={buka}
                  onUbah={() => setDialog({ jenis: 'pengendalian', r })}
                  onChanged={onChanged}
                />
              ))}
              {bisaUbah && (
                <div className="sdl-r5h51__kartu-kaki">
                  <button
                    type="button"
                    className="sdl-r5h51__btn-garis"
                    onClick={() => setDialog({ jenis: 'pengendalian', r: null })}
                  >
                    <Ikon n="tambah" />
                    Tambah rapat pengendalian
                  </button>
                </div>
              )}
            </KartuButir>
            <KartuButir
              no={3}
              judul="Termin pembayaran"
              sub={`Termin dan nilai dari Kontrak · BAST ${d.bastAda} dari ${d.termin.length}`}
              ok={d.lengkap.bast}
              rata={d.termin.length > 0}
            >
              {d.termin.length === 0 ? (
                <p className="sdl-r5h51__kosong-teks">Termin belum diatur di tahap Kontrak.</p>
              ) : (
                <div className="sdl-r5h51__gulir">
                  <table className="sdl-r5h51__tabel sdl-r5h51__bast">
                    <thead>
                      <tr>
                        <th>Termin</th>
                        <th className="is-num">Persen</th>
                        <th className="is-num">Jumlah</th>
                        <th className="is-num">Rencana</th>
                        <th>BAST</th>
                        {bisaUbah && <th className="is-aksi">Aksi</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {d.termin.map((t) => (
                        <tr key={t.ke}>
                          <td className="is-utama">
                            <strong>Termin {t.ke}</strong>
                          </td>
                          <td data-label="Persen" className="is-num sdl-sumda__mono">
                            {t.persen}%
                          </td>
                          <td data-label="Jumlah" className="is-num sdl-sumda__mono">
                            {t.jumlah !== null ? rupiah(t.jumlah) : <span className="sdl-sumda__muted">—</span>}
                          </td>
                          <td data-label="Rencana" className="is-num sdl-sumda__mono">
                            {t.tanggal ? tgl(t.tanggal) : <span className="sdl-sumda__muted">—</span>}
                          </td>
                          <td data-label="BAST">
                            {t.bastDokumen.length ? (
                              <ul className="sdl-r5h51__file-satu">
                                {t.bastDokumen.map((x) => (
                                  <BarisBerkas
                                    key={x.id}
                                    versi={x.versi}
                                    onBuka={buka}
                                    aksi={
                                      bisaUbah && (
                                        <AksiBaris
                                          konteks={`BAST termin ${t.ke} ${x.versi[0]?.filename ?? ''}`}
                                          terima={TERIMA_PEL}
                                          aksi={[
                                            {
                                              label: 'Ganti BAST',
                                              ikon: 'unggah',
                                              pdf: (f) => void unggahBast(t.ke, f, x.id),
                                            },
                                          ]}
                                        />
                                      )
                                    }
                                  />
                                ))}
                              </ul>
                            ) : (
                              <span className="sdl-r5h51__belum">Belum ada</span>
                            )}
                          </td>
                          {bisaUbah && (
                            <td className="is-aksi">
                              <AksiBaris
                                konteks={`termin ${t.ke}`}
                                terima={TERIMA_PEL}
                                aksi={[{ label: 'Tambah BAST', ikon: 'tambah', pdf: (f) => void unggahBast(t.ke, f) }]}
                              />
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </KartuButir>
          </div>
          <p className="sdl-sumda__rule">
            Berkas boleh PDF, JPG, PNG, DOCX, XLSX, atau PPTX (maks. 10 MB). PDF dan gambar bisa dipratinjau; berkas
            Office diunduh. Berkas yang diganti tetap tersimpan sebagai versi lama; menghapus rapat ikut menghapus
            berkasnya (tetap tersimpan di riwayat).
          </p>
        </>
      )}
      {dialog && <DialogRapat p={p} jenis={dialog.jenis} r={dialog.r} onClose={() => setDialog(null)} onSaved={ok} />}
      {preview && (
        <LampiranPreview
          stored={{
            url: `${SUMDA_BASE}/pengadaan/${enc(p.id)}/berkas/${enc(preview.id)}`,
            name: preview.filename,
            mime: preview.tipe === 'pdf' ? 'application/pdf' : preview.tipe === 'png' ? 'image/png' : 'image/jpeg',
          }}
          maxBytes={MAKS_PEL}
          title={preview.filename}
          note="Berkas Pelaksanaan paket."
          onClose={() => setPreview(null)}
        />
      )}
    </section>
  )
}

function DialogRapat({
  p,
  jenis,
  r,
  onClose,
  onSaved,
}: {
  p: PaketMini
  jenis: 'kickoff' | 'pengendalian'
  r: Rapat | null
  onClose: () => void
  onSaved: () => void
}) {
  const [tanggal, setTanggal] = useState(r?.tanggal ?? hariIniWib())
  const [uraian, setUraian] = useState(r?.uraian ?? '')
  const [paparan, setPaparan] = useState<File[]>([])
  const [dokumentasi, setDokumentasi] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!tanggal) return setError('Isi tanggal rapat.')
    const besar = [...paparan, ...dokumentasi].find((f) => f.size > MAKS_PEL)
    if (besar) return setError(`${besar.name}: lebih dari 10 MB.`)
    setBusy(true)
    setError('')
    try {
      if (r) {
        await api(`/pengadaan/${enc(p.id)}/rapat/${enc(r.id)}`, 'PATCH', {
          tanggal,
          uraian: uraian.trim(),
          version: p.version,
        })
        showToast('Rapat diperbarui.')
        onSaved()
        return
      }
      const { id } = await api<{ id: string }>(`/pengadaan/${enc(p.id)}/rapat`, 'POST', {
        jenis,
        tanggal,
        uraian: uraian.trim(),
      })
      const gagal: string[] = []
      for (const [butir, files] of [
        ['paparan', paparan],
        ['dokumentasi', dokumentasi],
      ] as const) {
        for (const f of files) {
          try {
            await unggahPel(p.id, { butir, rapatId: id }, f)
          } catch (err) {
            gagal.push((err as Error).message)
          }
        }
      }
      if (gagal.length) showToast(`Rapat dicatat, tetapi ${gagal.length} berkas gagal: ${gagal.join(' ')}`, 'error')
      else showToast(`${LABEL_RAPAT[jenis]} dicatat.`)
      onSaved()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const judul = jenis === 'kickoff' ? 'kick off meeting' : 'rapat pengendalian kontrak'
  return (
    <Shade onClose={onClose} label={`${r ? 'Ubah' : 'Catat'} ${judul}`} busy={busy}>
      <form className="sdl-sumda__form sdl-r5h51__dialog" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">{p.nomor}</span>
          <h2>
            {r ? 'Ubah' : 'Catat'} {judul}
          </h2>
          <p>
            {r
              ? 'Berkas paparan dan dokumentasi diatur di lembar Pelaksanaan.'
              : 'Paparan dan dokumentasi bisa dilampirkan sekarang atau nanti.'}
          </p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <Field label="Tanggal rapat" wajib>
            <input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
          </Field>
          <Field label="Uraian" wide hint="Opsional, mis. tempat, peserta, atau pokok bahasan (maks. 500 huruf).">
            <textarea value={uraian} maxLength={500} rows={3} onChange={(e) => setUraian(e.target.value)} />
          </Field>
          {!r && (
            <Field label="Paparan" wide hint="Opsional. PDF, PPTX, DOCX, gambar; maks. 10 MB per berkas.">
              <input
                type="file"
                accept={TERIMA_PEL}
                multiple
                onChange={(e) => setPaparan([...(e.target.files ?? [])])}
              />
            </Field>
          )}
          {!r && (
            <Field
              label="Dokumentasi kegiatan"
              wide
              hint="Opsional, bisa lebih dari satu foto. JPG, PNG, PDF; maks. 10 MB per berkas."
            >
              <input
                type="file"
                accept={TERIMA_PEL}
                multiple
                onChange={(e) => setDokumentasi([...(e.target.files ?? [])])}
              />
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
            {busy ? 'Menyimpan…' : r ? 'Simpan' : 'Catat'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
