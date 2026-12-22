import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import test from 'node:test'

import { loadConfig } from '../src/config.js'
import { openEvidence, sealEvidence } from '../src/crypto/evidence.js'
import { FILE_TABLES_SESUDAH_074, R6C_FILE_TABLES } from '../src/migrations/safety.js'
import { FileIntegrityError, FileStorageUnavailable, createFileStore, fileErrorResponse } from '../src/storage/files.js'
import { createS3Client, signV4 } from '../src/storage/s3.js'
import { FILE_TABLES, STORAGE_KEY_PATTERN } from '../src/storage/tabel.js'

const AWS_KEY = 'AKIAIOSFODNN7EXAMPLE'
const AWS_SECRET = 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY'
const EMPTY = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'

test('SigV4: vektor resmi AWS "GET Object" (examplebucket/test.txt, Range)', () => {
  const { signature } = signV4({
    method: 'GET',
    path: '/test.txt',
    payloadHash: EMPTY,
    accessKey: AWS_KEY,
    secretKey: AWS_SECRET,
    region: 'us-east-1',
    headers: {
      host: 'examplebucket.s3.amazonaws.com',
      range: 'bytes=0-9',
      'x-amz-content-sha256': EMPTY,
      'x-amz-date': '20130524T000000Z',
    },
  })
  assert.equal(signature, 'f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41')
})

test('SigV4: vektor resmi AWS "GET Bucket (List Objects)" (max-keys=2, prefix=J)', () => {
  const { signature } = signV4({
    method: 'GET',
    path: '/',
    query: { prefix: 'J', 'max-keys': '2' },
    payloadHash: EMPTY,
    accessKey: AWS_KEY,
    secretKey: AWS_SECRET,
    region: 'us-east-1',
    headers: {
      host: 'examplebucket.s3.amazonaws.com',
      'x-amz-content-sha256': EMPTY,
      'x-amz-date': '20130524T000000Z',
    },
  })
  assert.equal(signature, '34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7')
})

test('registri tabel = daftar 074 yang ditinjau, prefix unik, segel per golongan', () => {
  assert.deepEqual(
    Object.entries(FILE_TABLES).map(([t, s]) => [t, s.column]),
    [...R6C_FILE_TABLES, ...FILE_TABLES_SESUDAH_074],
  )
  const prefixes = Object.values(FILE_TABLES).map((s) => s.prefix)
  assert.equal(new Set(prefixes).size, prefixes.length)
  // Tidak ada prefix yang merupakan awalan prefix lain (pembersih LIST per prefix + '/').
  for (const p of prefixes) assert.match(`${p}/00000000-0000-4000-8000-000000000000`, STORAGE_KEY_PATTERN)
  const polos = [
    'sdl_urmin_incoming_attachments',
    'sdl_unit_work_files',
    'sdl_leadership_directive_files',
    'sdl_urmin_disposition_files',
    'sdl_outgoing_signed_files',
  ]
  for (const [t, s] of Object.entries(FILE_TABLES)) assert.equal(s.segel, polos.includes(t) ? 'file' : 'evidence', t)
})

const BASE_ENV = {
  DATABASE_URL: 'postgres://x',
  SDL_ENV: 'development',
  SDL_AUTH_SECRET: 'a'.repeat(64),
  SDL_EVIDENCE_KEY: 'b'.repeat(64),
}
const S3_ENV = {
  SDL_S3_ENDPOINT: 'http://rustfs:9000',
  SDL_S3_BUCKET: 'sdl-files',
  SDL_S3_ACCESS_KEY: 'appkey',
  SDL_S3_SECRET_KEY: 'appsecret',
}

