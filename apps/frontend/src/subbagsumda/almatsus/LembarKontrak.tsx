import { useState, type FormEvent } from 'react'
import { showToast, confirmDialog } from '../../umum/UIFeedback'
import { tgl, SUMDA_BASE, MAKS_PDF, Shade } from '../SumdaBersama'
import { LampiranPreview } from '../../umum/LampiranPreview'
import { hariIniWib } from '../SumdaCuti'
import type { PaketMini, Kontrak, TahapSelesai, Adendum, Versi } from './tipe'
import { unggahButir, api, enc, KURANG, tandaiSelesai, unggahSemua, hapusDokumen, rupiah } from './bersama'
import { StatusTahap, KartuButir, DaftarDokumen, AksiKanan, Ikon, BerkasTunggal, TombolGaris, Field } from './Komponen'

function bp(v: string): number | null {
  const t = v.trim().replace(',', '.')
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return null
  const [a, b = ''] = t.split('.')
  return Number(a) * 100 + Number(b.padEnd(2, '0'))
}

const persenTeks = (n: number) => (n % 100 === 0 ? String(n / 100) : (n / 100).toFixed(2).replace(/0$/, ''))

function rupiahTermin(nilai: string | null, persen: (number | null)[]): (string | null)[] {
  if (nilai === null) return persen.map(() => null)
  const n = BigInt(nilai)
  const total = persen.reduce<number>((s, x) => s + (x ?? 0), 0)
  let pakai = 0n
  return persen.map((x, i) => {
    if (x === null) return null
    let j = (n * BigInt(x)) / 10000n
    if (total === 10000 && i === persen.length - 1) j = n - pakai
    pakai += j
    return String(j)
  })
}

function bagiRata(n: number): string[] {
  const dasar = Math.floor(10000 / n)
  return Array.from({ length: n }, (_, i) => persenTeks(i === n - 1 ? 10000 - dasar * (n - 1) : dasar))
}

