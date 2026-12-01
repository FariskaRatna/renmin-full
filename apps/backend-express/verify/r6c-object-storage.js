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
import { PDFDocument, StandardFonts } from 'pdf-lib'
import sharp from 'sharp'

import { HttpClient } from '../harness/client.js'
import { loadConfig as harnessConfig } from '../harness/config.js'
import { HarnessDb } from '../harness/db.js'
import { cleanupRen } from './_ren-tahun-uji.js'
import { createApp } from '../src/app.js'
import { Mailer } from '../src/auth/mailer.js'
import { loadConfig } from '../src/config.js'
import { openEvidence } from '../src/crypto/evidence.js'
import { createS3Client, signV4 } from '../src/storage/s3.js'
import { LOCK_KEY as PEMBERSIH_LOCK, sapuSekali } from '../src/storage/pembersih.js'
import { FILE_TABLES, STORAGE_KEY_PATTERN } from '../src/storage/tabel.js'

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
  const csrf = await client.ensureCsrf()
  return { id: s.id, username, client, token: s.token, csrf, base: app.base }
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

// ---------------------------------------------------------------------------------------------------------------
// #2 sdl_unit_work_files · #5 sdl_outgoing_signed_files · #12 sdl_surat_antar_berkas (+ salinan lintas modul K11)
// ---------------------------------------------------------------------------------------------------------------
const registriUji = []
const suratAntarUji = []
const BOX = [{ page: 1, x: 0.6, y: 0.7, w: 0.25, h: 0.1 }]

async function pdfAsli(judul) {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  doc.addPage([595, 842]).drawText(`${judul} ${randomUUID()}`, { x: 60, y: 780, size: 14, font })
  return Buffer.from(await doc.save())
}
async function gambarTtd() {
  const png = await sharp({ create: { width: 360, height: 140, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 0 } } })
    .composite([{ input: Buffer.from('<svg width="360" height="140"><path d="M20 110 C 80 10, 140 10, 170 100 S 280 130, 340 30" stroke="#123b8a" stroke-width="7" fill="none"/></svg>') }])
    .png().toBuffer()
  return `data:image/png;base64,${png.toString('base64')}`
}
async function buatSuratKeluar(a, judul) {
  const fields = { tujuan: 'Kepala Bagian Uji', tanggalSurat: new Date().toISOString().slice(0, 10), perihal: judul,
    sifatSurat: 'Biasa', statusAdministrasi: 'Draft', jenisSurat: 'ND', kodeArsip: 'HUM.1.2.', unitNomor: 'Bagrenmin' }
  const c = await call(a, 'POST', '/api/v1/urmin/registry/', { body: { kind: 'surat_keluar', code: `R6C-${TAG}-${registriUji.length + 1}`,
    title: `${PREFIX}${judul}`, classification: 'biasa', fields } })
  if (c.status !== 201) throw new Error(`buat surat keluar: ${short(c)}`)
  registriUji.push(c.body.id)
  const reg = await call(a, 'GET', `/api/v1/urmin/registry/${c.body.id}`)
  return { id: c.body.id, workId: reg.body.workRecordId }
}
const unggahUW = (a, workId, bytes, purpose = 'lampiran') => call(a, 'POST', `/api/v1/unit-work/urmin/records/${workId}/files`, { multipart: [
  { name: 'file', filename: 'naskah-uji.pdf', contentType: 'application/pdf', bytes }, { name: 'purpose', value: purpose }] })
async function ajukanSurat(a, sk) {
  const wf = await call(a, 'GET', `/api/v1/urmin/registry/${sk.id}/workflow`)
  const s = await call(a, 'POST', `/api/v1/urmin/registry/${sk.id}/submit`, { body: { version: wf.body.version, note: 'Uji R6C' } })
  if (s.status !== 200) throw new Error(`ajukan surat keluar: ${short(s)}`)
}
async function tandatangani(kabag, sk, image) {
  const wf = await call(kabag, 'GET', `/api/v1/urmin/registry/${sk.id}/workflow`)
  const lamp = (await sql.query(`SELECT id::text FROM sdl_unit_work_files WHERE record_id=$1 AND removed_at IS NULL AND purpose='lampiran'
    AND media_type='application/pdf'`, [sk.workId])).rows
  return call(kabag, 'POST', `/api/v1/urmin/registry/${sk.id}/sign-approve`, { body: {
    version: wf.body.version, note: '', useSaved: false, image, placements: Object.fromEntries(lamp.map((f) => [f.id, BOX])) } })
}
const barisTtd = async (rid) => (await sql.query(
  `SELECT id::text, sha256, storage_key, file_data IS NULL AS body_null FROM sdl_outgoing_signed_files WHERE register_id=$1 ORDER BY signed_at, id`, [rid])).rows

