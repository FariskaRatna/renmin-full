import { createServer } from 'node:http'
import { inflateRawSync } from 'node:zlib'

import { createApp } from '../../src/app.js'
import { Mailer } from '../../src/auth/mailer.js'
import { contains, equal, status } from '../assert.js'
import { Browser } from '../browser.js'

/**
 * R5H53 — Subbagsumda Absen tahap 2 (lima rekap, DSP golongan, tutup buku bulanan; migrasi 103). EXPRESS SAJA: `x32_`, sesudah x31.
 *
 * Yang dibuktikan: guard tanpa jejak di 8 rute baru (anonim 401, Superadmin 403 termasuk GET dan workspace demo, grant unit lain /
 * tanpa keanggotaan unit / must_change_password → 403; tidak ada arsip, audit, atau DSP baru) · matriks R/M (R saja: PUT/POST/
 * PATCH isian baru 403; M saja: semua GET 403; body 1 MB tanpa M → 403, bukan 413) · CSRF/Origin · masukan jahat (kunci asing,
 * __proto__/constructor, bidi/zero-width/NUL di alias dan alasan, periode/versi/jenis/dsp tidak sah) · kekekalan arsip (tidak ada
 * rute ubah/hapus; isi baris arsip sama persis sebelum/sesudah seluruh skenario) · kerahasiaan alasan (tidak ada di audit dan
 * badan galat; tampil bagi R) · unduhan (header, tanpa <f>, HEAD 405 tanpa audit) · pencabutan seketika.
 */
const V = '/api/v1/subbagsumda/absen'
const raw = (s) => Buffer.from(s, 'utf8')
const PROTO_ASLI = new Set(Object.getOwnPropertyNames(Object.prototype))
const PENANDA = 'PENANDA-RAHASIA-ALASAN-53'

async function appLain(env, configLain) {
  const server = createServer(createApp({
    pool: env.pool,
    config: { ...env.config, ...configLain },
    mailer: new Mailer({ host: '', port: 587, username: '', password: '', from: '' }),
  }))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) }
}

function lembarXlsx(buf) {
  const out = []
  for (let q = 0; q + 30 < buf.length && buf.readUInt32LE(q) === 0x04034b50;) {
    const cs = buf.readUInt32LE(q + 18); const nl = buf.readUInt16LE(q + 26); const xl = buf.readUInt16LE(q + 28)
    const nm = buf.toString('utf8', q + 30, q + 30 + nl); const st = q + 30 + nl + xl
    if (nm.startsWith('xl/worksheets/')) out.push(inflateRawSync(buf.subarray(st, st + cs)).toString('utf8'))
    q = st + cs
  }
  return out
}