export function LembarKontrak({
  p,
  d,
  ts,
  boleh,
  onChanged,
}: {
  p: PaketMini
  d: Kontrak
  ts?: TahapSelesai
  boleh: boolean
  onChanged: () => void
}) {
  const [dialog, setDialog] = useState<
    null | { jenis: 'data' } | { jenis: 'termin' } | { jenis: 'adendum'; a: Adendum | null }
  >(null)
  const [preview, setPreview] = useState<Versi | null>(null)
  const mulai = p.tahap >= 2 || p.status === 'Selesai'
  const bisaUbah = boleh && p.tahap >= 2
  const ok = () => {
    setDialog(null)
    onChanged()
  }
  async function unggah(butir: 'kontrak' | 'adendum', f: File, adendumId?: string) {
    try {
      await unggahButir(p.id, butir, f, undefined, undefined, adendumId)
      showToast('PDF diunggah sebagai versi baru.')
      onChanged()
    } catch (e) {
      showToast((e as Error).message, 'error')
    }
  }
  async function hapus(a: Adendum) {
    if (
      !(await confirmDialog(
        `Hapus addendum ${a.ke}${a.nomor ? ` (${a.nomor})` : ''}? PDF-nya tetap tersimpan di riwayat.`,
        { confirmLabel: 'Hapus', danger: true },
      ))
    )
      return
    try {
      await api(`/pengadaan/${enc(p.id)}/adendum/${enc(a.id)}`, 'DELETE')
      showToast('Addendum dihapus.')
      onChanged()
    } catch (e) {
      showToast((e as Error).message, 'error')
    }
  }
  const bisaHapus = bisaUbah && p.tahap === 2 && p.status !== 'Selesai'
  async function hapusIsian(apa: 'data' | 'termin') {
    const teks = {
      data: ['Hapus nomor, tanggal, dan nilai kontrak?', `/pengadaan/${enc(p.id)}/kontrak`, 'Data kontrak dihapus.'],
      termin: ['Hapus seluruh termin pembayaran?', `/pengadaan/${enc(p.id)}/termin`, 'Termin pembayaran dihapus.'],
    }[apa]
    if (!(await confirmDialog(teks[0], { confirmLabel: 'Hapus', danger: true }))) return
    try {
      await api(teks[1], 'DELETE')
      showToast(teks[2])
      onChanged()
    } catch (e) {
      showToast((e as Error).message, 'error')
    }
  }
  const kurang = (Object.keys(d.lengkap) as (keyof Kontrak['lengkap'])[]).filter((k) => !d.lengkap[k])
  const sisaMinus = d.sisaPagu !== null && d.sisaPagu.startsWith('-')
  return (
    <section className="panel sdl-sumda__block sdl-r5h51__lembar" aria-labelledby="r5h51-kontrak-h">
      <header>
        <div>
          <h2 id="r5h51-kontrak-h">Kontrak / Pesanan</h2>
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
          p.tahap === 2 &&
          p.status !== 'Selesai' && (
            <div className="sdl-r5h51__tandai">
              {!d.bisaSelesai && (
                <small id="r5h51-kurang-k">
                  Belum: {kurang.map((k) => KURANG[k].replace(/ \(.*\)$/, '')).join(', ')}
                </small>
              )}
              <button
                type="button"
                className="btn primary"
                disabled={!d.bisaSelesai}
                aria-describedby={d.bisaSelesai ? undefined : 'r5h51-kurang-k'}
                onClick={() => void tandaiSelesai(p, 2, onChanged)}
              >
                Tandai Kontrak selesai
              </button>
            </div>
          )
        )}
      </header>
      {!mulai ? (
        <p className="sdl-sumda__muted">Dimulai setelah tahap Pemilihan ditandai selesai.</p>
      ) : (
        <>
          <div className="sdl-r5h51__kartu-daftar">
            <KartuButir
              no={1}
              judul="Dokumen kontrak"
              sub={`PDF kontrak / surat pesanan · bisa lebih dari satu${d.daftarDokumen.length ? ` · ${d.daftarDokumen.length} dokumen` : ''}`}
              ok={d.lengkap.dokumen}
            >
              <DaftarDokumen
                docs={d.daftarDokumen}
                onBuka={setPreview}
                bisa={bisaUbah}
                konteks="dokumen kontrak"
                label="dokumen kontrak"
                onTambah={(f) => void unggahSemua(f, (x) => unggahButir(p.id, 'kontrak', x), onChanged)}
                onGanti={(x, f) =>
                  void unggahSemua(
                    [f],
                    (y) => unggahButir(p.id, 'kontrak', y, undefined, undefined, undefined, x.id),
                    onChanged,
                  )
                }
                onHapus={
                  bisaUbah &&
                  (bisaHapus || d.daftarDokumen.length > 1) &&
                  ((x) => void hapusDokumen(p, x, 'dokumen kontrak', onChanged))
                }
              />
            </KartuButir>
            <KartuButir
              no={2}
              judul="Tanggal dan nilai kontrak"
              sub="Nomor kontrak opsional"
              ok={d.lengkap.tanggal && d.lengkap.nilai}
            >
              <div className="sdl-r5h51__nilai-baris">
                {d.tanggal || d.nilai || d.nomor ? (
                  <dl className="sdl-r5h51__dl">
                    {d.nomor && (
                      <>
                        <dt>Nomor</dt>
                        <dd className="sdl-sumda__mono">{d.nomor}</dd>
                      </>
                    )}
                    <dt>Tanggal</dt>
                    <dd className="sdl-sumda__mono">
                      {d.tanggal ? tgl(d.tanggal) : <span className="sdl-sumda__muted">belum diisi</span>}
                    </dd>
                    <dt>Nilai kontrak</dt>
                    <dd className="sdl-sumda__mono">
                      {d.nilai !== null ? (
                        <strong>{rupiah(d.nilai)}</strong>
                      ) : (
                        <span className="sdl-sumda__muted">belum diisi</span>
                      )}
                    </dd>
                    {d.nilaiBerlaku !== null && d.nilaiBerlaku !== d.nilai && (
                      <>
                        <dt>Nilai setelah addendum</dt>
                        <dd className="sdl-sumda__mono">
                          <strong>{rupiah(d.nilaiBerlaku)}</strong>
                        </dd>
                      </>
                    )}
                    <dt>Sisa pagu</dt>
                    <dd className={`sdl-sumda__mono${sisaMinus ? ' sdl-r5h51__minus' : ''}`}>
                      {d.sisaPagu !== null ? (
                        sisaMinus ? (
                          `− ${rupiah(d.sisaPagu.slice(1))}`
                        ) : (
                          rupiah(d.sisaPagu)
                        )
                      ) : (
                        <span className="sdl-sumda__muted">—</span>
                      )}
                    </dd>
                  </dl>
                ) : (
                  <p className="sdl-r5h51__kosong-teks">Belum diisi.</p>
                )}
                {bisaUbah && (
                  <AksiKanan
                    konteks="tanggal dan nilai kontrak"
                    edit={{
                      label: d.tanggal || d.nilai || d.nomor ? 'Edit' : 'Isi',
                      onClick: () => setDialog({ jenis: 'data' }),
                    }}
                    hapus={bisaHapus && !!(d.tanggal || d.nilai || d.nomor) && (() => void hapusIsian('data'))}
                  />
                )}
              </div>
            </KartuButir>
            <KartuButir
              no={3}
              judul="Termin pembayaran"
              sub="Total 100%, tiap termin bertanggal"
              ok={d.lengkap.termin}
              rata={d.termin.length > 0}
            >
              {d.termin.length === 0 ? (
                <p className="sdl-r5h51__kosong-teks">Belum diatur.</p>
              ) : (
                <div className="sdl-r5h51__gulir">
                  <table className="sdl-r5h51__tabel sdl-r5h51__termin">
                    <thead>
                      <tr>
                        <th>Termin</th>
                        <th className="is-num">Persen</th>
                        <th className="is-num">Jumlah</th>
                        <th className="is-num">Tanggal</th>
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
                          <td data-label="Tanggal" className="is-num sdl-sumda__mono">
                            {t.tanggal ? tgl(t.tanggal) : <span className="sdl-sumda__muted">belum diisi</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td className="is-utama">
                          <strong>Total</strong>
                        </td>
                        <td
                          data-label="Persen"
                          className={`is-num sdl-sumda__mono${d.totalPersen !== '100' ? ' sdl-r5h51__minus' : ''}`}
                        >
                          <strong>{d.totalPersen}%</strong>
                        </td>
                        <td data-label="Jumlah" className="is-num sdl-sumda__mono">
                          {d.nilaiBerlaku !== null && d.totalPersen === '100' ? (
                            <strong>{rupiah(d.nilaiBerlaku)}</strong>
                          ) : (
                            ''
                          )}
                        </td>
                        <td className="sdl-r5h51__sel-kosong" />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
              {bisaUbah && (
                <div className="sdl-r5h51__kartu-kaki">
                  <AksiKanan
                    konteks="termin pembayaran"
                    edit={{
                      label: d.termin.length ? 'Edit termin' : 'Atur termin',
                      onClick: () => setDialog({ jenis: 'termin' }),
                    }}
                    hapus={bisaHapus && d.termin.length > 0 && (() => void hapusIsian('termin'))}
                  />
                </div>
              )}
            </KartuButir>
            <KartuButir
              no={4}
              judul="Addendum kontrak"
              sub={`Bisa lebih dari satu${d.adendum.length ? ` · ${d.adendum.length} addendum` : ''}`}
              ok={null}
            >
              {d.adendum.length === 0 && <p className="sdl-r5h51__kosong-teks">Tidak ada addendum.</p>}
              {d.adendum.map((a) => (
                <article key={a.id} className="sdl-r5h51__rapat">
                  <header>
                    <div>
                      <strong>Addendum ke-{a.ke}</strong>
                      {a.nomor && <span className="sdl-sumda__mono sdl-r5h51__nomor">{a.nomor}</span>}
                      <span className="sdl-r5h51__tgl">
                        <Ikon n="tanggal" />
                        {tgl(a.tanggal)}
                      </span>
                    </div>
                    {bisaUbah && (
                      <AksiKanan
                        konteks={`addendum ke-${a.ke}`}
                        edit={{ label: 'Edit', onClick: () => setDialog({ jenis: 'adendum', a }) }}
                        hapus={() => void hapus(a)}
                      />
                    )}
                  </header>
                  {a.uraian && <p className="sdl-r5h51__uraian">{a.uraian}</p>}
                  <p className="sdl-r5h51__uraian">
                    {a.nilai !== null ? (
                      <>
                        Nilai kontrak baru <strong className="sdl-sumda__mono">{rupiah(a.nilai)}</strong>
                      </>
                    ) : (
                      <span className="sdl-sumda__muted">Nilai kontrak tidak berubah</span>
                    )}
                  </p>
                  <BerkasTunggal
                    versi={a.versi}
                    onBuka={setPreview}
                    bisa={bisaUbah}
                    konteks={`addendum ke-${a.ke}`}
                    onFile={(f) => void unggah('adendum', f, a.id)}
                  />
                </article>
              ))}
              {bisaUbah && (
                <div className="sdl-r5h51__kartu-kaki">
                  <TombolGaris
                    ikon="tambah"
                    label="Tambah addendum"
                    onClick={() => setDialog({ jenis: 'adendum', a: null })}
                  />
                </div>
              )}
            </KartuButir>
          </div>
          <p className="sdl-sumda__rule">
            Sisa pagu = nilai paket − nilai kontrak (atau nilai addendum terakhir yang mengubah nilai). Rupiah termin
            dihitung dari persen.
          </p>
        </>
      )}
      {dialog?.jenis === 'data' && <DialogKontrak p={p} d={d} onClose={() => setDialog(null)} onSaved={ok} />}
      {dialog?.jenis === 'termin' && <DialogTermin p={p} d={d} onClose={() => setDialog(null)} onSaved={ok} />}
      {dialog?.jenis === 'adendum' && <DialogAdendum p={p} a={dialog.a} onClose={() => setDialog(null)} onSaved={ok} />}
      {preview && (
        <LampiranPreview
          stored={{
            url: `${SUMDA_BASE}/pengadaan/${enc(p.id)}/berkas/${enc(preview.id)}`,
            name: preview.filename,
            mime: 'application/pdf',
          }}
          maxBytes={MAKS_PDF}
          title={`${preview.filename} (versi ${preview.versi})`}
          note="Berkas Kontrak paket."
          onClose={() => setPreview(null)}
        />
      )}
    </section>
  )
}

function DialogKontrak({
  p,
  d,
  onClose,
  onSaved,
}: {
  p: PaketMini
  d: Kontrak
  onClose: () => void
  onSaved: () => void
}) {
  const [v, setV] = useState({ nomor: d.nomor, tanggal: d.tanggal ?? '', nilai: d.nilai ?? '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const n = v.nilai.replace(/\D/g, '')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await api(`/pengadaan/${enc(p.id)}/kontrak`, 'PUT', {
        nomor: v.nomor.trim(),
        tanggal: v.tanggal || null,
        nilai: n || null,
        version: p.version,
      })
      showToast('Data kontrak disimpan.')
      onSaved()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label="Data kontrak" busy={busy}>
      <form className="sdl-sumda__form sdl-r5h51__dialog" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">{p.nomor}</span>
          <h2>Data kontrak</h2>
          <p>Tanggal dan nilai wajib sebelum Kontrak ditandai selesai.</p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <Field label="Nomor kontrak" wide>
            <input
              value={v.nomor}
              maxLength={100}
              autoFocus
              onChange={(e) => setV({ ...v, nomor: e.target.value })}
              placeholder="SPK/01/XII/2026"
            />
          </Field>
          <Field label="Tanggal kontrak">
            <input type="date" value={v.tanggal} onChange={(e) => setV({ ...v, tanggal: e.target.value })} />
          </Field>
          <Field label="Nilai kontrak (Rp)" hint={n ? rupiah(n) : undefined}>
            <input
              inputMode="numeric"
              value={v.nilai}
              maxLength={20}
              onChange={(e) => setV({ ...v, nilai: e.target.value })}
              placeholder="90000000"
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

function DialogTermin({
  p,
  d,
  onClose,
  onSaved,
}: {
  p: PaketMini
  d: Kontrak
  onClose: () => void
  onSaved: () => void
}) {
  const [rows, setRows] = useState(
    d.termin.length
      ? d.termin.map((t) => ({ persen: t.persen, tanggal: t.tanggal ?? '' }))
      : [{ persen: '100', tanggal: '' }],
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const persen = rows.map((r) => bp(r.persen))
  const jumlah = rupiahTermin(d.nilaiBerlaku, persen)
  const total = persen.reduce<number>((s, x) => s + (x ?? 0), 0)
  function aturJumlah(n: number) {
    const rata = bagiRata(n)
    setRows(Array.from({ length: n }, (_, i) => ({ persen: rata[i], tanggal: rows[i]?.tanggal ?? '' })))
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (persen.some((x) => x === null || x < 1))
      return setError('Isi persen tiap termin (lebih dari 0, maks. 2 desimal).')
    if (total > 10000) return setError('Total persen melebihi 100%.')
    setBusy(true)
    setError('')
    try {
      await api(`/pengadaan/${enc(p.id)}/termin`, 'PUT', {
        termin: rows.map((r, i) => ({ persen: persenTeks(persen[i] as number), tanggal: r.tanggal || null })),
        version: p.version,
      })
      showToast('Termin pembayaran disimpan.')
      onSaved()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label="Termin pembayaran" busy={busy}>
      <form className="sdl-sumda__form sdl-r5h51__dialog" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">{p.nomor}</span>
          <h2>Termin pembayaran</h2>
          <p>
            {d.nilaiBerlaku !== null
              ? `Nilai kontrak ${rupiah(d.nilaiBerlaku)}. Isi persen; rupiah dihitung otomatis.`
              : 'Nilai kontrak belum diisi: rupiah tampil setelah nilai diisi.'}
          </p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <Field label="Jumlah termin" wide hint="Mengubah jumlah membagi persen rata; sesuaikan bila perlu.">
            <select value={rows.length} onChange={(e) => aturJumlah(Number(e.target.value))}>
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1} termin
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="sdl-r5h51__gulir">
          <table className="sdl-r5h51__tabel sdl-r5h51__isi-termin">
            <thead>
              <tr>
                <th>Termin</th>
                <th>Persen</th>
                <th className="is-num">Jumlah</th>
                <th>Tanggal</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td className="is-utama">
                    <strong>Termin {i + 1}</strong>
                  </td>
                  <td data-label="Persen">
                    <label className="sdl-r5h51__persen">
                      <input
                        inputMode="decimal"
                        aria-label={`Persen termin ${i + 1}`}
                        value={r.persen}
                        maxLength={6}
                        aria-invalid={persen[i] === null}
                        onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, persen: e.target.value } : x)))}
                      />
                      <span>%</span>
                    </label>
                  </td>
                  <td data-label="Jumlah" className="is-num sdl-sumda__mono">
                    {jumlah[i] !== null ? rupiah(jumlah[i] as string) : '—'}
                  </td>
                  <td data-label="Tanggal">
                    <input
                      type="date"
                      aria-label={`Tanggal termin ${i + 1}`}
                      value={r.tanggal}
                      onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, tanggal: e.target.value } : x)))}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td className="is-utama">
                  <strong>Total</strong>
                </td>
                <td data-label="Persen" className={`sdl-sumda__mono${total !== 10000 ? ' sdl-r5h51__minus' : ''}`}>
                  <strong>{persenTeks(total)}%</strong>
                </td>
                <td colSpan={2} className="sdl-sumda__muted sdl-r5h51__sel-catatan">
                  {total !== 10000
                    ? `Kurang ${persenTeks(Math.max(0, 10000 - total))}% agar tepat 100%.`
                    : 'Tepat 100%.'}
                </td>
              </tr>
            </tfoot>
          </table>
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

