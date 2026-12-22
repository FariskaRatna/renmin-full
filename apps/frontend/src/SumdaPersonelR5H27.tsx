import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Pager, type PagerState } from './PaginationR5H5'
import { confirmDialog, showToast } from './UIFeedback'
import { ApiError, BULAN, Shade, TidakTersedia, UUID_RE, labelNomor, makeApi, tgl, waktu } from './SumdaBersama'
import { JENIS_CUTI } from './SumdaCutiR5H30'
import SumdaPersonelImporR5H33 from './SumdaPersonelImporR5H33'
import './ProgarR5H11.css'
import './SumdaPersonelR5H27.css'

type Tahap = 'H-60' | 'H-30' | 'H-14' | 'H-7' | 'JATUH_TEMPO'
type Status = 'Aktif' | 'Tidak aktif'
type RiwayatKarier = {
  id: string
  jenis: string
  status: string
  tanggalUsulan: string
  tanggalEfektif: string
  ringkas: string
}
type RiwayatDiklat = {
  diklatId: string
  pesertaId: string
  nama: string
  jenis: string
  status: string
  tanggalMulai: string
  tanggalSelesai: string
  hasil: string
  nomorSertifikat: string
}
type KompetensiRingkas = {
  id: string
  nama: string
  kategori: string
  nomor: string
  berlakuSampai: string
  sisaHari: number | null
  tahap: 'H-60' | 'H-30' | 'KEDALUWARSA' | null
}
type CutiTahunIni = {
  tahun: number
  jatah: number
  terpakai: number
  dalamProses: number
  sisa: number
  items: {
    id: string
    jenis: string
    status: string
    tanggalMulai: string
    tanggalSelesai: string
    tanggalKembali: string
    jumlahHari: number
  }[]
}
type ArsipRingkas = {
  id: string
  nomor: string
  jenis: string
  perihal: string
  tanggal: string
  status: string
  kerahasiaan: 'BIASA' | 'TERBATAS'
  retensiSampai: string
  tahapRetensi: 'H-30' | 'JATUH_TEMPO' | null
}
type Kepegawaian = {
  tanggalLahir: string
  tanda: string
  agama: string
  pangkatPertama: string
  pangkatPertamaLabel: string
  tmtPangkatTerakhir: string
  tmtMds: string
  tmtPangkatPerwira: string
  dikpolPertama: string
  dikbangAkhir: string
  dikum: string
  tmtKgb: string
  kgb: string
  tandaKehormatan: string
  sl8: string
  sl16: string
  sl24: string
  sl25: string
  sl32: string
  statusPernikahan: string
  tahunDikpol: number | null
  lamaDinas: number | null
  saranTanggalPensiun: string
  dikumStatus: string
  dikumAkreditasi: string
  dikjur: string
  percepatanDikjurDipakai: boolean
  percepatanIjazahDipakai: boolean
  statusPenugasan: string
  jabatanLama: string
}
type Personel = {
  id: string
  nrp: string
  nip: string
  nama: string
  jenis: '' | 'Polri' | 'PNS'
  pangkat: string
  pangkatLabel: string
  jabatan: string
  nivelering: string
  bagian: string
  tmtPangkatPertama: string
  tanggalPensiun: string
  status: Status
  version: number
  salinan: boolean
  perluDilengkapi: boolean
  sisaHari: number | null
  tahap: Tahap | null
} & Partial<Kepegawaian> & {
    riwayatKarier?: RiwayatKarier[]
    riwayatDiklat?: RiwayatDiklat[]
    kompetensi?: KompetensiRingkas[]
    cutiTahunIni?: CutiTahunIni
    arsip?: ArsipRingkas[] | null
  }
type Alert = { personel: Personel; sisaHari: number; tahap: Tahap; ditinjau: { oleh: string; pada: string } | null }
type Caps = {
  canRead: boolean
  canCreate: boolean
  canUpdate: boolean
  canArchive: boolean
  canReview: boolean
  canImport: boolean
  canManageOpsi: boolean
}
export type OpsiPersonel = {
  jabatan: { code: string; name: string }[]
  bagian: { code: string; name: string }[]
  filter: { nivelering: string[]; dikum: string[]; dikbang: string[]; agama: string[]; tanda: string[] }
  usiaPensiun: number
  ukp?: { statusDikum: string[]; akreditasi: string[]; eselon: string[] }
  pangkatPertamaTambahan?: Pilihan[]
  agama?: Pilihan[]
  dikpol?: Pilihan[]
  dikbang?: Pilihan[]
  dikum?: Pilihan[]
}
type Pilihan = { code: string; name: string }
type Aktivitas = {
  jenis: string
  personelId: string | null
  personelNama: string | null
  oleh: string
  pada: string
  rincian: Record<string, unknown>
}
type Dashboard = {
  totals: {
    personel: number
    aktif: number
    tidakAktif: number
    cutiMenunggu?: number
    alert: number
    belumDitinjau: number
    belumLengkap: number
    enamBulan: number
    karierMenunggu?: number
    kompetensiKedaluwarsa60?: number
    cutiHariIni?: number
    layananMenunggu?: number
    pembinaanLewatTenggat?: number | null
    pemeliharaanJatuhTempo14?: number | null
    arsipRetensi30?: number | null
    ukpTahunDepan?: number
    ukpBerkasBelumLengkap?: number
    animoTahunDepan?: number
    kgbJatuhTempo90?: number | null
    kgbTerlewat?: number | null
    slCalon?: number | null
  }
  proyeksi: { bulan: string; jumlah: number }[]
  alertTerdekat: Alert[]
  terdekat: Personel[]
  aktivitas: Aktivitas[]
}
type Rank = { code: string; shortName: string; fullName: string; group: string }
type Mode = 'dashboard' | 'master' | 'pensiun'
export type SumdaNav = (
  menu:
    | 'personel'
    | 'pensiun'
    | 'karier'
    | 'kgb'
    | 'satyalancana'
    | 'ukp'
    | 'animo'
    | 'diklat'
    | 'cuti'
    | 'kesejahteraan'
    | 'kinerja'
    | 'inventaris'
    | 'arsip'
    | 'laporan',
  opts?: { recordID?: string; tab?: string },
) => void

const STATUS: Status[] = ['Aktif', 'Tidak aktif']
const TANDA = ['Polki', 'Polwan', 'PNS Wanita']
const AGAMA = ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu']
const SL = ['Ada', 'Sudah']
const PERNIKAHAN = ['Menikah', 'Belum menikah']
const SL_KOLOM = [
  ['sl8', 'SL 8'],
  ['sl16', 'SL 16'],
  ['sl24', 'SL 24'],
  ['sl25', 'SL 25'],
  ['sl32', 'SL 32'],
] as const
const TAHAP: { key: Tahap; label: string; rentang: string }[] = [
  { key: 'H-60', label: '2 bulan lagi', rentang: '31–60 hari' },
  { key: 'H-30', label: '1 bulan lagi', rentang: '15–30 hari' },
  { key: 'H-14', label: '2 minggu lagi', rentang: '8–14 hari' },
  { key: 'H-7', label: '1 minggu lagi', rentang: '1–7 hari' },
  { key: 'JATUH_TEMPO', label: 'Jatuh tempo', rentang: 'hari ini atau terlewat' },
]
const GOLONGAN_PNS = ['I', 'II', 'III', 'IV'].flatMap((g) =>
  (g === 'IV' ? ['a', 'b', 'c', 'd', 'e'] : ['a', 'b', 'c', 'd']).map((r) => `${g}/${r}`),
)
const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Personel Aktif wajib bertanggal pensiun.',
  pilihan_tidak_dikenal:
    'Jabatan, bagian, agama, dikpol, dikbang, atau dikum harus dipilih dari daftar. Pilihan baru ditambahkan Superadmin lewat Master Data.',
  duplicate: 'Nama tersebut sudah ada di daftar.',
  code_in_use: 'Pilihan ini masih dipakai personel, jadi tidak bisa dihapus.',
  invalid_body: 'Isian tidak dapat diproses.',
  invalid_rank: 'Pilih pangkat/golongan dari daftar yang tersedia.',
  duplicate_nrp: 'NRP tersebut sudah terdaftar pada personel lain.',
  duplicate_nip: 'NIP tersebut sudah terdaftar pada personel lain.',
  nomor_beda_kolom: 'Nomor tersebut sudah terdaftar pada personel lain di kolom NRP/NIP yang berbeda.',
  version_conflict: 'Data sudah diubah orang lain. Data dimuat ulang; periksa lalu ulangi.',
  alert_berubah: 'Sebagian alert sudah berubah (tanggal atau tahap). Daftar dimuat ulang.',
  not_found: 'Data sudah tidak ada atau sudah diarsipkan.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}

const api = makeApi(ERRORS, 'Master Personel tidak tersedia di server saat ini.')

