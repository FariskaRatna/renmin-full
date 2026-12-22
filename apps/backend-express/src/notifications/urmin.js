import { deliverIntakeOne } from './intake.js'

const TICK_MS = 10_000
const MAX_ATTEMPTS = 6

/** Jeda percobaan ulang dalam menit, diindeks oleh attempts-1 (attempts 1..6). */
const BACKOFF_MINUTES = [1, 2, 5, 10, 20, 30]

export function message(event) {
  switch (event) {
    case 'assigned':
      return ['Tugas Baru - SIERA DELTA LIMA', 'Anda menerima penugasan disposisi baru.']
    case 'forwarded':
      return ['Tugas Diteruskan - SIERA DELTA LIMA', 'Ada penugasan disposisi yang diteruskan kepada Anda.']
    case 'completed':
      return ['Tugas Selesai - SIERA DELTA LIMA', 'Hasil pekerjaan telah disampaikan dan menunggu pemeriksaan Anda.']
    case 'review_approved':
      return ['Hasil Disetujui - SIERA DELTA LIMA', 'Hasil pekerjaan Anda telah disetujui.']
    case 'review_revision':
      return [
        'Perlu Perbaikan - SIERA DELTA LIMA',
        'Hasil pekerjaan Anda memerlukan tindak lanjut. Periksa catatan pemeriksaan di aplikasi.',
      ]
    default:
      return undefined
  }
}

const BARE_ADDRESS = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/

export function deliverable(address, extraControlChars = '') {
  if (typeof address !== 'string' || !BARE_ADDRESS.test(address)) return false
  if (/[\r\n]/.test(address)) return false
  if (extraControlChars.includes('\0') && address.includes('\0')) return false
  return !address.toLowerCase().endsWith('.invalid')
}

async function claim(pool) {
  await pool.query(
    `UPDATE sdl_urmin_email_outbox
        SET status='failed',lease_until=NULL,error_code='delivery_interrupted'
      WHERE status='sending' AND attempts>=6 AND lease_until<now()`,
  )

  const { rows } = await pool.query(
    `WITH candidate AS (
       SELECT n.id FROM sdl_urmin_email_outbox n
       JOIN sdl_urmin_disposition_tasks t ON t.id=n.task_id
       WHERE t.unit_key='urmin' AND n.attempts<6 AND
        ((n.status='queued' AND n.available_at<=now()) OR (n.status='sending' AND n.lease_until<now()))
       ORDER BY n.created_at,n.id FOR UPDATE OF n SKIP LOCKED LIMIT 1
     ) UPDATE sdl_urmin_email_outbox n SET status='sending',attempts=attempts+1,
       lease_until=now()+interval '90 seconds',error_code=NULL
       FROM candidate c WHERE n.id=c.id
       RETURNING n.id::text AS id,n.recipient_user::text AS recipient_user,n.event_key,n.attempts`,
  )
  if (rows.length === 0) return undefined
  const row = rows[0]
  return { id: row.id, recipientId: row.recipient_user, event: row.event_key, attempts: Number(row.attempts) }
}

export async function retry(pool, table, job, code, permanent) {
  if (permanent || job.attempts >= MAX_ATTEMPTS) {
    await pool.query(`UPDATE ${table} SET status='failed',lease_until=NULL,error_code=$2 WHERE id=$1::uuid`, [
      job.id,
      code,
    ])
    return
  }
  await pool.query(
    `UPDATE ${table} SET status='queued',lease_until=NULL,
        available_at=now()+($2::int * interval '1 minute'),error_code=$3 WHERE id=$1::uuid`,
    [job.id, BACKOFF_MINUTES[job.attempts - 1], code],
  )
}

/** Padanan deliverOne (urmin.go:91). */
export async function deliverOne(pool, mailer) {
  const job = await claim(pool)
  if (!job) return

  let destination
  let active
  try {
    const { rows } = await pool.query('SELECT email,is_active FROM sdl_users WHERE id=$1', [job.recipientId])
    if (rows.length === 0) throw new Error('no_rows')
    destination = rows[0].email
    active = rows[0].is_active === true
  } catch {
    await retry(pool, 'sdl_urmin_email_outbox', job, 'lookup_failed', false)
    return
  }

  if (!active || !deliverable(destination)) {
    await retry(pool, 'sdl_urmin_email_outbox', job, 'recipient_unavailable', true)
    return
  }

  const content = message(job.event)
  if (!content) {
    await retry(pool, 'sdl_urmin_email_outbox', job, 'event_invalid', true)
    return
  }

  try {
    await mailer.sendNotification(destination, content[0], content[1])
  } catch {
    await retry(pool, 'sdl_urmin_email_outbox', job, 'smtp_delivery_failed', false)
    return
  }

  await pool.query(
    `UPDATE sdl_urmin_email_outbox SET status='sent',sent_at=now(),lease_until=NULL,error_code=NULL
      WHERE id=$1::uuid AND status='sending'`,
    [job.id],
  )
}

export function startEmailWorker({ pool, config, mailer, log }) {
  if (!config.emailNotificationsEnabled) {
    log('INFO', 'urmin email notification worker inactive', { reason: 'notifications_disabled' })
    return undefined
  }
  if (!config.emailWorkerEnabled) {
    log('INFO', 'urmin email notification worker inactive', { reason: 'worker_owned_by_go_backend' })
    return undefined
  }
  if (!mailer.ready()) {
    log('INFO', 'urmin email notification worker inactive', { reason: 'smtp_not_configured' })
    return undefined
  }

  log('INFO', 'urmin email notification worker enabled')
  let timer
  let stopped = false

  const cycle = async () => {
    const started = Date.now()
    try {
      await deliverOne(pool, mailer)
    } catch {
      log('WARN', 'urmin email notification worker attempt failed', { kind: 'delivery_or_database' })
    }
    try {
      await deliverIntakeOne(pool, mailer)
    } catch {
      log('WARN', 'urmin intake email worker attempt failed', { kind: 'delivery_or_database' })
    }
    if (stopped) return
    const remaining = Math.max(0, TICK_MS - (Date.now() - started))
    timer = setTimeout(cycle, remaining)
    timer.unref()
  }

  void cycle()

  return () => {
    stopped = true
    if (timer) clearTimeout(timer)
  }
}
