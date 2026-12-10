/**
 * Verifikasi R5H49: Subbagbinfung — Peta Proses Bisnis (migrasi 092). EXPRESS SAJA:
 *
 *   CLI="--env-file .env -f infra/compose.dev.yaml -f infra/compose.express.yaml -f infra/compose.harness.yaml --profile harness"
 *   docker compose $CLI run --rm --build --entrypoint node -e SDL_HARNESS_API_BASE=http://api-express:8080 harness verify/r5h49-binfung-peta-proses.js
 *
 * A capabilities · B tambah 5 varian format · C validasi judul · D isi tidak cocok · E ganti berkas · F ubah judul + riwayat ·
 * G cari/urut/paginasi · H hapus soft · I batas versi sebelum body · J riwayat · K audit · L Kabag baca saja · M penyimpanan ·
 * N regresi WEBP di menu lain.
 *
 * MENULIS KE DATABASE: peta berjudul berawalan UJI-R5H49- beserta versi, riwayat, dan auditnya; dihapus di awal dan di akhir.
 */
import { createHash } from 'node:crypto'

import pg from 'pg'
import sharp from 'sharp'

import { HttpClient } from '../harness/client.js'
import { loadConfig } from '../harness/config.js'
import { HarnessDb } from '../harness/db.js'

const config = loadConfig()
const db = new HarnessDb(config.databaseUrl)
const sql = new pg.Pool({ connectionString: config.databaseUrl, max: 2, options: '-c timezone=UTC' })
let fail = 0
const log = (...p) => console.log(...p)
const check = (label, ok, detail = '') => { if (!ok) fail++; log(`${ok ? '  OK    ' : '  GAGAL '} ${label}${detail ? ` — ${detail}` : ''}`) }
const B = '/api/v1/subbagbinfung/peta-proses'
const SUBJ = 'subbagbinfung.peta_proses'
const PREFIX = 'UJI-R5H49-'
const sha = (b) => createHash('sha256').update(b).digest('hex')
const pdf = (tag) => Buffer.from('%PDF-1.4\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n' +
  `3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>> endobj\n% ${tag}\ntrailer <</Root 1 0 R>>\n%%EOF\n`, 'latin1')
const gambar = (fmt, opsi = {}) => sharp({ create: { width: 80, height: 50, channels: 3, background: { r: 30, g: 70, b: 140 } } })[fmt](opsi).toBuffer()

async function actorFor(username) {
  const id = username === 'superadmin' ? await db.superadminUserId() : await db.userIdByUsername(username)
  const client = new HttpClient({ ...config })
  client.setCookie('sdl_session', await db.mintSession(id))
  await client.ensureCsrf()
  return { id, username, client }
}
async function call(a, method, path, body, extra = {}) {
  const res = await a.client.request(method, path, { withCsrf: method !== 'GET', ...(body !== undefined ? { body } : {}), ...extra })
  const bytes = Buffer.from(res.bytes); const text = bytes.toString('utf8')
  let json = null; try { json = JSON.parse(text) } catch {}
  return { status: res.status, body: json, text, bytes, headers: res.headers }
}
const kirim = (a, path, bytes, filename, fields = {}) => call(a, 'POST', path, undefined, {
  multipart: [...Object.entries(fields).map(([name, value]) => ({ name, value })), { name: 'file', filename, contentType: 'application/octet-stream', bytes }],
})
const tambah = (a, bytes, filename, judul = `${PREFIX}Peta proses`) => kirim(a, `${B}/`, bytes, filename, judul === null ? {} : { judul })
const short = (r) => `HTTP ${r.status} ${r.text.slice(0, 200)}`

