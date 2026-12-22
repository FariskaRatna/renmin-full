import pg from 'pg'

import { HttpClient } from '../harness/client.js'
import { loadConfig } from '../harness/config.js'
import { HarnessDb } from '../harness/db.js'
import { MODUL_EKSPOR } from '../src/modules/subbagsumda/ekspor.js'
import { sel } from '../src/modules/subbagsumda/csv.js'
import { awalanUji, nipUji, nrpUji, sqlNomorUji } from './sumda-nomor-uji.js'

const config = loadConfig()
const db = new HarnessDb(config.databaseUrl)
const sql = new pg.Pool({ connectionString: config.databaseUrl, max: 3, options: '-c timezone=UTC' })
let fail = 0
const log = (...p) => console.log(...p)
const check = (label, ok, detail = '') => {
  if (!ok) fail++
  log(`${ok ? '  OK    ' : '  GAGAL '} ${label}${detail ? ` — ${detail}` : ''}`)
}
const SL = '/api/v1/subbagsumda/satyalancana'
const LAP = '/api/v1/subbagsumda/laporan'
const AWALAN = awalanUji('40')
const N = (label) => nrpUji(AWALAN, label)
const NIP = (label) => nipUji(AWALAN, label)
const BAGIAN = 'R5H40 Bagian Uji'
const TAHUN_ASLI = 2030
const TAHUN_WIB = new Date(Date.now() + 7 * 3600e3).getUTCFullYear()
const T = (() => {
  let t = TAHUN_WIB - 2
  while ((TAHUN_ASLI - t) % 4) t--
  return t
})()
/** Tanggal ditulis untuk T = 2030, digeser ke T (selisih kelipatan 4: 29 Feb tetap sah). */
const th = (s) => `${Number(s.slice(0, 4)) + T - TAHUN_ASLI}${s.slice(4)}`

async function actorFor(username) {
  const id = await db.userIdByUsername(username)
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
  const bytes = Buffer.from(res.bytes)
  const text = bytes.toString('utf8')
  let json = null
  try {
    json = JSON.parse(text)
  } catch {}
  return { status: res.status, body: json, text, bytes, headers: res.headers }
}
const short = (r) => `HTTP ${r.status} ${r.text.slice(0, 240)}`

async function personel(label, actor, v = {}) {
  const x = {
    nrp: N(label),
    nip: null,
    jenis: 'Polri',
    pangkat: 'BRIPKA',
    status: 'Aktif',
    pensiun: th('2060-01-01'),
    dinas: null,
    mds: null,
    sl8: '',
    sl16: '',
    sl24: '',
    sl32: '',
    bagian: '',
    registry: false,
    ...v,
  }
  return (
    await sql.query(
      `INSERT INTO sdl_sumda_personel(nrp,nip,nama,jenis,pangkat,status,tanggal_pensiun,tmt_dinas,tmt_mds,sl_8,sl_16,sl_24,sl_32,unit_kerja,
       source_registry_id,created_by,updated_by)
     VALUES($1,$2,$3,$4,$5,$6,$7::date,$8::date,$9::date,$10,$11,$12,$13,$14,CASE WHEN $15 THEN gen_random_uuid() END,$16,$16)
     RETURNING id::text, version`,
      [
        x.nrp,
        x.nip,
        `Uji SL ${label}`,
        x.jenis,
        x.pangkat,
        x.status,
        x.pensiun,
        x.dinas,
        x.mds,
        x.sl8,
        x.sl16,
        x.sl24,
        x.sl32,
        x.bagian,
        x.registry,
        actor.id,
      ],
    )
  ).rows[0]
}
const master = async (id) =>
  (await sql.query('SELECT sl_8, sl_16, sl_24, sl_32, version, nama FROM sdl_sumda_personel WHERE id=$1::uuid', [id]))
    .rows[0]

async function bersihkan() {
  const pids = (await sql.query(`SELECT id::text FROM sdl_sumda_personel WHERE ${sqlNomorUji(AWALAN)}`)).rows.map(
    (r) => r.id,
  )
  if (!pids.length) return
  const rids = (
    await sql.query('SELECT id::text FROM sdl_sumda_satyalancana WHERE personel_id = ANY($1::uuid[])', [pids])
  ).rows.map((r) => r.id)
  await sql.query('DELETE FROM sdl_sumda_satyalancana_riwayat WHERE sl_id = ANY($1::uuid[])', [rids])
  await sql.query('DELETE FROM sdl_sumda_satyalancana WHERE id = ANY($1::uuid[])', [rids])
  await sql.query(
    `DELETE FROM sdl_audit_events WHERE (subject_type='subbagsumda.satyalancana' AND subject_id = ANY($1::text[]))
    OR (subject_type='subbagsumda.personel' AND subject_id = ANY($2::text[]))`,
    [rids, pids],
  )
  await sql.query('DELETE FROM sdl_sumda_pensiun_tinjau WHERE personel_id = ANY($1::uuid[])', [pids])
  await sql.query('DELETE FROM sdl_sumda_personel WHERE id = ANY($1::uuid[])', [pids])
}

