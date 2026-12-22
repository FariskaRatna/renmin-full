function hexKey(env, name, { required }) {
  const raw = (env[name] ?? '').trim()
  if (raw === '') {
    if (required) throw new Error(`${name} must be 32 random bytes (64 hex characters)`)
    return undefined
  }
  if (!/^[0-9a-fA-F]{64}$/.test(raw)) {
    if (required) throw new Error(`${name} must be 32 random bytes (64 hex characters)`)
    return undefined
  }
  return Buffer.from(raw, 'hex')
}

function readS3(env) {
  const endpoint = (env.SDL_S3_ENDPOINT ?? '').trim()
  const bucket = (env.SDL_S3_BUCKET ?? '').trim()
  const accessKey = (env.SDL_S3_ACCESS_KEY ?? '').trim()
  const secretKey = (env.SDL_S3_SECRET_KEY ?? '').trim()
  const region = (env.SDL_S3_REGION ?? '').trim() || 'us-east-1'
  if (!endpoint && !bucket && !accessKey && !secretKey) return { s3: undefined, issue: 'not_configured' }
  if (!endpoint || !bucket || !accessKey || !secretKey) return { s3: undefined, issue: 'incomplete' }
  let url
  try {
    url = new URL(endpoint)
  } catch {
    return { s3: undefined, issue: 'endpoint_invalid' }
  }
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    (url.pathname !== '/' && url.pathname !== '') ||
    url.search ||
    url.hash
  ) {
    return { s3: undefined, issue: 'endpoint_invalid' }
  }
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket)) return { s3: undefined, issue: 'bucket_invalid' }
  if (accessKey.length > 128 || secretKey.length > 256 || /\s/.test(accessKey + secretKey)) {
    return { s3: undefined, issue: 'credentials_invalid' }
  }
  if (!/^[a-z0-9-]{1,32}$/.test(region)) return { s3: undefined, issue: 'region_invalid' }
  return { s3: { endpoint: `${url.protocol}//${url.host}`, bucket, accessKey, secretKey, region }, issue: '' }
}

export function loadConfig(env = process.env) {
  const databaseUrl = (env.DATABASE_URL ?? '').trim()
  if (!databaseUrl) throw new Error('DATABASE_URL is not configured')

  const secret = hexKey(env, 'SDL_AUTH_SECRET', { required: true })
  const evidenceKey = hexKey(env, 'SDL_EVIDENCE_KEY', { required: false })

  const isProduction = (env.SDL_ENV ?? '') !== 'development'
  const secureCookie = env.SDL_COOKIE_SECURE === 'true'
  if (isProduction && !secureCookie) {
    throw new Error('secure session cookies required outside development')
  }

  let allowedOrigins = ['http://127.0.0.1:5174', 'http://localhost:5174']
  const rawOrigins = (env.SDL_ALLOWED_ORIGINS ?? '').trim()
  if (rawOrigins !== '') {
    allowedOrigins = rawOrigins
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean)
  }

  const fileStorage = (env.SDL_FILE_STORAGE ?? '').trim() || 'db'
  if (fileStorage !== 'db' && fileStorage !== 's3') throw new Error('SDL_FILE_STORAGE must be "db" or "s3"')
  const useS3 = fileStorage === 's3'
  const fileKey = hexKey(env, 'SDL_FILE_KEY', { required: useS3 })
  const fileKeyIssue = !fileKey && (env.SDL_FILE_KEY ?? '').trim() !== '' ? 'invalid' : ''
  if (fileKey && ((secret && fileKey.equals(secret)) || (evidenceKey && fileKey.equals(evidenceKey)))) {
    throw new Error('SDL_FILE_KEY must differ from SDL_AUTH_SECRET and SDL_EVIDENCE_KEY')
  }
  const { s3, issue: s3Issue } = readS3(env)
  if (useS3 && !s3) throw new Error(`SDL_FILE_STORAGE=s3 requires valid SDL_S3_* settings (${s3Issue})`)

  const smtpPort = env.SDL_SMTP_PORT === '465' ? 465 : 587

  return {
    databaseUrl,
    secret,
    evidenceKey,
    fileStorage,
    fileKey,
    s3,
    s3Issue,
    fileKeyIssue,
    isProduction,
    secureCookie,
    allowedOrigins,
    httpAddr: env.HTTP_ADDR || ':8080',
    demoSuperadminWorkspace: env.SDL_DEV_SUPERADMIN_WORKSPACE === 'true',
    emailNotificationsEnabled: env.SDL_EMAIL_NOTIFICATIONS_ENABLED !== 'false',
    emailWorkerEnabled: env.SDL_EMAIL_WORKER_ENABLED === 'true',
    smtp: {
      host: env.SDL_SMTP_HOST ?? '',
      port: smtpPort,
      username: env.SDL_SMTP_USER ?? '',
      password: env.SDL_SMTP_PASSWORD ?? '',
      from: env.SDL_SMTP_FROM ?? '',
    },
  }
}

/** ":8080" -> { host: undefined, port: 8080 }; "127.0.0.1:8080" -> { host, port } */
export function parseAddr(addr) {
  const index = addr.lastIndexOf(':')
  if (index < 0) return { host: undefined, port: Number(addr) }
  const host = addr.slice(0, index)
  return { host: host === '' ? undefined : host, port: Number(addr.slice(index + 1)) }
}
