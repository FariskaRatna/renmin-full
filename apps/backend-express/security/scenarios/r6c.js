import { createHash, randomBytes } from 'node:crypto'
import { createServer } from 'node:http'

import { createApp } from '../../src/app.js'
import { Mailer } from '../../src/auth/mailer.js'
import { createS3Client, signV4 } from '../../src/storage/s3.js'
import { equal, status, truthy } from '../assert.js'
import { Browser } from '../browser.js'

/**
 * R6C — object storage RustFS untuk lampiran (migrasi 074). EXPRESS SAJA: `x8_`–`x11_`, setelah x7.
 *
 * App KEDUA dinyalakan dalam mode s3 terhadap RustFS sekali pakai di jaringan terisolasi yang sama (bucket uji
 * dibuat di sini), di samping app mode db milik SecurityEnv. Database, secret, dan sesi sama; hanya tempat byte
 * disimpan yang berbeda. Yang dibuktikan:
 *   x8  berkas yang isinya DI RUSTFS tetap disaring SQL sebelum objek diambil: unit lain / tanpa hak Terbatas
 *       mendapat respons BYTE-IDENTIK dengan id fiktif, dan identik dengan app mode db (arsip Sumda Biasa+Terbatas,
 *       berkas persuratan antar-unit). Pemegang hak menerima isi asli.
 *   x9  Superadmin dan akun must_change_password tetap ditolak dari unduhan berkas di RustFS, sama dengan mode db.
 *   x10 tidak ada respons API yang memuat storage_key, kunci objek `<prefix>/<uuid>`, endpoint, atau nama bucket.
 *   x11 kredensial S3 salah -> unggah 503 file_storage_unavailable tanpa baris/audit, unduh baris RustFS 503, dan
 *       galat S3 (SignatureDoesNotMatch, host, bucket) tidak bocor ke respons. Pembatasan kunci aplikasi ke satu
 *       bucket dibuktikan di Langkah A (403 AccessDenied) — RustFS sekali pakai hanya punya root user.
 */
const AR = '/api/v1/subbagsumda/arsip'
const PS = '/api/v1/persuratan'
const PALSU = '00000000-0000-4000-8000-000000000000'
const BUCKET = 'sdl-sec-r6c'
const PDF = Buffer.from('%PDF-1.4\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n' +
  '3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>> endobj\ntrailer <</Root 1 0 R>>\n%%EOF\n', 'latin1')
const KUNCI_OBJEK = /\b(?:um|uw|ar|ds|ttd|ev|rb|rdb|dk|dtl|dl|sa|atl|(?:sd|bf)-[a-z]{2})\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-/

/** Konteks bersama x8–x11 (diisi x8). */
const st = {}

// R5H38: s3Cfg, buatBucket, appS3, sesiDi juga dipakai x17 (diekspor, perilaku tidak berubah).
export function s3Cfg(overrides = {}) {
  const endpoint = (process.env.SDL_SECURITY_S3_ENDPOINT ?? '').trim()
  const accessKey = (process.env.SDL_SECURITY_S3_ROOT_USER ?? '').trim()
  const secretKey = (process.env.SDL_SECURITY_S3_ROOT_PASSWORD ?? '').trim()
  if (!endpoint || !accessKey || !secretKey) throw new Error('SDL_SECURITY_S3_* tidak ada (RustFS uji tidak dikonfigurasi)')
  return { endpoint, bucket: BUCKET, accessKey, secretKey, region: 'us-east-1', ...overrides }
}

export async function buatBucket(cfg) {
  const u = new URL(cfg.endpoint)
  const empty = createHash('sha256').update('').digest('hex')
  const headers = { host: u.host, 'x-amz-content-sha256': empty, 'x-amz-date': new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '') }
  const { authorization } = signV4({ method: 'PUT', path: `/${cfg.bucket}`, headers, payloadHash: empty, accessKey: cfg.accessKey, secretKey: cfg.secretKey, region: cfg.region })
  const r = await fetch(`${cfg.endpoint}/${cfg.bucket}`, { method: 'PUT', headers: { 'x-amz-content-sha256': empty, 'x-amz-date': headers['x-amz-date'], authorization } })
  const t = await r.text()
  if (!r.ok && !/BucketAlreadyOwnedByYou/.test(t)) throw new Error(`buat bucket uji: HTTP ${r.status}`)
}

