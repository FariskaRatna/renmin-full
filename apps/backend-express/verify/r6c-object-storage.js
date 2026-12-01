/**
 * Verifikasi R6C: object storage RustFS untuk lampiran (migrasi 074). EXPRESS SAJA:
 *
 *   H="--env-file .env -f infra/compose.dev.yaml -f infra/compose.express.yaml -f infra/compose.harness.yaml --profile harness"
 *   docker compose $H run --rm --build --entrypoint node harness verify/r6c-object-storage.js
 *
 * Memakai RustFS UJI sekali pakai (`rustfs-uji`, tmpfs) — BUKAN bucket sdl-files — dan menyalakan EMPAT app Express
 * in-process terhadap database pengembangan, masing-masing lewat loadConfig() yang sama dengan produksi:
 *   s3     : SDL_FILE_STORAGE=s3, bucket uji                         (unggahan baru ke RustFS)
 *   db     : SDL_FILE_STORAGE=db, konfigurasi S3 tetap diisi         (rollback resmi, K5)
 *   dbNoS3 : SDL_FILE_STORAGE=db, tanpa konfigurasi S3               (rollback + .env S3 dikosongkan, K6)
 *   mati   : SDL_FILE_STORAGE=s3, endpoint tak terjangkau            (RustFS mati, K4)
 * Kunci SDL_FILE_KEY acak per run; SDL_EVIDENCE_KEY dari env (sama dengan api-express) agar baris lama terbaca.
 *
 * Butir rancangan: 1 unggah→storage_key, body NULL, unduh SHA-256 sama · 2 objek ber-amplop SDL1, kunci tanpa nama
 * berkas · 4 baris db terbaca di app s3 dan sebaliknya · 5 objek diubah 1 byte → kode integritas tabel · 6 RustFS mati
 * → 503 file_storage_unavailable tanpa baris/audit, unduhan lama tetap 200 · hasil non-sukses → objek dibatalkan.
 *
 * MENULIS KE DATABASE PENGEMBANGAN: surat berawalan UJI-R6C- (dibiarkan, pola data [UJI]); SEMUA baris lampiran milik
 * surat uji dihapus di akhir supaya tidak ada baris yang menunjuk ke bucket uji yang ikut lenyap bersama rustfs-uji.
 */
import { createServer } from 'node:http'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import pg from 'pg'

import { HttpClient } from '../harness/client.js'
import { loadConfig as harnessConfig } from '../harness/config.js'
import { HarnessDb } from '../harness/db.js'
import { createApp } from '../src/app.js'
import { Mailer } from '../src/auth/mailer.js'
import { loadConfig } from '../src/config.js'
import { openEvidence } from '../src/crypto/evidence.js'
import { createS3Client, signV4 } from '../src/storage/s3.js'
import { STORAGE_KEY_PATTERN } from '../src/storage/tabel.js'

const hc = harnessConfig()
const db = new HarnessDb(hc.databaseUrl)
const sql = new pg.Pool({ connectionString: hc.databaseUrl, max: 4 })
let fail = 0
const log = (...p) => console.log(...p)
const check = (label, ok, detail = '') => { if (!ok) fail++; log(`${ok ? '  OK    ' : '  GAGAL '} ${label}${detail ? ` — ${detail}` : ''}`) }
const sha = (b) => createHash('sha256').update(b).digest('hex')
const PREFIX = 'UJI-R6C-'
const TAG = Date.now()

const S3_ENDPOINT = process.env.SDL_R6C_S3_ENDPOINT ?? 'http://rustfs-uji:9000'
const ROOT = { accessKey: process.env.SDL_R6C_S3_ROOT_USER ?? '', secretKey: process.env.SDL_R6C_S3_ROOT_PASSWORD ?? '' }
const BUCKET = 'sdl-r6c-uji'
const root = createS3Client({ endpoint: S3_ENDPOINT, bucket: BUCKET, ...ROOT })

