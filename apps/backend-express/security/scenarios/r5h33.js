import { crc32, deflateRawSync } from 'node:zlib'

import { buildXlsx } from '../../src/http/xlsx.js'
import { contains, equal, status } from '../assert.js'

/**
 * R5H33 — Master Personel versi notulen + impor Excel (migrasi 075). EXPRESS SAJA: `x13_`, setelah x12.
 *
 * Yang dibuktikan: guard (anonim 401, Superadmin 403) · matriks hak impor = create DAN update (K1), dan 403 dijawab
 * SEBELUM body dibaca (berkas di atas batas dari akun tanpa hak tetap 403, bukan 413) · opsi master: baca R, kelola U
 * (K27) · CSRF multipart · masukan berbahaya: bukan zip, zip bom (inflate dibatasi), entity XML tidak diekspansi,
 * titik kode tidak sah, relasi sheet keluar folder → 400; formula di sel disimpan sebagai teks dan dinetralkan saat
 * ekspor · NRP ganda di berkas tidak disimpan · data pribadi tidak muncul di daftar · pencabutan grant.
 */
const PER = '/api/v1/subbagsumda/personel'
const IMPOR = `${PER}/impor`
const JUDUL = ['NAMA', 'PANGKAT', 'NRP', 'JABATAN', 'BAGIAN', 'AGAMA', 'STATUS']

const berkas = (rows) => buildXlsx([{ name: 'DATA KGB DAN SL', rows: [JUDUL.map((v) => ({ v, bold: true })), ...rows] }])

/** Zip mentah; entri ber-`deflate: true` dimampatkan (zip bom). */
function zip(files) {
  const lokal = []; const pusat = []; let off = 0
  // `usize` = ukuran asli yang DIAKUI header (bom yang berbohong); `flags` 0x1 = terenkripsi.
  for (const { name, text, deflate = false, raw, usize, flags = 0 } of files) {
    const plain = raw ?? Buffer.from(text, 'utf8')
    const data = deflate ? deflateRawSync(plain) : plain
    const nm = Buffer.from(name); const crc = crc32(plain); const aku = usize ?? plain.length
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(flags, 6); h.writeUInt16LE(deflate ? 8 : 0, 8); h.writeUInt32LE(crc, 14)
    h.writeUInt32LE(data.length, 18); h.writeUInt32LE(aku, 22); h.writeUInt16LE(nm.length, 26)
    lokal.push(h, nm, data)
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(flags, 8); c.writeUInt16LE(deflate ? 8 : 0, 10)
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(aku, 24); c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(off, 42)
    pusat.push(c, nm)
    off += 30 + nm.length + data.length
  }
  const cd = Buffer.concat(pusat)
  const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10)
  e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16)
  return Buffer.concat([...lokal, cd, e])
}
const wb = (target = 'worksheets/sheet1.xml') => [
  { name: 'xl/workbook.xml', text: '<workbook><sheets><sheet name="DATA KGB DAN SL" sheetId="1" r:id="rId1"/></sheets></workbook>' },
  { name: 'xl/_rels/workbook.xml.rels', text: `<Relationships><Relationship Id="rId1" Target="${target}"/></Relationships>` },
]
const sheetXml = (nama) => '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>NAMA</t></is></c><c r="B1" t="inlineStr"><is><t>PANGKAT</t></is></c><c r="C1" t="inlineStr"><is><t>NRP</t></is></c></row>' +
  `<row r="2"><c r="A2" t="inlineStr"><is><t>${nama}</t></is></c><c r="B2" t="inlineStr"><is><t>BRIPDA</t></is></c><c r="C2" t="inlineStr"><is><t>SEC-IMP-X1</t></is></c></row></sheetData></worksheet>`

