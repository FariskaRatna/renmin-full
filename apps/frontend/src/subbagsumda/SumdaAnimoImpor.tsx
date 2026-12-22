import { useRef, useState, type FormEvent } from 'react'
import { showToast } from '../umum/UIFeedback'
import { ApiError, SUMDA_BASE, TidakTersedia, makeApi } from './SumdaBersama'
import '../subbagren/Progar.css'
import './SumdaPersonel.css'
import './SumdaAnimoUkp.css'

type Galat = {
  baris: number
  nrp?: string
  kode: string
  kolom?: string
  barisLain?: number[]
  barisLainJumlah?: number
}
type Ringkasan = {
  baris: number
  baru: number
  berubah: number
  sama: number
  hilang: number
  tertahan: number
  galat: number
}
type Pratinjau = {
  sidik: string
  harap: string
  sheet: string
  sheets: string[]
  kolom: { dikenali: string[]; diabaikan: string[]; riwayat: { dari: number; sampai: number } | null }
  ringkasan: Ringkasan
  galat: Galat[]
  galatTerpotong: boolean
  perubahan: { baris: number; nrp: string; kolom: { kolom: string; lama: unknown; baru: unknown }[] }[]
  hilang: { nrp: string; nama: string }[]
  belumDiMaster: number
}