export async function verifyR5H53SumdaAbsenRekap({ env }) {
  const R = 'subbagsumda.absen.read'
  const M = 'subbagsumda.absen.manage'
  const roles = { br_r5h53_kelola: [R, M], br_r5h53_baca: [R], br_r5h53_m: [M] }
  for (const [role, perms] of Object.entries(roles)) { await env.createRole(role, role); await env.grantPermissions(role, perms) }
  // Batas CAPTCHA 60/menit per IP dihitung lintas skenario: baris skenario sebelumnya dimundurkan (pola r5h52.js).
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  const users = {}
  for (const [name, role] of [['kelola_r5h53', 'br_r5h53_kelola'], ['baca_r5h53', 'br_r5h53_baca'], ['m_r5h53', 'br_r5h53_m']]) {
    users[name] = await env.createUser(name)
    await env.attachUnit(users[name].id, 'subbagsumda')
    await env.grant(users[name].id, role, 'subbagsumda', 'unit', { reason: 'Isolated R5H53 grant only' })
  }
  const luar = await env.createUser('luar_r5h53')
  await env.attachUnit(luar.id, 'subbagren')
  await env.grant(luar.id, 'br_r5h53_kelola', 'subbagren', 'unit', { reason: 'Isolated R5H53 grant only' })
  const tanpaUnit = await env.createUser('tanpaunit_r5h53')
  await env.attachUnit(tanpaUnit.id, 'subbagren')
  await env.grant(tanpaUnit.id, 'br_r5h53_kelola', 'subbagsumda', 'unit', { reason: 'Isolated R5H53 grant only' })

  const anon = await env.newBrowser()
  const [kelola, baca, mSaja, sLuar, sTanpaUnit] = await Promise.all(
    ['kelola_r5h53', 'baca_r5h53', 'm_r5h53', 'luar_r5h53', 'tanpaunit_r5h53'].map((u) => env.newSession(u)))
  const sa = await env.loginSuperadmin()
  const item = (r) => { const j = JSON.parse(r.text); if (!j.item) throw new Error(`tanpa item: HTTP ${r.status} ${r.text.slice(0, 160)}`); return j.item }
  const jejak = async () => (await env.pool.query(`SELECT (SELECT count(*) FROM sdl_sumda_absen_arsip)::int AS arsip,
      (SELECT count(*) FROM sdl_sumda_absen_arsip_baris)::int AS baris,
      (SELECT coalesce(sum(version),0) FROM sdl_sumda_absen_dsp_golongan)::int AS dsp,
      (SELECT coalesce(sum(version),0) FROM sdl_sumda_absen_bagian)::int AS bagian,
      (SELECT count(*) FROM sdl_audit_events WHERE subject_type='subbagsumda.absen' AND event_key NOT LIKE '%export')::int AS a`)).rows[0]
  const sidikArsip = async () => (await env.pool.query(
    `SELECT md5(coalesce(string_agg(b::text, '|' ORDER BY b.id), '')) || ':' || (SELECT md5(coalesce(string_agg(a::text, '|' ORDER BY a.id), ''))
       FROM sdl_sumda_absen_arsip a) AS h FROM sdl_sumda_absen_arsip_baris b`)).rows[0].h
  const ekspor = async () => (await env.pool.query("SELECT count(*)::int AS n FROM sdl_audit_events WHERE event_key IN ('subbagsumda.absen.rekap.export','subbagsumda.absen.arsip.export')")).rows[0].n

  // Data awal milik akun sah: satu bagian + jabatan (tutup buku menolak formasi kosong).
  const bg = item(await kelola.call('POST', `${V}/formasi/bagian`, { nama: 'SEC53 BAGIAN', urutan: 1 }, true))
  item(await kelola.call('POST', `${V}/formasi/jabatan`, { bagianId: bg.id, jabatan: 'KASUBBAG', nivelering: 'IIIA1', dsp: 1 }, true))
  const tb0 = JSON.parse((await kelola.call('GET', `${V}/tutup-buku`)).text)
  const bulanIni = tb0.bulanIni
  let dsp0 = JSON.parse((await kelola.call('GET', `${V}/dsp-golongan`)).text).items
  const awal = await jejak()

  // ---- 1. Guard tanpa jejak di 8 rute baru (+ PATCH bagian berkunci baru) ----
  const rute = [['GET', `${V}/rekap?jenis=perbagian`], ['GET', `${V}/rekap/unduh`], ['GET', `${V}/dsp-golongan`], ['GET', `${V}/tutup-buku`],
    ['GET', `${V}/tutup-buku/${bulanIni}`],
    ['PUT', `${V}/dsp-golongan`, { items: [{ golongan: 'AKP', dsp: 1, version: 1 }] }], ['POST', `${V}/tutup-buku`, { periode: bulanIni, versi: 0 }],
    ['PATCH', `${V}/formasi/bagian/${bg.id}`, { nama: bg.nama, namaSingkat: '', urutan: 1, version: bg.version, dspResmi: 9, alias: ['SEC53 ALIAS'] }]]
  for (const [m, path, b] of rute) status(await anon.call(m, path, b ?? null, m !== 'GET'), 401, `anonim ${m} ${path.replace(V, '')}`)
  for (const [m, path, b] of rute) status(await sa.call(m, path, b ?? null, m !== 'GET'), 403, `Superadmin ${m} ${path.replace(V, '')}`)
  const demo = await appLain(env, { demoSuperadminWorkspace: true })
  try {
    const b = await new Browser(demo.base).bootstrap()
    const { challenge, code } = await env.setOTPChallenge(env.users.get('sa_r2d5'))
    status(await b.call('POST', '/api/v1/auth/verify-otp', { challenge, code }, true), 200, 'login Superadmin di app demo')
    status(await b.call('GET', `${V}/rekap?jenis=perbagian`), 403, 'Superadmin demo GET rekap')
    status(await b.call('POST', `${V}/tutup-buku`, { periode: bulanIni, versi: 0 }, true), 403, 'Superadmin demo POST tutup-buku')
  } finally { await demo.close() }
  for (const [s, label] of [[sLuar, 'grant unit lain'], [sTanpaUnit, 'grant tanpa keanggotaan unit']]) {
    for (const [m, path, b] of rute) status(await s.call(m, path, b ?? null, m !== 'GET'), 403, `${label}: ${m} ${path.replace(V, '')}`)
  }
  equal(JSON.stringify(await jejak()), JSON.stringify(awal), 'penolakan guard tidak meninggalkan jejak')

  // ---- 2. Matriks R / M ----
  for (const [m, path, b] of rute.slice(5)) status(await baca.call(m, path, b ?? null, true), 403, `R saja ${m} ${path.replace(V, '')}`)
  for (const [m, path] of rute.slice(0, 5)) status(await mSaja.call(m, path, null, false), 403, `M saja ${m} ${path.replace(V, '')}`)
  // Hak M diputus SEBELUM body dibaca: body di atas batas tetap 403, bukan 413.
  status(await baca.call('POST', `${V}/tutup-buku`, Buffer.alloc(1 << 20, 0x41), true), 403, 'R saja: POST tutup-buku 1 MB → 403 dahulu')
  status(await baca.call('PUT', `${V}/dsp-golongan`, Buffer.alloc(1 << 20, 0x41), true), 403, 'R saja: PUT dsp-golongan 1 MB → 403 dahulu')
  equal(JSON.stringify(await jejak()), JSON.stringify(awal), 'penolakan matriks tidak meninggalkan jejak')

  // ---- 3. CSRF / Origin ----
  for (const [m, path, b] of rute.slice(5)) {
    status(await kelola.call(m, path, b, false), 403, `${m} ${path.replace(V, '')} tanpa CSRF`)
    status(await kelola.call(m, path, b, true, { origin: 'https://evil.example' }), 403, `${m} ${path.replace(V, '')} Origin asing`)
  }
  equal(JSON.stringify(await jejak()), JSON.stringify(awal), 'penolakan CSRF tidak meninggalkan jejak')

  // ---- 4. Bentuk dan masukan jahat ----
  const tutup = (b) => kelola.call('POST', `${V}/tutup-buku`, b, true)
  const putDsp = (b) => kelola.call('PUT', `${V}/dsp-golongan`, b, true)
  const patchBg = (x) => kelola.call('PATCH', `${V}/formasi/bagian/${bg.id}`, { nama: bg.nama, namaSingkat: '', urutan: 1, version: bg.version, ...x }, true)
  status(await tutup({ periode: bulanIni, versi: 0, x: 1 }), 400, 'tutup-buku field asing')
  status(await tutup(raw(`{"__proto__":{"polluted":1},"periode":"${bulanIni}","versi":0}`)), 400, 'tutup-buku __proto__')
  status(await tutup(raw(`{"constructor":{"prototype":{"x":1}},"periode":"${bulanIni}","versi":0}`)), 400, 'tutup-buku constructor')
  status(await putDsp(raw('{"__proto__":{"polluted":1},"items":[]}')), 400, 'dsp-golongan __proto__')
  status(await putDsp({ items: [{ golongan: 'AKP', dsp: 1, version: 1, __proto__: { x: 1 }, constructor: 1 }] }), 400, 'dsp-golongan butir constructor')
  for (const p of ['2026-13', '2026-1', '../x', '2019-12', `${bulanIni}-01`, ['2026-12'], 202612, null]) {
    status(await tutup({ periode: p, versi: 0 }), 400, `periode ${JSON.stringify(p)}`)
  }
  for (const v of [-1, '0', 21, 1.5, null]) status(await tutup({ periode: bulanIni, versi: v }), 400, `versi ${JSON.stringify(v)}`)
  for (const a of [`A\u0000${PENANDA}`, `A‮${PENANDA}`, `A​${PENANDA}`, 12345]) {
    const r = await tutup({ periode: bulanIni, versi: 0, alasan: a })
    status(r, 400, `alasan ${JSON.stringify(String(a)).slice(0, 12)}`)
    equal(r.text.includes(PENANDA), false, 'alasan tidak dipantulkan di badan galat')
  }
  for (const al of [['SEC‮53'], ['SEC​53'], ['SEC\u000053'], ['x'.repeat(61)], ['a', 'b', 'c', 'd', 'e', 'f'], 'SEC53', [1]]) {
    status(await patchBg({ alias: al }), 400, `alias ${JSON.stringify(al).slice(0, 20)}`)
  }
  for (const x of [{ dspResmi: -1 }, { dspResmi: 100000 }, { dspResmi: '5' }, { kelompok: 'Polda' }, { kelompok: 1 }]) status(await patchBg(x), 400, `isian ${JSON.stringify(x)}`)
  for (const qs of ['jenis=x', 'jenis=perbagian&x=1', 'jenis=perbagian&periode=2026-13', 'jenis=perbagian&periode=../x', 'jenis=perbagian&versi=-1',
    'jenis=perbagian&periode=2026-12&versi=abc', 'jenis=perbagian&jenis=detail', 'jenis=__proto__']) {
    status(await kelola.call('GET', `${V}/rekap?${qs}`), 400, `rekap ?${qs}`)
  }
  status(await kelola.call('GET', `${V}/rekap/unduh?periode=x`), 400, 'unduh periode tidak sah')
  status(await kelola.call('GET', `${V}/tutup-buku/..%2F..%2Fetc`), 404, 'tutup-buku/:periode traversal → 404')
  status(await kelola.call('GET', `${V}/tutup-buku/${bulanIni}?versi=-1`), 400, 'tutup-buku/:periode versi -1')
  for (const items of [[{ golongan: 'X', dsp: 1, version: 1 }], [{ golongan: 'AKP', dsp: 100000, version: 1 }], [{ golongan: 'AKP', dsp: '1', version: 1 }],
    [{ golongan: 'AKP', dsp: -1, version: 1 }], Array.from({ length: 14 }, () => ({ golongan: 'AKP', dsp: 1, version: 1 })),
    [{ golongan: 'AKP', dsp: 1, version: 1 }, { golongan: 'AKP', dsp: 2, version: 1 }], 'x']) {
    status(await putDsp({ items }), 400, `dsp-golongan ${JSON.stringify(items).slice(0, 40)}`)
  }
  const basi = await putDsp({ items: [{ golongan: 'AKP', dsp: 1, version: 99 }] })
  status(basi, 409, 'dsp-golongan versi basi → 409'); equal(/sdl_|constraint|duplicate key|violates/i.test(basi.text), false, 'galat tanpa detail Postgres')
  equal(Object.getOwnPropertyNames(Object.prototype).filter((x) => !PROTO_ASLI.has(x)).join(','), '', 'prototipe Object tidak tercemar')
  for (const path of [`${V}/rekap?jenis=detail`, `${V}/dsp-golongan`, `${V}/tutup-buku`]) equal((await baca.call('GET', path)).headers.get('cache-control'), 'no-store', `no-store ${path.replace(V, '')}`)
  equal(JSON.stringify(await jejak()), JSON.stringify(awal), 'masukan jahat tidak meninggalkan jejak')

  // ---- 4b. R5H54 D5: alias_ganda, isi berawalan '=' di xlsx, DSP serentak ----
  const bg2 = item(await kelola.call('POST', `${V}/formasi/bagian`, { nama: 'SEC53 KEDUA', urutan: 2 }, true))
  const bgAl = item(await patchBg({ alias: ['SEC53 ALIASX'] }))
  const patchAl = (x) => kelola.call('PATCH', `${V}/formasi/bagian/${bg.id}`, { nama: bg.nama, namaSingkat: '', urutan: 1, version: bgAl.version, ...x }, true)
  for (const [label, r] of [
    ['alias = nama bagian lain (beda huruf)', await patchAl({ alias: ['sec53 kedua'] })],
    ['nama bagian baru = alias bagian lain', await kelola.call('POST', `${V}/formasi/bagian`, { nama: 'Sec53 AliasX', urutan: 3 }, true)],
    ['nama singkat = alias bagian lain', await kelola.call('PATCH', `${V}/formasi/bagian/${bg2.id}`,
      { nama: bg2.nama, namaSingkat: 'SEC53 ALIASX', urutan: 2, version: bg2.version }, true)],
  ]) {
    status(r, 409, label); contains(r, 'alias_ganda', label)
    equal(/aliasx|kedua|sdl_|constraint|duplicate key/i.test(r.text), false, `${label}: galat tanpa nama/alias/detail Postgres`)
  }
  const RUMUS = '=HYPERLINK("http://evil.example","x") SEC53'
  const bgRumus = await kelola.call('POST', `${V}/formasi/bagian`, { nama: RUMUS, urutan: 4 }, true)
  status(bgRumus, 201, 'bagian bernama rumus diterima sebagai teks biasa')
  const dspV = dsp0.find((d) => d.golongan === 'AKP').version
  const [p1, p2] = await Promise.all([putDsp({ items: [{ golongan: 'AKP', dsp: 3, version: dspV }] }), putDsp({ items: [{ golongan: 'AKP', dsp: 4, version: dspV }] })])
  equal([p1.status, p2.status].sort().join(','), '200,409', 'PUT DSP serentak: satu 200, satu 409')
  dsp0 = JSON.parse((await kelola.call('GET', `${V}/dsp-golongan`)).text).items
  equal(dsp0.find((d) => d.golongan === 'AKP').version, dspV + 1, 'PUT DSP serentak: versi naik tepat 1')

  // ---- 5. Tutup buku sah, kerahasiaan alasan ----
  status(await tutup({ periode: bulanIni, versi: 0 }), 201, 'tutup buku sah (R+M)')
  const r9 = await tutup({ periode: bulanIni, versi: 1, alasan: `${PENANDA}`.slice(0, 9) })
  status(r9, 400, 'tutup ulang alasan 9 → 400')
  const rBasi = await tutup({ periode: bulanIni, versi: 0, alasan: `Alasan sah ${PENANDA}` })
  status(rBasi, 409, 'tutup ulang versi basi → 409'); equal(rBasi.text.includes(PENANDA), false, '409 tanpa alasan')
  status(await tutup({ periode: bulanIni, versi: 1, alasan: `Alasan sah ${PENANDA}` }), 201, 'tutup ulang sah')
  const auditTeks = (await env.pool.query("SELECT metadata::text AS m FROM sdl_audit_events WHERE subject_type='subbagsumda.absen'")).rows.map((r) => r.m).join('\n')
  equal(auditTeks.includes(PENANDA) || /SEC53|KASUBBAG|SEC53 ALIAS/.test(auditTeks), false, 'audit tanpa alasan/nama bagian/jabatan')
  contains(await baca.call('GET', `${V}/tutup-buku`), PENANDA, 'alasan tampil bagi R (R15)')
  // R5H54 D5: tutup ulang serentak dengan versi yang sama → tepat satu versi baru, satu baris aktif, baris arsip tidak berlipat.
  const barisSebelum = (await env.pool.query('SELECT count(*)::int AS n FROM sdl_sumda_absen_arsip_baris')).rows[0].n
  const perVersi = barisSebelum / 2
  const serentak = await Promise.all([1, 2].map(() => tutup({ periode: bulanIni, versi: 2, alasan: 'Tutup ulang serentak uji' })))
  equal(serentak.map((r) => r.status).sort().join(','), '201,409', 'tutup ulang serentak: satu 201, satu 409')
  const ak = (await env.pool.query('SELECT count(*) FILTER (WHERE aktif)::int AS aktif, max(versi)::int AS v FROM sdl_sumda_absen_arsip')).rows[0]
  equal(`${ak.aktif}/${ak.v}`, '1/3', 'tutup ulang serentak: satu aktif, versi 3')
  equal((await env.pool.query('SELECT count(*)::int AS n FROM sdl_sumda_absen_arsip_baris')).rows[0].n, barisSebelum + perVersi, 'baris arsip bertambah tepat satu versi')
  for (const path of [`${V}/tutup-buku/${bulanIni}?versi=19`, `${V}/rekap?jenis=perbagian&periode=${bulanIni}&versi=19`, `${V}/rekap/unduh?periode=${bulanIni}&versi=19`]) {
    const r = await baca.call('GET', path)
    status(r, 404, `versi tidak ada ${path.replace(V, '')}`); contains(r, 'arsip_tidak_ada', 'kode arsip_tidak_ada')
    equal(/"versi"\s*:\s*[0-9]/.test(r.text), false, 'tanpa membocorkan versi lain')
  }
  const sidik = await sidikArsip()

  // ---- 6. Kekekalan arsip ----
  for (const path of [`${V}/tutup-buku`, `${V}/tutup-buku/${bulanIni}`, `${V}/tutup-buku/${bulanIni}?versi=1`]) {
    for (const m of ['PATCH', 'DELETE', 'PUT']) {
      const r = await kelola.call(m, path, {}, true)
      equal([404, 405].includes(r.status), true, `${m} ${path.replace(V, '')} → 404/405 (${r.status})`)
    }
  }
  status(await kelola.call('POST', `${V}/tutup-buku/${bulanIni}`, {}, true), 404, 'POST /tutup-buku/:periode → 404')
  status(await tutup({ periode: bulanIni, versi: 3, alasan: 'x'.repeat(501) }), 400, 'alasan 501 → 400 (versi aktif 3 sesudah uji serentak)')

  // ---- 7. Unduhan ----
  const eAwal = await ekspor()
  const hd = await baca.call('HEAD', `${V}/rekap/unduh`, null, true)
  status(hd, 405, 'HEAD /rekap/unduh → 405'); equal(hd.headers.get('allow'), 'GET', 'Allow: GET')
  equal(await ekspor(), eAwal, 'HEAD tanpa audit export')
  for (const path of [`${V}/rekap?jenis=perbagian`, `${V}/tutup-buku/${bulanIni}`]) {
    equal([200, 405].includes((await baca.call('HEAD', path, null, true)).status), true, `HEAD ${path.replace(V, '')}`)
  }
  equal(await ekspor(), eAwal, 'HEAD rute baca lain tanpa audit export')
  for (const [q, nama] of [['', 'absen-rekap\\.xlsx'], [`?periode=${bulanIni}`, `absen-arsip-${bulanIni}\\.xlsx`]]) {
    const ud = await baca.call('GET', `${V}/rekap/unduh${q}`)
    status(ud, 200, `unduh ${q || 'hari ini'}`)
    for (const [h, want] of [['x-content-type-options', 'nosniff'], ['cache-control', 'no-store']]) equal(ud.headers.get(h), want, `header ${h} ${q}`)
    equal(new RegExp(`^attachment; filename="?${nama}"?$`).test(ud.headers.get('content-disposition') ?? ''), true, `Content-Disposition aman ${q}`)
    const ls = lembarXlsx(ud.body)
    equal(ls.length >= 5 && ls.every((x) => !/<f[ >]/.test(x)), true, `tanpa elemen <f> ${q}`)
    // R5H54 D5: nama bagian berawalan '=' tetap teks (inlineStr) di rekap, tidak pernah rumus.
    equal(ls.some((x) => x.includes('t="inlineStr"') && x.includes('=HYPERLINK(') && x.includes('evil.example')), true, `nama rumus sebagai teks ${q}`)
  }
  equal(await ekspor(), eAwal + 2, 'audit export tercatat per unduhan GET')

  // ---- 8. Pencabutan seketika ----
  const opId = users.kelola_r5h53.id
  const versiKini = JSON.parse((await baca.call('GET', `${V}/tutup-buku`)).text).terakhir.versi
  const ulang = () => tutup({ periode: bulanIni, versi: versiKini, alasan: 'Alasan pencabutan uji' })
  await env.pool.query("UPDATE sdl_access_grants SET granted_at=now()-interval '2 hours', expires_at=now()-interval '1 minute' WHERE user_id=$1", [opId])
  try {
    status(await kelola.call('GET', `${V}/rekap?jenis=perbagian`), 403, 'grant kedaluwarsa GET rekap')
    status(await ulang(), 403, 'grant kedaluwarsa POST tutup-buku')
  } finally { await env.pool.query('UPDATE sdl_access_grants SET expires_at=NULL WHERE user_id=$1', [opId]) }
  await env.pool.query("UPDATE sdl_roles SET is_active=FALSE WHERE role_key='br_r5h53_kelola'")
  try { status(await ulang(), 403, 'role nonaktif POST tutup-buku') } finally { await env.pool.query("UPDATE sdl_roles SET is_active=TRUE WHERE role_key='br_r5h53_kelola'") }
  await env.pool.query("DELETE FROM sdl_role_permissions WHERE role_key='br_r5h53_kelola' AND permission_key=$1", [M])
  try { status(await ulang(), 403, 'absen.manage dicabut → POST tutup-buku 403') } finally { await env.grantPermissions('br_r5h53_kelola', [M]) }
  await env.pool.query("DELETE FROM sdl_role_permissions WHERE role_key='br_r5h53_kelola' AND permission_key=$1", [R])
  try { status(await kelola.call('GET', `${V}/rekap?jenis=perbagian`), 403, 'absen.read dicabut → GET rekap 403') } finally { await env.grantPermissions('br_r5h53_kelola', [R]) }
  await env.pool.query('UPDATE sdl_users SET must_change_password=TRUE WHERE id=$1', [opId])
  try {
    status(await kelola.call('GET', `${V}/rekap?jenis=perbagian`), 403, 'must_change_password GET rekap')
    status(await ulang(), 403, 'must_change_password POST tutup-buku')
  } finally { await env.pool.query('UPDATE sdl_users SET must_change_password=FALSE WHERE id=$1', [opId]) }
  equal(await sidikArsip(), sidik, 'isi arsip (kepala + baris) tidak berubah sejak tutup ulang terakhir')
  status(await kelola.call('GET', `${V}/rekap?jenis=perbagian`), 200, 'akun pulih')
  await env.revokeGrants(opId, 'br_r5h53_kelola')
  status(await kelola.call('GET', `${V}/rekap?jenis=perbagian`), 403, 'grant dicabut')
  equal(JSON.stringify(JSON.parse((await baca.call('GET', `${V}/dsp-golongan`)).text).items), JSON.stringify(dsp0), 'DSP golongan tidak berubah oleh penolakan')
}
