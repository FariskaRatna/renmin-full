import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  BarisBerkasBaru,
  BarisVersi,
  DaftarPeristiwa,
  Field,
  Kaki,
  PilihBerkas,
  TIPE,
  TarikDialog,
  acceptTipe,
  bisaPratinjau,
  extCocok,
  keBerkasBaru,
  labelTipe,
  namaAman,
  panjang,
  ukuran,
  waktu,
  type BerkasBaru,
  type GantiBerkas,
  type Halaman,
  type Peristiwa,
  type Pratinjau,
  type Versi,
} from './BinfungBersama'
import { LampiranPreview } from '../umum/LampiranPreview'
import { ApiError, Shade, TidakTersedia, UUID_RE, makeApi } from '../subbagsumda/SumdaBersama'
import { showToast } from '../umum/UIFeedback'
import '../subbagren/Progar.css'
import '../subbagsumda/SumdaPersonel.css'
import '../subbagsumda/SumdaKarier.css'
import '../subbagsumda/SumdaPengadaan.css'
import './BinfungPerkasatfung.css'
import './BinfungSpip.css'

type Opsi = { kode: string; label: string }
type Caps = {
  canRead: boolean
  canManage: boolean
  canMaster: boolean
  klasifikasi: Opsi[]
  jenisOrganisasi: Opsi[]
  tipe: string[]
  maksUkuran: number
  maksBerkas: number
  maksBerkasTotal: number
  maksVersi: number
  tahunMin: number
  tahunMax: number
  tahunBerjalan: number
}
type Org = {
  id: string
  nama: string
  jenis: string
  jenisLabel: string
  urutan: number
  aktif: boolean
  version: number
}
type Butir = { id: string; nomor: number; teks: string; aktif: boolean; version: number }
type Uraian = {
  id: string
  kode: string
  judul: string
  urutan: number
  aktif: boolean
  version: number
  butir: Butir[]
}
type ButirRingkas = {
  id: string
  nomor: number
  teks: string
  aktif: boolean
  jumlahKegiatan: number
  jumlahBerkas: number
}
type UraianRingkas = { id: string; kode: string; judul: string; aktif: boolean; butir: ButirRingkas[] }
type Ringkasan = {
  tahun: number
  organisasi: { id: string; nama: string; jenis: string; jenisLabel: string; aktif: boolean }
  uraian: UraianRingkas[]
}
type Kegiatan = {
  id: string
  tahun: number
  organisasiId: string
  organisasiNama: string
  butirId: string
  butirNomor: number
  uraianId: string
  uraianKode: string
  nama: string
  klasifikasi: string
  klasifikasiLabel: string
  jumlahBerkas: number
  ditarik: boolean
  ditarikAt: string | null
  ditarikAlasan: string
  ditarikByName: string
  version: number
  createdAt: string
  createdByName: string
  updatedAt: string
  updatedByName: string
}
type BerkasK = {
  id: string
  ditarik: boolean
  ditarikAt: string | null
  ditarikAlasan: string
  ditarikByName: string
  createdAt: string
  jumlahVersi: number
  versiTerbaru: Versi
}
type Detail = { item: Kegiatan; berkas: BerkasK[] }
type Pilihan = { uraian: UraianRingkas; butir: ButirRingkas }
export type NavSpip = (o?: { tab?: string; recordID?: string }) => void

const BASE = '/api/v1/subbagbinfung/spip'
const TIDAK_TERSEDIA = 'Modul SPIP tidak tersedia di server saat ini.'
const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian belum lengkap atau tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  not_found: 'Data tidak ditemukan.',
  sudah_ditarik: 'Data ini sudah dihapus sebelumnya.',
  version_conflict: 'Data sudah berubah sejak terakhir dimuat. Data dimuat ulang; periksa lalu ulangi.',
  master_nonaktif: 'Organisasi, uraian, atau butir yang dipilih sudah dinonaktifkan. Pilih yang aktif.',
  master_terpakai: 'Sudah dipakai oleh kegiatan (atau masih punya butir), jadi tidak bisa dihapus. Nonaktifkan saja.',
  nama_sudah_dipakai: 'Nama organisasi itu sudah ada.',
  kode_sudah_dipakai: 'Kode uraian itu sudah ada.',
  nomor_sudah_dipakai: 'Nomor butir itu sudah ada di uraian ini.',
  batas_master: 'Batas jumlah daftar sudah tercapai.',
  batas_kegiatan: 'Batas jumlah kegiatan untuk butir ini sudah tercapai.',
  batas_berkas: 'Batas berkas untuk kegiatan ini sudah tercapai (berkas aktif, atau total termasuk yang dihapus).',
  batas_versi: 'Batas versi untuk berkas ini sudah tercapai.',
  invalid_file_type:
    'Isi berkas tidak sesuai jenisnya atau rusak. Terima: PDF (tidak terkunci kata sandi), JPG, PNG, Word, Excel, PowerPoint tanpa makro.',
  file_too_large: 'Berkas lebih dari 10 MB.',
  one_file_required: 'Unggah tepat satu berkas.',
  evidence_encryption_unavailable: 'Penyimpanan berkas aman sedang tidak tersedia. Hubungi admin sistem.',
  evidence_integrity_failure: 'Berkas tidak lolos pemeriksaan keutuhan. Hubungi admin sistem.',
  file_storage_unavailable: 'Penyimpanan berkas sedang tidak tersedia. Coba beberapa saat lagi.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}
const api = makeApi(ERRORS, TIDAK_TERSEDIA, BASE)
const enc = encodeURIComponent
const kode = (e: unknown) => (e instanceof ApiError ? e.code : '')
const MUAT_ULANG = ['version_conflict', 'sudah_ditarik', 'not_found']
const LABEL_FIELD: Record<string, string> = {
  nama: 'Nama kegiatan',
  klasifikasi: 'Klasifikasi',
  tahun: 'Tahun',
  organisasi: 'Organisasi',
  butir: 'Butir',
  alasan: 'Alasan',
}
const urlBerkas = (kegId: string, bid: string, versi: number | 'terbaru') =>
  `${BASE}/kegiatan/${enc(kegId)}/berkas/${enc(bid)}/versi/${versi}/berkas`
const labelButir = (kodeUraian: string, nomor: number) => `${kodeUraian} · butir ${nomor}`

export default function BinfungSpip({
  tab,
  initialID,
  onNavigate,
}: {
  tab?: string
  initialID?: string
  onNavigate: NavSpip
}) {
  const [caps, setCaps] = useState<Caps | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const lost = useCallback(() => setUnavailable(true), [])
  useEffect(() => {
    api<Caps>('/capabilities')
      .then(setCaps)
      .catch((e) => {
        if (e instanceof TidakTersedia) lost()
        else showToast((e as Error).message, 'error')
      })
  }, [lost])
  if (unavailable)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice is-warn" role="alert">
          <strong>{TIDAK_TERSEDIA}</strong>
          <p>Data tidak hilang; coba lagi beberapa saat lagi atau hubungi admin sistem.</p>
        </div>
      </section>
    )
  if (!caps)
    return (
      <p className="sdl-sumda__muted" aria-live="polite">
        Memuat…
      </p>
    )
  if (!caps.canRead && !caps.canMaster)
    return (
      <section className="sdl-sumda">
        <div className="panel sdl-sumda__notice" role="note">
          <strong>Akun ini tidak memegang hak baca SPIP.</strong>
          <p>Menu Subbagbinfung lain tetap bisa dibuka dari menu samping.</p>
        </div>
      </section>
    )
  const master = caps.canMaster && (tab === 'master' || !caps.canRead)
  const tahun =
    tab && /^\d{4}$/.test(tab) && Number(tab) >= caps.tahunMin && Number(tab) <= caps.tahunMax
      ? Number(tab)
      : caps.tahunBerjalan
  const orgId = initialID && UUID_RE.test(initialID) ? initialID.toLowerCase() : undefined
  return (
    <section className="sdl-sumda sdl-spip">
      {caps.canMaster && caps.canRead && (
        <div className="sdl-spip__tabs" role="tablist" aria-label="Bagian SPIP">
          <button
            type="button"
            role="tab"
            aria-selected={!master}
            className={!master ? 'is-aktif' : undefined}
            onClick={() => onNavigate({ tab: String(tahun), recordID: orgId })}
          >
            Data dukung
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={master}
            className={master ? 'is-aktif' : undefined}
            onClick={() => onNavigate({ tab: 'master' })}
          >
            Daftar uraian &amp; organisasi
          </button>
        </div>
      )}
      {master ? (
        <TabMaster caps={caps} onLost={lost} />
      ) : (
        <TabDataDukung caps={caps} tahun={tahun} orgId={orgId} onNavigate={onNavigate} onLost={lost} />
      )}
    </section>
  )
}

