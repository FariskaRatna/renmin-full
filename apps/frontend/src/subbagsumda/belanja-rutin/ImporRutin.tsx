import { useRef, useState, useMemo, type FormEvent } from 'react'
import { TidakTersedia, ApiError } from '../SumdaBersama'
import { showToast } from '../../umum/UIFeedback'
import type { Opsi, Pratinjau } from './tipe'
import { MAKS_XLSX, STATUS_IMPOR, GALAT, labelKolom, PERINGATAN } from './konstanta'
import { ERRORS, api, R } from './api'
import { angka, jumlah } from './format'

export function ImporRutin({
  opsi,
  tahunAwal,
  onSelesai,
  onBatal,
  onLost,
}: {
  opsi: Opsi
  tahunAwal: number
  onSelesai: (tahun: number) => void
  onBatal: () => void
  onLost: () => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [tahun, setTahun] = useState('')
  const [sheet, setSheet] = useState('')
  const [sheets, setSheets] = useState<string[]>([])
  const [p, setP] = useState<Pratinjau | null>(null)
  const [kat, setKat] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<'' | 'periksa' | 'simpan'>('')
  const [error, setError] = useState('')
  const pilihanTahun = useMemo(
    () => [...new Set([tahunAwal, opsi.tahunBerjalan, opsi.tahunBerjalan + 1, ...opsi.tahun])].sort((a, b) => b - a),
    [opsi, tahunAwal],
  )

  function reset(f: File | null) {
    setFile(f)
    setP(null)
    setError('')
    setKat({})
    if (f && f.size > MAKS_XLSX) setError(ERRORS.file_too_large)
  }
  function gagal(e: unknown) {
    if (e instanceof TidakTersedia) {
      onLost()
      return
    }
    if (e instanceof ApiError && e.code === 'sheet_tidak_ditemukan' && Array.isArray(e.data.sheets)) {
      setSheets(e.data.sheets as string[])
      setSheet('')
    }
    if (e instanceof ApiError && ['berkas_berubah', 'pratinjau_kedaluwarsa'].includes(e.code)) setP(null)
    setError((e as Error).message)
  }
  async function periksa(e: FormEvent) {
    e.preventDefault()
    if (!file || busy || file.size > MAKS_XLSX) return
    setBusy('periksa')
    setError('')
    setP(null)
    const q = new URLSearchParams()
    if (tahun) q.set('tahun', tahun)
    if (sheet) q.set('sheet', sheet)
    const fd = new FormData()
    fd.append('file', file)
    try {
      const r = await api<Pratinjau>(`${R}/impor/pratinjau?${q}`, 'POST', fd)
      setP(r)
      setSheets(r.sheets)
      setSheet(r.sheet)
      setKat(
        Object.fromEntries(
          r.baris.filter((b) => b.status === 'baru').map((b) => [String(b.barisExcel), b.kategori ?? '']),
        ),
      )
    } catch (err) {
      gagal(err)
    } finally {
      setBusy('')
    }
  }
  const tanpaKategori = p ? p.baris.filter((b) => b.status === 'baru' && !kat[String(b.barisExcel)]).length : 0
  const ditulis = p ? p.ringkasan.baru + p.ringkasan.ubah : 0
  async function terapkan() {
    if (!file || !p || busy || tanpaKategori || p.ringkasan.galat) return
    setBusy('simpan')
    setError('')
    const q = new URLSearchParams({ tahun: String(p.tahun), sheet: p.sheet, sidik: p.sidik, harap: p.harap })
    const fd = new FormData()
    fd.append('file', file)
    if (Object.keys(kat).length) fd.append('koreksi', JSON.stringify(kat))
    try {
      const h = await api<{ tahun: number; baru: number; ubah: number; sama: number }>(
        `${R}/impor/terapkan?${q}`,
        'POST',
        fd,
      )
      showToast(`RPD T.A. ${h.tahun} diperbarui: ${h.baru} item baru, ${h.ubah} diperbarui, ${h.sama} sama.`)
      onSelesai(h.tahun)
    } catch (err) {
      gagal(err)
    } finally {
      setBusy('')
    }
  }

  const r = p?.ringkasan
  return (
    <section className="sdl-sumda sdl-impor">
      <div className="sdl-impor__head">
        <button type="button" className="sdl-r5h36__kembali" onClick={onBatal}>
          ← Kembali ke Belanja Rutin Pengadaan
        </button>
      </div>
      <ol className="sdl-impor__steps">
        <li className="panel">
          <h3>
            <span className="sdl-impor__no">1</span> Berkas
          </h3>
          <form className="sdl-impor__berkas" onSubmit={(e) => void periksa(e)}>
            <label>
              <span>Berkas Excel RPD (.xlsx, maks. 5 MB)</span>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(e) => reset(e.target.files?.[0] ?? null)}
              />
            </label>
            <label>
              <span>Tahun anggaran</span>
              <select
                value={tahun}
                onChange={(e) => {
                  setTahun(e.target.value)
                  setP(null)
                }}
              >
                <option value="">Ikuti judul berkas (T.A.)</option>
                {pilihanTahun.map((t) => (
                  <option key={t} value={t}>
                    T.A. {t}
                  </option>
                ))}
              </select>
            </label>
            {sheets.length > 1 && (
              <label>
                <span>Sheet</span>
                <select
                  value={sheet}
                  onChange={(e) => {
                    setSheet(e.target.value)
                    setP(null)
                  }}
                >
                  {!sheet && <option value="">— Pilih sheet —</option>}
                  {sheets.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="submit"
              className="btn primary"
              disabled={!file || Boolean(busy) || (file?.size ?? 0) > MAKS_XLSX}
            >
              {busy === 'periksa' ? 'Memeriksa…' : 'Periksa berkas'}
            </button>
          </form>
          <p className="sdl-sumda__rule">
            Hanya tabel <strong>I. BELANJA RUTIN</strong> yang dibaca (berhenti di SUBTOTAL atau judul II). Kolom bulan
            di berkas dicatat sebagai <strong>rencana</strong>. Item dicocokkan lewat tahun + uraian: yang belum ada
            ditambahkan, yang sudah ada diperbarui (sel kosong tidak menghapus isi lama).{' '}
            <strong>Realisasi yang sudah dicatat tidak pernah diubah oleh impor.</strong>
          </p>
        </li>

        <li className={`panel${p ? '' : ' is-idle'}`}>
          <h3>
            <span className="sdl-impor__no">2</span> Pratinjau {p && <small>belum ada yang tersimpan</small>}
          </h3>
          {error && (
            <p className="sdl-progar__error" role="alert">
              {error}
            </p>
          )}
          {!p && !error && (
            <p className="sdl-sumda__muted">
              Pilih berkas lalu tekan <em>Periksa berkas</em>.
            </p>
          )}
          {p && r && (
            <>
              <dl className="sdl-impor__ringkas" aria-label="Ringkasan pratinjau">
                <div>
                  <dt>Baris item</dt>
                  <dd>{r.baris}</dd>
                </div>
                <div>
                  <dt>Baru</dt>
                  <dd>{r.baru}</dd>
                </div>
                <div>
                  <dt>Berubah</dt>
                  <dd>{r.ubah}</dd>
                </div>
                <div>
                  <dt>Sama</dt>
                  <dd>{r.sama}</dd>
                </div>
                <div className={r.galat ? 'is-attention' : ''}>
                  <dt>Galat</dt>
                  <dd>{r.galat}</dd>
                </div>
                <div className={r.peringatan ? 'is-attention' : ''}>
                  <dt>Peringatan</dt>
                  <dd>{r.peringatan}</dd>
                </div>
              </dl>
              <ul className="sdl-impor__catatan">
                <li>
                  T.A. <strong>{p.tahun}</strong>
                  {p.tahunJudul && p.tahunJudul !== p.tahun ? ` (judul berkas: T.A. ${p.tahunJudul})` : ''}, sheet “
                  {p.sheet}”. Sudah tersimpan untuk tahun ini: {p.itemTersimpan} item.
                </li>
                {p.kolom.diabaikan.length > 0 && <li>Kolom diabaikan: {p.kolom.diabaikan.join(', ')}.</li>}
                {tanpaKategori > 0 && (
                  <li>
                    <strong>{tanpaKategori} item baru belum berkategori</strong> — kategori tidak bisa ditebak dari
                    uraiannya; pilih di tabel.
                  </li>
                )}
              </ul>
              <div className="table-scroll sdl-impor__tabel">
                <table className="data-table sdl-sumda__table sdl-r5h50__pratinjau">
                  <thead>
                    <tr>
                      <th className="is-num">Baris</th>
                      <th>Status</th>
                      <th>Uraian</th>
                      <th>Kategori</th>
                      <th className="is-num">Pagu (Rp)</th>
                      <th className="is-num">Total rencana (Rp)</th>
                      <th>Keterangan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.baris.map((b) => {
                      const k = String(b.barisExcel)
                      return (
                        <tr key={k} className={b.status === 'galat' ? 'is-galat' : undefined}>
                          <td className="is-num sdl-sumda__mono">{b.barisExcel}</td>
                          <td>
                            <span className={`sdl-r5h50__st is-${b.status}`}>{STATUS_IMPOR[b.status]}</span>
                          </td>
                          <td>
                            {b.uraian || <span className="sdl-sumda__muted">—</span>}
                            {b.volumeTeks && <small className="sdl-sumda__sub">{b.volumeTeks}</small>}
                          </td>
                          <td>
                            {b.status === 'baru' ? (
                              <select
                                aria-label={`Kategori baris ${k}`}
                                value={kat[k] ?? ''}
                                className={kat[k] ? '' : 'is-kosong'}
                                onChange={(e) => setKat((s) => ({ ...s, [k]: e.target.value }))}
                              >
                                <option value="">— Pilih —</option>
                                {opsi.kategori.map((x) => (
                                  <option key={x.kode} value={x.kode}>
                                    {x.label}
                                  </option>
                                ))}
                              </select>
                            ) : b.kategori ? (
                              (opsi.kategori.find((x) => x.kode === b.kategori)?.label ?? b.kategori)
                            ) : (
                              <span className="sdl-sumda__muted">—</span>
                            )}
                          </td>
                          <td className="is-num sdl-sumda__mono">{angka(b.pagu)}</td>
                          <td className="is-num sdl-sumda__mono">
                            {b.rencana ? jumlah(b.rencana).toLocaleString('id-ID') : '—'}
                          </td>
                          <td className="sdl-r5h50__ket">
                            {b.galat ? (
                              (GALAT[b.galat.kode] ?? b.galat.kode)
                            ) : b.status === 'ubah' && b.perubahan ? (
                              b.perubahan.map((x) => labelKolom(x.kolom)).join(', ')
                            ) : b.status === 'sama' ? (
                              <span className="sdl-sumda__muted">Tidak ada perubahan</span>
                            ) : (
                              ''
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              {p.peringatan.length > 0 && (
                <details className="sdl-sumda__lipat">
                  <summary>Peringatan ({p.peringatan.length}) — tidak menghalangi penyimpanan</summary>
                  <ul className="sdl-impor__catatan">
                    {p.peringatan.map((w, i) => (
                      <li key={i}>
                        {w.barisExcel ? (
                          <>
                            Baris <span className="sdl-sumda__mono">{w.barisExcel}</span>:{' '}
                          </>
                        ) : null}
                        {PERINGATAN[w.kode] ?? w.kode}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </>
          )}
        </li>

        <li className={`panel${p ? '' : ' is-idle'}`}>
          <h3>
            <span className="sdl-impor__no">3</span> Simpan
          </h3>
          <div className="sdl-impor__aksi">
            <button
              type="button"
              className="btn primary"
              disabled={!p || Boolean(busy) || ditulis === 0 || tanpaKategori > 0 || (r?.galat ?? 0) > 0}
              onClick={() => void terapkan()}
            >
              {busy === 'simpan' ? 'Menyimpan…' : `Simpan ${ditulis} item`}
            </button>
            <span className="sdl-sumda__muted">
              {!p
                ? 'Tersedia setelah pratinjau.'
                : r!.galat
                  ? 'Perbaiki baris galat di Excel lalu periksa ulang; berkas bergalat tidak disimpan sebagian.'
                  : tanpaKategori
                    ? 'Pilih kategori untuk semua item baru lebih dulu.'
                    : ditulis === 0
                      ? 'Tidak ada item baru atau berubah.'
                      : 'Semua perubahan disimpan sekaligus, atau tidak sama sekali.'}
            </span>
          </div>
        </li>
      </ol>
    </section>
  )
}