test('config: bawaan db; mode s3 tanpa konfigurasi lengkap menolak start (K6)', () => {
  const c = loadConfig(BASE_ENV)
  assert.equal(c.fileStorage, 'db')
  assert.equal(c.s3, undefined)
  assert.throws(() => loadConfig({ ...BASE_ENV, SDL_FILE_STORAGE: 'S3' }), /must be "db" or "s3"/)
  assert.throws(() => loadConfig({ ...BASE_ENV, SDL_FILE_STORAGE: 's3', ...S3_ENV }), /SDL_FILE_KEY/)
  assert.throws(() => loadConfig({ ...BASE_ENV, SDL_FILE_STORAGE: 's3', SDL_FILE_KEY: 'c'.repeat(64) }), /SDL_S3_/)
  for (const bad of [
    { SDL_S3_ENDPOINT: 'ftp://rustfs:9000' },
    { SDL_S3_ENDPOINT: 'http://user:pw@rustfs:9000' },
    { SDL_S3_ENDPOINT: 'http://rustfs:9000/bucket' },
    { SDL_S3_BUCKET: 'SDL_FILES' },
    { SDL_S3_SECRET_KEY: '' },
  ]) {
    assert.throws(
      () => loadConfig({ ...BASE_ENV, SDL_FILE_STORAGE: 's3', SDL_FILE_KEY: 'c'.repeat(64), ...S3_ENV, ...bad }),
      /SDL_S3_/,
      JSON.stringify(bad),
    )
  }
  const ok = loadConfig({ ...BASE_ENV, SDL_FILE_STORAGE: 's3', SDL_FILE_KEY: 'c'.repeat(64), ...S3_ENV })
  assert.equal(ok.fileStorage, 's3')
  assert.deepEqual(ok.s3, {
    endpoint: 'http://rustfs:9000',
    bucket: 'sdl-files',
    accessKey: 'appkey',
    secretKey: 'appsecret',
    region: 'us-east-1',
  })
  // Mode db: S3 setengah isi tidak menggagalkan start, hanya tidak dipakai.
  const half = loadConfig({ ...BASE_ENV, SDL_S3_ENDPOINT: 'http://rustfs:9000' })
  assert.equal(half.s3, undefined)
  assert.equal(half.s3Issue, 'incomplete')
})

test('config: SDL_FILE_KEY wajib berbeda dari dua kunci lain', () => {
  assert.throws(() => loadConfig({ ...BASE_ENV, SDL_FILE_KEY: 'a'.repeat(64) }), /must differ/)
  assert.throws(() => loadConfig({ ...BASE_ENV, SDL_FILE_KEY: 'B'.repeat(64) }), /must differ/)
})

function fakeClient() {
  const objects = new Map()
  return {
    objects,
    down: false,
    async put(k, b) {
      if (this.down) throw new Error('x')
      objects.set(k, Buffer.from(b))
    },
    async get(k) {
      if (this.down) throw new Error('x')
      return objects.has(k) ? Buffer.from(objects.get(k)) : null
    },
    async delete(k) {
      if (this.down) throw new Error('x')
      objects.delete(k)
    },
  }
}

const FILE_KEY = randomBytes(32)
const EVID_KEY = randomBytes(32)

test('mode db: simpan tidak menyentuh S3 dan ambil mengembalikan kolom lama', async () => {
  const client = fakeClient()
  const files = createFileStore({ fileStorage: 'db', fileKey: FILE_KEY }, { client })
  const data = Buffer.from('%PDF-1.4 isi')
  const s = await files.simpan('sdl_unit_work_files', data)
  assert.equal(s.storageKey, null)
  assert.equal(s.body, data)
  assert.equal(client.objects.size, 0)
  assert.equal(await files.ambil('sdl_unit_work_files', null, data), data)
})

