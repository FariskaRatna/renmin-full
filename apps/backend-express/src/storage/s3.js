import { createHash, createHmac } from 'node:crypto'

/**
 * R6C K26: klien S3 minimal (path-style, AWS Signature V4) untuk RustFS.
 *
 * Sengaja BUKAN @aws-sdk/client-s3: kita hanya butuh lima operasi, dan SDK itu menarik puluhan paket
 * @smithy/* ke dalam image produksi. Penandatanganan memakai node:crypto dan diuji dengan vektor
 * resmi AWS (test/storage.test.js); perilaku nyata diuji terhadap RustFS (verify/r6c-object-storage.js).
 *
 * Kontrak galat:
 *   - get() mengembalikan null untuk 404 (objek tidak ada) — pemanggil menganggapnya rusak/hilang.
 *   - Galat jaringan, timeout, dan status selain sukses/404 dilempar sebagai S3Error. Lapisan files.js
 *     menerjemahkannya menjadi FileStorageUnavailable (503 file_storage_unavailable).
 *   - Pesan galat TIDAK memuat kredensial, header Authorization, maupun isi objek.
 */

export class S3Error extends Error {
  constructor(message, status = 0) {
    super(message)
    this.name = 'S3Error'
    this.status = status
  }
}

const EMPTY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'

const sha256Hex = (data) => createHash('sha256').update(data).digest('hex')
const hmac = (key, data) => createHmac('sha256', key).update(data).digest()

/** URI-encode RFC 3986 seperti yang dituntut SigV4 (huruf besar, `~` tidak di-encode). */
export function uriEncode(value, keepSlash = false) {
  let out = ''
  for (const byte of Buffer.from(String(value), 'utf8')) {
    const ch = String.fromCharCode(byte)
    if (/[A-Za-z0-9\-._~]/.test(ch) || (keepSlash && ch === '/')) out += ch
    else out += `%${byte.toString(16).toUpperCase().padStart(2, '0')}`
  }
  return out
}

/**
 * Tanda tangan SigV4 murni (tanpa I/O), diekspor untuk diuji dengan vektor resmi.
 * `headers`: objek nama->nilai (nama huruf kecil), WAJIB memuat `host`, `x-amz-date`, `x-amz-content-sha256`.
 * `path`: path kanonik yang SUDAH di-encode. `query`: objek nama->nilai mentah.
 */