export async function appS3(env, s3, fileKey) {
  const server = createServer(createApp({
    pool: env.pool,
    config: { ...env.config, fileStorage: 's3', fileKey, s3 },
    mailer: new Mailer({ host: '', port: 587, username: '', password: '', from: '' }),
  }))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) }
}

/** Sesi pada app tertentu (login sungguhan; sesi tersimpan di DB yang sama). */
export async function sesiDi(base, username) {
  const b = new Browser(base)
  await b.bootstrap()
  await b.login(username, 200)
  return b
}

/** Dua respons identik (status + body byte demi byte). */
function identik(a, b, label) {
  equal(a.status, b.status, `${label}: status`)
  truthy(a.body.equals(b.body), `${label}: body berbeda — ${a.text.slice(0, 120)} vs ${b.text.slice(0, 120)}`)
}

export async function verifyR6CS3Isolation({ env }) {
  const cfg = s3Cfg()
  await buatBucket(cfg)
  st.cfg = cfg
  st.fileKey = randomBytes(32)
  st.s3 = await appS3(env, cfg, st.fileKey)

  const perms = {
    br_r6c_penuh: ['subbagsumda.personel.read', 'subbagsumda.arsip.read', 'subbagsumda.arsip.manage', 'subbagsumda.arsip.restricted', 'persuratan.read', 'persuratan.manage'],
    br_r6c_baca: ['subbagsumda.personel.read', 'subbagsumda.arsip.read', 'persuratan.read'],
  }
  for (const [role, p] of Object.entries(perms)) { await env.createRole(role, role); await env.grantPermissions(role, p) }
  // Batas CAPTCHA 60/menit per IP lintas skenario (pola x6/x7) di DB uji sekali pakai.
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  for (const [name, role, unit] of [['ka_r6c', 'br_r6c_penuh', 'subbagsumda'], ['baca_r6c', 'br_r6c_baca', 'subbagsumda'],
    ['luar_r6c', 'br_r6c_penuh', 'subbagren'], ['mcp_r6c', 'br_r6c_penuh', 'subbagsumda']]) {
    const u = await env.createUser(name)
    await env.attachUnit(u.id, unit)
    await env.grant(u.id, role, unit, 'unit', { reason: 'Isolated R6C grant only' })
  }
  const ka = await sesiDi(st.s3.base, 'ka_r6c')
  const baca = await sesiDi(st.s3.base, 'baca_r6c')
  const luar = await sesiDi(st.s3.base, 'luar_r6c')
  const bacaDb = await env.newSession('baca_r6c')
  const luarDb = await env.newSession('luar_r6c')
  st.ka = ka

  // ---- Arsip Sumda Biasa + Terbatas, lampiran disimpan lewat app s3 ----
  const isi = (extra) => ({ nomor: 'SEC/R6C/1', jenis: 'SURAT_KEPUTUSAN', perihal: 'Arsip uji R6C', tanggal: '2026-11-01', asalTujuan: '', kodeKlasifikasi: '',
    lokasiSimpan: '', retensiSampai: '', kerahasiaan: 'BIASA', catatan: '', personelId: null, suratId: null, ...extra })
  const item = (r) => { const j = JSON.parse(r.text); if (!j.item) throw new Error(`tanpa item: HTTP ${r.status} ${r.text.slice(0, 160)}`); return j.item }
  const biasa = item(status(await ka.call('POST', AR, isi({}), true), 201, 'buat arsip Biasa'))
  const terbatas = item(status(await ka.call('POST', AR, isi({ kerahasiaan: 'TERBATAS', perihal: 'SK pribadi R6C' }), true), 201, 'buat arsip Terbatas'))
  const unggah = async (id) => JSON.parse(status(await ka.upload(`${AR}/${id}/lampiran`, { filename: 'sk-r6c.pdf', data: PDF }), 201, 'unggah lampiran (s3)').text).id
  const lB = await unggah(biasa.id)
  const lT = await unggah(terbatas.id)
  const kunci = (await env.pool.query('SELECT id::text, storage_key, body IS NULL AS kosong FROM sdl_sumda_arsip_lampiran WHERE id = ANY($1::uuid[])', [[lB, lT]])).rows
  truthy(kunci.length === 2 && kunci.every((r) => r.storage_key && r.kosong), `lampiran harus di RustFS (storage_key terisi, body NULL): ${JSON.stringify(kunci)}`)
  const obj = await createS3Client(cfg).get(kunci[0].storage_key)
  truthy(obj && obj.subarray(0, 4).toString() === 'SDL1' && !obj.includes(Buffer.from('%PDF')), 'objek di bucket harus tersegel SDL1, bukan PDF polos')
  st.lampiran = { biasa: biasa.id, terbatas: terbatas.id, lB, lT }

  // Pemegang hak menerima isi asli dari RustFS.
  const dKa = status(await ka.call('GET', `${AR}/${terbatas.id}/lampiran/${lT}`), 200, 'pemegang hak Terbatas unduh')
  truthy(dKa.body.equals(PDF), 'isi unduhan harus byte-identik dengan PDF asli')

  // Unit lain: Biasa maupun Terbatas -> sama dengan id fiktif, sama dengan app db.
  for (const [label, aid, lid] of [['Biasa', biasa.id, lB], ['Terbatas', terbatas.id, lT]]) {
    const nyata = await luar.call('GET', `${AR}/${aid}/lampiran/${lid}`)
    const fiktif = await luar.call('GET', `${AR}/${PALSU}/lampiran/${lid}`)
    identik(nyata, fiktif, `unit lain, lampiran ${label} vs id fiktif`)
    identik(nyata, await luarDb.call('GET', `${AR}/${aid}/lampiran/${lid}`), `unit lain, lampiran ${label}: app s3 vs app db`)
    truthy(nyata.status === 403 || nyata.status === 404, `unit lain harus ditolak, bukan HTTP ${nyata.status}`)
  }
  // Pembaca tanpa hak Terbatas.
  const tB = status(await baca.call('GET', `${AR}/${terbatas.id}/lampiran/${lT}`), 404, 'pembaca tanpa hak Terbatas')
  identik(tB, await baca.call('GET', `${AR}/${PALSU}/lampiran/${lT}`), 'tanpa hak Terbatas vs id fiktif')
  identik(tB, await bacaDb.call('GET', `${AR}/${terbatas.id}/lampiran/${lT}`), 'tanpa hak Terbatas: app s3 vs app db')

  // ---- Persuratan antar-unit: berkas surat keluar Sumda, diakses unit lain ----
  const draf = { perihal: 'Surat uji R6C', sifat: 'Biasa', jenisSurat: 'ND', kodeArsip: 'BIN.1.', ringkasan: '', tujuanUnit: ['subbagbinfung'], tujuanEksternal: '' }
  const ds = status(await ka.call('POST', `${PS}/subbagsumda/keluar`, draf, true), 201, 'buat surat keluar Sumda')
  const sid = JSON.parse(ds.text).id ?? JSON.parse(ds.text).item?.id
  const bid = JSON.parse(status(await ka.upload(`${PS}/subbagsumda/keluar/${sid}/berkas?peran=lampiran`, { filename: 'lampiran-r6c.pdf', data: PDF }), 201, 'unggah berkas persuratan (s3)').text).id
  const sk = (await env.pool.query('SELECT storage_key FROM sdl_surat_antar_berkas WHERE id=$1', [bid])).rows[0]
  truthy(Boolean(sk?.storage_key), 'berkas persuratan harus di RustFS')
  for (const unit of ['subbagsumda', 'subbagren']) {
    const nyata = await luar.call('GET', `${PS}/${unit}/keluar/${sid}/berkas/${bid}`)
    const fiktif = await luar.call('GET', `${PS}/${unit}/keluar/${PALSU}/berkas/${bid}`)
    identik(nyata, fiktif, `persuratan via /${unit}: unit lain vs id fiktif`)
    identik(nyata, await luarDb.call('GET', `${PS}/${unit}/keluar/${sid}/berkas/${bid}`), `persuratan via /${unit}: app s3 vs app db`)
    truthy(nyata.status === 403 || nyata.status === 404, `unit lain harus ditolak, bukan HTTP ${nyata.status}`)
  }
  status(await ka.call('GET', `${PS}/subbagsumda/keluar/${sid}/berkas/${bid}`), 200, 'pemilik unit unduh berkas persuratan')
  st.persuratan = { sid, bid }
}

