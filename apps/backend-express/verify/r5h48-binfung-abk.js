/**
 * Verifikasi R5H48: Subbagbinfung — ABK (migrasi 091). EXPRESS SAJA:
 *
 *   CLI="--env-file .env -f infra/compose.dev.yaml -f infra/compose.express.yaml -f infra/compose.harness.yaml --profile harness"
 *   docker compose $CLI run --rm --build --entrypoint node -e SDL_HARNESS_API_BASE=http://api-express:8080 harness verify/r5h48-binfung-abk.js
 *
 * A capabilities per akun · B pratinjau tanpa jejak + bentuk respons · C simpan, sidik/harap, duplikat, snapshot kedua ·
 * D detail (subtotal, < 90%) · E berkas bergalat · F hapus + impor ulang · G unduh byte-identik · H audit daftar putih ·
 * I Kabag baca saja · J batas (403 sebelum 413) · K penyimpanan (body XOR storage_key, bf-ab) · L registry lama kind=abk
 * tetap · M sumber dashboard.
 *
 * MENULIS KE DATABASE: snapshot berjudul berawalan UJI-R5H48- (periode tahun 2090-an agar tidak bercampur data nyata)
 * beserta baris dan auditnya; dihapus di awal dan di akhir. Hanya untuk database pengembangan.
 */
import { createHash } from 'node:crypto'

import pg from 'pg'

import { bukuAbk, dataAbk } from '../src/modules/subbagbinfung/abk-buku-contoh.js'
import { HttpClient } from '../harness/client.js'
import { loadConfig } from '../harness/config.js'
import { HarnessDb } from '../harness/db.js'

const config = loadConfig()
const db = new HarnessDb(config.databaseUrl)
const sql = new pg.Pool({ connectionString: config.databaseUrl, max: 2, options: '-c timezone=UTC' })
let fail = 0
const log = (...p) => console.log(...p)
const check = (label, ok, detail = '') => { if (!ok) fail++; log(`${ok ? '  OK    ' : '  GAGAL '} ${label}${detail ? ` — ${detail}` : ''}`) }
const B = '/api/v1/subbagbinfung/abk'
const SUBJ = 'subbagbinfung.abk'
const PREFIX = 'UJI-R5H48-'
const sha = (b) => createHash('sha256').update(b).digest('hex')
const buku = (th, o = {}) => bukuAbk({ judul: `${PREFIX}Rekap ABK ${th}`, periode: `${th}/1 - ${th}/11`, ...o })

async function actorFor(username) {
  const id = username === 'superadmin' ? await db.superadminUserId() : await db.userIdByUsername(username)
  const client = new HttpClient({ ...config })
  client.setCookie('sdl_session', await db.mintSession(id))
  await client.ensureCsrf()
  return { id, username, client }
}
async function call(a, method, path, body, extra = {}) {
  const res = await a.client.request(method, path, { withCsrf: method !== 'GET', ...(body !== undefined ? { body } : {}), ...extra })
  const bytes = Buffer.from(res.bytes)
  const text = bytes.toString('utf8')
  let json = null; try { json = JSON.parse(text) } catch {}
  return { status: res.status, body: json, text, bytes, headers: res.headers }
}
const kirim = (a, qs, bytes, filename = 'Rekap ABK.xlsx') => call(a, 'POST', `${B}/impor?${qs}`, undefined, {
  multipart: [{ name: 'file', filename, contentType: 'application/octet-stream', bytes }],
})
const pratinjau = (a, bytes, f) => kirim(a, 'mode=pratinjau', bytes, f)
const simpan = (a, bytes, p, f) => kirim(a, `mode=simpan&sidik=${p.sidik}&harap=${encodeURIComponent(p.harap)}`, bytes, f)
const short = (r) => `HTTP ${r.status} ${r.text.slice(0, 200)}`

async function bersihkan() {
  const ids = (await sql.query(`SELECT id::text FROM sdl_binfung_abk_impor WHERE judul LIKE '${PREFIX}%'`)).rows.map((r) => r.id)
  await sql.query('DELETE FROM sdl_binfung_abk_baris WHERE impor_id = ANY($1::uuid[])', [ids])
  await sql.query('DELETE FROM sdl_binfung_abk_impor WHERE id = ANY($1::uuid[])', [ids])
  await sql.query(`DELETE FROM sdl_audit_events WHERE subject_type='${SUBJ}' AND subject_id = ANY($1::text[])`, [ids])
}
const hitung = async () => JSON.stringify((await sql.query(`SELECT (SELECT count(*) FROM sdl_binfung_abk_impor)::int AS i,
  (SELECT count(*) FROM sdl_binfung_abk_baris)::int AS b, (SELECT count(*) FROM sdl_audit_events WHERE subject_type='${SUBJ}')::int AS a`)).rows[0])

