import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { LampiranPreviewR5F15 } from './LampiranPreviewR5F15'
import { ApiError, MAKS_PDF, SUMDA_BASE, Shade, makeApi, tgl, waktu } from './SumdaBersama'
import { hariIniWib } from './SumdaCutiR5H30'
import { confirmDialog, showToast } from './UIFeedback'
import './SumdaR5H51.css'

export type Dok = { id: string; versi: (Versi & { tipe?: string })[] }
export type Versi = {
  id: string
  versi: number
  filename: string
  size: number
  uploadedAt: string
  uploadedByName: string
}
export type Sph = { id: string; penyedia: string; nomor: string; tanggal: string; nilai: string; versi: Versi[] }
type Butir = 'sph' | 'spektek' | 'hps' | 'durasi'
export type Persiapan = {
  minSph: number
  sph: Sph[]
  spektek: { versi: Versi[]; dokumen: Dok[] }
  hps: { nilai: string | null; versi: Versi[]; dokumen: Dok[] }
  durasi: { mulai: string; selesai: string } | null
  lengkap: Record<Butir, boolean>
  jumlahLengkap: number
  jumlahButir: number
  bisaSelesai: boolean
}
type JenisPemilihan = 'kualif' | 'tawar'
export type DokumenPemilihan = { id: string; jenis: JenisPemilihan; keterangan: string; versi: Versi[] }
export type Pemilihan = {
  dokumen: DokumenPemilihan[]
  lengkap: Record<JenisPemilihan, boolean>
  jumlahLengkap: number
  jumlahButir: number
  bisaSelesai: boolean
}
export type Termin = { ke: number; persen: string; tanggal: string | null; jumlah: string | null }
export type Adendum = {
  id: string
  ke: number
  nomor: string
  tanggal: string
  uraian: string
  nilai: string | null
  versi: Versi[]
}
export type Kontrak = {
  nomor: string
  tanggal: string | null
  nilai: string | null
  dokumen: Versi[]
  daftarDokumen: Dok[]
  nilaiBerlaku: string | null
  sisaPagu: string | null
  termin: Termin[]
  totalPersen: string
  adendum: Adendum[]
  lengkap: { dokumen: boolean; tanggal: boolean; nilai: boolean; termin: boolean }
  jumlahLengkap: number
  jumlahButir: number
  bisaSelesai: boolean
}
export type VersiPel = Versi & { tipe: string }
export type DokPel = { id: string; versi: VersiPel[] }
export type Rapat = {
  id: string
  jenis: 'kickoff' | 'pengendalian'
  ke: number
  tanggal: string
  uraian: string
  paparan: DokPel[]
  dokumentasi: DokPel[]
  lengkap: boolean
}
export type Pelaksanaan = {
  kickoff: Rapat | null
  pengendalian: Rapat[]
  termin: (Termin & { bast: VersiPel[]; bastDokumen: DokPel[] })[]
  bastAda: number
  lengkap: { kickoff: boolean; pengendalian: boolean; bast: boolean }
  jumlahLengkap: number
  jumlahButir: number
  bisaSelesai: boolean
}
export type SerahTerima = {
  bast: VersiPel[]
  dokumen: DokPel[]
  dokumenLama: boolean
  lengkap: boolean
  tanggal: string | null
  bisaSelesai: boolean
}
export type TahapSelesai = { tahap: number; selesai: boolean; pada: string | null; oleh: string; dataLama: boolean }
type PaketMini = {
  id: string
  nomor: string
  tahap: number
  status: string
  version: number
  fisik: number
  tanggalSerahTerima: string
}

const TAHAP = ['Persiapan', 'Pemilihan / Proses', 'Kontrak / Pesanan', 'Pelaksanaan', 'Serah Terima']
const TAHAP_PENDEK = ['Persiapan', 'Pemilihan', 'Kontrak', 'Pelaksanaan', 'Serah terima']
const KURANG: Record<string, string> = {
  sph: 'SPH (minimal 3 ber-PDF)',
  spektek: 'spesifikasi teknis',
  hps: 'HPS (nilai dan PDF)',
  durasi: 'durasi pengadaan',
  kualif: 'dokumen kualifikasi',
  tawar: 'dokumen penawaran',
  dokumen: 'dokumen kontrak',
  tanggal: 'tanggal kontrak',
  nilai: 'nilai kontrak',
  termin: 'termin pembayaran (total 100%, semua bertanggal)',
  kickoff: 'kick off meeting (paparan dan dokumentasi)',
  pengendalian: 'rapat pengendalian kontrak (minimal satu, dengan paparan dan dokumentasi)',
  bast: 'BAST untuk semua termin',
}