function DialogAdendum({
  p,
  a,
  onClose,
  onSaved,
}: {
  p: PaketMini
  a: Adendum | null
  onClose: () => void
  onSaved: () => void
}) {
  const [v, setV] = useState({
    nomor: a?.nomor ?? '',
    tanggal: a?.tanggal ?? hariIniWib(),
    uraian: a?.uraian ?? '',
    nilai: a?.nilai ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const n = v.nilai.replace(/\D/g, '')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!v.tanggal) return setError('Tanggal addendum wajib diisi.')
    setBusy(true)
    setError('')
    const isi = { nomor: v.nomor.trim(), tanggal: v.tanggal, uraian: v.uraian.trim(), nilai: n || null }
    try {
      if (a) await api(`/pengadaan/${enc(p.id)}/adendum/${enc(a.id)}`, 'PATCH', { ...isi, version: p.version })
      else await api(`/pengadaan/${enc(p.id)}/adendum`, 'POST', isi)
      showToast(a ? 'Addendum diperbarui.' : 'Addendum ditambahkan. Unggah PDF-nya dari tabel.')
      onSaved()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label={a ? 'Ubah addendum' : 'Tambah addendum'} busy={busy}>
      <form className="sdl-sumda__form sdl-r5h51__dialog" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">{p.nomor}</span>
          <h2>{a ? `Ubah addendum ${a.ke}` : 'Tambah addendum'}</h2>
          <p>Isi nilai baru hanya bila addendum mengubah nilai kontrak.</p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <Field label="Nomor addendum">
            <input value={v.nomor} maxLength={100} autoFocus onChange={(e) => setV({ ...v, nomor: e.target.value })} />
          </Field>
          <Field label="Tanggal" wajib>
            <input type="date" value={v.tanggal} onChange={(e) => setV({ ...v, tanggal: e.target.value })} />
          </Field>
          <Field label="Uraian perubahan" wide>
            <textarea
              rows={3}
              value={v.uraian}
              maxLength={500}
              onChange={(e) => setV({ ...v, uraian: e.target.value })}
              placeholder="mis. perpanjangan waktu, tambah kuantitas"
            />
          </Field>
          <Field label="Nilai kontrak baru (Rp)" wide hint={n ? rupiah(n) : 'Kosongkan bila nilai tidak berubah.'}>
            <input
              inputMode="numeric"
              value={v.nilai}
              maxLength={20}
              onChange={(e) => setV({ ...v, nilai: e.target.value })}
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