function sisaTeks(n: number | null) {
  if (n === null) return ''
  return n > 0 ? `${n} hari lagi` : n === 0 ? 'Hari ini' : `Lewat ${-n} hari`
}
function TahapBadge({ tahap }: { tahap: Tahap | null }) {
  if (!tahap) return null
  return (
    <span className={`sdl-sumda__tahap is-${tahap === 'JATUH_TEMPO' ? 'due' : tahap.toLowerCase()}`}>
      {tahap === 'JATUH_TEMPO' ? 'Jatuh tempo' : tahap}
    </span>
  )
}
function StatusBadge({ status }: { status: Status }) {
  return <span className={`sdl-sumda__status is-${status.toLowerCase().replace(/\s+/g, '-')}`}>{status}</span>
}
function NamaSel({ p }: { p: Personel }) {
  return (
    <div className="sdl-sumda__who">
      <strong>{p.nama}</strong>
      <span className="sdl-sumda__mono">{labelNomor(p)}</span>
    </div>
  )
}

function useCaps() {
  const [caps, setCaps] = useState<Caps | null>(null)
  useEffect(() => {
    api<Caps>('/personel/capabilities')
      .then(setCaps)
      .catch(() => setCaps(null))
  }, [])
  return caps
}

function useOpsi() {
  const [opsi, setOpsi] = useState<OpsiPersonel | null>(null)
  const muat = useCallback(() => {
    api<OpsiPersonel>('/personel/opsi')
      .then(setOpsi)
      .catch(() => setOpsi(null))
  }, [])
  useEffect(() => {
    muat()
  }, [muat])
  return [opsi, muat] as const
}

export default function SumdaPersonelR5H27({
  mode,
  tab,
  initialID,
  onNavigate,
  legacy,
}: {
  mode: Mode
  tab?: string
  initialID?: string
  onNavigate: SumdaNav
  legacy?: ReactNode
}) {
  const [unavailable, setUnavailable] = useState(false)
  const [showLegacy, setShowLegacy] = useState(false)
  const lost = useCallback(() => setUnavailable(true), [])
  if (unavailable) {
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>Master Personel tidak tersedia di server saat ini.</strong>
          <p>
            Layanan ini sedang dialihkan. Data personel tidak hilang; coba lagi beberapa saat lagi atau hubungi admin
            sistem.
          </p>
          {legacy && (
            <button type="button" className="btn" onClick={() => setShowLegacy((v) => !v)}>
              {showLegacy ? 'Sembunyikan' : 'Buka'} data registry lama (darurat)
            </button>
          )}
        </div>
        {showLegacy && legacy}
      </section>
    )
  }
  return mode === 'dashboard' ? (
    <DashboardView onNavigate={onNavigate} onLost={lost} />
  ) : mode === 'pensiun' ? (
    <PensiunView onNavigate={onNavigate} onLost={lost} />
  ) : tab === 'impor' ? (
    <SumdaPersonelImporR5H33 onBack={() => onNavigate('personel')} onLost={lost} />
  ) : (
    <MasterView initialID={initialID} onLost={lost} onNavigate={onNavigate} />
  )
}