/** PDF minimal yang lolos validasi, isinya unik per panggilan. */
function pdf(label) {
  return Buffer.from(`%PDF-1.4\n% ${label} ${randomUUID()}\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>> endobj\ntrailer <</Root 1 0 R>>\n%%EOF\n`, 'latin1')
}

async function buatBucket() {
  const u = new URL(S3_ENDPOINT)
  const headers = { host: u.host, 'x-amz-content-sha256': sha(''), 'x-amz-date': new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '') }
  const { authorization } = signV4({ method: 'PUT', path: `/${BUCKET}`, headers, payloadHash: headers['x-amz-content-sha256'], ...ROOT, region: 'us-east-1' })
  const r = await fetch(`${S3_ENDPOINT}/${BUCKET}`, { method: 'PUT', headers: { 'x-amz-content-sha256': headers['x-amz-content-sha256'], 'x-amz-date': headers['x-amz-date'], authorization } })
  const t = await r.text()
  if (!r.ok && !/BucketAlreadyOwnedByYou/.test(t)) throw new Error(`buat bucket uji: HTTP ${r.status} ${t.slice(0, 200)}`)
}

async function semuaObjek(prefix) {
  const out = []
  let next
  do { const page = await root.list(prefix, next); out.push(...page.items); next = page.next } while (next)
  return out
}

/** Satu app Express in-process. `env` ditambahkan ke env dasar lalu lewat loadConfig() asli. */
async function nyalakan(nama, env) {
  const config = loadConfig({
    DATABASE_URL: hc.databaseUrl,
    SDL_ENV: 'development',
    SDL_AUTH_SECRET: randomBytes(32).toString('hex'),
    SDL_EVIDENCE_KEY: process.env.SDL_EVIDENCE_KEY ?? '',
    SDL_ALLOWED_ORIGINS: hc.origin,
    ...env,
  })
  const pool = new pg.Pool({ connectionString: hc.databaseUrl, max: 4 })
  const app = createApp({ pool, config, mailer: new Mailer({ host: '', port: 587, username: '', password: '', from: '' }) })
  const server = createServer(app)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { nama, base: `http://127.0.0.1:${server.address().port}`, close: async () => { await new Promise((r) => server.close(r)); await pool.end() } }
}

const sesi = new Map()
async function aktor(app, username) {
  if (!sesi.has(username)) sesi.set(username, { id: await db.userIdByUsername(username), token: null })
  const s = sesi.get(username)
  if (!s.token) s.token = await db.mintSession(s.id)
  const client = new HttpClient({ ...hc, apiBase: app.base })
  client.setCookie('sdl_session', s.token)
  await client.ensureCsrf()
  return { id: s.id, username, client }
}
async function call(a, method, path, extra = {}) {
  const res = await a.client.request(method, path, { withCsrf: method !== 'GET', ...extra })
  const bytes = Buffer.from(res.bytes)
  let json = null; try { json = JSON.parse(bytes.toString('utf8')) } catch {}
  return { status: res.status, body: json, bytes, headers: res.headers, text: bytes.toString('utf8').slice(0, 200) }
}
const short = (r) => `HTTP ${r.status} ${r.text.replace(/\s+/g, ' ').slice(0, 90)}`
const hdr = (r) => ['content-type', 'content-disposition', 'content-security-policy', 'x-content-type-options', 'cache-control']
  .map((h) => `${h}=${r.headers.get(h)}`).join('|')

// ---------------------------------------------------------------------------------------------------------------
// #1 sdl_urmin_incoming_attachments (polos → disegel SDL_FILE_KEY di bucket)
// ---------------------------------------------------------------------------------------------------------------
const SM = '/api/v1/urmin/surat-masuk'
const suratUji = []

