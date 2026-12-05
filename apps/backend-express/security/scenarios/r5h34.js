import { buildXlsx } from '../../src/http/xlsx.js'
import { contains, equal, status } from '../assert.js'
import { wb, zip } from '../xlsx-uji.js'

/**
 * R5H34 — Animo SIP (impor terpisah, ganti utuh) + Prediksi & Rekap UKP + DSP (migrasi 077). EXPRESS SAJA: `x14_`.
 *
 * Yang dibuktikan: guard (anonim 401, Superadmin 403 termasuk GET) · matriks: baca R; impor/contoh/DSP = create DAN
 * update; ekspor = laporan.export DAN personel.read · 403 SEBELUM body dibaca (multipart dan PUT DSP) · CSRF/Origin ·
 * berkas berbahaya (sheet ANIMO SIP) → 400/413 cepat · formula disimpan sebagai teks dan dinetralkan saat ekspor ·
 * tanpa kolom pribadi · ganti utuh tidak bisa dipicu tanpa hak (jumlah baris tetap) · pencabutan/kedaluwarsa/role
 * nonaktif/must_change_password/grant unit lain/tanpa keanggotaan.
 */
const ANIMO = '/api/v1/subbagsumda/animo'
const IMPOR = `${ANIMO}/impor`
const UKP = '/api/v1/subbagsumda/ukp'
const EKSPOR = '/api/v1/subbagsumda/laporan/ekspor'
const JUDUL = ['NO', 'NAMA', 'PANGKAT', 'NRP', 'JABATAN', 'TMT PANGKAT', 'DIKUM AKHIR', 'DIKUM']
const berkas = (rows) => buildXlsx([{ name: 'ANIMO SIP', rows: [JUDUL.map((v) => ({ v, bold: true })), ...rows] }])
const sheetXml = (nama) => '<worksheet><sheetData><row r="1">' +
  ['NAMA', 'PANGKAT', 'NRP', 'TMT PANGKAT', 'DIKUM AKHIR'].map((j, i) => `<c r="${'ABCDE'[i]}1" t="inlineStr"><is><t>${j}</t></is></c>`).join('') + '</row>' +
  `<row r="2"><c r="A2" t="inlineStr"><is><t>${nama}</t></is></c><c r="B2" t="inlineStr"><is><t>BRIGPOL</t></is></c>` +
  '<c r="C2" t="inlineStr"><is><t>SEC-ANM-X1</t></is></c><c r="D2"><v>44562</v></c><c r="E2" t="inlineStr"><is><t>SMA</t></is></c></row></sheetData></worksheet>'
const wbAnimo = (target) => wb(target, 'ANIMO SIP')

