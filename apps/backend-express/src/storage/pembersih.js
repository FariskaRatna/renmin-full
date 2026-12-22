import { FILE_TABLES, STORAGE_KEY_PATTERN } from './tabel.js'

export const LOCK_KEY = 20261130
export const UMUR_MINIMUM_MS = 24 * 60 * 60 * 1000
const INTERVAL_MS = 24 * 60 * 60 * 1000
const JEDA_AWAL_MS = 10 * 60 * 1000

/** Satu putaran sapu. Mengembalikan ringkasan { dihapus, diperiksa, dilewati, terkunci }. */
export async function sapuSekali({ pool, client, log = () => {}, now = Date.now }) {
  const ringkasan = { dihapus: 0, diperiksa: 0, dilewati: 0, terkunci: false }
  const db = await pool.connect()
  try {
    await db.query('BEGIN')
    const lock = await db.query('SELECT pg_try_advisory_xact_lock($1) AS ok', [LOCK_KEY])
    if (lock.rows[0].ok !== true) {
      ringkasan.terkunci = true
      await db.query('ROLLBACK')
      return ringkasan
    }
    const batas = now() - UMUR_MINIMUM_MS
    for (const [table, spec] of Object.entries(FILE_TABLES)) {
      try {
        let next
        do {
          const page = await client.list(`${spec.prefix}/`, next)
          next = page.next
          const tua = page.items
            .filter(
              (o) =>
                STORAGE_KEY_PATTERN.test(o.key) &&
                o.key.startsWith(`${spec.prefix}/`) &&
                o.lastModified.getTime() < batas,
            )
            .map((o) => o.key)
          ringkasan.diperiksa += tua.length
          if (tua.length === 0) continue
          // Nama tabel berasal dari registri tetap (FILE_TABLES), bukan input.
          const ada = await db.query(`SELECT storage_key FROM ${table} WHERE storage_key = ANY($1::text[])`, [tua])
          const dipakai = new Set(ada.rows.map((r) => r.storage_key))
          for (const key of tua) {
            if (dipakai.has(key)) continue
            await client.delete(key)
            ringkasan.dihapus++
          }
        } while (next)
      } catch {
        ringkasan.dilewati++
        log('WARN', 'file storage cleaner skipped prefix', { prefix: spec.prefix })
      }
    }
    await db.query('COMMIT')
  } catch (error) {
    await db.query('ROLLBACK').catch(() => {})
    throw error
  } finally {
    db.release()
  }
  return ringkasan
}

export function startFileCleaner({ pool, files, log }) {
  if (files.mode !== 's3' || !files.client) {
    log('INFO', 'file storage cleaner inactive', { reason: files.mode !== 's3' ? 'mode_db' : 's3_not_configured' })
    return undefined
  }
  log('INFO', 'file storage cleaner enabled')
  let timer
  let stopped = false
  const cycle = async () => {
    try {
      const r = await sapuSekali({ pool, client: files.client, log })
      if (!r.terkunci)
        log('INFO', 'file storage cleaner finished', { deleted: r.dihapus, checked: r.diperiksa, skipped: r.dilewati })
    } catch {
      log('WARN', 'file storage cleaner failed', { kind: 'database_or_storage' })
    }
    if (stopped) return
    timer = setTimeout(cycle, INTERVAL_MS)
    timer.unref()
  }
  timer = setTimeout(cycle, JEDA_AWAL_MS)
  timer.unref()
  return () => {
    stopped = true
    if (timer) clearTimeout(timer)
  }
}