async function intake(a, files = []) {
  const today = new Date().toISOString().slice(0, 10)
  const subject = `${PREFIX}Surat ${TAG}-${suratUji.length + 1}`
  const r = await call(a, 'POST', `${SM}/intake`, { multipart: [
    { name: 'payload', value: JSON.stringify({ letterNumber: `${PREFIX}${TAG}/${suratUji.length + 1}`, sender: 'Biro Uji', letterDate: today, receivedDate: today,
      subject, classification: 'biasa', derajat: 'biasa', reason: 'Pengujian object storage R6C', letterKind: 'pemberitahuan', needsDisposition: false, mode: 'submit' }) },
    ...files.map((f) => ({ name: f.field, filename: f.name, contentType: 'application/pdf', bytes: f.bytes })),
  ] })
  if (r.status === 201) suratUji.push(r.body.item.id)
  return { r, subject }
}
const unggahSM = (a, id, bytes, name = 'lampiran-uji.pdf') => call(a, 'POST', `${SM}/${id}/attachments`, { multipart: [
  { name: 'reason', value: 'Pengujian object storage R6C' }, { name: 'docKind', value: 'lampiran' },
  { name: 'file', filename: name, contentType: 'application/pdf', bytes },
] })
const barisSM = async (id) => (await sql.query(
  `SELECT id::text, filename, sha256, storage_key, body IS NULL AS body_null FROM sdl_urmin_incoming_attachments
    WHERE incoming_id=$1 ORDER BY created_at, id`, [id])).rows
const unduhSM = (a, id, att) => call(a, 'GET', `${SM}/${id}/attachments/${att}/download`)