async function ujiUnitWorkTtdPersuratan(apps, kunci) {
  const image = await gambarTtd()

  // ---- #2 berkas unit-work ----
  const skUW = await buatSuratKeluar(await aktor(apps.s3, 'staf-urmin'), 'Berkas unit-work')
  await ujiTabel(apps, {
    judul: '#2 Berkas unit-work', table: 'sdl_unit_work_files', prefix: 'uw', segel: 'file',
    integrity: 'integrity_mismatch', user: 'staf-urmin',
    unggah: (a, bytes) => unggahUW(a, skUW.workId, bytes),
    sukses: (r) => r.status === 201,
    idDari: (r) => r.body?.id,
    baris: async () => (await sql.query(`SELECT id::text, storage_key, file_data IS NULL AS body_null FROM sdl_unit_work_files
      WHERE record_id=$1 ORDER BY created_at, id`, [skUW.workId])).rows,
    unduh: (a, id) => call(a, 'GET', `/api/v1/unit-work/urmin/records/${skUW.workId}/files/${id}`),
    // Surat diajukan -> unggahan lampiran berikutnya ditolak DI DALAM transaksi (setelah PUT).
    penuhi: async (a) => ajukanSurat(a, skUW),
    nonSukses: { status: 409, code: 'outgoing_locked' },
  }, kunci)

  // ---- #5 hasil TTD (naskah unit-work dibaca lewat lapisan, hasil ditulis lewat lapisan) ----
  log('\n#5 Hasil TTD (sdl_outgoing_signed_files) — tabel polos, disegel SDL_FILE_KEY; sumber dibaca lewat lapisan (K11)')
  const staf = { s3: await aktor(apps.s3, 'staf-urmin'), db: await aktor(apps.db, 'staf-urmin') }
  const kabag = { s3: await aktor(apps.s3, 'kabagrenmin'), db: await aktor(apps.db, 'kabagrenmin'), mati: await aktor(apps.mati, 'kabagrenmin') }

  const skA = await buatSuratKeluar(staf.s3, 'TTD sumber RustFS')
  const nA = await pdfAsli('Naskah A')
  check('naskah A diunggah di mode s3', (await unggahUW(staf.s3, skA.workId, nA)).status === 201)
  await ajukanSurat(staf.s3, skA)
  const rA = await tandatangani(kabag.s3, skA, image)
  check('Kabag menandatangani (sumber di RustFS, mode s3) → 200', rA.status === 200 && rA.body?.signedFiles === 1, short(rA))
  const tA = await barisTtd(skA.id)
  check('hasil TTD: storage_key ttd/<uuid>, file_data NULL', tA.length === 1 && tA[0].body_null && /^ttd\//.test(tA[0].storage_key ?? '') && STORAGE_KEY_PATTERN.test(tA[0].storage_key), JSON.stringify(tA))
  let objTtd = null
  try { objTtd = openEvidence(kunci.file, await root.get(tA[0].storage_key)) } catch {}
  check('objek hasil TTD terbuka dengan SDL_FILE_KEY menjadi PDF', objTtd?.subarray(0, 5).toString() === '%PDF-')
  const dA = await call(staf.s3, 'GET', `/api/v1/urmin/registry/${skA.id}/signed-files/${tA[0].id}`)
  check('unduh hasil TTD (s3) = isi objek, sha256 kolom cocok', dA.status === 200 && objTtd && dA.bytes.equals(objTtd) && sha(dA.bytes) === tA[0].sha256, short(dA))
  const dAdb = await call(staf.db, 'GET', `/api/v1/urmin/registry/${skA.id}/signed-files/${tA[0].id}`)
  check('unduh hasil TTD lewat app db → byte-identik (K5)', dAdb.status === 200 && dAdb.bytes.equals(dA.bytes), short(dAdb))

  const skB = await buatSuratKeluar(staf.db, 'TTD sumber DB')
  check('naskah B diunggah di mode db', (await unggahUW(staf.db, skB.workId, await pdfAsli('Naskah B'))).status === 201)
  await ajukanSurat(staf.db, skB)
  const rB = await tandatangani(kabag.s3, skB, image)
  const tB = await barisTtd(skB.id)
  check('sumber di kolom lama, TTD di mode s3 → 200 dan hasil ke RustFS', rB.status === 200 && tB.length === 1 && Boolean(tB[0].storage_key), short(rB))

  const skC = await buatSuratKeluar(staf.db, 'TTD RustFS mati')
  await unggahUW(staf.db, skC.workId, await pdfAsli('Naskah C'))
  await ajukanSurat(staf.db, skC)
  const sebelumTtd = (await semuaObjek('ttd/')).length
  const rC = await tandatangani(kabag.mati, skC, image)
  const wfC = await call(staf.db, 'GET', `/api/v1/urmin/registry/${skC.id}/workflow`)
  check('RustFS mati saat TTD → 503 file_storage_unavailable, surat tetap diajukan, tanpa hasil',
    rC.status === 503 && rC.body?.error === 'file_storage_unavailable' && wfC.body?.status === 'submitted' && (await barisTtd(skC.id)).length === 0, short(rC))
  check('tidak ada objek ttd/ baru dari TTD yang gagal', (await semuaObjek('ttd/')).length === sebelumTtd)

  const asliTtd = await root.get(tA[0].storage_key)
  const rusak = Buffer.from(asliTtd); rusak[rusak.length - 1] ^= 1
  await root.put(tA[0].storage_key, rusak)
  const dR = await call(staf.s3, 'GET', `/api/v1/urmin/registry/${skA.id}/signed-files/${tA[0].id}`)
  check('objek hasil TTD diubah → 503 integrity_mismatch', dR.status === 503 && dR.body?.error === 'integrity_mismatch', short(dR))
  await root.put(tA[0].storage_key, asliTtd)

  // ---- #12 berkas persuratan ----
  const P = '/api/v1/persuratan'
  const ren = await aktor(apps.s3, 'op-subbagren')
  const draf = { perihal: `${PREFIX}Persuratan ${TAG}`, sifat: 'Biasa', jenisSurat: 'ND', kodeArsip: 'BIN.1.', ringkasan: 'uji R6C', tujuanUnit: ['subbagsumda'], tujuanEksternal: '' }
  const dp = await call(ren, 'POST', `${P}/subbagren/keluar`, { body: draf })
  if (dp.status !== 201) throw new Error(`buat draf persuratan: ${short(dp)}`)
  const sid = dp.body.id ?? dp.body.item?.id
  suratAntarUji.push(sid)
  const unggahP = (a, bytes, peran = 'lampiran') => call(a, 'POST', `${P}/subbagren/keluar/${sid}/berkas?peran=${peran}`, { multipart: [
    { name: 'file', filename: 'lampiran-uji.pdf', contentType: 'application/pdf', bytes }] })
  await ujiTabel(apps, {
    judul: '#12 Berkas persuratan', table: 'sdl_surat_antar_berkas', prefix: 'sa', segel: 'evidence',
    integrity: 'evidence_integrity_failure', user: 'op-subbagren',
    unggah: (a, bytes) => unggahP(a, bytes),
    sukses: (r) => r.status === 201,
    idDari: (r) => r.body?.id,
    baris: async () => (await sql.query(`SELECT id::text, storage_key, body IS NULL AS body_null FROM sdl_surat_antar_berkas
      WHERE surat_id=$1 ORDER BY uploaded_at, id`, [sid])).rows,
    unduh: (a, id) => call(a, 'GET', `${P}/subbagren/keluar/${sid}/berkas/${id}`),
    penuhi: async (a) => {
      while ((await sql.query(`SELECT count(*)::int AS n FROM sdl_surat_antar_berkas WHERE surat_id=$1 AND peran='lampiran'`, [sid])).rows[0].n < 10) {
        const r = await unggahP(a, pdf('isi'))
        if (r.status !== 201) throw new Error(`mengisi lampiran persuratan: ${short(r)}`)
      }
    },
    nonSukses: { status: 409, code: 'batas_lampiran' },
  }, kunci)

  log('\n#12 Salinan lintas modul (K11): ttd-setujui persuratan dan dari-urmin')
  const nP = await pdfAsli('Naskah persuratan')
  const rN = await unggahP(ren, nP, 'naskah')
  check('naskah persuratan diunggah (s3)', rN.status === 201, short(rN))
  const ver = async () => (await call(ren, 'GET', `${P}/subbagren/keluar`)).body.items.find((x) => x.id === sid).version
  const aj = await call(ren, 'POST', `${P}/subbagren/keluar/${sid}/ajukan`, { body: { version: await ver() } })
  check('surat persuratan diajukan', aj.status === 200, short(aj))
  const rT = await call(kabag.s3, 'POST', `${P}/keluar/${sid}/ttd-setujui`, { body: { version: await ver(), useSaved: false, image, placements: { [rN.body.id]: BOX } } })
  check('Kabag ttd-setujui (naskah dibaca dari RustFS) → 200', rT.status === 200 && rT.body?.signedFiles === 1, short(rT))
  const nt = (await sql.query(`SELECT id::text, storage_key, body IS NULL AS body_null FROM sdl_surat_antar_berkas WHERE surat_id=$1 AND peran='naskah_ttd'`, [sid])).rows
  let ntPlain = null
  try { ntPlain = openEvidence(kunci.evidence, await root.get(nt[0]?.storage_key)) } catch {}
  check('naskah_ttd tersimpan di RustFS, terbuka dengan EVIDENCE_KEY menjadi PDF', nt.length === 1 && nt[0].body_null && ntPlain?.subarray(0, 5).toString() === '%PDF-', JSON.stringify(nt))
  const dNt = await call(ren, 'GET', `${P}/subbagren/keluar/${sid}/berkas/${nt[0]?.id}`)
  check('unduh naskah_ttd → byte-identik dengan objek', dNt.status === 200 && ntPlain && dNt.bytes.equals(ntPlain), short(dNt))

  const stafU = await aktor(apps.s3, 'staf-urmin')
  const rDu = await call(stafU, 'POST', `${P}/dari-urmin/${skA.id}`, { body: { tujuanUnit: ['subbagren'] } })
  check('dari-urmin: hasil TTD (di RustFS) disalin ke persuratan → 201', rDu.status === 201, short(rDu))
  if (rDu.body?.id) suratAntarUji.push(rDu.body.id)
  const du = (await sql.query(`SELECT storage_key, body IS NULL AS body_null, sha256 FROM sdl_surat_antar_berkas WHERE surat_id=$1`, [rDu.body?.id])).rows
  let duPlain = null
  try { duPlain = openEvidence(kunci.evidence, await root.get(du[0]?.storage_key)) } catch {}
  check('salinan dari-urmin: objek sa/ baru, isi = hasil TTD sumber (byte-identik)',
    du.length === 1 && du[0].body_null && /^sa\//.test(du[0].storage_key ?? '') && duPlain?.equals(dA.bytes) === true, JSON.stringify(du))
}

// ---------------------------------------------------------------------------------------------------------------
// #3 sdl_leadership_directive_files (body mentah, <= 100 MiB) · #13 sdl_leadership_directive_followup_files
// ---------------------------------------------------------------------------------------------------------------
const arahanUji = { berkas: [], drafDibuat: false, arahan: [] }

/** Unggahan body mentah (bukan multipart) dengan cookie sesi + CSRF milik aktor. */
async function unggahMentah(a, bytes, name = 'lampiran-arahan.pdf') {
  const r = await fetch(`${a.base}/api/v1/leadership/directives/draft/attachments`, {
    method: 'POST',
    headers: { Origin: hc.origin, Cookie: `sdl_session=${a.token}; sdl_csrf=${a.csrf}`, 'X-CSRF-Token': a.csrf,
      'X-File-Name': encodeURIComponent(name), 'Content-Type': 'application/octet-stream' },
    body: bytes,
    signal: AbortSignal.timeout(60_000),
  })
  const b = Buffer.from(await r.arrayBuffer())
  let json = null; try { json = JSON.parse(b.toString('utf8')) } catch {}
  if (r.status === 201 && json?.id) arahanUji.berkas.push(json.id)
  return { status: r.status, body: json, bytes: b, headers: r.headers, text: b.toString('utf8').slice(0, 200) }
}

async function ujiArahan(apps, kunci) {
  const kabagId = await db.userIdByUsername('kabagrenmin')
  const ins = await sql.query(`INSERT INTO sdl_leadership_directive_drafts(issuer_id,title) VALUES($1,$2) ON CONFLICT (issuer_id) DO NOTHING`, [kabagId, `${PREFIX}Draf arahan`])
  arahanUji.drafDibuat = ins.rowCount === 1
  const barisAr = async () => (await sql.query(`SELECT id::text, storage_key, file_data IS NULL AS body_null FROM sdl_leadership_directive_files
    WHERE id = ANY($1::uuid[]) ORDER BY created_at, id`, [arahanUji.berkas])).rows
  await ujiTabel(apps, {
    judul: '#3 Lampiran arahan', table: 'sdl_leadership_directive_files', prefix: 'ar', segel: 'file',
    integrity: 'unavailable', user: 'kabagrenmin',
    unggah: (a, bytes) => unggahMentah(a, bytes),
    sukses: (r) => r.status === 201,
    idDari: (r) => r.body?.id,
    baris: barisAr,
    unduh: (a, id) => call(a, 'GET', `/api/v1/leadership/directives/attachments/${id}/download`),
    penuhi: async (a) => {
      while ((await sql.query('SELECT count(*)::int AS n FROM sdl_leadership_directive_files WHERE issuer_id=$1 AND directive_id IS NULL', [kabagId])).rows[0].n < 5) {
        const r = await unggahMentah(a, pdf('isi'))
        if (r.status !== 201) throw new Error(`mengisi lampiran draf arahan: ${short(r)}`)
      }
    },
    nonSukses: { status: 409, code: 'conflict' },
  }, kunci)

  // Butir 9: berkas 100 MiB (batas terbesar). Draf penuh -> kosongkan satu slot milik uji dulu.
  log('\n#3 Berkas arahan 100 MiB (butir 9, K33)')
  const slot = arahanUji.berkas.at(-1)
  await sql.query('DELETE FROM sdl_leadership_directive_files WHERE id=$1', [slot])
  const besar = Buffer.concat([Buffer.from('%PDF-1.4\n'), randomBytes(100 * 1024 * 1024 - 32), Buffer.from('\ntrailer <<>>\n%%EOF\n')]).subarray(0, 100 * 1024 * 1024)
  const kb = await aktor(apps.s3, 'kabagrenmin')
  const t0 = Date.now()
  const rBesar = await unggahMentah(kb, besar, 'arahan-besar.pdf')
  const tUnggah = Date.now() - t0
  check(`unggah 100 MiB (s3) → 201 dalam ${tUnggah} ms`, rBesar.status === 201, short(rBesar))
  if (rBesar.status === 201) {
    const t1 = Date.now()
    const dBesar = await call(kb, 'GET', `/api/v1/leadership/directives/attachments/${rBesar.body.id}/download`)
    const tUnduh = Date.now() - t1
    check(`unduh 100 MiB (s3) → 200 byte-identik dalam ${tUnduh} ms`, dBesar.status === 200 && dBesar.bytes.equals(besar), `HTTP ${dBesar.status} ${dBesar.bytes.length} byte`)
    check('unggah dan unduh 100 MiB masing-masing di bawah requestTimeout 15 s', tUnggah < 15_000 && tUnduh < 15_000, `${tUnggah} / ${tUnduh} ms`)
  }

  // #13 tindak lanjut: arahan uji dengan penerima yang SUDAH menerima.
  const penerima = await db.userIdByUsername('kasubbagren')
  const did = (await sql.query(`INSERT INTO sdl_leadership_directives(issuer_id,title,body,kind) VALUES($1,$2,'Arahan uji R6C','umum') RETURNING id::text`,
    [kabagId, `${PREFIX}Arahan ${TAG}`])).rows[0].id
  arahanUji.arahan.push(did)
  await sql.query(`INSERT INTO sdl_leadership_directive_recipients(directive_id,recipient_id,read_at,acknowledged_at) VALUES($1,$2,now(),now())`, [did, penerima])
  const TL = `/api/v1/leadership/directives/${did}/tindak-lanjut/berkas`
  await ujiTabel(apps, {
    judul: '#13 Lampiran tindak lanjut arahan', table: 'sdl_leadership_directive_followup_files', prefix: 'atl', segel: 'evidence',
    integrity: 'evidence_integrity_failure', user: 'kasubbagren',
    unggah: (a, bytes) => call(a, 'POST', TL, { multipart: [{ name: 'file', filename: 'laporan-tindak-lanjut.pdf', contentType: 'application/pdf', bytes }] }),
    sukses: (r) => r.status === 201,
    idDari: (r) => r.body?.id,
    baris: async () => (await sql.query(`SELECT id::text, storage_key, body IS NULL AS body_null FROM sdl_leadership_directive_followup_files
      WHERE directive_id=$1 ORDER BY uploaded_at, id`, [did])).rows,
    unduh: (a, id) => call(a, 'GET', `${TL}/${id}`),
    penuhi: async (a) => {
      while ((await sql.query('SELECT count(*)::int AS n FROM sdl_leadership_directive_followup_files WHERE directive_id=$1', [did])).rows[0].n < 10) {
        const r = await call(a, 'POST', TL, { multipart: [{ name: 'file', filename: 'isi.pdf', contentType: 'application/pdf', bytes: pdf('isi') }] })
        if (r.status !== 201) throw new Error(`mengisi lampiran tindak lanjut: ${short(r)}`)
      }
    },
    nonSukses: { status: 409, code: 'batas_lampiran' },
  }, kunci)
}

// ---------------------------------------------------------------------------------------------------------------
// Subbagren: #9 dokumen berkas (UPSERT) · #11 dokumen lampiran · #7 bukti realisasi (UPSERT) + baca di dalam
// transaksi (pengesahan dokumen, verifikasi realisasi). Tahun uji sendiri, dibersihkan cleanupRen().
// ---------------------------------------------------------------------------------------------------------------
const TAHUN_REN = 2096
let renDipakai = false

/** cleanupRen() + turunan yang tidak dihapusnya (tahap, realisasi per dokumen; FK RESTRICT ke dokumen). */
async function bersihkanRen() {
  const dok = `SELECT id FROM sdl_ren_dokumen WHERE tahun=${TAHUN_REN}`
  await sql.query(`DELETE FROM sdl_ren_realisasi_dok_bukti WHERE realisasi_id IN (SELECT id FROM sdl_ren_realisasi_dok WHERE dokumen_id IN (${dok}))`)
  await sql.query(`DELETE FROM sdl_ren_realisasi_dok WHERE dokumen_id IN (${dok})`)
  await sql.query(`DELETE FROM sdl_ren_dokumen_tahap_lampiran WHERE tahap_id IN (SELECT id FROM sdl_ren_dokumen_tahap WHERE dokumen_id IN (${dok}))`)
  await sql.query(`DELETE FROM sdl_ren_dokumen_tahap WHERE dokumen_id IN (${dok})`)
  await cleanupRen(sql, TAHUN_REN)
}

/**
 * Uji tabel UPSERT (satu baris per induk, unggahan baru MENGGANTI isi). `t`: judul, table, prefix, user,
 * unggah(a, bytes), baris() -> { storage_key, body_null } | undefined, unduh(a).
 */
async function ujiUpsert(apps, t, kunci) {
  log(`\n${t.judul} (${t.table}) — UPSERT, tersegel EVIDENCE_KEY, diunggah byte-identik`)
  const [s3, dbA, noS3, mati] = await Promise.all([aktor(apps.s3, t.user), aktor(apps.db, t.user), aktor(apps.dbNoS3, t.user), aktor(apps.mati, t.user)])
  const isi1 = pdf(`${t.prefix}-1`)
  const r1 = await t.unggah(s3, isi1)
  const b1 = await t.baris()
  check('unggah s3 → baris ber-storage_key, kolom isi NULL', r1.status === 201 && Boolean(b1?.storage_key) && b1.body_null, `${short(r1)} ${JSON.stringify(b1)}`)
  let buka = null
  try { buka = openEvidence(kunci.evidence, await root.get(b1.storage_key)) } catch {}
  check('objek terbuka dengan EVIDENCE_KEY menjadi isi asli', buka?.equals(isi1) === true)
  const d1 = await t.unduh(s3)
  check('unduh s3 → byte-identik', d1.status === 200 && d1.bytes.equals(isi1), short(d1))

  const isi2 = pdf(`${t.prefix}-2`)
  const r2 = await t.unggah(dbA, isi2)
  const b2 = await t.baris()
  check('UPSERT di mode db → kolom isi terisi, storage_key NULL (CHECK satu sumber terpenuhi)', r2.status === 201 && b2?.storage_key === null && !b2.body_null, short(r2))
  const d2 = await t.unduh(s3)
  check('isi pengganti (db) diunduh lewat app s3 → byte-identik', d2.status === 200 && d2.bytes.equals(isi2), short(d2))

  const isi3 = pdf(`${t.prefix}-3`)
  const r3 = await t.unggah(s3, isi3)
  const b3 = await t.baris()
  check('UPSERT kembali di mode s3 → kunci objek baru', r3.status === 201 && Boolean(b3?.storage_key) && b3.storage_key !== b1.storage_key, short(r3))
  const d3 = await t.unduh(dbA)
  check('baris s3 diunduh lewat app db → byte-identik (K5)', d3.status === 200 && d3.bytes.equals(isi3), short(d3))
  const d3n = await t.unduh(noS3)
  check('app db tanpa S3 → 503 file_storage_unavailable', d3n.status === 503 && d3n.body?.error === 'file_storage_unavailable', short(d3n))

  const rM = await t.unggah(mati, pdf(`${t.prefix}-mati`))
  const bM = await t.baris()
  check('RustFS mati: unggah → 503, baris TIDAK berubah', rM.status === 503 && rM.body?.error === 'file_storage_unavailable' && bM?.storage_key === b3.storage_key, short(rM))

  const asli = await root.get(b3.storage_key)
  const rusak = Buffer.from(asli); rusak[rusak.length - 1] ^= 1
  await root.put(b3.storage_key, rusak)
  const dR = await t.unduh(s3)
  check('objek diubah 1 byte → 503 evidence_integrity_failure', dR.status === 503 && dR.body?.error === 'evidence_integrity_failure', short(dR))
  await root.put(b3.storage_key, asli)
}

async function ujiSubbagren(apps, kunci) {
  renDipakai = true
  await bersihkanRen()
  const PER = '/api/v1/subbagren/perencanaan'
  const PRO = '/api/v1/subbagren/progar'
  const op = await aktor(apps.s3, 'op-subbagren')
  const ka = { s3: await aktor(apps.s3, 'kasubbagren'), mati: await aktor(apps.mati, 'kasubbagren') }
  const mpdf = (bytes, name = 'dokumen-uji.pdf') => ({ multipart: [{ name: 'file', filename: name, contentType: 'application/pdf', bytes }] })

  // ---- #9 dokumen berkas (UPSERT) ----
  const dk = await call(op, 'POST', `${PER}/dokumen`, { body: { tahun: TAHUN_REN, jenis: 'dipa', judul: `${PREFIX}DIPA ${TAHUN_REN}`, nomor: `SP-R6C-${TAG}`,
    tanggal: `${TAHUN_REN}-01-02`, programId: '', kegiatanId: '', keterangan: '', penggantiDari: '' } })
  if (dk.status !== 201) throw new Error(`buat dokumen: ${short(dk)}`)
  const did = dk.body.id
  await ujiUpsert(apps, {
    judul: '#9 Berkas dokumen perencanaan', table: 'sdl_ren_dokumen_berkas', prefix: 'dk', user: 'op-subbagren',
    unggah: (a, bytes) => call(a, 'POST', `${PER}/dokumen/${did}/berkas`, mpdf(bytes)),
    baris: async () => (await sql.query('SELECT storage_key, body IS NULL AS body_null FROM sdl_ren_dokumen_berkas WHERE dokumen_id=$1', [did])).rows[0],
    unduh: (a) => call(a, 'GET', `${PER}/dokumen/${did}/berkas`),
  }, kunci)

  // ---- #11 dokumen lampiran (generik; batas 30) ----
  await ujiTabel(apps, {
    judul: '#11 Lampiran dokumen perencanaan', table: 'sdl_ren_dokumen_lampiran', prefix: 'dl', segel: 'evidence',
    integrity: 'evidence_integrity_failure', user: 'op-subbagren',
    unggah: (a, bytes) => call(a, 'POST', `${PER}/dokumen/${did}/lampiran`, mpdf(bytes, 'lampiran-dokumen.pdf')),
    sukses: (r) => r.status === 201,
    idDari: (r) => r.body?.id,
    baris: async () => (await sql.query(`SELECT id::text, storage_key, body IS NULL AS body_null FROM sdl_ren_dokumen_lampiran
      WHERE dokumen_id=$1 ORDER BY uploaded_at, id`, [did])).rows,
    unduh: (a, id) => call(a, 'GET', `${PER}/dokumen/${did}/lampiran/${id}`),
    penuhi: async (a) => {
      while ((await sql.query('SELECT count(*)::int AS n FROM sdl_ren_dokumen_lampiran WHERE dokumen_id=$1', [did])).rows[0].n < 30) {
        const r = await call(a, 'POST', `${PER}/dokumen/${did}/lampiran`, mpdf(pdf('isi'), 'isi.pdf'))
        if (r.status !== 201) throw new Error(`mengisi lampiran dokumen: ${short(r)}`)
      }
    },
    nonSukses: { status: 409, code: 'batas_lampiran' },
  }, kunci)

  // ---- Pengesahan dokumen membaca berkas DI DALAM transaksi ----
  log('\n#9 Pengesahan dokumen (baca berkas di dalam transaksi)')
  const verDk = async () => (await sql.query('SELECT version FROM sdl_ren_dokumen WHERE id=$1', [did])).rows[0].version
  const sMati = await call(ka.mati, 'POST', `${PER}/dokumen/${did}/review`, { body: { keputusan: 'disahkan', catatan: '', version: await verDk() } })
  check('RustFS mati saat pengesahan → 503 file_storage_unavailable, dokumen tetap draft',
    sMati.status === 503 && sMati.body?.error === 'file_storage_unavailable' && (await sql.query('SELECT status FROM sdl_ren_dokumen WHERE id=$1', [did])).rows[0].status === 'draft', short(sMati))
  const sOk = await call(ka.s3, 'POST', `${PER}/dokumen/${did}/review`, { body: { keputusan: 'disahkan', catatan: '', version: await verDk() } })
  check('pengesahan dengan berkas di RustFS → 200 disahkan', sOk.status === 200, short(sOk))

  // ---- #7 bukti realisasi (UPSERT) + verifikasi di dalam transaksi ----
  const prog = (await call(op, 'POST', `${PRO}/program`, { body: { tahun: TAHUN_REN, kode: 'R6C', nama: 'Program uji R6C', keterangan: '' } })).body?.id
  const keg = (await call(op, 'POST', `${PRO}/program/${prog}/kegiatan`, { body: { kode: '1', nama: 'Kegiatan uji R6C', keterangan: '' } })).body?.id
  const pagu = (await call(op, 'POST', `${PRO}/pagu`, { body: { kegiatanId: keg, jumlah: '100000000', dokumenId: did, keterangan: '' } })).body?.id
  const pv = await call(ka.s3, 'POST', `${PRO}/pagu/${pagu}/review`, { body: { keputusan: 'disetujui', catatan: '', version: 1 } })
  if (pv.status !== 200) throw new Error(`setujui pagu: ${short(pv)}`)
  const rz = await call(op, 'POST', `${PRO}/realisasi`, { body: { paguId: pagu, tanggal: `${TAHUN_REN}-03-10`, uraian: 'Belanja uji R6C', nomorBukti: `SPM-R6C-${TAG}`, jumlah: '1000000' } })
  if (rz.status !== 201) throw new Error(`catat realisasi: ${short(rz)}`)
  const rid = rz.body.id
  await ujiUpsert(apps, {
    judul: '#7 Bukti realisasi', table: 'sdl_ren_realisasi_bukti', prefix: 'rb', user: 'op-subbagren',
    unggah: (a, bytes) => call(a, 'POST', `${PRO}/realisasi/${rid}/bukti`, mpdf(bytes, 'bukti.pdf')),
    baris: async () => (await sql.query('SELECT storage_key, body IS NULL AS body_null FROM sdl_ren_realisasi_bukti WHERE realisasi_id=$1', [rid])).rows[0],
    unduh: (a) => call(a, 'GET', `${PRO}/realisasi/${rid}/bukti`),
  }, kunci)
  log('\n#7 Verifikasi realisasi (baca bukti di dalam transaksi)')
  const verRz = async () => (await sql.query('SELECT version FROM sdl_ren_realisasi WHERE id=$1', [rid])).rows[0].version
  const vMati = await call(ka.mati, 'POST', `${PRO}/realisasi/${rid}/review`, { body: { keputusan: 'terverifikasi', catatan: '', version: await verRz() } })
  check('RustFS mati saat verifikasi → 503 file_storage_unavailable, realisasi tetap draft',
    vMati.status === 503 && vMati.body?.error === 'file_storage_unavailable' && (await sql.query('SELECT status FROM sdl_ren_realisasi WHERE id=$1', [rid])).rows[0].status === 'draft', short(vMati))
  const vOk = await call(ka.s3, 'POST', `${PRO}/realisasi/${rid}/review`, { body: { keputusan: 'terverifikasi', catatan: '', version: await verRz() } })
  check('verifikasi dengan bukti di RustFS → 200', vOk.status === 200, short(vOk))

  // ---- #8 bukti realisasi per dokumen (UPSERT) + review di dalam transaksi ----
  // Fixture pos aktif (posAktif: anggaran terisi + final_at) diset langsung lewat SQL pada dokumen uji yang sudah disahkan.
  await sql.query('UPDATE sdl_ren_dokumen SET anggaran=100000000, final_at=now() WHERE id=$1', [did])
  const rd = await call(op, 'POST', `${PRO}/realisasi-dokumen`, { body: { dokumenId: did, tanggal: `${TAHUN_REN}-04-10`, uraian: 'Belanja dokumen uji R6C', nomorBukti: `SPM-DOK-R6C-${TAG}`, jumlah: '1000000' } })
  if (rd.status !== 201) throw new Error(`catat realisasi dokumen: ${short(rd)}`)
  const rdid = rd.body.id
  await ujiUpsert(apps, {
    judul: '#8 Bukti realisasi per dokumen', table: 'sdl_ren_realisasi_dok_bukti', prefix: 'rdb', user: 'op-subbagren',
    unggah: (a, bytes) => call(a, 'POST', `${PRO}/realisasi-dokumen/${rdid}/bukti`, mpdf(bytes, 'bukti-dok.pdf')),
    baris: async () => (await sql.query('SELECT storage_key, body IS NULL AS body_null FROM sdl_ren_realisasi_dok_bukti WHERE realisasi_id=$1', [rdid])).rows[0],
    unduh: (a) => call(a, 'GET', `${PRO}/realisasi-dokumen/${rdid}/bukti`),
  }, kunci)
  log('\n#8 Review realisasi dokumen (baca bukti di dalam transaksi)')
  const verRd = async () => (await sql.query('SELECT version FROM sdl_ren_realisasi_dok WHERE id=$1', [rdid])).rows[0].version
  const dMati = await call(ka.mati, 'POST', `${PRO}/realisasi-dokumen/${rdid}/review`, { body: { keputusan: 'terverifikasi', catatan: '', version: await verRd() } })
  check('RustFS mati saat review → 503 file_storage_unavailable, tetap draft',
    dMati.status === 503 && dMati.body?.error === 'file_storage_unavailable' && (await sql.query('SELECT status FROM sdl_ren_realisasi_dok WHERE id=$1', [rdid])).rows[0].status === 'draft', short(dMati))
  const dOk = await call(ka.s3, 'POST', `${PRO}/realisasi-dokumen/${rdid}/review`, { body: { keputusan: 'terverifikasi', catatan: '', version: await verRd() } })
  check('review dengan bukti di RustFS → 200', dOk.status === 200, short(dOk))

  // ---- #10 lampiran tahap pekerjaan (generik; slot 'unduhan', batas 10) ----
  const lra = await call(op, 'POST', `${PER}/dokumen`, { body: { tahun: TAHUN_REN, jenis: 'lap_lra', periode: 'B01', judul: `${PREFIX}LRA ${TAHUN_REN}`, nomor: '',
    tanggal: '', programId: '', kegiatanId: '', keterangan: '', penggantiDari: '' } })
  if (lra.status !== 201) throw new Error(`buat dokumen LRA: ${short(lra)}`)
  const lid = lra.body.id
  const th = await call(op, 'POST', `${PER}/dokumen/${lid}/tahap`, { body: { pekerjaan: 'unduh_myinterest', isian: { tanggal: `${TAHUN_REN}-02-01` } } })
  if (th.status !== 201) throw new Error(`buat tahap: ${short(th)}`)
  const tid = th.body.id
  const TH = `${PER}/dokumen/${lid}/tahap/${tid}/lampiran`
  await ujiTabel(apps, {
    judul: '#10 Lampiran tahap pekerjaan', table: 'sdl_ren_dokumen_tahap_lampiran', prefix: 'dtl', segel: 'evidence',
    integrity: 'evidence_integrity_failure', user: 'op-subbagren',
    unggah: (a, bytes) => call(a, 'POST', `${TH}/unduhan`, mpdf(bytes, 'unduhan.pdf')),
    sukses: (r) => r.status === 201,
    idDari: (r) => r.body?.id,
    baris: async () => (await sql.query(`SELECT id::text, storage_key, body IS NULL AS body_null FROM sdl_ren_dokumen_tahap_lampiran
      WHERE tahap_id=$1 ORDER BY uploaded_at, id`, [tid])).rows,
    unduh: (a, id) => call(a, 'GET', `${TH}/${id}`),
    penuhi: async (a) => {
      while ((await sql.query(`SELECT count(*)::int AS n FROM sdl_ren_dokumen_tahap_lampiran WHERE tahap_id=$1 AND slot='unduhan'`, [tid])).rows[0].n < 10) {
        const r = await call(a, 'POST', `${TH}/unduhan`, mpdf(pdf('isi'), 'isi.pdf'))
        if (r.status !== 201) throw new Error(`mengisi lampiran tahap: ${short(r)}`)
      }
    },
    nonSukses: { status: 409, code: 'batas_lampiran' },
  }, kunci)
}

// ---------------------------------------------------------------------------------------------------------------
// Sumda #20 arsip (lewat lampiran.js bersama #14-#19) + kerahasiaan TERBATAS untuk berkas di RustFS
// ---------------------------------------------------------------------------------------------------------------
const AR = '/api/v1/subbagsumda/arsip'
let arsipDipakai = false
const isiArsip = (extra = {}) => ({ nomor: `${PREFIX}${TAG}-${Math.floor(Math.random() * 1e6)}`, jenis: 'SURAT_KEPUTUSAN', perihal: `${PREFIX}Arsip uji ${TAG}`,
  tanggal: '2026-11-01', asalTujuan: 'Biro SDM', kodeKlasifikasi: 'KP.01', lokasiSimpan: 'Lemari A', retensiSampai: '', kerahasiaan: 'BIASA',
  catatan: '', personelId: null, suratId: null, ...extra })

async function ujiSumda(apps, kunci) {
  arsipDipakai = true
  const op = await aktor(apps.s3, 'op-subbagsumda')
  const ar = await call(op, 'POST', AR, { body: isiArsip() })
  if (ar.status !== 201) throw new Error(`buat arsip: ${short(ar)}`)
  const aid = ar.body.item?.id ?? ar.body.id
  const unggahA = (a, bytes, id = aid, name = 'sk-uji.pdf') => call(a, 'POST', `${AR}/${id}/lampiran`, { multipart: [{ name: 'file', filename: name, contentType: 'application/pdf', bytes }] })
  await ujiTabel(apps, {
    judul: '#20 Lampiran arsip Sumda', table: 'sdl_sumda_arsip_lampiran', prefix: 'sd-ar', segel: 'evidence',
    integrity: 'evidence_integrity_failure', user: 'op-subbagsumda',
    unggah: (a, bytes) => unggahA(a, bytes),
    sukses: (r) => r.status === 201,
    idDari: (r) => r.body?.id,
    baris: async () => (await sql.query(`SELECT id::text, storage_key, body IS NULL AS body_null FROM sdl_sumda_arsip_lampiran
      WHERE arsip_id=$1 ORDER BY uploaded_at, id`, [aid])).rows,
    unduh: (a, id) => call(a, 'GET', `${AR}/${aid}/lampiran/${id}`),
    penuhi: async (a) => {
      while ((await sql.query('SELECT count(*)::int AS n FROM sdl_sumda_arsip_lampiran WHERE arsip_id=$1', [aid])).rows[0].n < 10) {
        const r = await unggahA(a, pdf('isi'), aid, 'isi.pdf')
        if (r.status !== 201) throw new Error(`mengisi lampiran arsip: ${short(r)}`)
      }
    },
    nonSukses: { status: 409, code: 'batas_lampiran' },
  }, kunci)

  log('\n#20 Arsip TERBATAS dengan lampiran di RustFS (penyaringan SQL tetap sebelum objek diambil)')
  const tb = await call(op, 'POST', AR, { body: isiArsip({ kerahasiaan: 'TERBATAS', perihal: `${PREFIX}SK pribadi ${TAG}` }) })
  const tid = tb.body?.item?.id ?? tb.body?.id
  const isiT = pdf('terbatas')
  const lt = await unggahA(op, isiT, tid, 'sk-pribadi.pdf')
  const bt = (await sql.query('SELECT storage_key FROM sdl_sumda_arsip_lampiran WHERE id=$1', [lt.body?.id])).rows[0]
  check('lampiran TERBATAS tersimpan di RustFS', lt.status === 201 && Boolean(bt?.storage_key), short(lt))
  const staf = await aktor(apps.s3, 'staf-subbagsumda')
  const ka = await aktor(apps.s3, 'kasubbagsumda')
  const PALSU = '00000000-0000-4000-8000-000000000000'
  const nyata = await call(staf, 'GET', `${AR}/${tid}/lampiran/${lt.body?.id}`)
  const palsu = await call(staf, 'GET', `${AR}/${PALSU}/lampiran/${lt.body?.id}`)
  check('staf tanpa hak Terbatas: 404 byte-identik dengan id palsu (objek tidak pernah diambil)',
    nyata.status === 404 && palsu.status === 404 && nyata.bytes.equals(palsu.bytes), `${short(nyata)} vs ${short(palsu)}`)
  const dKa = await call(ka, 'GET', `${AR}/${tid}/lampiran/${lt.body?.id}`)
  check('Kasubbagsumda (berhak): unduh TERBATAS dari RustFS byte-identik', dKa.status === 200 && dKa.bytes.equals(isiT), short(dKa))
}

// ---------------------------------------------------------------------------------------------------------------
// Butir 7 / K10: pembersih objek yatim. Dijalankan SEBELUM bersihkan() supaya baris uji masih merujuk objeknya.
// ---------------------------------------------------------------------------------------------------------------
async function ujiPembersih() {
  log('\nButir 7 · Pembersih objek yatim (K10)')
  const yatim = `um/${randomUUID()}`
  const asing = `zz-asing/${randomUUID()}`
  await root.put(yatim, Buffer.from('objek yatim uji'))
  await root.put(asing, Buffer.from('objek asing uji'))
  const dirujuk = (await sql.query(`SELECT storage_key FROM sdl_urmin_incoming_attachments
    WHERE incoming_id = ANY($1::uuid[]) AND storage_key IS NOT NULL LIMIT 1`, [suratUji])).rows[0]?.storage_key
  const ada = async (k) => (await root.get(k)) !== null

  const r0 = await sapuSekali({ pool: sql, client: root })
  check('objek yatim yang masih baru (< 24 jam) TIDAK disapu', await ada(yatim), JSON.stringify(r0))

  // Instans lain memegang kunci -> putaran ini tidak menyapu apa pun.
  const lain = await sql.connect()
  await lain.query('BEGIN')
  await lain.query('SELECT pg_advisory_xact_lock($1)', [PEMBERSIH_LOCK])
  const rK = await sapuSekali({ pool: sql, client: root, now: () => Date.now() + 25 * 3600_000 })
  await lain.query('ROLLBACK'); lain.release()
  check('kunci dipegang instans lain → putaran dilewati, tidak ada yang dihapus', rK.terkunci === true && rK.dihapus === 0 && await ada(yatim), JSON.stringify(rK))

  const dirujukSebelum = []
  for (const [t, spec] of Object.entries(FILE_TABLES)) {
    const diBucket = new Set((await semuaObjek(`${spec.prefix}/`)).map((o) => o.key))
    for (const r of (await sql.query(`SELECT storage_key FROM ${t} WHERE storage_key IS NOT NULL`)).rows) if (diBucket.has(r.storage_key)) dirujukSebelum.push(r.storage_key)
  }
  const r1 = await sapuSekali({ pool: sql, client: root, now: () => Date.now() + 25 * 3600_000 })
  check('objek yatim berumur > 24 jam disapu', !(await ada(yatim)) && r1.dihapus >= 1, JSON.stringify(r1))
  check('objek yang dirujuk baris TIDAK disapu', Boolean(dirujuk) && await ada(dirujuk), dirujuk)
  check('objek berkunci asing (di luar pola <prefix>/<uuid>) dibiarkan', await ada(asing))
  check('tidak ada prefix yang dilewati karena galat', r1.dilewati === 0, JSON.stringify(r1))
  // Setiap objek BUCKET UJI yang dirujuk baris sebelum sapu harus masih ada sesudahnya. Baris yang objeknya di
  // bucket lain (mis. sdl-files dari uji mode s3 sungguhan) bukan urusan bucket uji dan tidak dihitung.
  let hilang = 0
  for (const k of dirujukSebelum) if (!(await ada(k))) hilang++
  check(`setelah sapu, ${dirujukSebelum.length} objek bucket uji yang dirujuk baris tetap ada (K9)`, hilang === 0 && dirujukSebelum.length > 0, `${hilang} hilang`)
  await root.delete(asing)
}

async function bersihkan() {
  if (arsipDipakai) {
    const aids = (await sql.query('SELECT id::text FROM sdl_sumda_arsip WHERE perihal LIKE $1', [`${PREFIX}%`])).rows.map((r) => r.id)
    await sql.query('DELETE FROM sdl_sumda_arsip_lampiran WHERE arsip_id = ANY($1::uuid[])', [aids])
    await sql.query(`DELETE FROM sdl_audit_events WHERE subject_type='subbagsumda.arsip' AND subject_id = ANY($1::text[])`, [aids])
    await sql.query('DELETE FROM sdl_sumda_arsip WHERE id = ANY($1::uuid[])', [aids])
  }
  if (renDipakai) await bersihkanRen().catch((e) => log(`  PERINGATAN bersihkanRen: ${e.message}`))
  if (arahanUji.berkas.length) await sql.query('DELETE FROM sdl_leadership_directive_files WHERE id = ANY($1::uuid[])', [arahanUji.berkas])
  if (arahanUji.drafDibuat) await sql.query('DELETE FROM sdl_leadership_directive_drafts WHERE issuer_id=$1', [await db.userIdByUsername('kabagrenmin')])
  if (arahanUji.arahan.length) {
    await sql.query('DELETE FROM sdl_leadership_directive_followup_files WHERE directive_id = ANY($1::uuid[])', [arahanUji.arahan])
    await sql.query('DELETE FROM sdl_leadership_directive_followups WHERE directive_id = ANY($1::uuid[])', [arahanUji.arahan])
    await sql.query('DELETE FROM sdl_leadership_directive_recipients WHERE directive_id = ANY($1::uuid[])', [arahanUji.arahan])
    await sql.query('DELETE FROM sdl_leadership_directives WHERE id = ANY($1::uuid[])', [arahanUji.arahan])
  }
  if (suratAntarUji.length) {
    await sql.query('DELETE FROM sdl_surat_antar_berkas WHERE surat_id = ANY($1::uuid[])', [suratAntarUji])
    await sql.query('DELETE FROM sdl_surat_antar WHERE id = ANY($1::uuid[])', [suratAntarUji])
  }
  if (registriUji.length) {
    await sql.query('DELETE FROM sdl_surat_antar_berkas WHERE surat_id IN (SELECT id FROM sdl_surat_antar WHERE urmin_registry_id = ANY($1::uuid[]))', [registriUji])
    await sql.query('DELETE FROM sdl_surat_antar WHERE urmin_registry_id = ANY($1::uuid[])', [registriUji])
    await sql.query('DELETE FROM sdl_outgoing_signed_files WHERE register_id = ANY($1::uuid[])', [registriUji])
    await sql.query(`DELETE FROM sdl_unit_work_files WHERE record_id IN (SELECT work_record_id FROM sdl_urmin_registry WHERE id = ANY($1::uuid[]))`, [registriUji])
  }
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
  const nama = ['staf-urmin', 'ka-urmin', 'kasubbagren', 'op-subbagren', 'kabagrenmin', 'op-subbagsumda', 'staf-subbagsumda', 'kasubbagsumda']
  const mcp = (await sql.query('SELECT username FROM sdl_users WHERE username = ANY($1) AND must_change_password', [nama])).rows
  if (mcp.length) throw new Error(`Masih must_change_password: ${mcp.map((r) => r.username).join(', ')}`)
  try {
    const kunci = { file: Buffer.from(fileKey, 'hex'), evidence: Buffer.from(process.env.SDL_EVIDENCE_KEY ?? '', 'hex') }
    await ujiSuratMasuk(apps)
    await ujiDisposisi(apps, kunci)
    await ujiUnitWorkTtdPersuratan(apps, kunci)
    await ujiArahan(apps, kunci)
    await ujiSubbagren(apps, kunci)
    await ujiSumda(apps, kunci)
    await ujiPembersih()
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
