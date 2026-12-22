import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { confirmDialog, showToast } from './UIFeedback'
import { Pager, usePaged } from './PaginationR5H5'
import './MasterDataR5G12.css'
import MasterDataTahapR5H25 from './MasterDataTahapR5H25'

type Row = { code: string; name: string }
type SetKey =
  | 'jenis-surat'
  | 'kode-arsip'
  | 'disposisi'
  | 'jalur-surat'
  | 'penandatangan'
  | 'pemberi-nomor'
  | 'verifikator'
  | 'tembusan'
  | 'tipe-surat'
  | 'arsip-jenis'
  | 'arsip-status'
  | 'agenda-hadir'
  | 'personel-status'
  | 'kondisi-barang'
  | 'pid-kategori'
  | 'pid-tingkat-akses'
  | 'pid-status'
  | 'rb-status'
  | 'sumda-jabatan'
  | 'sumda-bagian'
  | 'sumda-pangkat-pertama'
  | 'sumda-agama'
  | 'sumda-dikpol'
  | 'sumda-dikbang'
  | 'sumda-dikum'
  | 'sumda-jenis-diklat'
  | 'sumda-kategori-kompetensi'
  | 'sumda-kategori-aset'
  | 'sumda-kondisi-aset'
  | 'sumda-jenis-paket'
  | 'sumda-jenis-kendaraan'
type Group = 'persuratan' | 'sumda' | 'binfung' | 'subbagren'

const GROUPS: { key: Group; label: string }[] = [
  { key: 'persuratan', label: 'Persuratan (Urmin)' },
  { key: 'sumda', label: 'Subbagsumda' },
  { key: 'binfung', label: 'Subbagbinfung' },
  { key: 'subbagren', label: 'Subbagren (Tahap Pekerjaan)' },
]

function autoCode(name: string): string {
  let c = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  if (!/^[A-Z]/.test(c)) c = `X_${c}`
  return c.slice(0, 24).replace(/_+$/, '')
}

