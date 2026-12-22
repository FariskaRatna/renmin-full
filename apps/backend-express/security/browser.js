import { solveCaptcha } from '../harness/captcha.js'
import { FIXTURE_PASSWORD, ORIGIN } from './constants.js'

export class Browser {
  #cookies = new Map()
  #base
  token = ''

  constructor(base) {
    this.#base = base
  }

  get base() {
    return this.#base
  }

  #cookieHeader() {
    if (this.#cookies.size === 0) return undefined
    return [...this.#cookies].map(([k, v]) => `${k}=${v}`).join('; ')
  }

  absorb(headers) {
    const list = typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : []
    for (const cookie of list) {
      const pair = cookie.split(';')[0] ?? ''
      const index = pair.indexOf('=')
      if (index <= 0) continue
      const name = pair.slice(0, index).trim()
      const value = pair.slice(index + 1).trim()
      if (value === '') this.#cookies.delete(name)
      else this.#cookies.set(name, value)
    }
  }

  async call(method, path, payload = null, mutation = false, options = {}) {
    const headers = {}
    let body
    if (payload !== null && payload !== undefined) {
      body = Buffer.isBuffer(payload) ? payload : Buffer.from(JSON.stringify(payload), 'utf8')
      if (options.contentType !== null) headers['Content-Type'] = options.contentType ?? 'application/json'
    }
    if (mutation) {
      headers.Origin = options.origin ?? ORIGIN
      headers['X-CSRF-Token'] = this.token
    } else if (options.origin !== undefined) {
      headers.Origin = options.origin
      if (options.csrf !== false) headers['X-CSRF-Token'] = this.token
    }
    const cookie = this.#cookieHeader()
    if (cookie) headers.Cookie = cookie

    const response = await fetch(this.#base + path, {
      method,
      headers,
      body,
      redirect: 'manual',
    })
    this.absorb(response.headers)
    const bytes = Buffer.from(await response.arrayBuffer())
    return {
      status: response.status,
      headers: response.headers,
      body: bytes,
      text: bytes.toString('utf8'),
      json: () => JSON.parse(bytes.toString('utf8')),
    }
  }

  /** Kiriman multipart; `csrf=false` membuktikan multipart tidak melewati gerbang CSRF. */
  async upload(path, { fields = {}, fileField = 'file', filename, data, csrf = true, fieldsFirst = false }) {
    const boundary = 'sdlSecurityBoundary3f90ab7c214d6e85'
    const parts = []
    const push = (head, payload) => {
      parts.push(Buffer.from(head, 'utf8'))
      if (payload !== undefined) parts.push(payload, Buffer.from('\r\n', 'utf8'))
    }
    const fileHead =
      `--${boundary}\r\nContent-Disposition: form-data; name="${fileField}"; filename="${filename}"\r\n` +
      'Content-Type: application/octet-stream\r\n\r\n'
    const fieldParts = Object.entries(fields).map(([name, value]) => [
      `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n`,
      Buffer.from(String(value), 'utf8'),
    ])

    if (fieldsFirst) for (const [h, v] of fieldParts) push(h, v)
    push(fileHead, data)
    if (!fieldsFirst) for (const [h, v] of fieldParts) push(h, v)
    parts.push(Buffer.from(`--${boundary}--\r\n`, 'utf8'))

    const headers = { 'Content-Type': `multipart/form-data; boundary=${boundary}` }
    if (csrf) {
      headers.Origin = ORIGIN
      headers['X-CSRF-Token'] = this.token
    }
    const cookie = this.#cookieHeader()
    if (cookie) headers.Cookie = cookie

    const response = await fetch(this.#base + path, {
      method: 'POST',
      headers,
      body: Buffer.concat(parts),
      redirect: 'manual',
    })
    this.absorb(response.headers)
    const bytes = Buffer.from(await response.arrayBuffer())
    return { status: response.status, headers: response.headers, body: bytes, text: bytes.toString('utf8') }
  }

  /** Mengambil cookie CSRF dan token-nya; padanan newBrowser(). */
  async bootstrap() {
    const r = await this.call('GET', '/api/v1/auth/csrf')
    if (r.status !== 200) throw new Error(`CSRF bootstrap ${r.status}: ${r.text}`)
    const parsed = r.json()
    if (typeof parsed.csrfToken !== 'string' || parsed.csrfToken.length < 24) {
      throw new Error('token CSRF tidak ada di respons')
    }
    this.token = parsed.csrfToken
    return this
  }

  /** Memecahkan proof-of-work CAPTCHA; difficulty WAJIB 16, seperti di Go. */
  async captcha() {
    const r = await this.call('GET', '/api/v1/auth/captcha')
    if (r.status !== 200) throw new Error(`captcha HTTP ${r.status}: ${r.text}`)
    const c = r.json()
    if (!c.id || !c.nonce || c.difficulty !== 16) {
      throw new Error(`tantangan CAPTCHA tidak sesuai: ${r.text}`)
    }
    return { id: c.id, counter: solveCaptcha(c.nonce) }
  }

  async login(username, expected) {
    const captcha = await this.captcha()
    const r = await this.call(
      'POST',
      '/api/v1/auth/login',
      { username, password: FIXTURE_PASSWORD, captcha },
      true,
    )
    if (r.status !== expected) {
      throw new Error(`login ${username}: HTTP ${r.status} diharapkan ${expected}: ${r.text}`)
    }
    return r
  }
}
