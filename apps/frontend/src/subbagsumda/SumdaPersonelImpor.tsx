import { useRef, useState, type FormEvent } from 'react'
import { showToast } from '../umum/UIFeedback'
import { ApiError, SUMDA_BASE, TidakTersedia, makeApi } from './SumdaBersama'
import '../subbagren/Progar.css'
import './SumdaPersonel.css'

type Galat = {
  baris: number
  nrp?: string
  nomorJenis?: 'NRP' | 'NIP'
  kode: string
  kolom?: string
  barisLain?: number[]
  barisLainJumlah?: number
}
type Ringkasan = { baris: number; baru: number; berubah: number; sama: number; galat: number; peringatan?: number }
type Peringatan = { baris: number; nrp?: string; nomorJenis?: 'NRP' | 'NIP'; kode: string; kolom?: string }
type MasterBaru<T> = { jabatan: T; bagian: T; dikpol?: T; dikbang?: T; dikum?: T }
const LABEL_MASTER: [keyof MasterBaru<unknown>, string][] = [
  ['jabatan', 'Jabatan'],
  ['bagian', 'Bagian'],
  ['dikpol', 'Dikpol pertama'],
  ['dikbang', 'Dikbang akhir'],
  ['dikum', 'Dikum'],
]
const PERINGATAN: Record<string, string> = {
  pilihan_tidak_dikenal:
    'Tidak ada di daftar pilihan Master Data; kolom ini dilewati (data lama dibiarkan). Minta Superadmin menambahkan pilihannya bila memang benar.',
  pilihan_tidak_sah: 'Isian "-" atau 1 karakter bukan pilihan; kolom ini dilewati.',
  pilihan_baru_terlalu_banyak:
    'Lebih dari 100 pilihan baru untuk kolom ini dalam satu berkas; kolom ini dilewati. Tambahkan lewat Master Data Superadmin atau impor bertahap.',
}
type Pratinjau = {
  sidik: string
  harap: string
  sheet: string
  sheets: string[]
  kolom: { dikenali: string[]; diabaikan: string[]; opsionalHilang: string[] }
  ringkasan: Ringkasan
  galat: Galat[]
  galatTerpotong: boolean
  peringatan?: Peringatan[]
  peringatanTerpotong?: boolean
  perubahan: {
    baris: number
    nrp: string
    nomorJenis?: 'NRP' | 'NIP'
    kolom: { kolom: string; lama: string; baru: string }[]
  }[]
  masterBaru: MasterBaru<string[]>
}
type Hasil = Ringkasan & { masterBaru: MasterBaru<number> }