const ERRORS: Record<string, string> = {
  access_denied: 'Impor Animo butuh hak tambah dan ubah Master Personel.',
  bukan_xlsx:
    'Berkas tidak bisa dibaca sebagai Excel (.xlsx). Simpan ulang dari Excel sebagai "Excel Workbook" lalu coba lagi.',
  sheet_tidak_ditemukan: 'Sheet "ANIMO SIP" tidak ada di berkas ini. Pilih sheet yang berisi data animo.',
  kolom_wajib_hilang:
    'Baris judul tidak ditemukan. Kolom NRP, NAMA, PANGKAT, TMT PANGKAT, dan DIKUM AKHIR harus ada di 10 baris pertama.',
  kolom_ganda: 'Ada judul kolom yang muncul dua kali. Hapus salah satunya lalu coba lagi.',
  terlalu_banyak: 'Berkas berisi lebih dari 5.000 baris. Bagi menjadi beberapa berkas.',
  file_too_large: 'Berkas lebih dari 5 MB.',
  one_file_required: 'Pilih tepat satu berkas.',
  invalid_file_type:
    'Nama berkas harus berakhiran .xlsx dan hanya berisi huruf, angka, spasi, titik, koma, tanda hubung, atau kurung.',
  berkas_berubah: 'Berkas berbeda dari yang dipratinjau. Periksa ulang berkas sebelum menyimpan.',
  pratinjau_kedaluwarsa:
    'Data animo berubah sejak pratinjau (mungkin oleh pengguna lain). Periksa ulang berkas sebelum menyimpan.',
  tidak_ada_baris_sah: 'Tidak ada satu pun baris yang sah. Data animo yang tersimpan tidak diubah.',
  invalid_input: 'Permintaan tidak sah. Muat ulang halaman lalu coba lagi.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}
const api = makeApi(ERRORS, 'Impor Animo SIP tidak tersedia di server saat ini.')

const MASALAH: Record<string, string> = {
  nrp_ganda: 'NRP muncul lebih dari sekali di berkas',
  nrp_tidak_sah: 'NRP tidak sah',
  nama_tidak_sah: 'Nama kosong atau terlalu pendek/panjang',
  pangkat_tidak_dikenal: 'Pangkat tidak dikenal',
  pangkat_bukan_bintara: 'Bukan pangkat bintara (BRIPDA–AIPTU)',
  tanggal_tidak_sah: 'Tanggal tidak sah (tahun 1940–2100)',
  nilai_tidak_dikenal: 'Nilai dikum tidak dikenal (lihat sheet Petunjuk)',
  teks_terlalu_panjang: 'Teks terlalu panjang',
  riwayat_terlalu_panjang: 'Riwayat dikum lebih dari 16 kolom',
}
const LABEL_KOLOM: Record<string, string> = {
  nrp: 'NRP',
  nama: 'Nama',
  pangkat: 'Pangkat',
  jabatan: 'Jabatan',
  tmtPangkat: 'TMT pangkat',
  dikumAkhir: 'Dikum akhir',
  riwayatDikum: 'Riwayat dikum',
}
const angka = (n: number) => n.toLocaleString('id-ID')
const nilai = (v: unknown) => (Array.isArray(v) ? v.join(', ') : v === null || v === undefined ? '' : String(v))
const MAKS = 5 * 1024 * 1024
function hurufKolom(n: number) {
  let s = ''
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s
  return s
}

function labelSimpan(tulis: number, hapus: number) {
  if (tulis && hapus) return `Simpan ${angka(tulis)} baris, hapus ${angka(hapus)}`
  if (hapus) return `Hapus ${angka(hapus)} baris`
  return `Simpan ${angka(tulis)} baris`
}

function masalahTeks(g: Galat) {
  const dasar = MASALAH[g.kode] ?? g.kode
  if (g.kode !== 'nrp_ganda' || !g.barisLain?.length) return dasar
  const sisa = (g.barisLainJumlah ?? g.barisLain.length) - g.barisLain.length
  return `${dasar} (juga baris ${g.barisLain.join(', ')}${sisa > 0 ? `, +${sisa} lagi` : ''})`
}

export default function SumdaAnimoImpor({ onSelesai, onLost }: { onSelesai: () => void; onLost: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [sheets, setSheets] = useState<string[]>([])
  const [sheet, setSheet] = useState('')
  const [pratinjau, setPratinjau] = useState<Pratinjau | null>(null)
  const [hasil, setHasil] = useState<Ringkasan | null>(null)
  const [setujuHapus, setSetujuHapus] = useState(false)
  const [busy, setBusy] = useState<'' | 'periksa' | 'simpan'>('')
  const [error, setError] = useState('')

  function pilihBerkas(f: File | null) {
    setFile(f)
    setPratinjau(null)
    setHasil(null)
    setError('')
    setSheets([])
    setSheet('')
    setSetujuHapus(false)
    if (f && f.size > MAKS) setError(ERRORS.file_too_large)
  }
  function kirim(mode: 'pratinjau' | 'simpan', p?: Pratinjau) {
    const q = new URLSearchParams({ mode })
    if (sheet) q.set('sheet', sheet)
    if (p) {
      q.set('sidik', p.sidik)
      q.set('harap', p.harap)
    }
    const form = new FormData()
    form.append('file', file!)
    return api<unknown>(`/animo/impor?${q}`, 'POST', form)
  }
  function gagal(e: unknown) {
    if (e instanceof TidakTersedia) {
      onLost()
      return
    }
    if (e instanceof ApiError && e.code === 'sheet_tidak_ditemukan' && Array.isArray(e.data.sheets))
      setSheets(e.data.sheets as string[])
    if (e instanceof ApiError && ['berkas_berubah', 'pratinjau_kedaluwarsa', 'tidak_ada_baris_sah'].includes(e.code)) {
      setPratinjau(null)
      setSetujuHapus(false)
    }
    setError((e as Error).message)
  }

  async function periksa(e: FormEvent) {
    e.preventDefault()
    if (!file || busy || file.size > MAKS) return
    setBusy('periksa')
    setError('')
    setPratinjau(null)
    setHasil(null)
    setSetujuHapus(false)
    try {
      const p = (await kirim('pratinjau')) as Pratinjau
      setPratinjau(p)
      setSheets(p.sheets)
      setSheet(p.sheet)
    } catch (err) {
      gagal(err)
    } finally {
      setBusy('')
    }
  }
  async function simpan() {
    if (!file || !pratinjau || busy) return
    setBusy('simpan')
    setError('')
    try {
      const h = (await kirim('simpan', pratinjau)) as Ringkasan
      setHasil(h)
      setPratinjau(null)
      setSetujuHapus(false)
      showToast(`Data animo diperbarui: ${angka(h.baru + h.berubah)} ditulis, ${angka(h.hilang)} dihapus.`)
    } catch (err) {
      gagal(err)
    } finally {
      setBusy('')
    }
  }
  function ulang() {
    pilihBerkas(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  const r = pratinjau?.ringkasan
  const ditulis = r ? r.baru + r.berubah : 0
  const adaPerubahan = r ? ditulis + r.hilang > 0 : false
  const sahAda = r ? r.baru + r.berubah + r.sama > 0 : false
  const perluSetuju = (r?.hilang ?? 0) > 0
  const bisaSimpan = Boolean(pratinjau) && sahAda && adaPerubahan && (!perluSetuju || setujuHapus) && !busy

  return (
    <div className="sdl-impor">
      <div className="sdl-impor__head">
        <h2>Impor sheet ANIMO SIP</h2>
        <span className="sdl-sumda__grow" />
        <a className="btn" href={`${SUMDA_BASE}/animo/impor/contoh`} download>
          Unduh contoh berkas
        </a>
      </div>

      <ol className="sdl-impor__steps">
        <li className="panel">
          <h3>
            <span className="sdl-impor__no">1</span> Berkas
          </h3>
          <form className="sdl-impor__berkas" onSubmit={(e) => void periksa(e)}>
            <label>
              <span>Berkas Excel (.xlsx, maks. 5 MB)</span>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(e) => pilihBerkas(e.target.files?.[0] ?? null)}
              />
            </label>
            {sheets.length > 1 && (
              <label>
                <span>Sheet</span>
                <select
                  value={sheet}
                  onChange={(e) => {
                    setSheet(e.target.value)
                    setPratinjau(null)
                    setSetujuHapus(false)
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
              disabled={!file || Boolean(busy) || (file?.size ?? 0) > MAKS || (sheets.length > 1 && !sheet)}
            >
              {busy === 'periksa' ? 'Memeriksa…' : 'Periksa berkas'}
            </button>
          </form>
          <p className="sdl-sumda__rule">
            Format sheet <strong>ANIMO SIP</strong>. Kunci pencocokan = NRP. Impor ini{' '}
            <strong>mengganti seluruh daftar animo</strong>: bintara yang tersimpan tetapi tidak ada di berkas akan
            dihapus. Master Personel tidak diubah. Riwayat dikum dibaca dari kolom DIKUM dan kolom kosong di kanannya
            (maks. 16).
          </p>
        </li>

        <li className={`panel${pratinjau || hasil ? '' : ' is-idle'}`}>
          <h3>
            <span className="sdl-impor__no">2</span> Pratinjau {pratinjau && <small>belum ada yang tersimpan</small>}
          </h3>
          {error && (
            <p className="sdl-progar__error" role="alert">
              {error}
            </p>
          )}
          {!pratinjau && !hasil && !error && (
            <p className="sdl-sumda__muted">
              Pilih berkas lalu tekan <em>Periksa berkas</em>.
            </p>
          )}
          {hasil && (
            <p className="sdl-sumda__notice" role="status">
              Tersimpan: <strong className="sdl-sumda__mono">{angka(hasil.baru)}</strong> baru,{' '}
              <strong className="sdl-sumda__mono">{angka(hasil.berubah)}</strong> diperbarui,{' '}
              <strong className="sdl-sumda__mono">{angka(hasil.hilang)}</strong> dihapus; {angka(hasil.sama)} sama,{' '}
              {angka(hasil.tertahan)} tertahan, {angka(hasil.galat)} baris galat dilewati.
            </p>
          )}
          {pratinjau && r && (
            <>
              <dl className="sdl-impor__ringkas sdl-animo__ringkas" aria-label="Ringkasan pratinjau">
                <div>
                  <dt>Baris data</dt>
                  <dd>{angka(r.baris)}</dd>
                </div>
                <div>
                  <dt>Baru</dt>
                  <dd>{angka(r.baru)}</dd>
                </div>
                <div>
                  <dt>Berubah</dt>
                  <dd>{angka(r.berubah)}</dd>
                </div>
                <div>
                  <dt>Sama</dt>
                  <dd>{angka(r.sama)}</dd>
                </div>
                <div className={r.hilang ? 'is-attention' : ''}>
                  <dt>Akan dihapus</dt>
                  <dd>{angka(r.hilang)}</dd>
                </div>
                <div>
                  <dt>Tertahan</dt>
                  <dd>{angka(r.tertahan)}</dd>
                </div>
                <div className={r.galat ? 'is-attention' : ''}>
                  <dt>Galat</dt>
                  <dd>{angka(r.galat)}</dd>
                </div>
              </dl>
              <ul className="sdl-impor__catatan">
                {pratinjau.kolom.riwayat ? (
                  <li>
                    Riwayat dikum dibaca dari kolom {hurufKolom(pratinjau.kolom.riwayat.dari)} sampai{' '}
                    {hurufKolom(pratinjau.kolom.riwayat.sampai)}.
                  </li>
                ) : (
                  <li>Kolom DIKUM (riwayat) tidak ada di berkas; riwayat dikum dikosongkan.</li>
                )}
                {pratinjau.kolom.diabaikan.length > 0 && (
                  <li>Kolom diabaikan: {pratinjau.kolom.diabaikan.join(', ')}.</li>
                )}
                {r.tertahan > 0 && (
                  <li>
                    {angka(r.tertahan)} bintara tertahan: NRP-nya ada di baris galat, jadi data lamanya dibiarkan (tidak
                    diubah, tidak dihapus).
                  </li>
                )}
                {pratinjau.belumDiMaster > 0 && (
                  <li>
                    {angka(pratinjau.belumDiMaster)} NRP di berkas belum ada di Master Personel. Tetap diimpor; kolom
                    Master personel di Daftar akan menandainya.
                  </li>
                )}
              </ul>
              {pratinjau.hilang.length > 0 && (
                <section className="sdl-animo__hapus" aria-labelledby="animo-hapus-h">
                  <h4 id="animo-hapus-h">
                    Akan dihapus dari daftar animo{' '}
                    <small>
                      tidak ada di berkas ini
                      {r.hilang > pratinjau.hilang.length
                        ? `; ${pratinjau.hilang.length} pertama dari ${angka(r.hilang)} ditampilkan`
                        : ''}
                    </small>
                  </h4>
                  <div className="table-scroll sdl-impor__tabel">
                    <table className="data-table sdl-sumda__table">
                      <thead>
                        <tr>
                          <th>NRP</th>
                          <th>Nama</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pratinjau.hilang.map((h) => (
                          <tr key={h.nrp}>
                            <td className="sdl-sumda__mono">{h.nrp}</td>
                            <td>{h.nama}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
              {pratinjau.galat.length > 0 && (
                <section aria-labelledby="animo-galat-h">
                  <h4 id="animo-galat-h">
                    Baris galat <small>tidak akan disimpan; perbaiki di Excel lalu impor ulang</small>
                  </h4>
                  <div className="table-scroll sdl-impor__tabel">
                    <table className="data-table sdl-sumda__table">
                      <thead>
                        <tr>
                          <th className="is-num">Baris</th>
                          <th>NRP</th>
                          <th>Kolom</th>
                          <th>Masalah</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pratinjau.galat.map((g, i) => (
                          <tr key={`${g.baris}-${i}`}>
                            <td className="is-num sdl-sumda__mono">{g.baris}</td>
                            <td className="sdl-sumda__mono">{g.nrp || <span className="sdl-sumda__muted">—</span>}</td>
                            <td>{g.kolom || '—'}</td>
                            <td>{masalahTeks(g)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {pratinjau.galatTerpotong && (
                    <p className="sdl-sumda__muted">
                      Hanya 1.000 galat pertama yang ditampilkan dari {angka(r.galat)}.
                    </p>
                  )}
                </section>
              )}
              {pratinjau.perubahan.length > 0 && (
                <details className="sdl-sumda__lipat">
                  <summary>
                    Perubahan pada bintara yang sudah ada ({angka(r.berubah)}
                    {r.berubah > pratinjau.perubahan.length
                      ? `, ${pratinjau.perubahan.length} pertama ditampilkan`
                      : ''}
                    )
                  </summary>
                  <div className="table-scroll sdl-impor__tabel">
                    <table className="data-table sdl-sumda__table">
                      <thead>
                        <tr>
                          <th className="is-num">Baris</th>
                          <th>NRP</th>
                          <th>Kolom</th>
                          <th>Lama</th>
                          <th>Baru</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pratinjau.perubahan.flatMap((p) =>
                          p.kolom.map((k, i) => (
                            <tr key={`${p.baris}-${k.kolom}`}>
                              <td className="is-num sdl-sumda__mono">{i === 0 ? p.baris : ''}</td>
                              <td className="sdl-sumda__mono">{i === 0 ? p.nrp : ''}</td>
                              <td>{LABEL_KOLOM[k.kolom] ?? k.kolom}</td>
                              <td className="sdl-sumda__muted">{nilai(k.lama) || '—'}</td>
                              <td>{nilai(k.baru) || '—'}</td>
                            </tr>
                          )),
                        )}
                      </tbody>
                    </table>
                  </div>
                </details>
              )}
            </>
          )}
        </li>

        <li className={`panel${pratinjau ? '' : ' is-idle'}`}>
          <h3>
            <span className="sdl-impor__no">3</span> Simpan
          </h3>
          {hasil ? (
            <div className="sdl-impor__aksi">
              <button type="button" className="btn primary" onClick={onSelesai}>
                Lihat daftar animo
              </button>
              <button type="button" className="btn" onClick={ulang}>
                Impor berkas lain
              </button>
            </div>
          ) : (
            <>
              {pratinjau && perluSetuju && (
                <label className="sdl-animo__setuju">
                  <input type="checkbox" checked={setujuHapus} onChange={(e) => setSetujuHapus(e.target.checked)} />
                  <span>
                    Saya mengerti <strong>{angka(r!.hilang)} bintara akan dihapus</strong> dari daftar animo karena
                    tidak ada di berkas ini.
                  </span>
                </label>
              )}
              <div className="sdl-impor__aksi">
                <button
                  type="button"
                  className={`btn primary${perluSetuju ? ' sdl-animo__bahaya' : ''}`}
                  disabled={!bisaSimpan}
                  onClick={() => void simpan()}
                >
                  {busy === 'simpan' ? 'Menyimpan…' : pratinjau && r ? labelSimpan(ditulis, r.hilang) : 'Simpan'}
                </button>
                <span className="sdl-sumda__muted">
                  {!pratinjau
                    ? 'Tersedia setelah pratinjau.'
                    : !sahAda
                      ? 'Tidak ada baris sah. Data animo yang tersimpan tidak akan diubah.'
                      : !adaPerubahan
                        ? 'Tidak ada yang baru, berubah, atau dihapus.'
                        : `Baris galat (${angka(r!.galat)}) dan baris yang sama dilewati. Semua perubahan disimpan sekaligus, atau tidak sama sekali.`}
                </span>
              </div>
            </>
          )}
        </li>
      </ol>
    </div>
  )
}
