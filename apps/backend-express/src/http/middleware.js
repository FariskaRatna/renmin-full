import { randomUUID } from 'node:crypto'

export function securityHeaders(req, res, next) {
  res.set('X-Content-Type-Options', 'nosniff')
  res.set('X-Frame-Options', 'DENY')
  res.set('Referrer-Policy', 'no-referrer')
  res.set('Cache-Control', 'no-store')
  next()
}

export function requestId(req, res, next) {
  req.requestId = req.get('X-Request-Id') || randomUUID()
  next()
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err)
  process.stderr.write(
    `${JSON.stringify({
      time: new Date().toISOString(),
      level: 'ERROR',
      msg: 'unhandled request error',
      path: req.originalUrl,
      requestId: req.requestId,
      error: err?.message ?? String(err),
    })}\n`,
  )
  res.status(500).end()
}

/** 404 untuk path yang tidak terdaftar — chi menjawab 404 dengan body "404 page not found\n". */
export function notFound(req, res) {
  res.status(404).set('Content-Type', 'text/plain; charset=utf-8').send('404 page not found\n')
}