async function ujiSuratMasuk(apps) {
  log('\n#1 Surat masuk (sdl_urmin_incoming_attachments) — tabel polos, disegel SDL_FILE_KEY')
  const U = 'staf-urmin'
  const [s3, dbA, noS3, mati] = await Promise.all([aktor(apps.s3, U), aktor(apps.db, U), aktor(apps.dbNoS3, U), aktor(apps.mati, U)])
  const objekAwal = (await semuaObjek('um/')).length

  // Butir 1+2: intake multi-berkas (naskah + 2 lampiran) di mode s3.
  // Isi dicocokkan lewat NAMA berkas: tiga baris intake ditulis dalam satu transaksi (created_at sama),
  // jadi urutan baris tidak bermakna.
  const isi = { 'naskah-rahasia-UJI.pdf': pdf('naskah'), 'lampiran-1.pdf': pdf('lamp-1'), 'lampiran-2.pdf': pdf('lamp-2') }
  const { r: rIntake } = await intake(s3, [
    { field: 'surat', name: 'naskah-rahasia-UJI.pdf', bytes: isi['naskah-rahasia-UJI.pdf'] },
    { field: 'files', name: 'lampiran-1.pdf', bytes: isi['lampiran-1.pdf'] },
    { field: 'files', name: 'lampiran-2.pdf', bytes: isi['lampiran-2.pdf'] },
  ])
  check('intake s3 dengan 3 berkas → 201', rIntake.status === 201, short(rIntake))
  const idA = rIntake.body?.item?.id
  let rows = await barisSM(idA)
  check('3 baris: storage_key terisi, body NULL', rows.length === 3 && rows.every((x) => x.storage_key && x.body_null), JSON.stringify(rows.map((x) => [x.storage_key, x.body_null])))
  check('kunci objek = um/<uuid-v4>, tanpa nama berkas', rows.every((x) => STORAGE_KEY_PATTERN.test(x.storage_key) && x.storage_key.startsWith('um/') && !x.storage_key.includes('UJI')))
  for (const x of rows) {
    const obj = await root.get(x.storage_key)
    check(`objek ${x.filename}: amplop SDL1, isi polos tidak terbaca di bucket`, obj && obj.subarray(0, 4).toString() === 'SDL1' && !obj.includes(isi[x.filename].subarray(0, 40)))
  }
  check('sha256 kolom = sha256 isi asli (dihitung dari polos)', rows.every((x) => x.sha256 === sha(isi[x.filename])))

  // Unggah tunggal di mode s3.
  const satu = pdf('tunggal')
  isi['lampiran-uji.pdf'] = satu
  const rUp = await unggahSM(s3, idA, satu)
  check('unggah tunggal s3 → 201', rUp.status === 201, short(rUp))
  rows = await barisSM(idA)
  const barisS3 = rows.find((x) => x.id === rUp.body?.id)
  check('baris unggah tunggal ber-storage_key', Boolean(barisS3?.storage_key) && barisS3.body_null)

  // Unduh di app s3: byte-identik.
  for (const x of rows) {
    const d = await unduhSM(s3, idA, x.id)
    check(`unduh s3 ${x.filename} → 200 byte-identik`, d.status === 200 && d.bytes.equals(isi[x.filename]), short(d))
  }

  // Butir 4: baris mode db terbaca di app s3; baris s3 terbaca di app db (K5).
  const isiDb = pdf('mode-db')
  const rDb = await unggahSM(dbA, idA, isiDb)
  check('unggah di mode db → 201, baris ber-body (perilaku lama)', rDb.status === 201 && (await barisSM(idA)).find((x) => x.id === rDb.body?.id)?.storage_key === null, short(rDb))
  const dS3baca = await unduhSM(s3, idA, rDb.body.id)
  check('baris db diunduh lewat app s3 → byte-identik', dS3baca.status === 200 && dS3baca.bytes.equals(isiDb), short(dS3baca))
  const dDbBaca = await unduhSM(dbA, idA, barisS3.id)
  check('baris s3 diunduh lewat app db (S3 tetap dikonfigurasi) → byte-identik (K5)', dDbBaca.status === 200 && dDbBaca.bytes.equals(satu), short(dDbBaca))
  check('header unduhan s3 == header unduhan db (kontrak tidak berubah)', hdr(dS3baca).replace(/filename[^|]*/, '') === hdr(dDbBaca).replace(/filename[^|]*/, ''), `${hdr(dS3baca)} vs ${hdr(dDbBaca)}`)

  // K6: db tanpa konfigurasi S3.
  const dNo = await unduhSM(noS3, idA, barisS3.id)
  check('app db TANPA konfigurasi S3: baris s3 → 503 file_storage_unavailable (tidak crash)', dNo.status === 503 && dNo.body?.error === 'file_storage_unavailable', short(dNo))
  const dNoLama = await unduhSM(noS3, idA, rDb.body.id)
  check('app db TANPA konfigurasi S3: baris lama → 200', dNoLama.status === 200 && dNoLama.bytes.equals(isiDb), short(dNoLama))

  // Butir 6: RustFS mati.
  const nBaris = (await barisSM(idA)).length
  const nAudit = (await sql.query(`SELECT count(*)::int AS n FROM sdl_audit_events WHERE event_key='urmin.attachment.uploaded' AND metadata->>'incoming_id'=$1`, [idA])).rows[0].n
  const rMati = await unggahSM(mati, idA, pdf('mati'))
  check('RustFS mati: unggah → 503 file_storage_unavailable', rMati.status === 503 && rMati.body?.error === 'file_storage_unavailable', short(rMati))
  const nAudit2 = (await sql.query(`SELECT count(*)::int AS n FROM sdl_audit_events WHERE event_key='urmin.attachment.uploaded' AND metadata->>'incoming_id'=$1`, [idA])).rows[0].n
  check('RustFS mati: tidak ada baris maupun audit baru', (await barisSM(idA)).length === nBaris && nAudit2 === nAudit)
  const { r: rIntakeMati, subject: subjMati } = await intake(mati, [{ field: 'files', name: 'x.pdf', bytes: pdf('intake-mati') }])
  const adaSurat = (await sql.query('SELECT count(*)::int AS n FROM sdl_urmin_incoming WHERE subject=$1', [subjMati])).rows[0].n
  check('RustFS mati: intake berlampiran → 503 dan surat TIDAK tercatat', rIntakeMati.status === 503 && rIntakeMati.body?.error === 'file_storage_unavailable' && adaSurat === 0, `${short(rIntakeMati)} surat=${adaSurat}`)
  const dMatiLama = await unduhSM(mati, idA, rDb.body.id)
  check('RustFS mati: unduh baris lama (body) tetap 200', dMatiLama.status === 200 && dMatiLama.bytes.equals(isiDb), short(dMatiLama))
  const dMatiBaru = await unduhSM(mati, idA, barisS3.id)
  check('RustFS mati: unduh baris s3 → 503 file_storage_unavailable', dMatiBaru.status === 503 && dMatiBaru.body?.error === 'file_storage_unavailable', short(dMatiBaru))

  // Butir 5: objek dirusak / hilang → kode integritas tabel ini.
  const korban = (await barisSM(idA)).find((x) => x.id === barisS3.id)
  const asliObj = await root.get(korban.storage_key)
  const rusak = Buffer.from(asliObj); rusak[rusak.length - 1] ^= 1
  await root.put(korban.storage_key, rusak)
  const dRusak = await unduhSM(s3, idA, korban.id)
  check('objek diubah 1 byte → 503 attachment_integrity_failure', dRusak.status === 503 && dRusak.body?.error === 'attachment_integrity_failure', short(dRusak))
  await root.delete(korban.storage_key)
  const dHilang = await unduhSM(s3, idA, korban.id)
  check('objek hilang → 503 attachment_integrity_failure', dHilang.status === 503 && dHilang.body?.error === 'attachment_integrity_failure', short(dHilang))
  await root.put(korban.storage_key, asliObj)

  // Hasil non-sukses setelah PUT → objek dibatalkan (K8): isi sampai batas 10, lalu satu lagi → 409.
  while ((await barisSM(idA)).length < 10) {
    const r = await unggahSM(s3, idA, pdf('isi'))
    if (r.status !== 201) { check('mengisi sampai 10 lampiran', false, short(r)); break }
  }
  const sebelum = (await semuaObjek('um/')).length
  const r409 = await unggahSM(s3, idA, pdf('lebih'))
  const sesudah = (await semuaObjek('um/')).length
  check('lampiran ke-11 → 409 attachment_limit', r409.status === 409 && r409.body?.error === 'attachment_limit', short(r409))
  check('objek yang terlanjur diunggah untuk 409 dibatalkan (jumlah objek tetap)', sesudah === sebelum, `${sebelum} → ${sesudah}`)

  // Akses: storage_key tidak bocor di daftar lampiran.
  const daftar = await call(s3, 'GET', `${SM}/${idA}/attachments`)
  check('daftar lampiran tidak memuat storage_key / host RustFS', daftar.status === 200 && !/storage_key|storageKey|rustfs|um\/[0-9a-f]{8}-/.test(daftar.bytes.toString()), short(daftar))
  log(`  info  objek um/ di bucket uji: ${objekAwal} → ${(await semuaObjek('um/')).length}`)
}