async function main() {
  await db.ping()
  log(`\nBackend: ${config.apiBase}`)
  const nama = ['op-subbagbinfung', 'staf-subbagbinfung', 'kasubbagbinfung', 'kabagrenmin', 'kasubbagsumda']
  const mcp = (await sql.query('SELECT username FROM sdl_users WHERE username = ANY($1) AND must_change_password', [nama])).rows
  if (mcp.length) throw new Error(`Masih must_change_password: ${mcp.map((r) => r.username).join(', ')}`)
  const [op, staf, ka, kabag, sumda] = await Promise.all(nama.map(actorFor))
  const sa = await actorFor('superadmin')
  await bersihkan()

  log('\nA. Capabilities per akun')
  const cap = async (a) => (await call(a, 'GET', `${B}/capabilities`)).body
  const [cOp, cStaf, cKa, cKab, cSumda] = await Promise.all([op, staf, ka, kabag, sumda].map(cap))
  check('op/staf/kasubbag: read + impor', [cOp, cStaf, cKa].every((c) => c?.canRead && c.canImpor), JSON.stringify(cOp))
  check('kabagrenmin: read saja', cKab?.canRead && !cKab.canImpor)
  check('kasubbagsumda: tanpa hak', cSumda && !cSumda.canRead && !cSumda.canImpor)
  check('capabilities: batas & ambang', cOp.maksUkuran === 5 << 20 && cOp.maksKesatuan === 300 && cOp.ambang === 0.9 && cOp.tipe.join() === 'xlsx')
  check('superadmin → 403', (await call(sa, 'GET', `${B}/impor`)).status === 403)

  log('\nB. Pratinjau tanpa jejak')
  const buf1 = buku(2091)
  const n0 = await hitung()
  const p1r = await pratinjau(op, buf1)
  const p1 = p1r.body
  check('pratinjau 200', p1r.status === 200, short(p1r))
  check('pratinjau: 46 baris, 4 kelompok, total, periode 2091', p1?.baris?.length === 46 && p1.kelompok.length === 4 && p1.total?.kesatuan === 'DENSUS 88 AT POLRI' &&
    p1.periode?.tahun === 2091 && p1.periode.akhir === '2091-11-30')
  check('pratinjau: tanpa galat, bisa disimpan, sidik = sha256 berkas', p1?.galat?.length === 0 && p1.bisaDisimpan && p1.sidik === sha(buf1))
  check('pratinjau: daftar < 90% sesuai baris', p1.kurang90.length === p1.baris.filter((b) => b.persentase < 0.9).length && p1.kurang90.length > 0)
  check('pratinjau tidak menulis apa pun', (await hitung()) === n0)

  log('\nC. Simpan, sidik/harap, duplikat, snapshot kedua')
  check('sidik tidak cocok → 409 berkas_berubah', (await simpan(op, buku(2091, { judul: `${PREFIX}lain` }), p1)).body?.error === 'berkas_berubah')
  check('harap salah → 409 pratinjau_kedaluwarsa', (await simpan(op, buf1, { sidik: p1.sidik, harap: p1.harap.replace(/.$/, (c) => (c === '0' ? '1' : '0')) })).body?.error === 'pratinjau_kedaluwarsa')
  const s1r = await simpan(op, buf1, p1)
  check('simpan → 201', s1r.status === 201 && s1r.body?.item?.jumlahBaris === 46 && s1r.body.item.jumlahKelompok === 4, short(s1r))
  const s1 = s1r.body.item
  check('berkas yang sama lagi → pratinjau duplikat, simpan 409 sudah_diimpor', (await pratinjau(op, buf1)).body?.duplikat?.id === s1.id &&
    (await simpan(op, buf1, (await pratinjau(op, buf1)).body)).body?.error === 'sudah_diimpor')
  const buf2 = buku(2092, { kelompok: dataAbk({ awalan: '' }).map((k, i) => (i === 3 ? { ...k, baris: [...k.baris.slice(1), ['SATGASWIL BARU', 5, 5, 9, 10, 0.9]] } : k)) })
  const p2 = (await pratinjau(staf, buf2)).body
  check('pratinjau kedua: pembanding = snapshot pertama, kesatuan baru/hilang', p2?.pembanding?.id === s1.id && p2.kesatuanBaru.includes('SATGASWIL BARU') && p2.kesatuanHilang.includes('SATGASWIL KALBAR'))
  const s2r = await simpan(staf, buf2, p2)
  check('snapshot kedua → 201 (setiap impor disimpan)', s2r.status === 201)
  const s2 = s2r.body.item
  const daftar = (await call(kabag, 'GET', `${B}/impor?size=100`)).body?.items?.filter((x) => x.judul.startsWith(PREFIX)) ?? []
  check('daftar: terbaru dulu (periode akhir)', daftar.map((x) => x.id).join() === [s2.id, s1.id].join(), daftar.map((x) => x.periodeTeks).join())
  check('daftar filter tahun', (await call(kabag, 'GET', `${B}/impor?tahun=2091`)).body?.items?.every((x) => x.tahun === 2091))
  const p3 = (await pratinjau(op, buku(2092, { judul: `${PREFIX}Rekap ABK 2092 koreksi` }))).body
  check('periode sama, berkas beda → peringatan periode_sudah_ada (K5)', p3?.peringatan?.some((x) => x.kode === 'periode_sudah_ada' && x.id === s2.id) && p3.bisaDisimpan)

  log('\nD. Detail: subtotal dan < 90%')
  const d1 = (await call(kabag, 'GET', `${B}/impor/${s1.id}`)).body
  check('detail: 4 kelompok, 46 baris', d1?.kelompok?.length === 4 && d1.kelompok.reduce((n, k) => n + k.baris.length, 0) === 46)
  const k1 = d1.kelompok[0]
  const jum = (f) => k1.baris.reduce((n, b) => n + b[f], 0)
  check('subtotal kelompok = Σ baris', k1.subtotal.jumlahInput === jum('jumlahInput') && k1.subtotal.dsp === jum('dsp') &&
    Math.abs(k1.subtotal.persentase - jum('jumlahInput') / jum('dsp')) < 1e-9)
  check('< 90% terurut naik dan semuanya < 0,9', d1.kurang90.length > 0 && d1.kurang90.every((x, i, a) => x.persentase < 0.9 && (i === 0 || a[i - 1].persentase <= x.persentase)))
  check('baris bertanda kurang90 konsisten', d1.kelompok.flatMap((k) => k.baris).filter((b) => b.kurang90).length === d1.kurang90.length)
  check('item.jumlahKurang90 = panjang daftar', d1.item.jumlahKurang90 === d1.kurang90.length)

  log('\nE. Berkas bergalat')
  const rusak = buku(2093, { ubahBaris: (r, c) => (c.no === 3 ? [...r.slice(0, 6), 'dua puluh', ...r.slice(7)] : r) })
  const pr = (await pratinjau(op, rusak)).body
  check('pratinjau: galat angka_tidak_sah, tidak bisa disimpan', pr?.galat?.some((g) => g.kode === 'angka_tidak_sah' && g.baris === 7) && !pr.bisaDisimpan)
  const nE = await hitung()
  check('simpan berkas bergalat → 400 berkas_bergalat tanpa jejak', (await simpan(op, rusak, pr)).body?.error === 'berkas_bergalat' && (await hitung()) === nE)
  const peringatan = (await pratinjau(op, buku(2094, { total: [1, 2, 3, 4, 0.75] }))).body
  check('total tidak cocok → peringatan, tetap bisa disimpan', peringatan?.peringatan?.filter((x) => x.kode === 'total_tidak_cocok').length === 5 && peringatan.bisaDisimpan)

  log('\nF. Hapus dan impor ulang')
  check('hapus versi salah → 409', (await call(ka, 'POST', `${B}/impor/${s1.id}/hapus`, { version: 9 })).body?.error === 'version_conflict')
  check('hapus → 200', (await call(ka, 'POST', `${B}/impor/${s1.id}/hapus`, { alasan: 'Uji hapus', version: s1.version })).status === 200)
  check('hapus kedua → 409 sudah_ditarik', (await call(ka, 'POST', `${B}/impor/${s1.id}/hapus`, { version: s1.version + 1 })).body?.error === 'sudah_ditarik')
  const def = (await call(kabag, 'GET', `${B}/impor?size=100`)).body.items.map((x) => x.id)
  const sem = (await call(kabag, 'GET', `${B}/impor?size=100&ditarik=1`)).body.items.find((x) => x.id === s1.id)
  check('dihapus: tidak di daftar bawaan, ada dengan ditarik=1', !def.includes(s1.id) && sem?.ditarik === true && sem.ditarikAlasan === 'Uji hapus')
  check('detail snapshot dihapus tetap 200', (await call(kabag, 'GET', `${B}/impor/${s1.id}`)).body?.item?.ditarik === true)
  const pu = (await pratinjau(op, buf1)).body
  const su = await simpan(op, buf1, pu)
  check('berkas yang sama bisa diimpor ulang setelah dihapus', pu?.duplikat === null && su.status === 201, short(su))

  log('\nG. Unduh Excel asli')
  const u = await call(kabag, 'GET', `${B}/impor/${s1.id}/berkas`)
  check('unduh snapshot dihapus byte-identik', u.status === 200 && u.bytes.equals(buf1))
  const hdr = (k) => u.headers.get?.(k) ?? u.headers[k]
  check('header attachment + nosniff + sandbox', /attachment/.test(hdr('content-disposition') ?? '') && hdr('x-content-type-options') === 'nosniff' && hdr('content-security-policy') === 'sandbox')

  log('\nH. Audit daftar putih')
  const au = (await sql.query(`SELECT event_key, metadata FROM sdl_audit_events WHERE subject_type='${SUBJ}' AND subject_id = ANY($1::text[])`, [[s1.id, s2.id]])).rows
  check('audit impor, hapus, unduh tercatat', ['impor', 'hapus', 'berkas.download'].every((e) => au.some((a) => a.event_key === `${SUBJ}.${e}`)))
  check('metadata hanya tahun/jumlah/version', au.every((a) => Object.keys(a.metadata).every((k) => ['tahun', 'jumlah', 'version'].includes(k))))
  check('audit tanpa nama kesatuan, judul, alasan', !/SATGASWIL|UJI-R5H48|Uji hapus|xlsx/.test(JSON.stringify(au)))

  log('\nI. Kabag baca saja')
  check('kabag pratinjau → 403', (await pratinjau(kabag, buf1)).status === 403)
  check('kabag hapus → 403', (await call(kabag, 'POST', `${B}/impor/${s2.id}/hapus`, { version: 1 })).status === 403)

  log('\nJ. Batas')
  const besar = Buffer.alloc(6 << 20, 0x41)
  check('kabag + 6 MB → 403 (hak sebelum ukuran)', (await pratinjau(kabag, besar)).status === 403)
  check('op + 6 MB → 413', (await pratinjau(op, besar)).status === 413)
  check('.xlsm → 400', (await pratinjau(op, buf1, 'a.xlsm')).status === 400)

  log('\nK. Penyimpanan')
  const rows = (await sql.query(`SELECT (body IS NULL) AS tanpa_body, storage_key FROM sdl_binfung_abk_impor WHERE judul LIKE '${PREFIX}%'`)).rows
  check('body XOR storage_key; objek berprefix bf-ab/', rows.length >= 3 && rows.every((r) => r.tanpa_body === (r.storage_key !== null)) &&
    rows.filter((r) => r.storage_key).every((r) => /^bf-ab\/[0-9a-f-]{36}$/.test(r.storage_key)), `${rows.length} snapshot, ${rows.filter((r) => r.storage_key).length} di object storage`)

  log('\nL. Registry lama kind=abk tetap')
  const reg = await call(op, 'GET', '/api/v1/subbagbinfung/registry/?kind=abk')
  check('GET /subbagbinfung/registry/?kind=abk tetap 200 (bentuk lama)', reg.status === 200 && Array.isArray(reg.body?.items), short(reg))

  log('\nM. Sumber dashboard')
  const dsb = await call(kabag, 'GET', `${B}/impor?size=100`)
  check('dashboard: items[].id, periodeTeks, jumlahKurang90, createdAt', dsb.status === 200 && dsb.body.items.every((x) => x.id && x.periodeTeks && Number.isInteger(x.jumlahKurang90) && x.createdAt))

  await bersihkan()
  log(fail ? `\nGAGAL: ${fail} pemeriksaan.` : '\nLULUS: semua pemeriksaan R5H48.')
}

main().catch(async (e) => { console.error(e); fail++ }).finally(async () => {
  await bersihkan().catch(() => {})
  await sql.end(); await db.close?.()
  process.exit(fail ? 1 : 0)
})
