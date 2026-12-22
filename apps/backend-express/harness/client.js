import { solveCaptcha } from './captcha.js'

const MULTIPART_BOUNDARY = 'sdlHarnessBoundary7d41e0c9a2b64f18'

function buildMultipartBody(parts) {
  const chunks = []
  for (const part of parts) {
    let head = `--${MULTIPART_BOUNDARY}\r\nContent-Disposition: form-data; name="${part.name}"`
    if (part.filename !== undefined) head += `; filename="${part.filename}"`
    head += '\r\n'
    if (part.contentType) head += `Content-Type: ${part.contentType}\r\n`
    chunks.push(Buffer.from(`${head}\r\n`, 'utf8'))
    chunks.push(part.bytes ?? Buffer.from(String(part.value ?? ''), 'utf8'))
    chunks.push(Buffer.from('\r\n', 'utf8'))
  }
  chunks.push(Buffer.from(`--${MULTIPART_BOUNDARY}--\r\n`, 'utf8'))
  return Buffer.concat(chunks)
}

export class HttpClient {
  #config
  #cookies = new Map()

  constructor(config) {
    this.#config = config
  }

  setCookie(name, value) {
    this.#cookies.set(name, value)
  }

  #cookieHeader() {
    if (this.#cookies.size === 0) return undefined
    return [...this.#cookies].map(([name, value]) => `${name}=${value}`).join('; ')
  }

  #absorbSetCookie(headers) {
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

  async request(method, path, options = {}) {
    const headers = { Origin: this.#config.origin }

    if (options.withCsrf) {
      const token = await this.ensureCsrf()
      if (token) headers['X-CSRF-Token'] = token
    }

    const cookie = this.#cookieHeader()
    if (cookie) headers['Cookie'] = cookie

    let payload
    if (options.multipart !== undefined) {
      payload = buildMultipartBody(options.multipart)
      headers['Content-Type'] = `multipart/form-data; boundary=${MULTIPART_BOUNDARY}`
    } else if (options.body !== undefined) {
      payload = JSON.stringify(options.body)
      headers['Content-Type'] = 'application/json'
    }

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), this.#config.requestTimeoutMs)
    try {
      const response = await fetch(`${this.#config.apiBase}${path}`, {
        method,
        headers,
        body: payload,
        redirect: 'manual', // 301 trailing-slash chi adalah bagian kontrak, jangan diikuti
        signal: controller.signal,
      })
      this.#absorbSetCookie(response.headers)
      const bytes = new Uint8Array(await response.arrayBuffer())
      const contentType = response.headers.get('content-type') ?? ''
      return {
        status: response.status,
        headers: response.headers,
        bytes,
        isJson: contentType.includes('json'),
      }
    } finally {
      clearTimeout(timer)
    }
  }

  async ensureCsrf() {
    if (!this.#cookies.has('sdl_csrf')) {
      await this.request('GET', '/api/v1/auth/csrf')
    }
    return this.#cookies.get('sdl_csrf')
  }

  async loginWithPassword(username, password) {
    await this.ensureCsrf()
    const challenge = await this.request('GET', '/api/v1/auth/captcha')
    if (challenge.status !== 200) {
      return { ok: false, detail: `captcha HTTP ${challenge.status}` }
    }
    const { id, nonce } = JSON.parse(new TextDecoder().decode(challenge.bytes))
    const counter = solveCaptcha(nonce)
    const response = await this.request('POST', '/api/v1/auth/login', {
      withCsrf: true,
      body: { username, password, captcha: { id, counter } },
    })
    const text = new TextDecoder().decode(response.bytes)
    if (response.status !== 200) return { ok: false, detail: `login HTTP ${response.status}: ${text}` }
    const body = JSON.parse(text)
    if (body.otpRequired) return { ok: false, detail: 'akun ini wajib OTP; pakai suntikan sesi' }
    return { ok: true, detail: 'login password berhasil' }
  }
}