// ---------------------------------------------------------------------------------------------------------------
// Uji generik per tabel. `t` memasok:
//   judul, table, prefix, segel ('file'|'evidence'), integrity (kode galat integritas tabel), user (username)
//   unggah(a, bytes)        -> respons HTTP unggah
//   sukses(r)               -> true bila unggah berhasil
//   idDari(r)               -> id baris dari respons unggah (atau null -> diambil baris terbaru)
//   baris()                 -> [{ id, storage_key, body_null }] baris tabel milik fixture, terbaru terakhir
//   unduh(a, id)            -> respons HTTP unduh (isi polos)
//   penuhi(a)?              -> async; membuat permintaan unggah berikutnya berakhir NON-sukses setelah PUT
//   nonSukses?              -> { status, code } yang diharapkan setelah penuhi()
// ---------------------------------------------------------------------------------------------------------------
async function ujiTabel(apps, t, kunci) {
  log(`\n${t.judul} (${t.table}) — ${t.segel === 'file' ? 'tabel polos, disegel SDL_FILE_KEY' : 'tersegel EVIDENCE_KEY, diunggah byte-identik'}`)
  const [s3, dbA, noS3, mati] = await Promise.all([aktor(apps.s3, t.user), aktor(apps.db, t.user), aktor(apps.dbNoS3, t.user), aktor(apps.mati, t.user)])
  const idBaru = async (r) => (t.idDari?.(r)) ?? (await t.baris()).at(-1)?.id
  const cari = async (id) => (await t.baris()).find((x) => x.id === id)

  // Butir 1+2.
  const isiS3 = pdf(`${t.prefix}-s3`)
  const rS3 = await t.unggah(s3, isiS3)
  check('unggah s3 berhasil', t.sukses(rS3), short(rS3))
  const idS3 = await idBaru(rS3)
  const bS3 = await cari(idS3)
  check('baris: storage_key terisi, kolom isi NULL', Boolean(bS3?.storage_key) && bS3.body_null, JSON.stringify(bS3))
  check(`kunci objek = ${t.prefix}/<uuid-v4>`, STORAGE_KEY_PATTERN.test(bS3?.storage_key ?? '') && bS3.storage_key.startsWith(`${t.prefix}/`))
  const obj = bS3?.storage_key ? await root.get(bS3.storage_key) : null
  let terbuka = null
  try { terbuka = openEvidence(t.segel === 'file' ? kunci.file : kunci.evidence, obj) } catch {}
  check(`objek ber-amplop SDL1 dan terbuka dengan ${t.segel === 'file' ? 'SDL_FILE_KEY' : 'SDL_EVIDENCE_KEY'} menjadi isi asli`,
    obj?.subarray(0, 4).toString() === 'SDL1' && terbuka?.equals(isiS3) === true)
  const dS3 = await t.unduh(s3, idS3)
  check('unduh s3 → 200 byte-identik', dS3.status === 200 && dS3.bytes.equals(isiS3), short(dS3))

  // Butir 4.
  const isiDb = pdf(`${t.prefix}-db`)
  const rDb = await t.unggah(dbA, isiDb)
  const idDb = await idBaru(rDb)
  const bDb = await cari(idDb)
  check('unggah mode db → baris ber-kolom-isi, storage_key NULL', t.sukses(rDb) && bDb?.storage_key === null && !bDb.body_null, short(rDb))
  const x1 = await t.unduh(s3, idDb)
  check('baris db diunduh lewat app s3 → byte-identik', x1.status === 200 && x1.bytes.equals(isiDb), short(x1))
  const x2 = await t.unduh(dbA, idS3)
  check('baris s3 diunduh lewat app db (S3 tetap dikonfigurasi) → byte-identik (K5)', x2.status === 200 && x2.bytes.equals(isiS3), short(x2))
  check('header unduhan s3 == db', hdr(x1).replace(/filename[^|]*/, '') === hdr(x2).replace(/filename[^|]*/, ''), `${hdr(x1)} vs ${hdr(x2)}`)
  const x3 = await t.unduh(noS3, idS3)
  check('app db tanpa S3: baris s3 → 503 file_storage_unavailable', x3.status === 503 && x3.body?.error === 'file_storage_unavailable', short(x3))

  // Butir 6.
  const n0 = (await t.baris()).length
  const rM = await t.unggah(mati, pdf(`${t.prefix}-mati`))
  check('RustFS mati: unggah → 503 file_storage_unavailable, tanpa baris baru',
    rM.status === 503 && rM.body?.error === 'file_storage_unavailable' && (await t.baris()).length === n0, short(rM))
  const xM = await t.unduh(mati, idDb)
  check('RustFS mati: unduh baris lama tetap 200', xM.status === 200 && xM.bytes.equals(isiDb), short(xM))

  // Butir 5.
  const asliObj = await root.get(bS3.storage_key)
  const rusak = Buffer.from(asliObj); rusak[rusak.length - 1] ^= 1
  await root.put(bS3.storage_key, rusak)
  const xR = await t.unduh(s3, idS3)
  check(`objek diubah 1 byte → 503 ${t.integrity}`, xR.status === 503 && xR.body?.error === t.integrity, short(xR))
  await root.delete(bS3.storage_key)
  const xH = await t.unduh(s3, idS3)
  check(`objek hilang → 503 ${t.integrity}`, xH.status === 503 && xH.body?.error === t.integrity, short(xH))
  await root.put(bS3.storage_key, asliObj)

  // Non-sukses setelah PUT → objek dibatalkan (K8).
  if (t.penuhi) {
    await t.penuhi(s3)
    const sebelum = (await semuaObjek(`${t.prefix}/`)).length
    const rN = await t.unggah(s3, pdf(`${t.prefix}-lebih`))
    const sesudah = (await semuaObjek(`${t.prefix}/`)).length
    check(`hasil non-sukses ${t.nonSukses.status} ${t.nonSukses.code}`, rN.status === t.nonSukses.status && rN.body?.error === t.nonSukses.code, short(rN))
    check('objek untuk hasil non-sukses dibatalkan (jumlah objek tetap)', sesudah === sebelum, `${sebelum} → ${sesudah}`)
  }
}