const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  version_conflict: 'Data sudah diubah orang lain. Muat ulang halaman, periksa, lalu ulangi.',
  status_tidak_sesuai: 'Tindakan ini tidak berlaku untuk status paket sekarang.',
  persiapan_belum_lengkap: 'Persiapan belum lengkap.',
  pemilihan_belum_lengkap: 'Pemilihan belum lengkap.',
  pemilihan_terkunci:
    'Pemilihan sudah ditandai selesai: minimal satu dokumen kualifikasi dan satu dokumen penawaran harus tetap ada.',
  kontrak_belum_lengkap: 'Kontrak belum lengkap.',
  kontrak_terkunci: 'Kontrak sudah ditandai selesai: dokumen, tanggal, nilai, dan termin 100% harus tetap terisi.',
  termin_lebih_100: 'Total persen termin melebihi 100%.',
  termin_ber_bast: 'Termin yang sudah punya BAST di tahap Pelaksanaan tidak bisa dihilangkan. Hapus BAST-nya dulu.',
  pelaksanaan_belum_lengkap: 'Pelaksanaan belum lengkap.',
  serah_terima_belum_lengkap: 'Unggah BAST serah terima dulu.',
  pelaksanaan_terkunci:
    'Pelaksanaan sudah ditandai selesai: kick off, minimal satu rapat pengendalian, dan BAST semua termin harus tetap ada.',
  kickoff_sudah_ada: 'Kick off meeting sudah dicatat. Ubah yang ada saja.',
  batas_rapat: 'Batas 24 rapat pengendalian per paket tercapai.',
  batas_adendum: 'Batas 20 addendum per paket tercapai.',
  tahap_belum_dimulai: 'Tahap ini dimulai setelah tahap sebelumnya ditandai selesai.',
  persiapan_terkunci:
    'Persiapan sudah ditandai selesai: isiannya harus tetap lengkap (minimal 3 SPH ber-PDF, spesifikasi teknis, PDF HPS).',
  tahap_tidak_sesuai: 'Tahap ini bukan tahap aktif. Muat ulang halaman.',
  durasi_terbalik: 'Tanggal selesai tidak boleh sebelum tanggal mulai.',
  batas_sph: 'Batas 50 SPH per paket tercapai.',
  batas_berkas: 'Batas 200 berkas per paket tercapai.',
  file_too_large: 'Berkas lebih dari 5 MB.',
  one_file_required: 'Unggah tepat satu berkas.',
  invalid_file_type: 'Berkas harus PDF yang sah dan tidak terkunci kata sandi (nama berakhiran .pdf).',
  evidence_encryption_unavailable: 'Penyimpanan berkas aman sedang tidak tersedia. Hubungi admin sistem.',
  evidence_integrity_failure: 'Berkas tidak lolos pemeriksaan keutuhan. Hubungi admin sistem.',
  file_storage_unavailable: 'Penyimpanan berkas sedang tidak tersedia. Coba beberapa saat lagi.',
  not_found: 'Data tidak ditemukan. Muat ulang halaman.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}
const api = makeApi(ERRORS, 'Modul Pengadaan tidak tersedia di server saat ini.')
const enc = encodeURIComponent
const rupiah = (n: string) => {
  try {
    return `Rp ${BigInt(n).toLocaleString('id-ID')}`
  } catch {
    return 'Rp 0'
  }
}
const hariDurasi = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000) + 1

async function unggahButir(
  paketId: string,
  butir: 'sph' | 'spektek' | 'hps' | JenisPemilihan | 'kontrak' | 'adendum',
  f: File,
  sphId?: string,
  keterangan?: string,
  adendumId?: string,
  gantiId?: string,
) {
  if (f.size > MAKS_PDF) throw new Error('Berkas lebih dari 5 MB.')
  const fd = new FormData()
  fd.append('butir', butir)
  if (sphId) fd.append('sphId', sphId)
  if (keterangan) fd.append('keterangan', keterangan)
  if (adendumId) fd.append('adendumId', adendumId)
  if (gantiId) fd.append('gantiId', gantiId)
  fd.append('file', f, f.name.replace(/[^\x20-\x7e]/g, '_'))
  await api(`/pengadaan/${enc(paketId)}/berkas`, 'POST', fd)
}