const SETS: {
  key: SetKey
  title: string
  blurb: string
  codeLabel: string
  codeHint: string
  nameLabel: string
  group?: Group
  autoCode?: boolean
  nameMax?: number
  berantai?: boolean
}[] = [
  {
    key: 'jenis-surat',
    title: 'Jenis Surat',
    blurb: 'Mengisi bagian kedua segmen pertama nomor surat, misalnya ND pada B/ND.',
    codeLabel: 'Kode',
    codeHint: 'Huruf besar dan angka, boleh garis miring. Contoh: ND',
    nameLabel: 'Nama jenis surat',
  },
  {
    key: 'kode-arsip',
    title: 'Kode Arsip',
    blurb: 'Mengisi segmen keempat nomor surat, misalnya HUM.1.2. Petugas mencarinya dengan mengetik nama perkaranya.',
    codeLabel: 'Kode',
    codeHint: 'Pola berjenjang diakhiri titik. Contoh: HUM.1.2.',
    nameLabel: 'Nama perkara',
  },
  {
    key: 'disposisi',
    title: 'Disposisi',
    blurb: 'Pilihan centang "Disposisi Kabagrenmin" pada lembar arahan, misalnya Monitor atau Arsipkan.',
    codeLabel: 'Kode',
    codeHint: 'Huruf besar, angka, garis bawah; diawali huruf. Contoh: MONITOR',
    nameLabel: 'Nama disposisi',
  },
  {
    key: 'jalur-surat',
    title: 'Jalur Surat',
    blurb: 'Pilihan "Jalur Surat" pada formulir Surat Keluar.',
    codeLabel: 'Kode',
    codeHint: 'Huruf besar, angka, garis bawah; diawali huruf. Contoh: INTERNAL',
    nameLabel: 'Nama jalur',
  },
  {
    key: 'penandatangan',
    title: 'Pemberi Tanda Tangan',
    blurb: 'Pilihan "Pemberi Tanda Tangan" pada formulir Surat Keluar.',
    codeLabel: 'Kode',
    codeHint: 'Huruf besar, angka, garis bawah; diawali huruf. Contoh: INTERNAL',
    nameLabel: 'Nama jabatan',
  },
  {
    key: 'pemberi-nomor',
    title: 'Pemberi Nomor',
    blurb: 'Pilihan "Pemberi Nomor" pada formulir Surat Keluar.',
    codeLabel: 'Kode',
    codeHint: 'Huruf besar, angka, garis bawah; diawali huruf. Contoh: INTERNAL',
    nameLabel: 'Nama unit/jabatan',
  },
  {
    key: 'verifikator',
    title: 'Verifikator Tambahan',
    blurb: 'Pilihan "Verifikator Tambahan" (boleh lebih dari satu). Nama tidak boleh memuat koma.',
    codeLabel: 'Kode',
    codeHint: 'Huruf besar, angka, garis bawah; diawali huruf. Contoh: INTERNAL',
    nameLabel: 'Nama jabatan',
  },
  {
    key: 'tembusan',
    title: 'Tembusan',
    blurb: 'Pilihan "Tembusan" (boleh lebih dari satu). Nama tidak boleh memuat koma.',
    codeLabel: 'Kode',
    codeHint: 'Huruf besar, angka, garis bawah; diawali huruf. Contoh: INTERNAL',
    nameLabel: 'Nama tujuan tembusan',
  },
  {
    key: 'tipe-surat',
    title: 'Tipe Surat',
    blurb: 'Pilihan "Tipe Surat" pada formulir Surat Keluar.',
    codeLabel: 'Kode',
    codeHint: 'Huruf besar, angka, garis bawah; diawali huruf. Contoh: INTERNAL',
    nameLabel: 'Nama tipe surat',
  },
  ...(
    [
      ['arsip-jenis', 'Jenis Arsip', 'Pilihan "Jenis Arsip" pada formulir Arsip (Urmin).', 'persuratan'],
      ['arsip-status', 'Status Arsip', 'Pilihan "Status" pada formulir Arsip (Urmin).', 'persuratan'],
      [
        'agenda-hadir',
        'Yang Menghadiri',
        'Pilihan "Yang Menghadiri" pada Agenda & Rapat (boleh lebih dari satu). Nama tidak boleh memuat koma.',
        'persuratan',
      ],
      ['personel-status', 'Status Personel', 'Pilihan "Status Personel" pada Data Administrasi Personel.', 'sumda'],
      [
        'sumda-jabatan',
        'Jabatan Personel',
        'Pilihan "Jabatan" pada Master Personel dan usulan Karier & Mutasi. Tidak bisa dihapus selama dipakai personel.',
        'sumda',
      ],
      [
        'sumda-bagian',
        'Bagian Personel',
        'Pilihan "Bagian" pada Master Personel dan usulan mutasi. Tidak bisa dihapus selama dipakai personel.',
        'sumda',
      ],
      [
        'kondisi-barang',
        'Kondisi Barang',
        'Pilihan kondisi pada registry Inventaris lama (cadangan saat rollback). Inventaris & BMN baru memakai kondisi baku.',
        'sumda',
      ],
      ['pid-kategori', 'Kategori Informasi', 'Pilihan "Kategori" pada Informasi & Dokumentasi (PID).', 'binfung'],
      [
        'pid-tingkat-akses',
        'Tingkat Akses Informasi',
        'Pilihan "Tingkat Akses" pada PID. Hanya label; tidak membatasi siapa yang bisa membuka data.',
        'binfung',
      ],
      ['pid-status', 'Status Informasi', 'Pilihan "Status" pada Informasi & Dokumentasi (PID).', 'binfung'],
      ['rb-status', 'Status Rencana Aksi', 'Pilihan "Status" pada Reformasi Birokrasi & SPIP.', 'binfung'],
    ] as const
  ).map(([key, title, blurb, group]) => ({
    key,
    title,
    blurb,
    group,
    autoCode: true,
    codeLabel: 'Kode (opsional)',
    codeHint: 'Kosongkan: dibuat otomatis dari nama',
    nameLabel: 'Nama pilihan',
  })),
  ...(
    [
      [
        'sumda-pangkat-pertama',
        'Pangkat Pertama Tambahan (PNS)',
        'Pilihan tambahan "Pangkat Pertama" khusus PNS selain golongan, misalnya CAPEG. Bukan pangkat sekarang dan tidak ikut urutan maupun rekap. Tidak bisa dihapus selama dipakai personel.',
        40,
      ],
      [
        'sumda-agama',
        'Agama',
        'Pilihan "Agama" pada Master Personel. Nilai di luar daftar ini dilewati saat impor Excel (dilaporkan sebagai peringatan). Tidak bisa dihapus selama dipakai personel.',
        40,
      ],
      [
        'sumda-dikpol',
        'Dikpol Pertama',
        'Pilihan "Dikpol Pertama" pada Master Personel. Nilai baru dari impor Excel ditambahkan otomatis. Tidak bisa dihapus selama dipakai personel.',
        100,
      ],
      [
        'sumda-dikbang',
        'Dikbang Akhir',
        'Pilihan "Dikbang Akhir". Nama dibaca aturan UKP (mis. SESPIMMEN, PKN TK II, S2 STIK PTIK). Mengganti nama tidak mengubah data personel yang sudah tercatat. Nilai baru dari impor ditambahkan otomatis.',
        100,
      ],
      [
        'sumda-dikum',
        'Dikum',
        'Pilihan "Dikum". Nama dibaca aturan UKP (awalan S1/S2/S3). Mengganti nama tidak mengubah data personel yang sudah tercatat. Nilai baru dari impor ditambahkan otomatis.',
        60,
      ],
    ] as const
  ).map(([key, title, blurb, nameMax]) => ({
    key,
    title,
    blurb,
    group: 'sumda' as Group,
    autoCode: true,
    nameMax,
    codeLabel: 'Kode (opsional)',
    codeHint: 'Kosongkan: dibuat otomatis dari nama',
    nameLabel: 'Nama pilihan',
  })),
  ...(
    [
      ['sumda-jenis-diklat', 'Jenis Diklat', 'Pilihan "Jenis" pada Diklat & Kompetensi.'],
      ['sumda-kategori-kompetensi', 'Kategori Kompetensi', 'Pilihan "Kategori" pada sertifikat kompetensi personel.'],
      ['sumda-kategori-aset', 'Kategori Aset', 'Pilihan "Kategori" pada Inventaris/BMN.'],
      [
        'sumda-kondisi-aset',
        'Kondisi Aset',
        'Pilihan "Kondisi" pada Inventaris/BMN dan riwayat pemeliharaannya. Urutan daftar dipakai kartu kondisi di Ruang Kerja dan Laporan.',
      ],
      ['sumda-jenis-paket', 'Jenis Paket Pengadaan', 'Pilihan "Jenis" pada paket Pengadaan.'],
      [
        'sumda-jenis-kendaraan',
        'Jenis Kendaraan',
        'Pilihan "Jenis" pada Kendaraan Dinas, disimpan HURUF BESAR dan diurutkan menurut abjad. Jenis baru dari impor DATA R4 ditambahkan otomatis.',
      ],
    ] as const
  ).map(([key, title, blurb]) => ({
    key,
    title,
    blurb: `${blurb} Mengganti nama ikut mengubah data yang memakai nama lama. Tidak bisa dihapus selama dipakai.`,
    group: 'sumda' as Group,
    autoCode: true,
    nameMax: 60,
    berantai: true,
    codeLabel: 'Kode (opsional)',
    codeHint: 'Kosongkan: dibuat otomatis dari nama',
    nameLabel: 'Nama pilihan',
  })),
]
for (const s of SETS) if (!['jenis-surat', 'kode-arsip'].includes(s.key)) s.autoCode = true

