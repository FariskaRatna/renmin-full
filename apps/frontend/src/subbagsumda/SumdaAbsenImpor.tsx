import { useRef, useState, type FormEvent } from 'react'
import { showToast } from '../umum/UIFeedback'
import { ApiError, TidakTersedia, makeApi } from './SumdaBersama'
import '../subbagren/Progar.css'
import './SumdaPersonel.css'
import './SumdaAnimoUkp.css'
import './SumdaAbsen.css'

type Ringkasan = {
  baris: number
  slot: number
  terisi: number
  lowong: number
  bagianBaru: number
  bagianBerubah: number
  formasiBaru: number
  formasiBerubah: number
  formasiSama: number
  personelBerubah: number
  personelSama: number
  selisih: number
  peringatan: number
  galat: number
  kmBaris?: number
  kmBaru?: number
  kmSudahAda?: number
  kmSudahAdaBeda?: number
  kmDihapus?: number
  kmDilewati?: number
  kmGandaDiBerkas?: number
  sprinBaru?: number
  sprinSudahAda?: number
  sprinSudahAdaBeda?: number
  sprinDihapus?: number
  sprinDilewati?: number
}
type Catatan = { sheet?: string; baris?: number; kode: string; kolom?: string; nomor?: string }
type Pratinjau = {
  sidik: string
  harap: string
  sheets: { dibaca: string[]; diabaikan: string[]; keluarMasuk?: string | null }
  kolom: { dikenali: string[]; diabaikan: string[] }
  ringkasan: Ringkasan
  keluarMasuk?: { perJenis: Record<string, number>; perBulan: { bulan: string; jumlah: number }[] }
  bagian: {
    nama: string
    namaSingkat: string
    urutan: number
    dsp: number
    jabatan: number
    status: 'baru' | 'berubah' | 'sama'
    cocokMaster: number
  }[]
  bagianTidakAdaDiBerkas: string[]
  formasiTidakAdaDiBerkas: { bagian: string; jabatan: string; dsp: number }[]
  perubahanMaster: { sheet: string; baris: number; nomor: string; kolom: string[] }[]
  selisih: { sheet: string; baris: number; nomor: string; kolom: string; berkas: string; master: string }[]
  selisihTerpotong: boolean
  galat: Catatan[]
  galatTerpotong: boolean
  peringatan: Catatan[]
  peringatanTerpotong: boolean
}