function DashboardView({ onNavigate, onLost }: { onNavigate: SumdaNav; onLost: () => void }) {
  const [data, setData] = useState<Dashboard | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api<Dashboard>('/dashboard')
      .then(setData)
      .catch((e) => {
        if (e instanceof TidakTersedia) onLost()
        else setError(e.message)
      })
  }, [onLost])
  if (error)
    return (
      <p className="sdl-progar__error" role="alert">
        {error}
      </p>
    )
  if (!data)
    return (
      <p className="sdl-sumda__muted" aria-live="polite">
        Memuat ringkasan…
      </p>
    )
  const t = data.totals
  const max = Math.max(1, ...data.proyeksi.map((b) => b.jumlah))
  return (
    <section className="sdl-sumda">
      <dl className="sdl-sumda__summary" aria-label="Ringkasan personel">
        <div>
          <dt>Personel terdata</dt>
          <dd>{t.personel}</dd>
          <small>
            {t.aktif} aktif · {t.tidakAktif} tidak aktif
          </small>
        </div>
        <div className={t.belumDitinjau ? 'is-attention' : ''}>
          <dt>Alert pensiun ≤ 60 hari</dt>
          <dd>{t.alert}</dd>
          <small>{t.belumDitinjau} belum ditinjau</small>
        </div>
        <div>
          <dt>Data belum lengkap</dt>
          <dd>{t.belumLengkap}</dd>
          <small>Aktif tanpa tanggal pensiun atau jenis</small>
        </div>
        <div>
          <dt>Pensiun 6 bulan</dt>
          <dd>{t.enamBulan}</dd>
          <small>Bulan ini s.d. 5 bulan ke depan</small>
        </div>
        {t.karierMenunggu !== undefined && (
          <div className={t.karierMenunggu ? 'is-attention' : ''}>
            <dt>Karier menunggu keputusan</dt>
            <dd>{t.karierMenunggu}</dd>
            <small>
              <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('karier')}>
                Karier &amp; Mutasi
              </button>
            </small>
          </div>
        )}
        {t.kompetensiKedaluwarsa60 !== undefined && (
          <div className={t.kompetensiKedaluwarsa60 ? 'is-attention' : ''}>
            <dt>Kompetensi kedaluwarsa ≤ 60 hari</dt>
            <dd>{t.kompetensiKedaluwarsa60}</dd>
            <small>
              <button
                type="button"
                className="sdl-sumda__link"
                onClick={() => onNavigate('diklat', { tab: 'kompetensi' })}
              >
                Diklat &amp; Kompetensi
              </button>
            </small>
          </div>
        )}
        {t.cutiHariIni !== undefined && (
          <div>
            <dt>Sedang cuti hari ini</dt>
            <dd>{t.cutiHariIni}</dd>
            <small>
              <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('cuti', { tab: 'kalender' })}>
                Kalender cuti
              </button>
            </small>
          </div>
        )}
        {t.ukpTahunDepan !== undefined && (
          <div>
            <dt>UKP perwira tahun depan</dt>
            <dd>{t.ukpTahunDepan}</dd>
            <small>
              <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('ukp', { tab: 'rekap' })}>
                Prediksi &amp; Rekap UKP
              </button>
            </small>
          </div>
        )}
        {t.ukpBerkasBelumLengkap !== undefined && (
          <div className={t.ukpBerkasBelumLengkap ? 'is-attention' : ''}>
            <dt>Berkas UKP belum lengkap</dt>
            <dd>{t.ukpBerkasBelumLengkap}</dd>
            <small>
              <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('ukp', { tab: 'berkas' })}>
                Berkas UKP
              </button>{' '}
              · periode berikutnya
            </small>
          </div>
        )}
        {t.animoTahunDepan !== undefined && (
          <div>
            <dt>Animo SIP tahun depan</dt>
            <dd>{t.animoTahunDepan}</dd>
            <small>
              <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('animo', { tab: 'rekap' })}>
                Animo SIP
              </button>{' '}
              · kumulatif
            </small>
          </div>
        )}
        {typeof t.kgbJatuhTempo90 === 'number' && (
          <div>
            <dt>KGB jatuh tempo ≤ 90 hari</dt>
            <dd>{t.kgbJatuhTempo90}</dd>
            <small>
              <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('kgb', { tab: 'jadwal' })}>
                Jadwal KGB
              </button>
            </small>
          </div>
        )}
        {typeof t.kgbTerlewat === 'number' && (
          <div className={t.kgbTerlewat ? 'is-attention' : ''}>
            <dt>KGB terlewat</dt>
            <dd>{t.kgbTerlewat}</dd>
            <small>TMT KGB lewat, belum tercatat selesai</small>
          </div>
        )}
        {typeof t.slCalon === 'number' && (
          <div>
            <dt>Calon Satyalancana tahun ini</dt>
            <dd>{t.slCalon}</dd>
            <small>
              <button
                type="button"
                className="sdl-sumda__link"
                onClick={() => onNavigate('satyalancana', { tab: 'calon' })}
              >
                Satyalancana
              </button>{' '}
              · baru + tertunggak
            </small>
          </div>
        )}
        {t.cutiMenunggu !== undefined && (
          <div className={t.cutiMenunggu ? 'is-attention' : ''}>
            <dt>Cuti menunggu keputusan</dt>
            <dd>{t.cutiMenunggu}</dd>
            <small>
              <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('cuti')}>
                Cuti &amp; Perizinan
              </button>
            </small>
          </div>
        )}
        {typeof t.arsipRetensi30 === 'number' && (
          <div className={t.arsipRetensi30 ? 'is-attention' : ''}>
            <dt>Arsip retensi ≤ 30 hari</dt>
            <dd>{t.arsipRetensi30}</dd>
            <small>
              <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('arsip')}>
                Persuratan &amp; Arsip
              </button>{' '}
              ·{' '}
              <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('laporan')}>
                Laporan &amp; Analitik
              </button>
            </small>
          </div>
        )}
      </dl>

      <div className="sdl-sumda__split">
        <section className="panel sdl-sumda__block" aria-labelledby="sumda-alert-h">
          <header>
            <h2 id="sumda-alert-h">Alert terdekat</h2>
            <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('pensiun')}>
              Monitoring Pensiun
            </button>
          </header>
          {data.alertTerdekat.length === 0 ? (
            <p className="sdl-sumda__muted">Tidak ada personel yang pensiun dalam 60 hari.</p>
          ) : (
            <div className="table-scroll">
              <table className="data-table sdl-sumda__table">
                <thead>
                  <tr>
                    <th>Personel</th>
                    <th>Tahap</th>
                    <th className="is-num">Hitung mundur</th>
                    <th>Tinjau</th>
                  </tr>
                </thead>
                <tbody>
                  {data.alertTerdekat.map((a) => (
                    <tr
                      key={a.personel.id}
                      className="sdl-sumda__click"
                      onClick={() => onNavigate('personel', { recordID: a.personel.id })}
                    >
                      <td>
                        <NamaSel p={a.personel} />
                      </td>
                      <td>
                        <TahapBadge tahap={a.tahap} />
                      </td>
                      <td className="is-num sdl-sumda__mono">{sisaTeks(a.sisaHari)}</td>
                      <td>
                        {a.ditinjau ? (
                          <span className="sdl-sumda__muted">Sudah</span>
                        ) : (
                          <span className="sdl-sumda__flag">Belum</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="panel sdl-sumda__block" aria-labelledby="sumda-proj-h">
          <header>
            <h2 id="sumda-proj-h">Proyeksi pensiun 6 bulan</h2>
          </header>
          <table className="sdl-sumda__bars">
            <caption className="sdl-sumda__sr">Jumlah personel Aktif yang pensiun per bulan</caption>
            <tbody>
              {data.proyeksi.map((b) => (
                <tr key={b.bulan}>
                  <th scope="row">
                    {BULAN[Number(b.bulan.slice(5, 7)) - 1]} {b.bulan.slice(2, 4)}
                  </th>
                  <td>
                    <span className="sdl-sumda__bar" style={{ width: `${(b.jumlah / max) * 100}%` }} />
                  </td>
                  <td className="is-num sdl-sumda__mono">{b.jumlah}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      <div className="sdl-sumda__split">
        <section className="panel sdl-sumda__block" aria-labelledby="sumda-near-h">
          <header>
            <h2 id="sumda-near-h">Terdekat pensiun</h2>
            <button type="button" className="sdl-sumda__link" onClick={() => onNavigate('personel')}>
              Master Personel
            </button>
          </header>
          {data.terdekat.length === 0 ? (
            <p className="sdl-sumda__muted">Belum ada tanggal pensiun yang tercatat.</p>
          ) : (
            <div className="table-scroll">
              <table className="data-table sdl-sumda__table">
                <thead>
                  <tr>
                    <th>Personel</th>
                    <th>Bagian</th>
                    <th className="is-num">Tanggal pensiun</th>
                  </tr>
                </thead>
                <tbody>
                  {data.terdekat.map((p) => (
                    <tr
                      key={p.id}
                      className="sdl-sumda__click"
                      onClick={() => onNavigate('personel', { recordID: p.id })}
                    >
                      <td>
                        <NamaSel p={p} />
                      </td>
                      <td>{p.bagian || <span className="sdl-sumda__muted">—</span>}</td>
                      <td className="is-num sdl-sumda__mono">
                        {tgl(p.tanggalPensiun)}
                        <small>{sisaTeks(p.sisaHari)}</small>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="panel sdl-sumda__block" aria-labelledby="sumda-act-h">
          <header>
            <h2 id="sumda-act-h">Aktivitas terakhir</h2>
          </header>
          {data.aktivitas.length === 0 ? (
            <p className="sdl-sumda__muted">Belum ada aktivitas.</p>
          ) : (
            <ol className="sdl-sumda__log">
              {data.aktivitas.map((a, i) => (
                <li key={i}>
                  <span className="sdl-sumda__mono">{waktu(a.pada)}</span>
                  <span>
                    <strong>{aktivitasTeks(a)}</strong>
                    <small>{a.oleh}</small>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </section>
  )
}

function aktivitasTeks(a: Aktivitas) {
  const siapa = a.personelNama ?? 'personel (terarsip)'
  switch (a.jenis) {
    case 'personel.create':
      return `Menambah ${siapa}`
    case 'personel.update':
      return `Mengubah data ${siapa}`
    case 'personel.archive':
      return `Mengarsipkan ${siapa}`
    case 'pensiun.review':
      return `Meninjau alert ${String(a.rincian.tahap ?? '').replace('JATUH_TEMPO', 'jatuh tempo')} ${siapa}`
    case 'personel.salin_registry':
      return `Menyalin ${String(a.rincian.disalin ?? 0)} personel dari registry lama`
    case 'personel.impor':
      return `Mengimpor Excel: ${String(a.rincian.baru ?? 0)} baru, ${String(a.rincian.berubah ?? 0)} diperbarui`
    case 'personel.konversi_status':
      return 'Status personel disederhanakan menjadi Aktif / Tidak aktif'
    default:
      return a.jenis
  }
}

type ListResp = { items: Personel[]; total: number; page: number; size: number }
type FilterKey = 'bagian' | 'pangkat' | 'jenis' | 'jabatan' | 'nivelering' | 'tanda' | 'agama' | 'dikum' | 'dikbang'
const FILTER_LAIN: { key: Exclude<FilterKey, 'bagian'>; label: string }[] = [
  { key: 'pangkat', label: 'Pangkat' },
  { key: 'jenis', label: 'Jenis' },
  { key: 'jabatan', label: 'Jabatan' },
  { key: 'nivelering', label: 'Nivelering' },
  { key: 'tanda', label: 'Polwan / PNS wanita' },
  { key: 'agama', label: 'Agama' },
  { key: 'dikum', label: 'Dikum' },
  { key: 'dikbang', label: 'Dikbang' },
]
const FILTER_KOSONG: Record<FilterKey, string> = {
  bagian: '',
  pangkat: '',
  jenis: '',
  jabatan: '',
  nivelering: '',
  tanda: '',
  agama: '',
  dikum: '',
  dikbang: '',
}

function useRanks() {
  const [ranks, setRanks] = useState<Rank[]>([])
  useEffect(() => {
    api<{ items: Rank[] }>('/registry/ranks')
      .then((r) => setRanks(r.items))
      .catch(() => setRanks([]))
  }, [])
  return ranks
}

function MasterView({
  initialID,
  onLost,
  onNavigate,
}: {
  initialID?: string
  onLost: () => void
  onNavigate: SumdaNav
}) {
  const caps = useCaps()
  const [opsi, muatOpsi] = useOpsi()
  const ranks = useRanks()
  const [q, setQ] = useState('')
  const [qLive, setQLive] = useState('')
  const [status, setStatus] = useState('')
  const [filter, setFilter] = useState<Record<FilterKey, string>>(FILTER_KOSONG)
  const [lainTerbuka, setLainTerbuka] = useState(false)
  const [belum, setBelum] = useState(false)
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [data, setData] = useState<ListResp | null>(null)
  const [error, setError] = useState('')
  const [detail, setDetail] = useState<Personel | null>(null)
  const [form, setForm] = useState<{ item: Personel | null } | null>(null)
  const kunciFilter = JSON.stringify(filter)
  const jumlahLain = FILTER_LAIN.filter((f) => filter[f.key]).length
  const adaFilter = Boolean(q || status || belum || Object.values(filter).some(Boolean))

  useEffect(() => {
    const t = setTimeout(() => setQ(qLive.trim()), 300)
    return () => clearTimeout(t)
  }, [qLive])
  useEffect(() => {
    setPage(1)
  }, [q, status, kunciFilter, belum, size])

  const load = useCallback(async () => {
    const p = new URLSearchParams({ page: String(page), size: String(size) })
    if (q) p.set('q', q)
    if (status) p.set('status', status)
    for (const [k, v] of Object.entries(JSON.parse(kunciFilter) as Record<string, string>)) if (v) p.set(k, v)
    if (belum) p.set('lengkap', 'belum')
    try {
      setData(await api<ListResp>(`/personel?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [q, status, kunciFilter, belum, page, size, onLost])
  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!initialID) return
    if (!UUID_RE.test(initialID)) {
      showToast('Tautan personel tidak valid.', 'error')
      return
    }
    api<{ item: Personel }>(`/personel/${encodeURIComponent(initialID)}`)
      .then((r) => setDetail(r.item))
      .catch((e) => {
        if (e instanceof TidakTersedia) onLost()
        else showToast((e as Error).message, 'error')
      })
  }, [initialID, onLost])

  const pager: PagerState = useMemo(() => {
    const total = data?.total ?? 0
    const pageCount = Math.max(1, Math.ceil(total / size))
    return { total, size, page, pageCount, start: (page - 1) * size, setSize, setPage } as PagerState
  }, [data, size, page])

  async function arsip(p: Personel) {
    if (
      !(await confirmDialog(
        `Arsipkan ${p.nama} (${labelNomor(p)}) dari Master Personel? Data tidak tampil lagi di daftar dan alert.`,
        { confirmLabel: 'Arsipkan', danger: true },
      ))
    )
      return
    try {
      await api(`/personel/${p.id}?version=${p.version}`, 'DELETE')
      showToast('Personel diarsipkan.')
      setDetail(null)
      void load()
    } catch (e) {
      showToast((e as Error).message, 'error')
      if (e instanceof ApiError && e.code === 'version_conflict') {
        setDetail(null)
        void load()
      }
    }
  }

  const setF = (k: FilterKey) => (e: { target: { value: string } }) => setFilter((s) => ({ ...s, [k]: e.target.value }))
  const pilihanFilter = (k: Exclude<FilterKey, 'bagian'>): { value: string; label: string }[] => {
    const teks = (xs: string[]) => xs.map((x) => ({ value: x, label: x }))
    switch (k) {
      case 'pangkat':
        return [
          ...ranks.map((r) => ({ value: r.code, label: r.shortName })),
          ...GOLONGAN_PNS.map((g) => ({ value: g, label: `Golongan ${g}` })),
        ]
      case 'jenis':
        return teks(['Polri', 'PNS'])
      case 'jabatan':
        return teks((opsi?.jabatan ?? []).map((o) => o.name))
      case 'nivelering':
        return teks(opsi?.filter.nivelering ?? [])
      case 'tanda':
        return teks(opsi?.filter.tanda ?? TANDA)
      case 'agama':
        return teks(opsi?.filter.agama ?? AGAMA)
      case 'dikum':
        return teks(opsi?.filter.dikum ?? [])
      case 'dikbang':
        return teks(opsi?.filter.dikbang ?? [])
    }
  }
  function hapusFilter() {
    setQLive('')
    setQ('')
    setStatus('')
    setFilter(FILTER_KOSONG)
    setBelum(false)
  }

  return (
    <section className="sdl-sumda">
      <div className="sdl-sumda__toolbar">
        <label className="sdl-sumda__search">
          <span className="sdl-sumda__sr">Cari personel</span>
          <input
            type="search"
            value={qLive}
            maxLength={100}
            placeholder="Cari nama, NRP, NIP, pangkat, jabatan, bagian…"
            onChange={(e) => setQLive(e.target.value)}
          />
        </label>
        <label>
          <span className="sdl-sumda__sr">Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Semua status</option>
            {STATUS.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="sdl-sumda__sr">Bagian</span>
          <select value={filter.bagian} onChange={setF('bagian')}>
            <option value="">Semua bagian</option>
            {(opsi?.bagian ?? []).map((o) => (
              <option key={o.code}>{o.name}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={`btn sdl-sumda__more${jumlahLain ? ' is-on' : ''}`}
          aria-expanded={lainTerbuka}
          aria-controls="sumda-filter-lain"
          onClick={() => setLainTerbuka((v) => !v)}
        >
          Filter lain{jumlahLain ? <span className="sdl-sumda__mono"> ({jumlahLain})</span> : null}
        </button>
        <span className="sdl-sumda__grow" />
        {caps?.canImport && (
          <button type="button" className="btn" onClick={() => onNavigate('personel', { tab: 'impor' })}>
            Impor Excel
          </button>
        )}
        {caps?.canCreate && (
          <button type="button" className="btn primary" onClick={() => setForm({ item: null })}>
            Tambah personel
          </button>
        )}
      </div>
      {lainTerbuka && (
        <div id="sumda-filter-lain" className="sdl-sumda__filters" role="group" aria-label="Filter lain">
          {FILTER_LAIN.map((f) => (
            <label key={f.key}>
              <span>{f.label}</span>
              <select value={filter[f.key]} onChange={setF(f.key)}>
                <option value="">Semua</option>
                {pilihanFilter(f.key).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label className="sdl-sumda__check">
            <input type="checkbox" checked={belum} onChange={(e) => setBelum(e.target.checked)} /> Belum lengkap saja
          </label>
          {adaFilter && (
            <button type="button" className="sdl-sumda__link" onClick={hapusFilter}>
              Hapus semua filter
            </button>
          )}
        </div>
      )}
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      <div className="panel table-panel">
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table">
            <thead>
              <tr>
                <th>Personel</th>
                <th className="is-num">NRP</th>
                <th className="is-num">NIP</th>
                <th>Pangkat / jabatan</th>
                <th>Bagian</th>
                <th>Nivelering</th>
                <th className="is-num">Tanggal pensiun</th>
                <th>Status</th>
                <th>
                  <span className="sdl-sumda__sr">Aksi</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data === null ? (
                <tr>
                  <td colSpan={9} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="sdl-sumda__empty">
                    <strong>Tidak ada personel yang cocok.</strong>{' '}
                    {adaFilter ? 'Ubah kata kunci atau filter.' : caps?.canImport ? 'Mulai dengan Impor Excel.' : ''}
                  </td>
                </tr>
              ) : (
                data.items.map((p) => (
                  <tr key={p.id} className="sdl-sumda__click" onClick={() => setDetail(p)}>
                    <td>
                      <strong>{p.nama}</strong>
                      {p.perluDilengkapi && <span className="sdl-sumda__flag">Perlu dilengkapi</span>}
                    </td>
                    <td className="is-num">
                      <span className="sdl-sumda__mono">{p.nrp || <span className="sdl-sumda__muted">—</span>}</span>
                    </td>
                    <td className="is-num">
                      <span className="sdl-sumda__mono">{p.nip || <span className="sdl-sumda__muted">—</span>}</span>
                    </td>
                    <td>
                      {p.pangkatLabel ? (
                        <>
                          <span>{p.pangkatLabel}</span>
                          {p.jabatan && <small className="sdl-sumda__sub">{p.jabatan}</small>}
                        </>
                      ) : (
                        p.jabatan || <span className="sdl-sumda__muted">—</span>
                      )}
                    </td>
                    <td>{p.bagian || <span className="sdl-sumda__muted">—</span>}</td>
                    <td>{p.nivelering || <span className="sdl-sumda__muted">—</span>}</td>
                    <td className="is-num">
                      <span className="sdl-sumda__mono">
                        {p.tanggalPensiun ? tgl(p.tanggalPensiun) : 'Belum diisi'}
                      </span>
                      <small className="sdl-sumda__sub">
                        {p.tahap ? <TahapBadge tahap={p.tahap} /> : sisaTeks(p.sisaHari)}
                      </small>
                    </td>
                    <td>
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="sdl-sumda__actions" onClick={(e) => e.stopPropagation()}>
                      {caps?.canUpdate && (
                        <button type="button" className="btn" onClick={() => setForm({ item: p })}>
                          Ubah
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pager={pager} label="personel" />
      </div>
      {detail && (
        <DetailDialog
          p={detail}
          caps={caps}
          onClose={() => setDetail(null)}
          onEdit={(full) => {
            setForm({ item: full })
            setDetail(null)
          }}
          onArchive={() => void arsip(detail)}
        />
      )}
      {form && (
        <PersonelForm
          item={form.item}
          opsi={opsi}
          ranks={ranks}
          bolehTambahOpsi={Boolean(caps?.canManageOpsi)}
          onOpsiBerubah={muatOpsi}
          onClose={() => setForm(null)}
          onSaved={(saved, conflict) => {
            setForm(null)
            if (!conflict) {
              showToast(form.item ? 'Perubahan disimpan.' : 'Personel ditambahkan.')
              setDetail(saved)
            }
            void load()
          }}
        />
      )}
    </section>
  )
}

const JENIS_KARIER_LABEL: Record<string, string> = {
  UKP: 'UKP',
  KGB: 'KGB',
  MUTASI: 'Mutasi',
  PENYESUAIAN_JABATAN: 'Penyesuaian jabatan',
}
const isi = (v: string | null | undefined) => (v ? v : '—')
const tglIsi = (v: string | null | undefined) => (v ? <span className="sdl-sumda__mono">{tgl(v)}</span> : '—')

function DetailDialog({
  p,
  caps,
  onClose,
  onEdit,
  onArchive,
}: {
  p: Personel
  caps: Caps | null
  onClose: () => void
  onEdit: (full: Personel) => void
  onArchive: () => void
}) {
  const [full, setFull] = useState<Personel | null>(null)
  useEffect(() => {
    if (!UUID_RE.test(p.id)) return
    api<{ item: Personel }>(`/personel/${encodeURIComponent(p.id)}`)
      .then((r) => setFull(r.item))
      .catch(() => setFull({ ...p, riwayatKarier: [] }))
  }, [p])
  const x = full ?? p
  const riwayat = full ? (full.riwayatKarier ?? []) : null
  const diklat = full?.riwayatDiklat ?? []
  const kompetensi = full?.kompetensi ?? []
  const cuti = full?.cutiTahunIni ?? null
  const arsip = full && Array.isArray(full.arsip) ? full.arsip : null
  const rows: [string, ReactNode][] = [
    [x.nip ? 'NIP' : 'NRP', <span className="sdl-sumda__mono">{x.nip || x.nrp || '—'}</span>],
    ['Jenis', x.jenis || 'Belum diisi'],
    ['Pangkat / golongan', x.pangkatLabel || '—'],
    ['Jabatan', x.jabatan || '—'],
    ['Nivelering', x.nivelering || '—'],
    ['Bagian', x.bagian || '—'],
    ['Status (penugasan)', x.statusPenugasan || '—'],
    ['Jabatan lama', x.jabatanLama || '—'],
    ['TMT pangkat pertama', tglIsi(x.tmtPangkatPertama)],
    [
      'Tanggal pensiun',
      <span className="sdl-sumda__mono">{x.tanggalPensiun ? tgl(x.tanggalPensiun) : 'Belum diisi'}</span>,
    ],
    ['Status', <StatusBadge status={x.status} />],
  ]
  const sl = SL_KOLOM.filter(([k]) => x[k])
    .map(([k, label]) => `${label}: ${x[k]}`)
    .join(' · ')
  const kepegawaian: [string, ReactNode][] = full
    ? [
        ['Tanggal lahir', tglIsi(full.tanggalLahir)],
        ['Tanda', isi(full.tanda)],
        ['Agama', isi(full.agama)],
        ['Status pernikahan', isi(full.statusPernikahan)],
        ['Pangkat pertama', isi(full.pangkatPertamaLabel || full.pangkatPertama)],
        ['TMT pangkat terakhir', tglIsi(full.tmtPangkatTerakhir)],
        ['TMT MDS', tglIsi(full.tmtMds)],
        ['TMT pangkat perwira', tglIsi(full.tmtPangkatPerwira)],
        ['Tahun dikpol', full.tahunDikpol ? <span className="sdl-sumda__mono">{full.tahunDikpol}</span> : '—'],
        [
          'Lama dinas',
          full.lamaDinas !== null && full.lamaDinas !== undefined ? (
            <span className="sdl-sumda__mono">{full.lamaDinas} tahun</span>
          ) : (
            '—'
          ),
        ],
        ['Dikpol pertama', isi(full.dikpolPertama)],
        ['Dikbang akhir', isi(full.dikbangAkhir)],
        ['Dikum', isi(full.dikum)],
        ['Status dikum', isi(full.dikumStatus)],
        ['Akreditasi dikum', isi(full.dikumAkreditasi)],
        ['Dikjur', isi(full.dikjur)],
        [
          'Percepatan UKP dipakai',
          [full.percepatanDikjurDipakai && 'Dikjur', full.percepatanIjazahDipakai && 'Ijazah']
            .filter(Boolean)
            .join(', ') || '—',
        ],
        ['TMT KGB', tglIsi(full.tmtKgb)],
        ['KGB (MKG)', isi(full.kgb)],
        ['Satyalancana', sl || '—'],
        ['Tanda kehormatan', isi(full.tandaKehormatan)],
      ]
    : []
  return (
    <Shade onClose={onClose} label={`Detail ${x.nama}`}>
      <header>
        <span className="sdl-progar__eyebrow">MASTER PERSONEL</span>
        <h2>{x.nama}</h2>
      </header>
      {x.tahap && (
        <p className="sdl-sumda__notice is-warn">
          <TahapBadge tahap={x.tahap} /> {sisaTeks(x.sisaHari)} menuju tanggal pensiun. Pastikan administrasi pensiun
          disiapkan.
        </p>
      )}
      {x.perluDilengkapi && (
        <p className="sdl-sumda__notice">
          {x.salinan ? 'Data ini disalin dari registry lama. ' : ''}Lengkapi jenis personel dan tanggal pensiun agar
          alert pensiun berjalan.
        </p>
      )}
      <dl className="sdl-sumda__detail">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <section className="sdl-sumda__riwayat" aria-label="Data kepegawaian">
        <strong>Data kepegawaian</strong>
        {full ? (
          <dl className="sdl-sumda__detail">
            {kepegawaian.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="sdl-sumda__muted">Memuat…</p>
        )}
      </section>
      <section className="sdl-sumda__riwayat" aria-label="Riwayat karier dan mutasi">
        <strong>Riwayat karier &amp; mutasi</strong>
        {riwayat === null ? (
          <p className="sdl-sumda__muted">Memuat…</p>
        ) : riwayat.length === 0 ? (
          <p className="sdl-sumda__muted">Belum ada pengajuan.</p>
        ) : (
          <ol>
            {riwayat.map((r) => (
              <li key={r.id}>
                <span className="sdl-sumda__mono">{tgl(r.tanggalEfektif || r.tanggalUsulan)}</span>
                <span>
                  {JENIS_KARIER_LABEL[r.jenis] ?? r.jenis} · {r.ringkas}
                </span>
                <span className="sdl-sumda__muted">{r.status}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
      {riwayat !== null && (
        <section className="sdl-sumda__riwayat" aria-label="Riwayat diklat">
          <strong>Riwayat diklat</strong>
          {diklat.length === 0 ? (
            <p className="sdl-sumda__muted">Belum pernah tercatat sebagai peserta.</p>
          ) : (
            <ol>
              {diklat.map((r) => (
                <li key={r.pesertaId}>
                  <span className="sdl-sumda__mono">{r.tanggalMulai ? tgl(r.tanggalMulai) : '—'}</span>
                  <span>
                    {r.nama} · {r.jenis}
                  </span>
                  <span className="sdl-sumda__muted">{r.status === 'Selesai' ? r.hasil : r.status}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
      {riwayat !== null && (
        <section className="sdl-sumda__riwayat" aria-label="Kompetensi">
          <strong>Kompetensi</strong>
          {kompetensi.length === 0 ? (
            <p className="sdl-sumda__muted">Belum ada kompetensi tercatat.</p>
          ) : (
            <ol>
              {kompetensi.map((k) => (
                <li key={k.id}>
                  <span className="sdl-sumda__mono">{k.berlakuSampai ? tgl(k.berlakuSampai) : 'Tanpa batas'}</span>
                  <span>
                    {k.nama} · {k.kategori}
                  </span>
                  <span className={k.tahap ? 'sdl-sumda__flag' : 'sdl-sumda__muted'}>
                    {k.tahap === 'KEDALUWARSA' ? 'Kedaluwarsa' : (k.tahap ?? '')}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
      {cuti && (
        <section className="sdl-sumda__riwayat" aria-label="Cuti tahun ini">
          <strong>
            Cuti {cuti.tahun} · jatah tahunan terpakai {cuti.terpakai} dari {cuti.jatah}, sisa {cuti.sisa}
            {cuti.dalamProses ? ` (${cuti.dalamProses} hari dalam proses)` : ''}
          </strong>
          {cuti.items.length === 0 ? (
            <p className="sdl-sumda__muted">Belum ada cuti tahun ini.</p>
          ) : (
            <ol>
              {cuti.items.map((c) => (
                <li key={c.id}>
                  <span className="sdl-sumda__mono">{tgl(c.tanggalMulai)}</span>
                  <span>
                    {JENIS_CUTI[c.jenis] ?? c.jenis} · {c.jumlahHari} hari
                  </span>
                  <span className="sdl-sumda__muted">{c.status}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
      {riwayat !== null && arsip !== null && (
        <section className="sdl-sumda__riwayat" aria-label="Arsip dokumen">
          <strong>Arsip dokumen</strong>
          {arsip.length === 0 ? (
            <p className="sdl-sumda__muted">Belum ada arsip dokumen yang menautkan personel ini.</p>
          ) : (
            <ol>
              {arsip.map((a) => (
                <li key={a.id}>
                  <span className="sdl-sumda__mono">{tgl(a.tanggal)}</span>
                  <span>
                    {a.perihal}
                    {a.nomor ? ` · ${a.nomor}` : ''}
                    {a.kerahasiaan === 'TERBATAS' ? ' · Terbatas' : ''}
                  </span>
                  <span className="sdl-sumda__muted">
                    {a.status}
                    {a.tahapRetensi ? ' · retensi' : ''}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
      <footer>
        {caps?.canArchive && (
          <button type="button" className="btn sdl-progar__danger" onClick={onArchive}>
            Arsipkan
          </button>
        )}
        <span className="sdl-sumda__grow" />
        <button type="button" className="btn" onClick={onClose}>
          Tutup
        </button>
        {caps?.canUpdate && (
          <button type="button" className="btn primary" disabled={!full} onClick={() => full && onEdit(full)}>
            Ubah data
          </button>
        )}
      </footer>
    </Shade>
  )
}

function saranPensiun(lahir: string, usia: number) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(lahir)
  if (!m) return ''
  const th = Number(m[1]) + usia
  if (th < 2000 || th > 2100) return ''
  const kabisat = (th % 4 === 0 && th % 100 !== 0) || th % 400 === 0
  const hari = m[2] === '02' && m[3] === '29' && !kabisat ? '28' : m[3]
  return `${th}-${m[2]}-${hari}`
}

const ISIAN_KOSONG = {
  nrp: '',
  nip: '',
  nama: '',
  jenis: 'Polri' as '' | 'Polri' | 'PNS',
  pangkat: '',
  jabatan: '',
  nivelering: '',
  bagian: '',
  tmtPangkatPertama: '',
  tanggalPensiun: '',
  status: 'Aktif' as Status,
  tanggalLahir: '',
  tanda: '',
  agama: '',
  pangkatPertama: '',
  tmtPangkatTerakhir: '',
  tmtMds: '',
  tmtPangkatPerwira: '',
  dikpolPertama: '',
  dikbangAkhir: '',
  dikum: '',
  tmtKgb: '',
  kgb: '',
  tandaKehormatan: '',
  sl8: '',
  sl16: '',
  sl24: '',
  sl25: '',
  sl32: '',
  statusPernikahan: '',
  dikumStatus: '',
  dikumAkreditasi: '',
  dikjur: '',
  percepatanDikjurDipakai: false,
  percepatanIjazahDipakai: false,
  statusPenugasan: '',
  jabatanLama: '',
}
type Isian = typeof ISIAN_KOSONG
type KunciTeks = { [K in keyof Isian]: Isian[K] extends string ? K : never }[keyof Isian]
type KunciPenanda = 'percepatanDikjurDipakai' | 'percepatanIjazahDipakai'
const STATUS_DIKUM = ['Dinas', 'Non Dinas']
const AKREDITASI = ['A', 'B', 'C']
function isianDari(p: Personel): Isian {
  const out = { ...ISIAN_KOSONG }
  for (const k of Object.keys(out) as (keyof Isian)[]) {
    const v = (p as Record<string, unknown>)[k]
    if (typeof v === 'string' && typeof out[k] === 'string') (out as unknown as Record<string, string>)[k] = v
    else if (typeof v === 'boolean' && typeof out[k] === 'boolean') (out as unknown as Record<string, boolean>)[k] = v
  }
  if (!out.jenis) out.jenis = 'Polri'
  return out
}

function PersonelForm({
  item,
  opsi,
  ranks,
  bolehTambahOpsi,
  onOpsiBerubah,
  onClose,
  onSaved,
}: {
  item: Personel | null
  opsi: OpsiPersonel | null
  ranks: Rank[]
  bolehTambahOpsi: boolean
  onOpsiBerubah: () => void
  onClose: () => void
  onSaved: (p: Personel | null, conflict?: boolean) => void
}) {
  const [asal, setAsal] = useState<Personel | null>(item && item.tanda !== undefined ? item : null)
  const [v, setV] = useState<Isian>(() => (asal ? isianDari(asal) : ISIAN_KOSONG))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [jenisNomor, setJenisNomor] = useState<'NRP' | 'NIP'>(() => (asal?.nip ? 'NIP' : 'NRP'))
  useEffect(() => {
    if (!item || asal) return
    api<{ item: Personel }>(`/personel/${encodeURIComponent(item.id)}`)
      .then((r) => {
        setAsal(r.item)
        setV(isianDari(r.item))
        setJenisNomor(r.item.nip ? 'NIP' : 'NRP')
      })
      .catch((e) => setError((e as Error).message))
  }, [item, asal])
  const siap = !item || asal !== null
  const set = (k: KunciTeks) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  const dipantau = v.status === 'Aktif'
  const opsiPangkat =
    v.jenis === 'PNS'
      ? GOLONGAN_PNS.map((g) => ({ value: g, label: `Golongan ${g}` }))
      : ranks.map((r) => ({ value: r.code, label: `${r.shortName} — ${r.fullName}` }))
  const tambahanPP =
    v.jenis === 'PNS' ? (opsi?.pangkatPertamaTambahan ?? []).map((o) => ({ value: o.name, label: o.name })) : []
  const opsiDari = (k: 'pangkat' | 'pangkatPertama') =>
    k === 'pangkatPertama' ? [...opsiPangkat, ...tambahanPP] : opsiPangkat
  const lamaTetap = (k: 'pangkat' | 'pangkatPertama') =>
    asal && asal[k] && !opsiDari(k).some((o) => o.value === asal[k]) && v[k] === asal[k] && v.jenis === asal.jenis
  const usia = opsi?.usiaPensiun ?? 60
  const saran = saranPensiun(v.tanggalLahir, usia)
  const kunciNomor = jenisNomor === 'NIP' ? 'nip' : 'nrp'
  const nomor = v[kunciNomor].trim()
  const nomorLama = asal ? asal[kunciNomor] : ''
  const formatNomor = jenisNomor === 'NIP' ? /^\d{18}$/ : /^\d{8,18}$/
  const nomorLamaTetap = nomor !== '' && nomor === nomorLama && !formatNomor.test(nomor)
  const gantiJenisNomor = (j: 'NRP' | 'NIP') => {
    if (j === jenisNomor) return
    setJenisNomor(j)
    setV((s) => ({ ...s, nrp: '', nip: '' }))
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || !siap) return
    if (!nomor) return setError(`${jenisNomor} wajib diisi.`)
    if (!nomorLamaTetap && !formatNomor.test(nomor))
      return setError(jenisNomor === 'NIP' ? 'NIP harus tepat 18 angka.' : 'NRP harus angka saja, 8 sampai 18 digit.')
    if (v.nama.trim().length < 3) return setError('Nama lengkap wajib diisi (minimal 3 karakter).')
    if (dipantau && !v.tanggalPensiun) return setError('Tanggal pensiun wajib diisi untuk personel Aktif.')
    setBusy(true)
    setError('')
    const isi = { ...v, nrp: jenisNomor === 'NRP' ? nomor : '', nip: jenisNomor === 'NIP' ? nomor : '' }
    try {
      const r = item
        ? await api<{ item: Personel }>(`/personel/${item.id}`, 'PATCH', { ...isi, version: asal!.version })
        : await api<{ item: Personel }>('/personel', 'POST', isi)
      onSaved(r.item)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'version_conflict') {
        showToast(err.message, 'error')
        onSaved(null, true)
        return
      }
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const pangkatSelect = (k: 'pangkat' | 'pangkatPertama', label: string) => (
    <label>
      <span>{label}</span>
      <select value={v[k]} onChange={set(k)}>
        <option value="">— Belum dipilih —</option>
        {lamaTetap(k) && (
          <option value={asal![k]}>
            {(k === 'pangkat' ? asal!.pangkatLabel : asal!.pangkatPertamaLabel) || asal![k]} (data lama)
          </option>
        )}
        {k === 'pangkatPertama' && tambahanPP.length > 0 ? (
          <>
            <optgroup label="Golongan">
              {opsiPangkat.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Tambahan (Master Data)">
              {tambahanPP.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </optgroup>
          </>
        ) : (
          opsiPangkat.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))
        )}
      </select>
    </label>
  )
  const pilih = (k: KunciTeks, label: string, nilai: string[]) => (
    <label>
      <span>{label}</span>
      <select value={v[k]} onChange={set(k)}>
        <option value="">— Kosong —</option>
        {nilai.map((n) => (
          <option key={n}>{n}</option>
        ))}
      </select>
    </label>
  )
  const tanggal = (k: KunciTeks, label: string) => (
    <label>
      <span>{label}</span>
      <input type="date" min="1940-01-01" max="2100-12-31" value={v[k]} onChange={set(k)} />
    </label>
  )
  const teks = (k: KunciTeks, label: string, max: number) => (
    <label>
      <span>{label}</span>
      <input value={v[k]} maxLength={max} onChange={set(k)} />
    </label>
  )
  const penanda = (k: KunciPenanda, label: string) => (
    <label className="sdl-sumda__check">
      <input type="checkbox" checked={v[k]} onChange={(e) => setV((s) => ({ ...s, [k]: e.target.checked }))} /> {label}
    </label>
  )
  const saranNivelering = [...new Set([...(opsi?.ukp?.eselon ?? []), ...(opsi?.filter.nivelering ?? [])])]
  const pilihLama = (k: 'dikumStatus' | 'dikumAkreditasi', label: string, nilai: string[]) =>
    pilih(k, label, asal?.[k] && !nilai.includes(asal[k]!) ? [asal[k]!, ...nilai] : nilai)
  const kgbMaks = v.kgb.trim().toUpperCase().replace(/\s+/g, ' ') === 'SUDAH MAKSIMAL'
  const kgbSah =
    v.kgb.trim() === '' ||
    kgbMaks ||
    (/^\d{1,2}( ?(TAHUN|THN|TH))?$/i.test(v.kgb.trim()) && Number(v.kgb.trim().match(/^\d+/)![0]) <= 40)
  const kgbIsian = (
    <>
      <label>
        <span>KGB (MKG, tahun)</span>
        <input
          inputMode="numeric"
          value={kgbMaks ? '' : v.kgb}
          disabled={kgbMaks}
          maxLength={20}
          placeholder={kgbMaks ? 'Sudah maksimal' : 'mis. 8'}
          onChange={set('kgb')}
          aria-invalid={!kgbSah && v.kgb !== (asal?.kgb ?? '')}
        />
        {!kgbSah &&
          (v.kgb === (asal?.kgb ?? '') ? (
            <small>Format lama, boleh dipertahankan. Bila diubah, isi angka MKG 0–40.</small>
          ) : (
            <small className="sdl-kgb__salah" role="alert">
              Isi angka MKG 0–40 (mis. 8) atau centang "KGB sudah maksimal".
            </small>
          ))}
      </label>
      <label className="sdl-sumda__check sdl-kgb__maks-personel">
        <input
          type="checkbox"
          checked={kgbMaks}
          onChange={(e) => setV((s) => ({ ...s, kgb: e.target.checked ? 'SUDAH MAKSIMAL' : '' }))}
        />{' '}
        KGB sudah maksimal
      </label>
    </>
  )

  return (
    <Shade onClose={onClose} label={item ? 'Ubah personel' : 'Tambah personel'} busy={busy}>
      <form onSubmit={(e) => void submit(e)} className="sdl-sumda__form">
        <header>
          <span className="sdl-progar__eyebrow">MASTER PERSONEL</span>
          <h2>{item ? 'Ubah data personel' : 'Tambah personel'}</h2>
          <p>Isian bertanda * wajib. Tanggal pensiun dipakai untuk alert H-60 sampai jatuh tempo.</p>
        </header>
        {!siap ? (
          <p className="sdl-sumda__muted" aria-live="polite">
            Memuat data personel…
          </p>
        ) : (
          <>
            <div className="sdl-progar__fields sdl-sumda__grid">
              <fieldset className="sdl-sumda__nomor">
                <legend>
                  Nomor identitas<b aria-hidden="true"> *</b>
                </legend>
                <div className="sdl-sumber__modes" role="radiogroup" aria-label="Jenis nomor identitas">
                  {(['NRP', 'NIP'] as const).map((j) => (
                    <label key={j} className={jenisNomor === j ? 'is-on' : undefined}>
                      <input
                        type="radio"
                        name="sumda-jenis-nomor"
                        checked={jenisNomor === j}
                        onChange={() => gantiJenisNomor(j)}
                      />
                      {j}
                    </label>
                  ))}
                </div>
                <input
                  aria-label={jenisNomor}
                  className="sdl-sumda__mono"
                  value={v[kunciNomor]}
                  maxLength={64}
                  inputMode="numeric"
                  autoComplete="off"
                  autoFocus
                  onChange={set(kunciNomor)}
                />
                <small>
                  {nomorLamaTetap
                    ? 'Format lama, boleh dipertahankan selama tidak diubah.'
                    : jenisNomor === 'NIP'
                      ? 'Tepat 18 angka.'
                      : 'Angka saja, 8–18 digit.'}
                </small>
              </fieldset>
              <label>
                <span>
                  Nama lengkap dan gelar<b aria-hidden="true"> *</b>
                </span>
                <input value={v.nama} maxLength={200} onChange={set('nama')} />
              </label>
              <label>
                <span>
                  Jenis personel<b aria-hidden="true"> *</b>
                </span>
                <select
                  value={v.jenis}
                  onChange={(e) =>
                    setV((s) => ({ ...s, jenis: e.target.value as 'Polri' | 'PNS', pangkat: '', pangkatPertama: '' }))
                  }
                >
                  <option>Polri</option>
                  <option>PNS</option>
                </select>
              </label>
              {pangkatSelect('pangkat', v.jenis === 'PNS' ? 'Golongan' : 'Pangkat')}
              <PilihMaster
                set="jabatan"
                label="Jabatan"
                nilai={v.jabatan}
                lama={asal?.jabatan ?? ''}
                opsi={opsi?.jabatan ?? []}
                bolehTambah={bolehTambahOpsi}
                onOpsiBerubah={onOpsiBerubah}
                onChange={(n) => setV((s) => ({ ...s, jabatan: n }))}
              />
              <label>
                <span>Nivelering</span>
                <input value={v.nivelering} maxLength={100} list="sumda-nivelering" onChange={set('nivelering')} />
                <datalist id="sumda-nivelering">
                  {saranNivelering.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
                <small>Eselon jabatan, mis. III.B.1 — dipakai cek syarat eselon UKP perwira.</small>
              </label>
              <PilihMaster
                set="bagian"
                label="Bagian"
                nilai={v.bagian}
                lama={asal?.bagian ?? ''}
                opsi={opsi?.bagian ?? []}
                bolehTambah={bolehTambahOpsi}
                onOpsiBerubah={onOpsiBerubah}
                onChange={(n) => setV((s) => ({ ...s, bagian: n }))}
              />
              <label>
                <span>
                  Status<b aria-hidden="true"> *</b>
                </span>
                <select value={v.status} onChange={set('status')}>
                  {STATUS.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <small>Hanya personel Aktif yang dipantau alert pensiun.</small>
              </label>
              {tanggal('tmtPangkatPertama', 'TMT pangkat pertama')}
              <label>
                <span>Tanggal lahir</span>
                <input
                  type="date"
                  min="1940-01-01"
                  max="2100-12-31"
                  value={v.tanggalLahir}
                  onChange={(e) => {
                    const lahir = e.target.value
                    const otomatis = saranPensiun(lahir, usia)
                    setV((s) => ({ ...s, tanggalLahir: lahir, tanggalPensiun: otomatis || s.tanggalPensiun }))
                  }}
                />
              </label>
              <label>
                <span>Tanggal pensiun{dipantau && <b aria-hidden="true"> *</b>}</span>
                <input
                  type="date"
                  min="2000-01-01"
                  max="2100-12-31"
                  value={v.tanggalPensiun}
                  onChange={set('tanggalPensiun')}
                />
                {saran && saran === v.tanggalPensiun && (
                  <small>Otomatis: tanggal lahir + {usia} tahun. Bisa dikoreksi bila SK berbeda.</small>
                )}
                {saran && saran !== v.tanggalPensiun && (
                  <small>
                    Dikoreksi manual (hitungan otomatis <span className="sdl-sumda__mono">{tgl(saran)}</span>).{' '}
                    <button
                      type="button"
                      className="sdl-sumda__link"
                      onClick={() => setV((s) => ({ ...s, tanggalPensiun: saran }))}
                    >
                      Kembalikan ke otomatis
                    </button>
                  </small>
                )}
              </label>
            </div>
            <details className="sdl-sumda__lipat" open={Boolean(item)}>
              <summary>Data kepegawaian lainnya</summary>
              <div className="sdl-progar__fields sdl-sumda__grid">
                {pangkatSelect('pangkatPertama', 'Pangkat pertama')}
                {tanggal('tmtPangkatTerakhir', 'TMT pangkat terakhir')}
                {tanggal('tmtMds', 'TMT MDS')}
                {tanggal('tmtPangkatPerwira', 'TMT pangkat perwira')}
                <PilihMaster
                  label="Dikpol pertama"
                  nilai={v.dikpolPertama}
                  lama={asal?.dikpolPertama ?? ''}
                  opsi={opsi?.dikpol ?? []}
                  onChange={(n) => setV((s) => ({ ...s, dikpolPertama: n }))}
                />
                <PilihMaster
                  label="Dikbang akhir"
                  nilai={v.dikbangAkhir}
                  lama={asal?.dikbangAkhir ?? ''}
                  opsi={opsi?.dikbang ?? []}
                  onChange={(n) => setV((s) => ({ ...s, dikbangAkhir: n }))}
                />
                <PilihMaster
                  label="Dikum"
                  nilai={v.dikum}
                  lama={asal?.dikum ?? ''}
                  opsi={opsi?.dikum ?? []}
                  onChange={(n) => setV((s) => ({ ...s, dikum: n }))}
                />
                {pilihLama('dikumStatus', 'Status dikum (S2/S3)', opsi?.ukp?.statusDikum ?? STATUS_DIKUM)}
                {pilihLama('dikumAkreditasi', 'Akreditasi dikum', opsi?.ukp?.akreditasi ?? AKREDITASI)}
                {teks('dikjur', 'Dikjur', 100)}
                {teks('statusPenugasan', 'Status (penugasan, mis. NKRI 12)', 30)}
                {teks('jabatanLama', 'Jabatan lama', 200)}
                {v.jenis !== 'PNS' && (
                  <div className="sdl-sumda__wide sdl-sumda__penanda" role="group" aria-labelledby="sumda-cepat-h">
                    <span id="sumda-cepat-h" className="sdl-sumda__sl-judul">
                      Percepatan UKP bintara sudah dipakai
                    </span>
                    {penanda('percepatanDikjurDipakai', 'Percepatan Dikjur (6 bulan)')}
                    {penanda('percepatanIjazahDipakai', 'Percepatan ijazah (12 bulan)')}
                    <small>
                      Centang bila percepatan sudah dipakai pada kenaikan pangkat sebelumnya; prediksi tidak lagi
                      memakainya.
                    </small>
                  </div>
                )}
                {tanggal('tmtKgb', 'TMT KGB')}
                {kgbIsian}
                {pilih('tanda', 'Polwan / PNS wanita', TANDA)}
                <PilihMaster
                  label="Agama"
                  nilai={v.agama}
                  lama={asal?.agama ?? ''}
                  opsi={opsi?.agama ?? AGAMA.map((n) => ({ code: n, name: n }))}
                  onChange={(n) => setV((s) => ({ ...s, agama: n }))}
                />
                <small className="sdl-sumda__wide sdl-sumda__petunjuk">
                  Pilihan Agama, Dikpol, Dikbang, Dikum, dan pangkat pertama tambahan (PNS) dikelola Superadmin di
                  Master Data.
                </small>
                {pilih('statusPernikahan', 'Status pernikahan', PERNIKAHAN)}
                <label className="sdl-sumda__wide">
                  <span>Tanda kehormatan</span>
                  <input value={v.tandaKehormatan} maxLength={300} onChange={set('tandaKehormatan')} />
                </label>
                <div className="sdl-sumda__wide sdl-sumda__sl" role="group" aria-labelledby="sumda-sl-h">
                  <span id="sumda-sl-h" className="sdl-sumda__sl-judul">
                    Satyalancana
                  </span>
                  {SL_KOLOM.map(([k, label]) => (
                    <label key={k}>
                      <span>{label}</span>
                      <select value={v[k]} onChange={set(k)}>
                        <option value="">—</option>
                        {SL.map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </div>
            </details>
          </>
        )}
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="btn primary" disabled={busy || !siap}>
            {busy ? 'Menyimpan…' : item ? 'Simpan perubahan' : 'Simpan'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}

function PilihMaster({
  set,
  label,
  nilai,
  lama,
  opsi,
  bolehTambah = false,
  onOpsiBerubah,
  onChange,
}: {
  set?: 'jabatan' | 'bagian'
  label: string
  nilai: string
  lama: string
  opsi: { code: string; name: string }[]
  bolehTambah?: boolean
  onOpsiBerubah?: () => void
  onChange: (nama: string) => void
}) {
  const [tambah, setTambah] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [galat, setGalat] = useState('')
  const lamaDiLuar = lama && !opsi.some((o) => o.name === lama)
  async function simpan() {
    const nama = (tambah ?? '').trim()
    if (!set) return
    if (nama.length < 2) {
      setGalat('Minimal 2 karakter.')
      return
    }
    setBusy(true)
    setGalat('')
    try {
      const r = await api<{ item: { code: string; name: string } }>(`/personel/opsi/${set}`, 'POST', { name: nama })
      onOpsiBerubah?.()
      onChange(r.item.name)
      setTambah(null)
    } catch (e) {
      setGalat((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <label>
      <span>{label}</span>
      {tambah === null ? (
        <>
          <select
            value={nilai}
            onChange={(e) => (e.target.value === '__tambah' ? setTambah('') : onChange(e.target.value))}
          >
            <option value="">— Belum dipilih —</option>
            {lamaDiLuar && <option value={lama}>{lama} (data lama)</option>}
            {opsi.map((o) => (
              <option key={o.code} value={o.name}>
                {o.name}
              </option>
            ))}
            {bolehTambah && set && <option value="__tambah">+ Tambah {label.toLowerCase()} baru…</option>}
          </select>
        </>
      ) : (
        <span className="sdl-sumda__tambah">
          <input
            value={tambah}
            maxLength={120}
            autoFocus
            aria-label={`Nama ${label.toLowerCase()} baru`}
            onChange={(e) => setTambah(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void simpan()
              }
              if (e.key === 'Escape') {
                e.stopPropagation()
                setTambah(null)
              }
            }}
          />
          <button type="button" className="btn" disabled={busy} onClick={() => void simpan()}>
            Tambah
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => {
              setTambah(null)
              setGalat('')
            }}
          >
            Batal
          </button>
        </span>
      )}
      {galat && (
        <small className="sdl-sumda__galat" role="alert">
          {galat}
        </small>
      )}
    </label>
  )
}

type AlertResp = { ringkas: Record<Tahap, number>; belumDitinjau: number; items: Alert[] }

function PensiunView({ onNavigate, onLost }: { onNavigate: SumdaNav; onLost: () => void }) {
  const caps = useCaps()
  const [filter, setFilter] = useState<Tahap | ''>('')
  const [data, setData] = useState<AlertResp | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setData(await api<AlertResp>(`/pensiun/alert${filter ? `?tahap=${filter}` : ''}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [filter, onLost])
  useEffect(() => {
    void load()
  }, [load])

  const belum = (data?.items ?? []).filter((a) => !a.ditinjau)
  async function tinjau(list: Alert[]) {
    if (!list.length || busy) return
    if (
      list.length > 1 &&
      !(await confirmDialog(
        `Tandai ${list.length} alert yang tampil sebagai sudah ditinjau? Tanda ini berlaku untuk seluruh Subbagsumda.`,
        { confirmLabel: 'Tandai ditinjau' },
      ))
    )
      return
    setBusy(true)
    try {
      for (let i = 0; i < list.length; i += 200) {
        await api('/pensiun/alert/tinjau', 'POST', {
          items: list
            .slice(i, i + 200)
            .map((a) => ({ personelId: a.personel.id, tahap: a.tahap, tanggalPensiun: a.personel.tanggalPensiun })),
        })
      }
      showToast(list.length > 1 ? `${list.length} alert ditandai ditinjau.` : 'Alert ditandai ditinjau.')
    } catch (e) {
      showToast((e as Error).message, 'error')
    } finally {
      setBusy(false)
      void load()
    }
  }

  return (
    <section className="sdl-sumda">
      <nav className="sdl-sumda__tabs" aria-label="Saring tahap">
        <button
          type="button"
          className={filter === '' ? 'is-on' : ''}
          aria-pressed={filter === ''}
          onClick={() => setFilter('')}
        >
          Semua <span>{data ? Object.values(data.ringkas).reduce((s, n) => s + n, 0) : '–'}</span>
        </button>
        {TAHAP.map((t) => (
          <button
            key={t.key}
            type="button"
            className={filter === t.key ? 'is-on' : ''}
            aria-pressed={filter === t.key}
            title={t.rentang}
            onClick={() => setFilter(t.key)}
          >
            {t.key === 'JATUH_TEMPO' ? 'Jatuh tempo' : `${t.key} · ${t.label}`}{' '}
            <span>{data?.ringkas[t.key] ?? '–'}</span>
          </button>
        ))}
      </nav>
      <p className="sdl-sumda__rule">
        Tahap dihitung otomatis dari tanggal pensiun personel Aktif: H-60 (31–60 hari), H-30 (15–30), H-14 (8–14), H-7
        (1–7), Jatuh tempo (hari ini atau terlewat). Tahap baru menggantikan tahap sebelumnya dan muncul lagi sebagai
        belum ditinjau.
      </p>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      <div className="panel table-panel">
        <div className="sdl-sumda__panelhead">
          <span>{data ? `${data.items.length} alert ditampilkan · ${belum.length} belum ditinjau` : 'Memuat…'}</span>
          {caps?.canReview && belum.length > 0 && (
            <button type="button" className="btn" disabled={busy} onClick={() => void tinjau(belum)}>
              Tinjau semua yang tampil ({belum.length})
            </button>
          )}
        </div>
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table">
            <thead>
              <tr>
                <th>Personel</th>
                <th>Bagian</th>
                <th className="is-num">Tanggal pensiun</th>
                <th>Tahap</th>
                <th className="is-num">Hitung mundur</th>
                <th>Tinjau</th>
              </tr>
            </thead>
            <tbody>
              {data && data.items.length === 0 && (
                <tr>
                  <td colSpan={6} className="sdl-sumda__empty">
                    <strong>Tidak ada alert{filter ? ' pada tahap ini' : ''}.</strong> Personel yang pensiun lebih dari
                    60 hari lagi belum masuk daftar.
                  </td>
                </tr>
              )}
              {data?.items.map((a) => (
                <tr key={a.personel.id}>
                  <td>
                    <button
                      type="button"
                      className="sdl-sumda__rowlink"
                      onClick={() => onNavigate('personel', { recordID: a.personel.id })}
                    >
                      <NamaSel p={a.personel} />
                    </button>
                  </td>
                  <td>{a.personel.bagian || <span className="sdl-sumda__muted">—</span>}</td>
                  <td className="is-num sdl-sumda__mono">{tgl(a.personel.tanggalPensiun)}</td>
                  <td>
                    <TahapBadge tahap={a.tahap} />
                  </td>
                  <td className="is-num sdl-sumda__mono">{sisaTeks(a.sisaHari)}</td>
                  <td>
                    {a.ditinjau ? (
                      <span className="sdl-sumda__done">
                        Ditinjau
                        <small>
                          {a.ditinjau.oleh} · {waktu(a.ditinjau.pada)}
                        </small>
                      </span>
                    ) : caps?.canReview ? (
                      <button type="button" className="btn" disabled={busy} onClick={() => void tinjau([a])}>
                        Tandai tinjau
                      </button>
                    ) : (
                      <span className="sdl-sumda__flag">Belum</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}
