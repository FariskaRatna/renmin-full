import { randomUUID } from 'node:crypto'

import { EVIDENCE_FORMAT, openEvidence, sealEvidence } from '../crypto/evidence.js'
import { createS3Client } from './s3.js'
import { STORAGE_KEY_PATTERN, tableSpec } from './tabel.js'

/**
 * R6C: lapisan penyimpanan isi berkas (K12). Modul fitur TIDAK memanggil S3 langsung.
 *
 *   simpan(tabel, data)  -> { body, storageKey, batalkan() }
 *       mode 'db' : { body: data, storageKey: null }               (perilaku sebelum R6C)
 *       mode 's3' : tabel 'file'     -> sealEvidence(SDL_FILE_KEY, data) lalu PUT
 *                   tabel 'evidence' -> data WAJIB sudah amplop SDL1 (disegel modul), PUT byte-identik
 *                   -> { body: null, storageKey: '<prefix>/<uuid>' }
 *   ambil(tabel, storageKey, isiLama) -> Buffer setara kolom lama (K28)
 *       storageKey kosong -> isiLama apa adanya (SELALU, apa pun modenya: K5)
 *       tabel 'file'      -> GET + buka segel SDL_FILE_KEY
 *       tabel 'evidence'  -> GET, dikembalikan masih tersegel; modul membuka dengan EVIDENCE_KEY
 *                            dan memeriksa sha256 seperti sebelumnya (kode galat tidak berubah)
 *
 * Galat yang dilempar:
 *   FileStorageUnavailable -> 503 file_storage_unavailable (RustFS mati/tak terjangkau/konfigurasi kosong)
 *   FileIntegrityError     -> kode integritas milik tabel itu (objek hilang / segel FILE_KEY gagal)
 *
 * Urutan tulis (K8): simpan() SEBELUM transaksi; bila transaksi gagal ATAU berakhir non-sukses,
 * pemanggil wajib memanggil batalkan() (best effort). Sisa objek yatim disapu pembersih (K10).
 */

export class FileStorageUnavailable extends Error {
  constructor() {
    super('file storage unavailable')
    this.name = 'FileStorageUnavailable'
  }
}

export class FileIntegrityError extends Error {
  constructor() {
    super('stored file integrity failure')
    this.name = 'FileIntegrityError'
  }
}

const NOOP = async () => {}

export function createFileStore(config, { client } = {}) {
  const mode = config?.fileStorage === 's3' ? 's3' : 'db'
  const fileKey = config?.fileKey
  const s3 = client ?? (config?.s3 ? createS3Client(config.s3) : undefined)

  async function simpan(table, data) {
    const spec = tableSpec(table)
    if (!Buffer.isBuffer(data) || data.length === 0) throw new Error('file data must be a non-empty Buffer')
    if (mode === 'db') return { body: data, storageKey: null, batalkan: NOOP }

    let payload
    if (spec.segel === 'file') {
      // Konfigurasi s3 tanpa FILE_KEY sudah ditolak saat start (K6); ini jaring terakhir, fail-closed.
      if (!fileKey) throw new FileStorageUnavailable()
      payload = sealEvidence(fileKey, data)
    } else {
      // Pengaman golongan: tabel evidence hanya menerima amplop yang SUDAH disegel modul. Isi polos
      // di sini berarti bug pemanggil -> jangan pernah mengunggahnya (500, bukan 503).
      if (!data.subarray(0, 4).equals(EVIDENCE_FORMAT.ENVELOPE)) throw new Error(`unsealed data for evidence table ${table}`)
      payload = data
    }
    if (!s3) throw new FileStorageUnavailable()
    const storageKey = `${spec.prefix}/${randomUUID()}`
    try {
      await s3.put(storageKey, payload)
    } catch {
      throw new FileStorageUnavailable()
    }
    return {
      body: null,
      storageKey,
      // batalkan(error?): bila galatnya terjadi SAAT COMMIT (error.commitUncertain, src/db.js), baris
      // mungkin sudah tersimpan -> objek TIDAK dihapus (review W1). Pembersih K10 menyapunya bila ternyata yatim.
      batalkan: async (error) => {
        if (error?.commitUncertain) return
        try { await s3.delete(storageKey) } catch { /* best effort; pembersih K10 menyapu sisanya */ }
      },
    }
  }

  async function ambil(table, storageKey, legacy) {
    const spec = tableSpec(table)
    if (storageKey === null || storageKey === undefined) return legacy
    if (typeof storageKey !== 'string' || !STORAGE_KEY_PATTERN.test(storageKey) || !storageKey.startsWith(`${spec.prefix}/`)) {
      throw new FileIntegrityError()
    }
    if (!s3) throw new FileStorageUnavailable()
    let obj
    try {
      obj = await s3.get(storageKey)
    } catch {
      throw new FileStorageUnavailable()
    }
    if (obj === null) throw new FileIntegrityError()
    if (spec.segel === 'evidence') return obj
    if (!fileKey) throw new FileStorageUnavailable()
    try {
      return openEvidence(fileKey, obj)
    } catch {
      throw new FileIntegrityError()
    }
  }

  return {
    mode,
    simpan,
    ambil,
    /** Untuk log start (K19) dan pembersih (K10). */
    client: s3,
  }
}

/**
 * Pemetaan galat lapisan penyimpanan ke respons modul.
 * Mengembalikan { status, code } atau null bila galat bukan milik lapisan ini.
 */
export function fileErrorResponse(error, integrityCode) {
  if (error instanceof FileStorageUnavailable) return { status: 503, code: 'file_storage_unavailable' }
  if (error instanceof FileIntegrityError) return { status: 503, code: integrityCode }
  return null
}