type IkonNama = 'unggah' | 'ubah' | 'hapus' | 'lagi' | 'tanggal' | 'berkas' | 'gambar' | 'tambah'
const IKON: Record<IkonNama, ReactNode> = {
  unggah: (
    <>
      <path d="M12 15V4" />
      <path d="m7 9 5-5 5 5" />
      <path d="M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />
    </>
  ),
  ubah: (
    <>
      <path d="M4 20h4L19 9a2.1 2.1 0 0 0-4-4L4 16v4Z" />
      <path d="m13.5 6.5 4 4" />
    </>
  ),
  hapus: (
    <>
      <path d="M4 7h16" />
      <path d="M9 7V4h6v3" />
      <path d="M6 7l1 13h10l1-13" />
      <path d="M10 11v6M14 11v6" />
    </>
  ),
  lagi: (
    <>
      <circle cx="5" cy="12" r="1.4" />
      <circle cx="12" cy="12" r="1.4" />
      <circle cx="19" cy="12" r="1.4" />
    </>
  ),
  tanggal: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 10h16M9 3v4M15 3v4" />
    </>
  ),
  berkas: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </>
  ),
  gambar: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="1.8" />
      <path d="m21 16-5-5-9 9" />
    </>
  ),
  tambah: (
    <>
      <path d="M12 5v14M5 12h14" />
    </>
  ),
}
function Ikon({ n }: { n: IkonNama }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {IKON[n]}
    </svg>
  )
}

type Aksi = { label: string; ikon: IkonNama; onClick?: () => void; pdf?: (f: File) => void; bahaya?: boolean }