const ERRORS: Record<string, string> = {
  access_denied: 'Impor butuh hak tambah dan ubah Master Personel.',
  bukan_xlsx:
    'Berkas tidak bisa dibaca sebagai Excel (.xlsx). Simpan ulang dari Excel sebagai "Excel Workbook" lalu coba lagi.',
  sheet_tidak_ditemukan: 'Sheet "DATA KGB DAN SL" tidak ada di berkas ini. Pilih sheet yang berisi data personel.',
  kolom_wajib_hilang:
    'Baris judul tidak ditemukan. Kolom NAMA, PANGKAT, dan NRP atau NIP harus ada di 10 baris pertama.',
  kolom_ganda: 'Ada judul kolom yang muncul dua kali. Hapus salah satunya lalu coba lagi.',
  terlalu_banyak: 'Berkas berisi lebih dari 5.000 baris. Bagi menjadi beberapa berkas.',
  file_too_large: 'Berkas lebih dari 5 MB.',
  one_file_required: 'Pilih tepat satu berkas.',
  invalid_file_type:
    'Nama berkas harus berakhiran .xlsx dan hanya berisi huruf, angka, spasi, titik, koma, tanda hubung, atau kurung.',
  berkas_berubah: 'Berkas berbeda dari yang dipratinjau. Periksa ulang berkas sebelum menyimpan.',
  pratinjau_kedaluwarsa:
    'Data personel berubah sejak pratinjau (mungkin oleh pengguna lain). Periksa ulang berkas sebelum menyimpan.',
  master_bentrok: 'Daftar jabatan/bagian berubah saat menyimpan. Periksa ulang berkas lalu simpan lagi.',
  invalid_input: 'Permintaan tidak sah. Muat ulang halaman lalu coba lagi.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}
const api = makeApi(ERRORS, 'Impor Master Personel tidak tersedia di server saat ini.')

const MASALAH: Record<string, string> = {
  nrp_ganda: 'NRP muncul lebih dari sekali di berkas (sebagai NRP atau NIP)',
  nip_ganda: 'NIP muncul lebih dari sekali di berkas (sebagai NIP atau NRP)',
  nrp_tidak_sah: 'NRP tidak sah (angka saja, 8–18 digit; tulis sebagai teks di Excel)',
  nip_tidak_sah: 'NIP tidak sah (tepat 18 angka; tulis sebagai teks di Excel)',
  nrp_terarsip: 'NRP milik personel yang sudah diarsipkan',
  nip_terarsip: 'NIP milik personel yang sudah diarsipkan',
  nomor_ganda: 'NRP dan NIP sama-sama terisi; isi salah satu',
  nomor_kosong: 'NRP dan NIP kosong; isi salah satu',
  nomor_beda_kolom: 'Nomor ini tersimpan di kolom lain (NRP/NIP); perbaiki lewat formulir personel',
  nama_tidak_sah: 'Nama kosong atau terlalu pendek/panjang',
  pangkat_tidak_dikenal: 'Pangkat tidak dikenal',
  jenis_tidak_konsisten: 'NRP/NIP tidak cocok dengan jenis pangkat (Polri/PNS)',
  tanggal_tidak_sah: 'Tanggal tidak sah (tahun 1940–2100)',
  nilai_tidak_dikenal: 'Nilai tidak dikenal (lihat sheet Petunjuk)',
  teks_terlalu_panjang: 'Teks terlalu panjang',
  kgb_tidak_sah: 'KGB harus angka MKG 0–40 (mis. 8 atau 8 TAHUN) atau SUDAH MAKSIMAL',
}
const LABEL_KOLOM: Record<string, string> = {
  nama: 'Nama',
  jenis: 'Jenis',
  pangkat: 'Pangkat',
  jabatan: 'Jabatan',
  nivelering: 'Nivelering',
  bagian: 'Bagian',
  tmtPangkatPertama: 'TMT pangkat pertama',
  tanggalPensiun: 'Tanggal pensiun',
  pangkatPertama: 'Pangkat pertama',
  tanda: 'Tanda',
  agama: 'Agama',
  dikpolPertama: 'Dikpol pertama',
  dikbangAkhir: 'Dikbang akhir',
  dikum: 'Dikum',
  kgb: 'KGB',
  tandaKehormatan: 'Tanda kehormatan',
  sl8: 'SL 8',
  sl16: 'SL 16',
  sl24: 'SL 24',
  sl25: 'SL 25',
  sl32: 'SL 32',
  statusPernikahan: 'Status pernikahan',
  tanggalLahir: 'Tanggal lahir',
  tmtPangkatTerakhir: 'TMT pangkat terakhir',
  tmtMds: 'TMT MDS',
  tmtPangkatPerwira: 'TMT pangkat perwira',
  tmtKgb: 'TMT KGB',
  dikumStatus: 'Status dikum',
  dikumAkreditasi: 'Akreditasi',
  dikjur: 'Dikjur',
}
const angka = (n: number) => n.toLocaleString('id-ID')
const MAKS = 5 * 1024 * 1024

function masalahTeks(g: Galat) {
  const dasar = MASALAH[g.kode] ?? g.kode
  if ((g.kode !== 'nrp_ganda' && g.kode !== 'nip_ganda') || !g.barisLain?.length) return dasar
  const sisa = (g.barisLainJumlah ?? g.barisLain.length) - g.barisLain.length
  return `${dasar} (juga baris ${g.barisLain.join(', ')}${sisa > 0 ? `, +${sisa} lagi` : ''})`
}

export default function SumdaPersonelImpor({ onBack, onLost }: { onBack: () => void; onLost: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [sheets, setSheets] = useState<string[]>([])
  const [sheet, setSheet] = useState('')
  const [pratinjau, setPratinjau] = useState<Pratinjau | null>(null)
  const [hasil, setHasil] = useState<Hasil | null>(null)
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
    return api<unknown>(`/personel/impor?${q}`, 'POST', form)
  }
  function gagal(e: unknown) {
    if (e instanceof TidakTersedia) {
      onLost()
      return
    }
    if (e instanceof ApiError && e.code === 'sheet_tidak_ditemukan' && Array.isArray(e.data.sheets))
      setSheets(e.data.sheets as string[])
    if (e instanceof ApiError && ['berkas_berubah', 'pratinjau_kedaluwarsa', 'master_bentrok'].includes(e.code))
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
      const h = (await kirim('simpan', pratinjau)) as Hasil
      setHasil(h)
      setPratinjau(null)
      showToast(`${angka(h.baru + h.berubah)} baris personel tersimpan.`)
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
  const masterBaru = pratinjau ? LABEL_MASTER.reduce((n, [k]) => n + (pratinjau.masterBaru[k]?.length ?? 0), 0) : 0
  const peringatan = pratinjau?.peringatan ?? []

  return (
    <section className="sdl-sumda sdl-impor">
      <div className="sdl-impor__head">
        <button type="button" className="sdl-sumda__link" onClick={onBack}>
          Master Personel
        </button>
        <span aria-hidden="true">/</span>
        <h2>Impor Excel</h2>
        <span className="sdl-sumda__grow" />
        <a className="btn" href={`${SUMDA_BASE}/personel/impor/contoh`} download>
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
            Format sheet <strong>DATA KGB DAN SL</strong>. Kunci pencocokan = NRP atau NIP. Kolom NRP dan NIP terpisah,
            atau satu kolom NRP/NIP (personel PNS disimpan sebagai NIP). Sel kosong tidak menghapus data yang sudah
            tersimpan, dan personel yang tidak ada di berkas tidak diubah. NO, TAHUN DIKPOL, dan LAMA DINAS dihitung
            sistem.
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
              Tersimpan: <strong className="sdl-sumda__mono">{angka(hasil.baru)}</strong> personel baru dan{' '}
              <strong className="sdl-sumda__mono">{angka(hasil.berubah)}</strong> diperbarui; {angka(hasil.sama)} sama,{' '}
              {angka(hasil.galat)} baris galat dilewati.
              {LABEL_MASTER.some(([k]) => (hasil.masterBaru[k] ?? 0) > 0) &&
                ` Pilihan baru: ${LABEL_MASTER.filter(([k]) => (hasil.masterBaru[k] ?? 0) > 0)
                  .map(([k, l]) => `${hasil.masterBaru[k]} ${l.toLowerCase()}`)
                  .join(', ')}.`}
              {(hasil.peringatan ?? 0) > 0 && ` ${angka(hasil.peringatan ?? 0)} isian dilewati (peringatan).`}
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
                {r.peringatan !== undefined && (
                  <div>
                    <dt>Peringatan</dt>
                    <dd>{angka(r.peringatan)}</dd>
                  </div>
                )}
              </dl>
              {(pratinjau.kolom.diabaikan.length > 0 ||
                pratinjau.kolom.opsionalHilang.length > 0 ||
                masterBaru > 0) && (
                <ul className="sdl-impor__catatan">
                  {masterBaru > 0 && (
                    <li>
                      <details className="sdl-impor__master">
                        <summary>
                          Pilihan baru yang akan ditambahkan ke daftar:{' '}
                          {LABEL_MASTER.filter(([k]) => (pratinjau.masterBaru[k]?.length ?? 0) > 0)
                            .map(([k, l]) => `${pratinjau.masterBaru[k]!.length} ${l.toLowerCase()}`)
                            .join(', ')}
                        </summary>
                        {LABEL_MASTER.map(([k, judul]) => [judul, pratinjau.masterBaru[k] ?? []] as const)
                          .filter(([, xs]) => xs.length > 0)
                          .map(([judul, xs]) => (
                            <div key={judul}>
                              <strong>{judul}</strong>
                              <ul>
                                {xs.map((n) => (
                                  <li key={n}>{n}</li>
                                ))}
                              </ul>
                            </div>
                          ))}
                      </details>
                    </li>
                  )}
                  {pratinjau.kolom.diabaikan.length > 0 && (
                    <li>Kolom diabaikan: {pratinjau.kolom.diabaikan.join(', ')}.</li>
                  )}
                  {pratinjau.kolom.opsionalHilang.length > 0 && (
                    <li>
                      Kolom opsional tidak ada di berkas (data lama dibiarkan):{' '}
                      {pratinjau.kolom.opsionalHilang.map((k) => LABEL_KOLOM[k] ?? k).join(', ')}.
                    </li>
                  )}
                </ul>
              )}
              {pratinjau.galat.length > 0 && (
                <section aria-labelledby="impor-galat-h">
                  <h4 id="impor-galat-h">
                    Baris galat <small>tidak akan disimpan; perbaiki di Excel lalu impor ulang</small>
                  </h4>
                  <div className="table-scroll sdl-impor__tabel">
                    <table className="data-table sdl-sumda__table">
                      <thead>
                        <tr>
                          <th className="is-num">Baris</th>
                          <th>Nomor</th>
                          <th>Kolom</th>
                          <th>Masalah</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pratinjau.galat.map((g, i) => (
                          <tr key={`${g.baris}-${i}`}>
                            <td className="is-num sdl-sumda__mono">{g.baris}</td>
                            <td className="sdl-sumda__mono">
                              {g.nrp ? (
                                `${g.nomorJenis ?? 'NRP'} ${g.nrp}`
                              ) : (
                                <span className="sdl-sumda__muted">—</span>
                              )}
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
              {peringatan.length > 0 && (
                <details className="sdl-sumda__lipat">
                  <summary>
                    Peringatan: {angka(r.peringatan ?? peringatan.length)} isian dilewati — barisnya tetap disimpan
                  </summary>
                  <div className="table-scroll sdl-impor__tabel">
                    <table className="data-table sdl-sumda__table">
                      <thead>
                        <tr>
                          <th className="is-num">Baris</th>
                          <th>Nomor</th>
                          <th>Kolom</th>
                          <th>Keterangan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {peringatan.map((w, i) => (
                          <tr key={`${w.baris}-${w.kolom}-${i}`}>
                            <td className="is-num sdl-sumda__mono">{w.baris}</td>
                            <td className="sdl-sumda__mono">
                              {w.nrp ? (
                                `${w.nomorJenis ?? 'NRP'} ${w.nrp}`
                              ) : (
                                <span className="sdl-sumda__muted">—</span>
                              )}
                            </td>
                            <td>{w.kolom || '—'}</td>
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
                    Perubahan pada personel yang sudah ada ({angka(r.berubah)}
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
                          <th>Nomor</th>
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
                              <td className="sdl-sumda__mono">{i === 0 ? `${p.nomorJenis ?? 'NRP'} ${p.nrp}` : ''}</td>
                              <td>{LABEL_KOLOM[k.kolom] ?? k.kolom}</td>
                              <td className="sdl-sumda__muted">{k.lama || '—'}</td>
                              <td>{k.baru || '—'}</td>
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
              <button type="button" className="btn primary" onClick={onBack}>
                Lihat Master Personel
              </button>
              <button type="button" className="btn" onClick={ulang}>
                Impor berkas lain
              </button>
            </div>
          ) : (
            <div className="sdl-impor__aksi">
              <button
                type="button"
                className="btn primary"
                disabled={!pratinjau || ditulis === 0 || Boolean(busy)}
                onClick={() => void simpan()}
              >
                {busy === 'simpan' ? 'Menyimpan…' : pratinjau ? `Simpan ${angka(ditulis)} baris` : 'Simpan'}
              </button>
              <span className="sdl-sumda__muted">
                {pratinjau
                  ? ditulis === 0
                    ? 'Tidak ada baris baru atau berubah.'
                    : `Baris galat (${angka(r!.galat)}) dan baris yang sama dilewati. Personel baru berstatus Aktif; tanggal pensiun dihitung otomatis dari tanggal lahir (+60 tahun), yang tanpa tanggal lahir dilengkapi lewat formulir.`
                  : 'Tersedia setelah pratinjau.'}
              </span>
            </div>
          )}
        </li>
      </ol>
    </section>
  )
}
