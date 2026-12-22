import pg from 'pg'

import { HttpClient } from '../harness/client.js'
import { loadConfig } from '../harness/config.js'
import { HarnessDb } from '../harness/db.js'
import { buildXlsx } from '../src/http/xlsx.js'
import { normDikum, rekapAnimo, tahunAnimo, tahunMemenuhi } from '../src/modules/subbagsumda/animo-aturan.js'
import { bacaAnimo } from '../src/modules/subbagsumda/animo-impor.js'
import { BOM, sel } from '../src/modules/subbagsumda/csv.js'
import { MODUL_EKSPOR } from '../src/modules/subbagsumda/ekspor.js'
import { periodeBerikut, prediksiUkp, rekapUkp } from '../src/modules/subbagsumda/ukp-aturan.js'

const config = loadConfig()
const db = new HarnessDb(config.databaseUrl)
const sql = new pg.Pool({ connectionString: config.databaseUrl, max: 2, options: '-c timezone=UTC' })
let fail = 0
const log = (...p) => console.log(...p)
const check = (label, ok, detail = '') => {
  if (!ok) fail++
  log(`${ok ? '  OK    ' : '  GAGAL '} ${label}${detail ? ` — ${detail}` : ''}`)
}
const ANIMO = '/api/v1/subbagsumda/animo'
const UKP = '/api/v1/subbagsumda/ukp'
const PREFIX = 'R5H34-'
const BAGIAN = 'R5H34 Bagian Uji'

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
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const kirim = (a, qs, bytes, filename = 'animo-sip.xlsx') =>
  call(a, 'POST', `${ANIMO}/impor?${qs}`, undefined, {
    multipart: [{ name: 'file', filename, contentType: XLSX_TYPE, bytes }],
  })
const pratinjau = (a, bytes) => kirim(a, 'mode=pratinjau', bytes)
const simpan = (a, bytes, p) => kirim(a, `mode=simpan&sidik=${p.sidik}&harap=${p.harap}`, bytes)
const short = (r) => `HTTP ${r.status} ${r.text.slice(0, 240)}`

const JUDUL = ['NO', 'NAMA', 'PANGKAT', 'NRP', 'JABATAN', 'TMT PANGKAT', 'DIKUM AKHIR', '', 'DIKUM']
const RINGKAS = 27
function baris(
  no,
  nrp,
  {
    nama = `Uji Animo ${nrp}`,
    pangkat = 'BRIGPOL',
    jabatan = 'BANIT UJI',
    tmt = 44562,
    dikum = 'SMA',
    riwayat = ['SD', 'SMP', 'SMA'],
    ringkas = null,
  } = {},
) {
  const r = [no, nama, pangkat, nrp, jabatan, tmt, dikum, '', ...riwayat]
  if (ringkas) {
    while (r.length < RINGKAS - 1) r.push('')
    r.push(...ringkas)
  }
  return r
}
function berkas(rows, { sheet = 'ANIMO SIP' } = {}) {
  const judul = [...JUDUL]
  while (judul.length < RINGKAS - 1) judul.push('')
  judul.push('PANGKAT', '2027', '2028')
  return buildXlsx([{ name: sheet, rows: [judul.map((j) => (j ? { v: j, bold: true } : '')), ...rows] }])
}

async function bersihkanPersonel() {
  const ids = (await sql.query(`SELECT id::text FROM sdl_sumda_personel WHERE nrp LIKE '${PREFIX}%'`)).rows.map(
    (r) => r.id,
  )
  await sql.query(
    "DELETE FROM sdl_audit_events WHERE subject_type='subbagsumda.personel' AND subject_id = ANY($1::text[])",
    [ids],
  )
  await sql.query('DELETE FROM sdl_sumda_pensiun_tinjau WHERE personel_id = ANY($1::uuid[])', [ids])
  await sql.query('DELETE FROM sdl_sumda_personel WHERE id = ANY($1::uuid[])', [ids])
}
async function personel(nrp, v, actor) {
  const r = await sql.query(
    `INSERT INTO sdl_sumda_personel(nrp,nama,jenis,status,pangkat,unit_kerja,dikbang_akhir,dikum,tmt_mds,tmt_pangkat_perwira,
       tmt_pangkat_terakhir,tanggal_lahir,tanggal_pensiun,created_by,updated_by)
     VALUES($1,$2,'Polri','Aktif',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12) RETURNING id::text`,
    [
      nrp,
      v.nama ?? `Uji UKP ${nrp}`,
      v.pangkat,
      v.bagian ?? BAGIAN,
      v.dikbang ?? '',
      v.dikum ?? '',
      v.mds ?? null,
      v.perwira ?? null,
      v.terakhir ?? null,
      v.lahir ?? null,
      v.pensiun ?? '2060-01-01',
      actor,
    ],
  )
  return r.rows[0].id
}
const sidikMaster = async () =>
  (await sql.query("SELECT md5(coalesce(string_agg(t::text, '|' ORDER BY t.id), '')) AS h FROM sdl_sumda_personel t"))
    .rows[0].h
const hitungAnimo = async () =>
  (
    await sql.query(`SELECT (SELECT count(*) FROM sdl_sumda_animo)::int AS n,
  (SELECT count(*) FROM sdl_audit_events)::int AS a`)
  ).rows[0]

