/**
 * Verifikasi R5H41: Subbagbinfung — Dokumen Hukum (migrasi 084). EXPRESS SAJA:
 *
 *   CLI="--env-file .env -f infra/compose.dev.yaml -f infra/compose.express.yaml -f infra/compose.harness.yaml --profile harness"
 *   docker compose $CLI run --rm --build --entrypoint node -e SDL_HARNESS_API_BASE=http://api-express:8080 harness verify/r5h41-binfung-dokumen-hukum.js
 *
 * Hak & capabilities · buat/validasi (judul, tentang, materi pokok multi-baris) · daftar (cari, escape, paginasi, dihapus)
 * · ubah parsial + riwayat lama → baru · lampiran PDF/DOCX berversi (byte-identik, batas sebelum body, tipe dari isi) ·
 * hapus berkas/dokumen (soft, tetap terunduh, mutasi 409) · IDOR · balapan hapus ‖ unggah versi · audit daftar putih ·
 * regresi Perkasatfung sesudah pemindahan tipeBerkasDariIsi.
 *
 * R5H43: kode yang sama menguji menu Perpol lewat verify/r5h43-binfung-perpol.js (SDL_VERIFY_PERATURAN=perpol): cetakan
 * peraturan.js dipakai dua menu, jadi pemeriksaannya juga satu.
 *
 * MENULIS KE DATABASE (dokumen berjudul berawalan UJI-R5H41-, dihapus di awal dan di akhir beserta berkas, versi,
 * riwayat, dan auditnya). Hanya untuk database pengembangan.
 */
import { crc32 } from 'node:zlib'

import pg from 'pg'

import { HttpClient } from '../harness/client.js'
import { loadConfig } from '../harness/config.js'
import { HarnessDb } from '../harness/db.js'

const config = loadConfig()
const db = new HarnessDb(config.databaseUrl)
const sql = new pg.Pool({ connectionString: config.databaseUrl, max: 2, options: '-c timezone=UTC' })
let fail = 0
const log = (...p) => console.log(...p)
const check = (label, ok, detail = '') => { if (!ok) fail++; log(`${ok ? '  OK    ' : '  GAGAL '} ${label}${detail ? ` — ${detail}` : ''}`) }
const MENU = {
  dokumen_hukum: { kode: 'R5H41', B: '/api/v1/subbagbinfung/dokumen-hukum', T: 'sdl_binfung_dokumen_hukum', label: 'Dokumen hukum' },
  perpol: { kode: 'R5H43', B: '/api/v1/subbagbinfung/perpol', T: 'sdl_binfung_perpol', label: 'Perpol' },
}
const JENIS = process.env.SDL_VERIFY_PERATURAN ?? 'dokumen_hukum'
if (!Object.hasOwn(MENU, JENIS)) throw new Error(`SDL_VERIFY_PERATURAN tidak dikenal: ${JENIS}`)
const { kode: KODE, B, T, label: LABEL } = MENU[JENIS]
const SUBJ = `subbagbinfung.${JENIS}`
const PREFIX = `UJI-${KODE}-`
const pdf = (tag) => Buffer.from('%PDF-1.4\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n' +
  `3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>> endobj\n% ${tag}\ntrailer <</Root 1 0 R>>\n%%EOF\n`, 'latin1')

/** Zip tanpa kompresi (cukup untuk pemeriksa isi DOCX server). */
function zip(files) {
  const lokal = []; const pusat = []; let off = 0
  for (const { name, text } of files) {
    const data = Buffer.from(text, 'utf8'); const nm = Buffer.from(name); const crc = crc32(data)
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt32LE(crc, 14)
    h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nm.length, 26)
    lokal.push(h, nm, data)
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6)
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(off, 42)
    pusat.push(c, nm)
    off += 30 + nm.length + data.length
  }
  const cd = Buffer.concat(pusat)
  const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10)
  e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16)
  return Buffer.concat([...lokal, cd, e])
}
const CT = '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'
const docx = (tag, ...lain) => zip([{ name: '[Content_Types].xml', text: CT }, { name: 'word/document.xml', text: `<x>${tag}</x>` },
  ...lain.map((name) => ({ name, text: 'x' }))])
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32, 1)])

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
const unggah = (a, path, bytes, { filename = 'peraturan.pdf', catatan, lain } = {}) => call(a, 'POST', path, undefined, {
  multipart: [
    { name: 'file', filename, contentType: 'application/octet-stream', bytes },
    ...(catatan !== undefined ? [{ name: 'catatan', value: catatan }] : []),
    ...(lain ? [{ name: lain, value: 'x' }] : []),
  ],
})
const short = (r) => `HTTP ${r.status} ${r.text.slice(0, 180)}`