export async function verifyR5H34SumdaAnimoUkp({ env }) {
  const R = 'subbagsumda.personel.read'
  const C = 'subbagsumda.personel.create'
  const U = 'subbagsumda.personel.update'
  const E = 'subbagsumda.laporan.export'
  const roles = { br_r5h34_penuh: [R, C, U], br_r5h34_buat: [R, C], br_r5h34_ubah: [R, U], br_r5h34_baca: [R], br_r5h34_ekspor: [R, E], br_r5h34_e: [E], br_r5h34_cu: [C, U] }
  for (const [role, perms] of Object.entries(roles)) { await env.createRole(role, role); await env.grantPermissions(role, perms) }
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  const nama = { penuh_r5h34: 'br_r5h34_penuh', buat_r5h34: 'br_r5h34_buat', ubah_r5h34: 'br_r5h34_ubah', baca_r5h34: 'br_r5h34_baca',
    ekspor_r5h34: 'br_r5h34_ekspor', e_r5h34: 'br_r5h34_e', cu_r5h34: 'br_r5h34_cu' }
  const users = {}
  for (const [name, role] of Object.entries(nama)) {
    users[name] = await env.createUser(name)
    await env.attachUnit(users[name].id, 'subbagsumda')
    await env.grant(users[name].id, role, 'subbagsumda', 'unit', { reason: 'Isolated R5H34 grant only' })
  }
  const luar = await env.createUser('luar_r5h34')
  await env.attachUnit(luar.id, 'subbagren')
  await env.grant(luar.id, 'br_r5h34_penuh', 'subbagren', 'unit', { reason: 'Isolated R5H34 grant only' })
  const tanpaUnit = await env.createUser('tanpaunit_r5h34')
  await env.attachUnit(tanpaUnit.id, 'subbagren')
  await env.grant(tanpaUnit.id, 'br_r5h34_penuh', 'subbagsumda', 'unit', { reason: 'Isolated R5H34 grant only' })
  const anon = await env.newBrowser()
  const [penuh, buat, ubah, baca, ekspor, eSaja, cuTanpaR, sLuar, sTanpaUnit] = await Promise.all(
    [...Object.keys(nama), 'luar_r5h34', 'tanpaunit_r5h34'].map((u) => env.newSession(u)))
  const sa = await env.loginSuperadmin()
  const json = (r) => JSON.parse(r.text)
  const pratinjau = (s, data, csrf = true) => s.upload(`${IMPOR}?mode=pratinjau`, { filename: 'animo.xlsx', data, csrf })
  const dsp = (s, items, csrf = true, options = {}) => s.call('PUT', `${UKP}/dsp`, { items }, csrf, options)
  const sah = berkas([[1, 'Bintara Animo Satu', 'BRIGPOL', 'SEC-ANM-001', 'BANIT', 44562, 'SMA', 'SD', 'SMP', 'SMA']])
  const jumlahAnimo = async () => (await env.pool.query('SELECT count(*)::int AS n FROM sdl_sumda_animo')).rows[0].n
  const GET = [ANIMO, `${ANIMO}/rekap`, UKP, `${UKP}/rekap`]

  // ---- 1. Guard ----
  for (const p of [...GET, `${IMPOR}/contoh`]) {
    status(await anon.call('GET', p), 401, `anonim GET ${p}`)
    status(await sa.call('GET', p), 403, `Superadmin GET ${p}`)
  }
  status(await sa.upload(`${IMPOR}?mode=pratinjau`, { filename: 'animo.xlsx', data: sah }), 403, 'Superadmin pratinjau impor')
  status(await dsp(sa, [{ pangkat: 'IPTU', jumlah: 1, version: 0 }]), 403, 'Superadmin PUT DSP')
  status(await pratinjau(sLuar, sah), 403, 'grant unit lain pratinjau')
  status(await sLuar.call('GET', ANIMO), 403, 'grant unit lain GET animo')
  status(await pratinjau(sTanpaUnit, sah), 403, 'grant subbagsumda tanpa keanggotaan unit')
  status(await sTanpaUnit.call('GET', UKP), 403, 'tanpa keanggotaan unit GET ukp')

  // ---- 2. Matriks ----
  for (const p of GET) status(await baca.call('GET', p), 200, `baca saja GET ${p}`)
  const n0 = await jumlahAnimo()
  for (const [s, label] of [[buat, 'create saja'], [ubah, 'update saja'], [baca, 'baca saja']]) {
    const r = await pratinjau(s, sah)
    status(r, 403, `${label}: pratinjau impor`)
    equal(/ringkasan|harap|sidik/.test(r.text), false, `${label}: 403 tanpa angka pratinjau`)
    status(await s.call('GET', `${IMPOR}/contoh`), 403, `${label}: unduh contoh`)
    status(await dsp(s, [{ pangkat: 'IPTU', jumlah: 1, version: 0 }]), 403, `${label}: PUT DSP`)
  }
  // Review R5H34 D1: create+update TANPA read tidak boleh pratinjau (pratinjau memperlihatkan data tersimpan).
  const cu = await pratinjau(cuTanpaR, sah)
  status(cu, 403, 'create+update tanpa read: pratinjau impor Animo')
  equal(/ringkasan|hilang|belumDiMaster/.test(cu.text), false, 'create+update tanpa read: 403 tanpa data pratinjau')
  status(await cuTanpaR.upload('/api/v1/subbagsumda/personel/impor?mode=pratinjau', { filename: 'personel.xlsx', data: sah }), 403,
    'create+update tanpa read: pratinjau impor Master Personel (R5H33)')
  contains(await cuTanpaR.call('GET', '/api/v1/subbagsumda/personel/capabilities'), '"canImportAnimo":false', 'create+update tanpa read: canImportAnimo false')
  contains(await cuTanpaR.call('GET', '/api/v1/subbagsumda/personel/capabilities'), '"canImport":false', 'create+update tanpa read: canImport false')
  equal(await jumlahAnimo(), n0, 'percobaan impor tanpa hak tidak mengubah daftar Animo')
  contains(await penuh.call('GET', '/api/v1/subbagsumda/personel/capabilities'), '"canImportAnimo":true', 'penuh: canImportAnimo')
  contains(await buat.call('GET', '/api/v1/subbagsumda/personel/capabilities'), '"canEditDsp":false', 'create saja: canEditDsp false')
  // 403 SEBELUM body dibaca.
  status(await pratinjau(baca, Buffer.concat([sah, Buffer.alloc(6 << 20)])), 403, 'tanpa hak + berkas > batas → 403 (hak sebelum body)')
  status(await pratinjau(penuh, Buffer.concat([sah, Buffer.alloc(6 << 20)])), 413, 'berhak + berkas > batas → 413')
  status(await baca.call('PUT', `${UKP}/dsp`, Buffer.from(`{"items":[${'1,'.repeat(200000)}1]}`), true), 403, 'PUT DSP tanpa hak + body besar → 403 (hak sebelum body)')
  // Ekspor: E DAN R.
  for (const m of ['ukp', 'ukp-rekap', 'animo', 'animo-rekap']) {
    status(await ekspor.call('GET', `${EKSPOR}/${m}`), 200, `ekspor (R+E) ${m}`)
    status(await baca.call('GET', `${EKSPOR}/${m}`), 403, `baca saja (tanpa E) ekspor ${m}`)
    status(await eSaja.call('GET', `${EKSPOR}/${m}`), 403, `E tanpa R ekspor ${m}`)
  }

  // ---- 3. CSRF / Origin + alur sah ----
  status(await pratinjau(penuh, sah, false), 403, 'pratinjau tanpa CSRF')
  status(await dsp(penuh, [{ pangkat: 'IPTU', jumlah: 1, version: 0 }], false), 403, 'PUT DSP tanpa CSRF')
  status(await dsp(penuh, [{ pangkat: 'IPTU', jumlah: 1, version: 0 }], true, { origin: 'https://evil.example' }), 403, 'PUT DSP Origin asing')
  const p = json(await pratinjau(penuh, sah))
  status(await penuh.upload(`${IMPOR}?mode=simpan&sidik=${p.sidik}&harap=${p.harap}`, { filename: 'animo.xlsx', data: sah, csrf: false }), 403, 'simpan tanpa CSRF')
  status(await penuh.upload(`${IMPOR}?mode=simpan&sidik=${p.sidik}&harap=${p.harap}`, { filename: 'animo.xlsx', data: sah }), 200, 'simpan sah')
  status(await dsp(penuh, [{ pangkat: 'IPTU', jumlah: 1, version: 0 }]), 200, 'PUT DSP sah')
  status(await dsp(penuh, [{ pangkat: 'IPTU', jumlah: 2, version: 0 }]), 409, 'PUT DSP version usang → 409')
  status(await dsp(penuh, [{ pangkat: 'KOMBES POL', jumlah: 2, version: 0 }]), 400, 'PUT DSP pangkat tak dikenal → 400')

  // ---- 4. Berkas berbahaya ----
  contains(await pratinjau(penuh, Buffer.from('bukan zip sama sekali')), 'bukan_xlsx', 'bukan zip → 400')
  const lembar = sheetXml('Uji Zip Animo')
  const utuh = zip([...wbAnimo(), { name: 'xl/worksheets/sheet1.xml', text: lembar }])
  status(await pratinjau(penuh, utuh), 200, 'zip mentah sah terbaca (kontrol)')
  contains(await pratinjau(penuh, utuh.subarray(0, utuh.length - 40)), 'bukan_xlsx', 'zip terpotong → 400')
  contains(await pratinjau(penuh, zip([...wbAnimo(), { name: 'xl/worksheets/sheet1.xml', text: lembar, flags: 1 }])), 'bukan_xlsx', 'entri terenkripsi → 400')
  const isiBom = Buffer.alloc(200 << 20, 0x20)
  for (const [label, usize] of [['header jujur', undefined], ['header berbohong', 100]]) {
    const bom = zip([...wbAnimo(), { name: 'xl/worksheets/sheet1.xml', raw: isiBom, deflate: true, usize }])
    const t0 = Date.now()
    contains(await pratinjau(penuh, bom), 'bukan_xlsx', `zip bom ${label} → 400`)
    equal(Date.now() - t0 < 3000, true, `zip bom ${label} ditolak < 3 dtk`)
  }
  const entity = zip([
    { name: 'xl/workbook.xml', text: '<?xml version="1.0"?><!DOCTYPE w [<!ENTITY a "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA">]><workbook><sheets><sheet name="ANIMO SIP" sheetId="1" r:id="rId1"/></sheets></workbook>' },
    wbAnimo()[1], { name: 'xl/worksheets/sheet1.xml', text: sheetXml('Uji &a;&a;&a; Entitas') },
  ])
  equal(/AAAAAAAAAAAAAAAAAAAA/.test((await pratinjau(penuh, entity)).text), false, 'entity XML kustom tidak diekspansi')
  contains(await pratinjau(penuh, zip([...wbAnimo(), { name: 'xl/worksheets/sheet1.xml', text: sheetXml('Uji &#x110000; Kode') }])), 'bukan_xlsx', 'titik kode di luar Unicode → 400')
  contains(await pratinjau(penuh, zip([...wbAnimo('../../../etc/passwd'), { name: 'xl/worksheets/sheet1.xml', text: sheetXml('Uji Traversal') }])), 'bukan_xlsx', 'relasi sheet keluar folder → 400')
  const banyak = berkas(Array.from({ length: 5100 }, (_, i) => [i + 1, `Bintara Banyak ${i}`, 'BRIGPOL', `SEC-ANM-B${i}`, '', 44562, 'SMA']))
  status(await pratinjau(penuh, banyak), 413, 'sheet > 5.000 baris → 413')

  // ---- 5. Formula + data pribadi ----
  const rumus = berkas([[1, 'Bintara Animo Satu', 'BRIGPOL', 'SEC-ANM-001', 'BANIT', 44562, 'SMA'],
    [2, '=HYPERLINK("http://contoh.invalid","klik")', 'BRIGPOL', 'SEC-ANM-002', 'BANIT', 44562, 'SMA']])
  const pr = json(await pratinjau(penuh, rumus))
  status(await penuh.upload(`${IMPOR}?mode=simpan&sidik=${pr.sidik}&harap=${pr.harap}`, { filename: 'animo.xlsx', data: rumus }), 200, 'simpan berkas berformula')
  equal((await env.pool.query("SELECT nama FROM sdl_sumda_animo WHERE nrp='SEC-ANM-002'")).rows[0]?.nama, '=HYPERLINK("http://contoh.invalid","klik")', 'formula tersimpan sebagai teks')
  contains(await ekspor.call('GET', `${EKSPOR}/animo`), `"'=HYPERLINK(""http://contoh.invalid"",""klik"")"`, 'ekspor animo menetralkan formula')
  for (const pth of [ANIMO, UKP]) equal(/"agama"|"statusPernikahan"|"tanggalLahir"/.test((await baca.call('GET', pth)).text), false, `${pth} tanpa data pribadi`)
  const audit = (await env.pool.query("SELECT metadata::text AS m FROM sdl_audit_events WHERE event_key IN ('subbagsumda.animo.impor','subbagsumda.ukp.dsp')")).rows
  equal(audit.length > 0 && audit.every((a) => !/SEC-ANM|Bintara|HYPERLINK/.test(a.m)), true, 'audit impor/DSP tanpa NRP dan nama')

  // ---- 6. Pencabutan ----
  const id = users.penuh_r5h34.id
  await env.pool.query("UPDATE sdl_access_grants SET granted_at=now()-interval '2 hours', expires_at=now()-interval '1 minute' WHERE user_id=$1", [id])
  try { status(await pratinjau(penuh, sah), 403, 'grant kedaluwarsa') } finally { await env.pool.query('UPDATE sdl_access_grants SET expires_at=NULL WHERE user_id=$1', [id]) }
  await env.pool.query("UPDATE sdl_roles SET is_active=FALSE WHERE role_key='br_r5h34_penuh'")
  try { status(await dsp(penuh, [{ pangkat: 'AKP', jumlah: 1, version: 0 }]), 403, 'role nonaktif PUT DSP') } finally { await env.pool.query("UPDATE sdl_roles SET is_active=TRUE WHERE role_key='br_r5h34_penuh'") }
  await env.pool.query('UPDATE sdl_users SET must_change_password=TRUE WHERE id=$1', [id])
  try { status(await penuh.call('GET', ANIMO), 403, 'must_change_password GET animo') } finally { await env.pool.query('UPDATE sdl_users SET must_change_password=FALSE WHERE id=$1', [id]) }
  status(await penuh.call('GET', UKP), 200, 'akun pulih')
  const n1 = await jumlahAnimo()
  await env.revokeGrants(id, 'br_r5h34_penuh')
  status(await pratinjau(penuh, sah), 403, 'grant dicabut: pratinjau')
  status(await penuh.call('GET', `${UKP}/rekap`), 403, 'grant dicabut: GET rekap')
  equal(await jumlahAnimo(), n1, 'daftar Animo tidak berubah setelah percobaan yang ditolak')
}