const ERRORS: Record<string, string> = {
  access_denied: 'Impor Absen butuh hak baca dan kelola Absen; menyimpan juga butuh hak ubah Master Personel.',
  bukan_xlsx:
    'Berkas tidak bisa dibaca sebagai Excel (.xlsx). Simpan ulang dari Excel sebagai "Excel Workbook" lalu coba lagi.',
  sheet_nominatif_tidak_ada:
    'Tidak ada sheet nominatif di berkas ini. Baris judul harus memuat kolom JABATAN dan BAGIAN.',
  sheet_tidak_ditemukan: 'Sheet itu tidak ada di berkas ini.',
  kolom_terlalu_banyak: 'Baris judul berisi terlalu banyak kolom (maks. 64).',
  terlalu_banyak:
    'Berkas terlalu besar isinya (maks. 10.000 baris, 100 sheet, 200 bagian, 5.000 jabatan). Bagi menjadi beberapa berkas.',
  file_too_large: 'Berkas lebih dari 10 MB.',
  one_file_required: 'Pilih tepat satu berkas.',
  invalid_body: 'Unggahan tidak dapat diproses. Muat ulang halaman lalu coba lagi.',
  invalid_file_type:
    'Nama berkas harus berakhiran .xlsx dan hanya berisi huruf, angka, spasi, titik, koma, tanda hubung, atau kurung.',
  berkas_berubah: 'Berkas berbeda dari yang dipratinjau. Periksa ulang berkas sebelum menyimpan.',
  pratinjau_kedaluwarsa:
    'Formasi atau Master Personel berubah sejak pratinjau. Periksa ulang berkas sebelum menyimpan.',
  batas_formasi:
    'Setelah digabung dengan formasi tersimpan, jumlahnya melebihi batas (200 bagian, 5.000 jabatan, atau 20.000 slot DSP). Tidak ada yang disimpan.',
  impor_bergalat: 'Berkas masih punya baris galat. Perbaiki di Excel lalu periksa ulang.',
  invalid_input: 'Permintaan tidak sah. Muat ulang halaman lalu coba lagi.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}
const api = makeApi(ERRORS, 'Impor Absen tidak tersedia di server saat ini.')

const GALAT: Record<string, string> = {
  bagian_kosong: 'Kolom BAGIAN kosong dan tidak bisa diturunkan dari baris di atasnya',
  bagian_tidak_sah: 'Nama bagian kurang dari 2 huruf',
  jabatan_kosong: 'Kolom JABATAN kosong',
  teks_tidak_sah: 'Teks berisi karakter yang tidak sah',
  teks_terlalu_panjang: 'Teks terlalu panjang',
  dsp_terlalu_besar: 'Jabatan ini punya lebih dari 999 slot',
}
const PERINGATAN: Record<string, string> = {
  bagian_diisi: 'BAGIAN kosong, diisi dari baris di atasnya',
  gabungan_diabaikan: 'Sheet Gabungan diabaikan karena ada sheet per bagian',
  nivelering_beda: 'Nivelering satu jabatan berbeda antarbaris; yang pertama dipakai',
  urutan_bagian_beda: 'URUTAN BAGIAN berbeda antarbaris; yang pertama dipakai',
  urutan_bagian_tidak_sah: 'URUTAN BAGIAN bukan angka 0–9999; diabaikan',
  nama_singkat_dipakai: 'Nama sheet sudah dipakai bagian lain; nama singkat tidak diisi',
  nama_singkat_alias: 'Nama sheet sama dengan alias bagian lain; nama singkat tidak diisi',
  nama_bagian_alias:
    'Nama bagian sama dengan alias bagian lain; bagian tetap dibuat, periksa alias di Formasi agar pinjam jabatan terbaca',
  bagian_tanpa_personel_master: 'Tidak ada personel Aktif di Master dengan bagian bernama sama',
  keadaan_tidak_dikenal: 'Isi kolom KEADAAN tidak dikenal; dianggap kosong',
  nomor_tidak_sah: 'NRP/NIP bukan angka yang sah; status dan jabatan lama baris ini tidak disimpan',
  nomor_kosong: 'Nama terisi tetapi NRP/NIP kosong; status dan jabatan lama baris ini tidak disimpan',
  isian_master_tidak_sah: 'STATUS atau JABATAN LAMA berisi karakter tidak sah atau terlalu panjang; dilewati',
  nomor_tidak_dikenal: 'NRP/NIP tidak ada di Master atau personel tidak Aktif; status dan jabatan lama tidak disimpan',
  nomor_ambigu: 'NRP/NIP cocok lebih dari satu personel; dilewati',
  nomor_ganda_beda_isi: 'NRP/NIP muncul lebih dari sekali dengan STATUS/JABATAN LAMA berbeda; dilewati',
  km_kolom_tidak_dikenali: 'Sheet KELUAR-MASUK tidak memuat kolom NAMA, STATUS, dan TMT; sheet dilewati',
  km_jenis_tidak_dikenal: 'Keluar-Masuk: STATUS bukan MASUK/KELUAR/PENSIUN/MENINGGAL/PTDH; baris dilewati',
  km_tmt_tidak_sah: 'Keluar-Masuk: TMT bukan tanggal yang sah; baris dilewati',
  km_teks_tidak_sah: 'Keluar-Masuk: teks berisi karakter tidak sah atau terlalu panjang; baris dilewati',
  km_nomor_tidak_sah: 'Keluar-Masuk: NRP/NIP tidak sah; baris dilewati',
  km_identitas_kosong: 'Keluar-Masuk: nama dan NRP/NIP kosong; baris dilewati',
  kejadian_ganda_di_berkas: 'Keluar-Masuk: kejadian sama muncul lebih dari sekali di berkas; dicatat sekali',
  kejadian_ganda_beda_isi:
    'Keluar-Masuk: kejadian sama muncul lagi dengan jabatan/keterangan berbeda; yang pertama dipakai',
  kejadian_sudah_ada_beda: 'Keluar-Masuk: kejadian sudah ada di register dengan isi berbeda; register tidak ditimpa',
  sprin_nomor_tidak_dikenal: 'Sprin: NRP/NIP tidak ada di Master atau personel tidak Aktif; Sprin tidak disimpan',
  sprin_teks_tidak_sah: 'Sprin: no. Sprin berisi karakter tidak sah atau terlalu panjang; dilewati',
  sprin_tanggal_tidak_sah: 'Sprin: TMT mulai/berakhir bukan tanggal yang sah; dilewati',
  sprin_tidak_lengkap: 'Sprin: hanya TMT berakhir yang terisi (tanpa nomor dan TMT mulai); dilewati',
  sprin_tanpa_nomor: 'Sprin: no. Sprin kosong; disimpan dengan TMT saja',
  sprin_tanggal_terbalik: 'Sprin: TMT berakhir sebelum TMT mulai; disimpan dengan tanda "periksa"',
  sprin_sudah_ada_beda: 'Sprin: sudah ada di riwayat dengan tanggal berbeda; riwayat tidak ditimpa',
  sprin_batas: 'Sprin: riwayat personel sudah 50; dilewati',
}
const LABEL_KOLOM: Record<string, string> = { statusPenugasan: 'Status', jabatanLama: 'Jabatan lama' }
const STATUS_BAGIAN = { baru: 'Baru', berubah: 'Berubah', sama: 'Sama' }
const angka = (n: number) => n.toLocaleString('id-ID')
const MAKS = 10 * 1024 * 1024

function TabelCatatan({
  judul,
  items,
  peta,
  terpotong,
  total,
}: {
  judul: string
  items: Catatan[]
  peta: Record<string, string>
  terpotong: boolean
  total: number
}) {
  return (
    <div className="table-scroll sdl-impor__tabel">
      <table className="data-table sdl-sumda__table">
        <caption className="sdl-sumda__sr">{judul}</caption>
        <thead>
          <tr>
            <th scope="col">Sheet</th>
            <th scope="col" className="is-num">
              Baris
            </th>
            <th scope="col">Kolom</th>
            <th scope="col">Catatan</th>
          </tr>
        </thead>
        <tbody>
          {items.map((g, i) => (
            <tr key={`${g.sheet}-${g.baris}-${g.kode}-${i}`}>
              <td>{g.sheet || '—'}</td>
              <td className="is-num sdl-sumda__mono">{g.baris ?? '—'}</td>
              <td>
                {g.kolom || '—'}
                {g.nomor && <small className="sdl-sumda__mono"> {g.nomor}</small>}
              </td>
              <td>{peta[g.kode] ?? g.kode}</td>
            </tr>
          ))}
        </tbody>
        {terpotong && (
          <tfoot>
            <tr>
              <td colSpan={4} className="sdl-sumda__muted">
                Hanya 1.000 pertama yang ditampilkan dari {angka(total)}.
              </td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}

export default function SumdaAbsenImpor({
  bisaSimpan,
  onSelesai,
  onLost,
}: {
  bisaSimpan: boolean
  onSelesai: () => void
  onLost: () => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [pratinjau, setPratinjau] = useState<Pratinjau | null>(null)
  const [hasil, setHasil] = useState<Ringkasan | null>(null)
  const [busy, setBusy] = useState<'' | 'periksa' | 'simpan'>('')
  const [error, setError] = useState('')

  function pilihBerkas(f: File | null) {
    setFile(f)
    setPratinjau(null)
    setHasil(null)
    setError('')
    if (f && f.size > MAKS) setError(ERRORS.file_too_large)
  }
  function kirim(mode: 'pratinjau' | 'simpan', p?: Pratinjau) {
    const q = new URLSearchParams({ mode })
    if (p) {
      q.set('sidik', p.sidik)
      q.set('harap', p.harap)
    }
    const form = new FormData()
    form.append('file', file!)
    return api<unknown>(`/absen/impor?${q}`, 'POST', form)
  }
  function gagal(e: unknown) {
    if (e instanceof TidakTersedia) {
      onLost()
      return
    }
    if (e instanceof ApiError && ['berkas_berubah', 'pratinjau_kedaluwarsa', 'impor_bergalat'].includes(e.code))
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
      setPratinjau((await kirim('pratinjau')) as Pratinjau)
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
      const h = ((await kirim('simpan', pratinjau)) as { ringkasan: Ringkasan }).ringkasan
      setHasil(h)
      setPratinjau(null)
      showToast(
        `Formasi diperbarui: ${angka(h.bagianBaru)} bagian baru, ${angka(h.formasiBaru)} jabatan baru; ${angka(h.personelBerubah)} personel diperbarui; ${angka(h.kmBaru ?? 0)} kejadian Keluar-Masuk dan ${angka(h.sprinBaru ?? 0)} Sprin baru.`,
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
  const ditulis = r
    ? r.bagianBaru +
      r.bagianBerubah +
      r.formasiBaru +
      r.formasiBerubah +
      r.personelBerubah +
      (r.kmBaru ?? 0) +
      (r.sprinBaru ?? 0)
    : 0
  const siapSimpan = Boolean(pratinjau) && r!.galat === 0 && ditulis > 0 && bisaSimpan && !busy

  return (
    <div className="sdl-impor">
      <div className="sdl-impor__head">
        <h2>Impor absen bulanan (Excel)</h2>
      </div>
      <ol className="sdl-impor__steps">
        <li className="panel">
          <h3>
            <span className="sdl-impor__no">1</span> Berkas
          </h3>
          <form className="sdl-impor__berkas" onSubmit={(e) => void periksa(e)}>
            <label>
              <span>Berkas Excel (.xlsx, maks. 10 MB)</span>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(e) => pilihBerkas(e.target.files?.[0] ?? null)}
              />
            </label>
            <button type="submit" className="btn primary" disabled={!file || Boolean(busy) || (file?.size ?? 0) > MAKS}>
              {busy === 'periksa' ? 'Memeriksa…' : 'Periksa berkas'}
            </button>
          </form>
          <p className="sdl-sumda__rule">
            Berkas absen bulanan dengan sheet per bagian (judul NAMA, PANGKAT, NRP, JABATAN, NIVELERING, BAGIAN, …,
            STATUS, URUTAN BAGIAN, JABATAN LAMA), atau berkas yang hanya berisi sheet <strong>Gabungan</strong>. Sheet
            REKAP diabaikan; sheet
            <strong> KELUAR-MASUK</strong> masuk ke register Keluar-Masuk, dan kolom NO SURAT / TMT MULAI / TMT BERAKHIR
            masuk ke riwayat Sprin (kejadian dan Sprin yang sudah ada tidak ditimpa). Impor membangun{' '}
            <strong>formasi</strong> (bagian, jabatan, DSP = jumlah baris per jabatan, termasuk yang kosong) dan mengisi
            <strong> Status</strong> serta <strong>Jabatan lama</strong> di Master Personel lewat NRP/NIP. Sel kosong
            tidak menghapus isi lama. Nama, pangkat, jabatan, dan bagian di Master <strong>tidak pernah diubah</strong>;
            bila berbeda, ditampilkan sebagai selisih. Bagian atau jabatan yang tidak ada di berkas tidak dihapus.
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
              Tersimpan: {angka(hasil.bagianBaru)} bagian baru, {angka(hasil.bagianBerubah)} bagian diperbarui,{' '}
              {angka(hasil.formasiBaru)} jabatan baru, {angka(hasil.formasiBerubah)} jabatan diperbarui,{' '}
              {angka(hasil.personelBerubah)} personel diperbarui (Status/Jabatan lama), {angka(hasil.kmBaru ?? 0)}{' '}
              kejadian Keluar-Masuk baru, {angka(hasil.sprinBaru ?? 0)} Sprin baru.
            </p>
          )}
          {pratinjau && r && (
            <>
              <dl className="sdl-impor__ringkas" aria-label="Ringkasan pratinjau">
                <div>
                  <dt>Slot</dt>
                  <dd>{angka(r.slot)}</dd>
                </div>
                <div>
                  <dt>Terisi</dt>
                  <dd>{angka(r.terisi)}</dd>
                </div>
                <div>
                  <dt>Lowong</dt>
                  <dd>{angka(r.lowong)}</dd>
                </div>
                <div>
                  <dt>Bagian baru / berubah</dt>
                  <dd>
                    {angka(r.bagianBaru)} / {angka(r.bagianBerubah)}
                  </dd>
                </div>
                <div>
                  <dt>Jabatan baru / berubah</dt>
                  <dd>
                    {angka(r.formasiBaru)} / {angka(r.formasiBerubah)}
                  </dd>
                </div>
                <div>
                  <dt>Personel diperbarui</dt>
                  <dd>{angka(r.personelBerubah)}</dd>
                </div>
                <div>
                  <dt>Keluar-Masuk baru / sudah ada</dt>
                  <dd>
                    {angka(r.kmBaru ?? 0)} / {angka(r.kmSudahAda ?? 0)}
                  </dd>
                </div>
                <div>
                  <dt>Sprin baru / sudah ada</dt>
                  <dd>
                    {angka(r.sprinBaru ?? 0)} / {angka(r.sprinSudahAda ?? 0)}
                  </dd>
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
                  Sheet dibaca ({angka(pratinjau.sheets.dibaca.length)}): {pratinjau.sheets.dibaca.join(', ')}.
                </li>
                {pratinjau.sheets.diabaikan.length > 0 && (
                  <li>Sheet bukan nominatif: {pratinjau.sheets.diabaikan.join(', ')}.</li>
                )}
                {pratinjau.sheets.keluarMasuk && (
                  <li>
                    Sheet {pratinjau.sheets.keluarMasuk}: {angka(r.kmBaris ?? 0)} baris → {angka(r.kmBaru ?? 0)}{' '}
                    kejadian baru, {angka(r.kmSudahAda ?? 0)} sudah ada di register, {angka(r.kmGandaDiBerkas ?? 0)}{' '}
                    kembar di berkas, {angka(r.kmDihapus ?? 0)} pernah dihapus (tidak dimunculkan lagi),{' '}
                    {angka(r.kmDilewati ?? 0)} dilewati.
                  </li>
                )}
                {(r.sprinBaru ?? 0) + (r.sprinSudahAda ?? 0) + (r.sprinDilewati ?? 0) > 0 && (
                  <li>
                    Sprin dari kolom NO SURAT: {angka(r.sprinBaru ?? 0)} baru, {angka(r.sprinSudahAda ?? 0)} sudah ada,{' '}
                    {angka(r.sprinDilewati ?? 0)} dilewati.
                  </li>
                )}
                {pratinjau.kolom.diabaikan.length > 0 && (
                  <li>Kolom diabaikan: {pratinjau.kolom.diabaikan.join(', ')}.</li>
                )}
                {pratinjau.bagianTidakAdaDiBerkas.length > 0 && (
                  <li>
                    Bagian di formasi yang tidak ada di berkas (tetap disimpan):{' '}
                    {pratinjau.bagianTidakAdaDiBerkas.join(', ')}.
                  </li>
                )}
              </ul>
              {pratinjau.galat.length > 0 && (
                <section aria-labelledby="absen-galat-h">
                  <h4 id="absen-galat-h">
                    Baris galat <small>berkas tidak bisa disimpan sebelum diperbaiki di Excel</small>
                  </h4>
                  <TabelCatatan
                    judul="Baris galat"
                    items={pratinjau.galat}
                    peta={GALAT}
                    terpotong={pratinjau.galatTerpotong}
                    total={r.galat}
                  />
                </section>
              )}
              <details className="sdl-sumda__lipat">
                <summary>Bagian di berkas ({angka(pratinjau.bagian.length)})</summary>
                <div className="table-scroll sdl-impor__tabel">
                  <table className="data-table sdl-sumda__table">
                    <thead>
                      <tr>
                        <th scope="col" className="is-num">
                          Urutan
                        </th>
                        <th scope="col">Bagian</th>
                        <th scope="col" className="is-num">
                          Jabatan
                        </th>
                        <th scope="col" className="is-num">
                          DSP
                        </th>
                        <th scope="col" className="is-num">
                          Personel Master
                        </th>
                        <th scope="col">Formasi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pratinjau.bagian.map((b) => (
                        <tr key={b.nama}>
                          <td className="is-num sdl-sumda__mono">{b.urutan || '—'}</td>
                          <td>
                            {b.nama}
                            {b.namaSingkat && b.namaSingkat !== b.nama && (
                              <small className="sdl-sumda__muted"> · sheet {b.namaSingkat}</small>
                            )}
                          </td>
                          <td className="is-num sdl-sumda__mono">{angka(b.jabatan)}</td>
                          <td className="is-num sdl-sumda__mono">{angka(b.dsp)}</td>
                          <td className={`is-num sdl-sumda__mono${b.cocokMaster === 0 ? ' sdl-sumda__galat' : ''}`}>
                            {angka(b.cocokMaster)}
                          </td>
                          <td>{STATUS_BAGIAN[b.status]}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
              {pratinjau.formasiTidakAdaDiBerkas.length > 0 && (
                <details className="sdl-sumda__lipat">
                  <summary>
                    Jabatan di formasi yang tidak ada di berkas ({angka(pratinjau.formasiTidakAdaDiBerkas.length)}) —
                    tetap disimpan
                  </summary>
                  <ul className="sdl-impor__catatan">
                    {pratinjau.formasiTidakAdaDiBerkas.map((f) => (
                      <li key={`${f.bagian}-${f.jabatan}`}>
                        {f.bagian}: {f.jabatan} (DSP {f.dsp})
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {pratinjau.perubahanMaster.length > 0 && (
                <details className="sdl-sumda__lipat">
                  <summary>
                    Personel yang Status/Jabatan lamanya akan diisi ({angka(r.personelBerubah)}
                    {r.personelBerubah > pratinjau.perubahanMaster.length
                      ? `, ${pratinjau.perubahanMaster.length} pertama ditampilkan`
                      : ''}
                    )
                  </summary>
                  <ul className="sdl-impor__catatan">
                    {pratinjau.perubahanMaster.map((p) => (
                      <li key={`${p.sheet}-${p.baris}`}>
                        <span className="sdl-sumda__mono">{p.nomor}</span> ({p.sheet} baris {p.baris}):{' '}
                        {p.kolom.map((k) => LABEL_KOLOM[k] ?? k).join(', ')}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {pratinjau.selisih.length > 0 && (
                <details className="sdl-sumda__lipat">
                  <summary>
                    Selisih berkas ↔ Master ({angka(r.selisih)}) — tidak diubah; perbaiki di Master Personel bila perlu
                  </summary>
                  <div className="table-scroll sdl-impor__tabel">
                    <table className="data-table sdl-sumda__table">
                      <thead>
                        <tr>
                          <th scope="col">NRP/NIP</th>
                          <th scope="col">Sheet · baris</th>
                          <th scope="col">Kolom</th>
                          <th scope="col">Di berkas</th>
                          <th scope="col">Di Master</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pratinjau.selisih.map((x, i) => (
                          <tr key={`${x.sheet}-${x.baris}-${x.kolom}-${i}`}>
                            <td className="sdl-sumda__mono">{x.nomor}</td>
                            <td>
                              {x.sheet} · <span className="sdl-sumda__mono">{x.baris}</span>
                            </td>
                            <td>{x.kolom}</td>
                            <td>{x.berkas || '—'}</td>
                            <td className="sdl-sumda__muted">{x.master || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                      {pratinjau.selisihTerpotong && (
                        <tfoot>
                          <tr>
                            <td colSpan={5} className="sdl-sumda__muted">
                              Hanya 1.000 pertama yang ditampilkan.
                            </td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </details>
              )}
              {pratinjau.peringatan.length > 0 && (
                <details className="sdl-sumda__lipat">
                  <summary>Peringatan ({angka(r.peringatan)}) — tidak menghalangi simpan</summary>
                  <TabelCatatan
                    judul="Peringatan"
                    items={pratinjau.peringatan}
                    peta={PERINGATAN}
                    terpotong={pratinjau.peringatanTerpotong}
                    total={r.peringatan}
                  />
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
                Lihat nominatif
              </button>
              <button type="button" className="btn" onClick={ulang}>
                Impor berkas lain
              </button>
            </div>
          ) : (
            <div className="sdl-impor__aksi">
              <button type="button" className="btn primary" disabled={!siapSimpan} onClick={() => void simpan()}>
                {busy === 'simpan' ? 'Menyimpan…' : 'Simpan'}
              </button>
              <span className="sdl-sumda__muted">
                {!bisaSimpan
                  ? 'Akun ini bisa memeriksa berkas, tetapi menyimpan juga butuh hak ubah Master Personel.'
                  : !pratinjau
                    ? 'Tersedia setelah pratinjau.'
                    : r!.galat > 0
                      ? 'Perbaiki baris galat di Excel lalu periksa ulang.'
                      : ditulis === 0
                        ? 'Tidak ada yang berubah. Formasi, Master, Keluar-Masuk, dan Sprin tidak akan diubah.'
                        : 'Semua perubahan disimpan sekaligus, atau tidak sama sekali.'}
              </span>
            </div>
          )}
        </li>
      </ol>
    </div>
  )
}