test('mode s3, tabel polos: objek tersegel FILE_KEY, kunci acak tanpa nama berkas, ambil membuka segel', async () => {
  const client = fakeClient()
  const files = createFileStore({ fileStorage: 's3', fileKey: FILE_KEY }, { client })
  const data = Buffer.from('%PDF-1.7 rahasia surat')
  const s = await files.simpan('sdl_urmin_incoming_attachments', data)
  assert.equal(s.body, null)
  assert.match(s.storageKey, /^um\/[0-9a-f-]{36}$/)
  const stored = client.objects.get(s.storageKey)
  assert.equal(stored.subarray(0, 4).toString(), 'SDL1')
  assert.ok(!stored.includes(data))
  assert.deepEqual(openEvidence(FILE_KEY, stored), data)
  assert.deepEqual(await files.ambil('sdl_urmin_incoming_attachments', s.storageKey, null), data)
  await s.batalkan()
  assert.equal(client.objects.size, 0)
})

test('mode s3, tabel evidence: diunggah byte-identik; isi polos ditolak (pengaman golongan)', async () => {
  const client = fakeClient()
  const files = createFileStore({ fileStorage: 's3', fileKey: FILE_KEY }, { client })
  const sealed = sealEvidence(EVID_KEY, Buffer.from('%PDF bukti'))
  const s = await files.simpan('sdl_sumda_arsip_lampiran', sealed)
  assert.ok(client.objects.get(s.storageKey).equals(sealed))
  assert.ok((await files.ambil('sdl_sumda_arsip_lampiran', s.storageKey, null)).equals(sealed))
  await assert.rejects(files.simpan('sdl_sumda_arsip_lampiran', Buffer.from('%PDF polos')), /unsealed/)
  assert.equal(client.objects.size, 1)
})

test('galat: RustFS mati -> FileStorageUnavailable; objek hilang/rusak/kunci asing -> FileIntegrityError', async () => {
  const client = fakeClient()
  const files = createFileStore({ fileStorage: 's3', fileKey: FILE_KEY }, { client })
  const s = await files.simpan('sdl_unit_work_files', Buffer.from('%PDF'))
  client.down = true
  await assert.rejects(files.simpan('sdl_unit_work_files', Buffer.from('%PDF')), FileStorageUnavailable)
  await assert.rejects(files.ambil('sdl_unit_work_files', s.storageKey, null), FileStorageUnavailable)
  client.down = false
  // Baris lama tetap terbaca walau RustFS mati.
  client.down = true
  assert.equal((await files.ambil('sdl_unit_work_files', null, Buffer.from('lama'))).toString(), 'lama')
  client.down = false
  const stored = client.objects.get(s.storageKey)
  stored[stored.length - 1] ^= 1
  await assert.rejects(files.ambil('sdl_unit_work_files', s.storageKey, null), FileIntegrityError)
  await assert.rejects(
    files.ambil('sdl_unit_work_files', 'uw/00000000-0000-4000-8000-000000000000', null),
    FileIntegrityError,
  )
  // Kunci milik prefix tabel lain atau berbentuk asing tidak pernah diteruskan ke S3.
  await assert.rejects(files.ambil('sdl_unit_work_files', s.storageKey.replace(/^uw/, 'um'), null), FileIntegrityError)
  await assert.rejects(files.ambil('sdl_unit_work_files', '../etc/passwd', null), FileIntegrityError)
  // Mode db setelah rollback tanpa konfigurasi S3: baris s3 -> 503, bukan crash (K6).
  const noS3 = createFileStore({ fileStorage: 'db' })
  await assert.rejects(noS3.ambil('sdl_unit_work_files', s.storageKey, null), FileStorageUnavailable)
  assert.deepEqual(fileErrorResponse(new FileStorageUnavailable(), 'x'), {
    status: 503,
    code: 'file_storage_unavailable',
  })
  assert.deepEqual(fileErrorResponse(new FileIntegrityError(), 'integrity_mismatch'), {
    status: 503,
    code: 'integrity_mismatch',
  })
  assert.equal(fileErrorResponse(new Error('lain'), 'x'), null)
})