const catat = (p, extra = {}) => ({
  personelId: p.id,
  jenis: 8,
  kepNomor: 'KEP/1/VII/2030',
  kepTanggal: `${T}-07-01`,
  keterangan: '',
  ...extra,
})

async function main() {
  await db.ping()
  log(`\nBackend: ${config.apiBase}`)
  const nama = ['op-subbagsumda', 'staf-subbagsumda', 'kasubbagsumda', 'kabagrenmin']
  const mcp = (
    await sql.query('SELECT username FROM sdl_users WHERE username = ANY($1) AND must_change_password', [nama])
  ).rows
  if (mcp.length)
    throw new Error(`Masih must_change_password: ${mcp.map((r) => r.username).join(', ')}; ganti password dulu.`)
  const [op, staf, ka, kabag] = await Promise.all(nama.map(actorFor))
  await bersihkan()
  let slKabagDicabut = false

  try {
    log(`\nA. Calon per 1 Juli ${T} (K2, K5, K6, K10, R1, R2, R3, R7, R8)`)
    const P = {}
    P.tepat = await personel('TEPAT', op, { dinas: th('2022-07-01'), bagian: BAGIAN }) // T−8 tepat 1 Juli → calon SL8 baru
    P.lewat = await personel('LEWAT', op, { dinas: th('2022-07-02') }) // sehari sesudah → bukan calon
    P.juni = await personel('JUNI', op, { dinas: th('2022-06-30'), pangkat: 'AIPDA' }) // → calon
    P.tg = await personel('TG', op, { dinas: th('2021-07-01') }) // T−9 tepat → tertunggak
    P.br = await personel('BR', op, { dinas: th('2021-07-02') }) // → baru
    P.mds = await personel('MDS', op, { dinas: th('2024-01-01'), mds: th('2021-03-01') })
    P.dua = await personel('DUA', op, { dinas: th('2014-07-01') })
    P.kab = await personel('KAB', op, { dinas: th('2020-02-29') })
    P.ada = await personel('ADA', op, { dinas: th('2014-07-01'), sl8: 'Ada', sl16: 'Sudah' })
    P.r7 = await personel('R7', op, { dinas: th('2014-07-01'), sl16: 'Ada' }) // SL16 ada, SL8 kosong → tanda
    P.pens = await personel('PENS', op, { dinas: th('2022-01-01'), pensiun: th('2030-06-30') })
    P.pns = await personel('PNS', op, {
      nrp: null,
      nip: NIP('PNS'),
      jenis: 'PNS',
      pangkat: 'III/a',
      dinas: th('2010-01-01'),
    })
    P.ta = await personel('TA', op, { dinas: th('2010-01-01'), status: 'Tidak aktif' })
    P.ars = await personel('ARS', op, { dinas: th('2010-01-01') })
    await sql.query('UPDATE sdl_sumda_personel SET deleted_at=now() WHERE id=$1::uuid', [P.ars.id])
    P.jnip = await personel('JNIP', op, {
      nrp: null,
      nip: NIP('JNIP'),
      jenis: null,
      registry: true,
      dinas: th('2010-01-01'),
    })
    P.jnrp = await personel('JNRP', op, { jenis: null, registry: true, dinas: th('2022-01-01') })
    P.kosong = await personel('KOSONG', op)

    const cl = await call(staf, 'GET', `${SL}/calon?tahun=${T}&q=${AWALAN}&size=100`)
    check(`calon → 200, tahun ${T}`, cl.status === 200 && cl.body?.tahun === T, short(cl))
    const items = cl.body?.items ?? []
    const cari = (l, j = 8) => items.find((x) => x.personel.nama === `Uji SL ${l}` && x.jenis === j)
    const ada = (l, j = 8) => Boolean(cari(l, j))
    check('dasar 1 Juli T−8 → calon SL8 baru', cari('TEPAT')?.kategori === 'baru', JSON.stringify(cari('TEPAT')))
    check('dasar 2 Juli T−8 → bukan calon', !ada('LEWAT'))
    check('dasar 30 Juni T−8 → calon', ada('JUNI'))
    check('dasar 1 Juli T−9 → tertunggak', cari('TG')?.kategori === 'tertunggak', cari('TG')?.kategori)
    check('dasar 2 Juli T−9 → baru', cari('BR')?.kategori === 'baru', cari('BR')?.kategori)
    const m = cari('MDS')
    check(
      'TMT MDS mengalahkan TMT pangkat pertama',
      m?.dasar === 'tmt_mds' && m.tanggalDasar === th('2021-03-01') && m.tanggalMemenuhi === th('2029-03-01'),
      JSON.stringify(m),
    )
    check(
      'TEPAT: dasar tmt_pangkat_pertama, memenuhi 1 Juli T, masa dinas 8',
      cari('TEPAT')?.dasar === 'tmt_pangkat_pertama' &&
        cari('TEPAT')?.tanggalMemenuhi === th('2030-07-01') &&
        cari('TEPAT')?.masaDinasTahun === 8,
      JSON.stringify(cari('TEPAT')),
    )
    check(
      'satu orang dua jenis → dua baris (SL8 tertunggak, SL16 baru)',
      cari('DUA', 8)?.kategori === 'tertunggak' && cari('DUA', 16)?.kategori === 'baru',
    )
    check(
      '29 Feb: memenuhi 29 Feb T−2, tetap calon',
      cari('KAB')?.tanggalMemenuhi === th('2028-02-29'),
      JSON.stringify(cari('KAB')),
    )
    check('SL8 Ada / SL16 Sudah → tidak muncul', !ada('ADA', 8) && !ada('ADA', 16))
    check(
      'R7: SL16 Ada, SL8 kosong → calon SL8 bertanda jenisLebihTinggiAda',
      cari('R7', 8)?.jenisLebihTinggiAda === true && !ada('R7', 16) && cari('TEPAT')?.jenisLebihTinggiAda === false,
    )
    check(
      'R8: pensiun sebelum 1 Juli → tetap calon, bertanda',
      cari('PENS')?.pensiunSebelumPatokan === true && cari('TEPAT')?.pensiunSebelumPatokan === false,
    )
    check(
      'PNS, Tidak aktif, terarsip → tidak muncul',
      !items.some((x) => ['Uji SL PNS', 'Uji SL TA', 'Uji SL ARS'].includes(x.personel.nama)),
    )
    check(
      'R1: jenis kosong ber-NIP → bukan calon; jenis kosong ber-NRP → calon',
      !items.some((x) => x.personel.nama === 'Uji SL JNIP') && ada('JNRP'),
    )
    const tanpa = (
      await sql.query(`SELECT count(*)::int AS n FROM sdl_sumda_personel p WHERE p.deleted_at IS NULL AND p.status='Aktif'
      AND coalesce(p.jenis, CASE WHEN nullif(btrim(p.nip),'') IS NOT NULL THEN 'PNS' ELSE 'Polri' END)='Polri' AND coalesce(p.tmt_mds,p.tmt_dinas) IS NULL`)
    ).rows[0].n
    check(
      'R3: tanpa TMT → tidak muncul, dihitung di ringkas.belumAdaTmt',
      !items.some((x) => x.personel.nama === 'Uji SL KOSONG') && cl.body?.ringkas?.belumAdaTmt === tanpa && tanpa >= 1,
      `${cl.body?.ringkas?.belumAdaTmt} vs ${tanpa}`,
    )
    check(
      'ringkas per jenis × kategori berbentuk {8,16,24,32}',
      [8, 16, 24, 32].every(
        (j) => Number.isInteger(cl.body?.ringkas?.[j]?.baru) && Number.isInteger(cl.body?.ringkas?.[j]?.tertunggak),
      ),
    )
    const fj = await call(staf, 'GET', `${SL}/calon?tahun=${T}&q=${AWALAN}&jenis=16&size=100`)
    check(
      'saringan jenis=16',
      fj.status === 200 && fj.body.items.length >= 1 && fj.body.items.every((x) => x.jenis === 16),
    )
    const fk = await call(staf, 'GET', `${SL}/calon?tahun=${T}&q=${AWALAN}&kategori=tertunggak&size=100`)
    check(
      'saringan kategori=tertunggak',
      fk.status === 200 &&
        fk.body.items.every((x) => x.kategori === 'tertunggak') &&
        fk.body.items.some((x) => x.personel.nama === 'Uji SL TG'),
    )
    const fb = await call(staf, 'GET', `${SL}/calon?tahun=${T}&bagian=${encodeURIComponent(BAGIAN)}`)
    check(
      'saringan bagian',
      fb.status === 200 && fb.body.total === 1 && fb.body.items[0]?.personel.nama === 'Uji SL TEPAT',
      short(fb),
    )
    const fp = await call(staf, 'GET', `${SL}/calon?tahun=${T}&q=${AWALAN}&pangkat=AIPDA`)
    check('saringan pangkat', fp.status === 200 && fp.body.total === 1, short(fp))
    const pct = await call(staf, 'GET', `${SL}/calon?tahun=${T}&q=%25`)
    check('q=% tidak membuka seluruh daftar (literal)', pct.status === 200 && pct.body.total === 0, short(pct))
    for (const qs of ['tahun=1999', 'jenis=25', 'kategori=lain', 'asing=1', 'size=7', 'tahun=20300']) {
      const r = await call(staf, 'GET', `${SL}/calon?${qs}`)
      check(`calon ?${qs} → 400`, r.status === 400, short(r))
    }
    const tanpaTahun = await call(staf, 'GET', `${SL}/calon?size=10`)
    const tahunIni = (await sql.query("SELECT extract(year FROM (now() AT TIME ZONE 'Asia/Jakarta')::date)::int AS t"))
      .rows[0].t
    check(
      'tanpa tahun → tahun berjalan WIB',
      tanpaTahun.status === 200 && tanpaTahun.body.tahun === tahunIni,
      short(tanpaTahun),
    )

    log('\nB. Catat penerimaan (K7, K11, K12, R5, R12)')
    const c1 = await call(op, 'POST', SL, catat(P.tepat, { kepNomor: 'KEP/RAHASIA-1', keterangan: 'Catatan rahasia' }))
    const m1 = await master(P.tepat.id)
    check(
      'catat → 201, Master sl_8=Ada, version +1',
      c1.status === 201 && c1.body.master?.sl === 'Ada' && m1.sl_8 === 'Ada' && m1.version === P.tepat.version + 1,
      short(c1),
    )
    check(
      'snapshot register: nama, NRP, bagian, jenis 8',
      c1.body?.item?.nama === 'Uji SL TEPAT' &&
        c1.body.item.nrp === N('TEPAT') &&
        c1.body.item.bagian === BAGIAN &&
        c1.body.item.jenis === 8,
    )
    const rid = c1.body?.item?.id
    const ev = (
      await sql.query(
        `SELECT event_key, metadata FROM sdl_audit_events WHERE (subject_type='subbagsumda.satyalancana' AND subject_id=$1)
      OR (subject_type='subbagsumda.personel' AND subject_id=$2) ORDER BY id`,
        [rid, P.tepat.id],
      )
    ).rows
    const evc = ev.find((e) => e.event_key === 'subbagsumda.satyalancana.create')?.metadata
    const evp = ev.find((e) => e.event_key === 'subbagsumda.personel.update')?.metadata
    check(
      'audit create {jenis, masterDiisi} tanpa nilai',
      evc && Object.keys(evc).sort().join() === 'jenis,masterDiisi' && evc.masterDiisi === true,
      JSON.stringify(evc),
    )
    check('audit personel.update {fields:[sl8]}', JSON.stringify(evp?.fields) === '["sl8"]', JSON.stringify(evp))
    check('audit tanpa nomor Kep/keterangan', !ev.some((e) => /RAHASIA|rahasia/.test(JSON.stringify(e.metadata))))
    const setelah = await call(staf, 'GET', `${SL}/calon?tahun=${T}&q=${N('TEPAT')}`)
    check('setelah dicatat → hilang dari calon', setelah.status === 200 && setelah.body.total === 0, short(setelah))
    const dup = await call(op, 'POST', SL, catat(P.tepat))
    const m1b = await master(P.tepat.id)
    check(
      'K12: catat ganda → 409 duplicate_sl, Master tidak berubah lagi',
      dup.status === 409 && dup.body?.error === 'duplicate_sl' && m1b.version === m1.version,
      short(dup),
    )
    const sudah = await call(op, 'POST', SL, catat(P.ada, { jenis: 16 }))
    const ma = await master(P.ada.id)
    check(
      'R5: sl_16 Sudah → register 201, Master tidak ditimpa, version tetap',
      sudah.status === 201 && sudah.body.master === null && ma.sl_16 === 'Sudah' && ma.version === P.ada.version,
      short(sudah),
    )
    const rSudah = (
      await sql.query('SELECT master_diisi FROM sdl_sumda_satyalancana_riwayat WHERE sl_id=$1::uuid', [
        sudah.body?.item?.id,
      ])
    ).rows[0]
    check('riwayat catat master_diisi=false', rSudah?.master_diisi === false)
    const blm = await call(op, 'POST', SL, catat(P.lewat))
    const blmSisa = (
      await sql.query('SELECT count(*)::int AS n FROM sdl_sumda_satyalancana WHERE personel_id=$1::uuid', [P.lewat.id])
    ).rows[0].n
    check(
      'K11: dasar + 8 > 1 Juli tahun Kep → 400 belum_memenuhi, tanpa sisa',
      blm.status === 400 &&
        blm.body?.error === 'belum_memenuhi' &&
        blmSisa === 0 &&
        (await master(P.lewat.id)).sl_8 === '',
      short(blm),
    )
    const okBerikut = await call(op, 'POST', SL, catat(P.lewat, { kepTanggal: th('2031-01-15') }))
    check('K11: Kep tahun berikutnya → 201', okBerikut.status === 201, short(okBerikut))
    // Review R5H40 S1: tanggal Kep > hari ini (WIB) + 30 hari → 400 kep_masa_depan, tanpa sisa; tepat +30 hari masih boleh.
    const tglWib = async (hari) =>
      (await sql.query(`SELECT ((now() AT TIME ZONE 'Asia/Jakarta')::date + $1::int)::text AS d`, [hari])).rows[0].d
    const depan = await call(op, 'POST', SL, catat(P.br, { kepTanggal: await tglWib(31) }))
    check(
      'S1: Kep hari ini + 31 hari → 400 kep_masa_depan, Master tetap',
      depan.status === 400 &&
        depan.body?.error === 'kep_masa_depan' &&
        (await master(P.br.id)).sl_8 === '' &&
        (await sql.query('SELECT count(*)::int AS n FROM sdl_sumda_satyalancana WHERE personel_id=$1::uuid', [P.br.id]))
          .rows[0].n === 0,
      short(depan),
    )
    check(
      'S1: Kep tahun 2099 → 400 kep_masa_depan',
      (await call(op, 'POST', SL, catat(P.br, { kepTanggal: '2099-07-01' }))).body?.error === 'kep_masa_depan',
    )
    const tnp = await call(op, 'POST', SL, catat(P.kosong, { kepTanggal: th('1990-01-01') }))
    check('K11: tanpa dasar hitung → 201 (data lama)', tnp.status === 201, short(tnp))
    check('PNS → 400 bukan_polri', (await call(op, 'POST', SL, catat(P.pns))).body?.error === 'bukan_polri')
    check(
      'jenis kosong ber-NIP → 400 bukan_polri',
      (await call(op, 'POST', SL, catat(P.jnip))).body?.error === 'bukan_polri',
    )
    const ta = await call(op, 'POST', SL, catat(P.ta))
    check('R12: personel Tidak aktif boleh dicatat → 201', ta.status === 201, short(ta))
    const ars = await call(op, 'POST', SL, catat(P.ars))
    check(
      'personel terarsip → 409 personel_terarsip',
      ars.status === 409 && ars.body?.error === 'personel_terarsip',
      short(ars),
    )
    const tiada = await call(op, 'POST', SL, catat({ id: '00000000-0000-4000-8000-000000000000' }))
    check('personel tidak ada → 404', tiada.status === 404, short(tiada))
    const salah = [
      ['jenis 25', { jenis: 25 }],
      ['jenis "8" (string)', { jenis: '8' }],
      ['personelId bukan UUID', { personelId: 'abc' }],
      ['kepNomor kosong', { kepNomor: '  ' }],
      ['kepTanggal kosong', { kepTanggal: '' }],
      ['kepTanggal 30 Feb', { kepTanggal: th('2030-02-30') }],
      ['kepNomor zero-width', { kepNomor: 'KEP​1' }],
      ['keterangan U+202E', { keterangan: 'a‮b' }],
      ['kepNomor NUL', { kepNomor: 'KEP\u00001' }],
      ['keterangan 201 karakter', { keterangan: 'x'.repeat(201) }],
      ['kunci asing sl8', { sl8: 'Ada' }],
    ]
    for (const [label, extra] of salah) {
      const r = await call(op, 'POST', SL, catat(P.juni, extra))
      check(`${label} → 400`, r.status === 400, short(r))
    }
    const proto = await call(
      op,
      'POST',
      SL,
      JSON.parse(
        `{"personelId":"${P.juni.id}","jenis":8,"kepNomor":"K","kepTanggal":"${T}-07-01","__proto__":{"x":1}}`,
      ),
    )
    check('kunci __proto__ → 400', proto.status === 400, short(proto))
    check('Juni belum tersentuh oleh isian salah', (await master(P.juni.id)).sl_8 === '')

    log('\nC. Detail, koreksi, dan arsip (K12)')
    const dt = await call(kabag, 'GET', `${SL}/${rid}`)
    check(
      'detail → 200, personel.sl Ada, riwayat catat',
      dt.status === 200 && dt.body.personel?.sl === 'Ada' && dt.body.riwayat?.[0]?.peristiwa === 'catat',
      short(dt),
    )
    check('id bukan UUID → 404', (await call(kabag, 'GET', `${SL}/bukan-uuid`)).status === 404)
    const ko = await call(op, 'PATCH', `${SL}/${rid}`, {
      kepNomor: 'KEP/2/VII/2030',
      kepTanggal: `${T}-07-01`,
      keterangan: 'Koreksi rahasia',
      version: 1,
    })
    check(
      'koreksi → 200, version 2',
      ko.status === 200 && ko.body.item.version === 2 && ko.body.item.kepNomor === 'KEP/2/VII/2030',
      short(ko),
    )
    const rk = (
      await sql.query(
        "SELECT fields FROM sdl_sumda_satyalancana_riwayat WHERE sl_id=$1::uuid AND peristiwa='koreksi'",
        [rid],
      )
    ).rows[0]
    check(
      'riwayat koreksi hanya nama field',
      JSON.stringify(rk?.fields) === '["kepNomor","keterangan"]',
      JSON.stringify(rk),
    )
    const basi = await call(op, 'PATCH', `${SL}/${rid}`, {
      kepNomor: 'X',
      kepTanggal: `${T}-07-01`,
      keterangan: '',
      version: 1,
    })
    check(
      'versi basi → 409 version_conflict',
      basi.status === 409 && basi.body?.error === 'version_conflict',
      short(basi),
    )
    const ubahJenis = await call(op, 'PATCH', `${SL}/${rid}`, {
      kepNomor: 'X',
      kepTanggal: `${T}-07-01`,
      keterangan: '',
      version: 2,
      jenis: 16,
    })
    check('PATCH jenis → 400', ubahJenis.status === 400, short(ubahJenis))
    const patchDepan = await call(op, 'PATCH', `${SL}/${rid}`, {
      kepNomor: 'X',
      kepTanggal: await tglWib(31),
      keterangan: '',
      version: 2,
    })
    check(
      'S1: PATCH tanggal Kep ke hari ini + 31 hari → 400 kep_masa_depan',
      patchDepan.status === 400 && patchDepan.body?.error === 'kep_masa_depan',
      short(patchDepan),
    )
    const mundur = await call(op, 'PATCH', `${SL}/${rid}`, {
      kepNomor: 'X',
      kepTanggal: th('2029-07-01'),
      keterangan: '',
      version: 2,
    })
    check(
      'K11 saat PATCH: tahun Kep mundur ke T−1 → 400 belum_memenuhi',
      mundur.status === 400 && mundur.body?.error === 'belum_memenuhi',
      short(mundur),
    )
    const tanpaCsrf = await call(op, 'DELETE', `${SL}/${rid}?version=2`, undefined, { withCsrf: false })
    check(
      'F: DELETE tanpa CSRF → 403, tetap aktif',
      tanpaCsrf.status === 403 && (await call(op, 'GET', `${SL}/${rid}`)).status === 200,
    )
    const pTanpaCsrf = await call(
      op,
      'PATCH',
      `${SL}/${rid}`,
      { kepNomor: 'Y', kepTanggal: `${T}-07-01`, keterangan: '', version: 2 },
      { withCsrf: false },
    )
    check('F: PATCH tanpa CSRF → 403', pTanpaCsrf.status === 403)
    const nPost = (
      await sql.query('SELECT count(*)::int AS n FROM sdl_sumda_satyalancana WHERE personel_id=$1::uuid', [P.juni.id])
    ).rows[0].n
    const postTanpa = await call(op, 'POST', SL, catat(P.juni), { withCsrf: false })
    check(
      'F: POST tanpa CSRF → 403, tanpa baris',
      postTanpa.status === 403 &&
        (
          await sql.query('SELECT count(*)::int AS n FROM sdl_sumda_satyalancana WHERE personel_id=$1::uuid', [
            P.juni.id,
          ])
        ).rows[0].n === nPost,
    )
    check('arsip version basi → 409', (await call(op, 'DELETE', `${SL}/${rid}?version=1`)).status === 409)
    const del = await call(op, 'DELETE', `${SL}/${rid}?version=2`)
    check('arsip → 204, Master tetap Ada', del.status === 204 && (await master(P.tepat.id)).sl_8 === 'Ada', short(del))
    check('setelah arsip: detail 404', (await call(op, 'GET', `${SL}/${rid}`)).status === 404)
    const lagi = await call(op, 'POST', SL, catat(P.tepat, { kepNomor: 'KEP/3' }))
    check(
      'setelah arsip (personel, jenis) boleh dicatat lagi; Master tidak diisi ulang',
      lagi.status === 201 && lagi.body.master === null,
      short(lagi),
    )

    log('\nD. Rekap (K13, R9)')
    await call(op, 'POST', SL, catat(P.juni))
    await call(op, 'POST', SL, catat(P.dua, { jenis: 16, kepTanggal: th('2031-02-01') }))
    // R9: kolom Master dikosongkan lagi setelah dicatat → registerTanpaMaster.
    await sql.query("UPDATE sdl_sumda_personel SET sl_8='' WHERE id=$1::uuid", [P.juni.id])
    const rek = await call(kabag, 'GET', `${SL}/rekap?tahun=${T}`)
    const reg = (
      await sql.query(
        `SELECT jenis, extract(year FROM kep_tanggal)::int AS t, count(*)::int AS n FROM sdl_sumda_satyalancana
      WHERE deleted_at IS NULL AND extract(year FROM kep_tanggal) BETWEEN $1 AND $2 GROUP BY 1, 2`,
        [T - 1, T + 1],
      )
    ).rows
    const harap = [8, 16, 24, 32].map((j) =>
      [T - 1, T, T + 1].map((t) => reg.find((r) => r.jenis === j && r.t === t)?.n ?? 0),
    )
    check(
      'rekap → 200, tahun [T−1,T,T+1]',
      rek.status === 200 && JSON.stringify(rek.body.tahun) === JSON.stringify([T - 1, T, T + 1]),
      short(rek),
    )
    check(
      'rekap per jenis × tahun Kep = isi register aktif',
      JSON.stringify(rek.body?.perJenis?.map((x) => x.perTahun)) === JSON.stringify(harap),
      `${JSON.stringify(rek.body?.perJenis?.map((x) => x.perTahun))} vs ${JSON.stringify(harap)}`,
    )
    check(
      'rekap SL8 T ≥ 3 (TEPAT ulang, JUNI, TA) dan SL16 T+1 ≥ 1',
      rek.body?.perJenis?.[0]?.perTahun?.[1] >= 3 && rek.body?.perJenis?.[1]?.perTahun?.[2] >= 1,
    )
    const calonT = await call(kabag, 'GET', `${SL}/calon?tahun=${T}&size=10`)
    check(
      'rekap.calon = ringkas tab Calon',
      JSON.stringify(rek.body?.calon) ===
        JSON.stringify(Object.fromEntries([8, 16, 24, 32].map((j) => [j, calonT.body?.ringkas?.[j]]))),
    )
    const sel8 = (
      await sql.query(`SELECT
        (SELECT count(*)::int FROM sdl_sumda_personel p WHERE p.deleted_at IS NULL AND p.sl_8<>''
           AND NOT EXISTS(SELECT 1 FROM sdl_sumda_satyalancana r WHERE r.personel_id=p.id AND r.jenis=8 AND r.deleted_at IS NULL)) AS tk,
        (SELECT count(*)::int FROM sdl_sumda_satyalancana r JOIN sdl_sumda_personel p ON p.id=r.personel_id
           WHERE r.deleted_at IS NULL AND r.jenis=8 AND p.sl_8='') AS tm`)
    ).rows[0]
    check(
      'tanpaCatatanKep[8] dan registerTanpaMaster[8] sesuai SQL; R9 terhitung',
      rek.body?.tanpaCatatanKep?.[8] === sel8.tk && rek.body?.registerTanpaMaster?.[8] === sel8.tm && sel8.tm >= 1,
      JSON.stringify(sel8),
    )
    check(
      'JUNI (Master dikosongkan) tetap tidak muncul di calon',
      (await call(staf, 'GET', `${SL}/calon?tahun=${T}&q=${N('JUNI')}`)).body?.total === 0,
    )
    check('rekap ?asing=1 → 400', (await call(kabag, 'GET', `${SL}/rekap?asing=1`)).status === 400)
    const daftar = await call(kabag, 'GET', `${SL}?tahun=${T}&jenis=8&q=${AWALAN}`)
    check(
      'register: saringan tahun Kep + jenis + q',
      daftar.status === 200 &&
        daftar.body.items.length >= 3 &&
        daftar.body.items.every((x) => x.jenis === 8 && x.kepTanggal.startsWith(`${T}`)),
      short(daftar),
    )
    const qKep = await call(kabag, 'GET', `${SL}?q=KEP%2F3`)
    check(
      'register: q mencari nomor Kep',
      qKep.status === 200 && qKep.body.items.some((x) => x.nama === 'Uji SL TEPAT'),
      short(qKep),
    )

    log('\nE. Ekspor, dashboard, capabilities (K14, R4, R6)')
    await sql.query(
      "UPDATE sdl_sumda_satyalancana SET kep_nomor='=1+1' WHERE personel_id=$1::uuid AND deleted_at IS NULL",
      [P.juni.id],
    )
    const ek = await call(ka, 'GET', `${LAP}/ekspor/satyalancana?tahun=${T}&jenis=8`)
    const bc = ek.bytes.subarray(3).toString('utf8').split('\r\n')
    check(
      'CSV satyalancana: header persis',
      ek.status === 200 && bc[0] === MODUL_EKSPOR.satyalancana.header.map(sel).join(';'),
      bc[0],
    )
    check(
      'CSV satyalancana: sel =1+1 dinetralkan, jenis berlabel',
      bc.some((l) => l.includes(N('JUNI')) && l.includes(`"'=1+1"`) && l.includes('"SL 8"')),
      bc.slice(1, 4).join(' | '),
    )
    const ec = await call(ka, 'GET', `${LAP}/ekspor/satyalancana-calon?tahun=${T}&kategori=tertunggak`)
    const bcc = ec.bytes.subarray(3).toString('utf8').split('\r\n')
    check(
      'CSV satyalancana-calon: header persis, baris TG tertunggak',
      ec.status === 200 &&
        bcc[0] === MODUL_EKSPOR['satyalancana-calon'].header.map(sel).join(';') &&
        bcc.some((l) => l.includes(N('TG')) && l.includes('"Tertunggak"')),
      bcc[0],
    )
    check('ekspor jenis=25 → 400', (await call(ka, 'GET', `${LAP}/ekspor/satyalancana?jenis=25`)).status === 400)
    check('operator (tanpa laporan.export) → 403', (await call(op, 'GET', `${LAP}/ekspor/satyalancana`)).status === 403)
    const lc = (await call(ka, 'GET', `${LAP}/capabilities`)).body
    check(
      'laporan/capabilities: 21 modul (R5H42 +2, R5H46 +1), satyalancana & satyalancana-calon true',
      Object.keys(lc?.modul ?? {}).length === 21 &&
        lc.modul.satyalancana === true &&
        lc.modul['satyalancana-calon'] === true,
      JSON.stringify(lc?.modul),
    )
    const dk = (await call(ka, 'GET', '/api/v1/subbagsumda/dashboard')).body?.totals
    const calonIni = (await call(ka, 'GET', `${SL}/calon?size=10`)).body?.total
    check(
      'dashboard slCalon = total calon tahun berjalan',
      Number.isInteger(dk?.slCalon) && dk.slCalon === calonIni,
      `${dk?.slCalon} vs ${calonIni}`,
    )
    const cap = {}
    for (const a of [op, staf, ka, kabag]) cap[a.username] = (await call(a, 'GET', `${SL}/capabilities`)).body
    check(
      'capabilities op: R/M, tanpa ekspor',
      cap['op-subbagsumda']?.canRead && cap['op-subbagsumda'].canManage && !cap['op-subbagsumda'].canExport,
      JSON.stringify(cap['op-subbagsumda']),
    )
    check('capabilities staf: R/M', cap['staf-subbagsumda']?.canRead && cap['staf-subbagsumda'].canManage)
    check(
      'capabilities kasubbag: semua, jenis [8,16,24,32], patokan 07-01',
      ['canRead', 'canManage', 'canExport'].every((k) => cap.kasubbagsumda?.[k]) &&
        JSON.stringify(cap.kasubbagsumda.jenis) === '[8,16,24,32]' &&
        cap.kasubbagsumda.patokan === '07-01' &&
        cap.kasubbagsumda.tahunIni === tahunIni,
    )
    check(
      'capabilities kabag: baca + ekspor, tanpa manage',
      cap.kabagrenmin?.canRead && !cap.kabagrenmin.canManage && cap.kabagrenmin.canExport,
      JSON.stringify(cap.kabagrenmin),
    )
    const kabPost = await call(kabag, 'POST', SL, catat(P.br))
    check('kabag (read saja) POST → 403', kabPost.status === 403, short(kabPost))
    await sql.query(
      "DELETE FROM sdl_role_permissions WHERE role_key='br_kabagrenmin' AND permission_key='subbagsumda.sl.read'",
    )
    slKabagDicabut = true
    const dkb = (await call(kabag, 'GET', '/api/v1/subbagsumda/dashboard')).body?.totals
    check('dashboard tanpa sl.read: slCalon null (bukan nol)', dkb && dkb.slCalon === null, JSON.stringify(dkb))
    check(
      'tanpa sl.read: modul ekspor false, GET calon/register/rekap 403',
      (await call(kabag, 'GET', `${LAP}/capabilities`)).body?.modul?.satyalancana === false &&
        (await call(kabag, 'GET', `${SL}/calon`)).status === 403 &&
        (await call(kabag, 'GET', SL)).status === 403 &&
        (await call(kabag, 'GET', `${SL}/rekap`)).status === 403,
    )
    await sql.query(
      "INSERT INTO sdl_role_permissions(role_key,permission_key) VALUES('br_kabagrenmin','subbagsumda.sl.read') ON CONFLICT DO NOTHING",
    )
    slKabagDicabut = false
  } finally {
    if (slKabagDicabut)
      await sql.query(
        "INSERT INTO sdl_role_permissions(role_key,permission_key) VALUES('br_kabagrenmin','subbagsumda.sl.read') ON CONFLICT DO NOTHING",
      )
    await bersihkan()
    await db.revokeMintedSessions().catch(() => {})
  }

  log(`\n${fail ? `GAGAL: ${fail} pemeriksaan` : 'LULUS: semua pemeriksaan'}\n`)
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
