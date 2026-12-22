import pg from 'pg'

import { HttpClient } from '../harness/client.js'
import { loadConfig } from '../harness/config.js'
import { HarnessDb } from '../harness/db.js'
import { buildXlsx } from '../src/http/xlsx.js'
import { SET_PILIHAN, kodeOpsi } from '../src/modules/subbagsumda/personel-opsi.js'
import { hapusTambahan, potretDaftar } from './sumda-master-uji.js'
import { awalanUji, nipUji, nrpUji, sqlNomorUji } from './sumda-nomor-uji.js'

const config = loadConfig()
const db = new HarnessDb(config.databaseUrl)
const sql = new pg.Pool({ connectionString: config.databaseUrl, max: 2, options: '-c timezone=UTC' })
let fail = 0
const log = (...p) => console.log(...p)
const check = (label, ok, detail = '') => {
  if (!ok) fail++
  log(`${ok ? '  OK    ' : '  GAGAL '} ${label}${detail ? ` — ${detail}` : ''}`)
}
const M = '/api/v1/admin/master'
const PER = '/api/v1/subbagsumda/personel'
const AWALAN = awalanUji('56')
const N = (label) => nrpUji(AWALAN, label)
const NIP = (label) => nipUji(AWALAN, label)
const UJI = 'R5H56UJI'
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const LIMA = Object.values(SET_PILIHAN).map((x) => x.key)

async function actorFor(username) {
  const id = username === 'superadmin' ? await db.superadminUserId() : await db.userIdByUsername(username)
  const client = new HttpClient({ ...config })
  client.setCookie('sdl_session', await db.mintSession(id))
  await client.ensureCsrf()
  return { id, username, client }
}
async function call(a, method, path, body, extra = {}) {
  const res = await a.client.request(method, path, {
    withCsrf: method !== 'GET',
    ...(body !== undefined ? { body } : {}),
    ...extra,
  })
  const text = Buffer.from(res.bytes).toString('utf8')
  let json = null
  try {
    json = JSON.parse(text)
  } catch {}
  return { status: res.status, body: json, text }
}
const short = (r) => `HTTP ${r.status} ${r.text.slice(0, 200)}`
const anon = () => ({ client: new HttpClient({ ...config }) })

const berkasImpor = (judul, rows) =>
  buildXlsx([
    {
      name: 'DATA KGB DAN SL',
      rows: [judul.map((j) => ({ v: j, bold: true })), ...rows.map((r) => judul.map((j) => r[j] ?? ''))],
    },
  ])
const kirimImpor = (a, qs, bytes) =>
  call(a, 'POST', `${PER}/impor?${qs}`, undefined, {
    multipart: [{ name: 'file', filename: 'uji-r5h56.xlsx', contentType: XLSX_TYPE, bytes }],
  })

// Kode uji: berawalan R56, atau kode deterministik dari nama uji (D/E).
const KODE_UJI = [
  kodeOpsi('DB', `${UJI} DIK A`),
  kodeOpsi('DK', `${UJI} S1`),
  kodeOpsi('DP', `${UJI} DIKTUK`),
  kodeOpsi('DK', `${UJI} SMA`),
]
const sidikUji = []

async function bersihkan() {
  const pids = (await sql.query(`SELECT id::text FROM sdl_sumda_personel WHERE ${sqlNomorUji(AWALAN)}`)).rows.map(
    (r) => r.id,
  )
  await sql.query(
    "DELETE FROM sdl_audit_events WHERE subject_type='subbagsumda.personel' AND subject_id = ANY($1::text[])",
    [pids],
  )
  await sql.query('DELETE FROM sdl_sumda_pensiun_tinjau WHERE personel_id = ANY($1::uuid[])', [pids])
  await sql.query('DELETE FROM sdl_sumda_personel WHERE id = ANY($1::uuid[])', [pids])
  await sql.query(`DELETE FROM sdl_audit_events WHERE subject_type='master_data' AND subject_id IN
    (SELECT set_key || ':' || code FROM sdl_opsi_dropdown WHERE name LIKE '${UJI}%')`)
  await sql.query(
    `DELETE FROM sdl_audit_events WHERE subject_type='master_data' AND (metadata->>'code' LIKE 'R56%' OR metadata->>'code' = ANY($1))`,
    [KODE_UJI],
  )
  await sql.query(
    "DELETE FROM sdl_audit_events WHERE event_key='subbagsumda.personel.impor' AND subject_id = ANY($1)",
    [sidikUji],
  )
  await sql.query(
    `DELETE FROM sdl_opsi_dropdown WHERE set_key = ANY($1) AND (name LIKE '${UJI}%' OR code LIKE 'R56%')`,
    [LIMA],
  )
}