async function call<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  const headers: Record<string, string> = {}
  if (method !== 'GET') {
    const csrf = await fetch('/api/v1/auth/csrf', { credentials: 'same-origin', cache: 'no-store' })
    if (!csrf.ok) throw new Error('Sesi berakhir. Silakan masuk kembali.')
    const { csrfToken } = (await csrf.json()) as { csrfToken: string }
    headers['X-CSRF-Token'] = csrfToken
    if (body !== undefined) headers['Content-Type'] = 'application/json'
  }
  const response = await fetch(url, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!response.ok) {
    const e: { error?: string } = await response.json().catch(() => ({}))
    throw new Error(
      e.error === 'duplicate'
        ? 'Kode atau nama itu sudah ada.'
        : e.error === 'invalid_code'
          ? 'Format kodenya tidak sesuai.'
          : e.error === 'invalid_name'
            ? 'Nama tidak sah: minimal 2 karakter, tidak melebihi batas panjang, dan tanpa karakter tak terlihat.'
            : e.error === 'code_in_use'
              ? 'Pilihan ini masih dipakai data yang tercatat, jadi belum bisa dihapus. Ganti namanya saja bila perlu.'
              : e.error === 'code_immutable'
                ? 'Kode tidak dapat diubah. Hapus lalu buat baru bila memang perlu.'
                : e.error === 'not_found'
                  ? 'Datanya sudah tidak ada.'
                  : e.error === 'terlalu_banyak_dipakai'
                    ? 'Pilihan ini dipakai lebih dari 10.000 data, jadi namanya tidak bisa diganti sekaligus.'
                    : response.status === 503
                      ? 'Data sedang dipakai proses lain. Coba lagi sebentar lagi.'
                      : response.status === 403
                        ? 'Hanya Superadmin yang dapat mengelola master data.'
                        : 'Permintaan belum berhasil. Silakan coba lagi.',
    )
  }
  return response.json() as Promise<T>
}

