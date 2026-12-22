import { createHash } from 'node:crypto'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const TIMESTAMP_RE =
  /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})?| \d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?)$/
const HEX64_RE = /^[0-9a-f]{64}$/i

const TOKEN43_RE = /^[A-Za-z0-9_-]{43}$/
const TOKEN24_RE = /^[A-Za-z0-9_-]{24}$/

const HEADER_ALLOWLIST = [
  'content-type',
  'content-disposition',
  'cache-control',
  'x-content-type-options',
  'x-frame-options',
  'referrer-policy',
  'location',
  'allow',
]

export class Normalizer {
  #uuids = new Map()

  #placeholderFor(uuid) {
    const key = uuid.toLowerCase()
    let existing = this.#uuids.get(key)
    if (!existing) {
      existing = `<uuid:${this.#uuids.size + 1}>`
      this.#uuids.set(key, existing)
    }
    return existing
  }

  value(input) {
    if (typeof input === 'string') return this.#string(input)
    if (Array.isArray(input)) return input.map((item) => this.value(item))
    if (input && typeof input === 'object') {
      const out = {}
      for (const key of Object.keys(input).sort()) out[key] = this.value(input[key])
      return out
    }
    return input
  }

  #string(value) {
    if (UUID_RE.test(value)) return this.#placeholderFor(value)
    if (TIMESTAMP_RE.test(value)) return '<timestamp>'
    if (HEX64_RE.test(value)) return '<hex64>'
    if (TOKEN43_RE.test(value)) return '<token43>'
    if (TOKEN24_RE.test(value)) return '<token24>'
    return value
  }

  headers(raw) {
    const out = {}
    for (const name of HEADER_ALLOWLIST) {
      const value = raw.get(name)
      if (value !== null) out[name] = value
    }
    // Set-Cookie dicatat sebagai atributnya saja; nilai token selalu berubah.
    const cookies = typeof raw.getSetCookie === 'function' ? raw.getSetCookie() : []
    if (cookies.length > 0) {
      out['set-cookie'] = cookies
        .map((cookie) => {
          const [pair, ...attrs] = cookie.split(';')
          const name = pair?.split('=')[0]?.trim() ?? ''
          const normalizedAttrs = attrs.map((a) => a.trim()).sort()
          return [`${name}=<value>`, ...normalizedAttrs].join('; ')
        })
        .sort()
        .join(' || ')
    }
    return out
  }

  static renumber(parts) {
    const seen = new Map()
    const token = (match) => {
      let replacement = seen.get(match)
      if (!replacement) {
        replacement = `<uuid:${seen.size + 1}>`
        seen.set(match, replacement)
      }
      return replacement
    }
    const walk = (input) => {
      if (typeof input === 'string') return input.replace(/<uuid:\d+>/g, token)
      if (Array.isArray(input)) return input.map(walk)
      if (input && typeof input === 'object') {
        const out = {}
        for (const key of Object.keys(input)) out[key] = walk(input[key])
        return out
      }
      return input
    }
    return parts.map(walk)
  }

  /** Body non-JSON (unduhan berkas) direkam sebagai sidik jari, bukan isi. */
  binary(bytes) {
    return {
      kind: 'binary',
      byteLength: bytes.byteLength,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    }
  }
}