async function main() {
  await db.ping()
  log(`\nBackend: ${config.apiBase}`)
  const sa = await actorFor('superadmin')
  const mcp = (await sql.query('SELECT must_change_password FROM sdl_users WHERE id=$1', [sa.id])).rows[0]
    ?.must_change_password
  if (mcp) throw new Error('Superadmin lokal masih must_change_password; ganti password dulu lewat browser.')
  const [op, ka, kabag] = await Promise.all(['op-subbagsumda', 'kasubbagsumda', 'kabagrenmin'].map(actorFor))
  await bersihkan()
  const potret = await potretDaftar(sql)
  const mulai = new Date().toISOString()
  try {
    log('\nA. Isi awal migrasi 105')
    const agama = (await sql.query("SELECT code,name FROM sdl_opsi_dropdown WHERE set_key='sumda-agama' ORDER BY seq"))
      .rows
    const enam = ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu']
    check(
      'agama: enam nilai bawaan berurutan',
      enam.every((n, i) => agama[i]?.name === n),
      JSON.stringify(agama.map((r) => r.name)),
    )
    check(
      'pangkat pertama tambahan: CAPEG',
      (await sql.query("SELECT 1 FROM sdl_opsi_dropdown WHERE set_key='sumda-pangkat-pertama' AND name='CAPEG'"))
        .rowCount === 1,
    )
    const semua = (await sql.query('SELECT set_key,code,name FROM sdl_opsi_dropdown WHERE set_key = ANY($1)', [LIMA]))
      .rows
    const prefiks = Object.fromEntries(Object.values(SET_PILIHAN).map((x) => [x.key, x.prefix]))
    const seed = semua.filter((r) => /^(AG|PP|DP|DB|DK)[0-9A-F]{12}$/.test(r.code))
    check(
      'kode isian awal = prefiks + md5(lower(nama))',
      seed.length > 0 && seed.every((r) => r.code === kodeOpsi(prefiks[r.set_key], r.name)),
    )
    check(
      'tidak ada nama tanpa huruf/angka di lima daftar',
      semua.every((r) => /[\p{L}\p{N}]/u.test(r.name)),
    )
    const ck =
      (
        await sql.query(
          "SELECT pg_get_constraintdef(oid) AS d FROM pg_constraint WHERE conname='sdl_sumda_personel_agama_check'",
        )
      ).rows[0]?.d ?? ''
    check('CHECK agama = batas bentuk, bukan enam nilai (K10)', ck.includes('<= 40') && !ck.includes('Konghucu'), ck)

    log('\nB. Superadmin mengelola lima daftar')
    for (const x of Object.values(SET_PILIHAN)) {
      const code = `R56${x.prefix}`
      const c = await call(sa, 'POST', `${M}/${x.key}`, { code, name: `${UJI} ${x.prefix} Satu` })
      const u = await call(sa, 'PATCH', `${M}/${x.key}/${code}`, { code, name: `${UJI} ${x.prefix} Dua` })
      const g = await call(sa, 'GET', `${M}/${x.key}?q=${encodeURIComponent(UJI)}`)
      const terlalu = await call(sa, 'POST', `${M}/${x.key}`, { code: `${code}X`, name: 'A'.repeat(x.maks + 1) })
      const pas = await call(sa, 'POST', `${M}/${x.key}`, {
        code: `${code}Y`,
        name: `${UJI}${'A'.repeat(x.maks - UJI.length)}`,
      })
      const d = await call(sa, 'DELETE', `${M}/${x.key}/${code}`)
      const d2 = await call(sa, 'DELETE', `${M}/${x.key}/${code}Y`)
      check(
        `${x.key}: tambah 201, ubah 200, cari, hapus 200`,
        c.status === 201 &&
          u.status === 200 &&
          g.body?.items?.some((i) => i.name === `${UJI} ${x.prefix} Dua`) &&
          d.status === 200 &&
          d2.status === 200,
        [c, u, g, d, d2].map(short).join(' | '),
      )
      check(
        `${x.key}: nama ${x.maks + 1} karakter → 400 invalid_name; ${x.maks} → 201 (R5)`,
        terlalu.status === 400 && terlalu.body?.error === 'invalid_name' && pas.status === 201,
        `${short(terlalu)} | ${short(pas)}`,
      )
    }
    for (const [label, name] of [
      ['BEL U+0007', `${UJI} A\u0007B`],
      ['bidi U+202E', `${UJI} \u202Eabc`],
      ['zero-width U+200B', `${UJI} A\u200BB`],
      ['soft hyphen U+00AD', `${UJI} A\u00ADB`],
      ['U+2066', `${UJI} \u2066x`],
    ]) {
      const r = await call(sa, 'POST', `${M}/sumda-agama`, { code: 'R56K11', name })
      check(
        `K11: nama dengan ${label} → 400 invalid_name`,
        r.status === 400 && r.body?.error === 'invalid_name',
        short(r),
      )
    }
    const js = await call(sa, 'POST', `${M}/jenis-surat`, { code: 'R56Z', name: `${UJI} A\u202EB` })
    check(
      'K11 berlaku juga untuk set lama (jenis-surat)',
      js.status === 400 && js.body?.error === 'invalid_name',
      short(js),
    )
    check(
      'kode tidak sah → 400 invalid_code',
      (await call(sa, 'POST', `${M}/sumda-agama`, { code: 'a', name: `${UJI} X` })).body?.error === 'invalid_code',
    )

    log('\nC. Operator hanya membaca')
    const od = await call(op, 'GET', '/api/v1/subbagsumda/opsi-dropdown/')
    check(
      'GET /subbagsumda/opsi-dropdown/ TIDAK memuat lima daftar (review S3); Jabatan/Bagian tetap',
      od.status === 200 && LIMA.every((k) => !(k in (od.body ?? {}))) && Array.isArray(od.body?.['sumda-jabatan']),
      short(od),
    )
    const po = await call(op, 'GET', `${PER}/opsi`)
    check(
      'GET /personel/opsi: kunci baru + filter.agama dari daftar',
      po.status === 200 &&
        Object.keys(SET_PILIHAN).every((k) => Array.isArray(po.body?.[k])) &&
        po.body.agama[0]?.name === 'Islam' &&
        po.body.pangkatPertamaTambahan.some((x) => x.name === 'CAPEG') &&
        po.body.filter.agama.includes('Konghucu'),
      short(po),
    )
    for (const a of [op, ka, kabag]) {
      const r = await call(a, 'POST', `${M}/sumda-agama`, { code: 'R56OP', name: `${UJI} Operator` })
      check(`${a.username} POST /admin/master/sumda-agama → 403`, r.status === 403, short(r))
    }
    check('anonim GET /admin/master/sumda-dikum → 401', (await call(anon(), 'GET', `${M}/sumda-dikum`)).status === 401)
    for (const s of ['agama', 'dikbang', 'pangkat-pertama', 'pangkatPertamaTambahan']) {
      const r = await call(op, 'POST', `${PER}/opsi/${s}`, { name: `${UJI} Operator` })
      check(`operator POST /personel/opsi/${s} → 400 (bukan SET_OPSI)`, r.status === 400, short(r))
    }
    check(
      'tidak ada pilihan "Operator" tertulis',
      (await sql.query(`SELECT 1 FROM sdl_opsi_dropdown WHERE name LIKE '${UJI} Operator%'`)).rowCount === 0,
    )
    check('Superadmin GET /personel/opsi → 403', (await call(sa, 'GET', `${PER}/opsi`)).status === 403)

    log('\nD. Formulir Master Personel')
    await sql.query(
      `INSERT INTO sdl_opsi_dropdown(set_key,code,name) VALUES ('sumda-dikbang',$1,$2),('sumda-dikum',$3,$4),('sumda-dikpol',$5,$6)`,
      [
        kodeOpsi('DB', `${UJI} DIK A`),
        `${UJI} DIK A`,
        kodeOpsi('DK', `${UJI} S1`),
        `${UJI} S1`,
        kodeOpsi('DP', `${UJI} DIKTUK`),
        `${UJI} DIKTUK`,
      ],
    )
    const dasar = {
      nama: 'Uji R5H56 Form',
      jenis: 'Polri',
      pangkat: 'BRIPTU',
      status: 'Aktif',
      tanggalPensiun: '2060-01-01',
    }
    const luar = await call(op, 'POST', PER, { ...dasar, nrp: N('luar'), dikbangAkhir: `${UJI} TIDAK ADA` })
    check(
      'Dikbang di luar daftar → 400 pilihan_tidak_dikenal',
      luar.status === 400 && luar.body?.error === 'pilihan_tidak_dikenal',
      short(luar),
    )
    const agLuar = await call(op, 'POST', PER, { ...dasar, nrp: N('agluar'), agama: 'Cerai' })
    check(
      'Agama di luar daftar → 400 pilihan_tidak_dikenal',
      agLuar.status === 400 && agLuar.body?.error === 'pilihan_tidak_dikenal',
      short(agLuar),
    )
    const f1 = await call(op, 'POST', PER, {
      ...dasar,
      nrp: N('form1'),
      agama: 'islam',
      dikbangAkhir: `${UJI.toLowerCase()} dik a`,
      dikum: `${UJI} S1`,
      dikpolPertama: `${UJI} DIKTUK`,
    })
    check(
      'agama "islam" → Islam; Dik* kanonik dari daftar',
      f1.status === 201 &&
        f1.body.item.agama === 'Islam' &&
        f1.body.item.dikbangAkhir === `${UJI} DIK A` &&
        f1.body.item.dikum === `${UJI} S1` &&
        f1.body.item.dikpolPertama === `${UJI} DIKTUK`,
      short(f1),
    )
    const pns = { nama: 'Uji R5H56 PNS', jenis: 'PNS', pangkat: 'III/a', status: 'Aktif', tanggalPensiun: '2060-01-01' }
    const cp = await call(op, 'POST', PER, { ...pns, nip: NIP('capeg'), pangkatPertama: 'capeg' })
    check(
      'CAPEG pangkat pertama PNS → 201, tersimpan CAPEG',
      cp.status === 201 && cp.body.item.pangkatPertama === 'CAPEG',
      short(cp),
    )
    const cpPolri = await call(op, 'POST', PER, { ...dasar, nrp: N('cappolri'), pangkatPertama: 'CAPEG' })
    check(
      'CAPEG pangkat pertama Polri → 400 invalid_rank (R3)',
      cpPolri.status === 400 && cpPolri.body?.error === 'invalid_rank',
      short(cpPolri),
    )
    const cpPkt = await call(op, 'POST', PER, { ...pns, nip: NIP('cappkt'), pangkat: 'CAPEG' })
    check(
      'CAPEG sebagai pangkat sekarang → 400 invalid_rank',
      cpPkt.status === 400 && cpPkt.body?.error === 'invalid_rank',
      short(cpPkt),
    )
    // R2: nilai lama di luar daftar boleh dipertahankan, tidak boleh diganti ke nilai lain di luar daftar.
    const id1 = f1.body?.item?.id
    await sql.query("UPDATE sdl_sumda_personel SET dikum='LAMA R5H56', agama='Kejawen' WHERE id=$1::uuid", [id1])
    const cur = (await call(op, 'GET', `${PER}/${id1}`)).body.item
    const tetap = await call(op, 'PATCH', `${PER}/${id1}`, {
      ...dasar,
      nrp: cur.nrp,
      agama: cur.agama,
      dikum: cur.dikum,
      dikbangAkhir: cur.dikbangAkhir,
      dikpolPertama: cur.dikpolPertama,
      version: cur.version,
    })
    check(
      'PATCH dengan nilai lama di luar daftar tanpa diubah → 200 (R2)',
      tetap.status === 200 && tetap.body.item.dikum === 'LAMA R5H56' && tetap.body.item.agama === 'Kejawen',
      short(tetap),
    )
    const ganti = await call(op, 'PATCH', `${PER}/${id1}`, {
      ...dasar,
      nrp: cur.nrp,
      agama: cur.agama,
      dikum: 'LAMA LAIN',
      dikbangAkhir: cur.dikbangAkhir,
      dikpolPertama: cur.dikpolPertama,
      version: tetap.body?.item?.version,
    })
    check(
      'PATCH ke nilai lain di luar daftar → 400',
      ganti.status === 400 && ganti.body?.error === 'pilihan_tidak_dikenal',
      short(ganti),
    )

    log('\nE. Ganti nama pilihan tidak mengubah data personel (R4)')
    const kodeA = kodeOpsi('DB', `${UJI} DIK A`)
    const ren = await call(sa, 'PATCH', `${M}/sumda-dikbang/${kodeA}`, { code: kodeA, name: `${UJI} DIK A BARU` })
    const db1 = (await sql.query('SELECT dikbang_akhir FROM sdl_sumda_personel WHERE id=$1::uuid', [id1])).rows[0]
    check(
      'Superadmin ganti nama → 200; personel tetap nama lama',
      ren.status === 200 && db1?.dikbang_akhir === `${UJI} DIK A`,
      `${short(ren)} ${JSON.stringify(db1)}`,
    )
    const dipakai = await call(sa, 'DELETE', `${M}/sumda-dikum/${kodeOpsi('DK', `${UJI} S1`)}`)
    // dikum personel sudah diganti ke 'LAMA R5H56' di D, jadi pakai dikpol yang masih dipakai.
    const dipakai2 = await call(sa, 'DELETE', `${M}/sumda-dikpol/${kodeOpsi('DP', `${UJI} DIKTUK`)}`)
    check(
      'hapus pilihan yang tidak lagi dipakai → 200; yang masih dipakai → 409 code_in_use',
      dipakai.status === 200 && dipakai2.status === 409 && dipakai2.body?.error === 'code_in_use',
      `${short(dipakai)} | ${short(dipakai2)}`,
    )
    await sql.query('UPDATE sdl_sumda_personel SET deleted_at=now() WHERE id=$1::uuid', [id1])
    const terarsip = await call(sa, 'DELETE', `${M}/sumda-dikpol/${kodeOpsi('DP', `${UJI} DIKTUK`)}`)
    check('dipakai personel terarsip saja → hapus 200', terarsip.status === 200, short(terarsip))

    log('\nF. Impor (K4, K9, K13)')
    const judul = ['NAMA', 'PANGKAT', 'NRP', 'NIP', 'AGAMA', 'PANGKAT PERTAMA', 'DIKBANG AKHIR', 'DIKUM']
    const rows = [
      {
        NAMA: 'Uji R5H56 Impor Satu',
        PANGKAT: 'PENATA/III/C',
        NIP: NIP('imp1'),
        AGAMA: 'PROTESTAN',
        'PANGKAT PERTAMA': 'CAPEG',
        'DIKBANG AKHIR': `${UJI} DIKBANG IMPOR`,
      },
      {
        NAMA: 'Uji R5H56 Impor Dua',
        PANGKAT: 'BRIPTU',
        NRP: N('imp2'),
        AGAMA: 'ISLM',
        'PANGKAT PERTAMA': 'CAPEG',
        'DIKBANG AKHIR': '-',
        DIKUM: 'x',
      },
    ]
    const bytes = berkasImpor(judul, rows)
    const p = await kirimImpor(op, 'mode=pratinjau', bytes)
    const pw = p.body?.peringatan ?? []
    check(
      'pratinjau: 2 baru, 0 galat (CAPEG/ISLM tidak lagi galat)',
      p.status === 200 && p.body.ringkasan.baru === 2 && p.body.ringkasan.galat === 0,
      short(p),
    )
    check(
      'peringatan: AGAMA + PANGKAT PERTAMA (Polri) baris 3, DIKBANG "-" dan DIKUM "x" → pilihan_tidak_sah',
      pw.some((w) => w.baris === 3 && w.kode === 'pilihan_tidak_dikenal' && w.kolom === 'AGAMA') &&
        pw.some((w) => w.baris === 3 && w.kode === 'pilihan_tidak_dikenal' && w.kolom === 'PANGKAT PERTAMA') &&
        pw.some((w) => w.baris === 3 && w.kode === 'pilihan_tidak_sah' && w.kolom === 'DIKBANG AKHIR') &&
        pw.some((w) => w.baris === 3 && w.kode === 'pilihan_tidak_sah' && w.kolom === 'DIKUM') &&
        !pw.some((w) => w.baris === 2) &&
        p.body.ringkasan.peringatan === pw.length,
      JSON.stringify(pw),
    )
    check('peringatan tanpa nilai sel', !JSON.stringify(pw).includes('ISLM'))
    check(
      'masterBaru.dikbang memuat nilai baru; "-" tidak',
      p.body?.masterBaru?.dikbang?.includes(`${UJI} DIKBANG IMPOR`) &&
        !p.body.masterBaru.dikbang.includes('-') &&
        Array.isArray(p.body.masterBaru.dikpol) &&
        Array.isArray(p.body.masterBaru.dikum),
      JSON.stringify(p.body?.masterBaru),
    )
    check('harap tetap 4 angka', /^\d+\.\d+\.\d+\.\d+$/.test(p.body?.harap ?? ''), p.body?.harap)
    sidikUji.push(p.body?.sidik ?? '')
    const s = await kirimImpor(op, `mode=simpan&sidik=${p.body.sidik}&harap=${p.body.harap}`, bytes)
    check(
      'simpan 200: masterBaru.dikbang = 1, peringatan dihitung',
      s.status === 200 && s.body.masterBaru.dikbang === 1 && s.body.peringatan === pw.length,
      short(s),
    )
    const r1 = (
      await sql.query('SELECT agama, pangkat_pertama, dikbang_akhir FROM sdl_sumda_personel WHERE nip=$1', [
        NIP('imp1'),
      ])
    ).rows[0]
    const r2 = (
      await sql.query('SELECT agama, pangkat_pertama, dikbang_akhir, dikum FROM sdl_sumda_personel WHERE nrp=$1', [
        N('imp2'),
      ])
    ).rows[0]
    check(
      'PNS: CAPEG + PROTESTAN→Kristen + Dikbang baru tersimpan',
      r1?.pangkat_pertama === 'CAPEG' && r1.agama === 'Kristen' && r1.dikbang_akhir === `${UJI} DIKBANG IMPOR`,
      JSON.stringify(r1),
    )
    check(
      'Polri: agama/pangkat pertama/Dik* tak sah tidak ditulis',
      r2?.agama === '' && r2.pangkat_pertama === '' && r2.dikbang_akhir === '' && r2.dikum === '',
      JSON.stringify(r2),
    )
    check(
      'Dikbang baru masuk daftar',
      (
        await sql.query("SELECT 1 FROM sdl_opsi_dropdown WHERE set_key='sumda-dikbang' AND name=$1", [
          `${UJI} DIKBANG IMPOR`,
        ])
      ).rowCount === 1,
    )
    const p2 = await kirimImpor(op, 'mode=pratinjau', bytes)
    check(
      'impor ulang: masterBaru kosong, 1 sama (baris PNS)',
      p2.body?.masterBaru?.dikbang?.length === 0 && p2.body.ringkasan.sama >= 1,
      JSON.stringify(p2.body?.ringkasan),
    )

    log('\nG. Review S1/S2: ganti nama lalu impor nama lama; batas pilihan baru per impor')
    const kodeSma = kodeOpsi('DK', `${UJI} SMA`)
    const t = await call(sa, 'POST', `${M}/sumda-dikum`, { code: kodeSma, name: `${UJI} SMA` })
    const g = await call(sa, 'PATCH', `${M}/sumda-dikum/${kodeSma}`, { code: kodeSma, name: `${UJI} SMA Ganti` })
    const bS1 = berkasImpor(
      ['NAMA', 'PANGKAT', 'NRP', 'DIKUM'],
      [{ NAMA: 'Uji R5H56 Ganti Nama', PANGKAT: 'BRIPDA', NRP: N('s1'), DIKUM: `${UJI} SMA` }],
    )
    const pS1 = await kirimImpor(op, 'mode=pratinjau', bS1)
    sidikUji.push(pS1.body?.sidik ?? '')
    const sS1 =
      pS1.status === 200
        ? await kirimImpor(op, `mode=simpan&sidik=${pS1.body.sidik}&harap=${pS1.body.harap}`, bS1)
        : pS1
    const baruS1 = (
      await sql.query("SELECT code FROM sdl_opsi_dropdown WHERE set_key='sumda-dikum' AND name=$1", [`${UJI} SMA`])
    ).rows
    check(
      'S1: pilihan diganti nama, impor nama lama → simpan 200 (bukan 409 master_bentrok), pilihan baru berkode lain',
      t.status === 201 &&
        g.status === 200 &&
        sS1.status === 200 &&
        baruS1.length === 1 &&
        baruS1[0].code !== kodeSma &&
        /^DK[0-9A-F]{12}$/.test(baruS1[0].code),
      `${short(t)} | ${short(g)} | ${short(sS1)} | ${JSON.stringify(baruS1)}`,
    )
    check(
      'S1: pilihan yang diganti nama tidak berubah',
      (await sql.query('SELECT name FROM sdl_opsi_dropdown WHERE set_key=$1 AND code=$2', ['sumda-dikum', kodeSma]))
        .rows[0]?.name === `${UJI} SMA Ganti`,
    )
    const banyak = Array.from({ length: 101 }, (_, i) => ({
      NAMA: `Uji R5H56 Batas ${i}`,
      PANGKAT: 'BRIPDA',
      NRP: N(`lim${i}`),
      DIKUM: `${UJI} BATAS ${String(i).padStart(3, '0')}`,
    }))
    const pB = await kirimImpor(op, 'mode=pratinjau', berkasImpor(['NAMA', 'PANGKAT', 'NRP', 'DIKUM'], banyak))
    const wB = (pB.body?.peringatan ?? []).filter((w) => w.kode === 'pilihan_baru_terlalu_banyak')
    check(
      'S2: 101 Dikum baru → masterBaru.dikum 100, 1 peringatan pilihan_baru_terlalu_banyak di baris terakhir, 0 galat',
      pB.status === 200 &&
        pB.body.masterBaru.dikum.length === 100 &&
        wB.length === 1 &&
        wB[0].baris === 102 &&
        wB[0].kolom === 'DIKUM' &&
        pB.body.ringkasan.galat === 0,
      `${short(pB)} ${JSON.stringify(wB)}`,
    )
    check(
      'S2: pratinjau tidak menulis daftar',
      (await sql.query('SELECT count(*)::int AS n FROM sdl_opsi_dropdown WHERE name LIKE $1', [`${UJI} BATAS%`]))
        .rows[0].n === 0,
    )

    log('\nH. Audit K12')
    const au = (
      await sql.query(
        "SELECT event_key, subject_id, metadata FROM sdl_audit_events WHERE subject_type='master_data' AND created_at >= $1",
        [mulai],
      )
    ).rows
    const ev = new Set(au.map((a) => a.event_key))
    check(
      'audit master_data.create/update/delete tertulis',
      ['master_data.create', 'master_data.update', 'master_data.delete'].every((e) => ev.has(e)),
      JSON.stringify([...ev]),
    )
    check(
      'metadata hanya {set, code}, tanpa nama',
      au.length > 0 &&
        au.every(
          (a) => Object.keys(a.metadata).sort().join() === 'code,set' && !JSON.stringify(a.metadata).includes(UJI),
        ),
    )
    check('ditolak (400/403/409) tidak menulis audit', !au.some((a) => /R56K11|R56OP|R56Z/.test(a.subject_id)))
  } finally {
    await bersihkan()
    await hapusTambahan(sql, potret)
  }
  log(`\n${fail ? `${fail} GAGAL` : 'SEMUA LULUS'}`)
}

main()
  .catch((e) => {
    console.error(e)
    fail++
  })
  .finally(async () => {
    await sql.end()
    await db.close()
    process.exit(fail ? 1 : 0)
  })