async function bersihkan() {
  const ids = (await sql.query(`SELECT id::text FROM ${T} WHERE judul LIKE '${PREFIX}%'`)).rows.map((r) => r.id)
  const lamp = `SELECT id FROM ${T}_lampiran WHERE dokumen_id = ANY($1::uuid[])`
  // FK RESTRICT (084, 087): butir rujukan Perkasatfung yang menunjuk dokumen uji → riwayat → versi → lampiran → dokumen.
  await sql.query(`DELETE FROM sdl_binfung_perkasatfung_rujukan WHERE ${JENIS}_id = ANY($1::uuid[])`, [ids])
  await sql.query(`DELETE FROM ${T}_riwayat WHERE dokumen_id = ANY($1::uuid[])`, [ids])
  await sql.query(`DELETE FROM ${T}_lampiran_versi WHERE lampiran_id IN (${lamp})`, [ids])
  await sql.query(`DELETE FROM ${T}_lampiran WHERE dokumen_id = ANY($1::uuid[])`, [ids])
  await sql.query(`DELETE FROM ${T} WHERE id = ANY($1::uuid[])`, [ids])
  await sql.query(`DELETE FROM sdl_audit_events WHERE subject_type='${SUBJ}' AND subject_id = ANY($1::text[])`, [ids])
  // Regresi Perkasatfung (bagian 10).
  const ps = (await sql.query(`SELECT id::text FROM sdl_binfung_perkasatfung WHERE tentang LIKE '${PREFIX}%'`)).rows.map((r) => r.id)
  const tahap = 'SELECT id FROM sdl_binfung_perkasatfung_tahap WHERE perkasatfung_id = ANY($1::uuid[])'
  const plamp = `SELECT id FROM sdl_binfung_perkasatfung_lampiran WHERE tahap_id IN (${tahap})`
  await sql.query('DELETE FROM sdl_binfung_perkasatfung_riwayat WHERE perkasatfung_id = ANY($1::uuid[])', [ps])
  await sql.query(`DELETE FROM sdl_binfung_perkasatfung_lampiran_versi WHERE lampiran_id IN (${plamp})`, [ps])
  await sql.query(`DELETE FROM sdl_binfung_perkasatfung_lampiran WHERE id IN (${plamp})`, [ps])
  await sql.query('DELETE FROM sdl_binfung_perkasatfung_tahap WHERE perkasatfung_id = ANY($1::uuid[])', [ps])
  await sql.query('DELETE FROM sdl_binfung_perkasatfung_rujukan WHERE perkasatfung_id = ANY($1::uuid[])', [ps])
  await sql.query('DELETE FROM sdl_binfung_perkasatfung WHERE id = ANY($1::uuid[])', [ps])
  await sql.query("DELETE FROM sdl_audit_events WHERE subject_type='subbagbinfung.perkasatfung' AND subject_id = ANY($1::text[])", [ps])
}