function TabDataDukung({
  caps,
  tahun,
  orgId,
  onNavigate,
  onLost,
}: {
  caps: Caps
  tahun: number
  orgId?: string
  onNavigate: NavSpip
  onLost: () => void
}) {
  const [orgs, setOrgs] = useState<Org[] | null>(null)
  const [tahunAda, setTahunAda] = useState<number[]>([])
  const [ring, setRing] = useState<Ringkasan | null>(null)
  const [error, setError] = useState('')
  const [pilih, setPilih] = useState<Pilihan | null>(null)
  const gagalMuat = useCallback(
    (e: unknown) => {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    },
    [onLost],
  )
  useEffect(() => {
    api<{ items: Org[] }>('/organisasi?nonaktif=1')
      .then((r) => setOrgs(r.items))
      .catch(gagalMuat)
    api<{ items: number[] }>('/tahun')
      .then((r) => setTahunAda(r.items))
      .catch(gagalMuat)
  }, [gagalMuat])
  const org = orgs?.find((o) => o.id === orgId) ?? orgs?.find((o) => o.aktif) ?? orgs?.[0]
  const muatRingkasan = useCallback(async () => {
    if (!org) return
    try {
      setRing(await api<Ringkasan>(`/ringkasan?tahun=${tahun}&organisasi=${enc(org.id)}`))
      setError('')
    } catch (e) {
      gagalMuat(e)
    }
  }, [org, tahun, gagalMuat])
  useEffect(() => {
    setRing(null)
    void muatRingkasan()
  }, [muatRingkasan])
  useEffect(() => {
    setPilih((p) => {
      if (!p || !ring) return p
      for (const u of ring.uraian) for (const b of u.butir) if (b.id === p.butir.id) return { uraian: u, butir: b }
      return null
    })
  }, [ring])
  useEffect(() => {
    setPilih(null)
  }, [tahun, org?.id])
  const daftarTahun = useMemo(
    () =>
      [...new Set([...tahunAda, caps.tahunBerjalan + 1, caps.tahunBerjalan, caps.tahunBerjalan - 1, tahun])]
        .filter((t) => t >= caps.tahunMin && t <= caps.tahunMax)
        .sort((a, b) => b - a),
    [tahunAda, caps, tahun],
  )
  if (orgs === null)
    return (
      <p className={error ? 'sdl-progar__error' : 'sdl-sumda__muted'} role={error ? 'alert' : undefined}>
        {error || 'Memuat…'}
      </p>
    )
  if (orgs.length === 0)
    return (
      <div className="panel sdl-sumda__notice" role="note">
        <strong>Daftar organisasi belum diisi.</strong>
        <p>
          {caps.canMaster
            ? 'Isi organisasi (Bag, Dit, Profos) dan daftar uraian lebih dulu.'
            : 'Daftar organisasi dan uraian diisi oleh Kasubbagbinfung.'}
        </p>
        {caps.canMaster && (
          <p>
            <button type="button" className="btn primary" onClick={() => onNavigate({ tab: 'master' })}>
              Buka daftar uraian &amp; organisasi
            </button>
          </p>
        )}
      </div>
    )
  const grup = caps.jenisOrganisasi
    .map((j) => ({ ...j, items: orgs.filter((o) => o.jenis === j.kode) }))
    .filter((g) => g.items.length > 0)
  return (
    <>
      <div className="sdl-sumda__toolbar sdl-spip__pemilih">
        <label>
          <span>Tahun</span>
          <select
            className="sdl-sumda__mono"
            value={tahun}
            onChange={(e) => onNavigate({ tab: e.target.value, recordID: org?.id })}
          >
            {daftarTahun.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="sdl-spip__org">
          <span>Organisasi</span>
          <select value={org?.id ?? ''} onChange={(e) => onNavigate({ tab: String(tahun), recordID: e.target.value })}>
            {grup.map((g) => (
              <optgroup key={g.kode} label={g.label}>
                {g.items.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nama}
                    {o.aktif ? '' : ' (nonaktif)'}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      <div className={`sdl-spip__grid${pilih ? ' is-pilih' : ''}`}>
        <div className="panel table-panel sdl-spip__pohon">
          <PohonUraian
            ring={ring}
            caps={caps}
            pilih={pilih}
            onPilih={setPilih}
            onMaster={() => onNavigate({ tab: 'master' })}
          />
        </div>
        {pilih && ring && (
          <PanelKegiatan
            key={`${ring.tahun}:${ring.organisasi.id}:${pilih.butir.id}`}
            caps={caps}
            ring={ring}
            pilih={pilih}
            onTutup={() => setPilih(null)}
            onBerubah={() => void muatRingkasan()}
            onLost={onLost}
          />
        )}
      </div>
    </>
  )
}

function PohonUraian({
  ring,
  caps,
  pilih,
  onPilih,
  onMaster,
}: {
  ring: Ringkasan | null
  caps: Caps
  pilih: Pilihan | null
  onPilih: (p: Pilihan) => void
  onMaster: () => void
}) {
  if (!ring) return <p className="sdl-sumda__muted sdl-spip__kosong">Memuat…</p>
  if (ring.uraian.length === 0)
    return (
      <div className="sdl-sumda__empty sdl-spip__kosong">
        <strong>Daftar uraian belum diisi.</strong>{' '}
        {caps.canMaster ? (
          <button type="button" className="sdl-sumda__link" onClick={onMaster}>
            Isi daftar uraian
          </button>
        ) : (
          'Daftar uraian diisi oleh Kasubbagbinfung.'
        )}
      </div>
    )
  return (
    <div className="table-scroll">
      <table className="data-table sdl-sumda__table sdl-spip__tabel">
        <caption className="sdl-sumda__sr">
          Uraian dan butir SPIP {ring.organisasi.nama} tahun {ring.tahun}
        </caption>
        <thead>
          <tr>
            <th>Uraian / butir</th>
            <th className="is-num">Kegiatan</th>
            <th className="is-num">Berkas</th>
          </tr>
        </thead>
        {ring.uraian.map((u) => (
          <tbody key={u.id}>
            <tr className="sdl-spip__uraian">
              <th scope="rowgroup" colSpan={3}>
                <span className="sdl-spip__kode">{u.kode}</span> {u.judul}
                {!u.aktif && <span className="sdl-spip__nonaktif">nonaktif</span>}
              </th>
            </tr>
            {u.butir.length === 0 ? (
              <tr>
                <td colSpan={3} className="sdl-sumda__muted sdl-spip__butir">
                  Belum ada butir.
                </td>
              </tr>
            ) : (
              u.butir.map((b) => {
                const aktif = pilih?.butir.id === b.id
                return (
                  <tr key={b.id} className={aktif ? 'is-pilih' : undefined}>
                    <td className="sdl-spip__butir">
                      <button
                        type="button"
                        className="sdl-spip__pilihbutir"
                        aria-pressed={aktif}
                        onClick={() => onPilih({ uraian: u, butir: b })}
                      >
                        <span className="sdl-spip__nomor">{b.nomor}</span>
                        <span>
                          {b.teks}
                          {!b.aktif && <span className="sdl-spip__nonaktif">nonaktif</span>}
                        </span>
                      </button>
                    </td>
                    <td className="is-num sdl-sumda__mono">{b.jumlahKegiatan}</td>
                    <td className="is-num sdl-sumda__mono">{b.jumlahBerkas}</td>
                  </tr>
                )
              })
            )}
          </tbody>
        ))}
      </table>
    </div>
  )
}

type DialogKeg = { k: 'form'; id: string | null } | { k: 'riwayat'; g: Kegiatan } | { k: 'hapus'; g: Kegiatan }

function PanelKegiatan({
  caps,
  ring,
  pilih,
  onTutup,
  onBerubah,
  onLost,
}: {
  caps: Caps
  ring: Ringkasan
  pilih: Pilihan
  onTutup: () => void
  onBerubah: () => void
  onLost: () => void
}) {
  const [ditarik, setDitarik] = useState(false)
  const [data, setData] = useState<Halaman<Kegiatan> | null>(null)
  const [error, setError] = useState('')
  const [buka, setBuka] = useState<string | null>(null)
  const [dialog, setDialog] = useState<DialogKeg | null>(null)
  const [preview, setPreview] = useState<Pratinjau | null>(null)
  const load = useCallback(async () => {
    const p = new URLSearchParams({
      tahun: String(ring.tahun),
      organisasi: ring.organisasi.id,
      butir: pilih.butir.id,
      size: '100',
    })
    if (ditarik) p.set('ditarik', '1')
    try {
      setData(await api(`/kegiatan?${p}`))
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [ring.tahun, ring.organisasi.id, pilih.butir.id, ditarik, onLost])
  useEffect(() => {
    void load()
  }, [load])
  const selesai = () => {
    setDialog(null)
    void load()
    onBerubah()
  }
  const gagal = (e: unknown) => {
    showToast((e as Error).message, 'error')
    if (MUAT_ULANG.includes(kode(e))) selesai()
  }
  const bisaTambah = caps.canManage && ring.organisasi.aktif && pilih.butir.aktif && pilih.uraian.aktif
  return (
    <section className="panel sdl-spip__panel" aria-labelledby="spip-panel-h">
      <header className="sdl-spip__panelkepala">
        <button type="button" className="sdl-r5h36__kembali sdl-spip__kembali" onClick={onTutup}>
          ← Kembali ke daftar uraian
        </button>
        <span className="sdl-progar__eyebrow">
          {ring.organisasi.nama} · <span className="sdl-sumda__mono">{ring.tahun}</span>
        </span>
        <h2 id="spip-panel-h">
          <span className="sdl-spip__kode">{labelButir(pilih.uraian.kode, pilih.butir.nomor)}</span>
        </h2>
        <p className="sdl-r5h38__clamp">{pilih.butir.teks}</p>
        <div className="sdl-r5h38__alat">
          <label className="sdl-r5h38__sakelar">
            <input type="checkbox" checked={ditarik} onChange={(e) => setDitarik(e.target.checked)} /> Tampilkan yang
            dihapus
          </label>
          <span className="sdl-sumda__grow" />
          {bisaTambah && (
            <button type="button" className="btn primary" onClick={() => setDialog({ k: 'form', id: null })}>
              Unggah data dukung
            </button>
          )}
          <button type="button" className="btn sdl-spip__tutup" aria-label="Tutup panel kegiatan" onClick={onTutup}>
            Tutup
          </button>
        </div>
        {caps.canManage && !bisaTambah && (
          <p className="sdl-sumda__muted">
            Organisasi, uraian, atau butir ini nonaktif; kegiatan baru tidak bisa dicatat di sini.
          </p>
        )}
      </header>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      <div className="table-scroll">
        <table className="data-table sdl-sumda__table sdl-spip__kegiatan">
          <thead>
            <tr>
              <th>Nama kegiatan</th>
              <th>Klasifikasi</th>
              <th className="is-num">Berkas</th>
              <th className="is-num">Diubah</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {data === null ? (
              <tr>
                <td colSpan={5} className="sdl-sumda__muted">
                  Memuat…
                </td>
              </tr>
            ) : data.items.length === 0 ? (
              <tr>
                <td colSpan={5} className="sdl-sumda__empty">
                  <strong>Belum ada kegiatan.</strong> {bisaTambah ? 'Mulai dengan "Unggah data dukung".' : ''}
                </td>
              </tr>
            ) : (
              data.items.flatMap((g) => {
                const kelola = caps.canManage && !g.ditarik
                const terbuka = buka === g.id
                const baris = (
                  <tr key={g.id} className={g.ditarik ? 'is-ditarik' : undefined}>
                    <td>
                      <div className="sdl-r5h38__sel">
                        <button
                          type="button"
                          className="sdl-sumda__rowlink"
                          aria-expanded={terbuka}
                          onClick={() => setBuka(terbuka ? null : g.id)}
                        >
                          {g.nama}
                        </button>
                        {g.ditarik && <span className="sdl-r5h38__ditarik">Dihapus</span>}
                        {g.ditarik && (
                          <p className="sdl-r5h38__alasan">
                            Dihapus {waktu(g.ditarikAt)}
                            {g.ditarikByName && ` oleh ${g.ditarikByName}`}
                            {g.ditarikAlasan ? ` — ${g.ditarikAlasan}` : ''}
                          </p>
                        )}
                      </div>
                    </td>
                    <td>
                      <span className="sdl-spip__klas">{g.klasifikasiLabel}</span>
                    </td>
                    <td className="is-num sdl-sumda__mono">{g.jumlahBerkas}</td>
                    <td className="is-num">
                      <span className="sdl-sumda__mono">{waktu(g.updatedAt)}</span>
                      {g.updatedByName && <small className="sdl-sumda__sub">{g.updatedByName}</small>}
                    </td>
                    <td className="sdl-r5h38__aksisel">
                      <span className="sdl-r5h38__aksi">
                        {kelola && (
                          <button
                            type="button"
                            className="btn"
                            aria-label={`Edit ${g.nama}`}
                            onClick={() => setDialog({ k: 'form', id: g.id })}
                          >
                            Edit
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn"
                          aria-label={`Riwayat ${g.nama}`}
                          onClick={() => setDialog({ k: 'riwayat', g })}
                        >
                          Riwayat
                        </button>
                        {kelola && (
                          <button
                            type="button"
                            className="btn sdl-progar__danger"
                            aria-label={`Hapus ${g.nama}`}
                            onClick={() => setDialog({ k: 'hapus', g })}
                          >
                            Hapus
                          </button>
                        )}
                      </span>
                    </td>
                  </tr>
                )
                return terbuka
                  ? [
                      baris,
                      <tr key={`${g.id}-berkas`} className="sdl-spip__bukaan">
                        <td colSpan={5}>
                          <BerkasKegiatan g={g} onPreview={setPreview} />
                        </td>
                      </tr>,
                    ]
                  : [baris]
              })
            )}
          </tbody>
        </table>
      </div>
      {dialog?.k === 'form' && (
        <FormKegiatan
          caps={caps}
          ring={ring}
          pilih={pilih}
          id={dialog.id}
          onClose={() => setDialog(null)}
          onGagal={gagal}
          onSaved={(id) => {
            setBuka(id)
            selesai()
          }}
        />
      )}
      {dialog?.k === 'riwayat' && (
        <RiwayatKegiatan g={dialog.g} onClose={() => setDialog(null)} onPreview={setPreview} />
      )}
      {dialog?.k === 'hapus' && (
        <TarikDialog
          judul="Hapus kegiatan"
          nama={dialog.g.nama}
          kodeMuatUlang={MUAT_ULANG}
          penjelasan={
            'Kegiatan hilang dari daftar dan tidak dihitung lagi, tetapi tidak dimusnahkan: seluruh berkasnya tetap tersimpan, bisa dilihat lewat "Tampilkan yang dihapus", dan tercatat di Riwayat.'
          }
          onClose={() => setDialog(null)}
          onGagal={gagal}
          kirim={(alasan) =>
            api(`/kegiatan/${enc(dialog.g.id)}/tarik`, 'POST', {
              ...(alasan ? { alasan } : {}),
              version: dialog.g.version,
            })
          }
          onSaved={() => {
            showToast('Kegiatan dihapus.')
            selesai()
          }}
        />
      )}
      {preview && (
        <LampiranPreview
          stored={{ url: preview.url, name: preview.name, mime: 'application/pdf' }}
          maxBytes={caps.maksUkuran}
          title={preview.title}
          note="Data dukung SPIP."
          onClose={() => setPreview(null)}
        />
      )}
    </section>
  )
}

function BerkasKegiatan({ g, onPreview }: { g: Kegiatan; onPreview: (x: Pratinjau) => void }) {
  const [d, setD] = useState<Detail | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api<Detail>(`/kegiatan/${enc(g.id)}${g.ditarik ? '?ditarik=1' : ''}`)
      .then(setD)
      .catch((e) => setError((e as Error).message))
  }, [g.id, g.ditarik, g.version])
  if (!d) return <p className={error ? 'sdl-progar__error' : 'sdl-sumda__muted'}>{error || 'Memuat…'}</p>
  if (d.berkas.length === 0) return <p className="sdl-sumda__muted">Belum ada berkas.</p>
  return (
    <ul className="sdl-r5h38__berkaslist sdl-spip__berkas">
      {d.berkas.map((f) => {
        const v = f.versiTerbaru
        const url = urlBerkas(g.id, f.id, v.versi)
        return (
          <li key={f.id} className={f.ditarik ? 'is-ditarik' : ''}>
            {bisaPratinjau(v) ? (
              <button
                type="button"
                className="sdl-sumda__link"
                onClick={() => onPreview({ url, name: v.filename, title: `${v.filename} (v${v.versi})` })}
              >
                {v.filename}
              </button>
            ) : (
              <a className="sdl-sumda__link" href={url} download>
                {v.filename}
              </a>
            )}
            <span className="sdl-sumda__muted">
              {' '}
              · v{v.versi}
              {f.jumlahVersi > 1 ? ` dari ${f.jumlahVersi}` : ''} · {TIPE[v.tipe ?? 'pdf']?.label ?? v.tipe} ·{' '}
              {ukuran(v.size)} · {waktu(v.uploadedAt)}
            </span>
            {v.catatan && <span className="sdl-sumda__muted"> · {v.catatan}</span>}
          </li>
        )
      })}
    </ul>
  )
}

function FormKegiatan({
  caps,
  ring,
  pilih,
  id,
  onClose,
  onSaved,
  onGagal,
}: {
  caps: Caps
  ring: Ringkasan
  pilih: Pilihan
  id: string | null
  onClose: () => void
  onSaved: (id: string) => void
  onGagal: (e: unknown) => void
}) {
  const [awal, setAwal] = useState<Detail | null>(null)
  const [v, setV] = useState({
    nama: '',
    klasifikasi: '',
    tahun: String(ring.tahun),
    organisasiId: ring.organisasi.id,
    butirId: pilih.butir.id,
  })
  const [orgs, setOrgs] = useState<Org[]>([])
  const [uraian, setUraian] = useState<Uraian[]>([])
  const [baru, setBaru] = useState<BerkasBaru[]>([])
  const [ganti, setGanti] = useState<Record<string, GantiBerkas>>({})
  const [hapus, setHapus] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!id) return
    api<Detail>(`/kegiatan/${enc(id)}?ditarik=1`)
      .then((r) => {
        setAwal(r)
        setV({
          nama: r.item.nama,
          klasifikasi: r.item.klasifikasi,
          tahun: String(r.item.tahun),
          organisasiId: r.item.organisasiId,
          butirId: r.item.butirId,
        })
      })
      .catch((e) => {
        if (MUAT_ULANG.includes(kode(e))) onGagal(e)
        else setError((e as Error).message)
      })
    api<{ items: Org[] }>('/organisasi')
      .then((r) => setOrgs(r.items))
      .catch(() => undefined)
    api<{ items: Uraian[] }>('/uraian')
      .then((r) => setUraian(r.items))
      .catch(() => undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))
  const mb = Math.round(caps.maksUkuran / 1048576)
  const ada = awal ? awal.berkas.filter((f) => !f.ditarik) : []
  const nHapus = Object.keys(hapus).length
  const sisa = Math.max(
    0,
    Math.min(
      caps.maksBerkas - (ada.length - nHapus + baru.length),
      caps.maksBerkasTotal - (awal?.berkas.length ?? 0) - baru.length,
    ),
  )
  const tanpaKey = <T,>(o: Record<string, T>, k: string) => {
    const n = { ...o }
    delete n[k]
    return n
  }
  const pindah =
    awal !== null &&
    (v.tahun !== String(awal.item.tahun) ||
      v.organisasiId !== awal.item.organisasiId ||
      v.butirId !== awal.item.butirId)

  function tambah(files: File[]) {
    const ambil = files.slice(0, sisa)
    setBaru((s) => [...s, ...keBerkasBaru(ambil, '')])
    setError(
      files.length > ambil.length
        ? `Hanya ${sisa} berkas lagi yang dapat ditambahkan ke kegiatan ini; sisanya diabaikan.`
        : '',
    )
  }

  const barisLama = (f: BerkasK) => {
    const lv = f.versiTerbaru
    const g = ganti[f.id]
    const hp = Object.hasOwn(hapus, f.id)
    const penuh = f.jumlahVersi >= caps.maksVersi
    return (
      <li key={f.id} className={hp ? 'is-tarik' : g ? 'is-ubah' : ''}>
        <div className="sdl-r5h38__berkas">
          <span>
            <strong className="sdl-r5h38__nama">{lv.filename}</strong>
            <span className="sdl-sumda__muted">
              {' '}
              · v{lv.versi} · {ukuran(lv.size)}
            </span>
          </span>
          {g && (
            <>
              <span>
                Diganti dengan <strong className="sdl-r5h38__nama">{g.file.name}</strong> ({ukuran(g.file.size)}),
                disimpan sebagai v{lv.versi + 1}. Versi lama tetap tersimpan.
              </span>
              <input
                value={g.catatan}
                maxLength={500}
                placeholder="Catatan revisi (opsional)"
                aria-label={`Catatan revisi ${lv.filename}`}
                onChange={(e) => setGanti((s) => ({ ...s, [f.id]: { ...g, catatan: e.target.value } }))}
              />
            </>
          )}
          {hp && (
            <>
              <span className="sdl-r5h38__alasan">
                Dihapus saat disimpan. Berkas tetap tersimpan dan bisa dilihat lewat "Tampilkan yang dihapus".
              </span>
              <input
                value={hapus[f.id]}
                maxLength={500}
                placeholder="Alasan hapus (opsional)"
                aria-label={`Alasan hapus ${lv.filename}`}
                onChange={(e) => setHapus((s) => ({ ...s, [f.id]: e.target.value }))}
              />
            </>
          )}
        </div>
        <span className="sdl-r5h38__aksi">
          {!g && !hp && (
            <PilihBerkas
              label="Ganti…"
              sr={`Ganti berkas ${lv.filename}`}
              accept={acceptTipe(caps.tipe)}
              disabled={penuh}
              title={penuh ? `Batas ${caps.maksVersi} versi tercapai` : undefined}
              onPick={(x) => setGanti((s) => ({ ...s, [f.id]: { file: x[0], catatan: '' } }))}
            />
          )}
          {!g && !hp && (
            <button
              type="button"
              className="btn sdl-progar__danger"
              aria-label={`Hapus ${lv.filename}`}
              onClick={() => setHapus((s) => ({ ...s, [f.id]: '' }))}
            >
              Hapus
            </button>
          )}
          {g && (
            <button type="button" className="btn" onClick={() => setGanti((s) => tanpaKey(s, f.id))}>
              Batal ganti
            </button>
          )}
          {hp && (
            <button type="button" className="btn" onClick={() => setHapus((s) => tanpaKey(s, f.id))}>
              Batal hapus
            </button>
          )}
        </span>
      </li>
    )
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || (id && !awal)) return
    const nama = v.nama.trim()
    if (panjang(nama) < 3 || panjang(nama) > 300) return setError('Nama kegiatan wajib diisi, 3–300 karakter.')
    if (!caps.klasifikasi.some((k) => k.kode === v.klasifikasi)) return setError('Pilih klasifikasi.')
    const tahun = Number(v.tahun)
    if (!Number.isInteger(tahun) || tahun < caps.tahunMin || tahun > caps.tahunMax)
      return setError(`Tahun harus ${caps.tahunMin}–${caps.tahunMax}.`)
    for (const f of [...baru.map((b) => b.file), ...Object.values(ganti).map((g) => g.file)]) {
      if (!extCocok(f.name, caps.tipe)) return setError(`"${f.name}": format berkas harus ${labelTipe(caps.tipe)}.`)
      if (f.size > caps.maksUkuran) return setError(`"${f.name}" lebih dari ${mb} MB.`)
    }
    for (const g of Object.values(ganti))
      if (panjang(g.catatan.trim()) > 500) return setError('Catatan revisi paling banyak 500 karakter.')
    for (const a of Object.values(hapus))
      if (panjang(a.trim()) > 500) return setError('Alasan hapus paling banyak 500 karakter.')
    const adaBerkas = baru.length + nHapus + Object.keys(ganti).length > 0
    setBusy(true)
    setError('')
    let kegId = id ?? ''
    try {
      if (awal) {
        const p = awal.item
        const ubah: Record<string, unknown> = {}
        if (nama !== p.nama) ubah.nama = nama
        if (v.klasifikasi !== p.klasifikasi) ubah.klasifikasi = v.klasifikasi
        if (tahun !== p.tahun) ubah.tahun = tahun
        if (v.organisasiId !== p.organisasiId) ubah.organisasiId = v.organisasiId
        if (v.butirId !== p.butirId) ubah.butirId = v.butirId
        if (Object.keys(ubah).length === 0 && !adaBerkas) {
          setBusy(false)
          onClose()
          return
        }
        if (Object.keys(ubah).length > 0) await api(`/kegiatan/${enc(p.id)}`, 'PATCH', { ...ubah, version: p.version })
      } else {
        const r = await api<{ item: Kegiatan }>('/kegiatan', 'POST', {
          tahun,
          organisasiId: ring.organisasi.id,
          butirId: pilih.butir.id,
          nama,
          klasifikasi: v.klasifikasi,
        })
        kegId = r.item.id
      }
    } catch (err) {
      setBusy(false)
      if (MUAT_ULANG.includes(kode(err))) onGagal(err)
      else setError((err as Error).message)
      return
    }
    const base = `/kegiatan/${enc(kegId)}/berkas`
    const gagal: string[] = []
    const coba = async (label: string, f: () => Promise<unknown>) => {
      try {
        await f()
      } catch (err) {
        gagal.push(`${label}: ${(err as Error).message.replace(/\.$/, '')}`)
      }
    }
    for (const f of ada)
      if (Object.hasOwn(hapus, f.id)) {
        const a = hapus[f.id].trim()
        await coba(`Hapus ${f.versiTerbaru.filename}`, () =>
          api(`${base}/${enc(f.id)}/tarik`, 'POST', a ? { alasan: a } : {}),
        )
      }
    for (const f of ada)
      if (ganti[f.id]) {
        const g = ganti[f.id]
        const fd = new FormData()
        if (g.catatan.trim()) fd.append('catatan', g.catatan.trim())
        fd.append('file', g.file, namaAman(g.file))
        await coba(`Ganti ${f.versiTerbaru.filename}`, () => api(`${base}/${enc(f.id)}/versi`, 'POST', fd))
      }
    for (const b of baru) {
      const fd = new FormData()
      fd.append('file', b.file, namaAman(b.file))
      await coba(`Unggah ${b.file.name}`, () => api(base, 'POST', fd))
    }
    setBusy(false)
    if (gagal.length)
      showToast(
        `Kegiatan tersimpan, tetapi ${gagal.length} berkas gagal — ${gagal.join('; ')}. Ulangi lewat Edit.`,
        'error',
      )
    else
      showToast(
        id ? (pindah ? 'Kegiatan diperbarui dan dipindahkan.' : 'Kegiatan diperbarui.') : 'Data dukung disimpan.',
      )
    onSaved(kegId)
  }

  const judul = id ? 'Edit kegiatan' : 'Unggah data dukung'
  const opsiButir = uraian.flatMap((u) =>
    u.butir.map((b) => ({ id: b.id, label: `${labelButir(u.kode, b.nomor)} — ${b.teks}` })),
  )
  if (awal && !opsiButir.some((o) => o.id === awal.item.butirId))
    opsiButir.unshift({ id: awal.item.butirId, label: labelButir(awal.item.uraianKode, awal.item.butirNomor) })
  const opsiOrg = orgs.map((o) => ({ id: o.id, label: o.nama }))
  if (awal && !opsiOrg.some((o) => o.id === awal.item.organisasiId))
    opsiOrg.unshift({ id: awal.item.organisasiId, label: awal.item.organisasiNama })
  return (
    <Shade onClose={onClose} label={judul} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">
            {ring.organisasi.nama} · {labelButir(pilih.uraian.kode, pilih.butir.nomor)}
          </span>
          <h2>{judul}</h2>
          {id ? (
            <p>Perubahan tercatat di Riwayat dengan nilai lama dan baru.</p>
          ) : (
            <p className="sdl-r5h38__clamp">{pilih.butir.teks}</p>
          )}
        </header>
        {id && !awal && !error ? (
          <p className="sdl-sumda__muted" aria-live="polite">
            Memuat…
          </p>
        ) : (
          <div className="sdl-progar__fields sdl-sumda__grid">
            <Field
              label="Nama kegiatan"
              wajib
              wide
              hint={`mis. "Rapat koordinasi penilaian risiko". ${panjang(v.nama.trim())}/300`}
            >
              <input value={v.nama} maxLength={300} autoFocus onChange={set('nama')} />
            </Field>
            <Field label="Klasifikasi" wajib>
              <select value={v.klasifikasi} onChange={set('klasifikasi')}>
                <option value="" disabled>
                  Pilih klasifikasi…
                </option>
                {caps.klasifikasi.map((k) => (
                  <option key={k.kode} value={k.kode}>
                    {k.label}
                  </option>
                ))}
              </select>
            </Field>
            {id && (
              <>
                <Field label="Tahun" hint="Ubah bila salah pilih tahun.">
                  <input
                    className="sdl-sumda__mono"
                    inputMode="numeric"
                    value={v.tahun}
                    maxLength={4}
                    onChange={set('tahun')}
                  />
                </Field>
                <Field label="Organisasi" wide>
                  <select value={v.organisasiId} onChange={set('organisasiId')}>
                    {opsiOrg.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field
                  label="Uraian · butir"
                  wide
                  hint={pindah ? 'Kegiatan dan seluruh berkasnya akan dipindahkan; tercatat di Riwayat.' : undefined}
                >
                  <select value={v.butirId} onChange={set('butirId')}>
                    {opsiButir.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </Field>
              </>
            )}
            <fieldset className="sdl-r5h38__lampform">
              <legend>Berkas data dukung</legend>
              {ada.length + baru.length > 0 && (
                <ul className="sdl-r5h38__berkasform">
                  {ada.map(barisLama)}
                  {baru.map((b) => (
                    <BarisBerkasBaru key={b.kunci} b={b} setBaru={setBaru} />
                  ))}
                </ul>
              )}
              {sisa > 0 && (
                <span>
                  <PilihBerkas
                    label={ada.length + baru.length > 0 ? '+ Tambah berkas' : 'Pilih berkas…'}
                    sr="Pilih berkas data dukung"
                    multiple
                    accept={acceptTipe(caps.tipe)}
                    onPick={tambah}
                  />
                </span>
              )}
              <small className="sdl-sumda__muted">
                {sisa > 0
                  ? `${labelTipe(caps.tipe)}, maks. ${mb} MB per berkas; boleh pilih beberapa berkas sekaligus.`
                  : `Batas ${caps.maksBerkas} berkas aktif (total ${caps.maksBerkasTotal}) tercapai. Ganti berkas yang ada, atau hapus yang tidak dipakai.`}
              </small>
            </fieldset>
          </div>
        )}
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <Kaki busy={busy} onClose={onClose} label={id ? 'Simpan perubahan' : 'Simpan'} />
      </form>
    </Shade>
  )
}

function RiwayatKegiatan({
  g,
  onClose,
  onPreview,
}: {
  g: Kegiatan
  onClose: () => void
  onPreview: (x: Pratinjau) => void
}) {
  const [berkas, setBerkas] = useState<BerkasK[] | null>(null)
  const [versi, setVersi] = useState<Record<string, Versi[]> | null>(null)
  const [peristiwa, setPeristiwa] = useState<Peristiwa[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let batal = false
    void (async () => {
      try {
        const det = await api<Detail>(`/kegiatan/${enc(g.id)}?ditarik=1`)
        if (batal) return
        setBerkas(det.berkas)
        const v: Record<string, Versi[]> = {}
        await Promise.all(
          det.berkas.map(async (f) => {
            v[f.id] = (await api<{ items: Versi[] }>(`/kegiatan/${enc(g.id)}/berkas/${enc(f.id)}/versi`)).items
          }),
        )
        if (!batal) setVersi(v)
        const semua: Peristiwa[] = []
        for (let page = 1; page <= 20; page++) {
          const r = await api<Halaman<Peristiwa>>(`/kegiatan/${enc(g.id)}/riwayat?page=${page}&size=100`)
          semua.push(...r.items)
          if (page * 100 >= r.total) break
        }
        if (!batal) setPeristiwa(semua)
      } catch (e) {
        if (!batal) setError((e as Error).message)
      }
    })()
    return () => {
      batal = true
    }
  }, [g.id])
  return (
    <Shade onClose={onClose} label="Riwayat kegiatan">
      <div className="sdl-sumda__form sdl-r5h38__versi">
        <header>
          <span className="sdl-progar__eyebrow">Riwayat</span>
          <h2 className="sdl-r5h38__clamp">{g.nama}</h2>
          <p>Setiap versi berkas tersimpan utuh dan bisa diunduh.</p>
        </header>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <section className="sdl-r5h38__revbagian" aria-labelledby="spip-rv-berkas-h">
          <h3 id="spip-rv-berkas-h">Berkas dan versinya</h3>
          {(berkas === null || versi === null) && !error ? (
            <p className="sdl-sumda__muted">Memuat…</p>
          ) : berkas && berkas.length === 0 ? (
            <p className="sdl-sumda__muted">Belum ada berkas.</p>
          ) : (
            berkas && (
              <ul className="sdl-r5h38__revberkas">
                {berkas.map((f) => (
                  <li key={f.id}>
                    <div className="sdl-r5h38__revkepala">
                      <strong className="sdl-r5h38__nama">{f.versiTerbaru.filename}</strong>
                      <span className="sdl-sumda__muted">{f.jumlahVersi} versi</span>
                      {f.ditarik && <span className="sdl-r5h38__ditarik">Dihapus</span>}
                    </div>
                    <ol className="sdl-r5h38__daftarversi">
                      {(versi?.[f.id] ?? []).map((x) => (
                        <BarisVersi key={x.versi} v={x} url={urlBerkas(g.id, f.id, x.versi)} onPreview={onPreview} />
                      ))}
                    </ol>
                  </li>
                ))}
              </ul>
            )
          )}
        </section>
        <section className="sdl-r5h38__revbagian" aria-labelledby="spip-rv-ubah-h">
          <h3 id="spip-rv-ubah-h">Catatan perubahan</h3>
          {peristiwa === null && !error ? (
            <p className="sdl-sumda__muted">Memuat…</p>
          ) : (
            peristiwa &&
            (peristiwa.length === 0 ? (
              <p className="sdl-sumda__muted">Belum ada perubahan.</p>
            ) : (
              <DaftarPeristiwa items={peristiwa} labelField={LABEL_FIELD} />
            ))
          )}
        </section>
        <footer>
          <button type="button" className="btn" onClick={onClose}>
            Tutup
          </button>
        </footer>
      </div>
    </Shade>
  )
}

type DefField = {
  k: string
  label: string
  jenis: 'teks' | 'panjang' | 'angka' | 'pilih'
  opsi?: Opsi[]
  wajib?: boolean
  min?: number
  max?: number
  hint?: string
}
type DialogMaster =
  | { k: 'org'; o: Org | null }
  | { k: 'uraian'; u: Uraian | null }
  | { k: 'butir'; u: Uraian; b: Butir | null }
  | { k: 'hapus'; label: string; path: string }

function TabMaster({ caps, onLost }: { caps: Caps; onLost: () => void }) {
  const [orgs, setOrgs] = useState<Org[] | null>(null)
  const [uraian, setUraian] = useState<Uraian[] | null>(null)
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<DialogMaster | null>(null)
  const muat = useCallback(async () => {
    try {
      const [o, u] = await Promise.all([
        api<{ items: Org[] }>('/organisasi?nonaktif=1'),
        api<{ items: Uraian[] }>('/uraian?nonaktif=1'),
      ])
      setOrgs(o.items)
      setUraian(u.items)
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [onLost])
  useEffect(() => {
    void muat()
  }, [muat])
  const selesai = () => {
    setDialog(null)
    void muat()
  }
  const gagal = (e: unknown) => {
    showToast((e as Error).message, 'error')
    if (MUAT_ULANG.includes(kode(e))) selesai()
  }
  async function sakelar(path: string, aktif: boolean, version: number, label: string) {
    try {
      await api(path, 'PATCH', { aktif, version })
      showToast(`${label} ${aktif ? 'diaktifkan' : 'dinonaktifkan'}.`)
      void muat()
    } catch (e) {
      gagal(e)
    }
  }
  const jenisLabel = (k: string) => caps.jenisOrganisasi.find((j) => j.kode === k)?.label ?? k
  return (
    <>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      <p className="sdl-sumda__muted sdl-spip__catatan">
        Organisasi dan uraian dipakai bersama untuk semua tahun. Yang sudah dipakai kegiatan tidak bisa dihapus, hanya
        dinonaktifkan; data lamanya tetap tampil. Perubahan teks uraian atau butir juga tampil pada data tahun
        sebelumnya.
      </p>
      <section className="panel sdl-sumda__block" aria-labelledby="spip-org-h">
        <header>
          <h2 id="spip-org-h">Organisasi</h2>
          <span className="sdl-r5h38__alat">
            <button type="button" className="btn primary" onClick={() => setDialog({ k: 'org', o: null })}>
              Tambah organisasi
            </button>
          </span>
        </header>
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table">
            <thead>
              <tr>
                <th>Nama</th>
                <th>Jenis</th>
                <th className="is-num">Urutan</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {orgs === null ? (
                <tr>
                  <td colSpan={5} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : orgs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="sdl-sumda__empty">
                    <strong>Belum ada organisasi.</strong> Tambahkan Bag, Dit, atau Profos.
                  </td>
                </tr>
              ) : (
                orgs.map((o) => (
                  <tr key={o.id} className={o.aktif ? undefined : 'is-ditarik'}>
                    <td>{o.nama}</td>
                    <td>{jenisLabel(o.jenis)}</td>
                    <td className="is-num sdl-sumda__mono">{o.urutan}</td>
                    <td>{o.aktif ? 'Aktif' : <span className="sdl-spip__nonaktif">nonaktif</span>}</td>
                    <td className="sdl-r5h38__aksisel">
                      <span className="sdl-r5h38__aksi">
                        <button
                          type="button"
                          className="btn"
                          aria-label={`Ubah ${o.nama}`}
                          onClick={() => setDialog({ k: 'org', o })}
                        >
                          Ubah
                        </button>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => void sakelar(`/organisasi/${enc(o.id)}`, !o.aktif, o.version, o.nama)}
                        >
                          {o.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                        <button
                          type="button"
                          className="btn sdl-progar__danger"
                          aria-label={`Hapus ${o.nama}`}
                          onClick={() =>
                            setDialog({
                              k: 'hapus',
                              label: o.nama,
                              path: `/organisasi/${enc(o.id)}?version=${o.version}`,
                            })
                          }
                        >
                          Hapus
                        </button>
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel sdl-sumda__block" aria-labelledby="spip-uraian-h">
        <header>
          <h2 id="spip-uraian-h">Uraian dan butir</h2>
          <span className="sdl-r5h38__alat">
            <button type="button" className="btn primary" onClick={() => setDialog({ k: 'uraian', u: null })}>
              Tambah uraian
            </button>
          </span>
        </header>
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table sdl-spip__tabel">
            <thead>
              <tr>
                <th>Uraian / butir</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            {uraian === null ? (
              <tbody>
                <tr>
                  <td colSpan={3} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              </tbody>
            ) : uraian.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={3} className="sdl-sumda__empty">
                    <strong>Belum ada uraian.</strong> Tambahkan uraian (mis. 1.1), lalu butir di bawahnya (1, 2, 3).
                  </td>
                </tr>
              </tbody>
            ) : (
              uraian.map((u) => (
                <tbody key={u.id}>
                  <tr className={`sdl-spip__uraian${u.aktif ? '' : ' is-ditarik'}`}>
                    <th scope="rowgroup">
                      <span className="sdl-spip__kode">{u.kode}</span> {u.judul}
                    </th>
                    <td>{u.aktif ? 'Aktif' : <span className="sdl-spip__nonaktif">nonaktif</span>}</td>
                    <td className="sdl-r5h38__aksisel">
                      <span className="sdl-r5h38__aksi">
                        {u.aktif && (
                          <button
                            type="button"
                            className="btn"
                            aria-label={`Tambah butir di ${u.kode}`}
                            onClick={() => setDialog({ k: 'butir', u, b: null })}
                          >
                            + Butir
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn"
                          aria-label={`Ubah uraian ${u.kode}`}
                          onClick={() => setDialog({ k: 'uraian', u })}
                        >
                          Ubah
                        </button>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => void sakelar(`/uraian/${enc(u.id)}`, !u.aktif, u.version, `Uraian ${u.kode}`)}
                        >
                          {u.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                        <button
                          type="button"
                          className="btn sdl-progar__danger"
                          aria-label={`Hapus uraian ${u.kode}`}
                          onClick={() =>
                            setDialog({
                              k: 'hapus',
                              label: `Uraian ${u.kode}`,
                              path: `/uraian/${enc(u.id)}?version=${u.version}`,
                            })
                          }
                        >
                          Hapus
                        </button>
                      </span>
                    </td>
                  </tr>
                  {u.butir.map((b) => (
                    <tr key={b.id} className={b.aktif ? undefined : 'is-ditarik'}>
                      <td className="sdl-spip__butir">
                        <span className="sdl-spip__pilihbutir is-statis">
                          <span className="sdl-spip__nomor">{b.nomor}</span>
                          <span>{b.teks}</span>
                        </span>
                      </td>
                      <td>{b.aktif ? 'Aktif' : <span className="sdl-spip__nonaktif">nonaktif</span>}</td>
                      <td className="sdl-r5h38__aksisel">
                        <span className="sdl-r5h38__aksi">
                          <button
                            type="button"
                            className="btn"
                            aria-label={`Ubah butir ${u.kode} nomor ${b.nomor}`}
                            onClick={() => setDialog({ k: 'butir', u, b })}
                          >
                            Ubah
                          </button>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => void sakelar(`/butir/${enc(b.id)}`, !b.aktif, b.version, `Butir ${b.nomor}`)}
                          >
                            {b.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                          <button
                            type="button"
                            className="btn sdl-progar__danger"
                            aria-label={`Hapus butir ${u.kode} nomor ${b.nomor}`}
                            onClick={() =>
                              setDialog({
                                k: 'hapus',
                                label: `Butir ${u.kode} nomor ${b.nomor}`,
                                path: `/butir/${enc(b.id)}?version=${b.version}`,
                              })
                            }
                          >
                            Hapus
                          </button>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              ))
            )}
          </table>
        </div>
      </section>
      {dialog?.k === 'org' && (
        <DialogIsian
          judul={dialog.o ? 'Ubah organisasi' : 'Tambah organisasi'}
          onClose={() => setDialog(null)}
          onGagal={gagal}
          onSaved={selesai}
          fields={[
            {
              k: 'nama',
              label: 'Nama',
              jenis: 'teks',
              wajib: true,
              min: 2,
              max: 150,
              hint: 'mis. Bagian Renmin, Dit Samapta',
            },
            { k: 'jenis', label: 'Jenis', jenis: 'pilih', opsi: caps.jenisOrganisasi, wajib: true },
            { k: 'urutan', label: 'Urutan tampil', jenis: 'angka', min: 0, max: 9999 },
          ]}
          awal={
            dialog.o
              ? { nama: dialog.o.nama, jenis: dialog.o.jenis, urutan: String(dialog.o.urutan) }
              : { nama: '', jenis: '', urutan: '0' }
          }
          kirim={(x) =>
            dialog.o
              ? api(`/organisasi/${enc(dialog.o.id)}`, 'PATCH', { ...x, version: dialog.o.version })
              : api('/organisasi', 'POST', x)
          }
        />
      )}
      {dialog?.k === 'uraian' && (
        <DialogIsian
          judul={dialog.u ? 'Ubah uraian' : 'Tambah uraian'}
          onClose={() => setDialog(null)}
          onGagal={gagal}
          onSaved={selesai}
          fields={[
            { k: 'kode', label: 'Kode', jenis: 'teks', wajib: true, min: 1, max: 20, hint: 'mis. 1.1' },
            {
              k: 'judul',
              label: 'Uraian',
              jenis: 'panjang',
              wajib: true,
              min: 3,
              max: 500,
              hint: dialog.u ? 'Perubahan juga tampil pada data tahun sebelumnya.' : undefined,
            },
            {
              k: 'urutan',
              label: 'Urutan tampil',
              jenis: 'angka',
              min: 0,
              max: 9999,
              hint: 'Kosongkan (0) untuk mengurutkan menurut kode.',
            },
          ]}
          awal={
            dialog.u
              ? { kode: dialog.u.kode, judul: dialog.u.judul, urutan: String(dialog.u.urutan) }
              : { kode: '', judul: '', urutan: '0' }
          }
          kirim={(x) =>
            dialog.u
              ? api(`/uraian/${enc(dialog.u.id)}`, 'PATCH', { ...x, version: dialog.u.version })
              : api('/uraian', 'POST', x)
          }
        />
      )}
      {dialog?.k === 'butir' && (
        <DialogIsian
          judul={`${dialog.b ? 'Ubah' : 'Tambah'} butir · uraian ${dialog.u.kode}`}
          onClose={() => setDialog(null)}
          onGagal={gagal}
          onSaved={selesai}
          fields={[
            { k: 'nomor', label: 'Nomor', jenis: 'angka', wajib: true, min: 1, max: 999 },
            {
              k: 'teks',
              label: 'Butir',
              jenis: 'panjang',
              wajib: true,
              min: 3,
              max: 1000,
              hint: dialog.b ? 'Perubahan juga tampil pada data tahun sebelumnya.' : undefined,
            },
          ]}
          awal={
            dialog.b
              ? { nomor: String(dialog.b.nomor), teks: dialog.b.teks }
              : { nomor: String((dialog.u.butir.at(-1)?.nomor ?? 0) + 1), teks: '' }
          }
          kirim={(x) =>
            dialog.b
              ? api(`/butir/${enc(dialog.b.id)}`, 'PATCH', { ...x, version: dialog.b.version })
              : api(`/uraian/${enc(dialog.u.id)}/butir`, 'POST', x)
          }
        />
      )}
      {dialog?.k === 'hapus' && (
        <HapusMaster
          label={dialog.label}
          onClose={() => setDialog(null)}
          onGagal={gagal}
          onSaved={selesai}
          kirim={() => api(dialog.path, 'DELETE')}
        />
      )}
    </>
  )
}

function DialogIsian({
  judul,
  fields,
  awal,
  kirim,
  onClose,
  onSaved,
  onGagal,
}: {
  judul: string
  fields: DefField[]
  awal: Record<string, string>
  kirim: (x: Record<string, unknown>) => Promise<unknown>
  onClose: () => void
  onSaved: () => void
  onGagal: (e: unknown) => void
}) {
  const [v, setV] = useState(awal)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ubah = judul.startsWith('Ubah')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const x: Record<string, unknown> = {}
    for (const f of fields) {
      const s = (v[f.k] ?? '').trim()
      if (f.jenis === 'angka') {
        if (s === '' && !f.wajib) continue
        const n = Number(s)
        if (!/^\d+$/.test(s) || n < (f.min ?? 0) || n > (f.max ?? 9999))
          return setError(`${f.label} harus angka ${f.min ?? 0}–${f.max ?? 9999}.`)
        if (!ubah || s !== awal[f.k]) x[f.k] = n
      } else {
        if (f.wajib && s === '') return setError(`${f.label} wajib diisi.`)
        if (f.min !== undefined && panjang(s) < f.min) return setError(`${f.label} minimal ${f.min} karakter.`)
        if (f.max !== undefined && panjang(s) > f.max) return setError(`${f.label} paling banyak ${f.max} karakter.`)
        if (!ubah || s !== awal[f.k]) x[f.k] = s
      }
    }
    if (ubah && Object.keys(x).length === 0) {
      onClose()
      return
    }
    setBusy(true)
    setError('')
    try {
      await kirim(x)
      showToast(ubah ? 'Perubahan disimpan.' : 'Ditambahkan.')
      onSaved()
    } catch (err) {
      if (MUAT_ULANG.includes(kode(err))) onGagal(err)
      else setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label={judul} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <span className="sdl-progar__eyebrow">SPIP</span>
          <h2>{judul}</h2>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          {fields.map((f, i) => (
            <Field key={f.k} label={f.label} wajib={f.wajib} wide={f.jenis === 'panjang'} hint={f.hint}>
              {f.jenis === 'pilih' ? (
                <select
                  value={v[f.k]}
                  autoFocus={i === 0}
                  onChange={(e) => setV((s) => ({ ...s, [f.k]: e.target.value }))}
                >
                  <option value="" disabled>
                    Pilih…
                  </option>
                  {(f.opsi ?? []).map((o) => (
                    <option key={o.kode} value={o.kode}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : f.jenis === 'panjang' ? (
                <textarea
                  rows={3}
                  maxLength={f.max}
                  value={v[f.k]}
                  autoFocus={i === 0}
                  onChange={(e) => setV((s) => ({ ...s, [f.k]: e.target.value }))}
                />
              ) : (
                <input
                  className={f.jenis === 'angka' || f.k === 'kode' ? 'sdl-sumda__mono' : undefined}
                  inputMode={f.jenis === 'angka' ? 'numeric' : undefined}
                  maxLength={f.max}
                  value={v[f.k]}
                  autoFocus={i === 0}
                  onChange={(e) => setV((s) => ({ ...s, [f.k]: e.target.value }))}
                />
              )}
            </Field>
          ))}
        </div>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <Kaki busy={busy} onClose={onClose} label={ubah ? 'Simpan perubahan' : 'Tambah'} />
      </form>
    </Shade>
  )
}

function HapusMaster({
  label,
  kirim,
  onClose,
  onSaved,
  onGagal,
}: {
  label: string
  kirim: () => Promise<unknown>
  onClose: () => void
  onSaved: () => void
  onGagal: (e: unknown) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await kirim()
      showToast(`${label} dihapus.`)
      onSaved()
    } catch (err) {
      if (MUAT_ULANG.includes(kode(err))) onGagal(err)
      else setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shade onClose={onClose} label={`Hapus ${label}`} busy={busy}>
      <form className="sdl-sumda__form" onSubmit={(e) => void submit(e)}>
        <header>
          <h2>Hapus {label}?</h2>
        </header>
        <p className="sdl-sumda__notice">
          Hanya untuk koreksi salah ketik: yang sudah dipakai kegiatan (atau uraian yang masih punya butir) tidak bisa
          dihapus, nonaktifkan saja.
        </p>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="btn primary sdl-progar__danger-solid" disabled={busy}>
            {busy ? 'Menghapus…' : 'Hapus'}
          </button>
        </footer>
      </form>
    </Shade>
  )
}