// ---------------------------------------------------------------------------------------------------------------
// #4 sdl_urmin_disposition_files
// ---------------------------------------------------------------------------------------------------------------
const tugasUji = []
/**
 * Rantai disposisi yang SAH (taskChainValid): distribusi ke unit subbagren yang SUDAH DITERIMA penerbit
 * (kasubbagren, pemegang urmin.disposisi.issue), tugas akar depth 0 ke op-subbagren (urmin.disposisi.execute).
 * Pola sama dengan seed harness.
 */
async function fixtureDisposisi() {
  const sender = await db.userIdByUsername('ka-urmin')
  const issuer = await db.userIdByUsername('kasubbagren')
  const assignee = await db.userIdByUsername('op-subbagren')
  const letter = (await sql.query(
    `INSERT INTO sdl_urmin_incoming(letter_number,sender,letter_date,received_date,subject,classification,status,created_by,updated_by)
     VALUES($1,'Biro Uji',current_date,current_date,$2,'biasa','registered',$3,$3) RETURNING id::text AS id`,
    [`${PREFIX}${TAG}/DS`, `${PREFIX}Disposisi ${TAG}`, sender])).rows[0].id
  const dist = (await sql.query(
    `INSERT INTO sdl_urmin_distributions(incoming_id,sent_by,recipient_unit,recipient_user,status,reason,received_at)
     VALUES($1,$2,'subbagren',$3,'received','Distribusi uji R6C',now()) RETURNING id::text AS id`, [letter, sender, issuer])).rows[0].id
  const task = (await sql.query(
    `INSERT INTO sdl_urmin_disposition_tasks(distribution_id,incoming_id,unit_key,issued_by,assigned_to,instruction,due_date)
     VALUES($1,$2,'subbagren',$3,$4,'Instruksi uji object storage R6C.','2027-12-31') RETURNING id::text AS id`,
    [dist, letter, issuer, assignee])).rows[0].id
  tugasUji.push(task)
  return task
}