async function main() {
  await db.ping()
  log(`\nBackend: ${config.apiBase}`)
  const nama = ['op-subbagbinfung', 'staf-subbagbinfung', 'kasubbagbinfung', 'kabagrenmin', 'kasubbagsumda']
  const mcp = (await sql.query('SELECT username FROM sdl_users WHERE username = ANY($1) AND must_change_password', [nama])).rows
  if (mcp.length) throw new Error(`Masih must_change_password: ${mcp.map((r) => r.username).join(', ')}`)
  const [op, staf, ka, kabag, sumda] = await Promise.all(nama.map(actorFor))
  const sa = await actorFor('superadmin')
  await bersihkan()

  const buat = (a, o = {}) => call(a, 'POST', B, { judul: `${PREFIX}Undang-Undang Nomor 2 Tahun 2002`, tentang: 'Kepolisian Negara Republik Indonesia', ...o })
  const detail = async (id, q = '') => (await call(kabag, 'GET', `${B}/${id}${q}`)).body
  const auditN = async (id) => (await sql.query(`SELECT count(*)::int AS n FROM sdl_audit_events WHERE subject_type='${SUBJ}' AND subject_id=$1`, [id])).rows[0].n

  log('\n1. Hak & capabilities')
  const cap = async (a) => (await call(a, 'GET', `${B}/capabilities`)).body
  const [cOp, cStaf, cKa, cKab, cSumda] = await Promise.all([op, staf, ka, kabag, sumda].map(cap))
  check('op: read + manage', cOp?.canRead && cOp.canManage, JSON.stringify(cOp))
  check('staf: read + manage', cStaf?.canRead && cStaf.canManage)
  check('kasubbagbinfung: read + manage', cKa?.canRead && cKa.canManage)
  check('kabagrenmin: read saja', cKab?.canRead && !cKab.canManage)
  check('kasubbagsumda (unit lain): tanpa hak', cSumda && !cSumda.canRead && !cSumda.canManage)
  check('batas K3/K4 di capabilities', cOp.maksLampiran === 10 && cOp.maksLampiranTotal === 30 && cOp.maksVersi === 20 &&
    cOp.maksUkuran === 10 * 1024 * 1024 && cOp.tipe.join(',') === 'pdf,docx' && cOp.maksJudul === 300 && cOp.maksTentang === 500 && cOp.maksMateri === 20000)
  check('superadmin capabilities/daftar → 403', (await call(sa, 'GET', `${B}/capabilities`)).status === 403 && (await call(sa, 'GET', B)).status === 403)
  check('kasubbagsumda daftar → 403', (await call(sumda, 'GET', B)).status === 403)
  check('kabag buat → 403', (await buat(kabag)).status === 403)
  check('superadmin buat → 403', (await buat(sa)).status === 403)
  check('kasubbagsumda buat → 403', (await buat(sumda)).status === 403)

  log('\n2. Buat & validasi')
  const MATERI = 'Pasal 1: ketentuan umum\nPasal 2: fungsi kepolisian\n\n  Pasal 13: tugas pokok — memelihara kamtibmas'
  const r1 = await buat(op, { materiPokok: MATERI })
  check('op buat → 201', r1.status === 201, short(r1))
  let d1 = r1.body.item
  check('version 1, tidak dihapus, tanpa lampiran', d1.version === 1 && d1.dihapus === false && d1.jumlahLampiran === 0)
  check('materi pokok multi-baris tersimpan apa adanya', d1.materiPokok === MATERI, JSON.stringify(d1.materiPokok))
  const tanpaMateri = await buat(staf, { judul: `${PREFIX}Perpol 7 2023` })
  check('staf buat tanpa materi pokok → 201, materi kosong', tanpaMateri.status === 201 && tanpaMateri.body.item.materiPokok === '')
  const panjang = 'ꦲ'.repeat(19999) + 'a' // 20.000 karakter, sebagian 3-byte UTF-8 (±60 KB)
  const rP = await buat(op, { judul: `${PREFIX}Materi panjang`, materiPokok: panjang })
  check('materi 20.000 karakter (3-byte) diterima', rP.status === 201 && rP.body.item.materiPokok === panjang, short(rP))
  for (const [lbl, o] of [
    ['judul kosong', { judul: '' }], ['judul 2 huruf', { judul: 'ab' }], ['judul > 300', { judul: `${PREFIX}${'j'.repeat(300)}` }],
    ['tentang kosong', { tentang: '' }], ['tentang > 500', { tentang: 't'.repeat(501) }], ['tentang absen', { tentang: undefined }],
    ['judul absen', { judul: undefined }],
    ['materi 20.001', { materiPokok: `${panjang}b` }], ['materi bukan teks', { materiPokok: 5 }],
    ['karakter kendali', { judul: `${PREFIX}a\u0007b` }], ['RTL override', { tentang: 'abc\u202Edef' }],
    ['field asing', { nomor: '2/2002' }], ['__proto__', JSON.parse('{"__proto__":{"x":1}}')],
  ]) {
    // JSON.parse membuat `__proto__` sebagai properti sendiri, jadi ikut terkirim oleh JSON.stringify; undefined = kunci absen.
    const r = await call(op, 'POST', B, Object.fromEntries(Object.entries({ judul: `${PREFIX}Uji validasi`, tentang: 'Uji', ...o }).filter(([, v]) => v !== undefined)))
    check(`${lbl} → 400`, r.status === 400, short(r))
  }

  log('\n3. Daftar')
  await buat(op, { judul: `${PREFIX}Peraturan 100% Persen_garis`, tentang: 'Uji escape' })
  const daftar = async (qs) => (await call(kabag, 'GET', `${B}?${qs}`)).body
  const cari = async (q) => (await daftar(`q=${encodeURIComponent(q)}&size=100`)).items.filter((x) => x.judul.startsWith(PREFIX))
  check('cari judul', (await cari('Undang-Undang Nomor 2')).some((x) => x.id === d1.id))
  check('cari tentang', (await cari('Kepolisian Negara')).some((x) => x.id === d1.id))
  check('cari materi pokok', (await cari('fungsi kepolisian')).some((x) => x.id === d1.id))
  check('daftar tanpa materiPokok', !Object.hasOwn((await daftar('size=10')).items[0] ?? {}, 'materiPokok'))
  check('% ter-escape', (await cari('100%')).length === 1 && (await cari('%')).length === 1)
  check('_ ter-escape', (await cari('Persen_garis')).length === 1 && (await cari('_')).length === 1)
  const urut = (await daftar('size=100')).items.filter((x) => x.judul.startsWith(PREFIX)).map((x) => x.updatedAt)
  check('urut terakhir diubah', urut.every((t, i) => i === 0 || urut[i - 1] >= t))
  const h1 = await daftar('size=10&page=1')
  check('paginasi: total, page, size', typeof h1.total === 'number' && h1.page === 1 && h1.size === 10 && h1.items.length <= 10)
  for (const qs of ['size=7', 'page=0', 'dihapus=2', 'x=1', `q=${'q'.repeat(101)}`]) check(`query daftar ${qs.slice(0, 20)} → 400`, (await call(op, 'GET', `${B}?${qs}`)).status === 400)

  log('\n4. Ubah & riwayat')
  const p1 = await call(staf, 'PATCH', `${B}/${d1.id}`, { tentang: 'Kepolisian Negara Republik Indonesia (diubah)', materiPokok: null, version: 1 })
  check('PATCH parsial → 200, version 2, materi dikosongkan', p1.status === 200 && p1.body.item.version === 2 && p1.body.item.materiPokok === '' &&
    p1.body.item.judul === d1.judul, short(p1))
  check('version usang → 409 version_conflict', (await call(op, 'PATCH', `${B}/${d1.id}`, { judul: `${PREFIX}x`, version: 1 })).body?.error === 'version_conflict')
  const rw0 = (await call(op, 'GET', `${B}/${d1.id}/riwayat?size=100`)).body
  const p2 = await call(op, 'PATCH', `${B}/${d1.id}`, { tentang: 'Kepolisian Negara Republik Indonesia (diubah)', version: 2 })
  check('PATCH tanpa perubahan → 200, version tetap, tanpa riwayat', p2.status === 200 && p2.body.item.version === 2 &&
    (await call(op, 'GET', `${B}/${d1.id}/riwayat?size=100`)).body.total === rw0.total)
  check('field asing PATCH → 400', (await call(op, 'PATCH', `${B}/${d1.id}`, { nomor: 'x', version: 2 })).status === 400)
  check('kabag PATCH → 403', (await call(kabag, 'PATCH', `${B}/${d1.id}`, { judul: `${PREFIX}x`, version: 2 })).status === 403)
  const ubah = rw0.items.find((h) => h.peristiwa === 'ubah')
  check('riwayat ubah: lama → baru (materi utuh, R6)', ubah?.detail.tentang?.lama === 'Kepolisian Negara Republik Indonesia' &&
    ubah.detail.materiPokok?.lama === MATERI && ubah.detail.materiPokok?.baru === null, JSON.stringify(ubah?.detail).slice(0, 200))
  check('riwayat terbaru dulu: ubah lalu buat', rw0.items.map((h) => h.peristiwa).join(',') === 'ubah,buat')
  // Review R5H43 M5: teks riwayat memakai label menu (P6).
  check(`riwayat buat: "${LABEL} ditambahkan"`, rw0.items.find((h) => h.peristiwa === 'buat')?.ringkasan === `${LABEL} ditambahkan`)

  log('\n5. Berkas')
  const LP = `${B}/${d1.id}/lampiran`
  const u1 = await unggah(op, LP, pdf('v1'), { catatan: 'Salinan resmi' })
  check('unggah PDF → 201 v1', u1.status === 201 && u1.body.versi === 1 && u1.body.tipe === 'pdf', short(u1))
  const lId = u1.body.id
  const u2 = await unggah(op, LP, docx('naskah'), { filename: 'naskah akademik.docx' })
  check('unggah DOCX → 201 tipe docx', u2.status === 201 && u2.body.tipe === 'docx', short(u2))
  check('unduh PDF byte-identik', (await call(kabag, 'GET', `${LP}/${lId}/versi/1/berkas`)).bytes.equals(pdf('v1')))
  const und = await call(kabag, 'GET', `${LP}/${u2.body.id}/versi/terbaru/berkas`)
  check('unduh DOCX byte-identik + header aman', und.bytes.equals(docx('naskah')) && und.headers.get('content-type') === 'application/octet-stream' &&
    /attachment/.test(und.headers.get('content-disposition')) && und.headers.get('x-content-type-options') === 'nosniff')
  for (const n of [2, 3, 4]) check(`ganti → v${n}`, (await unggah(staf, `${LP}/${lId}/versi`, pdf(`v${n}`), { catatan: `Revisi ${n}` })).body?.versi === n)
  for (const [n, tag] of [[1, 'v1'], [2, 'v2'], [3, 'v3'], [4, 'v4'], ['terbaru', 'v4']]) {
    check(`versi ${n} tetap terunduh identik`, (await call(kabag, 'GET', `${LP}/${lId}/versi/${n}/berkas`)).bytes.equals(pdf(tag)))
  }
  const vs = (await call(kabag, 'GET', `${LP}/${lId}/versi`)).body.items
  check('daftar versi 4..1 + catatan', vs.map((v) => v.versi).join(',') === '4,3,2,1' && vs[1].catatan === 'Revisi 3' && vs[3].catatan === 'Salinan resmi')
  let dd = await detail(d1.id)
  check('detail: 2 berkas, versi terbaru + jumlah versi', dd.lampiran.length === 2 && dd.lampiran[0].versiTerbaru.versi === 4 && dd.lampiran[0].jumlahVersi === 4)
  check('detail tanpa isi/storage_key/sha256', !/storage_key|storageKey|"body"/.test(JSON.stringify(dd)) && !Object.hasOwn(dd.lampiran[0].versiTerbaru, 'sha256'))
  check('R3: mutasi berkas menaikkan version dokumen', dd.item.version === 2 + 1 + 1 + 3)
  for (const [lbl, bytes, fn] of [
    ['JPG', JPG, 'foto.jpg'], ['JPG berekstensi .pdf', JPG, 'foto.pdf'], ['PDF palsu', Buffer.from('halo dunia'), 'a.pdf'],
    ['DOCX bermakro', docx('m', 'word/vbaProject.bin'), 'makro.docx'], ['.pdf.exe', pdf('x'), 'a.pdf.exe'], ['.docm', docx('m'), 'a.docm'],
    ['PDF berekstensi .docx', pdf('x'), 'a.docx'],
  ]) check(`${lbl} → 400`, (await unggah(op, LP, bytes, { filename: fn })).status === 400)
  check('field multipart asing → 400', (await unggah(op, LP, pdf('x'), { lain: 'judul' })).status === 400)
  check('catatan > 500 → 400', (await unggah(op, LP, pdf('x'), { catatan: 'c'.repeat(501) })).status === 400)
  check('> 10 MB → 413', (await unggah(op, LP, Buffer.alloc(11 * 1024 * 1024, 0x41))).status === 413)
  check('kabag unggah → 403', (await unggah(kabag, LP, pdf('x'))).status === 403)
  // Batas aktif 10 (K4): d1 sudah punya 2.
  for (let i = 0; i < 8; i++) await unggah(op, LP, pdf(`a${i}`))
  const besar = await unggah(op, LP, Buffer.alloc(11 * 1024 * 1024, 0x41))
  check('berkas aktif ke-11 (11 MB) → 409 batas_lampiran sebelum body', besar.status === 409 && besar.body?.error === 'batas_lampiran', short(besar))
  // Batas total 30 (termasuk dihapus): dokumen terpisah.
  const dT = (await buat(op, { judul: `${PREFIX}Batas total` })).body.item
  await sql.query(`INSERT INTO ${T}_lampiran(dokumen_id,created_by,dihapus_at,dihapus_by)
    SELECT $1::uuid,$2,now(),$2 FROM generate_series(1,30)`, [dT.id, op.id])
  check('berkas ke-31 (termasuk dihapus) → 409 batas_lampiran', (await unggah(op, `${B}/${dT.id}/lampiran`, pdf('x'))).body?.error === 'batas_lampiran')
  // Batas versi 20.
  await sql.query(`INSERT INTO ${T}_lampiran_versi(lampiran_id,versi,filename,tipe,size_bytes,sha256,body,uploaded_by)
    SELECT $1::uuid, g, 'isi.pdf', 'pdf', 1, repeat('0',64), decode('53444c3100','hex'), $2 FROM generate_series(5,20) g`, [lId, op.id])
  const v21 = await unggah(op, `${LP}/${lId}/versi`, Buffer.alloc(11 * 1024 * 1024, 0x41))
  check('versi ke-21 (11 MB) → 409 batas_versi sebelum body', v21.body?.error === 'batas_versi', short(v21))

  log('\n6. Hapus berkas & dokumen')
  const lHapus = u2.body.id
  check('kabag hapus berkas → 403', (await call(kabag, 'POST', `${LP}/${lHapus}/hapus`, {})).status === 403)
  check('hapus berkas → 200', (await call(op, 'POST', `${LP}/${lHapus}/hapus`, { alasan: 'Salah unggah' })).status === 200)
  dd = await detail(d1.id)
  check('berkas dihapus tersembunyi', !dd.lampiran.some((l) => l.id === lHapus))
  const ddH = await detail(d1.id, '?dihapus=1')
  check('dihapus=1 menampilkan berkas + alasan', ddH.lampiran.some((l) => l.id === lHapus && l.dihapus && l.dihapusAlasan === 'Salah unggah' && l.dihapusByName))
  check('berkas dihapus tetap terunduh', (await call(kabag, 'GET', `${LP}/${lHapus}/versi/1/berkas`)).bytes.equals(docx('naskah')))
  check('hapus berkas dua kali → 409 sudah_dihapus', (await call(op, 'POST', `${LP}/${lHapus}/hapus`, {})).body?.error === 'sudah_dihapus')
  check('versi ke berkas dihapus → 409 sudah_dihapus', (await unggah(op, `${LP}/${lHapus}/versi`, docx('y'), { filename: 'y.docx' })).body?.error === 'sudah_dihapus')
  check('setelah hapus, berkas aktif ke-10 diterima lagi', (await unggah(op, LP, pdf('ganti-slot'))).status === 201)
  check('jumlahLampiran hanya yang aktif', (await detail(d1.id)).item.jumlahLampiran === 10)

  const d2 = (await buat(op, { judul: `${PREFIX}Akan dihapus` })).body.item
  const l2 = (await unggah(op, `${B}/${d2.id}/lampiran`, pdf('d2'))).body
  const v2 = (await detail(d2.id)).item.version
  check('kabag hapus dokumen → 403', (await call(kabag, 'POST', `${B}/${d2.id}/hapus`, { version: v2 })).status === 403)
  check('hapus dokumen version usang → 409', (await call(op, 'POST', `${B}/${d2.id}/hapus`, { version: v2 - 1 })).body?.error === 'version_conflict')
  check('hapus dokumen → 200', (await call(op, 'POST', `${B}/${d2.id}/hapus`, { alasan: 'Duplikat', version: v2 })).status === 200)
  check('dokumen dihapus hilang dari daftar', !(await daftar('size=100')).items.some((x) => x.id === d2.id))
  const dH = (await daftar('size=100&dihapus=1')).items.find((x) => x.id === d2.id)
  check('dihapus=1: dokumen muncul + alasan + oleh', dH?.dihapus && dH.dihapusAlasan === 'Duplikat' && dH.dihapusByName)
  check('R8: detail dokumen dihapus → 200 dihapus:true', (await detail(d2.id)).item.dihapus === true)
  check(`riwayat hapus: "${LABEL} dihapus"`, (await call(op, 'GET', `${B}/${d2.id}/riwayat?size=100`)).body.items.find((h) => h.peristiwa === 'hapus')?.ringkasan === `${LABEL} dihapus`)
  check('berkas dokumen dihapus tetap terunduh', (await call(kabag, 'GET', `${B}/${d2.id}/lampiran/${l2.id}/versi/1/berkas`)).bytes.equals(pdf('d2')))
  const snap = async () => JSON.stringify((await sql.query(`SELECT
    (SELECT row_to_json(d) FROM ${T} d WHERE id=$1) AS d,
    (SELECT json_agg(l ORDER BY l.id) FROM ${T}_lampiran l WHERE dokumen_id=$1) AS l,
    (SELECT count(*) FROM ${T}_lampiran_versi v JOIN ${T}_lampiran l ON l.id=v.lampiran_id WHERE l.dokumen_id=$1) AS v,
    (SELECT count(*) FROM ${T}_riwayat WHERE dokumen_id=$1) AS r`, [d2.id])).rows[0])
  const s0 = await snap()
  const v2b = (await detail(d2.id)).item.version
  for (const [lbl, r] of [
    ['PATCH', await call(op, 'PATCH', `${B}/${d2.id}`, { judul: `${PREFIX}ubah`, version: v2b })],
    ['hapus ulang', await call(op, 'POST', `${B}/${d2.id}/hapus`, { version: v2b })],
    ['berkas baru', await unggah(op, `${B}/${d2.id}/lampiran`, pdf('z'))],
    ['versi baru', await unggah(op, `${B}/${d2.id}/lampiran/${l2.id}/versi`, pdf('z'))],
    ['hapus berkas', await call(op, 'POST', `${B}/${d2.id}/lampiran/${l2.id}/hapus`, {})],
  ]) check(`dokumen dihapus: ${lbl} → 409 sudah_dihapus`, r.status === 409 && r.body?.error === 'sudah_dihapus', short(r))
  check('baris DB tidak berubah', (await snap()) === s0)

  log('\n7. IDOR')
  const d3 = (await buat(op, { judul: `${PREFIX}Dokumen lain` })).body.item
  const l3 = (await unggah(op, `${B}/${d3.id}/lampiran`, pdf('d3'))).body
  for (const [lbl, r] of [
    ['daftar versi lewat dokumen lain', await call(kabag, 'GET', `${B}/${d3.id}/lampiran/${lId}/versi`)],
    ['unduh lewat dokumen lain', await call(kabag, 'GET', `${B}/${d3.id}/lampiran/${lId}/versi/1/berkas`)],
    ['unduh terbaru lewat dokumen lain', await call(kabag, 'GET', `${LP}/${l3.id}/versi/terbaru/berkas`)],
    ['versi baru lewat dokumen lain', await unggah(op, `${B}/${d3.id}/lampiran/${lId}/versi`, pdf('i'))],
    ['hapus berkas lewat dokumen lain', await call(op, 'POST', `${B}/${d3.id}/lampiran/${lId}/hapus`, {})],
    ['versi 21', await call(kabag, 'GET', `${LP}/${lId}/versi/21/berkas`)],
    ['versi 0', await call(kabag, 'GET', `${LP}/${lId}/versi/0/berkas`)],
    ['id bukan UUID', await call(kabag, 'GET', `${B}/bukan-uuid`)],
    ['dokumen tidak ada', await call(kabag, 'GET', `${B}/00000000-0000-4000-8000-000000000000`)],
  ]) check(`${lbl} → 404`, r.status === 404, short(r))

  log('\n8. Balapan hapus dokumen ‖ unggah versi')
  for (let i = 0; i < 20; i++) {
    const d = (await buat(op, { judul: `${PREFIX}Balapan ${i}` })).body.item
    const l = (await unggah(op, `${B}/${d.id}/lampiran`, pdf(`r${i}`))).body
    const v = (await detail(d.id)).item.version
    await Promise.all([
      call(ka, 'POST', `${B}/${d.id}/hapus`, { version: v }),
      unggah(staf, `${B}/${d.id}/lampiran/${l.id}/versi`, pdf(`r${i}b`)),
      unggah(op, `${B}/${d.id}/lampiran`, pdf(`r${i}c`)),
    ])
  }
  const inv = (await sql.query(`SELECT count(*)::int AS n FROM ${T} d
     WHERE d.dihapus_at IS NOT NULL AND d.judul LIKE '${PREFIX}Balapan%' AND EXISTS(
       SELECT 1 FROM ${T}_lampiran_versi v JOIN ${T}_lampiran l ON l.id=v.lampiran_id
        WHERE l.dokumen_id=d.id AND v.uploaded_at > d.dihapus_at)`)).rows[0].n
  check('tidak ada versi berkas sesudah dokumen dihapus (invarian SQL)', inv === 0, `${inv}`)

  log('\n9. Audit')
  const meta = (await sql.query(`SELECT event_key, metadata FROM sdl_audit_events WHERE subject_type='${SUBJ}' AND subject_id=$1`, [d1.id])).rows
  check('audit: hanya kunci daftar putih', meta.every((r) => Object.keys(r.metadata).every((k) => ['versi', 'version', 'tipe'].includes(k))))
  check('audit: tanpa teks bebas', !new RegExp(`${PREFIX}|Kepolisian|Salinan resmi|Salah unggah|Pasal`).test(JSON.stringify(meta)))
  check('audit: unduhan tercatat', meta.some((r) => r.event_key === `${SUBJ}.berkas.download`))
  const a0 = await auditN(d1.id)
  await call(op, 'PATCH', `${B}/${d1.id}`, { judul: `${PREFIX}x`, version: 1 })
  await unggah(op, LP, JPG, { filename: 'x.jpg' })
  check('respons 4xx tidak menulis audit', (await auditN(d1.id)) === a0)

  log('\n10. Regresi Perkasatfung (tipeBerkasDariIsi dipindah)')
  const PS = '/api/v1/subbagbinfung/perkasatfung'
  const ps = (await call(op, 'POST', PS, { tentang: `${PREFIX}Regresi Perkasatfung` })).body?.item
  const tn = (await call(op, 'POST', `${PS}/${ps.id}/tahapan`, { jenis: 'naskah', nama: 'Naskah awal', tanggal: '2026-03-01' })).body?.item
  const PL = `${PS}/${ps.id}/tahapan/${tn.id}/lampiran`
  check('Perkasatfung: naskah PDF → 201', (await unggah(op, PL, pdf('ps'))).status === 201)
  check('Perkasatfung: naskah DOCX → 201', (await unggah(op, PL, docx('ps'), { filename: 'naskah.docx' })).body?.tipe === 'docx')
  check('Perkasatfung: DOCX bermakro → 400', (await unggah(op, PL, docx('m', 'word/vbaProject.bin'), { filename: 'm.docx' })).status === 400)
  check('Perkasatfung: PDF palsu → 400', (await unggah(op, PL, Buffer.from('bukan pdf'), { filename: 'x.pdf' })).status === 400)

  await bersihkan()
  log(fail ? `\nGAGAL: ${fail} pemeriksaan.` : `\nLULUS: semua pemeriksaan ${KODE}.`)
}

main().catch(async (e) => { console.error(e); fail++ }).finally(async () => {
  await bersihkan().catch(() => {})
  await sql.end(); await db.close?.()
  process.exit(fail ? 1 : 0)
})