async function bersihkan() {
  const ids = (await sql.query(`SELECT id::text FROM sdl_binfung_peta_proses WHERE judul LIKE '${PREFIX}%'`)).rows.map((r) => r.id)
  await sql.query('DELETE FROM sdl_binfung_peta_proses_riwayat WHERE peta_id = ANY($1::uuid[])', [ids])
  await sql.query('DELETE FROM sdl_binfung_peta_proses_versi WHERE peta_id = ANY($1::uuid[])', [ids])
  await sql.query('DELETE FROM sdl_binfung_peta_proses WHERE id = ANY($1::uuid[])', [ids])
  await sql.query(`DELETE FROM sdl_audit_events WHERE subject_type='${SUBJ}' AND subject_id = ANY($1::text[])`, [ids])
}
const hitung = async () => JSON.stringify((await sql.query(`SELECT (SELECT count(*) FROM sdl_binfung_peta_proses)::int AS p,
  (SELECT count(*) FROM sdl_binfung_peta_proses_versi)::int AS v, (SELECT count(*) FROM sdl_audit_events WHERE subject_type='${SUBJ}')::int AS a`)).rows[0])

async function main() {
  await db.ping()
  log(`\nBackend: ${config.apiBase}`)
  const nama = ['op-subbagbinfung', 'staf-subbagbinfung', 'kasubbagbinfung', 'kabagrenmin', 'kasubbagsumda']
  const mcp = (await sql.query('SELECT username FROM sdl_users WHERE username = ANY($1) AND must_change_password', [nama])).rows
  if (mcp.length) throw new Error(`Masih must_change_password: ${mcp.map((r) => r.username).join(', ')}`)
  const [op, staf, ka, kabag, sumda] = await Promise.all(nama.map(actorFor))
  const sa = await actorFor('superadmin')
  await bersihkan()
  const PNG = await gambar('png'); const JPG = await gambar('jpeg'); const WEBP = await gambar('webp'); const WEBPL = await gambar('webp', { lossless: true })

  log('\nA. Capabilities')
  const cap = async (a) => (await call(a, 'GET', `${B}/capabilities`)).body
  const [cOp, cStaf, cKa, cKab, cSumda] = await Promise.all([op, staf, ka, kabag, sumda].map(cap))
  check('op/staf/kasubbag: read + manage', [cOp, cStaf, cKa].every((c) => c?.canRead && c.canManage), JSON.stringify(cOp))
  check('kabagrenmin: read saja', cKab?.canRead && !cKab.canManage)
  check('kasubbagsumda: tanpa hak', cSumda && !cSumda.canRead && !cSumda.canManage)
  check('capabilities: tipe & batas', cOp.tipe.join() === 'pdf,png,jpg,webp' && cOp.maksUkuran === 10 << 20 && cOp.maksVersi === 20 && cOp.maksPeta === 1000)
  check('superadmin → 403', (await call(sa, 'GET', `${B}/`)).status === 403)

  log('\nB. Tambah berbagai format')
  const ids = {}
  for (const [label, data, fn, tipe] of [['PNG', PNG, 'alur.png', 'png'], ['JPG', JPG, 'alur.jpg', 'jpg'], ['WEBP lossy', WEBP, 'alur.webp', 'webp'],
    ['WEBP lossless', WEBPL, 'alur-l.webp', 'webp'], ['PDF', pdf('a'), 'alur.pdf', 'pdf']]) {
    const r = await tambah(op, data, fn, `${PREFIX}${label}`)
    check(`tambah ${label} → 201 v1 (${tipe})`, r.status === 201 && r.body?.item?.berkas?.versi === 1 && r.body.item.berkas.tipe === tipe, short(r))
    ids[label] = r.body?.item
    const u = await call(kabag, 'GET', `${B}/${r.body.item.id}/versi/1/berkas`)
    check(`unduh ${label} byte-identik`, u.status === 200 && sha(u.bytes) === sha(data))
  }
  const judulUtf = await tambah(op, PNG, 'a.png', `${PREFIX}Peta — Pengadaan barang`)
  check('judul UTF-8 utuh', judulUtf.body?.item?.judul === `${PREFIX}Peta — Pengadaan barang`)

  log('\nC. Validasi judul (tanpa jejak)')
  const n0 = await hitung()
  check('judul kosong → 400', (await tambah(op, PNG, 'a.png', null)).status === 400)
  check('judul < 3 → 400', (await tambah(op, PNG, 'a.png', 'ab')).status === 400)
  check('judul > 300 → 400', (await tambah(op, PNG, 'a.png', 'x'.repeat(301))).status === 400)
  check('judul bidi → 400', (await tambah(op, PNG, 'a.png', 'Peta ‮')).status === 400)
  check('field asing → 400 invalid_body', (await kirim(op, `${B}/`, PNG, 'a.png', { judul: `${PREFIX}x`, catatan: 'y' })).body?.error === 'invalid_body')
  check('tanpa jejak', (await hitung()) === n0)

  log('\nD. Isi tidak cocok')
  for (const [label, data, fn] of [['PNG bernama .webp', PNG, 'a.webp'], ['WEBP bernama .png', WEBP, 'a.png'], ['SVG', Buffer.from('<svg onload="x"/>'), 'a.svg'],
    ['HTML', Buffer.from('<script>1</script>'), 'a.html'], ['PDF palsu', Buffer.from('bukan pdf'), 'a.pdf']]) {
    check(`${label} → 400 invalid_file_type`, (await tambah(op, data, fn)).body?.error === 'invalid_file_type')
  }
  const besar = await sharp({ create: { width: 7000, height: 6000, channels: 3, background: '#fff' } }).png({ compressionLevel: 9 }).toBuffer()
  check('gambar > 40 MP → 400', (await tambah(op, besar, 'besar.png')).body?.error === 'invalid_file_type')
  check('tanpa jejak', (await hitung()) === n0)

  log('\nE. Ganti berkas')
  const p = ids.PNG
  const g = await kirim(staf, `${B}/${p.id}/versi`, pdf('v2'), 'alur-v2.pdf', { catatan: 'Revisi alur pengadaan' })
  check('ganti → v2 (PDF, format berbeda)', g.status === 201 && g.body?.versi === 2 && g.body.item.berkas.tipe === 'pdf' && g.body.item.version === 2, short(g))
  check('v1 tetap byte-identik', sha((await call(kabag, 'GET', `${B}/${p.id}/versi/1/berkas`)).bytes) === sha(PNG))
  const dv = (await call(op, 'GET', `${B}/${p.id}/versi`)).body?.items ?? []
  check('daftar versi 2,1 dengan catatan', dv.map((v) => v.versi).join() === '2,1' && dv[0].catatan === 'Revisi alur pengadaan')

  log('\nF. Ubah judul')
  check('version lama → 409', (await call(op, 'PATCH', `${B}/${p.id}`, { judul: `${PREFIX}Baru`, version: 1 })).body?.error === 'version_conflict')
  const u1 = await call(op, 'PATCH', `${B}/${p.id}`, { judul: `${PREFIX}Peta pengadaan (revisi)`, version: 2 })
  check('ubah judul → version 3', u1.body?.item?.version === 3, short(u1))
  check('tanpa perubahan → version tetap', (await call(op, 'PATCH', `${B}/${p.id}`, { judul: `${PREFIX}Peta pengadaan (revisi)`, version: 3 })).body?.item?.version === 3)

  log('\nG. Cari, urut, paginasi')
  const dc = (await call(kabag, 'GET', `${B}/?q=${encodeURIComponent('pengadaan (revisi)')}`)).body
  check('cari judul', dc?.items?.length === 1 && dc.items[0].id === p.id)
  check('cari %/_ literal', (await call(kabag, 'GET', `${B}/?q=${encodeURIComponent('%')}`)).body?.items?.length === 0)
  const dd = (await call(kabag, 'GET', `${B}/?size=10`)).body
  check('urut terbaru diubah dulu', dd?.items?.[0]?.id === p.id)
  check('paginasi size 10', dd?.size === 10 && dd.total >= 6)

  log('\nH. Hapus (soft)')
  const pj = ids.JPG
  check('hapus → 200', (await call(ka, 'POST', `${B}/${pj.id}/hapus`, { alasan: 'Uji hapus', version: 1 })).status === 200)
  check('hilang dari daftar, ada dengan dihapus=1', !(await call(kabag, 'GET', `${B}/?size=100`)).body.items.some((x) => x.id === pj.id) &&
    (await call(kabag, 'GET', `${B}/?size=100&dihapus=1`)).body.items.some((x) => x.id === pj.id && x.dihapus))
  check('mutasi peta dihapus → 409 sudah_dihapus', (await call(op, 'PATCH', `${B}/${pj.id}`, { judul: `${PREFIX}x y`, version: 2 })).body?.error === 'sudah_dihapus' &&
    (await kirim(op, `${B}/${pj.id}/versi`, PNG, 'a.png')).body?.error === 'sudah_dihapus')
  check('berkas peta dihapus tetap terunduh', (await call(kabag, 'GET', `${B}/${pj.id}/versi/1/berkas`)).status === 200)

  log('\nI. Batas versi sebelum body')
  const pw = ids['WEBP lossy']
  // Versi pengisi tanpa objek (storage_key unik di mode s3): body = envelope kosong "SDL1" — tidak pernah diunduh di uji ini.
  await sql.query(`INSERT INTO sdl_binfung_peta_proses_versi(peta_id,versi,catatan,filename,tipe,size_bytes,sha256,body,storage_key,uploaded_by)
    SELECT peta_id,g,catatan,filename,tipe,size_bytes,sha256,decode('53444c31','hex'),NULL,uploaded_by FROM sdl_binfung_peta_proses_versi, generate_series(2,20) g
     WHERE peta_id=$1::uuid AND versi=1`, [pw.id])
  check('versi ke-21 berukuran 11 MB → 409 batas_versi', (await kirim(op, `${B}/${pw.id}/versi`, Buffer.alloc(11 << 20, 1), 'a.png')).body?.error === 'batas_versi')

  log('\nJ. Riwayat')
  const rw = (await call(kabag, 'GET', `${B}/${p.id}/riwayat`)).body?.items ?? []
  check('riwayat: buat, versi, ubah (lama → baru)', ['buat', 'versi', 'ubah'].every((x) => rw.some((h) => h.peristiwa === x)) &&
    rw.find((h) => h.peristiwa === 'ubah')?.detail?.judul?.lama === `${PREFIX}PNG`)

  log('\nK. Audit')
  const au = (await sql.query(`SELECT event_key, metadata FROM sdl_audit_events WHERE subject_type='${SUBJ}' AND subject_id = ANY($1::text[])`,
    [Object.values(ids).map((x) => x.id)])).rows
  check('audit create, versi.add, update, hapus, berkas.download', ['create', 'versi.add', 'update', 'hapus', 'berkas.download'].every((e) => au.some((a) => a.event_key === `${SUBJ}.${e}`)))
  check('metadata hanya versi/version/tipe', au.every((a) => Object.keys(a.metadata).every((k) => ['versi', 'version', 'tipe'].includes(k))))
  check('tanpa judul/nama berkas/catatan/alasan', !/UJI-R5H49|alur|Revisi|Uji hapus/.test(JSON.stringify(au)))

  log('\nL. Kabag baca saja')
  check('kabag tambah/ubah/ganti/hapus → 403', (await tambah(kabag, PNG, 'a.png')).status === 403 &&
    (await call(kabag, 'PATCH', `${B}/${p.id}`, { judul: 'Kabag', version: 3 })).status === 403 &&
    (await kirim(kabag, `${B}/${p.id}/versi`, PNG, 'a.png')).status === 403 && (await call(kabag, 'POST', `${B}/${p.id}/hapus`, { version: 3 })).status === 403)

  log('\nM. Penyimpanan')
  const rows = (await sql.query(`SELECT (v.body IS NULL) AS tanpa_body, v.storage_key FROM sdl_binfung_peta_proses_versi v JOIN sdl_binfung_peta_proses p ON p.id=v.peta_id
    WHERE p.judul LIKE '${PREFIX}%' AND v.versi <= 2`)).rows
  check('body XOR storage_key; objek bf-pb/', rows.length > 0 && rows.every((r) => r.tanpa_body === (r.storage_key !== null)) &&
    rows.filter((r) => r.storage_key).every((r) => /^bf-pb\/[0-9a-f-]{36}$/.test(r.storage_key)), `${rows.length} versi, ${rows.filter((r) => r.storage_key).length} di object storage`)

  log('\nN. Regresi WEBP di menu lain')
  const dh = await call(op, 'POST', '/api/v1/subbagbinfung/dokumen-hukum', { judul: `${PREFIX}Regresi webp`, tentang: 'Uji regresi WEBP' })
  if (dh.status === 201) {
    check('Dokumen Hukum menolak .webp', (await kirim(op, `/api/v1/subbagbinfung/dokumen-hukum/${dh.body.item.id}/lampiran`, WEBP, 'a.webp')).body?.error === 'invalid_file_type')
    const idDh = dh.body.item.id
    await sql.query('DELETE FROM sdl_binfung_dokumen_hukum_riwayat WHERE dokumen_id=$1', [idDh])
    await sql.query('DELETE FROM sdl_binfung_dokumen_hukum WHERE id=$1', [idDh])
    await sql.query("DELETE FROM sdl_audit_events WHERE subject_type='subbagbinfung.dokumen_hukum' AND subject_id=$1", [idDh])
  } else check('Dokumen Hukum tersedia untuk uji regresi', false, short(dh))

  log('\nO. Beranda (R5H49b): baca-saja untuk semua akun operasional')
  const BR = '/api/v1/beranda/peta-proses'
  const pb = await tambah(op, PNG, 'beranda.png', `${PREFIX}Peta beranda`)
  check('peta beranda dibuat', pb.status === 201, short(pb))
  const idB = pb.body?.item?.id
  const dS = await call(sumda, 'GET', `${BR}/?q=${encodeURIComponent(`${PREFIX}Peta beranda`)}`)
  check('Kasubbagsumda melihat peta di beranda', dS.status === 200 && dS.body.items.some((x) => x.id === idB), short(dS))
  check('respons beranda tanpa nama/alasan/kunci objek', dS.status === 200 && !/uploadedByName|dihapus|storage_key|bf-pb\/|sha256/.test(dS.text))
  const uS = await call(sumda, 'GET', `${BR}/${idB}/berkas`)
  check('Kasubbagsumda mengunduh, isi sama', uS.status === 200 && Buffer.compare(uS.bytes, PNG) === 0, `HTTP ${uS.status}`)
  check('Kasubbagsumda tetap ditolak di menu Subbagbinfung', (await call(sumda, 'GET', `${B}/`)).status === 403)
  check('Superadmin ditolak di beranda', (await call(sa, 'GET', `${BR}/`)).status === 403)
  const dB = await call(op, 'GET', `${B}/${idB}`)
  await call(op, 'POST', `${B}/${idB}/hapus`, { version: dB.body?.item?.version })
  const dS2 = await call(sumda, 'GET', `${BR}/?q=${encodeURIComponent(`${PREFIX}Peta beranda`)}`)
  check('peta dihapus hilang dari beranda dan tidak terunduh', dS2.status === 200 && !dS2.body.items.some((x) => x.id === idB) &&
    (await call(sumda, 'GET', `${BR}/${idB}/berkas`)).status === 404)

  await bersihkan()
  log(fail ? `\nGAGAL: ${fail} pemeriksaan.` : '\nLULUS: semua pemeriksaan R5H49.')
}

main().catch(async (e) => { console.error(e); fail++ }).finally(async () => {
  await bersihkan().catch(() => {})
  await sql.end(); await db.close?.()
  process.exit(fail ? 1 : 0)
})
