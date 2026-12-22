import { useRef, useState, type FormEvent } from 'react'
import { showToast } from '../umum/UIFeedback'
import { ApiError, SUMDA_BASE, TidakTersedia, makeApi } from './SumdaBersama'
import '../subbagren/Progar.css'
import './SumdaPersonel.css'
import './SumdaAnimoUkp.css'

type Galat = {
  baris: number
  nrp?: string
  nomorJenis?: string
  kode: string
  kolom?: string
  barisLain?: number[]
  barisLainJumlah?: number
}
type Ringkasan = { baris: number; baru: number; berubah: number; sama: number; galat: number; peringatan: number }
type Pratinjau = {
  sidik: string
  harap: string
  sheet: string
  sheets: string[]
  kolom: { dikenali: string[]; diabaikan: string[]; opsionalHilang: string[] }
  ringkasan: Ringkasan
  galat: Galat[]
  galatTerpotong: boolean
  peringatan: { baris: number; nrp: string; nomorJenis: string; kode: string; bulan: number }[]
  peringatanTerpotong: boolean
  perubahan: {
    baris: number
    nrp: string
    nomorJenis: string
    kolom: { kolom: string; lama: unknown; baru: unknown }[]
  }[]
}

const ERRORS: Record<string, string> = {
  access_denied: 'Impor RAKAP butuh hak baca dan hak impor KGB.',
  bukan_xlsx:
    'Berkas tidak bisa dibaca sebagai Excel (.xlsx). Simpan ulang dari Excel sebagai "Excel Workbook" lalu coba lagi.',
  sheet_tidak_ditemukan: 'Sheet "2025-2026" tidak ada di berkas ini. Pilih sheet yang berisi register KGB.',
  kolom_wajib_hilang:
    'Baris judul tidak ditemukan. Kolom NAMA, NRP (atau NIP), PANGKAT, GAJI POKOK, GAJI TERBARU, KGB, TMT, dan KGB BERIKUTNYA harus ada di 10 baris pertama.',
  kolom_ganda: 'Ada judul kolom yang muncul dua kali. Hapus salah satunya lalu coba lagi.',
  terlalu_banyak: 'Berkas berisi lebih dari 5.000 baris. Bagi menjadi beberapa berkas.',
  file_too_large: 'Berkas lebih dari 5 MB.',
  one_file_required: 'Pilih tepat satu berkas.',
  invalid_file_type:
    'Nama berkas harus berakhiran .xlsx dan hanya berisi huruf, angka, spasi, titik, koma, tanda hubung, atau kurung.',
  berkas_berubah: 'Berkas berbeda dari yang dipratinjau. Periksa ulang berkas sebelum menyimpan.',
  pratinjau_kedaluwarsa:
    'Register KGB atau Master Personel berubah sejak pratinjau. Periksa ulang berkas sebelum menyimpan.',
  tidak_ada_baris_sah: 'Tidak ada satu pun baris yang sah. Register KGB tidak diubah.',
  invalid_input: 'Permintaan tidak sah. Muat ulang halaman lalu coba lagi.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}
const api = makeApi(ERRORS, 'Impor RAKAP tidak tersedia di server saat ini.')

const MASALAH: Record<string, string> = {
  nrp_tidak_sah: 'NRP tidak sah',
  nip_tidak_sah: 'NIP tidak sah (18 digit)',
  nomor_ganda: 'NRP dan NIP sama-sama diisi tetapi berbeda',
  nomor_kosong: 'NRP/NIP kosong',
  tanggal_tidak_sah: 'Tanggal tidak sah',
  tmt_bukan_tanggal_1: 'TMT bukan tanggal 1',
  mkg_tidak_sah: 'KGB (MKG) bukan angka 0–40',
  gaji_tidak_sah: 'Gaji bukan angka rupiah bulat',
  gaji_turun: 'Gaji terbaru lebih kecil dari gaji pokok',
  pangkat_tidak_dikenal: 'Pangkat/golongan tidak dikenal',
  teks_terlalu_panjang: 'Teks terlalu panjang',
  nama_tidak_sah: 'Nama kosong atau terlalu pendek/panjang',
  nilai_tidak_dikenal: 'Nilai tidak dikenal',
  belum_di_master: 'Belum ada di Master Personel (tambahkan dulu di Master)',
  personel_terarsip: 'Personel sudah diarsipkan di Master',
  jenis_tidak_konsisten: 'Pangkat di berkas tidak cocok dengan jenis personel di Master (Polri/PNS)',
  kgb_ganda: 'Personel dan TMT yang sama muncul lebih dari sekali',
  nomor_ambigu: 'Nomor ini dipakai dua personel di Master (NRP satu orang = NIP orang lain); perbaiki Master dulu',
}
const LABEL_KOLOM: Record<string, string> = {
  pangkatGolongan: 'Pangkat',
  bagian: 'Bagian',
  mkg: 'KGB (MKG)',
  gajiLama: 'Gaji pokok',
  gajiBaru: 'Gaji terbaru',
  kepDari: 'KEP dari',
  kepNomor: 'Nomor KEP',
  kepTanggal: 'Tanggal KEP',
  kepTmt: 'TMT KEP',
  kepMkg: 'Masa kerja golongan',
  berikutnya: 'KGB berikutnya',
  sudahMaksimal: 'Sudah maksimal',
  skGajiNomor: 'No KEP gaji',
  skGajiTanggal: 'Tgl KEP gaji',
  keterangan: 'Ket',
}
const angka = (n: number) => n.toLocaleString('id-ID')
const RUPIAH = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })
function nilai(kolom: string, v: unknown) {
  if (v === null || v === undefined || v === '') return ''
  if ((kolom === 'gajiLama' || kolom === 'gajiBaru') && typeof v === 'number') return RUPIAH.format(v)
  if (typeof v === 'boolean') return v ? 'Ya' : 'Tidak'
  return String(v)
}
const nomor = (x: { nrp?: string; nomorJenis?: string }) =>
  x.nrp ? `${x.nomorJenis === 'NIP' ? 'NIP' : 'NRP'} ${x.nrp}` : ''
