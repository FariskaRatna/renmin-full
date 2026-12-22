import { contains, equal, status, truthy } from '../assert.js'

const BASE = '/api/v1/subbagbinfung'
const PK = `${BASE}/perkap`
const PS = `${BASE}/perkasatfung`
const SP = `${BASE}/sop`
const PALSU = '00000000-0000-4000-8000-000000000000'
const PREFIX = 'R5H45 '
const hak = (menu) => ['read', 'manage', 'sahkan'].map((v) => `subbagbinfung.${menu}.${v}`)
const pdf = (tag) =>
  Buffer.from(
    '%PDF-1.4\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj\n2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj\n' +
      `3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>> endobj\n% ${tag}\ntrailer <</Root 1 0 R>>\n%%EOF\n`,
    'latin1',
  )
const TABEL = [
  'sdl_binfung_perkasatfung',
  'sdl_binfung_perkasatfung_tahap',
  'sdl_binfung_perkasatfung_lampiran',
  'sdl_binfung_perkasatfung_lampiran_versi',
  'sdl_binfung_perkasatfung_riwayat',
  'sdl_binfung_perkasatfung_rujukan',
]

async function hitung(env) {
  const out = {}
  for (const t of TABEL) out[t] = (await env.pool.query(`SELECT count(*)::int AS n FROM ${t}`)).rows[0].n
  out.version = (
    await env.pool.query('SELECT coalesce(sum(version),0)::int AS n FROM sdl_binfung_perkasatfung')
  ).rows[0].n
  out.tahapVersion = (
    await env.pool.query('SELECT coalesce(sum(version),0)::int AS n FROM sdl_binfung_perkasatfung_tahap')
  ).rows[0].n
  out.ditarik = (
    await env.pool.query(
      'SELECT count(*)::int AS n FROM sdl_binfung_perkasatfung_lampiran WHERE ditarik_at IS NOT NULL',
    )
  ).rows[0].n
  // Seluruh audit Binfung, termasuk subbagbinfung.<menu>.berkas.download.
  out.audit = (
    await env.pool.query("SELECT count(*)::int AS n FROM sdl_audit_events WHERE subject_type LIKE 'subbagbinfung.%'")
  ).rows[0].n
  return JSON.stringify(out)
}