function MasterSet({ spec }: { spec: (typeof SETS)[number] }) {
  const [rows, setRows] = useState<Row[]>([])

  const { pageItems: pagedRows, pager } = usePaged(rows, [rows.length])
  const [limited, setLimited] = useState(false)
  const [search, setSearch] = useState('')
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [busy, setBusy] = useState(false)
  const [newCode, setNewCode] = useState('')
  const [newName, setNewName] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const seq = useRef(0)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const load = useCallback(
    async (q: string) => {
      const mine = ++seq.current
      setState('loading')
      try {
        const d = await call<{ items: Row[]; limited: boolean }>(
          `/api/v1/admin/master/${spec.key}?q=${encodeURIComponent(q)}`,
        )
        if (!alive.current || seq.current !== mine) return
        setRows(d.items)
        setLimited(d.limited)
        setState('ready')
      } catch (e) {
        if (!alive.current || seq.current !== mine) return
        setState('error')
        showToast(e instanceof Error ? e.message : 'Gagal memuat', 'error')
      }
    },
    [spec.key],
  )

  useEffect(() => {
    void load('')
  }, [load])

  async function add(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      const code = newCode.trim() || (spec.autoCode ? autoCode(newName.trim()) : '')
      await call(`/api/v1/admin/master/${spec.key}`, 'POST', { code, name: newName.trim() })
      showToast(`${spec.title} berhasil ditambahkan.`, 'success')
      setNewCode('')
      setNewName('')
      await load(search)
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal menambah', 'error')
    } finally {
      if (alive.current) setBusy(false)
    }
  }

  async function saveEdit(row: Row) {
    if (busy) return
    const nama = editName.trim()
    if (spec.berantai && nama !== row.name) {
      const ok = await confirmDialog(
        `Ganti "${row.name}" menjadi "${nama}"? Semua data yang memakai nama lama, termasuk yang sudah diarsipkan, ikut diganti.`,
        { confirmLabel: 'Ganti nama' },
      )
      if (!ok) return
    }
    setBusy(true)
    try {
      const r = await call<{ diperbarui?: number }>(
        `/api/v1/admin/master/${spec.key}/${encodeURIComponent(row.code)}`,
        'PATCH',
        { code: row.code, name: nama },
      )
      showToast(
        spec.berantai && r.diperbarui
          ? `Nama berhasil diperbarui. ${r.diperbarui.toLocaleString('id-ID')} data ikut diperbarui.`
          : 'Nama berhasil diperbarui.',
        'success',
      )
      setEditing(null)
      await load(search)
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal menyimpan', 'error')
    } finally {
      if (alive.current) setBusy(false)
    }
  }

  async function remove(row: Row) {
    if (busy) return
    const ok = await confirmDialog(
      spec.group
        ? `Hapus pilihan "${row.name}"? Pilihan ini tidak akan muncul lagi di formulir.`
        : `Hapus ${row.code} — ${row.name}? Surat yang terlanjur memakai kode ini tidak ikut berubah, tapi kodenya akan kehilangan keterangan di master.`,
      { confirmLabel: 'Hapus', danger: true },
    )
    if (!ok) return
    setBusy(true)
    try {
      await call(`/api/v1/admin/master/${spec.key}/${encodeURIComponent(row.code)}`, 'DELETE')
      showToast('Data berhasil dihapus.', 'success')
      await load(search)
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal menghapus', 'error')
    } finally {
      if (alive.current) setBusy(false)
    }
  }

  return (
    <section className="panel sdl-master">
      <div className="sdl-master__head">
        <div>
          <h3>{spec.title}</h3>
          <p>{spec.blurb}</p>
        </div>
        <form
          className="sdl-master__search"
          onSubmit={(e) => {
            e.preventDefault()
            void load(search)
          }}
          role="search"
        >
          <input
            value={search}
            maxLength={100}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Cari ${spec.title.toLowerCase()}...`}
            aria-label={`Cari ${spec.title}`}
          />
          <button type="submit" className="btn" disabled={busy}>
            Cari
          </button>
          {search && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                setSearch('')
                void load('')
              }}
            >
              Reset
            </button>
          )}
        </form>
      </div>

      <form className="sdl-master__add" onSubmit={add}>
        <label>
          <span>{spec.codeLabel}</span>
          <input
            value={newCode}
            required={!spec.autoCode}
            maxLength={spec.autoCode ? 24 : 16}
            onChange={(e) => setNewCode(e.target.value)}
            placeholder={spec.autoCode && !spec.group ? `${spec.codeHint} (boleh dikosongkan)` : spec.codeHint}
          />
        </label>
        <label>
          <span>{spec.nameLabel}</span>
          <input
            value={newName}
            required
            minLength={2}
            maxLength={spec.nameMax ?? 250}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nama lengkap"
          />
        </label>
        <button
          type="submit"
          className="btn primary"
          disabled={busy || (!spec.autoCode && !newCode.trim()) || newName.trim().length < 2}
        >
          Tambah
        </button>
      </form>

      {limited && (
        <p className="sdl-master__limit">Menampilkan 200 data teratas. Pakai pencarian untuk mempersempit.</p>
      )}

      {state === 'loading' ? (
        <div className="sdl-master__empty" role="status">
          Memuat...
        </div>
      ) : state === 'error' ? (
        <div className="sdl-master__empty" role="alert">
          Data belum bisa dimuat.{' '}
          <button type="button" className="btn" onClick={() => void load(search)}>
            Coba Lagi
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div className="sdl-master__empty">Belum ada data yang cocok.</div>
      ) : (
        <div className="table-scroll">
          <table className="data-table sdl-master__table">
            <thead>
              <tr>
                <th>Kode</th>
                <th>Nama</th>
                <th className="sdl-master__actions-head">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {pagedRows.map((r) => (
                <tr key={r.code}>
                  <td>
                    <code>{r.code}</code>
                  </td>
                  <td>
                    {editing === r.code ? (
                      <input
                        className="sdl-master__inline"
                        value={editName}
                        maxLength={spec.nameMax ?? 250}
                        autoFocus
                        onChange={(e) => setEditName(e.target.value)}
                      />
                    ) : (
                      r.name
                    )}
                  </td>
                  <td>
                    <div className="sdl-master__actions">
                      {editing === r.code ? (
                        <>
                          <button
                            type="button"
                            className="btn primary"
                            disabled={busy || editName.trim().length < 2}
                            onClick={() => void saveEdit(r)}
                          >
                            Simpan
                          </button>
                          <button type="button" className="btn" disabled={busy} onClick={() => setEditing(null)}>
                            Batal
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="btn"
                            disabled={busy}
                            onClick={() => {
                              setEditing(r.code)
                              setEditName(r.name)
                            }}
                          >
                            Ubah Nama
                          </button>
                          <button type="button" className="btn" disabled={busy} onClick={() => void remove(r)}>
                            Hapus
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager pager={pager} label="data" />
    </section>
  )
}

export default function MasterDataR5G12() {
  const [group, setGroup] = useState<Group>('persuratan')
  return (
    <div className="sdl-master__wrap">
      <section className="panel sdl-master__intro">
        <h2>Master Data</h2>
        <p>
          Pilihan dropdown yang dipakai formulir. Menambah atau mengganti nama di sini langsung terpakai di formulir
          tanpa perlu menunggu pembaruan aplikasi. Pilihan yang masih dipakai data tidak bisa dihapus.
        </p>
        <p className="sdl-master__note">
          <strong>Derajat</strong>, <strong>Klasifikasi</strong>, <strong>Jenis Surat Masuk</strong>, dan{' '}
          <strong>Lingkup Surat</strong> tidak dikelola di sini karena terikat aturan sistem: derajat dan jenis surat
          masuk dikunci database, lingkup ikut membentuk nomor surat, dan klasifikasi menentukan siapa boleh membuka
          dokumen.
        </p>
        <div className="sdl-master__tabs" role="tablist" aria-label="Kelompok master data">
          {GROUPS.map((g) => (
            <button
              key={g.key}
              type="button"
              role="tab"
              aria-selected={group === g.key}
              className={group === g.key ? 'is-active' : ''}
              onClick={() => setGroup(g.key)}
            >
              {g.label}
            </button>
          ))}
        </div>
      </section>
      {group === 'subbagren' ? (
        <MasterDataTahapR5H25 />
      ) : (
        SETS.filter((spec) => (spec.group ?? 'persuratan') === group).map((spec) => (
          <MasterSet key={spec.key} spec={spec} />
        ))
      )}
    </div>
  )
}