export async function verifyR6CGuards({ env }) {
  if (!st.s3) throw new Error('x8 tidak berjalan; state R6C kosong')
  const { biasa, lB } = st.lampiran
  const path = `${AR}/${biasa}/lampiran/${lB}`
  // Superadmin (OTP wajib) di app s3.
  const sa = new Browser(st.s3.base)
  await sa.bootstrap()
  const { challenge, code } = await env.setOTPChallenge(env.users.get('sa_r2d5'))
  status(await sa.call('POST', '/api/v1/auth/verify-otp', { challenge, code }, true), 200, 'login Superadmin di app s3')
  const saDb = await env.loginSuperadmin()
  const rSa = status(await sa.call('GET', path), 403, 'Superadmin unduh lampiran RustFS')
  identik(rSa, await saDb.call('GET', path), 'Superadmin: app s3 vs app db')
  // must_change_password: sesi sah, lalu flag dinyalakan -> guard menolak.
  const mcp = await sesiDi(st.s3.base, 'mcp_r6c')
  const mcpDb = await env.newSession('mcp_r6c')
  status(await mcp.call('GET', path), 200, 'mcp_r6c sebelum flag (kontrol positif)')
  await env.pool.query("UPDATE sdl_users SET must_change_password=TRUE WHERE username='mcp_r6c'")
  try {
    const r = await mcp.call('GET', path)
    truthy(r.status === 403, `must_change_password harus 403, bukan HTTP ${r.status}`)
    identik(r, await mcpDb.call('GET', path), 'must_change_password: app s3 vs app db')
    truthy(!r.body.includes(PDF.subarray(0, 8)), 'tidak ada isi berkas pada respons penolakan')
  } finally {
    await env.pool.query("UPDATE sdl_users SET must_change_password=FALSE WHERE username='mcp_r6c'")
  }
}

