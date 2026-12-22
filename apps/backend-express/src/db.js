import pg from 'pg'

import { goTimestamp } from './time.js'

const OID_TIMESTAMP = 1114
const OID_TIMESTAMPTZ = 1184

pg.types.setTypeParser(OID_TIMESTAMPTZ, goTimestamp)
pg.types.setTypeParser(OID_TIMESTAMP, goTimestamp)

export function createPool(databaseUrl) {
  return new pg.Pool({
    connectionString: databaseUrl,
    max: 8,
    idleTimeoutMillis: 5 * 60 * 1000,
    connectionTimeoutMillis: 5000,
    options: '-c timezone=UTC',
  })
}

export async function withTransaction(pool, fn) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await fn(client)
    try {
      await client.query('COMMIT')
    } catch (error) {
      if (error && typeof error === 'object') error.commitUncertain = true
      throw error
    }
    return result
  } catch (error) {
    try {
      await client.query('ROLLBACK')
    } catch {
      // Rollback yang gagal tidak boleh menutupi error aslinya.
    }
    throw error
  } finally {
    client.release()
  }
}

/** true kalau error Postgres adalah pelanggaran unique constraint. */
export function isUniqueViolation(error) {
  return error?.code === '23505'
}