async function ujiDisposisi(apps, kunci) {
  const task = await fixtureDisposisi()
  const DS = `/api/v1/urmin/dispositions/${task}/attachments`
  await ujiTabel(apps, {
    judul: '#4 File disposisi', table: 'sdl_urmin_disposition_files', prefix: 'ds', segel: 'file',
    integrity: 'attachment_integrity_failure', user: 'op-subbagren',
    unggah: (a, bytes) => call(a, 'POST', DS, { multipart: [
      { name: 'reason', value: 'Pengujian object storage R6C' },
      { name: 'file', filename: 'bukti-disposisi.pdf', contentType: 'application/pdf', bytes }] }),
    sukses: (r) => r.status === 201,
    idDari: (r) => r.body?.id,
    baris: async () => (await sql.query(
      `SELECT id::text, storage_key, body IS NULL AS body_null FROM sdl_urmin_disposition_files
        WHERE disposition_id=$1 ORDER BY created_at, id`, [task])).rows,
    unduh: (a, id) => call(a, 'GET', `${DS}/${id}/download`),
    penuhi: async (a) => {
      while ((await sql.query('SELECT count(*)::int AS n FROM sdl_urmin_disposition_files WHERE disposition_id=$1', [task])).rows[0].n < 10) {
        const r = await call(a, 'POST', DS, { multipart: [{ name: 'reason', value: 'Pengujian object storage R6C' },
          { name: 'file', filename: 'isi.pdf', contentType: 'application/pdf', bytes: pdf('isi') }] })
        if (r.status !== 201) throw new Error(`mengisi lampiran disposisi: ${short(r)}`)
      }
    },
    nonSukses: { status: 409, code: 'attachment_limit' },
  }, kunci)
}