test('klien S3: permintaan bertanda tangan path-style, 404 = null, LIST diurai', async () => {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({ url, init })
    if (init.method === 'GET' && url.includes('list-type=2')) {
      return new Response(
        '<ListBucketResult><IsTruncated>true</IsTruncated><Contents><Key>um/a&amp;b</Key><LastModified>2026-12-01T00:00:00.000Z</LastModified></Contents><NextContinuationToken>t2</NextContinuationToken></ListBucketResult>',
        { status: 200 },
      )
    }
    if (init.method === 'GET') return new Response(null, { status: 404 })
    return new Response(null, { status: 200 })
  }
  const c = createS3Client(
    { endpoint: 'http://rustfs:9000', bucket: 'sdl-files', accessKey: 'k', secretKey: 's' },
    { fetchImpl, now: () => Date.UTC(2026, 11, 1) },
  )
  await c.put('um/x', Buffer.from('abc'))
  assert.equal(calls[0].url, 'http://rustfs:9000/sdl-files/um/x')
  assert.match(
    calls[0].init.headers.authorization,
    /^AWS4-HMAC-SHA256 Credential=k\/20261201\/us-east-1\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/,
  )
  assert.equal(await c.get('um/x'), null)
  const page = await c.list('um/')
  assert.deepEqual(
    page.items.map((i) => i.key),
    ['um/a&b'],
  )
  assert.equal(page.next, 't2')
  assert.equal(calls[2].url, 'http://rustfs:9000/sdl-files?list-type=2&max-keys=1000&prefix=um%2F')
})

test('review W1: galat SAAT COMMIT ditandai dan objeknya TIDAK dibatalkan; galat lain tetap membatalkan', async () => {
  const { withTransaction } = await import('../src/db.js')
  const klien = (gagalPada) => ({
    async query(sql) {
      if (sql === gagalPada) throw new Error(`gagal ${sql}`)
      return { rows: [] }
    },
    release() {},
  })
  const pool = (gagalPada) => ({ connect: async () => klien(gagalPada) })
  const eCommit = await withTransaction(pool('COMMIT'), async () => 1).catch((e) => e)
  assert.equal(eCommit.commitUncertain, true)
  const eFn = await withTransaction(pool(''), async () => {
    throw new Error('di dalam fn')
  }).catch((e) => e)
  assert.equal(eFn.commitUncertain, undefined)

  const client = fakeClient()
  const files = createFileStore({ fileStorage: 's3', fileKey: FILE_KEY }, { client })
  const a = await files.simpan('sdl_unit_work_files', Buffer.from('%PDF a'))
  await a.batalkan(eCommit)
  assert.ok(client.objects.has(a.storageKey), 'commit tidak pasti: objek harus tetap ada (disapu pembersih bila yatim)')
  await a.batalkan(eFn)
  assert.ok(!client.objects.has(a.storageKey), 'galat sebelum COMMIT: objek dibatalkan')
  const b = await files.simpan('sdl_unit_work_files', Buffer.from('%PDF b'))
  await b.batalkan()
  assert.ok(!client.objects.has(b.storageKey), 'hasil non-sukses tanpa galat: objek dibatalkan')
})

test('review S1: klien S3 tidak mengikuti redirect', async () => {
  let opsi
  const c = createS3Client(
    { endpoint: 'http://rustfs:9000', bucket: 'sdl-files', accessKey: 'k', secretKey: 's' },
    {
      fetchImpl: async (url, init) => {
        opsi = init
        return new Response(null, { status: 200 })
      },
    },
  )
  await c.put('um/x', Buffer.from('a'))
  assert.equal(opsi.redirect, 'error')
})

test('review S8: SDL_FILE_KEY tidak sah di mode db dicatat sebagai fileKeyIssue (tanpa nilai)', () => {
  assert.equal(loadConfig({ ...BASE_ENV, SDL_FILE_KEY: 'bukan-hex' }).fileKeyIssue, 'invalid')
  assert.equal(loadConfig({ ...BASE_ENV }).fileKeyIssue, '')
  assert.equal(loadConfig({ ...BASE_ENV, SDL_FILE_KEY: 'c'.repeat(64) }).fileKeyIssue, '')
})
