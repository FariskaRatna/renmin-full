import { kodeOpsi } from './personel-opsi.js'
import { HttpError } from './umum.js'

/**
 * R5H57: daftar pilihan Subbagsumda tahap 2 yang dikelola Superadmin (migrasi 106, `sdl_opsi_dropdown`).
 * Dokumen: docs/R5H57-SUMDA-MASTER-DATA-TAHAP-2.md (K1–K17). Dipakai diklat, kompetensi, aset, pengadaan, kendaraan.
 *
 * Data menyimpan NAMA pilihan (kanonik dari daftar). Urutan kunci (K17): pilihan dulu (`cariPilihan` FOR SHARE), baru baris
 * modul — ganti nama berantai di Master Data mengunci pilihan FOR UPDATE lalu meng-UPDATE baris, jadi urutan ini mencegah
 * deadlock dan nilai yatim.
 */
export const SET_TAHAP2 = Object.freeze({
  jenisDiklat: { key: 'sumda-jenis-diklat', prefix: 'JD', maks: 60 },
  kategoriKompetensi: { key: 'sumda-kategori-kompetensi', prefix: 'KK', maks: 60 },
  kategoriAset: { key: 'sumda-kategori-aset', prefix: 'KA', maks: 60 },
  kondisiAset: { key: 'sumda-kondisi-aset', prefix: 'KN', maks: 60 },
  jenisPaket: { key: 'sumda-jenis-paket', prefix: 'JP', maks: 60 },
  jenisKendaraan: { key: 'sumda-jenis-kendaraan', prefix: 'JK', maks: 60, urut: 'nama' },
})

/** Isi awal migrasi 106 = konstanta sebelum R5H57 (hanya untuk test penjaga migrasi; BUKAN sumber validasi). */
export const ISI_AWAL = Object.freeze({
  'sumda-jenis-diklat': ['Pendidikan', 'Pelatihan', 'Kursus', 'Seminar/Lokakarya', 'Sertifikasi', 'Lainnya'],
  'sumda-kategori-kompetensi': ['Sertifikasi profesi', 'Kursus', 'Lisensi', 'Keahlian', 'Lainnya'],
  'sumda-kategori-aset': ['Komputer', 'Perangkat Jaringan', 'Perabot', 'Elektronik', 'Kendaraan', 'Lainnya'],
  'sumda-kondisi-aset': ['Baik', 'Perlu Pemeriksaan', 'Rusak Ringan', 'Rusak Berat'],
  'sumda-jenis-paket': ['Barang', 'Jasa'],
})

const rapat = (s) => s.split(/\s+/).filter(Boolean).join(' ')

/** Nama kanonik dari daftar (tanpa beda huruf), atau null. `kunci`: FOR SHARE (wajib di dalam transaksi tulis, K17). */
export async function cariPilihan(c, set, nilai, { kunci = true } = {}) {
  const r = await c.query(
    `SELECT name FROM sdl_opsi_dropdown WHERE set_key=$1 AND lower(name)=lower($2)${kunci ? ' FOR SHARE' : ''}`,
    [set, rapat(nilai)])
  return r.rows[0]?.name ?? null
}

/**
 * Validasi isian formulir terhadap daftar: nama dari daftar (disimpan kanonik) atau, pada PATCH, SAMA PERSIS dengan nilai
 * tersimpan (data lama/terganti nama boleh dipertahankan). Selainnya 400 `pilihan_tidak_dikenal`. Kosong sudah ditolak
 * pemeriksaan bentuk modul (T20).
 */
export async function pastikanPilihan(c, set, nilai, lama = null) {
  if (lama !== null && nilai === lama) return nilai
  const k = await cariPilihan(c, set, nilai)
  if (k === null) throw new HttpError(400, 'pilihan_tidak_dikenal')
  return k
}

/**
 * Pola PATCH (urutan kunci K17): modul memanggil `cariPilihan` (FOR SHARE) SEBELUM mengunci barisnya, lalu sesudah membaca
 * baris memutuskan dengan fungsi ini: nilai sama persis dengan tersimpan -> dipertahankan; ada di daftar -> kanonik; selainnya 400.
 */
export function pilihDenganLama(kanon, nilai, lama) {
  if (nilai === lama) return lama
  if (kanon === null) throw new HttpError(400, 'pilihan_tidak_dikenal')
  return kanon
}

/**
 * Review R5H57 D4: batas total daftar yang bisa diisi impor operator (Jenis Kendaraan). Superadmin tetap bisa menambah lewat
 * Master Data; impor yang akan melewati batas ini memberi galat/peringatan `daftar_penuh`.
 */
export const MAKS_DAFTAR_IMPOR = 500
/** Review R5H57 D4: pembaca daftar selalu berbatas (formulir/filter), walau daftar membengkak. */
export const MAKS_DAFTAR_BACA = 1000

/** Nama-nama daftar untuk formulir (urut seq, atau abjad untuk Jenis Kendaraan). Paling banyak MAKS_DAFTAR_BACA. */
export async function daftarPilihan(db, set, urut = 'seq') {
  const order = urut === 'nama' ? 'lower(name), name' : 'seq, code'
  return (await db.query(`SELECT name FROM sdl_opsi_dropdown WHERE set_key=$1 ORDER BY ${order} LIMIT ${MAKS_DAFTAR_BACA}`, [set])).rows.map((r) => r.name)
}

/** Nilai filter daftar: '' = tanpa filter; selainnya harus ada di daftar (-> nama kanonik), atau 400 `invalid_input`. */
export async function filterPilihan(db, set, raw) {
  if (raw === '') return ''
  if (typeof raw !== 'string' || [...raw].length > 120) throw new HttpError(400, 'invalid_input')
  const k = await cariPilihan(db, set, raw, { kunci: false })
  if (k === null) throw new HttpError(400, 'invalid_input')
  return k
}

/**
 * R5H56 review S1 (dipindah dari personel-impor.js untuk dipakai juga impor Kendaraan R5H57): kode deterministik (prefiks +
 * md5 nama) bisa sudah dipakai pilihan yang NAMANYA diganti Superadmin (mis. "S1" -> "S1 Sarjana", kode tetap). Kode bentrok
 * -> kode turunan md5(nama + '#n'). Nama yang sama (beda huruf) tetap ditangkap indeks unik lower(name).
 */
export async function kodeBebas(c, set, prefix, names) {
  const awal = names.map((n) => kodeOpsi(prefix, n))
  const ada = new Set((await c.query('SELECT code FROM sdl_opsi_dropdown WHERE set_key=$1 AND code = ANY($2)', [set, awal])).rows.map((r) => r.code))
  const dipakai = new Set()
  const out = []
  for (let i = 0; i < names.length; i++) {
    let code = awal[i]
    for (let n = 1; ada.has(code) || dipakai.has(code); n++) {
      if (n > 20) throw new HttpError(409, 'master_bentrok')
      code = kodeOpsi(prefix, `${names[i]}#${n}`)
      if (!ada.has(code) && (await c.query('SELECT 1 FROM sdl_opsi_dropdown WHERE set_key=$1 AND code=$2', [set, code])).rowCount) ada.add(code)
    }
    dipakai.add(code)
    out.push(code)
  }
  return out
}