async function bersihkan() {
  if (tugasUji.length) {
    await sql.query('DELETE FROM sdl_urmin_disposition_files WHERE disposition_id = ANY($1::uuid[])', [tugasUji])
  }
  // Hapus SEMUA lampiran surat uji (kedua mode) supaya tidak ada baris yang menunjuk bucket uji.
  const ids = (await sql.query(`SELECT id::text FROM sdl_urmin_incoming WHERE subject LIKE $1`, [`${PREFIX}%`])).rows.map((r) => r.id)
  await sql.query('DELETE FROM sdl_urmin_incoming_attachments WHERE incoming_id = ANY($1::uuid[])', [ids])
}

async function main() {
  await db.ping()
  if (!ROOT.accessKey || !ROOT.secretKey) throw new Error('SDL_R6C_S3_ROOT_* tidak ada; jalankan lewat profil harness')
  const fileKey = randomBytes(32).toString('hex')
  const s3env = { SDL_S3_ENDPOINT: S3_ENDPOINT, SDL_S3_BUCKET: BUCKET, SDL_S3_ACCESS_KEY: ROOT.accessKey, SDL_S3_SECRET_KEY: ROOT.secretKey }
  await buatBucket()
  log(`\nRustFS uji: ${S3_ENDPOINT}/${BUCKET} · terjangkau: ${await root.headBucket()}`)
  const apps = {
    s3: await nyalakan('s3', { SDL_FILE_STORAGE: 's3', SDL_FILE_KEY: fileKey, ...s3env }),
    db: await nyalakan('db', { SDL_FILE_STORAGE: 'db', SDL_FILE_KEY: fileKey, ...s3env }),
    dbNoS3: await nyalakan('dbNoS3', { SDL_FILE_STORAGE: 'db' }),
    mati: await nyalakan('mati', { SDL_FILE_STORAGE: 's3', SDL_FILE_KEY: fileKey, ...s3env, SDL_S3_ENDPOINT: 'http://rustfs-tidak-ada.invalid:9000' }),
  }
  const nama = ['staf-urmin', 'ka-urmin', 'kasubbagren', 'op-subbagren']
  const mcp = (await sql.query('SELECT username FROM sdl_users WHERE username = ANY($1) AND must_change_password', [nama])).rows
  if (mcp.length) throw new Error(`Masih must_change_password: ${mcp.map((r) => r.username).join(', ')}`)
  try {
    const kunci = { file: Buffer.from(fileKey, 'hex'), evidence: Buffer.from(process.env.SDL_EVIDENCE_KEY ?? '', 'hex') }
    await ujiSuratMasuk(apps)
    await ujiDisposisi(apps, kunci)
  } finally {
    await bersihkan().catch((e) => log(`  PERINGATAN pembersihan: ${e.message}`))
    await db.revokeMintedSessions().catch(() => {})
    for (const a of Object.values(apps)) await a.close().catch(() => {})
    await sql.end().catch(() => {})
  }
  log(`\n${fail === 0 ? 'SEMUA LULUS' : `${fail} GAGAL`}`)
  process.exit(fail === 0 ? 0 : 1)
}

await main().catch(async (e) => { console.error(e); process.exit(1) })