export async function verifyR5H33SumdaPersonelImpor({ env }) {
  const R = 'subbagsumda.personel.read'
  const C = 'subbagsumda.personel.create'
  const U = 'subbagsumda.personel.update'
  // `penuh` juga memegang laporan.export untuk membuktikan penetralan formula di CSV.
  const roles = { br_r5h33_penuh: [R, C, U, 'subbagsumda.laporan.export'], br_r5h33_buat: [R, C], br_r5h33_ubah: [R, U], br_r5h33_baca: [R] }
  for (const [role, perms] of Object.entries(roles)) { await env.createRole(role, role); await env.grantPermissions(role, perms) }
  // Batas CAPTCHA 60/menit per IP lintas skenario (pola x6/x7).
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  const users = {}
  for (const [name, role] of [['penuh_r5h33', 'br_r5h33_penuh'], ['buat_r5h33', 'br_r5h33_buat'], ['ubah_r5h33', 'br_r5h33_ubah'], ['baca_r5h33', 'br_r5h33_baca']]) {
    users[name] = await env.createUser(name)
    await env.attachUnit(users[name].id, 'subbagsumda')
    await env.grant(users[name].id, role, 'subbagsumda', 'unit', { reason: 'Isolated R5H33 grant only' })
  }
  const luar = await env.createUser('luar_r5h33')
  await env.attachUnit(luar.id, 'subbagren')
  await env.grant(luar.id, 'br_r5h33_penuh', 'subbagren', 'unit', { reason: 'Isolated R5H33 grant only' })
  // Grant subbagsumda TANPA keanggotaan sdl_user_units (pola r5h27).
  const tanpaUnit = await env.createUser('tanpaunit_r5h33')
  await env.attachUnit(tanpaUnit.id, 'subbagren')
  await env.grant(tanpaUnit.id, 'br_r5h33_penuh', 'subbagsumda', 'unit', { reason: 'Isolated R5H33 grant only' })
  const anon = await env.newBrowser()
  const [penuh, buat, ubah, baca, sLuar, sTanpaUnit] = await Promise.all(
    ['penuh_r5h33', 'buat_r5h33', 'ubah_r5h33', 'baca_r5h33', 'luar_r5h33', 'tanpaunit_r5h33'].map((u) => env.newSession(u)))
  const sa = await env.loginSuperadmin()
  const json = (r) => JSON.parse(r.text)
  const pratinjau = (s, data, csrf = true) => s.upload(`${IMPOR}?mode=pratinjau`, { filename: 'data.xlsx', data, csrf })
  const sah = berkas([['Personel Impor Satu', 'BRIPDA', 'SEC-IMP-001', '', '', 'ISLAM', 'MENIKAH']])

  // ---- 1. Guard ----
  status(await anon.call('GET', `${IMPOR}/contoh`), 401, 'anonim GET contoh')
  status(await anon.call('GET', `${PER}/opsi`), 401, 'anonim GET opsi')
  status(await sa.call('GET', `${IMPOR}/contoh`), 403, 'Superadmin GET contoh')
  status(await sa.call('GET', `${PER}/opsi`), 403, 'Superadmin GET opsi')
  status(await sa.upload(`${IMPOR}?mode=pratinjau`, { filename: 'data.xlsx', data: sah }), 403, 'Superadmin pratinjau impor')
  status(await sa.call('POST', `${PER}/opsi/bagian`, { name: 'Bagian SA' }, true), 403, 'Superadmin tambah opsi')
  status(await pratinjau(sLuar, sah), 403, 'grant unit lain pratinjau impor')
  status(await pratinjau(sTanpaUnit, sah), 403, 'grant subbagsumda tanpa keanggotaan unit')
  status(await sTanpaUnit.call('GET', `${PER}/opsi`), 403, 'tanpa keanggotaan unit GET opsi')

  // ---- 2. Matriks (K1: create DAN update) ----
  for (const [s, label] of [[buat, 'create saja'], [ubah, 'update saja'], [baca, 'baca saja']]) {
    status(await pratinjau(s, sah), 403, `${label}: pratinjau impor`)
    status(await s.call('GET', `${IMPOR}/contoh`), 403, `${label}: unduh contoh`)
  }
  contains(await penuh.call('GET', `${PER}/capabilities`), '"canImport":true', 'penuh: canImport')
  contains(await buat.call('GET', `${PER}/capabilities`), '"canImport":false', 'create saja: canImport false')
  // 403 SEBELUM body dibaca: berkas di atas batas 5 MB dari akun tanpa hak tetap 403, bukan 413.
  status(await pratinjau(baca, Buffer.concat([sah, Buffer.alloc(6 << 20)])), 403, 'tanpa hak + berkas > batas → 403 (hak dicek sebelum body)')
  status(await pratinjau(penuh, Buffer.concat([sah, Buffer.alloc(6 << 20)])), 413, 'berhak + berkas > batas → 413')
  // Opsi master (K27): baca R, kelola U.
  status(await baca.call('GET', `${PER}/opsi`), 200, 'baca saja GET opsi')
  status(await baca.call('POST', `${PER}/opsi/bagian`, { name: 'Bagian Baca' }, true), 403, 'baca saja tambah opsi')
  status(await buat.call('POST', `${PER}/opsi/bagian`, { name: 'Bagian Buat' }, true), 403, 'create saja tambah opsi')
  status(await ubah.call('POST', `${PER}/opsi/bagian`, { name: 'Bagian Ubah' }, true), 201, 'update tambah opsi')
  status(await ubah.call('POST', `${PER}/opsi/bagian`, { name: 'Bagian Ubah 2' }, false), 403, 'tambah opsi tanpa CSRF')

  // ---- 3. CSRF multipart + alur sah ----
  status(await pratinjau(penuh, sah, false), 403, 'pratinjau tanpa CSRF')
  const p = await pratinjau(penuh, sah); status(p, 200, 'pratinjau sah')
  const pj = json(p)
  status(await penuh.upload(`${IMPOR}?mode=simpan&sidik=${pj.sidik}&harap=${pj.harap}`, { filename: 'data.xlsx', data: sah, csrf: false }), 403, 'simpan tanpa CSRF')
  status(await penuh.upload(`${IMPOR}?mode=simpan&sidik=${pj.sidik}&harap=${pj.harap}`, { filename: 'data.xlsx', data: sah }), 200, 'simpan sah')

  // ---- 4. Masukan berbahaya ----
  contains(await pratinjau(penuh, Buffer.from('bukan zip sama sekali')), 'bukan_xlsx', 'bukan zip → 400')
  const lembar = sheetXml('Uji Zip')
  const utuh = zip([...wb(), { name: 'xl/worksheets/sheet1.xml', text: lembar }])
  contains(await pratinjau(penuh, utuh.subarray(0, utuh.length - 40)), 'bukan_xlsx', 'zip terpotong → 400')
  contains(await pratinjau(penuh, zip([...wb(), { name: 'xl/worksheets/sheet1.xml', text: lembar, flags: 1 }])), 'bukan_xlsx', 'entri terenkripsi → 400')
  // Zip bom: 200 MB spasi → ~200 KB. Dua varian: header jujur (ditolak dari ukuran yang diakui) dan header BERBOHONG
  // (mengaku 100 byte; hanya `maxOutputLength` inflate yang menahannya).
  const isiBom = Buffer.alloc(200 << 20, 0x20)
  for (const [label, usize] of [['header jujur', undefined], ['header berbohong', 100]]) {
    const bom = zip([...wb(), { name: 'xl/worksheets/sheet1.xml', raw: isiBom, deflate: true, usize }])
    equal(bom.length < 1 << 20, true, `zip bom ${label} < 1 MB terkirim`)
    const t0 = Date.now()
    contains(await pratinjau(penuh, bom), 'bukan_xlsx', `zip bom ${label} (200 MB setelah inflate) → 400`)
    equal(Date.now() - t0 < 3000, true, `zip bom ${label} ditolak < 3 dtk (inflate dibatasi)`)
  }
  // Review R5H36 W1: tag tanpa penutup (4 MB, ~10 KB terkirim) dulu membuat regex kuadratik dan membekukan event loop.
  // Kini selesai < 3 dtk, dan permintaan lain (status sistem) tetap terlayani bersamaan.
  for (const [label, entri] of [
    ['<si> tanpa penutup', { name: 'xl/sharedStrings.xml', raw: Buffer.from('<sst>' + '<si>'.repeat(1 << 20)), deflate: true }],
    ['<c> tanpa penutup', { name: 'xl/worksheets/sheet1.xml', raw: Buffer.from('<worksheet><sheetData>' + '<c r="A1">'.repeat(1 << 20)), deflate: true }],
  ]) {
    const isi = zip([...wb(), ...(entri.name.includes('worksheets') ? [] : [{ name: 'xl/worksheets/sheet1.xml', text: sheetXml('Uji Pindai') }]), entri])
    equal(isi.length < 64 << 10, true, `XML jahat ${label} < 64 KB terkirim`)
    const t0 = Date.now()
    const [r, st] = await Promise.all([pratinjau(penuh, isi), anon.call('GET', '/api/v1/system/status')])
    equal(Date.now() - t0 < 3000, true, `XML jahat ${label} selesai < 3 dtk (pemindai linear)`)
    equal(r.status < 500, true, `XML jahat ${label} tidak membuat 5xx (HTTP ${r.status})`)
    status(st, 200, `status sistem tetap menjawab selama XML jahat ${label}`)
  }
  const entity = zip([
    { name: 'xl/workbook.xml', text: '<?xml version="1.0"?><!DOCTYPE w [<!ENTITY a "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA">]><workbook><sheets><sheet name="DATA KGB DAN SL" sheetId="1" r:id="rId1"/></sheets></workbook>' },
    wb()[1], { name: 'xl/worksheets/sheet1.xml', text: sheetXml('Uji &a;&a;&a; Entitas') },
  ])
  const pe = await pratinjau(penuh, entity)
  equal(/AAAAAAAAAAAAAAAAAAAA/.test(pe.text), false, 'entity XML kustom tidak diekspansi')
  contains(await pratinjau(penuh, zip([...wb(), { name: 'xl/worksheets/sheet1.xml', text: sheetXml('Uji &#x110000; Kode') }])), 'bukan_xlsx', 'titik kode di luar Unicode → 400')
  contains(await pratinjau(penuh, zip([...wb('../../../etc/passwd'), { name: 'xl/worksheets/sheet1.xml', text: sheetXml('Uji Traversal') }])), 'bukan_xlsx', 'relasi sheet keluar folder → 400')
  // NRP ganda tidak disimpan; formula disimpan sebagai teks (rumus tidak dievaluasi).
  const ganda = berkas([['Personel Ganda Satu', 'BRIPDA', 'SEC-IMP-002', '', '', '', ''], ['Personel Ganda Dua', 'BRIPDA', 'sec-imp-002', '', '', '', ''],
    ['=HYPERLINK("http://contoh.invalid","klik")', 'BRIPDA', 'SEC-IMP-003', '', '', '', '']])
  const pg = json(await pratinjau(penuh, ganda))
  equal(pg.galat.filter((g) => g.kode === 'nrp_ganda').length, 2, 'NRP ganda (beda huruf) → kedua baris galat')
  status(await penuh.upload(`${IMPOR}?mode=simpan&sidik=${pg.sidik}&harap=${pg.harap}`, { filename: 'data.xlsx', data: ganda }), 200, 'simpan baris sah saja')
  equal((await env.pool.query("SELECT count(*)::int AS n FROM sdl_sumda_personel WHERE lower(nrp)='sec-imp-002'")).rows[0].n, 0, 'NRP ganda tidak tersimpan')
  const f = (await env.pool.query("SELECT nama FROM sdl_sumda_personel WHERE nrp='SEC-IMP-003'")).rows[0]
  equal(f?.nama, '=HYPERLINK("http://contoh.invalid","klik")', 'formula tersimpan sebagai teks')
  const csv = await penuh.call('GET', '/api/v1/subbagsumda/laporan/ekspor/personel')
  status(csv, 200, 'ekspor personel')
  contains(csv, `"'=HYPERLINK(""http://contoh.invalid"",""klik"")"`, 'ekspor CSV menetralkan formula dengan awalan \'')
  // Data pribadi (K40) tidak muncul di daftar.
  const daftar = await baca.call('GET', `${PER}?size=100`)
  equal(/"agama"|"statusPernikahan"|"tanggalLahir"/.test(daftar.text), false, 'daftar tanpa data pribadi')

  // ---- 5. Pencabutan ----
  const id = users.penuh_r5h33.id
  await env.pool.query("UPDATE sdl_access_grants SET granted_at=now()-interval '2 hours', expires_at=now()-interval '1 minute' WHERE user_id=$1", [id])
  try { status(await pratinjau(penuh, sah), 403, 'grant kedaluwarsa') } finally { await env.pool.query('UPDATE sdl_access_grants SET expires_at=NULL WHERE user_id=$1', [id]) }
  await env.pool.query("UPDATE sdl_roles SET is_active=FALSE WHERE role_key='br_r5h33_penuh'")
  try { status(await pratinjau(penuh, sah), 403, 'role nonaktif') } finally { await env.pool.query("UPDATE sdl_roles SET is_active=TRUE WHERE role_key='br_r5h33_penuh'") }
  await env.pool.query('UPDATE sdl_users SET must_change_password=TRUE WHERE id=$1', [id])
  try { status(await penuh.call('GET', `${IMPOR}/contoh`), 403, 'must_change_password GET contoh') } finally { await env.pool.query('UPDATE sdl_users SET must_change_password=FALSE WHERE id=$1', [id]) }
  status(await pratinjau(penuh, sah), 200, 'akun pulih')
  await env.revokeGrants(id, 'br_r5h33_penuh')
  status(await pratinjau(penuh, sah), 403, 'grant dicabut')
}
