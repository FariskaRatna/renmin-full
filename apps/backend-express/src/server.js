import { createApp } from './app.js'
import { Mailer } from './auth/mailer.js'
import { bootstrapSuperadmin } from './cli/bootstrap-superadmin.js'
import { loadConfig, parseAddr } from './config.js'
import { createPool } from './db.js'
import { run as runMigrations, verify as verifyMigrations } from './migrations/index.js'
import { startEmailWorker } from './notifications/urmin.js'
import { createFileStore } from './storage/files.js'
import { startFileCleaner } from './storage/pembersih.js'

function log(level, msg, extra = {}) {
  process.stdout.write(`${JSON.stringify({ time: new Date().toISOString(), level, msg, ...extra })}\n`)
}

async function healthcheck() {
  try {
    const response = await fetch('http://127.0.0.1:8080/readyz', { signal: AbortSignal.timeout(2000) })
    process.exit(response.ok ? 0 : 1)
  } catch {
    process.exit(1)
  }
}

/** Flag diterima dengan satu maupun dua tanda hubung, seperti paket flag Go. */
function hasFlag(args, name) {
  return args.includes(`-${name}`) || args.includes(`--${name}`)
}

async function main() {
  const args = process.argv.slice(2)
  if (hasFlag(args, 'healthcheck')) {
    await healthcheck()
    return
  }

  const databaseUrl = (process.env.DATABASE_URL ?? '').trim()
  if (databaseUrl === '') {
    log('ERROR', 'DATABASE_URL is not configured')
    process.exit(1)
  }

  const pool = createPool(databaseUrl)
  try {
    await pool.query('SELECT 1')
  } catch {
    log('ERROR', 'database connection check failed')
    process.exit(1)
  }

  if (hasFlag(args, 'migrate')) {
    try {
      const { applied, skipped } = await runMigrations(pool)
      log('INFO', 'schema migrations applied', { applied: applied.length, skipped })
      await pool.end().catch(() => {})
      process.exit(0)
    } catch (error) {
      log('ERROR', 'schema migration failed', { error: error.message })
      process.exit(1)
    }
  }

  try {
    const n = await verifyMigrations(pool)
    log('INFO', 'schema verified', { migrations: n })
  } catch (error) {
    log('ERROR', 'database migrations missing or inconsistent', { error: error.message })
    process.exit(1)
  }

  if (hasFlag(args, 'bootstrap-superadmin')) {
    try {
      await bootstrapSuperadmin(pool, process.stdin)
      await pool.end().catch(() => {})
      process.exit(0)
    } catch (error) {
      log('ERROR', 'bootstrap rejected', { error: error.message })
      process.exit(1)
    }
  }

  let config
  try {
    config = loadConfig()
  } catch (error) {
    log('ERROR', error.message)
    process.exit(1)
  }

  log('INFO', 'origin allowlist', { origins: config.allowedOrigins.join(' ') })

  const mailer = new Mailer(config.smtp)
  const files = createFileStore(config)
  const app = createApp({ pool, config, mailer, files })

  const s3Status = files.client
    ? files.client.headBucket(2000).then((ok) => (ok ? 'reachable' : 'unreachable'))
    : Promise.resolve(config.s3Issue || 'not_configured')
  void s3Status.then((s3) =>
    log('INFO', 'file storage', {
      mode: files.mode,
      s3,
      ...(config.fileKeyIssue ? { fileKey: config.fileKeyIssue } : {}),
    }),
  )
  const { host, port } = parseAddr(config.httpAddr)

  const stopEmailWorker = startEmailWorker({ pool, config, mailer, log })
  // R6C K10: pembersih objek yatim harian, hanya di mode s3.
  const stopFileCleaner = startFileCleaner({ pool, files, log })

  const server = app.listen(port, host, () => {
    log('INFO', 'SDL Express API started', { addr: config.httpAddr })
  })

  // Timeout disamakan dengan http.Server di main.go.
  server.headersTimeout = 5000
  server.requestTimeout = 15000
  server.keepAliveTimeout = 65000
  server.maxHeadersCount = 0

  const shutdown = () => {
    log('INFO', 'SDL Express API stopping')
    if (stopEmailWorker) stopEmailWorker()
    if (stopFileCleaner) stopFileCleaner()
    server.close(async () => {
      await pool.end().catch(() => {})
      log('INFO', 'SDL Express API stopped')
      process.exit(0)
    })
    setTimeout(() => process.exit(1), 10_000).unref()
  }
  process.on('SIGTERM', shutdown)
  process.on('SIGINT', shutdown)
}

await main()