export async function verifyR6CNoLeak() {
  if (!st.s3) throw new Error('x8 tidak berjalan; state R6C kosong')
  const { biasa, terbatas } = st.lampiran
  const { sid } = st.persuratan
  const host = new URL(st.cfg.endpoint).host
  const respons = [
    await st.ka.call('GET', `${AR}/${biasa}`),
    await st.ka.call('GET', `${AR}/${terbatas}`),
    await st.ka.call('GET', `${AR}?size=50`),
    await st.ka.call('GET', `${PS}/subbagsumda/keluar`),
    await st.ka.call('GET', `${PS}/subbagsumda/keluar/${sid}`),
  ]
  for (const [i, r] of respons.entries()) {
    truthy(r.status === 200 || r.status === 404, `respons ${i}: HTTP ${r.status}`)
    for (const larangan of ['storage_key', 'storageKey', host, st.cfg.bucket, st.cfg.endpoint]) {
      truthy(!r.text.includes(larangan), `respons ${i} memuat ${JSON.stringify(larangan)}`)
    }
    truthy(!KUNCI_OBJEK.test(r.text), `respons ${i} memuat kunci objek RustFS`)
  }
}

export async function verifyR6CBadCredentials({ env }) {
  if (!st.s3) throw new Error('x8 tidak berjalan; state R6C kosong')
  const salah = await appS3(env, { ...st.cfg, secretKey: `${st.cfg.secretKey}x` }, st.fileKey)
  try {
    const ka = await sesiDi(salah.base, 'ka_r6c')
    const { biasa, lB } = st.lampiran
    const sebelum = (await env.pool.query('SELECT count(*)::int AS n FROM sdl_sumda_arsip_lampiran WHERE arsip_id=$1', [biasa])).rows[0].n
    const auditSebelum = (await env.pool.query("SELECT count(*)::int AS n FROM sdl_audit_events WHERE event_key LIKE 'subbagsumda.arsip.lampiran%'")).rows[0].n
    const up = await ka.upload(`${AR}/${biasa}/lampiran`, { filename: 'gagal.pdf', data: PDF })
    status(up, 503, 'unggah dengan kredensial S3 salah')
    equal(JSON.parse(up.text).error, 'file_storage_unavailable', 'kode galat unggah')
    equal((await env.pool.query('SELECT count(*)::int AS n FROM sdl_sumda_arsip_lampiran WHERE arsip_id=$1', [biasa])).rows[0].n, sebelum, 'tidak ada baris baru')
    equal((await env.pool.query("SELECT count(*)::int AS n FROM sdl_audit_events WHERE event_key LIKE 'subbagsumda.arsip.lampiran%'")).rows[0].n, auditSebelum, 'tidak ada audit baru')
    const dl = status(await ka.call('GET', `${AR}/${biasa}/lampiran/${lB}`), 503, 'unduh baris RustFS dengan kredensial salah')
    equal(JSON.parse(dl.text).error, 'file_storage_unavailable', 'kode galat unduh')
    for (const r of [up, dl]) {
      for (const larangan of ['SignatureDoesNotMatch', 'AccessDenied', 'InvalidAccessKeyId', new URL(st.cfg.endpoint).host, st.cfg.bucket]) {
        truthy(!r.text.includes(larangan), `respons galat membocorkan ${JSON.stringify(larangan)}`)
      }
    }
  } finally {
    await salah.close()
    await st.s3.close()
  }
}