function AksiBaris({
  aksi,
  konteks,
  maks = 2,
  terima = 'application/pdf,.pdf',
}: {
  aksi: (Aksi | false | null | undefined)[]
  konteks: string
  maks?: number
  terima?: string
}) {
  const daftar = aksi.filter((a): a is Aksi => !!a)
  const file = useRef<Record<string, HTMLInputElement | null>>({})
  const tombol = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [buka, setBuka] = useState<null | { top: number; right: number }>(null)
  const tampil = daftar.length > maks ? daftar.slice(0, maks - 1) : daftar
  const lain = daftar.length > maks ? daftar.slice(maks - 1) : []
  const jalankan = (a: Aksi) => {
    setBuka(null)
    if (a.pdf) file.current[a.label]?.click()
    else a.onClick?.()
  }
  useEffect(() => {
    if (!buka) return
    menu.current?.querySelector<HTMLButtonElement>('[role=menuitem]')?.focus()
    const tutup = () => setBuka(null)
    const luar = (e: MouseEvent) => {
      if (!menu.current?.contains(e.target as Node) && !tombol.current?.contains(e.target as Node)) tutup()
    }
    const kunci = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        tutup()
        tombol.current?.focus()
        return
      }
      if (e.key === 'Tab') {
        tutup()
        return
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      e.preventDefault()
      const item = [...(menu.current?.querySelectorAll<HTMLButtonElement>('[role=menuitem]') ?? [])]
      const i = item.indexOf(document.activeElement as HTMLButtonElement)
      item[(i + (e.key === 'ArrowDown' ? 1 : -1) + item.length) % item.length]?.focus()
    }
    document.addEventListener('mousedown', luar)
    document.addEventListener('keydown', kunci, true)
    window.addEventListener('scroll', tutup, true)
    window.addEventListener('resize', tutup)
    return () => {
      document.removeEventListener('mousedown', luar)
      document.removeEventListener('keydown', kunci, true)
      window.removeEventListener('scroll', tutup, true)
      window.removeEventListener('resize', tutup)
    }
  }, [buka])
  if (daftar.length === 0) return null
  return (
    <div className="sdl-r5h51__aksi">
      {daftar
        .filter((a) => a.pdf)
        .map((a) => (
          <input
            key={a.label}
            type="file"
            accept={terima}
            hidden
            tabIndex={-1}
            ref={(el) => {
              file.current[a.label] = el
            }}
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) a.pdf?.(f)
            }}
          />
        ))}
      {tampil.map((a) => (
        <button
          key={a.label}
          type="button"
          className={`sdl-r5h51__ikon${a.bahaya ? ' is-bahaya' : ''}`}
          aria-label={`${a.label} ${konteks}`}
          title={a.label}
          onClick={() => jalankan(a)}
        >
          <Ikon n={a.ikon} />
        </button>
      ))}
      {lain.length > 0 && (
        <button
          ref={tombol}
          type="button"
          className="sdl-r5h51__ikon"
          aria-haspopup="menu"
          aria-expanded={!!buka}
          aria-label={`Aksi lain ${konteks}`}
          title="Aksi lain"
          onClick={() => {
            if (buka) {
              setBuka(null)
              return
            }
            const r = tombol.current!.getBoundingClientRect()
            setBuka({ top: r.bottom + 4, right: window.innerWidth - r.right })
          }}
        >
          <Ikon n="lagi" />
        </button>
      )}
      {buka && (
        <div
          ref={menu}
          className="sdl-r5h51__menu"
          role="menu"
          aria-label={`Aksi ${konteks}`}
          style={{ top: buka.top, right: buka.right }}
        >
          {lain.map((a) => (
            <button
              key={a.label}
              type="button"
              role="menuitem"
              className={a.bahaya ? 'is-bahaya' : undefined}
              onClick={() => jalankan(a)}
            >
              <Ikon n={a.ikon} />
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Field({
  label,
  wajib,
  wide,
  children,
  hint,
}: {
  label: string
  wajib?: boolean
  wide?: boolean
  children: ReactNode
  hint?: ReactNode
}) {
  return (
    <label className={wide ? 'sdl-sumda__wide' : undefined}>
      <span>
        {label}
        {wajib && <b aria-hidden="true"> *</b>}
      </span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  )
}

export function TahapPaket({
  p,
  persiapan,
  pemilihan,
  kontrak,
  pelaksanaan,
  serahTerima,
  tahapSelesai,
  kelola,
  onChanged,
}: {
  p: PaketMini
  persiapan: Persiapan
  pemilihan: Pemilihan
  kontrak: Kontrak
  pelaksanaan: Pelaksanaan
  serahTerima: SerahTerima
  tahapSelesai: TahapSelesai[]
  kelola: boolean
  onChanged: () => void
}) {
  const selesaiPaket = p.status === 'Selesai'
  const [pilih, setPilih] = useState(selesaiPaket ? 4 : p.tahap)
  const boleh = kelola && p.status !== 'Dibatalkan'
  const lewat = (i: number) => selesaiPaket || i < p.tahap
  return (
    <>
      <ol className="sdl-r5h51__tahap" aria-label="Tahapan paket — pilih untuk melihat isiannya">
        {TAHAP.map((t, i) => {
          const s = lewat(i) ? 'lewat' : i === p.tahap ? 'aktif' : ''
          return (
            <li key={t}>
              <button
                type="button"
                aria-pressed={pilih === i}
                aria-current={s === 'aktif' ? 'step' : undefined}
                className={[s && `is-${s}`, pilih === i && 'is-pilih'].filter(Boolean).join(' ')}
                onClick={() => setPilih(i)}
              >
                <small>
                  {String(i + 1).padStart(2, '0')}
                  <span className="sdl-r5h51__lebar-saja"> / 05</span>
                </small>
                <strong>
                  <span className="sdl-r5h51__lebar-saja">{t}</span>
                  <span className="sdl-r5h51__hp-saja" aria-hidden="true">
                    {TAHAP_PENDEK[i]}
                  </span>
                </strong>
                <em>
                  {lewat(i) ? 'Selesai' : i === p.tahap ? 'Aktif' : 'Belum'}
                  {i === 0 && !lewat(0) && ` · ${persiapan.jumlahLengkap}/${persiapan.jumlahButir}`}
                  {i === 1 && p.tahap === 1 && !lewat(1) && ` · ${pemilihan.jumlahLengkap}/${pemilihan.jumlahButir}`}
                  {i === 2 && p.tahap === 2 && !lewat(2) && ` · ${kontrak.jumlahLengkap}/${kontrak.jumlahButir}`}
                  {i === 3 &&
                    p.tahap === 3 &&
                    !lewat(3) &&
                    ` · ${pelaksanaan.jumlahLengkap}/${pelaksanaan.jumlahButir}`}
                  {i === 4 && p.tahap === 4 && !lewat(4) && ` · ${serahTerima.lengkap ? 1 : 0}/1`}
                </em>
              </button>
            </li>
          )
        })}
      </ol>
      <p className="sdl-sumda__rule">
        Progres dihitung otomatis: 20% per tahap yang selesai; di Persiapan 5% per butir yang lengkap, di Pemilihan 10%
        per jenis dokumen (kualifikasi, penawaran); di Kontrak 5% per butir; di Pelaksanaan 5% kick off, 5% rapat
        pengendalian, dan sampai 10% sesuai termin yang sudah ber-BAST; di Serah Terima 10% saat BAST diunggah, 100%
        saat ditandai selesai. Sekarang {p.fisik}%.
      </p>
      {p.status === 'Dibatalkan' && (
        <p className="sdl-sumda__notice">Paket dibatalkan: isian tahap tidak bisa diubah.</p>
      )}
      {pilih === 0 ? (
        <LembarPersiapan p={p} d={persiapan} ts={tahapSelesai[0]} boleh={boleh} onChanged={onChanged} />
      ) : pilih === 1 ? (
        <LembarPemilihan p={p} d={pemilihan} ts={tahapSelesai[1]} boleh={boleh} onChanged={onChanged} />
      ) : pilih === 2 ? (
        <LembarKontrak p={p} d={kontrak} ts={tahapSelesai[2]} boleh={boleh} onChanged={onChanged} />
      ) : pilih === 3 ? (
        <LembarPelaksanaan p={p} d={pelaksanaan} ts={tahapSelesai[3]} boleh={boleh} onChanged={onChanged} />
      ) : (
        <LembarSerahTerima p={p} d={serahTerima} boleh={boleh} onChanged={onChanged} />
      )}
    </>
  )
}

function StatusTahap({ ts }: { ts?: TahapSelesai }) {
  if (!ts?.selesai) return null
  return (
    <span className="sdl-r5h51__selesai">
      Selesai{ts.dataLama ? ' (data lama)' : ` · ${waktu(ts.pada ?? '')}${ts.oleh && ` · ${ts.oleh}`}`}
    </span>
  )
}

async function tandaiSelesai(p: PaketMini, tahap: number, onChanged: () => void) {
  const pesan =
    tahap === 4
      ? 'Tandai Serah Terima selesai? Paket menjadi Selesai (100%) dengan tanggal serah terima hari ini.'
      : tahap === 3
        ? 'Tandai Pelaksanaan selesai? Setelah itu hasil dan serah terima bisa dicatat. Tahap tidak bisa dibuka kembali.'
        : `Tandai ${TAHAP[tahap]} selesai? Tahap ${TAHAP[tahap + 1]} dimulai. Tahap tidak bisa dibuka kembali, tetapi isiannya tetap bisa diubah.`
  if (!(await confirmDialog(pesan, { confirmLabel: 'Tandai selesai' }))) return
  try {
    await api(`/pengadaan/${enc(p.id)}/tahap-selesai`, 'POST', { tahap, version: p.version })
    showToast(tahap === 4 ? 'Serah terima selesai: paket Selesai.' : `${TAHAP[tahap]} ditandai selesai.`)
    onChanged()
  } catch (e) {
    const kurang =
      e instanceof ApiError && Array.isArray(e.data.kurang)
        ? (e.data.kurang as string[])
            .map((k) => (tahap === 4 && k === 'bast' ? 'BAST serah terima' : (KURANG[k] ?? k)))
            .join(', ')
        : ''
    showToast(kurang ? `${TAHAP[tahap].split(' ')[0]} belum lengkap: ${kurang}.` : (e as Error).message, 'error')
    onChanged()
  }
}

function LembarSerahTerima({
  p,
  d,
  boleh,
  onChanged,
}: {
  p: PaketMini
  d: SerahTerima
  boleh: boolean
  onChanged: () => void
}) {
  const [preview, setPreview] = useState<VersiPel | null>(null)
  const selesai = p.status === 'Selesai'
  const mulai = p.tahap >= 4 || selesai
  const bisaUbah = boleh && mulai
  function buka(v: VersiPel) {
    if (['pdf', 'jpg', 'png'].includes(v.tipe)) setPreview(v)
    else unduhBerkas(p.id, v).catch((e) => showToast((e as Error).message, 'error'))
  }
  return (
    <section className="panel sdl-sumda__block sdl-r5h51__lembar" aria-labelledby="r5h51-st-h">
      <header>
        <div>
          <h2 id="r5h51-st-h">Serah Terima</h2>
          {mulai && !selesai && <span className="sdl-sumda__muted">{d.lengkap ? 1 : 0} dari 1 butir lengkap</span>}
        </div>
        {selesai ? (
          <span className="sdl-r5h51__selesai">
            Paket selesai{p.tanggalSerahTerima && ` · serah terima ${tgl(p.tanggalSerahTerima)}`}
          </span>
        ) : (
          boleh &&
          p.tahap === 4 && (
            <div className="sdl-r5h51__tandai">
              {!d.bisaSelesai && <small id="r5h51-kurang-st">Unggah BAST serah terima dulu</small>}
              <button
                type="button"
                className="btn primary"
                disabled={!d.bisaSelesai}
                aria-describedby={d.bisaSelesai ? undefined : 'r5h51-kurang-st'}
                onClick={() => void tandaiSelesai(p, 4, onChanged)}
              >
                Tandai Serah Terima selesai
              </button>
            </div>
          )
        )}
      </header>
      {p.status === 'Dibatalkan' ? (
        <p className="sdl-sumda__muted">Paket dibatalkan.</p>
      ) : !mulai ? (
        <p className="sdl-sumda__muted">Dimulai setelah tahap Pelaksanaan ditandai selesai.</p>
      ) : (
        <>
          <div className="sdl-r5h51__kartu-daftar">
            <KartuButir
              no={1}
              judul="Berita Acara Serah Terima (BAST)"
              sub={`Bisa lebih dari satu; ganti berkas menyimpan versi baru${d.dokumen.length ? ` · ${d.dokumen.length} dokumen` : ''}`}
              ok={d.lengkap}
            >
              {d.dokumenLama && d.dokumen.length === 0 && (
                <p className="sdl-r5h51__kosong-teks">BAST tercatat di tab Dokumen (data lama).</p>
              )}
              <DaftarDokumen
                docs={d.dokumen}
                onBuka={buka}
                bisa={bisaUbah}
                konteks="BAST serah terima"
                label="BAST"
                terima={TERIMA_PEL}
                onTambah={(f) => void unggahSemua(f, (x) => unggahPel(p.id, {}, x, 'serah-terima/berkas'), onChanged)}
                onGanti={(x, f) =>
                  void unggahSemua([f], (y) => unggahPel(p.id, { gantiId: x.id }, y, 'serah-terima/berkas'), onChanged)
                }
              />
            </KartuButir>
          </div>
          <p className="sdl-sumda__rule">
            BAST boleh PDF, JPG, PNG, DOCX, XLSX, atau PPTX (maks. 10 MB). Setelah BAST diunggah, tandai Serah Terima
            selesai: paket menjadi Selesai (100%) dengan tanggal serah terima hari ini.
          </p>
        </>
      )}
      {preview && (
        <LampiranPreviewR5F15
          stored={{
            url: `${SUMDA_BASE}/pengadaan/${enc(p.id)}/berkas/${enc(preview.id)}`,
            name: preview.filename,
            mime: preview.tipe === 'pdf' ? 'application/pdf' : preview.tipe === 'png' ? 'image/png' : 'image/jpeg',
          }}
          maxBytes={MAKS_PEL}
          title={preview.filename}
          note="BAST serah terima paket."
          onClose={() => setPreview(null)}
        />
      )}
    </section>
  )
}

const MAKS_PEL = 10 * 1024 * 1024
const TERIMA_PEL = '.pdf,.jpg,.jpeg,.png,.docx,.xlsx,.pptx'
const LABEL_RAPAT = { kickoff: 'Kick off meeting', pengendalian: 'Rapat pengendalian kontrak' } as const

async function unggahPel(paketId: string, fields: Record<string, string>, f: File, rute = 'pelaksanaan/berkas') {
  if (f.size > MAKS_PEL) throw new Error('Berkas lebih dari 10 MB.')
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.append(k, v)
  fd.append('file', f, f.name.replace(/[^\x20-\x7e]/g, '_'))
  try {
    await api(`/pengadaan/${enc(paketId)}/${rute}`, 'POST', fd)
  } catch (e) {
    if (e instanceof ApiError && e.code === 'invalid_file_type')
      throw new Error(
        `${f.name}: harus PDF, JPG, PNG, DOCX, XLSX, atau PPTX yang sah (tanpa makro, tidak terkunci kata sandi).`,
      )
    if (e instanceof ApiError && e.code === 'file_too_large') throw new Error(`${f.name}: lebih dari 10 MB.`)
    throw e
  }
}

async function unduhBerkas(paketId: string, v: VersiPel) {
  const r = await fetch(`${SUMDA_BASE}/pengadaan/${enc(paketId)}/berkas/${enc(v.id)}`, {
    credentials: 'same-origin',
    cache: 'no-store',
  })
  if (!r.ok) throw new Error(`Unduhan gagal (HTTP ${r.status}).`)
  const href = URL.createObjectURL(await r.blob())
  const a = document.createElement('a')
  a.href = href
  a.download = v.filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}

function Pil({ ok }: { ok: boolean | null }) {
  return (
    <span className={`sdl-r5h51__pil${ok === null ? ' is-opsional' : ok ? ' is-ok' : ''}`}>
      {ok === null ? 'Opsional' : ok ? 'Lengkap' : 'Belum lengkap'}
    </span>
  )
}

function KartuButir({
  no,
  judul,
  sub,
  ok,
  rata,
  children,
}: {
  no: number
  judul: string
  sub: string
  ok: boolean | null
  rata?: boolean
  children: ReactNode
}) {
  const id = useId()
  return (
    <section className="sdl-r5h51__kartu" aria-labelledby={id}>
      <header>
        <span className="sdl-r5h51__no" aria-hidden="true">
          {String(no).padStart(2, '0')}
        </span>
        <div>
          <h3 id={id}>{judul}</h3>
          <small>{sub}</small>
        </div>
        <Pil ok={ok} />
      </header>
      <div className={`sdl-r5h51__kartu-isi${rata ? ' is-rata' : ''}`}>{children}</div>
    </section>
  )
}

type VersiT = Versi & { tipe?: string }

function BarisBerkas<V extends VersiT>({
  versi,
  onBuka,
  aksi,
  ket,
}: {
  versi: V[]
  onBuka: (v: V) => void
  aksi?: ReactNode
  ket?: string
}) {
  const [baru, ...lama] = versi
  if (!baru) return null
  return (
    <li className="sdl-r5h51__file">
      <div>
        <Ikon n={baru.tipe === 'jpg' || baru.tipe === 'png' ? 'gambar' : 'berkas'} />
        <span className="sdl-r5h51__file-teks">
          <button type="button" className="sdl-r5h51__file-nama" title={baru.filename} onClick={() => onBuka(baru)}>
            {baru.filename}
          </button>
          {ket && <small>{ket}</small>}
        </span>
        <small className="sdl-r5h51__versi">v{baru.versi}</small>
        {aksi}
      </div>
      {lama.length > 0 && (
        <details>
          <summary>{lama.length} versi lama</summary>
          <ul>
            {lama.map((v) => (
              <li key={v.id}>
                <button type="button" className="sdl-sumda__link" onClick={() => onBuka(v)}>
                  v{v.versi} · {v.filename}
                </button>
                <span className="sdl-sumda__muted">
                  {' '}
                  {waktu(v.uploadedAt)}
                  {v.uploadedByName && ` · ${v.uploadedByName}`}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  )
}

function TombolGaris({
  ikon,
  label,
  aria,
  onClick,
  berkas,
  terima = 'application/pdf,.pdf',
}: {
  ikon: IkonNama
  label: string
  aria?: string
  onClick?: () => void
  berkas?: (f: File) => void
  terima?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <button
        type="button"
        className="sdl-r5h51__btn-garis"
        aria-label={aria}
        onClick={() => (berkas ? input.current?.click() : onClick?.())}
      >
        <Ikon n={ikon} />
        {label}
      </button>
      {berkas && (
        <input
          ref={input}
          type="file"
          accept={terima}
          hidden
          tabIndex={-1}
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) berkas(f)
          }}
        />
      )}
    </>
  )
}

function AksiKanan({
  konteks,
  edit,
  hapus,
}: {
  konteks: string
  edit?: { label: string; onClick: () => void }
  hapus?: (() => void) | false
}) {
  if (!edit && !hapus) return null
  return (
    <div className="sdl-r5h51__rapat-aksi">
      {edit && <TombolGaris ikon="ubah" label={edit.label} aria={`${edit.label} ${konteks}`} onClick={edit.onClick} />}
      {hapus && (
        <button
          type="button"
          className="sdl-r5h51__ikon is-bahaya"
          aria-label={`Hapus ${konteks}`}
          title="Hapus"
          onClick={hapus}
        >
          <Ikon n="hapus" />
        </button>
      )}
    </div>
  )
}

function BerkasTunggal({
  versi,
  onBuka,
  bisa,
  konteks,
  onFile,
  onHapus,
}: {
  versi: Versi[]
  onBuka: (v: Versi) => void
  bisa: boolean
  konteks: string
  onFile: (f: File) => void
  onHapus?: (() => void) | false
}) {
  if (versi.length === 0)
    return (
      <div className="sdl-r5h51__kosong-baris">
        <p className="sdl-r5h51__kosong-teks">Belum ada PDF.</p>
        {bisa && <TombolGaris ikon="unggah" label="Unggah PDF" aria={`Unggah PDF ${konteks}`} berkas={onFile} />}
      </div>
    )
  return (
    <ul className="sdl-r5h51__file-satu">
      <BarisBerkas
        versi={versi}
        onBuka={onBuka}
        aksi={
          bisa && (
            <AksiBaris
              konteks={konteks}
              aksi={[
                { label: 'Ganti PDF', ikon: 'unggah', pdf: onFile },
                onHapus && { label: 'Hapus PDF', ikon: 'hapus', bahaya: true, onClick: onHapus },
              ]}
            />
          )
        }
      />
    </ul>
  )
}

function DaftarDokumen<D extends Dok>({
  docs,
  onBuka,
  bisa,
  konteks,
  label,
  terima = 'application/pdf,.pdf',
  onTambah,
  onGanti,
  onHapus,
}: {
  docs: D[]
  onBuka: (v: D['versi'][number]) => void
  bisa: boolean
  konteks: string
  label: string
  terima?: string
  onTambah: (f: File[]) => void
  onGanti: (x: D, f: File) => void
  onHapus?: ((x: D) => void) | false
}) {
  const tambah = useRef<HTMLInputElement>(null)
  return (
    <div className="sdl-r5h51__pel-berkas">
      {docs.length === 0 && <p className="sdl-r5h51__kosong-teks">Belum ada {label}.</p>}
      {docs.length > 0 && (
        <ul>
          {docs.map((x) => (
            <BarisBerkas
              key={x.id}
              versi={x.versi}
              onBuka={onBuka}
              aksi={
                bisa && (
                  <AksiBaris
                    konteks={`${konteks} ${x.versi[0]?.filename ?? ''}`}
                    terima={terima}
                    aksi={[
                      { label: 'Ganti berkas', ikon: 'unggah', pdf: (f) => onGanti(x, f) },
                      onHapus && { label: 'Hapus', ikon: 'hapus', bahaya: true, onClick: () => onHapus(x) },
                    ]}
                  />
                )
              }
            />
          ))}
        </ul>
      )}
      {bisa && (
        <div>
          <button type="button" className="sdl-r5h51__tambah" onClick={() => tambah.current?.click()}>
            <Ikon n="tambah" />
            Tambah {label}
          </button>
          <input
            ref={tambah}
            type="file"
            accept={terima}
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

async function unggahSemua(files: File[], kirim: (f: File) => Promise<unknown>, onChanged: () => void) {
  let ok = 0
  for (const f of files) {
    try {
      await kirim(f)
      ok++
    } catch (e) {
      showToast(`${f.name}: ${(e as Error).message}`, 'error')
    }
  }
  if (ok) showToast(ok === 1 ? 'Berkas diunggah.' : `${ok} berkas diunggah.`)
  onChanged()
}

async function hapusDokumen(p: PaketMini, x: Dok, nama: string, onChanged: () => void) {
  if (
    !(await confirmDialog(
      `Hapus ${nama} "${x.versi[0]?.filename ?? ''}"${x.versi.length > 1 ? ` beserta ${x.versi.length} versinya` : ''}? Berkasnya tetap tersimpan di riwayat.`,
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

function LembarPelaksanaan({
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
        <LampiranPreviewR5F15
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

const JENIS: Record<JenisPemilihan, string> = { kualif: 'Dokumen kualifikasi', tawar: 'Dokumen penawaran' }

function LembarPemilihan({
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
        <LampiranPreviewR5F15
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

function LembarKontrak({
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
        <LampiranPreviewR5F15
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

function LembarPersiapan({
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
        <LampiranPreviewR5F15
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
