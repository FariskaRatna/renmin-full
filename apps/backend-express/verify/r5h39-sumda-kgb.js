import pg from 'pg'

import { HttpClient } from '../harness/client.js'
import { loadConfig } from '../harness/config.js'
import { HarnessDb } from '../harness/db.js'
import { buildXlsx } from '../src/http/xlsx.js'
import { bacaXlsx } from '../src/http/xlsx-baca.js'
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
const KGB = '/api/v1/subbagsumda/kgb'
const PER = '/api/v1/subbagsumda/personel'
const LAP = '/api/v1/subbagsumda/laporan'
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const AWALAN = awalanUji('39')
const N = (label) => nrpUji(AWALAN, label)
const NIP = (label) => nipUji(AWALAN, label)
const BAGIAN = 'R5H39 Bagian Uji'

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
const kirim = (a, qs, bytes, path = `${KGB}/impor`) =>
  call(a, 'POST', `${path}?${qs}`, undefined, {
    multipart: [{ name: 'file', filename: 'rakap-kgb.xlsx', contentType: XLSX_TYPE, bytes }],
  })
const pratinjau = (a, bytes) => kirim(a, 'mode=pratinjau', bytes)
const simpan = (a, bytes, p) => kirim(a, `mode=simpan&sidik=${p.sidik}&harap=${p.harap}`, bytes)
const JUDUL = [
  'NO',
  'NAMA',
  'PANGKAT',
  'NRP',
  'TANGGAL LAHIR',
  'GAJI POKOK',
  'GAJI TERBARU',
  'KGB',
  'TMT',
  'KGB BERIKUTNYA',
  'BAGIAN',
  'NO KEP GAJI',
  'TGL KEP GAJI',
  'KET',
  'WAKTU PENGAJUAN',
]
const rakap = (rows) =>
  buildXlsx([
    {
      name: '2025-2026',
      rows: [['RAKAP DAFTAR KGB YANG SUDAH SELESAI'], JUDUL.map((v) => ({ v, bold: true })), ...rows],
    },
  ])