export function signV4({ method, path, query = {}, headers, payloadHash, accessKey, secretKey, region, service = 's3' }) {
  const amzDate = headers['x-amz-date']
  const day = amzDate.slice(0, 8)
  const canonicalQuery = Object.keys(query).sort()
    .map((k) => `${uriEncode(k)}=${uriEncode(query[k])}`).join('&')
  const names = Object.keys(headers).map((h) => h.toLowerCase()).sort()
  const canonicalHeaders = names.map((h) => `${h}:${String(headers[h]).trim().replace(/\s+/g, ' ')}\n`).join('')
  const signedHeaders = names.join(';')
  const canonicalRequest = [method, path, canonicalQuery, canonicalHeaders, signedHeaders, payloadHash].join('\n')
  const scope = `${day}/${region}/${service}/aws4_request`
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n')
  const kDate = hmac(`AWS4${secretKey}`, day)
  const kSigning = hmac(hmac(hmac(kDate, region), service), 'aws4_request')
  const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex')
  return {
    signature,
    authorization: `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  }
}

function amzNow(now) {
  return new Date(now).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

function xmlDecode(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
}

/**
 * @param {{endpoint:string, bucket:string, accessKey:string, secretKey:string, region?:string}} cfg
 * @param {{timeoutMs?:number, fetchImpl?:typeof fetch, now?:()=>number}} [opts]
 */
export function createS3Client(cfg, opts = {}) {
  const endpoint = new URL(cfg.endpoint)
  const region = cfg.region || 'us-east-1'
  const timeoutMs = opts.timeoutMs ?? 10_000
  const fetchImpl = opts.fetchImpl ?? fetch
  const now = opts.now ?? Date.now

  async function request(method, key, { query = {}, body, timeoutMs: t } = {}) {
    const path = `/${uriEncode(cfg.bucket)}${key === undefined ? '' : `/${uriEncode(key, true)}`}`
    const payloadHash = body ? sha256Hex(body) : EMPTY_SHA256
    const headers = {
      host: endpoint.host,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzNow(now()),
    }
    const { authorization } = signV4({ method, path, query, headers, payloadHash, accessKey: cfg.accessKey, secretKey: cfg.secretKey, region })
    const qs = Object.keys(query).sort().map((k) => `${uriEncode(k)}=${uriEncode(query[k])}`).join('&')
    const url = `${endpoint.protocol}//${endpoint.host}${path}${qs ? `?${qs}` : ''}`
    const sendHeaders = { 'x-amz-content-sha256': headers['x-amz-content-sha256'], 'x-amz-date': headers['x-amz-date'], authorization }
    if (body) sendHeaders['content-type'] = 'application/octet-stream'
    let res
    try {
      // redirect:'error' (review S1): balasan 3xx dari endpoint tidak pernah diikuti ke host lain.
      res = await fetchImpl(url, { method, headers: sendHeaders, body, redirect: 'error', signal: AbortSignal.timeout(t ?? timeoutMs) })
    } catch (error) {
      throw new S3Error(`s3 ${method} failed: ${error?.name === 'TimeoutError' ? 'timeout' : 'network'}`)
    }
    return res
  }

  async function drain(res) {
    try { await res.arrayBuffer() } catch { /* abaikan */ }
  }

  return {
    region,

    async put(key, body) {
      const res = await request('PUT', key, { body })
      await drain(res)
      if (!res.ok) throw new S3Error(`s3 PUT status ${res.status}`, res.status)
    },

    /** Buffer isi objek, atau null bila objek tidak ada (404). */
    async get(key) {
      const res = await request('GET', key)
      if (res.status === 404) { await drain(res); return null }
      if (!res.ok) { await drain(res); throw new S3Error(`s3 GET status ${res.status}`, res.status) }
      try {
        return Buffer.from(await res.arrayBuffer())
      } catch {
        throw new S3Error('s3 GET body read failed')
      }
    },

    /** Idempoten: objek yang sudah tidak ada tidak dianggap galat. */
    async delete(key) {
      const res = await request('DELETE', key)
      await drain(res)
      if (!res.ok && res.status !== 404) throw new S3Error(`s3 DELETE status ${res.status}`, res.status)
    },

    /** Satu halaman ListObjectsV2: { items:[{key, lastModified:Date}], next: token|null }. */
    async list(prefix, continuationToken) {
      const query = { 'list-type': '2', prefix, 'max-keys': '1000' }
      if (continuationToken) query['continuation-token'] = continuationToken
      const res = await request('GET', undefined, { query })
      const text = await res.text().catch(() => '')
      if (!res.ok) throw new S3Error(`s3 LIST status ${res.status}`, res.status)
      const items = []
      for (const m of text.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
        const k = /<Key>([\s\S]*?)<\/Key>/.exec(m[1])
        const lm = /<LastModified>([\s\S]*?)<\/LastModified>/.exec(m[1])
        if (!k || !lm) throw new S3Error('s3 LIST malformed')
        const lastModified = new Date(lm[1])
        if (Number.isNaN(lastModified.getTime())) throw new S3Error('s3 LIST malformed')
        items.push({ key: xmlDecode(k[1]), lastModified })
      }
      const truncated = /<IsTruncated>true<\/IsTruncated>/.test(text)
      const next = /<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/.exec(text)
      if (truncated && !next) throw new S3Error('s3 LIST malformed')
      return { items, next: truncated ? xmlDecode(next[1]) : null }
    },

    /** true bila bucket terjangkau dan kredensial diterima. */
    async headBucket(timeout = 2000) {
      try {
        const res = await request('HEAD', undefined, { timeoutMs: timeout })
        await drain(res)
        return res.ok
      } catch {
        return false
      }
    },
  }
}