export async function verifyR5H45BinfungPerkapSop({ env }) {
  const roles = {
    br_r5h45_semua: [...hak('perkap'), ...hak('perkasatfung'), ...hak('sop')],
    br_r5h45_perkap: hak('perkap'),
    br_r5h45_perkap_kelola: hak('perkap').slice(0, 2),
    br_r5h45_perkap_baca: hak('perkap').slice(0, 1),
    br_r5h45_ps: hak('perkasatfung'),
    br_r5h45_sop: hak('sop'),
    br_r5h45_sop_lama: ['subbagbinfung.sop.create', 'subbagbinfung.sop.update', 'subbagbinfung.sop.approve'],
  }
  for (const [role, perms] of Object.entries(roles)) {
    await env.createRole(role, role)
    await env.grantPermissions(role, perms)
  }
  await env.pool.query("UPDATE sdl_captcha_challenges SET created_at=created_at-interval '2 minutes'")
  const nama = {
    semua: 'br_r5h45_semua',
    perkap: 'br_r5h45_perkap',
    pkKelola: 'br_r5h45_perkap_kelola',
    pkBaca: 'br_r5h45_perkap_baca',
    ps: 'br_r5h45_ps',
    sop: 'br_r5h45_sop',
    sopLama: 'br_r5h45_sop_lama',
  }
  const id = {}
  for (const [k, role] of Object.entries(nama)) {
    const u = await env.createUser(`${k.toLowerCase()}_r5h45`)
    id[k] = u.id
    await env.attachUnit(u.id, 'subbagbinfung')
    await env.grant(u.id, role, 'subbagbinfung', 'unit', { reason: 'Isolated R5H45 grant only' })
  }
  const luar = await env.createUser('luar_r5h45')
  await env.attachUnit(luar.id, 'subbagsumda')
  await env.grant(luar.id, 'br_r5h45_semua', 'subbagsumda', 'unit', { reason: 'Isolated R5H45 grant only' })
  const tanpaUnit = await env.createUser('tanpaunit_r5h45')
  await env.attachUnit(tanpaUnit.id, 'subbagsumda')
  await env.grant(tanpaUnit.id, 'br_r5h45_semua', 'subbagbinfung', 'unit', { reason: 'Isolated R5H45 grant only' })

  const anon = await env.newBrowser()
  const s = {}
  for (const k of Object.keys(nama)) s[k] = await env.newSession(`${k.toLowerCase()}_r5h45`)
  const sLuar = await env.newSession('luar_r5h45')
  const sTanpaUnit = await env.newSession('tanpaunit_r5h45')
  const sa = await env.loginSuperadmin()
  const json = (r) => {
    try {
      return JSON.parse(r.text)
    } catch {
      throw new Error(`bukan JSON: HTTP ${r.status} ${r.text.slice(0, 160)}`)
    }
  }
  const item = (r) => {
    const j = json(r)
    if (!j.item) throw new Error(`tanpa item: HTTP ${r.status} ${r.text.slice(0, 200)}`)
    return j.item
  }
  const detail = async (B, docId, sesi = s.semua) => item(await sesi.call('GET', `${B}/${docId}`))
  const kosong = '"canRead":false,"canManage":false,"canSahkan":false'

  async function dokumenLengkap(B, label) {
    const d = item(
      await s.semua.call('POST', B, { tentang: `${PREFIX}${label}`, rujukan: [{ teks: 'UU No. 2 Tahun 2002' }] }, true),
    )
    const t = item(
      await s.semua.call(
        'POST',
        `${B}/${d.id}/tahapan`,
        { jenis: 'rapat', nama: `Rapat ${label}`, tanggal: '2026-03-01' },
        true,
      ),
    )
    const l = json(
      await s.semua.upload(`${B}/${d.id}/tahapan/${t.id}/lampiran`, {
        filename: 'notulen.pdf',
        data: pdf(`${label}-v1`),
        fields: { jenis: 'notulen' },
      }),
    )
    truthy(l.id && l.versi === 1, `${label}: lampiran v1`)
    status(
      await s.semua.upload(`${B}/${d.id}/tahapan/${t.id}/lampiran/${l.id}/versi`, {
        filename: 'notulen.pdf',
        data: pdf(`${label}-v2`),
      }),
      201,
      `${label}: lampiran v2`,
    )
    return { d: await detail(B, d.id), t, l }
  }
  const pk = await dokumenLengkap(PK, 'Perkap A')
  const ps = await dokumenLengkap(PS, 'Perkasatfung A')
  const sop = await dokumenLengkap(SP, 'SOP A')
  equal(
    [pk.d.hierarki, ps.d.hierarki, sop.d.hierarki].join(),
    'perkap,perkadensus,sop',
    'hierarki diisi server dari menu',
  )

  const sebelumGuard = await hitung(env)
  for (const [B, x] of [
    [PK, pk],
    [SP, sop],
  ]) {
    for (const path of [`${B}/capabilities`, B, `${B}/${x.d.id}`, `${B}/${x.d.id}/riwayat`, `${B}/rujukan/cari?q=uu`]) {
      status(await anon.call('GET', path), 401, `anonim GET ${path}`)
    }
    status(await anon.call('POST', B, { tentang: 'Anonim' }, true), 401, `anonim POST ${B}`)
    for (const [sesi, label] of [
      [sa, 'Superadmin'],
      [sLuar, 'grant unit lain'],
      [sTanpaUnit, 'grant tanpa keanggotaan unit'],
    ]) {
      status(await sesi.call('GET', B), 403, `${label}: daftar ${B}`)
      status(await sesi.call('GET', `${B}/${x.d.id}`), 403, `${label}: detail ${B}`)
      status(await sesi.call('POST', B, { tentang: `${PREFIX}Menyusup` }, true), 403, `${label}: buat ${B}`)
      status(
        await sesi.call('GET', `${B}/${x.d.id}/tahapan/${x.t.id}/lampiran/${x.l.id}/versi/1/berkas`),
        403,
        `${label}: unduh ${B}`,
      )
    }
    status(
      await s.semua.call('PATCH', `${B}/${x.d.id}`, { tentang: `${PREFIX}Tanpa CSRF`, version: x.d.version }, false),
      403,
      `PATCH ${B} tanpa CSRF`,
    )
    status(
      await s.semua.call('PATCH', `${B}/${x.d.id}`, { tentang: `${PREFIX}Origin`, version: x.d.version }, true, {
        origin: 'https://evil.example',
      }),
      403,
      `PATCH ${B} Origin asing`,
    )
    status(
      await s.semua.upload(`${B}/${x.d.id}/tahapan/${x.t.id}/lampiran`, {
        filename: 'a.pdf',
        data: pdf('csrf'),
        fields: { jenis: 'notulen' },
        csrf: false,
      }),
      403,
      `unggah ${B} tanpa CSRF`,
    )
  }
  for (const [sesi, label] of [
    [sLuar, 'grant unit lain'],
    [sTanpaUnit, 'grant tanpa keanggotaan unit'],
  ]) {
    contains(await sesi.call('GET', `${PK}/capabilities`), kosong, `${label}: capabilities Perkap kosong`)
  }
  status(await s.pkBaca.call('GET', `${PK}/${pk.d.id}`), 200, 'Perkap baca saja: detail')
  status(await s.pkBaca.call('POST', PK, { tentang: `${PREFIX}Baca membuat` }, true), 403, 'Perkap baca saja: buat')
  status(
    await s.pkBaca.call('PATCH', `${PK}/${pk.d.id}`, { tentang: `${PREFIX}Baca`, version: pk.d.version }, true),
    403,
    'Perkap baca saja: ubah',
  )
  status(
    await s.pkBaca.call('PUT', `${PK}/${pk.d.id}/rujukan`, { rujukan: [], version: pk.d.version }, true),
    403,
    'Perkap baca saja: PUT rujukan',
  )
  status(
    await s.pkBaca.upload(`${PK}/${pk.d.id}/tahapan/${pk.t.id}/lampiran`, {
      filename: 'a.pdf',
      data: pdf('baca'),
      fields: { jenis: 'notulen' },
    }),
    403,
    'Perkap baca saja: unggah',
  )
  await env.pool.query('UPDATE sdl_users SET must_change_password=TRUE WHERE id=$1', [id.semua])
  try {
    for (const B of [PK, SP]) {
      status(await s.semua.call('GET', B), 403, `must_change_password: daftar ${B}`)
      status(await s.semua.call('POST', B, { tentang: `${PREFIX}MCP` }, true), 403, `must_change_password: buat ${B}`)
    }
  } finally {
    await env.pool.query('UPDATE sdl_users SET must_change_password=FALSE WHERE id=$1', [id.semua])
  }
  equal(await hitung(env), sebelumGuard, 'guard, CSRF, dan Origin tanpa jejak')

  const ruteBerId = (x) => {
    const D = x.d.id
    const T = x.t.id
    const L = x.l.id
    return [
      ['GET', `/${D}`],
      ['GET', `/${D}/riwayat`],
      ['PATCH', `/${D}`, { tentang: `${PREFIX}Bajak`, version: x.d.version }],
      ['DELETE', `/${D}?version=${x.d.version}`],
      ['POST', `/${D}/sahkan`, { version: x.d.version }],
      ['POST', `/${D}/tahapan`, { jenis: 'naskah', nama: 'Bajak', tanggal: '2026-03-02' }],
      ['PATCH', `/${D}/tahapan/${T}`, { nama: 'Bajak', version: 1 }],
      ['POST', `/${D}/tahapan/${T}/tarik`, { alasan: 'Bajak', version: 1 }],
      ['UPLOAD', `/${D}/tahapan/${T}/lampiran`, { jenis: 'notulen' }],
      ['UPLOAD', `/${D}/tahapan/${T}/lampiran/${L}/versi`, {}],
      ['GET', `/${D}/tahapan/${T}/lampiran/${L}/versi`],
      ['GET', `/${D}/tahapan/${T}/lampiran/${L}/versi/1/berkas`],
      ['GET', `/${D}/tahapan/${T}/lampiran/${L}/versi/terbaru/berkas`],
      ['POST', `/${D}/tahapan/${T}/lampiran/${L}/tarik`, { alasan: 'Bajak' }],
      ['PUT', `/${D}/rujukan`, { rujukan: [{ teks: 'Bajak' }], version: x.d.version }],
    ]
  }
  const lewat = (B, m, path, body) =>
    m === 'UPLOAD'
      ? s.semua.upload(`${B}${path}`, { filename: 'bajak.pdf', data: pdf('bajak'), fields: body })
      : s.semua.call(m, `${B}${path}`, m === 'GET' || m === 'DELETE' ? null : body, m !== 'GET')
  // Kontrol positif: rute yang sama lewat menunya sendiri memang terjangkau (GET saja, tanpa mutasi).
  for (const [B, x] of [
    [PK, pk],
    [PS, ps],
    [SP, sop],
  ]) {
    for (const [m, path] of ruteBerId(x).filter(([m]) => m === 'GET'))
      status(await lewat(B, m, path), 200, `kontrol: ${m} ${B}${path.split('?')[0].replace(x.d.id, ':id')}`)
  }
  const sebelumLintas = await hitung(env)
  for (const [x, asal, lain] of [
    [pk, 'Perkap', [PS, SP]],
    [ps, 'Perkasatfung', [PK, SP]],
    [sop, 'SOP', [PK, PS]],
  ]) {
    for (const B of lain) {
      for (const [m, path, body] of ruteBerId(x)) {
        const r = await lewat(B, m, path, body)
        status(
          r,
          404,
          `id ${asal} lewat ${B.split('/').pop()}: ${m === 'UPLOAD' ? 'POST' : m} ${path.split('?')[0].replaceAll(x.d.id, ':id').replaceAll(x.t.id, ':t').replaceAll(x.l.id, ':l')}`,
        )
      }
    }
  }
  equal(await hitung(env), sebelumLintas, 'lintas menu tanpa jejak (tanpa audit berkas.download, tanpa mutasi)')
  // Daftar hanya jenisnya.
  for (const [B, h, x] of [
    [PK, 'perkap', pk],
    [PS, 'perkadensus', ps],
    [SP, 'sop', sop],
  ]) {
    const r = json(await s.semua.call('GET', `${B}?q=${encodeURIComponent(PREFIX)}&size=100`))
    truthy(
      r.items.length > 0 &&
        r.items.every((d) => d.hierarki === h) &&
        r.items.some((d) => d.id === x.d.id) &&
        r.total === r.items.length,
      `daftar ${B.split('/').pop()} hanya hierarki ${h}`,
    )
  }

  for (const [sesi, label, boleh] of [
    [s.perkap, 'hak Perkap', PK],
    [s.ps, 'hak Perkasatfung', PS],
    [s.sop, 'hak SOP', SP],
  ]) {
    for (const [B, x] of [
      [PK, pk],
      [PS, ps],
      [SP, sop],
    ]) {
      const r1 = await sesi.call('GET', B)
      const r2 = await sesi.call('GET', `${B}/${x.d.id}`)
      if (B === boleh) {
        status(r1, 200, `${label}: daftar menunya`)
        status(r2, 200, `${label}: detail menunya`)
      } else {
        status(r1, 403, `${label}: daftar ${B.split('/').pop()}`)
        status(r2, 403, `${label}: detail ${B.split('/').pop()}`)
        contains(
          await sesi.call('GET', `${B}/capabilities`),
          kosong,
          `${label}: capabilities ${B.split('/').pop()} kosong`,
        )
      }
    }
  }
  const sebelumLama = await hitung(env)
  contains(await s.sopLama.call('GET', `${SP}/capabilities`), kosong, 'permission SOP lama: capabilities kosong')
  for (const [m, path, body] of ruteBerId(sop)) {
    const r =
      m === 'UPLOAD'
        ? await s.sopLama.upload(`${SP}${path}`, { filename: 'a.pdf', data: pdf('lama'), fields: body })
        : await s.sopLama.call(m, `${SP}${path}`, m === 'GET' || m === 'DELETE' ? null : body, m !== 'GET')
    status(
      r,
      403,
      `permission SOP lama: ${m === 'UPLOAD' ? 'POST' : m} /sop${path.split('?')[0].replaceAll(sop.d.id, ':id').replaceAll(sop.t.id, ':t').replaceAll(sop.l.id, ':l')}`,
    )
  }
  status(await s.sopLama.call('GET', SP), 403, 'permission SOP lama: daftar')
  status(await s.sopLama.call('POST', SP, { tentang: `${PREFIX}SOP lama` }, true), 403, 'permission SOP lama: buat')
  status(await s.sopLama.call('GET', `${SP}/rujukan/cari?q=uu`), 403, 'permission SOP lama: cari')
  equal(await hitung(env), sebelumLama, 'permission SOP lama tanpa jejak')

  let pkSah = item(
    await s.semua.call('PATCH', `${PK}/${pk.d.id}`, { nomor: 'R5H45/01', tahun: 2026, version: pk.d.version }, true),
  )
  const sebelumSahkan = await hitung(env)
  status(
    await s.pkKelola.call('POST', `${PK}/${pkSah.id}/sahkan`, { version: pkSah.version }, true),
    403,
    'Perkap read+manage tanpa sahkan → 403',
  )
  status(
    await s.ps.call('POST', `${PK}/${pkSah.id}/sahkan`, { version: pkSah.version }, true),
    403,
    'sahkan Perkasatfung tidak mengesahkan Perkap',
  )
  status(
    await s.sop.call('POST', `${PK}/${pkSah.id}/sahkan`, { version: pkSah.version }, true),
    403,
    'sahkan SOP tidak mengesahkan Perkap',
  )
  equal(await hitung(env), sebelumSahkan, 'sahkan tanpa hak menu tanpa jejak')
  pkSah = item(await s.perkap.call('POST', `${PK}/${pkSah.id}/sahkan`, { version: pkSah.version }, true))
  equal(pkSah.status, 'sah', 'pemegang perkap.sahkan mengesahkan Perkap')
  let sopSah = item(
    await s.semua.call('PATCH', `${SP}/${sop.d.id}`, { nomor: 'R5H45/01', tahun: 2026, version: sop.d.version }, true),
  )
  status(
    await s.perkap.call('POST', `${SP}/${sopSah.id}/sahkan`, { version: sopSah.version }, true),
    403,
    'sahkan Perkap tidak mengesahkan SOP',
  )
  sopSah = item(await s.sop.call('POST', `${SP}/${sopSah.id}/sahkan`, { version: sopSah.version }, true))
  equal(sopSah.status, 'sah', 'pemegang sop.sahkan mengesahkan SOP (nomor sama dengan Perkap: unik per jenis)')
  let psSah = item(
    await s.semua.call('PATCH', `${PS}/${ps.d.id}`, { nomor: 'R5H45/01', tahun: 2026, version: ps.d.version }, true),
  )
  psSah = item(await s.ps.call('POST', `${PS}/${psSah.id}/sahkan`, { version: psSah.version }, true))
  const ganda = await s.semua.call(
    'POST',
    PK,
    { tentang: `${PREFIX}Nomor ganda`, nomor: 'r5h45/01', tahun: 2026 },
    true,
  )
  status(ganda, 409, 'nomor ganda di jenis sama')
  contains(ganda, 'nomor_sudah_dipakai', 'nomor ganda kode')

  const pkKonsep = item(await s.semua.call('POST', PK, { tentang: `${PREFIX}Perkap Konsep` }, true))
  const cari = (sesi, B) => sesi.call('GET', `${B}/rujukan/cari?q=${encodeURIComponent(PREFIX.trim())}`)
  for (const B of [PK, PS, SP]) {
    const items = json(await cari(s.semua, B)).items
    truthy(
      items.some((x) => x.id === pkSah.id && x.sumber === 'perkap' && x.judul === 'Perkap No. R5H45/01 Tahun 2026'),
      `cari dari ${B.split('/').pop()}: Perkap Sah muncul`,
    )
    truthy(
      !items.some((x) => [pkKonsep.id, sopSah.id, psSah.id].includes(x.id)),
      `cari dari ${B.split('/').pop()}: Konsep/SOP/Perkadensus tidak muncul`,
    )
  }
  const cPs = await cari(s.ps, PS)
  status(cPs, 200, 'tanpa perkap.read: cari Perkasatfung 200')
  truthy(!cPs.text.includes(pkSah.id), 'tanpa perkap.read: Perkap Sah tidak di hasil cari')
  const kosongPs = item(await s.ps.call('POST', PS, { tentang: `${PREFIX}Perkasatfung B` }, true))
  const sopKonsep = item(await s.sop.call('POST', SP, { tentang: `${PREFIX}SOP B` }, true))
  const sebelumSalin = await hitung(env)
  for (const [label, r] of [
    [
      'PUT',
      await s.ps.call(
        'PUT',
        `${PS}/${kosongPs.id}/rujukan`,
        { rujukan: [{ sumber: 'perkap', id: pkSah.id }], version: kosongPs.version },
        true,
      ),
    ],
    [
      'POST',
      await s.ps.call('POST', PS, { tentang: `${PREFIX}Salin`, rujukan: [{ sumber: 'perkap', id: pkSah.id }] }, true),
    ],
    [
      'SOP PUT',
      await s.sop.call(
        'PUT',
        `${SP}/${sopKonsep.id}/rujukan`,
        { rujukan: [{ sumber: 'perkap', id: pkSah.id }], version: sopKonsep.version },
        true,
      ),
    ],
    [
      'SOP POST',
      await s.sop.call(
        'POST',
        SP,
        { tentang: `${PREFIX}Salin SOP`, rujukan: [{ sumber: 'perkap', id: pkSah.id }] },
        true,
      ),
    ],
  ]) {
    status(r, 400, `tanpa perkap.read: salin lewat ${label}`)
    contains(r, 'rujukan_tidak_ditemukan', `tanpa perkap.read: ${label} kode`)
  }
  for (const [label, sumberId] of [
    ['Perkap Konsep', pkKonsep.id],
    ['SOP Sah', sopSah.id],
    ['Perkadensus Sah', psSah.id],
    ['tidak ada', PALSU],
  ]) {
    const r = await s.semua.call(
      'PUT',
      `${PS}/${kosongPs.id}/rujukan`,
      { rujukan: [{ sumber: 'perkap', id: sumberId }], version: kosongPs.version },
      true,
    )
    status(r, 400, `sumber perkap: ${label}`)
    contains(r, 'rujukan_tidak_ditemukan', `sumber perkap: ${label} kode`)
  }
  const diri = await s.semua.call(
    'PUT',
    `${PK}/${pkKonsep.id}/rujukan`,
    { rujukan: [{ sumber: 'perkap', id: pkKonsep.id }], version: pkKonsep.version },
    true,
  )
  status(diri, 400, 'Perkap memilih dirinya (L8)')
  contains(diri, 'rujukan_tidak_ditemukan', 'L8 kode')
  const dobel = await s.semua.call(
    'PUT',
    `${PS}/${kosongPs.id}/rujukan`,
    {
      rujukan: [
        { sumber: 'perkap', id: pkSah.id },
        { sumber: 'perkap', id: pkSah.id.toUpperCase() },
      ],
      version: kosongPs.version,
    },
    true,
  )
  status(dobel, 400, 'Perkap ganda')
  contains(dobel, 'rujukan_ganda', 'Perkap ganda kode')
  equal(await hitung(env), sebelumSalin, 'penolakan rujukan Perkap tanpa jejak')
  const merujuk = item(
    await s.semua.call(
      'PUT',
      `${PS}/${kosongPs.id}/rujukan`,
      { rujukan: [{ sumber: 'perkap', id: pkSah.id }], version: kosongPs.version },
      true,
    ),
  )
  truthy(merujuk.rujukan[0].tautan?.id === pkSah.id, 'pemegang perkap.read: tautan ke Perkap')
  const dPs = await s.ps.call('GET', `${PS}/${merujuk.id}`)
  const bPs = json(dPs).item.rujukan[0]
  truthy(
    bPs.sumber === 'perkap' &&
      bPs.judul === 'Perkap No. R5H45/01 Tahun 2026' &&
      !('tautan' in bPs) &&
      !('berubah' in bPs) &&
      !('sumberDihapus' in bPs),
    'tanpa perkap.read: salinan judul tanpa tautan/berubah/sumberDihapus',
  )
  truthy(!dPs.text.includes(pkSah.id), 'tanpa perkap.read: UUID Perkap tidak ada di respons')
  // Pembaca tanpa perkap.read tetap bisa menyimpan ulang lewat {butir} (R2 R5H44).
  status(
    await s.ps.call(
      'PUT',
      `${PS}/${merujuk.id}/rujukan`,
      { rujukan: [{ butir: bPs.id }, { teks: 'Tambahan' }], version: merujuk.version },
      true,
    ),
    200,
    'tanpa perkap.read: simpan ulang {butir}',
  )

  const c = await env.pool.connect()
  try {
    await c.query('BEGIN')
    const coba = async (label, q, args, kode, constraint) => {
      await c.query('SAVEPOINT s')
      try {
        await c.query(q, args)
        truthy(false, `${label}: seharusnya ditolak DB`)
      } catch (e) {
        truthy(
          e.code === kode && [constraint].flat().includes(e.constraint),
          `${label}: ditolak DB oleh ${constraint} (dapat ${e.code} ${e.constraint ?? e.message})`,
        )
      }
      await c.query('ROLLBACK TO SAVEPOINT s')
    }
    const oleh = id.semua
    await coba(
      'hierarki asing',
      "INSERT INTO sdl_binfung_perkasatfung(hierarki,tentang,created_by,updated_by) VALUES('perpol','R5H45 x',$1,$1)",
      [oleh],
      '23514',
      'sdl_binfung_perkasatfung_hierarki_check',
    )
    const ins = `INSERT INTO sdl_binfung_perkasatfung_rujukan(perkasatfung_id,urutan,sumber,teks,perkap_id,perpol_id,judul_salin,tentang_salin,created_by)
                 VALUES($1,30,$2,$3,$4,$5,$6,$7,$8)`
    const B = 'sdl_binfung_perkasatfung_rujukan_bentuk_check'
    await coba(
      'Perkap merujuk dirinya (L8)',
      ins,
      [pkSah.id, 'perkap', null, pkSah.id, null, 'J', 'T', oleh],
      '23514',
      'sdl_binfung_perkasatfung_rujukan_perkap_diri_check',
    )
    await coba(
      'sumber perkap tanpa perkap_id',
      ins,
      [kosongPs.id, 'perkap', null, null, null, 'J', 'T', oleh],
      '23514',
      B,
    )
    await coba(
      'sumber teks dengan perkap_id',
      ins,
      [kosongPs.id, 'teks', 'x', pkSah.id, null, null, null, oleh],
      '23514',
      B,
    )
    await coba(
      'sumber perkap dengan perpol_id juga',
      ins,
      [kosongPs.id, 'perkap', null, pkSah.id, PALSU, 'J', 'T', oleh],
      '23514',
      B,
    )
    await coba(
      'sumber perkap tanpa salinan judul',
      ins,
      [kosongPs.id, 'perkap', null, pkSah.id, null, null, 'T', oleh],
      '23514',
      B,
    )
    await coba(
      'sumber asing',
      ins,
      [kosongPs.id, 'sop', null, pkSah.id, null, 'J', 'T', oleh],
      '23514',
      // Sumber asing juga tidak cocok dengan cabang bentuk mana pun; Postgres melaporkan salah satu dari keduanya.
      ['sdl_binfung_perkasatfung_rujukan_sumber_check', B],
    )
    await coba(
      'perkap_id ganda di satu dokumen',
      ins,
      [merujuk.id, 'perkap', null, pkSah.id, null, 'J', 'T', oleh],
      '23505',
      'sdl_binfung_perkasatfung_rujukan_perkap_uq',
    )
    const FK = 'sdl_binfung_perkasatfung_rujukan_perkap_id_fkey'
    await coba('perkap_id tidak ada (FK)', ins, [kosongPs.id, 'perkap', null, PALSU, null, 'J', 'T', oleh], '23503', FK)
    // Kontrol: sisipan yang sah memang diterima; lalu dokumen tanpa anak yang dirujuk tidak bisa dihapus (RESTRICT).
    const pkX = (
      await c.query(
        "INSERT INTO sdl_binfung_perkasatfung(hierarki,tentang,created_by,updated_by) VALUES('perkap','R5H45 x',$1,$1) RETURNING id::text",
        [oleh],
      )
    ).rows[0].id
    await c.query(ins, [kosongPs.id, 'perkap', null, pkX, null, 'J', 'T', oleh])
    await coba(
      'hapus Perkap yang dirujuk (RESTRICT)',
      'DELETE FROM sdl_binfung_perkasatfung WHERE id=$1',
      [pkX],
      '23001',
      FK,
    )
  } finally {
    await c.query('ROLLBACK')
    c.release()
  }

  pkSah = await detail(PK, pkSah.id)
  const sebelumSah = await hitung(env)
  status(
    await s.semua.call('DELETE', `${PK}/${pkSah.id}?version=${pkSah.version}`, null, true),
    409,
    'hapus Perkap Sah',
  )
  const putSah = await s.semua.call('PUT', `${PK}/${pkSah.id}/rujukan`, { rujukan: [], version: pkSah.version }, true)
  status(putSah, 409, 'PUT rujukan Perkap Sah')
  contains(putSah, 'perkasatfung_sah', 'PUT rujukan Perkap Sah kode')
  status(
    await s.semua.call('PATCH', `${SP}/${sopSah.id}`, { tentang: `${PREFIX}Ubah Sah`, version: sopSah.version }, true),
    409,
    'ubah SOP Sah',
  )

  for (const B of [PK, PS, SP]) {
    for (const h of ['perkap', 'perkadensus', 'sop'])
      status(
        await s.semua.call('POST', B, { tentang: `${PREFIX}Hierarki klien`, hierarki: h }, true),
        400,
        `POST ${B.split('/').pop()} hierarki ${h}`,
      )
  }
  status(
    await s.semua.call('PATCH', `${PK}/${pkKonsep.id}`, { hierarki: 'sop', version: pkKonsep.version }, true),
    400,
    'PATCH Perkap ke hierarki sop',
  )
  equal(await hitung(env), sebelumSah, 'Sah dan kunci hierarki tanpa jejak')
  equal(
    (await env.pool.query('SELECT hierarki FROM sdl_binfung_perkasatfung WHERE id=$1', [pkKonsep.id])).rows[0].hierarki,
    'perkap',
    'hierarki Perkap Konsep tetap',
  )
}