const MAKS = 5 * 1024 * 1024

function masalahTeks(g: Galat) {
  const dasar = MASALAH[g.kode] ?? g.kode
  if (g.kode !== 'kgb_ganda' || !g.barisLain?.length) return dasar
  const sisa = (g.barisLainJumlah ?? g.barisLain.length) - g.barisLain.length
  return `${dasar} (juga baris ${g.barisLain.join(', ')}${sisa > 0 ? `, +${sisa} lagi` : ''})`
}

export default function SumdaKgbImpor({ onSelesai, onLost }: { onSelesai: () => void; onLost: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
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
    const q = new URLSearchParams({ mode })
    if (sheet) q.set('sheet', sheet)
    if (p) {
      q.set('sidik', p.sidik)
      q.set('harap', p.harap)
    }
    const form = new FormData()
    form.append('file', file!)
    return api<unknown>(`/kgb/impor?${q}`, 'POST', form)
  }
  function gagal(e: unknown) {
    if (e instanceof TidakTersedia) {
      onLost()
      return
    }
    if (e instanceof ApiError && e.code === 'sheet_tidak_ditemukan' && Array.isArray(e.data.sheets))
      setSheets(e.data.sheets as string[])
    if (e instanceof ApiError && ['berkas_berubah', 'pratinjau_kedaluwarsa', 'tidak_ada_baris_sah'].includes(e.code))
      setPratinjau(null)
    setError((e as Error).message)
  }
  async function periksa(e: FormEvent) {
    e.preventDefault()
    if (!file || busy || file.size > MAKS) return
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
      const h = (await kirim('simpan', pratinjau)) as Ringkasan
      setHasil(h)
      setPratinjau(null)
      showToast(`Register KGB diperbarui: ${angka(h.baru)} baru, ${angka(h.berubah)} diperbarui.`)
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
        <h2>Impor register KGB (RAKAP)</h2>
        <span className="sdl-sumda__grow" />
        <a className="btn" href={`${SUMDA_BASE}/kgb/impor/contoh`} download>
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
            Format register RAKAP, sheet <strong>2025-2026</strong> (sheet lain bisa dipilih). Personel dicocokkan
            dengan Master Personel lewat NRP atau NIP; kunci register = personel + TMT. Baris yang sudah ada diperbarui,
            sel kosong tidak menghapus isi lama, dan tidak ada baris yang dihapus. Master Personel (TMT KGB, MKG){' '}
            <strong>tidak</strong> diubah oleh impor ini.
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
              {(pratinjau.kolom.diabaikan.length > 0 || pratinjau.kolom.opsionalHilang.length > 0) && (
                <ul className="sdl-impor__catatan">
                  {pratinjau.kolom.diabaikan.length > 0 && (
                    <li>Kolom diabaikan: {pratinjau.kolom.diabaikan.join(', ')}.</li>
                  )}
                  {pratinjau.kolom.opsionalHilang.length > 0 && (
                    <li>
                      Kolom opsional tidak ada di berkas:{' '}
                      {pratinjau.kolom.opsionalHilang.map((k) => LABEL_KOLOM[k] ?? k).join(', ')}.
                    </li>
                  )}
                </ul>
              )}
              {pratinjau.galat.length > 0 && (
                <section aria-labelledby="kgb-galat-h">
                  <h4 id="kgb-galat-h">
                    Baris galat{' '}
                    <small>tidak akan disimpan; perbaiki di Excel atau Master Personel lalu impor ulang</small>
                  </h4>
                  <div className="table-scroll sdl-impor__tabel">
                    <table className="data-table sdl-sumda__table">
                      <thead>
                        <tr>
                          <th className="is-num">Baris</th>
                          <th>NRP/NIP</th>
                          <th>Kolom</th>
                          <th>Masalah</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pratinjau.galat.map((g, i) => (
                          <tr key={`${g.baris}-${i}`}>
                            <td className="is-num sdl-sumda__mono">{g.baris}</td>
                            <td className="sdl-sumda__mono">
                              {nomor(g) || <span className="sdl-sumda__muted">—</span>}
                            </td>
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
              {pratinjau.peringatan.length > 0 && (
                <details className="sdl-sumda__lipat">
                  <summary>
                    Peringatan: KGB berikutnya bukan TMT + 24 bulan ({angka(r.peringatan)}) — tetap disimpan
                  </summary>
                  <div className="table-scroll sdl-impor__tabel">
                    <table className="data-table sdl-sumda__table">
                      <thead>
                        <tr>
                          <th className="is-num">Baris</th>
                          <th>NRP/NIP</th>
                          <th className="is-num">Selisih</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pratinjau.peringatan.map((w, i) => (
                          <tr key={`${w.baris}-${i}`}>
                            <td className="is-num sdl-sumda__mono">{w.baris}</td>
                            <td className="sdl-sumda__mono">{nomor(w)}</td>
                            <td className="is-num sdl-sumda__mono">{angka(w.bulan)} bulan</td>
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
                    Perubahan pada KGB yang sudah ada di register ({angka(r.berubah)}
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
                          <th>NRP/NIP</th>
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
                              <td className="sdl-sumda__mono">{i === 0 ? nomor(p) : ''}</td>
                              <td>{LABEL_KOLOM[k.kolom] ?? k.kolom}</td>
                              <td className="sdl-sumda__muted">{nilai(k.kolom, k.lama) || '—'}</td>
                              <td>{nilai(k.kolom, k.baru) || '—'}</td>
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
                Lihat register KGB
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
                    ? 'Tidak ada baris baru atau berubah. Register KGB tidak akan diubah.'
                    : `Baris galat (${angka(r!.galat)}) dan baris yang sama dilewati. Semua perubahan disimpan sekaligus, atau tidak sama sekali.`}
              </span>
            </div>
          )}
        </li>
      </ol>
    </div>
  )
}
