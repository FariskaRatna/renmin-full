import { useRef, useState, type FormEvent } from 'react'
import { showToast } from '../umum/UIFeedback'
import { ApiError, SUMDA_BASE, TidakTersedia, makeApi } from './SumdaBersama'
import '../subbagren/Progar.css'
import './SumdaPersonel.css'
import './SumdaAnimoUkp.css'

type Galat = { baris: number; nomorRangka?: string; kode: string; kolom?: string }
type Ringkasan = { baris: number; baru: number; berubah: number; sama: number; galat: number; peringatan: number }
type Pratinjau = {
  sidik: string
  harap: string
  golongan: string
  sheet: string
  sheets: string[]
  kolom: { dikenali: string[]; diabaikan: string[] }
  ringkasan: Ringkasan
  galat: Galat[]
  galatTerpotong: boolean
  peringatan: { baris: number; nomorRangka: string; kode: string }[]
  peringatanTerpotong: boolean
  perubahan: { baris: number; nomorRangka: string; kolom: { kolom: string; lama: unknown; baru: unknown }[] }[]
  masterBaru?: { jenis: string[] }
}

const ERRORS: Record<string, string> = {
  access_denied: 'Impor kendaraan butuh hak baca dan hak kelola Kendaraan Dinas.',
  bukan_xlsx:
    'Berkas tidak bisa dibaca sebagai Excel (.xlsx). Simpan ulang dari Excel sebagai "Excel Workbook" lalu coba lagi.',
  sheet_tidak_ditemukan: 'Sheet itu tidak ada di berkas ini. Pilih sheet yang berisi daftar kendaraan.',
  kolom_wajib_hilang: 'Baris judul tidak ditemukan. Kolom NOMOR RANGKA dan JENIS harus ada di 10 baris pertama.',
  kolom_ganda: 'Ada judul kolom yang muncul dua kali. Hapus salah satunya lalu coba lagi.',
  kolom_terlalu_banyak:
    'Baris judul berisi terlalu banyak kolom (maks. 64). Hapus kolom kosong atau di luar format DATA R4 lalu coba lagi.',
  terlalu_banyak: 'Berkas berisi lebih dari 2.000 baris. Bagi menjadi beberapa berkas.',
  file_too_large: 'Berkas lebih dari 5 MB.',
  one_file_required: 'Pilih tepat satu berkas.',
  invalid_file_type:
    'Nama berkas harus berakhiran .xlsx dan hanya berisi huruf, angka, spasi, titik, koma, tanda hubung, atau kurung.',
  berkas_berubah: 'Berkas berbeda dari yang dipratinjau. Periksa ulang berkas sebelum menyimpan.',
  pratinjau_kedaluwarsa: 'Data kendaraan berubah sejak pratinjau. Periksa ulang berkas sebelum menyimpan.',
  master_bentrok: 'Daftar Jenis Kendaraan sedang diubah Superadmin. Pratinjau ulang lalu simpan lagi.',
  invalid_input: 'Permintaan tidak sah (golongan, nama sheet, atau sidik). Muat ulang halaman lalu coba lagi.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}
const api = makeApi(ERRORS, 'Impor Kendaraan Dinas tidak tersedia di server saat ini.')

const MASALAH: Record<string, string> = {
  teks_tidak_sah: 'Teks berisi karakter yang tidak sah atau terlalu panjang',
  nomor_rangka_kosong: 'Nomor rangka kosong',
  nomor_rangka_tidak_sah: 'Nomor rangka harus 3–40 karakter',
  jenis_tidak_sah: 'Jenis harus 2–60 karakter dan memuat huruf atau angka',
  pilihan_baru_terlalu_banyak:
    'Jenis baru melebihi 100 per impor; bagi berkas atau minta Superadmin menambah jenisnya dulu',
  daftar_penuh:
    'Daftar Jenis Kendaraan sudah berisi 500 jenis; minta Superadmin merapikan daftar atau menambah jenisnya',
  jenis_kosong: 'Jenis kosong (wajib untuk kendaraan baru)',
  nopol_tidak_sah: 'Nopol lebih dari 20 karakter',
  nomor_mesin_tidak_sah: 'Nomor mesin lebih dari 40 karakter',
  tahun_tidak_sah: 'Tahun bukan angka 1950–2100',
  cc_tidak_sah: 'CC bukan angka 1–20.000',
  kondisi_ganda: 'KEADAAN bertanda X lebih dari satu',
  kondisi_kosong: 'KEADAAN tanpa tanda X (wajib untuk kendaraan baru)',
  bbm_ganda: 'RANJEN (jenis BBM) bertanda X lebih dari satu',
  kode_nup_tidak_lengkap: 'Kode Barang dan NUP harus diisi berpasangan',
  kode_nup_tidak_sah: 'Kode Barang harus 10 digit dan NUP angka 1–999999',
  nrp_tidak_sah: 'NRP/NIP pemegang bukan 8–18 digit angka',
  nomor_rangka_ganda: 'Nomor rangka sama muncul lebih dari sekali di berkas',
  nopol_ganda: 'Nopol dipakai baris lain di berkas atau kendaraan lain',
  kode_nup_ganda: 'Kode Barang/NUP dipakai baris lain di berkas atau kendaraan lain',
  golongan_beda: 'Kendaraan ini sudah terdaftar dengan golongan lain',
  status_tidak_sesuai: 'Kendaraan ini sedang diusulkan dihapus (dibekukan)',
}
const PERINGATAN: Record<string, string> = {
  pemegang_beda: 'Pemegang di berkas berbeda dengan data sekarang — tidak diubah; catat lewat Serah terima',
  subsatker_beda: 'Subsatker/Luar Satker di berkas berbeda — tidak diubah; catat lewat Serah terima',
  rangka_pernah_dihapus: 'Nomor rangka ini pernah dihapus; akan dicatat sebagai kendaraan baru',
  nrp_tidak_cocok: 'NRP/NIP pemegang tidak cocok tepat satu personel Aktif; pemegang dicatat sebagai teks',
  pemegang_lama_diabaikan: 'PEMEGANG LAMA diabaikan karena PEMEGANG SEKARANG kosong',
  pilihan_tidak_sah: 'JENIS tanpa huruf/angka diabaikan; jenis tersimpan tidak diubah',
  pilihan_baru_terlalu_banyak: 'Jenis baru melebihi 100 per impor; jenis tersimpan tidak diubah',
  daftar_penuh: 'Daftar Jenis Kendaraan sudah berisi 500 jenis; jenis tersimpan tidak diubah',
}
const LABEL_KOLOM: Record<string, string> = {
  jenis: 'Jenis',
  merek_tipe: 'Merek/tipe',
  nopol_dinas: 'Nopol dinas',
  nomor_mesin: 'Nomor mesin',
  tahun: 'Tahun',
  cc: 'CC',
  kondisi: 'Kondisi',
  bbm: 'Jenis BBM',
  kode_barang: 'Kode Barang',
  nup: 'NUP',
}
const angka = (n: number) => n.toLocaleString('id-ID')
const nilai = (v: unknown) => (v === null || v === undefined || v === '' ? '' : String(v))
const MAKS = 5 * 1024 * 1024

export default function SumdaKendaraanImpor({ onSelesai, onLost }: { onSelesai: () => void; onLost: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [golongan, setGolongan] = useState<'' | 'R2' | 'R4'>('')
  const [sheets, setSheets] = useState<string[]>([])
  const [sheet, setSheet] = useState('')
  const [pratinjau, setPratinjau] = useState<Pratinjau | null>(null)
  const [hasil, setHasil] = useState<Ringkasan | null>(null)
  const [busy, setBusy] = useState<'' | 'periksa' | 'simpan'>('')
  const [error, setError] = useState('')

  function pilihBerkas(f: File | null) {
    setFile(f)
    setPratinjau(null)
    setHasil(null)
    setError('')
    setSheets([])
    setSheet('')
    if (f && f.size > MAKS) setError(ERRORS.file_too_large)
  }
  function kirim(mode: 'pratinjau' | 'simpan', p?: Pratinjau) {
    const q = new URLSearchParams({ mode, golongan })
    if (sheet.trim()) q.set('sheet', sheet.trim())
    if (p) {
      q.set('sidik', p.sidik)
      q.set('harap', p.harap)
    }
    const form = new FormData()
    form.append('file', file!)
    return api<unknown>(`/kendaraan/impor?${q}`, 'POST', form)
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
    if (e instanceof ApiError && ['berkas_berubah', 'pratinjau_kedaluwarsa'].includes(e.code)) setPratinjau(null)
    setError((e as Error).message)
  }
  async function periksa(e: FormEvent) {
    e.preventDefault()
    if (!file || !golongan || busy || file.size > MAKS) return
    setBusy('periksa')
    setError('')
    setPratinjau(null)
    setHasil(null)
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
      const h = (await kirim('simpan', pratinjau)) as Ringkasan & { masterBaru?: { jenis: number } }
      setHasil(h)
      setPratinjau(null)
      const jb = h.masterBaru?.jenis ?? 0
      showToast(
        `Kendaraan diperbarui: ${angka(h.baru)} baru, ${angka(h.berubah)} diperbarui.${jb ? ` ${angka(jb)} jenis baru masuk daftar.` : ''}`,
      )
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
  const bisaSimpan = Boolean(pratinjau) && ditulis > 0 && !busy

  return (
    <div className="sdl-impor">
      <div className="sdl-impor__head">
        <h2>Impor kendaraan (DATA R4)</h2>
        <span className="sdl-sumda__grow" />
        <a className="btn" href={`${SUMDA_BASE}/kendaraan/impor/contoh`} download>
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
              <span>Golongan semua baris</span>
              <select
                value={golongan}
                onChange={(e) => {
                  setGolongan(e.target.value as '' | 'R2' | 'R4')
                  setPratinjau(null)
                  setHasil(null)
                }}
              >
                <option value="">— Pilih —</option>
                <option value="R4">R4 (roda empat)</option>
                <option value="R2">R2 (roda dua)</option>
              </select>
            </label>
            <label>
              <span>Berkas Excel (.xlsx, maks. 5 MB)</span>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(e) => pilihBerkas(e.target.files?.[0] ?? null)}
              />
            </label>
            {sheets.length > 1 ? (
              <label>
                <span>Sheet</span>
                <select
                  value={sheet}
                  onChange={(e) => {
                    setSheet(e.target.value)
                    setPratinjau(null)
                  }}
                >
                  {!sheet && <option value="">— Pilih sheet —</option>}
                  {sheets.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            ) : (
              <label>
                <span>Nama sheet</span>
                <input
                  value={sheet}
                  maxLength={31}
                  placeholder="Sheet1"
                  onChange={(e) => {
                    setSheet(e.target.value)
                    setPratinjau(null)
                  }}
                />
              </label>
            )}
            <button
              type="submit"
              className="btn primary"
              disabled={
                !file || !golongan || Boolean(busy) || (file?.size ?? 0) > MAKS || (sheets.length > 1 && !sheet)
              }
            >
              {busy === 'periksa' ? 'Memeriksa…' : 'Periksa berkas'}
            </button>
          </form>
          <p className="sdl-sumda__rule">
            Format <strong>DATA R4</strong>: judul dua baris (GOLONGAN KENDARAAN, NO. POL., KEADAAN BB/RR/RB, RANJEN),
            tanda <strong>X</strong> untuk keadaan dan jenis BBM. Golongan dipilih sekali untuk seluruh berkas; berkas
            R2 dan R4 diimpor terpisah. Kendaraan dicocokkan lewat <strong>nomor rangka</strong>: yang belum ada dibuat,
            yang sudah ada diperbarui datanya (sel kosong tidak menghapus isi lama).
            <strong>
              {' '}
              Pemegang, subsatker, dan Luar Satker kendaraan yang sudah ada tidak pernah diubah oleh impor
            </strong>{' '}
            — bila berbeda, catat lewat Serah terima.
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
              Pilih golongan dan berkas lalu tekan <em>Periksa berkas</em>.
            </p>
          )}
          {hasil && (
            <p className="sdl-sumda__notice" role="status">
              Tersimpan: <strong className="sdl-sumda__mono">{angka(hasil.baru)}</strong> baru,{' '}
              <strong className="sdl-sumda__mono">{angka(hasil.berubah)}</strong> diperbarui; {angka(hasil.sama)} sama,{' '}
              {angka(hasil.galat)} baris galat dilewati.
            </p>
          )}
          {pratinjau && r && (
            <>
              <dl className="sdl-impor__ringkas" aria-label="Ringkasan pratinjau">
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
                <div className={r.galat ? 'is-attention' : ''}>
                  <dt>Galat</dt>
                  <dd>{angka(r.galat)}</dd>
                </div>
                <div className={r.peringatan ? 'is-attention' : ''}>
                  <dt>Peringatan</dt>
                  <dd>{angka(r.peringatan)}</dd>
                </div>
              </dl>
              <ul className="sdl-impor__catatan">
                <li>
                  Golongan {pratinjau.golongan}, sheet “{pratinjau.sheet}”. Kolom dikenali:{' '}
                  {pratinjau.kolom.dikenali.join(', ') || '—'}.
                </li>
                {pratinjau.kolom.diabaikan.length > 0 && (
                  <li>Kolom diabaikan: {pratinjau.kolom.diabaikan.join(', ')}.</li>
                )}
              </ul>
              {pratinjau.galat.length > 0 && (
                <section aria-labelledby="kendaraan-galat-h">
                  <h4 id="kendaraan-galat-h">
                    Baris galat <small>tidak akan disimpan; perbaiki di Excel lalu impor ulang</small>
                  </h4>
                  <div className="table-scroll sdl-impor__tabel">
                    <table className="data-table sdl-sumda__table">
                      <thead>
                        <tr>
                          <th className="is-num">Baris</th>
                          <th>Nomor rangka</th>
                          <th>Kolom</th>
                          <th>Masalah</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pratinjau.galat.map((g, i) => (
                          <tr key={`${g.baris}-${i}`}>
                            <td className="is-num sdl-sumda__mono">{g.baris}</td>
                            <td className="sdl-sumda__mono">
                              {g.nomorRangka || <span className="sdl-sumda__muted">—</span>}
                            </td>
                            <td>{g.kolom || '—'}</td>
                            <td>{MASALAH[g.kode] ?? g.kode}</td>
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
              {(pratinjau.masterBaru?.jenis.length ?? 0) > 0 && (
                <p className="sdl-sumda__muted" role="note">
                  Jenis baru yang akan ditambahkan ke daftar Master Data ({angka(pratinjau.masterBaru!.jenis.length)}):{' '}
                  {pratinjau.masterBaru!.jenis.join(', ')}
                </p>
              )}
              {pratinjau.peringatan.length > 0 && (
                <details className="sdl-sumda__lipat">
                  <summary>Peringatan ({angka(r.peringatan)}) — baris tetap disimpan</summary>
                  <div className="table-scroll sdl-impor__tabel">
                    <table className="data-table sdl-sumda__table">
                      <thead>
                        <tr>
                          <th className="is-num">Baris</th>
                          <th>Nomor rangka</th>
                          <th>Catatan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pratinjau.peringatan.map((w, i) => (
                          <tr key={`${w.baris}-${i}`}>
                            <td className="is-num sdl-sumda__mono">{w.baris}</td>
                            <td className="sdl-sumda__mono">{w.nomorRangka}</td>
                            <td>{PERINGATAN[w.kode] ?? w.kode}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {pratinjau.peringatanTerpotong && (
                    <p className="sdl-sumda__muted">Hanya 1.000 peringatan pertama yang ditampilkan.</p>
                  )}
                </details>
              )}
              {pratinjau.perubahan.length > 0 && (
                <details className="sdl-sumda__lipat">
                  <summary>
                    Perubahan pada kendaraan yang sudah terdaftar ({angka(r.berubah)}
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
                          <th>Nomor rangka</th>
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
                              <td className="sdl-sumda__mono">{i === 0 ? p.nomorRangka : ''}</td>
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
                Lihat daftar kendaraan
              </button>
              <button type="button" className="btn" onClick={ulang}>
                Impor berkas lain
              </button>
            </div>
          ) : (
            <div className="sdl-impor__aksi">
              <button type="button" className="btn primary" disabled={!bisaSimpan} onClick={() => void simpan()}>
                {busy === 'simpan' ? 'Menyimpan…' : `Simpan ${angka(ditulis)} baris`}
              </button>
              <span className="sdl-sumda__muted">
                {!pratinjau
                  ? 'Tersedia setelah pratinjau.'
                  : ditulis === 0
                    ? 'Tidak ada baris baru atau berubah. Data kendaraan tidak akan diubah.'
                    : `Baris galat (${angka(r!.galat)}) dan baris yang sama dilewati. Semua perubahan disimpan sekaligus, atau tidak sama sekali.`}
              </span>
            </div>
          )}
        </li>
      </ol>
    </div>
  )
}