const serial = (y, m, d) => (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000

/** Personel uji lewat SQL: TMT KGB dan tanggal pensiun bebas diatur (formulir tidak mewajibkan tanggal 1). */
async function personel(label, actor, v = {}) {
  const x = {
    nrp: N(label),
    nip: null,
    jenis: 'Polri',
    pangkat: 'BRIPKA',
    status: 'Aktif',
    pensiun: '2050-01-01',
    tmt: null,
    kgb: '8',
    bagian: '',
    ...v,
  }
  return (
    await sql.query(
      `INSERT INTO sdl_sumda_personel(nrp,nip,nama,jenis,pangkat,status,tanggal_pensiun,tmt_kgb,kgb,unit_kerja,created_by,updated_by)
     VALUES($1,$2,$3,$4,$5,$6,$7::date,$8::date,$9,$10,$11,$11) RETURNING id::text, version`,
      [x.nrp, x.nip, `Uji KGB ${label}`, x.jenis, x.pangkat, x.status, x.pensiun, x.tmt, x.kgb, x.bagian, actor.id],
    )
  ).rows[0]
}
const master = async (id) =>
  (
    await sql.query(
      'SELECT tmt_kgb::text AS tmt, kgb, version, nama, status FROM sdl_sumda_personel WHERE id=$1::uuid',
      [id],
    )
  ).rows[0]
const hariIni = async (geser) =>
  (await sql.query(`SELECT ((now() AT TIME ZONE 'Asia/Jakarta')::date + $1::int)::text AS d`, [geser])).rows[0].d

async function bersihkan() {
  const pids = (await sql.query(`SELECT id::text FROM sdl_sumda_personel WHERE ${sqlNomorUji(AWALAN)}`)).rows.map(
    (r) => r.id,
  )
  if (!pids.length) return
  const kids = (
    await sql.query('SELECT id::text FROM sdl_sumda_kgb WHERE personel_id = ANY($1::uuid[])', [pids])
  ).rows.map((r) => r.id)
  await sql.query('DELETE FROM sdl_sumda_kgb_riwayat WHERE kgb_id = ANY($1::uuid[])', [kids])
  await sql.query('DELETE FROM sdl_sumda_kgb WHERE id = ANY($1::uuid[])', [kids])
  const cids = (
    await sql.query('SELECT id::text FROM sdl_sumda_karier WHERE personel_id = ANY($1::uuid[])', [pids])
  ).rows.map((r) => r.id)
  await sql.query('DELETE FROM sdl_sumda_karier WHERE id = ANY($1::uuid[])', [cids])
  await sql.query(
    `DELETE FROM sdl_audit_events WHERE (subject_type='subbagsumda.kgb' AND subject_id = ANY($1::text[]))
    OR (subject_type='subbagsumda.personel' AND subject_id = ANY($2::text[])) OR (subject_type='subbagsumda.karier' AND subject_id = ANY($3::text[]))`,
    [kids, pids, cids],
  )
  await sql.query('DELETE FROM sdl_sumda_pensiun_tinjau WHERE personel_id = ANY($1::uuid[])', [pids])
  await sql.query('DELETE FROM sdl_sumda_personel WHERE id = ANY($1::uuid[])', [pids])
}

const isi = (p, extra = {}) => ({
  personelId: p.id,
  pangkatGolongan: 'BRIPKA',
  bagian: '',
  tmt: '2026-03-01',
  mkg: 8,
  gajiLama: 3123400,
  gajiBaru: 3223400,
  kepDari: 'KAPOLDA',
  kepNomor: 'KEP/1/III/2026',
  kepTanggal: '2026-02-10',
  kepTmt: '2026-03-01',
  kepMkg: '8 TAHUN',
  berikutnya: '2028-03-01',
  sudahMaksimal: false,
  skGajiNomor: 'SKG/1',
  skGajiTanggal: '2026-02-15',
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
  let kgbKabagDicabut = false

  try {
    log('\nA. Jadwal (K7, R1, R2)')
    const [d0, d90, d91, dm1, d60, dm30] = await Promise.all([0, 90, 91, -1, 60, -30].map(hariIni))
    const P = {}
    P.j0 = await personel('J0', op, { tmt: d0 })
    P.j90 = await personel('J90', op, { tmt: d90, bagian: BAGIAN })
    P.j91 = await personel('J91', op, { tmt: d91, pangkat: 'AIPDA' })
    P.jm1 = await personel('JM1', op, { tmt: dm1 })
    P.max = await personel('JMAX', op, { tmt: d60, kgb: 'sudah  maksimal' })
    P.ta = await personel('JTA', op, { tmt: d60, status: 'Tidak aktif' })
    P.ars = await personel('JARS', op, { tmt: d60 })
    await sql.query('UPDATE sdl_sumda_personel SET deleted_at=now() WHERE id=$1::uuid', [P.ars.id])
    P.nul = await personel('JNULL', op)
    P.tc = await personel('JTC', op, { tmt: `${dm30.slice(0, 8)}01` })
    P.mp = await personel('JMP', op, { tmt: d60 })
    await sql.query(
      "UPDATE sdl_sumda_personel SET tanggal_pensiun=(tmt_kgb + interval '5 months')::date WHERE id=$1::uuid",
      [P.mp.id],
    )
    P.m7 = await personel('JM7', op, { tmt: d60 })
    await sql.query(
      "UPDATE sdl_sumda_personel SET tanggal_pensiun=(tmt_kgb + interval '7 months')::date WHERE id=$1::uuid",
      [P.m7.id],
    )
    P.sp = await personel('JSP', op, { tmt: d60 })
    await sql.query(
      "UPDATE sdl_sumda_personel SET tanggal_pensiun=(tmt_kgb - interval '1 month')::date WHERE id=$1::uuid",
      [P.sp.id],
    )
    P.nip = await personel('JNIP', op, { nrp: null, nip: NIP('JNIP'), jenis: 'PNS', pangkat: 'III/a', tmt: d60 })
    // Register (personel, tmt_kgb) -> tercatat, bukan terlewat (R2). Disisipkan lewat SQL; POST diuji di B.
    await sql.query(
      `INSERT INTO sdl_sumda_kgb(personel_id,nama,nrp,jenis,pangkat_kode,pangkat_golongan,tmt,mkg_tahun,gaji_lama,gaji_baru,berikutnya,sumber,created_by,updated_by)
      SELECT id,nama,nrp,'Polri','BRIPKA','BRIPKA',tmt_kgb,8,3000000,3100000,tmt_kgb + interval '2 years','manual',$2,$2 FROM sdl_sumda_personel WHERE id=$1::uuid`,
      [P.tc.id, op.id],
    )

    const jd = await call(staf, 'GET', `${KGB}/jadwal?q=${AWALAN}&size=100`)
    check('jadwal → 200', jd.status === 200, short(jd))
    const by = new Map((jd.body?.items ?? []).map((x) => [x.personel.nama, x]))
    const st = (l) => by.get(`Uji KGB ${l}`)?.status
    check('TMT hari ini → jatuh_tempo', st('J0') === 'jatuh_tempo', st('J0'))
    check('TMT +90 → jatuh_tempo', st('J90') === 'jatuh_tempo', st('J90'))
    check('TMT +91 → akan_datang', st('J91') === 'akan_datang', st('J91'))
    check('TMT −1 → terlewat', st('JM1') === 'terlewat', st('JM1'))
    check(
      'SUDAH MAKSIMAL (beda spasi/huruf), Tidak aktif, terarsip tidak tampil',
      !by.has('Uji KGB JMAX') && !by.has('Uji KGB JTA') && !by.has('Uji KGB JARS'),
    )
    check('tanpa TMT → belum_ada_tmt', st('JNULL') === 'belum_ada_tmt', st('JNULL'))
    check(
      'R2: ada register (personel, tmt) → tercatat',
      st('JTC') === 'tercatat' && by.get('Uji KGB JTC').sudahTercatat === true,
      st('JTC'),
    )
    check(
      'R1: TMT 5 bulan sebelum pensiun → menjelangPensiun',
      by.get('Uji KGB JMP')?.menjelangPensiun === true && !by.get('Uji KGB JMP').setelahPensiun,
    )
    check('R1: TMT 7 bulan sebelum pensiun → tanpa tanda', by.get('Uji KGB JM7')?.menjelangPensiun === false)
    check(
      'R1: TMT setelah pensiun → setelahPensiun',
      by.get('Uji KGB JSP')?.setelahPensiun === true && !by.get('Uji KGB JSP').menjelangPensiun,
    )
    const u = by.get('Uji KGB J91')?.usulan
    check(
      'usulan = TMT + 2 tahun, MKG + 2',
      u && u.berikutnya === `${Number(d91.slice(0, 4)) + 2}${d91.slice(4)}` && u.mkgBerikutnya === 10,
      JSON.stringify(u),
    )
    check(
      'urutan: tercatat paling bawah',
      jd.body.items.at(-1)?.personel.nama === 'Uji KGB JTC' ||
        jd.body.items.findIndex((x) => x.status === 'tercatat') >
          jd.body.items.findIndex((x) => x.status === 'terlewat'),
    )
    let ringkasCocok = true
    for (const s of ['terlewat', 'jatuh_tempo', 'akan_datang', 'tercatat', 'belum_ada_tmt']) {
      const r = await call(staf, 'GET', `${KGB}/jadwal?status=${s}&size=10`)
      if (r.body?.total !== jd.body.ringkas[s]) ringkasCocok = false
    }
    check('ringkas = total per status (tanpa saringan)', ringkasCocok, JSON.stringify(jd.body.ringkas))
    const saring = async (qs) =>
      (await call(staf, 'GET', `${KGB}/jadwal?q=${AWALAN}&size=100&${qs}`)).body?.items
        ?.map((x) => x.personel.nama.replace('Uji KGB ', ''))
        .sort()
        .join(',')
    check('saring status=terlewat', (await saring('status=terlewat')) === 'JM1', await saring('status=terlewat'))
    check('saring bagian', (await saring(`bagian=${encodeURIComponent(BAGIAN)}`)) === 'J90')
    check('saring pangkat', (await saring('pangkat=AIPDA')) === 'J91')
    check('saring bulan', ((await saring(`bulan=${d91.slice(0, 7)}`)) ?? '').split(',').includes('J91'))
    check('saring tanda=menjelang_pensiun', (await saring('tanda=menjelang_pensiun')) === 'JMP')
    const qn = await call(staf, 'GET', `${KGB}/jadwal?q=${NIP('JNIP').slice(-10)}`)
    check(
      'q menemukan NIP',
      qn.body?.items?.some((x) => x.personel.nip === NIP('JNIP')),
      short(qn),
    )
    check('q=% tidak membuka seluruh daftar', (await call(staf, 'GET', `${KGB}/jadwal?q=%25`)).body?.total === 0)
    check('kunci query asing → 400', (await call(staf, 'GET', `${KGB}/jadwal?urut=nama`)).status === 400)
    check(
      'status tak dikenal / size 7 → 400',
      (await call(staf, 'GET', `${KGB}/jadwal?status=x`)).status === 400 &&
        (await call(staf, 'GET', `${KGB}/jadwal?size=7`)).status === 400,
    )

    log('\nB. Catat KGB selesai (K2, K8, K9, R3–R5)')
    const kb = await personel('KB', op, { tmt: '2026-03-01' })
    const c1 = await call(
      op,
      'POST',
      KGB,
      isi(kb, { perbaruiMaster: { tmtKgb: '2028-03-01', kgb: '10', personelVersion: kb.version } }),
    )
    const mk = await master(kb.id)
    check(
      'catat + perbaruiMaster → 201, Master maju, version+1',
      c1.status === 201 &&
        mk.tmt === '2028-03-01' &&
        mk.kgb === '10' &&
        mk.version === kb.version + 1 &&
        c1.body.master?.version === mk.version,
      short(c1),
    )
    check(
      'snapshot nama/nomor dari Master, sumber manual',
      c1.body?.item?.nama === 'Uji KGB KB' && c1.body.item.nrp === N('KB') && c1.body.item.sumber === 'manual',
    )
    const au = (
      await sql.query(
        "SELECT metadata FROM sdl_audit_events WHERE event_key='subbagsumda.personel.update' AND subject_id=$1 ORDER BY id DESC LIMIT 1",
        [kb.id],
      )
    ).rows[0]?.metadata
    check(
      'audit personel.update fields [tmtKgb,kgb] tanpa nilai',
      JSON.stringify(au?.fields) === '["tmtKgb","kgb"]' && !JSON.stringify(au).includes('2028'),
      JSON.stringify(au),
    )
    const ak =
      (
        await sql.query(
          "SELECT metadata::text AS m FROM sdl_audit_events WHERE event_key='subbagsumda.kgb.create' AND subject_id=$1",
          [c1.body?.item?.id],
        )
      ).rows[0]?.m ?? ''
    check(
      'audit kgb.create tanpa gaji/nomor SK',
      ak.includes('masterMaju') && !/3123400|3223400|SKG|KEP\//.test(ak),
      ak,
    )
    const jkb = (await call(staf, 'GET', `${KGB}/jadwal?q=${N('KB')}`)).body?.items?.[0]
    check(
      'jadwal kini menunjuk KGB berikutnya',
      jkb?.tmtKgb === '2028-03-01' && jkb.status !== 'tercatat',
      JSON.stringify(jkb?.status),
    )

    const kb2 = await personel('KB2', op, { tmt: '2026-03-01' })
    const basi = await call(
      op,
      'POST',
      KGB,
      isi(kb2, { perbaruiMaster: { tmtKgb: '2028-03-01', kgb: '10', personelVersion: kb2.version + 5 } }),
    )
    const nKb2 = (await sql.query('SELECT count(*)::int AS n FROM sdl_sumda_kgb WHERE personel_id=$1::uuid', [kb2.id]))
      .rows[0].n
    check(
      'R3: personelVersion basi → 409 personel_berubah, register tidak tersimpan',
      basi.status === 409 && basi.body?.error === 'personel_berubah' && nKb2 === 0,
      short(basi),
    )
    const kb3 = await personel('KB3', op, { tmt: '2030-03-01' })
    const lbh = await call(
      op,
      'POST',
      KGB,
      isi(kb3, { perbaruiMaster: { tmtKgb: '2028-03-01', kgb: '10', personelVersion: kb3.version } }),
    )
    check(
      'R4: Master lebih baru → 409 master_lebih_baru',
      lbh.status === 409 && lbh.body?.error === 'master_lebih_baru',
      short(lbh),
    )
    const kb4 = await personel('KB4', op, { tmt: '2026-03-01' })
    const c4 = await call(op, 'POST', KGB, isi(kb4))
    const m4 = await master(kb4.id)
    check(
      'tanpa perbaruiMaster → Master tetap, jadwal tercatat',
      c4.status === 201 &&
        c4.body.master === null &&
        m4.version === kb4.version &&
        (await call(staf, 'GET', `${KGB}/jadwal?q=${N('KB4')}`)).body?.items?.[0]?.status === 'tercatat',
      short(c4),
    )
    const kb5 = await personel('KB5', op, { tmt: '2026-03-01' })
    const c5 = await call(
      op,
      'POST',
      KGB,
      isi(kb5, {
        mkg: 30,
        sudahMaksimal: true,
        berikutnya: '',
        perbaruiMaster: { kgb: 'sudah maksimal', personelVersion: kb5.version },
      }),
    )
    const m5 = await master(kb5.id)
    check(
      'R5: sudah maksimal → berikutnya kosong, Master kgb kanonik, tmt tetap, hilang dari jadwal',
      c5.status === 201 &&
        c5.body.item.berikutnya === '' &&
        c5.body.item.sudahMaksimal &&
        m5.kgb === 'SUDAH MAKSIMAL' &&
        m5.tmt === '2026-03-01' &&
        (await call(staf, 'GET', `${KGB}/jadwal?q=${N('KB5')}`)).body?.total === 0,
      short(c5),
    )
    // Review D1 (pemilik 2026-12-06): batas perbaruiMaster.
    const kd = await personel('KD', op, { tmt: '2026-03-01' })
    const d1a = await call(
      op,
      'POST',
      KGB,
      isi(kd, {
        tmt: '2024-03-01',
        berikutnya: '2026-03-01',
        perbaruiMaster: { tmtKgb: '2026-09-01', kgb: '10', personelVersion: kd.version },
      }),
    )
    check(
      'D1: TMT lebih tua dari Master + perbaruiMaster → 409 tmt_lebih_tua_dari_master',
      d1a.status === 409 && d1a.body?.error === 'tmt_lebih_tua_dari_master',
      short(d1a),
    )
    const d1b = await call(
      op,
      'POST',
      KGB,
      isi(kd, {
        tmt: '1970-01-01',
        mkg: 30,
        sudahMaksimal: true,
        berikutnya: '',
        perbaruiMaster: { kgb: 'SUDAH MAKSIMAL', personelVersion: kd.version },
      }),
    )
    check(
      'D1: KGB fiktif TMT 1970 + SUDAH MAKSIMAL → 409, Master tetap',
      d1b.status === 409 &&
        d1b.body?.error === 'tmt_lebih_tua_dari_master' &&
        (await master(kd.id)).kgb !== 'SUDAH MAKSIMAL',
      short(d1b),
    )
    const d1c = await call(
      op,
      'POST',
      KGB,
      isi(kd, {
        mkg: 8,
        sudahMaksimal: true,
        berikutnya: '',
        perbaruiMaster: { kgb: 'SUDAH MAKSIMAL', personelVersion: kd.version },
      }),
    )
    check(
      'D1: SUDAH MAKSIMAL dengan MKG 8 → 400 maksimal_terlalu_dini',
      d1c.status === 400 && d1c.body?.error === 'maksimal_terlalu_dini',
      short(d1c),
    )
    const d1d = await call(
      op,
      'POST',
      KGB,
      isi(kd, {
        berikutnya: '2029-06-01',
        perbaruiMaster: { tmtKgb: '2029-06-01', kgb: '10', personelVersion: kd.version },
      }),
    )
    check(
      'D1: TMT KGB baru > TMT + 3 tahun → 400 master_terlalu_jauh',
      d1d.status === 400 && d1d.body?.error === 'master_terlalu_jauh',
      short(d1d),
    )
    const d1e = await call(op, 'POST', KGB, isi(kd, { tmt: '2024-03-01', berikutnya: '2026-03-01' }))
    check(
      'D1: KGB lama TANPA perbaruiMaster tetap boleh dicatat',
      d1e.status === 201 && d1e.body.master === null,
      short(d1e),
    )
    const kbx = await personel('KBX', op, { tmt: '2026-03-01' })
    for (const [label, extra, kode] of [
      ['TMT bukan tanggal 1', { tmt: '2026-03-02' }, 'invalid_input'],
      ['gaji baru < lama', { gajiBaru: 3000000 }, 'invalid_input'],
      ['gaji 0', { gajiLama: 0 }, 'invalid_input'],
      ['gaji > 1e9', { gajiBaru: 1_000_000_001 }, 'invalid_input'],
      ['gaji pecahan', { gajiLama: 3000000.5 }, 'invalid_input'],
      ['MKG 41', { mkg: 41 }, 'invalid_input'],
      ['berikutnya ≤ TMT', { berikutnya: '2026-03-01' }, 'invalid_input'],
      ['pangkat tak dikenal', { pangkatGolongan: 'JENDERAL BINTANG LIMA' }, 'invalid_rank'],
      ['kunci asing status', { status: 'Aktif' }, 'invalid_body'],
      [
        'perbaruiMaster kunci nama',
        { perbaruiMaster: { tmtKgb: '2028-03-01', kgb: '10', personelVersion: kbx.version, nama: 'X' } },
        'invalid_input',
      ],
      [
        'perbaruiMaster SUDAH MAKSIMAL tanpa tanda',
        { perbaruiMaster: { tmtKgb: '2028-03-01', kgb: 'SUDAH MAKSIMAL', personelVersion: kbx.version } },
        'invalid_input',
      ],
    ]) {
      const r = await call(op, 'POST', KGB, isi(kbx, extra))
      check(`${label} → 400 ${kode}`, r.status === 400 && r.body?.error === kode, short(r))
    }
    const dup = await call(op, 'POST', KGB, isi(kb4))
    check(
      'ganda (personel, TMT) → 409 duplicate_kgb',
      dup.status === 409 && dup.body?.error === 'duplicate_kgb',
      short(dup),
    )
    await sql.query('UPDATE sdl_sumda_personel SET deleted_at=now() WHERE id=$1::uuid', [kbx.id])
    const ars = await call(op, 'POST', KGB, isi(kbx))
    check(
      'personel terarsip → 409 personel_terarsip',
      ars.status === 409 && ars.body?.error === 'personel_terarsip',
      short(ars),
    )
    const kbt = await personel('KBT', op, { tmt: '2026-03-01', status: 'Tidak aktif' })
    check('R13: personel Tidak aktif boleh dicatat → 201', (await call(op, 'POST', KGB, isi(kbt))).status === 201)
    check('kabagrenmin (read saja) POST → 403', (await call(kabag, 'POST', KGB, isi(kb2))).status === 403)

    log('\nC. Koreksi dan arsip (K11)')
    const r4 = c4.body.item
    check(
      'PATCH version basi → 409',
      (await call(op, 'PATCH', `${KGB}/${r4.id}`, { ...isi(kb4), personelId: undefined, version: r4.version + 3 }))
        .status === 409,
    )
    const p4 = await call(op, 'PATCH', `${KGB}/${r4.id}`, {
      ...isi(kb4, { gajiBaru: 3323400 }),
      personelId: undefined,
      version: r4.version,
    })
    const det4 = (await call(staf, 'GET', `${KGB}/${r4.id}`)).body
    check(
      'PATCH → 200, gaji baru berubah, Master tetap',
      p4.status === 200 && p4.body.item.gajiBaru === 3323400 && (await master(kb4.id)).version === kb4.version,
      short(p4),
    )
    check(
      'riwayat koreksi berisi nama field saja',
      JSON.stringify(det4?.riwayat?.[0]?.fields) === '["gajiBaru"]' && det4.riwayat[0].peristiwa === 'koreksi',
      JSON.stringify(det4?.riwayat),
    )
    check(
      'PATCH tanpa perubahan tidak menaikkan versi',
      (
        await call(op, 'PATCH', `${KGB}/${r4.id}`, {
          ...isi(kb4, { gajiBaru: 3323400 }),
          personelId: undefined,
          version: p4.body.item.version,
        })
      ).body?.item?.version === p4.body.item.version,
    )
    check(
      'PATCH personelId → 400 invalid_body',
      (await call(op, 'PATCH', `${KGB}/${r4.id}`, { ...isi(kb4), version: p4.body.item.version })).body?.error ===
        'invalid_body',
    )
    const del = await call(op, 'DELETE', `${KGB}/${r4.id}?version=${p4.body.item.version}`)
    check(
      'arsip → 204, hilang dari daftar',
      del.status === 204 && (await call(staf, 'GET', `${KGB}?q=${N('KB4')}`)).body?.total === 0,
      short(del),
    )
    check('setelah arsip, (personel, TMT) boleh dicatat lagi', (await call(op, 'POST', KGB, isi(kb4))).status === 201)
    check('detail arsip → 404', (await call(staf, 'GET', `${KGB}/${r4.id}`)).status === 404)

    log('\nD. Rekap (K12, R8)')
    const rp = await personel('RP', op, { pangkat: 'KOMPOL' })
    const rb = await personel('RB', op)
    const rn = await personel('RN', op, { nrp: null, nip: NIP('RN'), jenis: 'PNS', pangkat: 'III/a' })
    const tambah = (p, extra) =>
      call(op, 'POST', KGB, isi(p, { berikutnya: '2098-03-01', kepTanggal: '', kepTmt: '', ...extra }))
    const d1 = await tambah(rp, {
      pangkatGolongan: 'KOMPOL',
      tmt: '2095-03-01',
      berikutnya: '2097-03-01',
      skGajiTanggal: '',
    })
    const d2 = await tambah(rb, { tmt: '2096-03-01', skGajiTanggal: '2096-02-01' })
    const d3 = await tambah(rn, {
      pangkatGolongan: 'PENATA MUDA III/a',
      tmt: '2096-03-01',
      skGajiTanggal: '2097-01-05',
    })
    const d4 = await tambah(rb, { tmt: '2094-03-01', berikutnya: '2096-03-01', skGajiTanggal: '2096-06-01' })
    check(
      'empat catatan rekap → 201',
      [d1, d2, d3, d4].every((r) => r.status === 201),
      [d1, d2, d3, d4].map(short).join(' | '),
    )
    await call(op, 'DELETE', `${KGB}/${d4.body.item.id}?version=${d4.body.item.version}`)
    const rk = (await call(kabag, 'GET', `${KGB}/rekap?tahun=2096`)).body
    const baris = (k, kode) => rk?.kelompok?.find((g) => g.kode === k)?.baris?.find((b) => b.pangkatKode === kode)
    check('tahun = [2095, 2096, 2097]', JSON.stringify(rk?.tahun) === '[2095,2096,2097]')
    check(
      'Polri dari rank_group: KOMPOL di PAMEN (tahun TMT bila SK kosong)',
      JSON.stringify(baris('PAMEN', 'KOMPOL')?.perTahun) === '[1,0,0]',
      JSON.stringify(baris('PAMEN', 'KOMPOL')),
    )
    check(
      'BRIPKA di BINTARA (tahun SK gaji), arsip tidak dihitung',
      JSON.stringify(baris('BINTARA', 'BRIPKA')?.perTahun) === '[0,1,0]',
      JSON.stringify(baris('BINTARA', 'BRIPKA')),
    )
    check(
      'PNS dari golongan: III/a di PENATA',
      JSON.stringify(baris('PENATA', 'III/a')?.perTahun) === '[0,0,1]',
      JSON.stringify(baris('PENATA', 'III/a')),
    )
    check(
      'urutan kelompok PAMEN < BINTARA < PENATA',
      rk?.kelompok?.map((g) => g.kode).join(',') === 'PAMEN,BINTARA,PENATA',
      rk?.kelompok?.map((g) => g.kode).join(','),
    )
    check(
      'subtotal + total + tanpaSkGaji',
      rk?.total?.total === 3 &&
        JSON.stringify(rk.total.perTahun) === '[1,1,1]' &&
        rk.kelompok[0].subtotal.total === 1 &&
        rk.tanpaSkGaji === 1,
      JSON.stringify(rk?.total),
    )
    check(
      'tahun 1949 / 2101 / abc → 400',
      (await Promise.all(['1949', '2101', 'abc'].map((t) => call(kabag, 'GET', `${KGB}/rekap?tahun=${t}`)))).every(
        (r) => r.status === 400,
      ),
    )
    check(
      'register: saring tahun SK gaji',
      (await call(kabag, 'GET', `${KGB}?tahun=2097&q=${AWALAN}`)).body?.items?.map((x) => x.nama).join() ===
        'Uji KGB RN',
    )

    log('\nE. Impor RAKAP (K13, R9, R14, T3)')
    const ia = await personel('IA', op, { tmt: '2028-03-01', kgb: '10' })
    const inp = await personel('IN', op, { nrp: null, nip: NIP('IN'), jenis: 'PNS', pangkat: 'III/a' })
    const it = await personel('IT', op)
    await sql.query('UPDATE sdl_sumda_personel SET deleted_at=now() WHERE id=$1::uuid', [it.id])
    const ij = await personel('IJ', op)
    const iaV = (await master(ia.id)).version
    const baris3 = (gajiBaru = 3223400) => [
      1,
      'UJI KGB IA',
      'BRIPKA',
      N('IA'),
      '01-01-1990',
      'Rp 3.123.400',
      gajiBaru,
      '8 TAHUN',
      '01-03-2026',
      '01-03-2028',
      'BAG UJI',
      'SKG/IMP/1',
      '20 MARET 2026',
      'Ket',
      '=DAYS(A1,A2)',
    ]
    const isiBerkas = (gajiBaru) =>
      rakap([
        baris3(gajiBaru),
        [
          2,
          'UJI KGB IN',
          'PENATA MUDA III/a',
          NIP('IN'),
          '',
          2800000,
          2900000,
          10,
          '1 MARET 2024',
          'SUDAH MAKSIMAL',
          '',
          '',
          '',
          '',
          '',
        ],
        [
          3,
          'UJI NIP ANGKA',
          'PENATA III/c',
          Number(NIP('IN')),
          '',
          2800000,
          2900000,
          10,
          '01-03-2024',
          '01-03-2026',
          '',
          '',
          '',
          '',
          '',
        ],
        [
          4,
          'UJI TIDAK ADA',
          'BRIPKA',
          N('TIDAKADA'),
          '',
          3000000,
          3100000,
          8,
          '01-03-2026',
          '01-03-2028',
          '',
          '',
          '',
          '',
          '',
        ],
        [5, 'UJI KGB IT', 'BRIPKA', N('IT'), '', 3000000, 3100000, 8, '01-03-2026', '01-03-2028', '', '', '', '', ''],
        [6, 'UJI KGB IA', 'BRIPKA', N('IA'), '', 3000000, 3100000, 6, '01-03-2024', '01-03-2026', '', '', '', '', ''],
        [7, 'UJI KGB IA', 'BRIPKA', N('IA'), '', 3000000, 3100000, 6, '01-03-2024', '01-03-2026', '', '', '', '', ''],
        [
          8,
          'UJI KGB IJ',
          'PENATA III/c',
          N('IJ'),
          '',
          3000000,
          3100000,
          8,
          '01-03-2026',
          '01-03-2028',
          '',
          '',
          '',
          '',
          '',
        ],
        [9, 'UJI KGB IA', 'BRIPKA', N('IA'), '', 3000000, 3100000, 8, '05-03-2026', '01-03-2028', '', '', '', '', ''],
        [10, 'UJI KGB IA', 'BRIPKA', N('IA'), '', 3100000, 3000000, 8, '01-03-2027', '01-03-2029', '', '', '', '', ''],
        [
          11,
          'UJI KGB IA',
          'BRIPKA',
          N('IA'),
          '',
          2900000,
          3000000,
          4,
          serial(2022, 3, 1),
          '01-03-2025',
          '',
          '',
          '',
          '',
          '',
        ],
      ])
    const f1 = isiBerkas()
    const pr = await pratinjau(op, f1)
    const kode = (b) => pr.body?.galat?.find((g) => g.baris === b)?.kode
    check(
      'pratinjau → 200, sheet 2025-2026, judul di baris 2',
      pr.status === 200 && pr.body.sheet === '2025-2026',
      short(pr),
    )
    check(
      'ringkasan baru 3 / galat 8, harap 3.0.0.8.<sidik isi>',
      /^3\.0\.0\.8\.[0-9a-f]{16}$/.test(pr.body?.harap ?? '') &&
        pr.body.ringkasan.baru === 3 &&
        pr.body.ringkasan.galat === 8,
      JSON.stringify(pr.body?.ringkasan),
    )
    check('NIP sel angka → nrp_tidak_sah', kode(5) === 'nrp_tidak_sah', kode(5))
    check('personel tidak ada → belum_di_master', kode(6) === 'belum_di_master', kode(6))
    check('terarsip → personel_terarsip', kode(7) === 'personel_terarsip', kode(7))
    check('baris ganda → kgb_ganda (keduanya)', kode(8) === 'kgb_ganda' && kode(9) === 'kgb_ganda')
    check('R9: jenis berkas ≠ Master → jenis_tidak_konsisten', kode(10) === 'jenis_tidak_konsisten', kode(10))
    check('TMT tanggal 5 → tmt_bukan_tanggal_1', kode(11) === 'tmt_bukan_tanggal_1', kode(11))
    check('gaji turun → gaji_turun', kode(12) === 'gaji_turun', kode(12))
    check(
      'T3: selisih 36 bulan → peringatan (bukan galat)',
      pr.body?.peringatan?.some((p) => p.baris === 13 && p.kode === 'selisih_bukan_24_bulan' && p.bulan === 36),
      JSON.stringify(pr.body?.peringatan),
    )
    check(
      'kolom diabaikan memuat NO, TANGGAL LAHIR, WAKTU PENGAJUAN',
      ['NO', 'TANGGAL LAHIR', 'WAKTU PENGAJUAN'].every((j) => pr.body?.kolom?.diabaikan?.includes(j)),
      JSON.stringify(pr.body?.kolom),
    )
    check('galat tanpa nilai gaji', !/3100000|3000000|2900000/.test(JSON.stringify(pr.body?.galat)))
    check(
      'pratinjau tidak menulis',
      (await sql.query('SELECT count(*)::int AS n FROM sdl_sumda_kgb WHERE personel_id=$1::uuid', [ia.id])).rows[0]
        .n === 0,
    )
    const salahSidik = await simpan(op, f1, { sidik: '0'.repeat(64), harap: pr.body.harap })
    check(
      'simpan sidik beda → 409 berkas_berubah',
      salahSidik.status === 409 && salahSidik.body?.error === 'berkas_berubah',
      short(salahSidik),
    )
    const basiH = await simpan(op, f1, { sidik: pr.body.sidik, harap: `9.9.9.9.${'0'.repeat(16)}` })
    check(
      'simpan harap basi → 409 pratinjau_kedaluwarsa',
      basiH.status === 409 && basiH.body?.error === 'pratinjau_kedaluwarsa',
      short(basiH),
    )
    const sv = await simpan(op, f1, pr.body)
    check('simpan → 200 baru 3', sv.status === 200 && sv.body.baru === 3, short(sv))
    const reg = (
      await sql.query(
        `SELECT k.tmt::text AS tmt, k.nip, k.nrp, k.sudah_maksimal, k.gaji_lama, k.mkg_tahun, k.sk_gaji_tanggal::text AS skt, k.sumber, k.bagian
      FROM sdl_sumda_kgb k WHERE k.personel_id = ANY($1::uuid[]) AND k.deleted_at IS NULL ORDER BY k.tmt`,
        [[ia.id, inp.id]],
      )
    ).rows
    check(
      'nilai tersimpan: Rp/8 TAHUN/20 MARET 2026/serial',
      reg.some(
        (r) =>
          r.tmt === '2026-03-01' &&
          Number(r.gaji_lama) === 3123400 &&
          r.mkg_tahun === 8 &&
          r.skt === '2026-03-20' &&
          r.sumber === 'impor' &&
          r.bagian === 'BAG UJI',
      ) && reg.some((r) => r.tmt === '2022-03-01'),
      JSON.stringify(reg),
    )
    check(
      'K13: NIP di kolom NRP cocok dengan personel ber-NIP, SUDAH MAKSIMAL',
      reg.some((r) => r.nip === NIP('IN') && r.nrp === null && r.sudah_maksimal && r.tmt === '2024-03-01'),
    )
    const mIa = await master(ia.id)
    check(
      'Master TIDAK berubah oleh impor',
      mIa.version === iaV && mIa.tmt === '2028-03-01' && mIa.kgb === '10',
      JSON.stringify(mIa),
    )
    const ulang = await pratinjau(op, f1)
    check('impor ulang → sama 3', ulang.body?.harap?.startsWith('0.0.3.8.'), ulang.body?.harap)
    const f2 = isiBerkas(3423400)
    const ub = await pratinjau(op, f2)
    const pb = ub.body?.perubahan?.[0]
    check(
      'sel berubah → berubah 1, perubahan memuat gaji lama/baru (R14)',
      ub.body?.harap?.startsWith('0.1.2.8.') &&
        pb?.kolom?.some((k) => k.kolom === 'gajiBaru' && k.lama === 3223400 && k.baru === 3423400),
      JSON.stringify(ub.body?.perubahan),
    )
    // Review D3: koreksi register oleh orang lain sesudah pratinjau, hitungan tetap 0.1.2.8 -> harap tetap menolak.
    await sql.query(
      "UPDATE sdl_sumda_kgb SET kep_dari='UJI D3', version=version+1 WHERE personel_id=$1::uuid AND tmt='2026-03-01' AND deleted_at IS NULL",
      [ia.id],
    )
    const basiD3 = await simpan(op, f2, ub.body)
    check(
      'D3: register berubah sesudah pratinjau (hitungan sama) → 409 pratinjau_kedaluwarsa',
      basiD3.status === 409 && basiD3.body?.error === 'pratinjau_kedaluwarsa',
      short(basiD3),
    )
    const ub2 = await pratinjau(op, f2)
    check(
      'D3: pratinjau ulang → hitungan sama, harap berbeda',
      ub2.body?.harap?.startsWith('0.1.2.8.') && ub2.body.harap !== ub.body.harap,
      ub2.body?.harap,
    )
    const sv2 = await simpan(op, f2, ub2.body)
    const hist = (
      await sql.query(
        `SELECT h.peristiwa, h.fields FROM sdl_sumda_kgb_riwayat h JOIN sdl_sumda_kgb k ON k.id=h.kgb_id
      WHERE k.personel_id=$1::uuid AND k.tmt='2026-03-01' ORDER BY h.id DESC LIMIT 1`,
        [ia.id],
      )
    ).rows[0]
    check(
      'simpan berubah → riwayat impor berisi nama field',
      sv2.status === 200 && hist?.peristiwa === 'impor' && JSON.stringify(hist.fields) === '["gajiBaru"]',
      JSON.stringify(hist),
    )
    const ai = (
      await sql.query(
        "SELECT metadata FROM sdl_audit_events WHERE event_key='subbagsumda.kgb.impor' AND subject_id=$1 ORDER BY id DESC LIMIT 1",
        [ub.body.sidik],
      )
    ).rows[0]?.metadata
    check(
      'audit impor hanya hitungan',
      ai && Object.keys(ai).sort().join() === 'baris,baru,berubah,galat,sama',
      JSON.stringify(ai),
    )
    check('impor oleh kabagrenmin (read saja) → 403', (await pratinjau(kabag, f1)).status === 403)
    const kosong = rakap([
      [
        1,
        'UJI TIDAK ADA',
        'BRIPKA',
        N('TIDAKADA'),
        '',
        3000000,
        3100000,
        8,
        '01-03-2026',
        '01-03-2028',
        '',
        '',
        '',
        '',
        '',
      ],
    ])
    const pk = await pratinjau(op, kosong)
    check(
      'tanpa baris sah → simpan 400 tidak_ada_baris_sah',
      (await simpan(op, kosong, pk.body)).body?.error === 'tidak_ada_baris_sah',
    )
    check(
      'sheet tidak ada → 400 sheet_tidak_ditemukan',
      (await kirim(op, 'mode=pratinjau&sheet=2099', f1)).body?.error === 'sheet_tidak_ditemukan',
    )
    const ct = await call(op, 'GET', `${KGB}/impor/contoh`)
    let sheetsContoh = []
    try {
      bacaXlsx(ct.bytes, { sheet: 'TIDAK ADA' })
    } catch (e) {
      sheetsContoh = e.extra?.sheets ?? []
    }
    check(
      'berkas contoh: sheet 2025-2026 + Petunjuk',
      ct.status === 200 && sheetsContoh.includes('2025-2026') && sheetsContoh.includes('Petunjuk'),
      JSON.stringify(sheetsContoh),
    )

    log('\nF. Karier tanpa KGB baru (K4, R10)')
    const kr = await call(op, 'POST', '/api/v1/subbagsumda/karier', {
      personelId: ia.id,
      jenis: 'KGB',
      nomorReferensi: '',
      tanggalUsulan: '2026-11-01',
      tanggalEfektif: '',
      usulan: {},
      catatan: '',
    })
    check(
      'POST Karier jenis KGB → 400 jenis_ditutup',
      kr.status === 400 && kr.body?.error === 'jenis_ditutup',
      short(kr),
    )
    const kc = (await call(op, 'GET', '/api/v1/subbagsumda/karier/capabilities')).body
    check(
      'capabilities Karier: jenisTerbuka tanpa KGB',
      JSON.stringify(kc?.jenisTerbuka) === '["UKP","MUTASI","PENYESUAIAN_JABATAN"]',
      JSON.stringify(kc?.jenisTerbuka),
    )
    check(
      'GET Karier ?jenis=KGB tetap 200',
      (await call(staf, 'GET', '/api/v1/subbagsumda/karier?jenis=KGB')).status === 200,
    )

    log('\nG. Ekspor, dashboard, capabilities (K5, K12, K14, R7)')
    await sql.query("UPDATE sdl_sumda_kgb SET keterangan='=1+1' WHERE personel_id=$1::uuid", [rn.id])
    const ek = await call(ka, 'GET', `${LAP}/ekspor/kgb?tahun=2097`)
    const barisCsv = ek.bytes.subarray(3).toString('utf8').split('\r\n')
    check(
      'CSV kgb: header persis',
      ek.status === 200 && barisCsv[0] === MODUL_EKSPOR.kgb.header.map(sel).join(';'),
      barisCsv[0],
    )
    check(
      'CSV kgb: PNS di kolom NIP, gaji angka, keterangan dinetralkan',
      barisCsv.some(
        (l) => l.startsWith(`"";"${NIP('RN')}"`) && l.includes('"3123400";"3223400"') && l.includes(`"'=1+1"`),
      ),
      barisCsv.slice(1, 3).join(' | '),
    )
    const ej = await call(ka, 'GET', `${LAP}/ekspor/kgb-jadwal?status=terlewat`)
    const bj = ej.bytes.subarray(3).toString('utf8').split('\r\n')
    check(
      'CSV kgb-jadwal: header persis, status berlabel',
      ej.status === 200 &&
        bj[0] === MODUL_EKSPOR['kgb-jadwal'].header.map(sel).join(';') &&
        bj.some((l) => l.includes(N('JM1')) && l.includes('"Terlewat"')),
      bj[0],
    )
    check(
      'kgb-jadwal tanda=setelah_pensiun → 400 (hanya menjelang_pensiun)',
      (await call(ka, 'GET', `${LAP}/ekspor/kgb-jadwal?tanda=setelah_pensiun`)).status === 400,
    )
    const ae = (
      await sql.query(
        "SELECT metadata FROM sdl_audit_events WHERE event_key='subbagsumda.laporan.export' AND subject_id='kgb' ORDER BY id DESC LIMIT 1",
      )
    ).rows[0]?.metadata
    check('audit ekspor tanpa nilai', ae && Object.keys(ae).sort().join() === 'filter,jumlah,modul', JSON.stringify(ae))
    check('operator (tanpa laporan.export) → 403', (await call(op, 'GET', `${LAP}/ekspor/kgb`)).status === 403)
    const lc = (await call(ka, 'GET', `${LAP}/capabilities`)).body
    check(
      'laporan/capabilities: 21 modul (R5H40 +2, R5H42 +2, R5H46 +1), kgb & kgb-jadwal true',
      Object.keys(lc?.modul ?? {}).length === 21 && lc.modul.kgb === true && lc.modul['kgb-jadwal'] === true,
      JSON.stringify(lc?.modul),
    )
    const dk = (await call(ka, 'GET', '/api/v1/subbagsumda/dashboard')).body?.totals
    check(
      'dashboard Kasubbag: kgbJatuhTempo90 = ringkas jatuh_tempo, kgbTerlewat = terlewat',
      dk?.kgbJatuhTempo90 === (await call(ka, 'GET', `${KGB}/jadwal?status=jatuh_tempo`)).body?.total &&
        dk?.kgbTerlewat === (await call(ka, 'GET', `${KGB}/jadwal?status=terlewat`)).body?.total,
      JSON.stringify(dk),
    )
    const cap = {}
    for (const a of [op, staf, ka, kabag]) cap[a.username] = (await call(a, 'GET', `${KGB}/capabilities`)).body
    check(
      'capabilities op: R/M/I, tanpa ekspor',
      cap['op-subbagsumda']?.canRead &&
        cap['op-subbagsumda'].canManage &&
        cap['op-subbagsumda'].canImport &&
        !cap['op-subbagsumda'].canExport,
      JSON.stringify(cap['op-subbagsumda']),
    )
    check(
      'capabilities kasubbag: semua',
      ['canRead', 'canManage', 'canImport', 'canExport'].every((k) => cap.kasubbagsumda?.[k]),
    )
    check(
      'capabilities kabag: baca + ekspor',
      cap.kabagrenmin?.canRead && !cap.kabagrenmin.canManage && !cap.kabagrenmin.canImport && cap.kabagrenmin.canExport,
      JSON.stringify(cap.kabagrenmin),
    )
    await sql.query(
      "DELETE FROM sdl_role_permissions WHERE role_key='br_kabagrenmin' AND permission_key='subbagsumda.kgb.read'",
    )
    kgbKabagDicabut = true
    const dkb = (await call(kabag, 'GET', '/api/v1/subbagsumda/dashboard')).body?.totals
    check(
      'dashboard tanpa kgb.read: kgb* null (bukan nol)',
      dkb && dkb.kgbJatuhTempo90 === null && dkb.kgbTerlewat === null,
      JSON.stringify(dkb),
    )
    check(
      'tanpa kgb.read: modul ekspor kgb false, GET jadwal 403',
      (await call(kabag, 'GET', `${LAP}/capabilities`)).body?.modul?.kgb === false &&
        (await call(kabag, 'GET', `${KGB}/jadwal`)).status === 403,
    )
    await sql.query(
      "INSERT INTO sdl_role_permissions(role_key,permission_key) VALUES('br_kabagrenmin','subbagsumda.kgb.read') ON CONFLICT DO NOTHING",
    )
    kgbKabagDicabut = false

    log('\nH. Kolom KGB Master Personel (K6, R6)')
    const dasar = (label, extra = {}) => ({
      nrp: N(label),
      nip: '',
      nama: `Uji KGB ${label}`,
      jenis: 'Polri',
      pangkat: '',
      jabatan: '',
      bagian: '',
      tmtPangkatPertama: '',
      tanggalPensiun: '2040-01-01',
      status: 'Aktif',
      ...extra,
    })
    const h1 = await call(op, 'POST', PER, dasar('H1', { kgb: '12' }))
    const h2 = await call(op, 'POST', PER, dasar('H2', { kgb: 'sudah   maksimal' }))
    check(
      'kgb 12 dan "sudah maksimal" diterima (kanonik)',
      h1.status === 201 && h1.body.item.kgb === '12' && h2.status === 201 && h2.body.item.kgb === 'SUDAH MAKSIMAL',
      `${short(h1)} | ${short(h2)}`,
    )
    check(
      'kgb "12 TAHUN" dan 41 → 400',
      (await call(op, 'POST', PER, dasar('H3', { kgb: '12 TAHUN' }))).status === 400 &&
        (await call(op, 'POST', PER, dasar('H4', { kgb: '41' }))).status === 400,
    )
    await sql.query("UPDATE sdl_sumda_personel SET kgb='VIII TH', version=version+1 WHERE id=$1::uuid", [
      h1.body.item.id,
    ])
    const v1 = (await master(h1.body.item.id)).version
    const tetap = await call(op, 'PATCH', `${PER}/${h1.body.item.id}`, {
      ...dasar('H1', { kgb: 'VIII TH', nivelering: 'IVA' }),
      version: v1,
    })
    check(
      'nilai lama tidak standar "VIII TH" dipertahankan saat field lain diubah → 200',
      tetap.status === 200 && tetap.body.item.kgb === 'VIII TH',
      short(tetap),
    )
    const ganti = await call(op, 'PATCH', `${PER}/${h1.body.item.id}`, {
      ...dasar('H1', { kgb: '9 TH' }),
      version: tetap.body.item?.version,
    })
    check('diganti ke "9 TH" → 400', ganti.status === 400, short(ganti))
    const fm = buildXlsx([
      {
        name: 'DATA KGB DAN SL',
        rows: [
          ['NAMA', 'PANGKAT', 'NRP', 'KGB'].map((v) => ({ v, bold: true })),
          ['Uji KGB H1', 'BRIPKA', N('H1'), 'VIII TH'],
          ['Uji KGB H5', 'BRIPKA', N('H5'), '8 TAHUN'],
          ['Uji KGB H6', 'BRIPKA', N('H6'), 'abc'],
          ['Uji KGB H2', 'BRIPKA', N('H2'), 'SUDAH MAKSIMAL'],
        ],
      },
    ])
    const pm = await kirim(op, 'mode=pratinjau', fm, `${PER}/impor`)
    const gm = pm.body?.galat ?? []
    check(
      'R6 impor Master: nilai lama sama → bukan galat; "abc" → kgb_tidak_sah; "8 TAHUN" diterima',
      pm.status === 200 &&
        !gm.some((g) => g.nrp === N('H1')) &&
        gm.some((g) => g.nrp === N('H6') && g.kode === 'kgb_tidak_sah') &&
        !gm.some((g) => g.nrp === N('H5')),
      JSON.stringify(gm),
    )
  } finally {
    if (kgbKabagDicabut)
      await sql.query(
        "INSERT INTO sdl_role_permissions(role_key,permission_key) VALUES('br_kabagrenmin','subbagsumda.kgb.read') ON CONFLICT DO NOTHING",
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