async function main() {
  await db.ping()
  log(`\nBackend: ${config.apiBase}`)
  const [op, staf, ka, kabag] = await Promise.all(
    ['op-subbagsumda', 'staf-subbagsumda', 'kasubbagsumda', 'kabagrenmin'].map(actorFor),
  )
  const asliAnimo = (await sql.query('SELECT to_jsonb(a) AS j FROM sdl_sumda_animo a')).rows.map((r) => r.j)
  const asliDsp = (await sql.query('SELECT to_jsonb(d) AS j FROM sdl_sumda_dsp d')).rows.map((r) => r.j)
  log(`  (disalin: ${asliAnimo.length} baris animo, ${asliDsp.length} baris DSP)`)
  await bersihkanPersonel()
  await sql.query('DELETE FROM sdl_sumda_animo')
  await sql.query('DELETE FROM sdl_sumda_dsp')
  const mulai = new Date().toISOString()
  let pemicu = false
  try {
    log('\n0. Aturan murni')
    // R5H42 (DEVIATIONS C22): hasil mengikuti Pedoman Cek UKP, bukan lagi rumus Excel (K14a–c dibuang).
    const U = (x) =>
      prediksiUkp({ dikbangAkhir: '', dikum: '', tmtMds: '', tmtPangkatPerwira: '', tmtPangkatTerakhir: '', ...x })
    for (const [label, x, cabang, mdp, mddp, tmt] of [
      [
        'AKBP sespim',
        {
          pangkat: 'AKBP',
          dikbangAkhir: 'SESPIMMEN',
          tmtPangkatPerwira: '2005-03-15',
          tmtPangkatTerakhir: '2022-01-01',
        },
        'sespim',
        '2026-03-15',
        '2026-01-01',
        '2026-07-01',
      ],
      [
        'AKBP s2_s3',
        {
          pangkat: 'AKBP',
          dikbangAkhir: 'S2 STIK PTIK',
          tmtPangkatPerwira: '2000-01-10',
          tmtPangkatTerakhir: '2020-05-05',
        },
        's2_s3',
        '2027-01-10',
        '2028-05-05',
        '2028-07-01',
      ],
      [
        'KOMPOL sespim (SESKO TNI), 15 Feb → 1 Jul (R5H42 K1b)',
        {
          pangkat: 'KOMPOL',
          dikbangAkhir: 'SESKO TNI',
          tmtPangkatPerwira: '2010-02-01',
          tmtPangkatTerakhir: '2023-02-15',
        },
        'sespim',
        '2027-02-01',
        '2027-02-15',
        '2027-07-01',
      ],
      [
        'KOMPOL dikum S3 tanpa status → lain (R5H42 K2)',
        { pangkat: 'KOMPOL', dikum: 'S3', tmtPangkatPerwira: '2008-08-31', tmtPangkatTerakhir: '2021-06-30' },
        'lain',
        '2035-08-31',
        '2031-06-30',
        '2036-01-01',
      ],
      [
        'KOMPOL S3 Dinas → sespim (R5H42 R4)',
        {
          pangkat: 'KOMPOL',
          dikum: 'S3',
          dikumStatus: 'Dinas',
          tmtPangkatPerwira: '2008-08-31',
          tmtPangkatTerakhir: '2021-06-30',
        },
        'sespim',
        '2025-08-31',
        '2025-06-30',
        '2026-01-01',
      ],
      [
        'KOMPOL ptik',
        { pangkat: 'KOMPOL', dikbangAkhir: 'PTIK', tmtPangkatPerwira: '2006-09-01', tmtPangkatTerakhir: '2019-01-01' },
        'ptik',
        '2027-09-01',
        '2027-01-01',
        '2028-01-01',
      ],
      [
        'KOMPOL SESKO AD → sespim (R5H42 K1a)',
        {
          pangkat: 'KOMPOL',
          dikbangAkhir: 'SESKO AD',
          tmtPangkatPerwira: '2000-01-01',
          tmtPangkatTerakhir: '2019-09-01',
        },
        'sespim',
        '2017-01-01',
        '2023-09-01',
        '2024-01-01',
      ],
      [
        'AKP s2_s3',
        {
          pangkat: 'AKP',
          dikbangAkhir: 'S2 STIK PTIK',
          tmtPangkatPerwira: '2014-02-28',
          tmtPangkatTerakhir: '2022-03-01',
        },
        's2_s3',
        '2027-02-28',
        '2027-03-01',
        '2027-07-01',
      ],
      [
        'AKP ptik (sespimma huruf kecil, K16)',
        { pangkat: 'AKP', dikbangAkhir: 'sespimma', tmtPangkatPerwira: '2014-08-31', tmtPangkatTerakhir: '2021-01-01' },
        'ptik',
        '2027-08-31',
        '2026-01-01',
        '2028-01-01',
      ],
      [
        'AKP dikum S2 tanpa status → lain (R5H42 K2)',
        { pangkat: 'AKP', dikum: 'S2', tmtPangkatPerwira: '2012-09-01', tmtPangkatTerakhir: '2020-01-01' },
        'lain',
        '2029-09-01',
        '2029-01-01',
        '2030-01-01',
      ],
      [
        'AKP S2 Non Dinas B → s2_non_dinas (R5H42 R10)',
        {
          pangkat: 'AKP',
          dikum: 'S2',
          dikumStatus: 'Non Dinas',
          dikumAkreditasi: 'B',
          tmtPangkatPerwira: '2012-09-01',
          tmtPangkatTerakhir: '2020-01-01',
        },
        's2_non_dinas',
        '2027-09-01',
        '2027-01-01',
        '2028-01-01',
      ],
      [
        'AKP lain (SESPIM MEN tidak cocok, K16)',
        {
          pangkat: 'AKP',
          dikbangAkhir: 'SESPIM MEN',
          dikum: 'S1',
          tmtPangkatPerwira: '2010-01-01',
          tmtPangkatTerakhir: '2018-01-01',
        },
        'lain',
        '2027-01-01',
        '2027-01-01',
        '2027-01-01',
      ],
      [
        'IPTU semua',
        { pangkat: 'IPTU', tmtPangkatPerwira: '2019-07-01', tmtPangkatTerakhir: '2023-07-01' },
        'semua',
        '2027-07-01',
        '2027-07-01',
        '2027-07-01',
      ],
      [
        'IPDA MDS, MDDP dari TMT terakhir apa adanya (R5H42 K1c)',
        { pangkat: 'IPDA', tmtMds: '2023-02-10', tmtPangkatTerakhir: '2024-05-31' },
        'semua',
        '2027-02-10',
        '2028-05-31',
        '2028-07-01',
      ],
      [
        'IPDA tanpa MDS → TMT perwira',
        { pangkat: 'IPDA', tmtPangkatPerwira: '2023-05-05', tmtPangkatTerakhir: '2023-05-05' },
        'semua',
        '2027-05-05',
        '2027-05-05',
        '2027-07-01',
      ],
      [
        'AKP 29 Feb + 13 → 1 Mar (T8, bukan jepit)',
        { pangkat: 'AKP', dikbangAkhir: 'PTIK', tmtPangkatPerwira: '2024-02-29', tmtPangkatTerakhir: '2030-01-01' },
        'ptik',
        '2037-03-01',
        '2035-01-01',
        '2037-07-01',
      ],
    ]) {
      const h = U(x)
      check(
        `UKP ${label}`,
        h.keterangan === 'ok' && h.cabang === cabang && h.mdp === mdp && h.mddp === mddp && h.tmtBerikutnya === tmt,
        `${h.keterangan} ${h.cabang} ${h.mdp}/${h.mddp}/${h.tmtBerikutnya}`,
      )
    }
    const sesko = U({
      pangkat: 'AKBP',
      dikbangAkhir: 'SESKO TNI',
      tmtPangkatPerwira: '2005-01-01',
      tmtPangkatTerakhir: '2020-01-01',
    })
    check(
      'UKP AKBP SESKO TNI → sespim (R5H42 K1a)',
      sesko.keterangan === 'ok' && sesko.cabang === 'sespim' && sesko.tmtBerikutnya === '2026-01-01',
      JSON.stringify(sesko),
    )
    check(
      'UKP AKBP Non Dikbang → tidak_bisa',
      U({ pangkat: 'AKBP', dikbangAkhir: 'PTIK', tmtPangkatPerwira: '2005-01-01', tmtPangkatTerakhir: '2020-01-01' })
        .keterangan === 'tidak_bisa',
    )
    check(
      'UKP KOMBES → tidak_bisa',
      U({ pangkat: 'KOMBES', tmtPangkatPerwira: '2005-01-01', tmtPangkatTerakhir: '2020-01-01' }).keterangan ===
        'tidak_bisa',
    )
    const kurang = U({ pangkat: 'IPTU' })
    check(
      'UKP tanpa TMT → data_kurang + kurang[]',
      kurang.keterangan === 'data_kurang' && kurang.kurang.join() === 'tmtPangkatPerwira,tmtPangkatTerakhir',
    )
    check(
      'periode berikut 1 Jan / 2 Jan / 28 Feb / 1 Jul / 2 Jul / 31 Agu (R5H42 K1b)',
      ['2027-01-01', '2027-01-02', '2027-02-28', '2027-07-01', '2027-07-02', '2027-08-31']
        .map(periodeBerikut)
        .join() === '2027-01-01,2027-07-01,2027-07-01,2027-07-01,2028-01-01,2028-01-01',
    )
    const A = (pangkat, tmtPangkat, dikumAkhir) => tahunMemenuhi({ pangkat, tmtPangkat, dikumAkhir })
    for (const [label, h, want] of [
      ['BRIGPOL SMA 1 Jan 2020 → 2027', A('BRIGPOL', '2020-01-01', 'SMA'), 'ok:2027'],
      ['BRIGPOL SMA 2 Jan 2020 → 2028', A('BRIGPOL', '2020-01-02', 'SMA'), 'ok:2028'],
      ['BRIGPOL D3 → 2026', A('BRIGPOL', '2020-01-01', 'D3'), 'ok:2026'],
      ['BRIGPOL S1 → 2025', A('BRIGPOL', '2020-01-01', 'S1'), 'ok:2025'],
      ['BRIGPOL S2 → 2024', A('BRIGPOL', '2020-01-01', 'S2'), 'ok:2024'],
      ['BRIPKA SMA Jun 2025 → 2027', A('BRIPKA', '2025-06-01', 'SMA'), 'ok:2027'],
      ['BRIPKA D3 Jun 2025 → 2026 (n=0)', A('BRIPKA', '2025-06-01', 'D3'), 'ok:2026'],
      ['AIPDA → langsung', A('AIPDA', '', ''), 'langsung:null'],
      ['AIPTU → langsung', A('AIPTU', '2020-01-01', 'SMA'), 'langsung:null'],
      ['BRIPDA → tanpa_aturan', A('BRIPDA', '2020-01-01', 'SMA'), 'tanpa_aturan:null'],
      ['BRIGPOL S3 → tanpa_aturan', A('BRIGPOL', '2020-01-01', 'S3'), 'tanpa_aturan:null'],
      ['BRIGPOL TMT kosong → data_kurang', A('BRIGPOL', '', 'SMA'), 'data_kurang:null'],
      ['BRIGPOL dikum kosong → data_kurang', A('BRIGPOL', '2020-01-01', ''), 'data_kurang:null'],
    ])
      check(`animo ${label}`, `${h.keterangan}:${h.tahun}` === want, `${h.keterangan}:${h.tahun}`)
    check(
      'tahunAnimo kumulatif (2024 → 2027), langsung → dari, 2035 → di luar',
      tahunAnimo({ keterangan: 'ok', tahun: 2024 }, 2027) === 2027 &&
        tahunAnimo({ keterangan: 'langsung', tahun: null }, 2027) === 2027 &&
        tahunAnimo({ keterangan: 'ok', tahun: 2035 }, 2027) === null,
    )
    check(
      'normDikum MTS→SMP, MA/SMK→SMA, D-3→D3, PAKET C→null, kosong→""',
      normDikum('MTS') === 'SMP' &&
        normDikum('ma') === 'SMA' &&
        normDikum('SMK') === 'SMA' &&
        normDikum('D-3') === 'D3' &&
        normDikum('PAKET C') === null &&
        normDikum('') === '',
    )
    const ru = rekapUkp({
      prediksi: [
        { pangkat: 'IPDA', keterangan: 'ok', tahunBerikutnya: 2027 },
        { pangkat: 'IPDA', keterangan: 'ok', tahunBerikutnya: 2027 },
        { pangkat: 'IPDA', keterangan: 'tidak_bisa', tahunBerikutnya: 2027 },
      ],
      rill: { IPTU: 10 },
      dsp: { IPTU: { jumlah: 12, version: 3 } },
      pensiun: { IPTU: { 2027: 1, 2028: 2 } },
      tahun: [2027, 2028],
    })
    check(
      'rekapUkp ± berjalan: 10−12=−2 → +2−1=−1 → −2=−3 (K17)',
      ru[0].selisih === -2 && ru[0].perTahun.map((t) => t.selisih).join() === '-1,-3' && ru[0].dspVersion === 3,
    )
    check(
      'rekapUkp DSP belum diisi → dsp/selisih null',
      ru[1].dsp === null && ru[1].selisih === null && ru[1].perTahun.every((t) => t.selisih === null),
    )

    log('\n1. Pembaca Animo (murni)')
    const b1 = bacaAnimo(
      berkas([
        baris(1, `${PREFIX}A1`, { ringkas: ['BRIGPOL', 63, 62] }),
        ['', '', '', '', '', '', '', '', '', ...Array(RINGKAS - 10).fill(''), 'BRIPKA', 67, 2], // baris ringkasan tanpa NRP dan nama
        baris(2.6666, `${PREFIX}A2`, { pangkat: 'IPDA' }),
        baris(3, `${PREFIX}A3`, { pangkat: 'SATPAM' }),
        baris(4, `${PREFIX}A4`, { riwayat: Array(17).fill('SD') }),
        baris(5, `${PREFIX}A5`, { riwayat: Array(16).fill('SD'), dikum: 'MA' }),
        baris(6, `${PREFIX}A6`, { dikum: 'PAKET C' }),
        baris(7, `${PREFIX}A7`, { tmt: '', dikum: '' }),
        baris(8, `${PREFIX}A8`),
        baris(9, `${PREFIX}a8`),
      ]),
    )
    const h = (n) => b1.hasil.find((x) => x.nrp?.toUpperCase() === `${PREFIX}${n}`.toUpperCase())
    check(
      'judul ringkasan PANGKAT di AA tidak memicu kolom_ganda (T1); blok riwayat I..X',
      b1.kolom.riwayat?.dari === 9 && b1.kolom.riwayat?.sampai === 24,
      JSON.stringify(b1.kolom),
    )
    check(
      'riwayat dibaca dari kolom tanpa judul; serial 44562 → 2022-01-01',
      JSON.stringify(h('A1').isi?.riwayatDikum) === '["SD","SMP","SMA"]' && h('A1').isi.tmtPangkat === '2022-01-01',
    )
    check('baris ringkasan tanpa NRP dan nama dilewati', b1.hasil.length === 9, String(b1.hasil.length))
    check('IPDA → pangkat_bukan_bintara; NO pecahan diabaikan', h('A2').galat?.kode === 'pangkat_bukan_bintara')
    check('SATPAM → pangkat_tidak_dikenal', h('A3').galat?.kode === 'pangkat_tidak_dikenal')
    check(
      'riwayat 17 kolom → riwayat_terlalu_panjang; 16 kolom sah (K45)',
      h('A4').galat?.kode === 'riwayat_terlalu_panjang' && h('A5').isi?.riwayatDikum.length === 16,
    )
    check(
      'DIKUM AKHIR MA → SMA; PAKET C → nilai_tidak_dikenal',
      h('A5').isi?.dikumAkhir === 'SMA' && h('A6').galat?.kode === 'nilai_tidak_dikenal',
    )
    check('TMT/dikum kosong tetap sah (K30)', h('A7').isi?.tmtPangkat === null && h('A7').isi?.dikumAkhir === '')
    check(
      'NRP ganda (beda huruf) → semua barisnya nrp_ganda',
      b1.hasil.filter((x) => x.galat?.kode === 'nrp_ganda').length === 2,
    )

    log('\n2. Hak')
    const kosong = berkas([baris(1, `${PREFIX}H1`)])
    check(
      'Kabagrenmin: GET animo/ukp/rekap 200',
      (await call(kabag, 'GET', ANIMO)).status === 200 &&
        (await call(kabag, 'GET', UKP)).status === 200 &&
        (await call(kabag, 'GET', `${ANIMO}/rekap`)).status === 200 &&
        (await call(kabag, 'GET', `${UKP}/rekap`)).status === 200,
    )
    check(
      'Kabagrenmin: impor/contoh/DSP 403',
      (await pratinjau(kabag, kosong)).status === 403 &&
        (await call(kabag, 'GET', `${ANIMO}/impor/contoh`)).status === 403 &&
        (await call(kabag, 'PUT', `${UKP}/dsp`, { items: [{ pangkat: 'IPTU', jumlah: 1, version: 0 }] })).status ===
          403,
    )
    const capK = (await call(ka, 'GET', '/api/v1/subbagsumda/personel/capabilities')).body
    const capB = (await call(kabag, 'GET', '/api/v1/subbagsumda/personel/capabilities')).body
    check(
      'capabilities canImportAnimo/canEditDsp: Kasubbag true, Kabag false',
      capK.canImportAnimo === true &&
        capK.canEditDsp === true &&
        capB.canImportAnimo === false &&
        capB.canEditDsp === false,
    )
    const contoh = await call(op, 'GET', `${ANIMO}/impor/contoh`)
    check(
      'contoh .xlsx dapat dibaca ulang oleh pembaca impor',
      contoh.status === 200 && bacaAnimo(contoh.bytes).hasil.length === 1,
      short(contoh),
    )
    check(
      'kunci query asing → 400',
      (await call(ka, 'GET', `${ANIMO}?x=1`)).status === 400 &&
        (await call(ka, 'GET', `${UKP}?x=1`)).status === 400 &&
        (await kirim(op, 'mode=pratinjau&x=1', kosong)).status === 400,
    )
    check(
      'nilai filter di luar daftar → 400',
      (await call(ka, 'GET', `${ANIMO}?pangkat=IPDA`)).status === 400 &&
        (await call(ka, 'GET', `${UKP}?pangkat=KOMBES`)).status === 400 &&
        (await call(ka, 'GET', `${ANIMO}?size=20`)).status === 400 &&
        (await call(ka, 'GET', `${UKP}/rekap?dari=1999`)).status === 400,
    )

    log('\n3. Alur impor (ganti utuh, K7/K29)')
    const sidik0 = await sidikMaster()
    const A_ = berkas([
      baris(1, `${PREFIX}B1`, { pangkat: 'BRIGPOL', tmt: 43831, dikum: 'SMA', riwayat: ['SD', 'SMP', 'SMA'] }),
      baris(2, `${PREFIX}B2`, { pangkat: 'BRIPKA', dikum: 'D3', riwayat: ['SD', 'SMP', 'SMA', 'D-3'] }),
      baris(3, `${PREFIX}B3`, { pangkat: 'AIPDA', jabatan: 'PS. KANIT' }),
      baris(4, `${PREFIX}B4`, { pangkat: 'IPDA' }),
    ])
    const n0 = await hitungAnimo()
    const p1 = await pratinjau(op, A_)
    check(
      'pratinjau: baru 3, galat 1, hilang 0',
      p1.status === 200 &&
        p1.body.ringkasan.baru === 3 &&
        p1.body.ringkasan.galat === 1 &&
        p1.body.ringkasan.hilang === 0 &&
        /^3\.0\.0\.0\.1\.[0-9a-f]{16}$/.test(p1.body.harap),
      short(p1),
    )
    check('pratinjau tidak menulis DB (animo + audit)', JSON.stringify(await hitungAnimo()) === JSON.stringify(n0))
    check(
      'pratinjau: belumDiMaster = 3, riwayat {dari:9,sampai:24}',
      p1.body.belumDiMaster === 3 && p1.body.kolom.riwayat.dari === 9,
    )
    const s1 = await simpan(op, A_, p1.body)
    check(
      'simpan = pratinjau',
      s1.status === 200 && s1.body.baru === 3 && s1.body.galat === 1 && s1.body.tertahan === 0,
      short(s1),
    )
    const r1 = (await sql.query('SELECT riwayat_dikum FROM sdl_sumda_animo WHERE nrp=$1', [`${PREFIX}B2`])).rows[0]
    check(
      'riwayat tersimpan berurutan, apa adanya (K28)',
      JSON.stringify(r1?.riwayat_dikum) === '["SD","SMP","SMA","D-3"]',
      JSON.stringify(r1),
    )
    const p2 = await pratinjau(op, A_)
    check(
      'impor ulang berkas sama → sama 3',
      p2.body.ringkasan.sama === 3 && p2.body.ringkasan.baru === 0 && p2.body.ringkasan.berubah === 0,
    )
    const v1 = (await sql.query("SELECT nrp, version FROM sdl_sumda_animo WHERE nrp LIKE 'R5H34-%' ORDER BY nrp")).rows
    const B_ = berkas([
      baris(1, `${PREFIX}B1`, {
        pangkat: 'BRIGPOL',
        tmt: 43831,
        dikum: 'SMA',
        riwayat: ['SD', 'SMP', 'SMA'],
        jabatan: 'BANIT BARU',
      }),
      baris(3, `${PREFIX}B3`, { pangkat: 'AIPDA', tmt: '31/02/2020' }),
      baris(5, `${PREFIX}B5`, { pangkat: 'BRIGPOL', nama: '=HYPERLINK("http://x","y")' }),
    ])
    const p3 = await pratinjau(op, B_)
    check(
      'berkas berkurang: baru 1, berubah 1, hilang 1 (B2), tertahan 1 (B3 galat), galat 1',
      p3.body.ringkasan.baru === 1 &&
        p3.body.ringkasan.berubah === 1 &&
        p3.body.ringkasan.hilang === 1 &&
        p3.body.ringkasan.tertahan === 1 &&
        p3.body.ringkasan.galat === 1 &&
        p3.body.hilang[0]?.nrp === `${PREFIX}B2`,
      JSON.stringify(p3.body.ringkasan),
    )
    check(
      'perubahan memuat kolom jabatan',
      p3.body.perubahan[0]?.kolom.some((k) => k.kolom === 'jabatan' && k.baru === 'BANIT BARU'),
    )
    const s3 = await simpan(op, B_, p3.body)
    const sesudah = new Map(
      (
        await sql.query(
          "SELECT nrp, jabatan, tmt_pangkat::text AS t, version FROM sdl_sumda_animo WHERE nrp LIKE 'R5H34-%'",
        )
      ).rows.map((r) => [r.nrp, r]),
    )
    check(
      'hilang benar-benar terhapus; tertahan tidak berubah; berubah naik versi',
      s3.status === 200 &&
        !sesudah.has(`${PREFIX}B2`) &&
        sesudah.get(`${PREFIX}B3`)?.version === v1.find((r) => r.nrp === `${PREFIX}B3`).version &&
        sesudah.get(`${PREFIX}B1`)?.version === 2 &&
        sesudah.get(`${PREFIX}B1`)?.jabatan === 'BANIT BARU',
      short(s3),
    )
    const nol = berkas([baris(1, `${PREFIX}C1`, { pangkat: 'IPDA' })])
    const p4 = await pratinjau(op, nol)
    check(
      'berkas tanpa baris sah → simpan 400 tidak_ada_baris_sah, daftar utuh',
      (await simpan(op, nol, p4.body)).body?.error === 'tidak_ada_baris_sah' && (await hitungAnimo()).n === 3,
    )
    const p5 = await pratinjau(op, B_)
    check('sidik beda → 409 berkas_berubah', (await simpan(op, A_, p5.body)).body?.error === 'berkas_berubah')
    await sql.query(
      "INSERT INTO sdl_sumda_animo(nrp,nama,pangkat,created_by,updated_by) VALUES($1,'Sela Waktu','BRIGPOL',$2,$2)",
      [`${PREFIX}SELA`, ka.id],
    )
    check(
      'harap usang (baris disisipkan di antara langkah) → 409 pratinjau_kedaluwarsa',
      (await simpan(op, B_, p5.body)).body?.error === 'pratinjau_kedaluwarsa',
    )
    // Review D2: jumlah sama, identitas baris yang dihapus beda → 409 (harap mengikat id:version, bukan hitungan saja).
    const p6 = await pratinjau(op, B_)
    await sql.query('DELETE FROM sdl_sumda_animo WHERE nrp=$1', [`${PREFIX}SELA`])
    await sql.query(
      "INSERT INTO sdl_sumda_animo(nrp,nama,pangkat,created_by,updated_by) VALUES($1,'Sela Tukar','BRIGPOL',$2,$2)",
      [`${PREFIX}SELA2`, ka.id],
    )
    const nTukar = await hitungAnimo()
    const s6 = await simpan(op, B_, p6.body)
    check(
      'hilang jumlahnya sama tapi NRP lain → 409 pratinjau_kedaluwarsa, tidak ada yang terhapus',
      s6.body?.error === 'pratinjau_kedaluwarsa' && JSON.stringify(await hitungAnimo()) === JSON.stringify(nTukar),
      short(s6),
    )
    await sql.query('DELETE FROM sdl_sumda_animo WHERE nrp=$1', [`${PREFIX}SELA2`])
    await sql.query(
      "INSERT INTO sdl_sumda_animo(nrp,nama,pangkat,created_by,updated_by) VALUES($1,'Sela Waktu','BRIGPOL',$2,$2)",
      [`${PREFIX}SELA`, ka.id],
    )
    // Atomik: pemicu sementara menggagalkan INSERT satu NRP setelah DELETE + UPDATE berjalan.
    try {
      await sql.query(`CREATE FUNCTION r5h34_bom() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN IF NEW.nrp = '${PREFIX}BOM' THEN RAISE EXCEPTION 'bom uji'; END IF; RETURN NEW; END $$`)
      await sql.query(
        'CREATE TRIGGER r5h34_bom BEFORE INSERT ON sdl_sumda_animo FOR EACH ROW EXECUTE FUNCTION r5h34_bom()',
      )
      pemicu = true
    } catch (e) {
      log(`  LEWAT  atomik: tidak bisa membuat pemicu (${e.message})`)
    }
    if (pemicu) {
      const sebelum = (await sql.query("SELECT md5(string_agg(t::text,'|' ORDER BY t.id)) AS h FROM sdl_sumda_animo t"))
        .rows[0].h
      const bom = berkas([baris(1, `${PREFIX}B1`, { jabatan: 'BERUBAH LAGI' }), baris(2, `${PREFIX}BOM`)])
      const pb = await pratinjau(op, bom)
      const sb = await simpan(op, bom, pb.body)
      const sesudahBom = (
        await sql.query("SELECT md5(string_agg(t::text,'|' ORDER BY t.id)) AS h FROM sdl_sumda_animo t")
      ).rows[0].h
      check(
        'atomik: galat di tengah simpan → 503, tidak ada yang berubah (hapus/ubah ikut batal)',
        sb.status === 503 && sebelum === sesudahBom,
        short(sb),
      )
    }
    await sql.query('DELETE FROM sdl_sumda_animo WHERE nrp=$1', [`${PREFIX}SELA`])
    check('impor Animo (pratinjau, simpan, gagal) tidak menyentuh Master Personel', (await sidikMaster()) === sidik0)
    // Kecocokan master (K19).
    await personel(`${PREFIX}B1`, { pangkat: 'BRIGPOL' }, ka.id)
    await personel(`${PREFIX}B5`, { pangkat: 'BRIPKA' }, ka.id)
    const daftar = (await call(ka, 'GET', `${ANIMO}?q=${PREFIX}&size=100`)).body
    const ko = (n) => daftar.items.find((i) => i.nrp === `${PREFIX}${n}`)?.kecocokan
    check(
      'kecocokan: cocok / pangkat_berbeda / belum_di_master',
      ko('B1') === 'cocok' && ko('B5') === 'pangkat_berbeda' && ko('B3') === 'belum_di_master',
      JSON.stringify(daftar.items.map((i) => [i.nrp, i.kecocokan])),
    )
    check(
      'filter kecocokan di SQL',
      (await call(ka, 'GET', `${ANIMO}?kecocokan=pangkat_berbeda`)).body.items.every(
        (i) => i.kecocokan === 'pangkat_berbeda',
      ),
    )
    check(
      'item memuat tahunMemenuhi/tahunAnimo/keterangan; AIPDA langsung',
      daftar.items.find((i) => i.nrp === `${PREFIX}B3`)?.keterangan === 'langsung' &&
        daftar.items.find((i) => i.nrp === `${PREFIX}B3`)?.tahunAnimo === daftar.dari,
    )

    log('\n4. Prediksi API')
    const perwira = [
      ['P1', { pangkat: 'IPDA', perwira: '2023-05-05', terakhir: '2023-05-05' }],
      ['P2', { pangkat: 'KOMPOL', dikbang: 'SESKO TNI', perwira: '2010-02-01', terakhir: '2023-02-15' }],
      ['P3', { pangkat: 'AKP', terakhir: '2022-01-01' }],
      ['P4', { pangkat: 'AKBP', dikbang: 'DIKLAT LAIN', perwira: '2000-01-01', terakhir: '2020-01-01' }],
      [
        'P5',
        { pangkat: 'IPTU', perwira: '2019-07-01', terakhir: '2023-07-01', lahir: '1968-02-29', pensiun: '2028-02-29' },
      ],
      [
        'P6',
        { pangkat: 'IPTU', perwira: '2019-07-01', terakhir: '2023-07-01', lahir: '1960-01-01', pensiun: '2020-01-01' },
      ],
      [
        'P7',
        { pangkat: 'AKP', perwira: '2014-02-28', terakhir: '2022-03-01', lahir: '1970-05-05', pensiun: '2031-01-01' },
      ],
    ]
    for (const [n, v] of perwira) await personel(`${PREFIX}${n}`, v, ka.id)
    const ukp = (await call(ka, 'GET', `${UKP}?bagian=${encodeURIComponent(BAGIAN)}&size=100`)).body
    for (const [n, v] of perwira) {
      const it = ukp.items.find((i) => i.nrp === `${PREFIX}${n}`)
      const want = prediksiUkp({
        pangkat: v.pangkat,
        dikbangAkhir: v.dikbang ?? '',
        dikum: '',
        tmtMds: '',
        tmtPangkatPerwira: v.perwira ?? '',
        tmtPangkatTerakhir: v.terakhir ?? '',
      })
      check(
        `prediksi ${n} ${v.pangkat} = fungsi murni (${want.keterangan})`,
        it && it.keterangan === want.keterangan && it.tmtBerikutnya === want.tmtBerikutnya && it.cabang === want.cabang,
        JSON.stringify(it),
      )
    }
    check(
      'ringkasan ok/tidakBisa/dataKurang',
      ukp.ringkasan.ok === 5 && ukp.ringkasan.tidakBisa === 1 && ukp.ringkasan.dataKurang === 1,
      JSON.stringify(ukp.ringkasan),
    )
    check(
      'filter keterangan/tahun/pangkat',
      (await call(ka, 'GET', `${UKP}?bagian=${encodeURIComponent(BAGIAN)}&keterangan=data_kurang`)).body.total === 1 &&
        (await call(ka, 'GET', `${UKP}?bagian=${encodeURIComponent(BAGIAN)}&tahun=2027&pangkat=IPTU`)).body.total === 2,
    )
    const PRIBADI = /tanggalLahir|agama|statusPernikahan|tanggal_lahir/
    check(
      'respons /ukp dan /animo tanpa kolom pribadi',
      !PRIBADI.test(JSON.stringify(ukp)) && !PRIBADI.test(JSON.stringify(daftar)),
    )

    log('\n5. Rekap UKP + DSP')
    const tahunIni = ukp.tahunIni
    const dari = tahunIni + 1
    const put = (a, items) => call(a, 'PUT', `${UKP}/dsp`, { items })
    const d1 = await put(op, [
      { pangkat: 'IPTU', jumlah: 10, version: 0 },
      { pangkat: 'AKP', jumlah: 5, version: 0 },
    ])
    check(
      'PUT DSP baru → 200 version 1',
      d1.status === 200 && d1.body.dsp.find((x) => x.pangkat === 'IPTU')?.version === 1,
      short(d1),
    )
    check(
      'version usang → 409 version_conflict, semuanya batal',
      (
        await put(op, [
          { pangkat: 'AKP', jumlah: 6, version: 1 },
          { pangkat: 'IPTU', jumlah: 11, version: 0 },
        ])
      ).body?.error === 'version_conflict' &&
        (await sql.query("SELECT jumlah FROM sdl_sumda_dsp WHERE pangkat='AKP'")).rows[0].jumlah === 5,
    )
    check(
      'KOMBES POL / duplikat / pecahan / kunci asing / kosong → 400',
      (await put(op, [{ pangkat: 'KOMBES POL', jumlah: 1, version: 0 }])).status === 400 &&
        (
          await put(op, [
            { pangkat: 'AKP', jumlah: 1, version: 1 },
            { pangkat: 'AKP', jumlah: 2, version: 1 },
          ])
        ).status === 400 &&
        (await put(op, [{ pangkat: 'AKP', jumlah: 1.5, version: 1 }])).status === 400 &&
        (await put(op, [{ pangkat: 'AKP', jumlah: 1, version: 1, x: 1 }])).status === 400 &&
        (await put(op, [])).status === 400,
    )
    const asing = await call(op, 'PUT', `${UKP}/dsp`, { items: [{ pangkat: 'AKP', jumlah: 1, version: 1 }], x: 1 })
    check(
      'kunci body asing di tingkat atas → 400 invalid_body (review D3)',
      asing.status === 400 && asing.body?.error === 'invalid_body',
      short(asing),
    )
    const d2 = await put(staf, [{ pangkat: 'IPTU', jumlah: 12, version: 1 }])
    check(
      'PUT DSP ubah → version 2',
      d2.status === 200 && d2.body.dsp.find((x) => x.pangkat === 'IPTU')?.version === 2,
      short(d2),
    )
    const rk = await call(ka, 'GET', `${UKP}/rekap`)
    // R5H42 (C22): catatan a/b/c/f dibuang, catatan pedoman p1–p6 ditambah; d/e/g tetap.
    check(
      'rekap: dari = tahun berjalan + 1, 4 tahun, 5 transisi, aturan p1–p6 + d/e/g',
      rk.status === 200 &&
        rk.body.dari === dari &&
        rk.body.tahun.length === 4 &&
        rk.body.baris.length === 5 &&
        rk.body.aturan.map((x) => x.kode).join() === 'p1,p2,p3,p4,p5,p6,d,e,g',
      short(rk),
    )
    const rillRef = Object.fromEntries(
      (
        await sql.query(`SELECT pangkat, count(*)::int AS n FROM sdl_sumda_personel
      WHERE deleted_at IS NULL AND status='Aktif' AND jenis IS DISTINCT FROM 'PNS' GROUP BY pangkat`)
      ).rows.map((r) => [r.pangkat, r.n]),
    )
    check(
      'RILL = hitungan SQL acuan',
      rk.body.baris.every((b) => b.rill === (rillRef[b.tujuan] ?? 0)),
      JSON.stringify(rk.body.baris.map((b) => [b.tujuan, b.rill])),
    )
    const penRef = (
      await sql.query(`SELECT pangkat, (extract(year FROM tanggal_lahir)+60)::int AS th, count(*)::int AS n FROM sdl_sumda_personel
      WHERE deleted_at IS NULL AND status='Aktif' AND jenis IS DISTINCT FROM 'PNS' AND tanggal_lahir IS NOT NULL GROUP BY 1,2`)
    ).rows
    check(
      'PENSIUN = tahun lahir + 60 (termasuk lahir 29 Feb), tiap tahun',
      rk.body.baris.every((b) =>
        b.perTahun.every((t) => t.pensiun === (penRef.find((r) => r.pangkat === b.tujuan && r.th === t.tahun)?.n ?? 0)),
      ),
    )
    const iptu = rk.body.baris.find((b) => b.tujuan === 'IPTU')
    let jalan = iptu.selisih
    const ukpTahun = async (asal, y) =>
      (await call(ka, 'GET', `${UKP}?pangkat=${asal}&tahun=${y}&keterangan=ok`)).body.total
    let okJalan = iptu.dsp === 12 && iptu.selisih === iptu.rill - 12 && iptu.dspVersion === 2
    for (const t of iptu.perTahun) {
      jalan = jalan + (await ukpTahun('IPDA', t.tahun)) - t.pensiun
      okJalan &&= t.selisih === jalan && t.ukp === (await ukpTahun('IPDA', t.tahun))
    }
    check('± berjalan IPDA>IPTU = RILL − DSP + UKP − PENSIUN (K17)', okJalan, JSON.stringify(iptu))
    check(
      'DSP belum diisi → dsp/selisih null (KOMBES)',
      rk.body.baris.find((b) => b.tujuan === 'KOMBES').selisih === null,
    )
    const catRef = (
      await sql.query(
        `SELECT count(*) FILTER (WHERE tanggal_lahir IS NULL)::int AS a,
        count(*) FILTER (WHERE (tanggal_lahir + interval '60 years')::date < (now() AT TIME ZONE 'Asia/Jakarta')::date)::int AS b,
        count(*) FILTER (WHERE tanggal_lahir IS NOT NULL AND tanggal_pensiun IS DISTINCT FROM (tanggal_lahir + interval '60 years')::date)::int AS c
      FROM sdl_sumda_personel WHERE deleted_at IS NULL AND status='Aktif' AND jenis IS DISTINCT FROM 'PNS' AND pangkat = ANY($1)`,
        [['IPTU', 'AKP', 'KOMPOL', 'AKBP', 'KOMBES']],
      )
    ).rows[0]
    const cat = rk.body.catatan
    check(
      'catatan tanpaTanggalLahir / lewatUsiaPensiun / pensiunBedaKoreksi = acuan (≥ 1 dari data uji)',
      cat.tanpaTanggalLahir === catRef.a &&
        cat.lewatUsiaPensiun === catRef.b &&
        cat.pensiunBedaKoreksi === catRef.c &&
        cat.lewatUsiaPensiun >= 1 &&
        cat.pensiunBedaKoreksi >= 1,
      JSON.stringify([cat, catRef]),
    )

    log('\n6. Rekap animo')
    const ra = await call(ka, 'GET', `${ANIMO}/rekap`)
    const acuan = rekapAnimo(
      (await sql.query('SELECT pangkat, tmt_pangkat::text AS t, dikum_akhir FROM sdl_sumda_animo')).rows.map((r) => ({
        pangkat: r.pangkat,
        tmtPangkat: r.t ?? '',
        dikumAkhir: r.dikum_akhir,
      })),
      dari,
    )
    check(
      'rekap animo = agregasi acuan, 8 tahun, catatan',
      ra.status === 200 &&
        JSON.stringify(ra.body.baris.map((b) => b.perTahun)) === JSON.stringify(acuan.baris.map((b) => b.perTahun)) &&
        ra.body.tahun.length === 8 &&
        ra.body.catatan.length > 0,
      short(ra),
    )
    check(
      '?dari di luar rentang → 400; ?dari=tahun berjalan diterima',
      (await call(ka, 'GET', `${ANIMO}/rekap?dari=${tahunIni + 11}`)).status === 400 &&
        (await call(ka, 'GET', `${ANIMO}/rekap?dari=${tahunIni}`)).body.dari === tahunIni,
    )

    log('\n7. Dashboard')
    const dash = (await call(ka, 'GET', '/api/v1/subbagsumda/dashboard')).body.totals
    check(
      'kunci lama tetap ada + ukpTahunDepan/animoTahunDepan',
      ['personel', 'aktif', 'alert', 'cutiMenunggu', 'arsipRetensi30'].every((k) => k in dash) &&
        dash.ukpTahunDepan === (await call(ka, 'GET', `${UKP}?tahun=${dari}&keterangan=ok`)).body.total &&
        dash.animoTahunDepan === ra.body.total.perTahun[0],
      JSON.stringify(dash),
    )

    log('\n8. Ekspor')
    const eks = (a, modul, qs = '') => call(a, 'GET', `/api/v1/subbagsumda/laporan/ekspor/${modul}${qs}`)
    const lcap = (await call(ka, 'GET', '/api/v1/subbagsumda/laporan/capabilities')).body
    check(
      '/laporan/capabilities: 21 modul (R5H46 +kendaraan; R5H42 +ukp-bintara, ukp-berkas; R5H39 +kgb, kgb-jadwal; R5H40 +satyalancana, satyalancana-calon)',
      Object.keys(lcap.modul).length === 21 &&
        ['ukp', 'ukp-rekap', 'animo', 'animo-rekap'].every((m) => lcap.modul[m] === true),
    )
    for (const modul of ['ukp', 'ukp-rekap', 'animo', 'animo-rekap']) {
      const r = await eks(ka, modul)
      const h0 = MODUL_EKSPOR[modul].header
      const header = (typeof h0 === 'function' ? h0({}, { tahunIni }) : h0).map(sel).join(';')
      check(
        `${modul}: 200 CSV ber-BOM, header sesuai`,
        r.status === 200 &&
          r.bytes.subarray(0, 3).equals(BOM) &&
          r.bytes.subarray(3).toString('utf8').split('\r\n')[0] === header,
        short(r),
      )
    }
    const csvAnimo = (await eks(ka, 'animo')).bytes.toString('utf8')
    check("=HYPERLINK di nama diberi awalan '", csvAnimo.includes(`"'=HYPERLINK(""http://x"",""y"")"`))
    check(
      'op tanpa E → 403; ?dari di luar rentang → 400',
      (await eks(op, 'ukp')).status === 403 && (await eks(ka, 'ukp-rekap', `?dari=${tahunIni + 20}`)).status === 400,
    )
    const evEks = (
      await sql.query(
        "SELECT metadata FROM sdl_audit_events WHERE event_key='subbagsumda.laporan.export' AND created_at >= $1 ORDER BY created_at",
        [mulai],
      )
    ).rows
    check(
      'audit subbagsumda.laporan.export tercatat untuk 4 modul',
      ['ukp', 'ukp-rekap', 'animo', 'animo-rekap'].every((m) => evEks.some((e) => e.metadata.modul === m)),
    )

    log('\n9. Audit tanpa PII')
    const ev = (
      await sql.query(
        `SELECT event_key, subject_id, metadata FROM sdl_audit_events
      WHERE event_key IN ('subbagsumda.animo.impor','subbagsumda.ukp.dsp') AND created_at >= $1`,
        [mulai],
      )
    ).rows
    const imp = ev.filter((e) => e.event_key === 'subbagsumda.animo.impor')
    check(
      'animo.impor: satu event per simpan, metadata hanya hitungan',
      imp.length === 2 &&
        imp.every((e) => Object.keys(e.metadata).sort().join() === 'baris,baru,berubah,galat,hilang,sama,tertahan'),
    )
    const dsp = ev.filter((e) => e.event_key === 'subbagsumda.ukp.dsp')
    check(
      'ukp.dsp: per pangkat berubah {pangkat,lama,baru,version}',
      dsp.length === 3 && dsp.every((e) => Object.keys(e.metadata).sort().join() === 'baru,lama,pangkat,version'),
    )
    check('tidak ada NRP/nama di audit', !new RegExp(`${PREFIX}|Uji Animo|HYPERLINK`).test(JSON.stringify(ev)))
  } finally {
    if (pemicu) {
      await sql.query('DROP TRIGGER IF EXISTS r5h34_bom ON sdl_sumda_animo')
      await sql.query('DROP FUNCTION IF EXISTS r5h34_bom()')
    }
    await sql.query(
      "DELETE FROM sdl_audit_events WHERE event_key IN ('subbagsumda.animo.impor','subbagsumda.ukp.dsp') AND created_at >= $1",
      [mulai],
    )
    await sql.query('DELETE FROM sdl_sumda_animo')
    await sql.query('DELETE FROM sdl_sumda_dsp')
    await sql.query(
      'INSERT INTO sdl_sumda_animo SELECT * FROM jsonb_populate_recordset(NULL::sdl_sumda_animo, $1::jsonb)',
      [JSON.stringify(asliAnimo)],
    )
    await sql.query(
      'INSERT INTO sdl_sumda_dsp SELECT * FROM jsonb_populate_recordset(NULL::sdl_sumda_dsp, $1::jsonb)',
      [JSON.stringify(asliDsp)],
    )
    const kembali = (
      await sql.query(
        'SELECT (SELECT count(*) FROM sdl_sumda_animo)::int AS a, (SELECT count(*) FROM sdl_sumda_dsp)::int AS d',
      )
    ).rows[0]
    check('data Animo/DSP asli dikembalikan', kembali.a === asliAnimo.length && kembali.d === asliDsp.length)
    await bersihkanPersonel()
  }
  log(fail ? `\nR5H34 GAGAL — ${fail} cek.` : '\nR5H34 LULUS.')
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