/**
 * x12 (review S2) — URUTAN: penyaringan SQL terjadi SEBELUM objek diambil. Respons penolakan yang byte-identik
 * (x8) belum membuktikan urutan; di sini app s3 memakai klien S3 mata-mata yang menghitung GET. Setiap penolakan
 * (unit lain, tanpa hak Terbatas, persuratan unit lain) wajib terjadi dengan NOL GET; kontrol positif (pemegang
 * hak) tepat satu GET, supaya mata-matanya terbukti menghitung.
 */
export async function verifyR6CFilterBeforeFetch({ env }) {
  if (!st.lampiran) throw new Error('x8 tidak berjalan; state R6C kosong')
  const { createFileStore } = await import('../../src/storage/files.js')
  const asli = createS3Client(st.cfg)
  let gets = 0
  const mataMata = { ...asli, get: async (k) => { gets++; return asli.get(k) } }
  const config = { ...env.config, fileStorage: 's3', fileKey: st.fileKey, s3: st.cfg }
  const server = createServer(createApp({
    pool: env.pool, config, files: createFileStore(config, { client: mataMata }),
    mailer: new Mailer({ host: '', port: 587, username: '', password: '', from: '' }),
  }))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
    const ka = await sesiDi(base, 'ka_r6c')
    const baca = await sesiDi(base, 'baca_r6c')
    const luar = await sesiDi(base, 'luar_r6c')
    const { biasa, terbatas, lB, lT } = st.lampiran
    const { sid, bid } = st.persuratan
    const tolak = [
      ['unit lain → lampiran Biasa', luar, `${AR}/${biasa}/lampiran/${lB}`],
      ['unit lain → lampiran Terbatas', luar, `${AR}/${terbatas}/lampiran/${lT}`],
      ['tanpa hak Terbatas → lampiran Terbatas', baca, `${AR}/${terbatas}/lampiran/${lT}`],
      ['unit lain → berkas persuratan (via unit pemilik)', luar, `${PS}/subbagsumda/keluar/${sid}/berkas/${bid}`],
      ['unit lain → berkas persuratan (via unit sendiri)', luar, `${PS}/subbagren/keluar/${sid}/berkas/${bid}`],
    ]
    for (const [label, who, path] of tolak) {
      const sebelum = gets
      const r = await who.call('GET', path)
      truthy(r.status === 403 || r.status === 404, `${label}: harus ditolak, bukan HTTP ${r.status}`)
      equal(gets - sebelum, 0, `${label}: objek diambil SEBELUM penolakan (GET ke RustFS)`)
    }
    const sebelum = gets
    const ok = status(await ka.call('GET', `${AR}/${terbatas}/lampiran/${lT}`), 200, 'kontrol positif: pemegang hak unduh')
    truthy(ok.body.equals(PDF), 'kontrol positif: isi byte-identik')
    equal(gets - sebelum, 1, 'kontrol positif: tepat satu GET')
  } finally {
    await new Promise((r) => server.close(r))
  }
}
