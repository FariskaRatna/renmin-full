import pg from 'pg'

import { HttpClient } from '../harness/client.js'
import { loadConfig } from '../harness/config.js'
import { HarnessDb } from '../harness/db.js'
import { buildXlsx } from '../src/http/xlsx.js'
import { sel } from '../src/modules/subbagsumda/csv.js'
import { MODUL_EKSPOR } from '../src/modules/subbagsumda/ekspor.js'
import {
  ESELON,
  PANGKAT_BINTARA,
  daftarBerkas,
  golonganUkp,
  jenjangDikum,
  normEselon,
  periodeBerikut,
  periodeSah,
  prediksiBintara,
  prediksiUkp,
  syaratEselon,
  tambahTahunExcel,
} from '../src/modules/subbagsumda/ukp-aturan.js'
import { awalanUji, nipUji, nrpUji, sqlNomorUji } from './sumda-nomor-uji.js'

let fail = 0
const log = (...p) => console.log(...p)
const check = (label, ok, detail = '') => {
  if (!ok) fail++
  log(`${ok ? '  OK    ' : '  GAGAL '} ${label}${detail ? ` — ${detail}` : ''}`)
}

function bagian0() {
  log('\n0a. Perwira: setiap sel tabel pedoman')
  const PERW = '2000-03-10'
  const AKHIR = '2020-03-10'
  const U = (x) =>
    prediksiUkp({
      dikbangAkhir: '',
      dikum: '',
      dikumStatus: '',
      dikumAkreditasi: '',
      nivelering: '',
      tmtMds: '',
      tmtPangkatPerwira: PERW,
      tmtPangkatTerakhir: AKHIR,
      ...x,
    })
  // [label, masukan, cabang, MDP tahun | null (tidak_bisa), MDDP tahun, kurangPendidikan]
  const kasus = [
    ...[
      'SESPIMMEN',
      'SESKO TNI',
      'SESKO AD',
      'SESKO AL',
      'SESKO AU',
      'PKN TK II',
      'DIKLATPIM TK.II',
      'SESPIMTI',
      'LEMHANNAS',
      'SUB SPESIALIS',
    ].flatMap((d) => [
      [`AKBP ${d}`, { pangkat: 'AKBP', dikbangAkhir: d }, 'sespim', 21, 4, ''],
      [`KOMPOL ${d}`, { pangkat: 'KOMPOL', dikbangAkhir: d }, 'sespim', 17, 4, ''],
    ]),
    ['AKBP sespimmen huruf kecil', { pangkat: 'AKBP', dikbangAkhir: ' sespimmen ' }, 'sespim', 21, 4, ''],
    ['AKBP S3 Dinas (R4)', { pangkat: 'AKBP', dikum: 'S3', dikumStatus: 'Dinas' }, 'sespim', 21, 4, ''],
    ['AKBP S2 STIK PTIK tanpa status (R1)', { pangkat: 'AKBP', dikbangAkhir: 'S2 STIK PTIK' }, 's2_s3', 27, 8, ''],
    ['AKBP S2 Dinas', { pangkat: 'AKBP', dikum: 'S2', dikumStatus: 'Dinas' }, 's2_s3', 27, 8, ''],
    [
      'AKBP S3 Non Dinas B',
      { pangkat: 'AKBP', dikum: 'S3', dikumStatus: 'Non Dinas', dikumAkreditasi: 'B' },
      's2_s3',
      27,
      8,
      '',
    ],
    [
      'AKBP S3 Non Dinas A',
      { pangkat: 'AKBP', dikum: 'S3', dikumStatus: 'Non Dinas', dikumAkreditasi: 'A' },
      's2_s3',
      27,
      8,
      '',
    ],
    [
      'AKBP S3 Non Dinas C → tidak bisa',
      { pangkat: 'AKBP', dikum: 'S3', dikumStatus: 'Non Dinas', dikumAkreditasi: 'C' },
      'lain',
      null,
      null,
      '',
    ],
    [
      'AKBP S2 Non Dinas B → tidak bisa',
      { pangkat: 'AKBP', dikum: 'S2', dikumStatus: 'Non Dinas', dikumAkreditasi: 'B' },
      'lain',
      null,
      null,
      '',
    ],
    [
      'AKBP S3 tanpa status → tidak bisa + data kurang',
      { pangkat: 'AKBP', dikum: 'S3' },
      'lain',
      null,
      null,
      'dikumStatus',
    ],
    ['AKBP PTIK → tidak bisa', { pangkat: 'AKBP', dikbangAkhir: 'PTIK' }, 'lain', null, null, ''],
    ['KOMPOL S3 Dinas', { pangkat: 'KOMPOL', dikum: 'S3', dikumStatus: 'Dinas' }, 'sespim', 17, 4, ''],
    [
      'KOMPOL SESPIMMEN + S3 tanpa status (cabang terbaik, tanpa tanda)',
      { pangkat: 'KOMPOL', dikbangAkhir: 'SESPIMMEN', dikum: 'S3' },
      'sespim',
      17,
      4,
      '',
    ],
    ['KOMPOL S2 Dinas', { pangkat: 'KOMPOL', dikum: 'S2', dikumStatus: 'Dinas' }, 's2_s3', 19, 6, ''],
    [
      'KOMPOL S-2 HUKUM Dinas (R7)',
      { pangkat: 'KOMPOL', dikum: 'S-2 HUKUM', dikumStatus: 'Dinas' },
      's2_s3',
      19,
      6,
      '',
    ],
    ['KOMPOL S2 STIK PTIK (R1)', { pangkat: 'KOMPOL', dikbangAkhir: 'S2 STIK PTIK' }, 's2_s3', 19, 6, ''],
    ...['PTIK', 'S1 STIK PTIK', 'SESPIMMA', 'PKN TK III', 'DIKLATPIM TK.III', 'SPESIALIS'].flatMap((d) => [
      [`KOMPOL ${d}`, { pangkat: 'KOMPOL', dikbangAkhir: d }, 'ptik', 21, 8, ''],
      [`AKP ${d}`, { pangkat: 'AKP', dikbangAkhir: d }, 'ptik', 13, 5, ''],
    ]),
    [
      'KOMPOL S2 Non Dinas B (24/9)',
      { pangkat: 'KOMPOL', dikum: 'S2', dikumStatus: 'Non Dinas', dikumAkreditasi: 'B' },
      's2_non_dinas',
      24,
      9,
      '',
    ],
    [
      'KOMPOL S3 Non Dinas A (R2)',
      { pangkat: 'KOMPOL', dikum: 'S3', dikumStatus: 'Non Dinas', dikumAkreditasi: 'A' },
      's2_non_dinas',
      24,
      9,
      '',
    ],
    [
      'KOMPOL S2 Non Dinas C → lain',
      { pangkat: 'KOMPOL', dikum: 'S2', dikumStatus: 'Non Dinas', dikumAkreditasi: 'C' },
      'lain',
      27,
      10,
      '',
    ],
    [
      'KOMPOL S2 Non Dinas tanpa akreditasi → lain + data kurang',
      { pangkat: 'KOMPOL', dikum: 'S2', dikumStatus: 'Non Dinas' },
      'lain',
      27,
      10,
      'dikumAkreditasi',
    ],
    [
      'KOMPOL S2 tanpa status → lain + data kurang (K2)',
      { pangkat: 'KOMPOL', dikum: 'S2' },
      'lain',
      27,
      10,
      'dikumStatus',
    ],
    [
      'KOMPOL S1 → lain',
      { pangkat: 'KOMPOL', dikum: 'S1', dikumStatus: 'Non Dinas', dikumAkreditasi: 'A' },
      'lain',
      27,
      10,
      '',
    ],
    ['AKP S2 Dinas', { pangkat: 'AKP', dikum: 'S2', dikumStatus: 'Dinas' }, 's2_s3', 13, 5, ''],
    ['AKP S3 Dinas', { pangkat: 'AKP', dikum: 'S3', dikumStatus: 'Dinas' }, 's2_s3', 13, 5, ''],
    [
      'AKP S3 Non Dinas B',
      { pangkat: 'AKP', dikum: 'S3', dikumStatus: 'Non Dinas', dikumAkreditasi: 'B' },
      's2_s3',
      13,
      5,
      '',
    ],
    [
      'AKP S3 Non Dinas C → lain (R3)',
      { pangkat: 'AKP', dikum: 'S3', dikumStatus: 'Non Dinas', dikumAkreditasi: 'C' },
      'lain',
      17,
      9,
      '',
    ],
    ['AKP SESPIMMEN', { pangkat: 'AKP', dikbangAkhir: 'SESPIMMEN' }, 's2_s3', 13, 5, ''],
    [
      'AKP S2 Non Dinas B (15/7)',
      { pangkat: 'AKP', dikum: 's2', dikumStatus: 'Non Dinas', dikumAkreditasi: 'B' },
      's2_non_dinas',
      15,
      7,
      '',
    ],
    [
      'AKP S2 Non Dinas C → lain',
      { pangkat: 'AKP', dikum: 'S2', dikumStatus: 'Non Dinas', dikumAkreditasi: 'C' },
      'lain',
      17,
      9,
      '',
    ],
    ['AKP S2 tanpa status → lain + data kurang', { pangkat: 'AKP', dikum: 'S2' }, 'lain', 17, 9, 'dikumStatus'],
    ['AKP Non Dikbang', { pangkat: 'AKP', dikum: 'SMA' }, 'lain', 17, 9, ''],
    ['IPTU', { pangkat: 'IPTU', dikum: 'S2' }, 'semua', 8, 4, ''],
    ['IPDA', { pangkat: 'IPDA' }, 'semua', 4, 4, ''],
  ]
  for (const [label, x, cabang, mdp, mddp, kp] of kasus) {
    const h = U(x)
    const okKp = h.kurangPendidikan.join() === kp
    if (mdp === null) {
      check(
        `UKP ${label}`,
        h.keterangan === 'tidak_bisa' && h.cabang === cabang && h.tmtBerikutnya === null && okKp,
        `${h.keterangan} ${h.cabang} [${h.kurangPendidikan}]`,
      )
      continue
    }
    const m1 = tambahTahunExcel(PERW, mdp)
    const m2 = tambahTahunExcel(AKHIR, mddp)
    check(
      `UKP ${label}`,
      h.keterangan === 'ok' &&
        h.cabang === cabang &&
        h.mdp === m1 &&
        h.mddp === m2 &&
        h.tmtBerikutnya === periodeBerikut(m1 > m2 ? m1 : m2) &&
        okKp &&
        h.kurang.length === 0,
      `${h.keterangan} ${h.cabang} ${h.mdp}/${h.mddp}/${h.tmtBerikutnya} [${h.kurangPendidikan}]`,
    )
  }
  check(
    'UKP KOMBES / BRIPKA → tidak_bisa',
    U({ pangkat: 'KOMBES' }).keterangan === 'tidak_bisa' && U({ pangkat: 'BRIPKA' }).keterangan === 'tidak_bisa',
  )
  const kurang = U({ pangkat: 'IPTU', tmtPangkatPerwira: '', tmtPangkatTerakhir: '' })
  check(
    'UKP tanpa TMT → data_kurang, kurang[] hanya TMT (R8)',
    kurang.keterangan === 'data_kurang' &&
      kurang.kurang.join() === 'tmtPangkatPerwira,tmtPangkatTerakhir' &&
      kurang.kurangPendidikan.length === 0,
  )
  const mds = U({
    pangkat: 'IPDA',
    tmtMds: '2023-02-10',
    tmtPangkatPerwira: '2020-01-01',
    tmtPangkatTerakhir: '2024-05-31',
  })
  check(
    'UKP IPDA ber-MDS: MDP dari MDS, MDDP dari TMT terakhir apa adanya (K1c)',
    mds.dasarMdp === 'tmtMds' &&
      mds.mdp === '2027-02-10' &&
      mds.mddp === '2028-05-31' &&
      mds.tmtBerikutnya === '2028-07-01',
    JSON.stringify(mds),
  )
  const hari = U({ pangkat: 'IPTU', tmtPangkatPerwira: '2019-07-02', tmtPangkatTerakhir: '2023-07-01' })
  check(
    'UKP max memperhitungkan hari (2 Jul > 1 Jul → 1 Jan berikutnya)',
    hari.tmtBerikutnya === '2028-01-01',
    hari.tmtBerikutnya,
  )
  check('29 Feb + 1 tahun melimpah ke 1 Mar (R11)', tambahTahunExcel('2024-02-29', 1) === '2025-03-01')

  log('\n0b. Periode UKP (K1b)')
  const per = [
    ['2027-01-01', '2027-01-01'],
    ['2027-01-02', '2027-07-01'],
    ['2027-02-28', '2027-07-01'],
    ['2028-02-29', '2028-07-01'],
    ['2027-06-30', '2027-07-01'],
    ['2027-07-01', '2027-07-01'],
    ['2027-07-02', '2028-01-01'],
    ['2027-08-31', '2028-01-01'],
    ['2027-12-31', '2028-01-01'],
  ]
  for (const [a, b] of per) check(`periodeBerikut(${a}) = ${b}`, periodeBerikut(a) === b, periodeBerikut(a))
  check('periodeBerikut kosong/salah → null', periodeBerikut('') === null && periodeBerikut('2027-1-1') === null)
  check(
    'periodeSah hanya 1 Jan / 1 Jul 2000–2100',
    periodeSah('2027-01-01') &&
      periodeSah('2027-07-01') &&
      !periodeSah('2027-03-01') &&
      !periodeSah('2027-07-02') &&
      !periodeSah('1999-07-01') &&
      !periodeSah('2101-01-01') &&
      !periodeSah('2027-1-01') &&
      !periodeSah('2027-13-01'),
  )

  log('\n0c. Eselon (K3/K8)')
  check(
    'daftar eselon = Perkap 9/2016 (12 nilai)',
    ESELON.join() === 'I.A,I.B,II.A,II.B.1,II.B.2,II.B.3,III.A.1,III.A.2,III.B.1,III.B.2,IV.A,IV.B',
  )
  for (const [e, m, want] of [
    ['II.B.3', 'II.B.3', 'memenuhi'],
    ['II.B.1', 'II.B.3', 'memenuhi'],
    ['I.A', 'II.B.3', 'memenuhi'],
    ['III.A.1', 'II.B.3', 'belum'],
    ['III.A.2', 'III.A.2', 'memenuhi'],
    ['III.B.1', 'III.A.2', 'belum'],
    ['III.B.1', 'III.B', 'memenuhi'],
    ['III.B.2', 'III.B', 'memenuhi'],
    ['IV.A', 'III.B', 'belum'],
    ['IV.A', 'IV.B', 'memenuhi'],
    ['IV.B', 'IV.B', 'memenuhi'],
    ['', 'IV.B', 'kosong'],
    ['  ', 'IV.B', 'kosong'],
    ['V.A', 'IV.B', 'tidak_dikenal'],
    ['IIIB2', 'III.B', 'memenuhi'],
    ['IIB3', 'II.B.3', 'memenuhi'],
    ['IVA', 'III.B', 'belum'],
    ['Kasubbag', 'IV.B', 'tidak_dikenal'],
    ['III.B', 'III.B', 'memenuhi'],
    ['III.A.3', 'III.A.2', 'tidak_dikenal'],
  ]) {
    check(`syaratEselon(${e || '∅'}, ${m}) = ${want}`, syaratEselon(e, m) === want, syaratEselon(e, m))
  }
  for (const [t, want] of [
    ['IIIB2', 'III.B.2'],
    ['III.B.2', 'III.B.2'],
    ['iii b 2', 'III.B.2'],
    ['III-B-2', 'III.B.2'],
    ['IVA', 'IV.A'],
    ['IV.B', 'IV.B'],
    ['IA', 'I.A'],
    ['IIA', 'II.A'],
    ['IIIB', 'III.B'],
    ['IIB', 'II.B'],
    ['IIIA3', null],
    ['VA', null],
    ['IIA1', null],
    ['', null],
    ['Kasubbag', null],
    ['III/a', 'III.A'],
  ]) {
    check(`normEselon(${t || '∅'}) = ${want}`, normEselon(t) === want, String(normEselon(t)))
  }
  const es = [
    U({ pangkat: 'AKP', nivelering: 'IVA' }),
    U({ pangkat: 'AKP', nivelering: 'IIIB2' }),
    U({ pangkat: 'AKP' }),
    U({ pangkat: 'AKP', nivelering: 'Kanit' }),
  ]
  check(
    'UKP AKP: minimal III.B; Nivelering tidak menggeser tanggal',
    es.every((h) => h.eselonMinimal === 'III.B' && h.tmtBerikutnya === es[2].tmtBerikutnya) &&
      es.map((h) => h.syaratEselon).join() === 'belum,memenuhi,kosong,tidak_dikenal' &&
      es[1].eselon === 'III.B.2' &&
      es[3].eselon === null,
  )
  check(
    'UKP IPDA → IPTU minimal IV.B (M2); AKBP → KOMBES II.B.3; tidak_bisa tetap membawa syarat eselon',
    U({ pangkat: 'IPDA' }).eselonMinimal === 'IV.B' &&
      U({ pangkat: 'AKBP', dikbangAkhir: 'PTIK', nivelering: 'IIB3' }).syaratEselon === 'memenuhi',
  )

  log('\n0d. Bintara (K4, K6)')
  const B = (x) =>
    prediksiBintara({ tmtPangkatTerakhir: '2020-03-10', dikum: '', dikumAkreditasi: '', dikjur: '', ...x })
  for (const [p, tujuan, th, reg] of [
    ['BRIPDA', 'BRIPTU', 5, '2025-07-01'],
    ['BRIPTU', 'BRIGPOL', 5, '2025-07-01'],
    ['BRIGPOL', 'BRIPKA', 6, '2026-07-01'],
    ['BRIPKA', 'AIPDA', 6, '2026-07-01'],
    ['AIPDA', 'AIPTU', 5, '2025-07-01'],
  ]) {
    const h = B({ pangkat: p })
    check(
      `bintara ${p} → ${tujuan} MDDP ${th}`,
      h.keterangan === 'ok' &&
        h.pangkatTujuan === tujuan &&
        h.mddp === `${2020 + th}-03-10` &&
        h.tmtReguler === reg &&
        h.tmtPercepatan === null &&
        h.percepatan.bulan === 0,
      JSON.stringify(h),
    )
  }
  check('PANGKAT_BINTARA = BRIPDA…AIPDA', PANGKAT_BINTARA.join() === 'BRIPDA,BRIPTU,BRIGPOL,BRIPKA,AIPDA')
  for (const [label, x, bulan, dikjur, ijazah, tmtP] of [
    ['Dikjur 6 bulan', { dikjur: 'DIKJUR RESKRIM' }, 6, true, false, '2026-01-01'],
    ['ijazah S1 A 12 bulan', { dikum: 'S1', dikumAkreditasi: 'A' }, 12, false, true, '2025-07-01'],
    ['ijazah S2 B', { dikum: 'S2 HUKUM', dikumAkreditasi: 'B' }, 12, false, true, '2025-07-01'],
    ['ijazah S3 B', { dikum: 'S3', dikumAkreditasi: 'B' }, 12, false, true, '2025-07-01'],
    ['ijazah S1 C → tanpa percepatan', { dikum: 'S1', dikumAkreditasi: 'C' }, 0, false, false, null],
    ['ijazah S2 tanpa akreditasi → tanpa percepatan', { dikum: 'S2' }, 0, false, false, null],
    ['D3 A → tanpa percepatan', { dikum: 'D3', dikumAkreditasi: 'A' }, 0, false, false, null],
    [
      'Dikjur + ijazah kumulatif 18 bulan',
      { dikjur: 'DIKJUR LANTAS', dikum: 'S1', dikumAkreditasi: 'B' },
      18,
      true,
      true,
      '2025-01-01',
    ],
    [
      'Dikjur sudah dipakai → ijazah saja',
      { dikjur: 'X', percepatanDikjurDipakai: true, dikum: 'S1', dikumAkreditasi: 'A' },
      12,
      false,
      true,
      '2025-07-01',
    ],
    [
      'keduanya sudah dipakai → tanpa percepatan',
      { dikjur: 'X', percepatanDikjurDipakai: true, dikum: 'S1', dikumAkreditasi: 'A', percepatanIjazahDipakai: true },
      0,
      false,
      false,
      null,
    ],
    ['Dikjur spasi saja → tanpa percepatan', { dikjur: '   ' }, 0, false, false, null],
  ]) {
    const h = B({ pangkat: 'BRIGPOL', ...x })
    check(
      `bintara ${label}`,
      h.percepatan.bulan === bulan &&
        h.percepatan.dikjur === dikjur &&
        h.percepatan.ijazah === ijazah &&
        h.tmtPercepatan === tmtP &&
        h.tmtReguler === '2026-07-01',
      JSON.stringify(h),
    )
  }
  const bk = B({ pangkat: 'BRIPKA', tmtPangkatTerakhir: '', dikjur: 'X' })
  check(
    'bintara tanpa TMT → data_kurang, percepatan tetap terbaca',
    bk.keterangan === 'data_kurang' &&
      bk.kurang.join() === 'tmtPangkatTerakhir' &&
      bk.tmtReguler === null &&
      bk.tmtPercepatan === null &&
      bk.percepatan.bulan === 6,
  )
  check('bintara AIPTU → tidak_bisa', B({ pangkat: 'AIPTU' }).keterangan === 'tidak_bisa')
  check(
    'jenjangDikum S1/S-2/s3/SMA/S21',
    [jenjangDikum('S1'), jenjangDikum('S-2'), jenjangDikum('s3 x'), jenjangDikum('SMA'), jenjangDikum('S21')].join() ===
      '1,2,3,,',
  )

  log('\n0e. Daftar berkas (K5, R14)')
  const pama = daftarBerkas('AKP')
  const pamen = daftarBerkas('KOMPOL')
  const bin = daftarBerkas('BRIPDA')
  check(
    'PAMA 12 butir p01–p12, tanpa kunci',
    pama.length === 12 && pama[11].kode === 'p12' && pama.every((b) => !b.terkunci),
  )
  check(
    'PAMEN p12 terkunci, butir lain tidak',
    pamen
      .filter((b) => b.terkunci)
      .map((b) => b.kode)
      .join() === 'p12',
  )
  check(
    'bintara 11 butir b01–b11',
    bin.length === 11 && bin[0].kode === 'b01' && bin[10].kode === 'b11' && bin.every((b) => !b.terkunci),
  )
  check(
    'bukan calon → null (AIPTU, KOMBES, PNS)',
    daftarBerkas('AIPTU') === null && daftarBerkas('KOMBES') === null && daftarBerkas('') === null,
  )
  check(
    'golongan',
    golonganUkp('IPDA') === 'perwira' && golonganUkp('AIPDA') === 'bintara' && golonganUkp('AIPTU') === null,
  )
}

const PER = '/api/v1/subbagsumda/personel'
const UKP = '/api/v1/subbagsumda/ukp'
const AWALAN = awalanUji('42')
const N = (label) => nrpUji(AWALAN, label)
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
let config
let db
let sql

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
    pangkat: 'AKP',
    status: 'Aktif',
    pensiun: '2060-01-01',
    bagian: '',
    perwira: null,
    terakhir: null,
    mds: null,
    dikbang: '',
    dikum: '',
    dikumStatus: '',
    akreditasi: '',
    nivelering: '',
    dikjur: '',
    pDikjur: false,
    pIjazah: false,
    registry: false,
    ...v,
  }
  return (
    await sql.query(
      `INSERT INTO sdl_sumda_personel(nrp,nip,nama,jenis,pangkat,status,tanggal_pensiun,unit_kerja,tmt_pangkat_perwira,tmt_pangkat_terakhir,
       tmt_mds,dikbang_akhir,dikum,dikum_status,dikum_akreditasi,nivelering,dikjur,percepatan_dikjur_dipakai,percepatan_ijazah_dipakai,
       source_registry_id,created_by,updated_by)
     VALUES($1,$2,$3,$4,$5,$6,$7::date,$8,$9::date,$10::date,$11::date,$12,$13,$14,$15,$16,$17,$18,$19,
       CASE WHEN $20 THEN gen_random_uuid() END,$21,$21)
     RETURNING id::text, version`,
      [
        x.nrp,
        x.nip,
        `Uji UKP ${label}`,
        x.jenis,
        x.pangkat,
        x.status,
        x.pensiun,
        x.bagian,
        x.perwira,
        x.terakhir,
        x.mds,
        x.dikbang,
        x.dikum,
        x.dikumStatus,
        x.akreditasi,
        x.nivelering,
        x.dikjur,
        x.pDikjur,
        x.pIjazah,
        x.registry,
        actor.id,
      ],
    )
  ).rows[0]
}
const kolomMaster = async (id) =>
  (
    await sql.query(
      `SELECT dikum_status, dikum_akreditasi, dikjur, percepatan_dikjur_dipakai AS pd, percepatan_ijazah_dipakai AS pi, nivelering, version
     FROM sdl_sumda_personel WHERE id=$1::uuid`,
      [id],
    )
  ).rows[0]

async function bersihkan() {
  const pids = (await sql.query(`SELECT id::text FROM sdl_sumda_personel WHERE ${sqlNomorUji(AWALAN)}`)).rows.map(
    (r) => r.id,
  )
  if (!pids.length) return
  const bids = (
    await sql.query('SELECT id::text FROM sdl_sumda_ukp_berkas WHERE personel_id = ANY($1::uuid[])', [pids])
  ).rows.map((r) => r.id)
  await sql.query('DELETE FROM sdl_sumda_ukp_berkas_item WHERE berkas_id = ANY($1::uuid[])', [bids])
  await sql.query('DELETE FROM sdl_sumda_ukp_berkas WHERE id = ANY($1::uuid[])', [bids])
  await sql.query(
    `DELETE FROM sdl_audit_events WHERE subject_type IN ('subbagsumda.personel','subbagsumda.ukp.berkas')
    AND subject_id = ANY($1::text[])`,
    [[...pids, ...bids]],
  )
  await sql.query('DELETE FROM sdl_sumda_pensiun_tinjau WHERE personel_id = ANY($1::uuid[])', [pids])
  await sql.query('DELETE FROM sdl_sumda_personel WHERE id = ANY($1::uuid[])', [pids])
}

const berkasImpor = (judul, rows) =>
  buildXlsx([
    {
      name: 'DATA KGB DAN SL',
      rows: [judul.map((j) => ({ v: j, bold: true })), ...rows.map((r) => judul.map((j) => r[j] ?? ''))],
    },
  ])
const kirimImpor = (a, qs, bytes) =>
  call(a, 'POST', `${PER}/impor?${qs}`, undefined, {
    multipart: [{ name: 'file', filename: 'uji-r5h42.xlsx', contentType: XLSX_TYPE, bytes }],
  })
async function impor(a, bytes) {
  const p = await kirimImpor(a, 'mode=pratinjau', bytes)
  if (p.status !== 200) return { pratinjau: p, simpan: null }
  return { pratinjau: p, simpan: await kirimImpor(a, `mode=simpan&sidik=${p.body.sidik}&harap=${p.body.harap}`, bytes) }
}

async function bagian3(op) {
  log('\n3. Kolom Master (K2, K4, K10, R12, R13)')
  const dasar = {
    nrp: N('FORM'),
    nama: 'Uji UKP FORM',
    jenis: 'Polri',
    pangkat: 'BRIPTU',
    status: 'Aktif',
    tanggalPensiun: '2060-01-01',
  }
  const baru = {
    ...dasar,
    dikumStatus: 'Non Dinas',
    dikumAkreditasi: 'B',
    dikjur: 'DIKJUR INTELKAM',
    percepatanDikjurDipakai: true,
  }
  const c = await call(op, 'POST', PER, baru)
  check(
    'POST isian baru → 201, detail memuat kelima field',
    c.status === 201 &&
      c.body.item.dikumStatus === 'Non Dinas' &&
      c.body.item.dikumAkreditasi === 'B' &&
      c.body.item.dikjur === 'DIKJUR INTELKAM' &&
      c.body.item.percepatanDikjurDipakai === true &&
      c.body.item.percepatanIjazahDipakai === false,
    short(c),
  )
  const id = c.body?.item?.id
  for (const [label, x] of [
    ['status dikum huruf kecil', { dikumStatus: 'dinas' }],
    ['akreditasi D', { dikumAkreditasi: 'D' }],
    ['penanda string', { percepatanIjazahDipakai: 'true' }],
    ['penanda null', { percepatanDikjurDipakai: null }],
    ['dikjur 101 karakter', { dikjur: 'x'.repeat(101) }],
    ['dikjur U+202E', { dikjur: 'DIK‮JUR' }],
    ['dikjur NUL', { dikjur: 'A\u0000B' }],
    ['kunci eselon (M3: tidak ada)', { eselon: 'IV.A' }],
  ]) {
    const r = await call(op, 'POST', PER, { ...dasar, nrp: N(`TOLAK ${label}`), ...x })
    check(`POST ${label} → 400`, r.status === 400, short(r))
  }
  // R12: formulir lama (tanpa kunci R5H42) mempertahankan nilai.
  const p1 = await call(op, 'PATCH', `${PER}/${id}`, { ...dasar, jabatan: '', version: 1 })
  const m1 = await kolomMaster(id)
  check(
    'PATCH tanpa kunci baru → nilai lama tetap (R12)',
    p1.status === 200 &&
      m1.dikum_status === 'Non Dinas' &&
      m1.dikum_akreditasi === 'B' &&
      m1.dikjur === 'DIKJUR INTELKAM' &&
      m1.pd === true,
    `${short(p1)} ${JSON.stringify(m1)}`,
  )
  const p2 = await call(op, 'PATCH', `${PER}/${id}`, {
    ...dasar,
    dikumStatus: '',
    dikjur: '',
    percepatanDikjurDipakai: false,
    percepatanIjazahDipakai: true,
    version: m1.version,
  })
  const m2 = await kolomMaster(id)
  check(
    'PATCH mengosongkan / membalik penanda',
    p2.status === 200 &&
      m2.dikum_status === '' &&
      m2.dikum_akreditasi === 'B' &&
      m2.dikjur === '' &&
      m2.pd === false &&
      m2.pi === true,
    JSON.stringify(m2),
  )
  const au = (
    await sql.query(
      `SELECT metadata FROM sdl_audit_events WHERE subject_type='subbagsumda.personel' AND subject_id=$1 AND event_key='subbagsumda.personel.update'
      ORDER BY created_at DESC, id DESC LIMIT 1`,
      [id],
    )
  ).rows[0]?.metadata
  check(
    'audit PATCH = nama field saja (termasuk penanda), tanpa nilai',
    JSON.stringify(au?.fields?.slice().sort()) ===
      JSON.stringify(['dikjur', 'dikumStatus', 'percepatanDikjurDipakai', 'percepatanIjazahDipakai']) &&
      !JSON.stringify(au).includes('INTELKAM'),
    JSON.stringify(au),
  )
  const o = await call(op, 'GET', `${PER}/opsi`)
  check(
    'GET /personel/opsi → ukp {statusDikum, akreditasi, eselon}',
    o.status === 200 &&
      o.body.ukp?.statusDikum?.join() === 'Dinas,Non Dinas' &&
      o.body.ukp.akreditasi.join() === 'A,B,C' &&
      o.body.ukp.eselon.length === 12,
    JSON.stringify(o.body?.ukp),
  )

  // Impor (K10): empat judul, alias, galat, sel kosong tidak menghapus, penanda tidak tersentuh.
  const J = ['NAMA', 'PANGKAT', 'NRP', 'NIVELERING', 'STATUS DIKUM', 'AKREDITASI', 'DIKJUR']
  const f = berkasImpor(J, [
    {
      NAMA: 'Uji UKP FORM',
      PANGKAT: 'BRIPTU',
      NRP: N('FORM'),
      NIVELERING: '',
      'STATUS DIKUM': '',
      AKREDITASI: 'BAIK SEKALI',
      DIKJUR: '',
    },
    {
      NAMA: 'Uji UKP IMPOR',
      PANGKAT: 'AKP',
      NRP: N('IMPOR'),
      NIVELERING: 'IIIB2',
      'STATUS DIKUM': 'NON-DINAS',
      AKREDITASI: 'UNGGUL',
      DIKJUR: 'DIKJUR RESKRIM',
    },
    { NAMA: 'Uji UKP GALAT1', PANGKAT: 'AKP', NRP: N('GALAT1'), 'STATUS DIKUM': 'SWASTA' },
    { NAMA: 'Uji UKP GALAT2', PANGKAT: 'AKP', NRP: N('GALAT2'), AKREDITASI: 'D' },
  ])
  const im = await impor(op, f)
  const gal = im.pratinjau.body?.galat ?? []
  check(
    'impor: 2 galat nilai_tidak_dikenal di STATUS DIKUM / AKREDITASI',
    gal.length === 2 &&
      gal.every((g) => g.kode === 'nilai_tidak_dikenal') &&
      gal
        .map((g) => g.kolom)
        .sort()
        .join() === 'AKREDITASI,STATUS DIKUM',
    JSON.stringify(gal),
  )
  check('impor: simpan → 200', im.simpan?.status === 200, im.simpan ? short(im.simpan) : short(im.pratinjau))
  const mi = await kolomMaster(
    (await sql.query('SELECT id::text FROM sdl_sumda_personel WHERE nrp=$1', [N('IMPOR')])).rows[0]?.id,
  )
  check(
    'impor: alias NON-DINAS/UNGGUL, DIKJUR, NIVELERING tersimpan',
    mi?.dikum_status === 'Non Dinas' &&
      mi.dikum_akreditasi === 'A' &&
      mi.dikjur === 'DIKJUR RESKRIM' &&
      mi.nivelering === 'IIIB2' &&
      mi.pd === false &&
      mi.pi === false,
    JSON.stringify(mi),
  )
  const m3 = await kolomMaster(id)
  check(
    'impor: sel kosong tidak menghapus, akreditasi berubah, penanda tidak tersentuh (R13)',
    m3.dikum_akreditasi === 'B' && m3.pi === true && m3.pd === false,
    JSON.stringify(m3),
  )
  const fe = berkasImpor(
    ['NAMA', 'PANGKAT', 'NRP', 'ESELON'],
    [{ NAMA: 'Uji UKP ESELON', PANGKAT: 'IPTU', NRP: N('ESELON'), ESELON: 'IVA' }],
  )
  const ie = await impor(op, fe)
  check(
    'impor: judul ESELON = alias NIVELERING',
    ie.simpan?.status === 200 &&
      (await sql.query('SELECT nivelering FROM sdl_sumda_personel WHERE nrp=$1', [N('ESELON')])).rows[0]?.nivelering ===
        'IVA',
    short(ie.simpan ?? ie.pratinjau),
  )
  const fg = berkasImpor(
    ['NAMA', 'PANGKAT', 'NRP', 'ESELON', 'NIVELERING'],
    [{ NAMA: 'Uji UKP X', PANGKAT: 'IPTU', NRP: N('X') }],
  )
  check(
    'impor: ESELON + NIVELERING sekaligus → 400 kolom_ganda',
    (await kirimImpor(op, 'mode=pratinjau', fg)).body?.error === 'kolom_ganda',
  )
}

const BAGIAN = 'R5H42 Bagian Uji'
const PRIBADI = ['tanggalLahir', 'agama', 'statusPernikahan', 'tanggal_lahir', 'agama', 'status_pernikahan']

async function semuaHalaman(a, path) {
  const out = []
  for (let page = 1; page < 200; page++) {
    const r = await call(a, 'GET', `${path}${path.includes('?') ? '&' : '?'}size=100&page=${page}`)
    if (r.status !== 200) throw new Error(short(r))
    out.push(...r.body.items)
    if (out.length >= r.body.total) return { items: out, body: r.body }
  }
  throw new Error('halaman terlalu banyak')
}

async function bagian12(op, staf) {
  log('\n1. GET /ukp (nilai pedoman, field aditif, R8, R23)')
  const X = {}
  X.sespim = await personel('P SESPIM', op, {
    pangkat: 'KOMPOL',
    bagian: BAGIAN,
    perwira: '2005-02-10',
    terakhir: '2021-08-15',
    dikbang: 'SESPIMTI',
    nivelering: 'IIIA2',
  })
  X.s2nd = await personel('P S2ND', op, {
    pangkat: 'KOMPOL',
    bagian: BAGIAN,
    perwira: '2004-01-02',
    terakhir: '2019-01-02',
    dikum: 'S2',
    dikumStatus: 'Non Dinas',
    akreditasi: 'B',
    nivelering: 'IIIB1',
  })
  X.s2 = await personel('P S2', op, {
    pangkat: 'AKP',
    bagian: BAGIAN,
    perwira: '2014-07-02',
    terakhir: '2022-07-02',
    dikum: 'S2 MANAJEMEN',
    nivelering: 'Kasubbag',
  })
  X.akbp = await personel('P AKBP', op, {
    pangkat: 'AKBP',
    bagian: BAGIAN,
    perwira: '2000-01-01',
    terakhir: '2020-01-01',
    dikbang: 'PTIK',
  })
  X.ipda = await personel('P IPDA', op, {
    pangkat: 'IPDA',
    bagian: BAGIAN,
    perwira: '2022-03-01',
    terakhir: '2024-05-31',
    mds: '2023-02-10',
    nivelering: 'IVB',
  })
  X.kurang = await personel('P KURANG', op, { pangkat: 'IPTU', bagian: BAGIAN })
  X.jnrp = await personel('P JNRP', op, {
    pangkat: 'IPTU',
    bagian: BAGIAN,
    jenis: null,
    registry: true,
    perwira: '2019-01-01',
    terakhir: '2023-01-01',
  })
  X.jnip = await personel('P JNIP', op, {
    pangkat: 'IPTU',
    bagian: BAGIAN,
    jenis: null,
    nrp: null,
    nip: nipUji(AWALAN, 'P JNIP'),
    registry: true,
    perwira: '2019-01-01',
    terakhir: '2023-01-01',
  })
  X.ta = await personel('P TA', op, {
    pangkat: 'IPTU',
    bagian: BAGIAN,
    status: 'Tidak aktif',
    perwira: '2019-01-01',
    terakhir: '2023-01-01',
  })
  const r = await call(staf, 'GET', `${UKP}?bagian=${encodeURIComponent(BAGIAN)}&size=100`)
  check('GET /ukp?bagian → 200', r.status === 200, short(r))
  const it = r.body?.items ?? []
  const cari = (l) => it.find((x) => x.nama === `Uji UKP ${l}`)
  const harap = {
    'P SESPIM': {
      pangkat: 'KOMPOL',
      dikbangAkhir: 'SESPIMTI',
      dikum: '',
      nivelering: 'IIIA2',
      tmtPangkatPerwira: '2005-02-10',
      tmtPangkatTerakhir: '2021-08-15',
    },
    'P S2ND': {
      pangkat: 'KOMPOL',
      dikbangAkhir: '',
      dikum: 'S2',
      dikumStatus: 'Non Dinas',
      dikumAkreditasi: 'B',
      nivelering: 'IIIB1',
      tmtPangkatPerwira: '2004-01-02',
      tmtPangkatTerakhir: '2019-01-02',
    },
    'P S2': {
      pangkat: 'AKP',
      dikbangAkhir: '',
      dikum: 'S2 MANAJEMEN',
      nivelering: 'Kasubbag',
      tmtPangkatPerwira: '2014-07-02',
      tmtPangkatTerakhir: '2022-07-02',
    },
    'P AKBP': {
      pangkat: 'AKBP',
      dikbangAkhir: 'PTIK',
      dikum: '',
      tmtPangkatPerwira: '2000-01-01',
      tmtPangkatTerakhir: '2020-01-01',
    },
    'P IPDA': {
      pangkat: 'IPDA',
      dikbangAkhir: '',
      dikum: '',
      nivelering: 'IVB',
      tmtMds: '2023-02-10',
      tmtPangkatPerwira: '2022-03-01',
      tmtPangkatTerakhir: '2024-05-31',
    },
    'P KURANG': { pangkat: 'IPTU', dikbangAkhir: '', dikum: '' },
    'P JNRP': {
      pangkat: 'IPTU',
      dikbangAkhir: '',
      dikum: '',
      tmtPangkatPerwira: '2019-01-01',
      tmtPangkatTerakhir: '2023-01-01',
    },
  }
  const KUNCI = [
    'cabang',
    'dasarMdp',
    'mdp',
    'mddp',
    'tmtBerikutnya',
    'tahunBerikutnya',
    'pangkatTujuan',
    'keterangan',
    'kurang',
    'kurangPendidikan',
    'eselon',
    'eselonMinimal',
    'syaratEselon',
  ]
  for (const [l, x] of Object.entries(harap)) {
    const h = prediksiUkp({
      tmtMds: '',
      tmtPangkatPerwira: '',
      tmtPangkatTerakhir: '',
      dikumStatus: '',
      dikumAkreditasi: '',
      nivelering: '',
      ...x,
    })
    const a = cari(l)
    const beda = KUNCI.filter((k) => JSON.stringify(a?.[k]) !== JSON.stringify(h[k]))
    check(
      `/ukp ${l} = fungsi murni`,
      a && beda.length === 0,
      a ? `beda: ${beda.map((k) => `${k} ${JSON.stringify(a[k])}≠${JSON.stringify(h[k])}`).join('; ')}` : 'tidak ada',
    )
  }
  check(
    '/ukp field aditif dikumStatus/dikumAkreditasi/nivelering',
    cari('P S2ND')?.dikumStatus === 'Non Dinas' &&
      cari('P S2ND').dikumAkreditasi === 'B' &&
      cari('P S2ND').nivelering === 'IIIB1' &&
      cari('P S2ND').cabang === 's2_non_dinas',
    JSON.stringify(cari('P S2ND')),
  )
  check(
    '/ukp S2 tanpa status → lain + kurangPendidikan, kurang[] kosong; Nivelering teks → tidak_dikenal',
    cari('P S2')?.cabang === 'lain' &&
      cari('P S2').kurangPendidikan.join() === 'dikumStatus' &&
      cari('P S2').kurang.length === 0 &&
      cari('P S2').syaratEselon === 'tidak_dikenal',
  )
  check(
    '/ukp SESPIMTI KOMPOL → sespim (K1a), eselon III.A.2 memenuhi',
    cari('P SESPIM')?.cabang === 'sespim' &&
      cari('P SESPIM').syaratEselon === 'memenuhi' &&
      cari('P SESPIM').eselon === 'III.A.2',
  )
  check(
    '/ukp R23: jenis kosong ber-NIP bukan perwira; jenis kosong ber-NRP ikut; Tidak aktif tidak ikut',
    !cari('P JNIP') && !!cari('P JNRP') && !cari('P TA'),
  )
  check(
    '/ukp ringkasan.pendidikanKurang',
    r.body?.ringkasan?.pendidikanKurang === it.filter((x) => x.kurangPendidikan.length).length &&
      r.body.ringkasan.pendidikanKurang >= 1,
  )
  check(
    '/ukp tanpa data pribadi',
    it.every((x) => PRIBADI.every((k) => !Object.hasOwn(x, k))),
  )
  check('/ukp?cabang asing → 400', (await call(staf, 'GET', `${UKP}?cabang=sespim`)).status === 400)
  const rk = await call(staf, 'GET', `${UKP}/rekap`)
  check(
    '/ukp/rekap → 200, aturan[] pedoman (p1…, tanpa a/b/c/f)',
    rk.status === 200 &&
      rk.body.aturan.some((a) => a.kode === 'p1') &&
      !rk.body.aturan.some((a) => ['a', 'b', 'c', 'f'].includes(a.kode)),
    short(rk),
  )

  log('\n2. GET /ukp/bintara dan /ukp/bintara/rekap (K4, K6)')
  const B = {}
  B.reg = await personel('B REG', op, { pangkat: 'BRIGPOL', bagian: BAGIAN, terakhir: '2020-03-10' })
  B.dik = await personel('B DIK', op, {
    pangkat: 'BRIGPOL',
    bagian: BAGIAN,
    terakhir: '2020-03-10',
    dikjur: 'DIKJUR RESKRIM',
  })
  B.dua = await personel('B DUA', op, {
    pangkat: 'BRIPKA',
    bagian: BAGIAN,
    terakhir: '2020-03-10',
    dikjur: 'DIKJUR LANTAS',
    dikum: 'S1',
    akreditasi: 'A',
  })
  B.pakai = await personel('B PAKAI', op, {
    pangkat: 'BRIPDA',
    bagian: BAGIAN,
    terakhir: '2020-03-10',
    dikjur: 'X',
    pDikjur: true,
    dikum: 'S1',
    akreditasi: 'B',
    pIjazah: true,
  })
  B.kosong = await personel('B KOSONG', op, { pangkat: 'AIPDA', bagian: BAGIAN })
  B.aiptu = await personel('B AIPTU', op, { pangkat: 'AIPTU', bagian: BAGIAN, terakhir: '2020-03-10' })
  B.pns = await personel('B PNS', op, {
    pangkat: 'BRIPDA',
    bagian: BAGIAN,
    jenis: null,
    nrp: null,
    nip: nipUji(AWALAN, 'B PNS'),
    registry: true,
    terakhir: '2020-03-10',
  })
  const b = await call(staf, 'GET', `${UKP}/bintara?bagian=${encodeURIComponent(BAGIAN)}&size=100`)
  check('GET /ukp/bintara → 200', b.status === 200, short(b))
  const bi = b.body?.items ?? []
  const cb = (l) => bi.find((x) => x.nama === `Uji UKP ${l}`)
  for (const [l, x] of [
    ['B REG', { pangkat: 'BRIGPOL' }],
    ['B DIK', { pangkat: 'BRIGPOL', dikjur: 'DIKJUR RESKRIM' }],
    ['B DUA', { pangkat: 'BRIPKA', dikjur: 'DIKJUR LANTAS', dikum: 'S1', dikumAkreditasi: 'A' }],
    [
      'B PAKAI',
      {
        pangkat: 'BRIPDA',
        dikjur: 'X',
        percepatanDikjurDipakai: true,
        dikum: 'S1',
        dikumAkreditasi: 'B',
        percepatanIjazahDipakai: true,
      },
    ],
    ['B KOSONG', { pangkat: 'AIPDA', tmtPangkatTerakhir: '' }],
  ]) {
    const h = prediksiBintara({ tmtPangkatTerakhir: '2020-03-10', ...x })
    const a = cb(l)
    const k = ['pangkatTujuan', 'mddp', 'tmtReguler', 'percepatan', 'tmtPercepatan', 'keterangan', 'kurang']
    const beda = k.filter((kk) => JSON.stringify(a?.[kk]) !== JSON.stringify(h[kk]))
    check(`/ukp/bintara ${l} = fungsi murni`, a && beda.length === 0, a ? `beda ${beda.join()}` : 'tidak ada')
  }
  check('/ukp/bintara: AIPTU dan PNS (R23) tidak ikut', !cb('B AIPTU') && !cb('B PNS'))
  check(
    '/ukp/bintara ringkasan berhakPercepatan = 2',
    b.body?.ringkasan?.berhakPercepatan === 2 && b.body.ringkasan.dataKurang === 1,
    JSON.stringify(b.body?.ringkasan),
  )
  check(
    '/ukp/bintara tanpa data pribadi',
    bi.every((x) => PRIBADI.every((kk) => !Object.hasOwn(x, kk))),
  )
  const t25 = await call(staf, 'GET', `${UKP}/bintara?bagian=${encodeURIComponent(BAGIAN)}&tahun=2025&size=100`)
  check(
    '/ukp/bintara?tahun=2025 → percepatan 2025 ikut (B DUA), reguler 2026 saja tidak (B REG)',
    t25.body?.items?.some((x) => x.nama === 'Uji UKP B DUA') && !t25.body.items.some((x) => x.nama === 'Uji UKP B REG'),
    short(t25),
  )
  for (const [q, label] of [
    ['pangkat=AIPTU', 'pangkat AIPTU'],
    ['pangkat=AKP', 'pangkat perwira'],
    ['keterangan=tidak_bisa', 'keterangan tidak_bisa'],
    ['x=1', 'kunci asing'],
    ['size=7', 'size 7'],
    ['__proto__=1', '__proto__'],
  ]) {
    check(`/ukp/bintara ${label} → 400`, (await call(staf, 'GET', `${UKP}/bintara?${q}`)).status === 400)
  }
  const th = Number(b.body?.tahunIni) + 1
  const rb = await call(staf, 'GET', `${UKP}/bintara/rekap?dari=${th - 1}`)
  const semua = (await semuaHalaman(staf, `${UKP}/bintara`)).items
  const okRekap =
    rb.status === 200 &&
    rb.body.baris.length === 5 &&
    rb.body.baris.every((row) =>
      row.perTahun.every(
        (p) =>
          p.reguler ===
            semua.filter((x) => x.pangkat === row.asal && x.keterangan === 'ok' && x.tahunReguler === p.tahun).length &&
          p.percepatan ===
            semua.filter((x) => x.pangkat === row.asal && x.keterangan === 'ok' && x.tahunPercepatan === p.tahun)
              .length,
      ),
    )
  check(
    '/ukp/bintara/rekap = agregasi daftar (5 transisi × 4 tahun)',
    okRekap && rb.body.catatan.dataKurang === semua.filter((x) => x.keterangan === 'data_kurang').length,
    short(rb),
  )
  check(
    '/ukp/bintara/rekap?dari salah / kunci asing → 400',
    (await call(staf, 'GET', `${UKP}/bintara/rekap?dari=1900`)).status === 400 &&
      (await call(staf, 'GET', `${UKP}/bintara/rekap?x=1`)).status === 400,
  )
}

const isoTambah = (iso, tahun, bulan = 0, hari = 0) =>
  new Date(
    Date.UTC(Number(iso.slice(0, 4)) + tahun, Number(iso.slice(5, 7)) - 1 + bulan, Number(iso.slice(8, 10)) + hari),
  )
    .toISOString()
    .slice(0, 10)
const semuaAda = (n, pref, x = {}) =>
  Array.from({ length: n }, (_, i) => ({
    kode: `${pref}${String(i + 1).padStart(2, '0')}`,
    status: 'ada',
    catatan: '',
    ...x,
  }))

async function bagian4(op, staf, kasub, kabag) {
  log('\n4. Daftar periksa berkas (K5, K7, K11, K12, R14, R16, R20)')
  const d0 = await call(staf, 'GET', `${UKP}/berkas?size=5`)
  check(
    'GET /berkas tanpa periode → periode berikutnya (1 Jan/1 Jul)',
    d0.status === 200 && periodeSah(d0.body.periode),
    short(d0),
  )
  const P = d0.body.periode
  const Pprev = isoTambah(P, 0, -6)
  const D = isoTambah(Pprev, 0, 0, 1) // sehari setelah periode sebelumnya → periodeBerikut(D) = P
  check(`periodeBerikut(${D}) = ${P}`, periodeBerikut(D) === P)
  const C = {}
  C.pama = await personel('C PAMA', op, { pangkat: 'AKP', perwira: isoTambah(D, -17), terakhir: isoTambah(D, -9) })
  C.pamen = await personel('C PAMEN', op, {
    pangkat: 'KOMPOL',
    perwira: isoTambah(D, -27),
    terakhir: isoTambah(D, -10),
  })
  C.bripda = await personel('C BRIPDA', op, { pangkat: 'BRIPDA', terakhir: isoTambah(D, -5) })
  C.cepat = await personel('C CEPAT', op, {
    pangkat: 'BRIGPOL',
    terakhir: isoTambah(D, 0, -66),
    dikjur: 'DIKJUR SABHARA',
  })
  C.lewat = await personel('C LEWAT', op, { pangkat: 'IPTU', perwira: isoTambah(D, -9), terakhir: isoTambah(D, -5) })
  C.nanti = await personel('C NANTI', op, { pangkat: 'IPTU', perwira: isoTambah(D, -6), terakhir: isoTambah(D, -2) })
  C.pns = await personel('C PNS', op, { jenis: 'PNS', nrp: null, nip: nipUji(AWALAN, 'C PNS'), pangkat: 'III/a' })
  C.kombes = await personel('C KOMBES', op, { pangkat: 'KOMBES', perwira: '1995-01-01', terakhir: '2015-01-01' })
  C.ars = await personel('C ARS', op, { pangkat: 'AKP', perwira: isoTambah(D, -17), terakhir: isoTambah(D, -9) })
  await sql.query('UPDATE sdl_sumda_personel SET deleted_at=now() WHERE id=$1::uuid', [C.ars.id])

  const L = async (qs = '') => call(staf, 'GET', `${UKP}/berkas?periode=${P}&q=${AWALAN}&size=100${qs}`)
  const l1 = await L()
  const nm = (r) => (r.body?.items ?? []).map((x) => x.personel.nama.replace('Uji UKP ', ''))
  check(
    'calon periode P: PAMA, PAMEN, BRIPDA (reguler), BRIGPOL (percepatan); bukan LEWAT/NANTI/PNS/KOMBES/ARS',
    ['C PAMA', 'C PAMEN', 'C BRIPDA', 'C CEPAT'].every((x) => nm(l1).includes(x)) &&
      !['C LEWAT', 'C NANTI', 'C PNS', 'C KOMBES', 'C ARS'].some((x) => nm(l1).includes(x)),
    nm(l1).join(),
  )
  const cepat = l1.body?.items?.find((x) => x.personel.nama === 'Uji UKP C CEPAT')
  check(
    'calon percepatan: tmtPrediksi = P, sumber prediksi, golongan bintara',
    cepat?.tmtPrediksi === P && cepat.sumber === 'prediksi' && cepat.golongan === 'bintara',
  )
  check(
    'ringkasan.terlewat ≥ 1 (R20) dan tanpa data pribadi',
    l1.body?.ringkasan?.terlewat >= 1 &&
      (l1.body?.items ?? []).every((x) => !Object.hasOwn(x.personel, 'tanggalLahir')),
  )
  const lp = await L('&golongan=perwira')
  check(
    'golongan=perwira hanya perwira',
    lp.body.items.every((x) => x.golongan === 'perwira') &&
      nm(lp)
        .filter((x) => x.startsWith('C '))
        .sort()
        .join() === 'C PAMA,C PAMEN',
    nm(lp).join(),
  )
  const pama0 = l1.body.items.find((x) => x.personel.nama === 'Uji UKP C PAMA')
  check(
    'ringkas awal: PAMA 12 kosong, belum lengkap, berkasVersion 0',
    pama0?.ringkas.kosong === 12 && !pama0.ringkas.lengkap && pama0.berkasVersion === 0,
    JSON.stringify(pama0?.ringkas),
  )
  for (const [q, label] of [
    ['periode=2027-03-01', 'periode 1 Mar'],
    ['periode=2027-07-02', 'periode 2 Jul'],
    ['golongan=tamtama', 'golongan asing'],
    ['kelengkapan=x', 'kelengkapan asing'],
    ['x=1', 'kunci asing'],
    ['size=7', 'size 7'],
  ]) {
    check(`GET /berkas ${label} → 400`, (await call(staf, 'GET', `${UKP}/berkas?${q}`)).status === 400)
  }

  const B = (p) => `${UKP}/berkas/${p.id}?periode=${P}`
  const g1 = await call(staf, 'GET', B(C.pama))
  check(
    'detail PAMA: 12 butir, tanpa kunci, version 0, status kosong, karierUkp []',
    g1.status === 200 &&
      g1.body.item.items.length === 12 &&
      g1.body.item.items.every((i) => !i.terkunci && i.status === '') &&
      g1.body.item.version === 0 &&
      Array.isArray(g1.body.item.karierUkp) &&
      g1.body.item.golongan === 'perwira',
    short(g1),
  )
  const g2 = await call(staf, 'GET', B(C.pamen))
  check(
    'detail PAMEN: p12 terkunci tidak_perlu (R14)',
    g2.body?.item?.items?.find((i) => i.kode === 'p12')?.terkunci === true &&
      g2.body.item.items.find((i) => i.kode === 'p12').status === 'tidak_perlu',
  )
  const g3 = await call(staf, 'GET', B(C.bripda))
  check(
    'detail bintara: 11 butir b01–b11',
    g3.body?.item?.items?.length === 11 && g3.body.item.items[10].kode === 'b11' && g3.body.item.golongan === 'bintara',
  )
  check(
    'detail PNS / KOMBES → 400 bukan_calon_ukp',
    (await call(staf, 'GET', B(C.pns))).body?.error === 'bukan_calon_ukp' &&
      (await call(staf, 'GET', B(C.kombes))).body?.error === 'bukan_calon_ukp',
  )
  check(
    'detail terarsip / UUID asing / bukan UUID → 404',
    (await call(staf, 'GET', B(C.ars))).status === 404 &&
      (await call(staf, 'GET', `${UKP}/berkas/00000000-0000-4000-8000-000000000042?periode=${P}`)).status === 404 &&
      (await call(staf, 'GET', `${UKP}/berkas/abc?periode=${P}`)).status === 404,
  )
  check(
    'detail periode 1 Mar → 400',
    (await call(staf, 'GET', `${UKP}/berkas/${C.pama.id}?periode=2027-03-01`)).status === 400,
  )

  const put = (a, p, b, per = P) => call(a, 'PUT', `${UKP}/berkas/${p.id}?periode=${per}`, b)
  const u1 = await put(op, C.pama, { items: semuaAda(12, 'p'), version: 0 })
  check(
    'PUT PAMA 12 butir ada, version 0 → 200, version 1, lengkap',
    u1.status === 200 && u1.body.item.version === 1 && u1.body.item.items.every((i) => i.status === 'ada'),
    short(u1),
  )
  check(
    'PUT ulang version 0 → 409',
    (await put(op, C.pama, { items: semuaAda(1, 'p'), version: 0 })).body?.error === 'version_conflict',
  )
  const u2 = await put(op, C.pama, {
    items: [{ kode: 'p01', status: 'belum', catatan: 'RAHASIA-42 menunggu SKEP' }],
    version: 1,
  })
  check(
    'PUT sebagian (p01 belum + catatan), version 1 → 2; butir lain tetap',
    u2.status === 200 &&
      u2.body.item.version === 2 &&
      u2.body.item.items.find((i) => i.kode === 'p01').catatan === 'RAHASIA-42 menunggu SKEP' &&
      u2.body.item.items.filter((i) => i.status === 'ada').length === 11,
    short(u2),
  )
  const basi = await put(op, C.pama, { items: [{ kode: 'p02', status: 'belum', catatan: '' }], version: 1 })
  const g4 = await call(staf, 'GET', B(C.pama))
  check(
    'PUT versi basi → 409 tanpa sisa',
    basi.body?.error === 'version_conflict' &&
      g4.body.item.version === 2 &&
      g4.body.item.items.find((i) => i.kode === 'p02').status === 'ada',
  )
  const [s1, s2] = await Promise.all([
    put(op, C.pama, { items: [{ kode: 'p03', status: 'belum' }], version: 2 }),
    put(staf, C.pama, { items: [{ kode: 'p04', status: 'belum' }], version: 2 }),
  ])
  check(
    'dua PUT serentak versi sama → satu 200, satu 409',
    [s1.status, s2.status].sort().join() === '200,409',
    `${s1.status}/${s2.status}`,
  )
  const au = (
    await sql.query(
      `SELECT a.metadata, a.event_key FROM sdl_audit_events a JOIN sdl_sumda_ukp_berkas b ON b.id::text = a.subject_id
      WHERE a.subject_type='subbagsumda.ukp.berkas' AND b.personel_id=$1::uuid ORDER BY a.created_at, a.id`,
      [C.pama.id],
    )
  ).rows
  check(
    'audit berkas: kunci {periode,golongan,kode,version}, tanpa catatan (K12)',
    au.length === 3 &&
      au.every((x) => Object.keys(x.metadata).sort().join() === 'golongan,kode,periode,version') &&
      !JSON.stringify(au).includes('RAHASIA') &&
      au[1].metadata.kode.join() === 'p01',
    JSON.stringify(au.map((x) => x.metadata)),
  )
  const l2 = await L('&kelengkapan=belum')
  check(
    'kelengkapan=belum memuat PAMA (p01 belum); ringkas dari SQL',
    l2.body?.items?.find((x) => x.personel.nama === 'Uji UKP C PAMA')?.ringkas?.belum >= 1,
  )
  const u3 = await put(op, C.pama, { items: [{ kode: 'p01', status: 'belum' }], version: 3 })
  check(
    'review S1: butir tanpa kunci catatan mempertahankan catatan lama',
    u3.status === 200 &&
      u3.body.item.version === 4 &&
      u3.body.item.items.find((i) => i.kode === 'p01').catatan === 'RAHASIA-42 menunggu SKEP',
    short(u3),
  )

  for (const [label, p, b] of [
    ['PAMEN p12 ada → 400 (R14)', C.pamen, { items: [{ kode: 'p12', status: 'ada' }], version: 0 }],
    ['bintara kode p05 → 400', C.bripda, { items: [{ kode: 'p05', status: 'ada' }], version: 0 }],
    ['perwira kode b01 → 400', C.pama, { items: [{ kode: 'b01', status: 'ada' }], version: 3 }],
    [
      'kode ganda → 400',
      C.bripda,
      {
        items: [
          { kode: 'b01', status: 'ada' },
          { kode: 'b01', status: 'belum' },
        ],
        version: 0,
      },
    ],
    ['12 butir untuk bintara → 400', C.bripda, { items: semuaAda(12, 'b'), version: 0 }],
    ['items kosong → 400', C.bripda, { items: [], version: 0 }],
    ['status lengkap → 400', C.bripda, { items: [{ kode: 'b01', status: 'lengkap' }], version: 0 }],
    ['kunci butir asing → 400', C.bripda, { items: [{ kode: 'b01', status: 'ada', x: 1 }], version: 0 }],
    ['kunci badan asing → 400', C.bripda, { items: [{ kode: 'b01', status: 'ada' }], version: 0, pangkat: 'AKP' }],
    [
      '__proto__ → 400',
      C.bripda,
      JSON.parse('{"items":[{"kode":"b01","status":"ada"}],"version":0,"__proto__":{"x":1}}'),
    ],
    ['catatan U+202E → 400', C.bripda, { items: [{ kode: 'b01', status: 'ada', catatan: 'a‮b' }], version: 0 }],
    ['catatan zero-width → 400', C.bripda, { items: [{ kode: 'b01', status: 'ada', catatan: 'a​b' }], version: 0 }],
    ['catatan NUL → 400', C.bripda, { items: [{ kode: 'b01', status: 'ada', catatan: 'a\u0000b' }], version: 0 }],
    [
      'catatan 201 karakter → 400',
      C.bripda,
      { items: [{ kode: 'b01', status: 'ada', catatan: 'x'.repeat(201) }], version: 0 },
    ],
    ['version -1 → 400', C.bripda, { items: [{ kode: 'b01', status: 'ada' }], version: -1 }],
  ]) {
    const r = await put(op, p, b)
    check(
      `PUT ${label}`,
      (r.status === 400 && r.body?.error === 'invalid_input') || (r.status === 400 && r.body?.error === 'invalid_body'),
      short(r),
    )
  }
  check(
    'PUT PNS / KOMBES → 400 bukan_calon_ukp; terarsip → 404',
    (await put(op, C.pns, { items: [{ kode: 'b01', status: 'ada' }], version: 0 })).body?.error === 'bukan_calon_ukp' &&
      (await put(op, C.kombes, { items: [{ kode: 'p01', status: 'ada' }], version: 0 })).body?.error ===
        'bukan_calon_ukp' &&
      (await put(op, C.ars, { items: [{ kode: 'p01', status: 'ada' }], version: 0 })).status === 404,
  )
  check(
    'PUT periode salah / tanpa periode → 400',
    (await put(op, C.bripda, { items: [{ kode: 'b01', status: 'ada' }], version: 0 }, '2027-03-01')).status === 400 &&
      (await call(op, 'PUT', `${UKP}/berkas/${C.bripda.id}`, { items: [{ kode: 'b01', status: 'ada' }], version: 0 }))
        .status === 400,
  )
  check(
    'tidak ada sisa dari PUT yang ditolak (bintara)',
    Number(
      (await sql.query('SELECT count(*) FROM sdl_sumda_ukp_berkas WHERE personel_id=$1::uuid', [C.bripda.id])).rows[0]
        .count,
    ) === 0,
  )
  const pm = await put(op, C.pamen, {
    items: [
      { kode: 'p12', status: 'tidak_perlu' },
      { kode: 'p01', status: 'ada' },
    ],
    version: 0,
  })
  check('PAMEN p12 tidak_perlu diterima', pm.status === 200, short(pm))

  // K7 manual: personel di luar calon P bisa dibuka; setelah disimpan muncul sebagai sumber manual.
  const mn = await put(op, C.nanti, { items: [{ kode: 'p01', status: 'ada' }], version: 0 })
  const l3 = await L()
  check(
    'buka manual (C NANTI) → muncul sebagai sumber manual',
    mn.status === 200 && l3.body?.items?.find((x) => x.personel.nama === 'Uji UKP C NANTI')?.sumber === 'manual',
    short(mn),
  )
  // R16: snapshot pangkat.
  await sql.query("UPDATE sdl_sumda_personel SET pangkat='KOMPOL' WHERE id=$1::uuid", [C.pama.id])
  const g5 = await call(staf, 'GET', B(C.pama))
  const u5 = await put(op, C.pama, { items: [{ kode: 'p12', status: 'ada' }], version: g5.body?.item?.version })
  check(
    'R16: setelah pangkat naik, checklist tetap memakai snapshot AKP (p12 tidak terkunci)',
    g5.body?.item?.pangkat === 'AKP' &&
      g5.body.item.personel.pangkat === 'KOMPOL' &&
      !g5.body.item.items.find((i) => i.kode === 'p12').terkunci &&
      u5.status === 200,
    short(u5),
  )
  await sql.query("UPDATE sdl_sumda_personel SET pangkat='AKP' WHERE id=$1::uuid", [C.pama.id])

  const kb = await put(kabag, C.bripda, { items: [{ kode: 'b01', status: 'ada' }], version: 0 })
  check(
    'Kabag (R saja) PUT → 403; GET → 200',
    kb.status === 403 && (await call(kabag, 'GET', B(C.bripda))).status === 200,
    short(kb),
  )

  await bagian5(staf, op, kasub, C, P)

  log('\n6. CSRF')
  const tanpa = await op.client.request('PUT', `${UKP}/berkas/${C.bripda.id}?periode=${P}`, {
    withCsrf: false,
    body: { items: [{ kode: 'b01', status: 'ada' }], version: 0 },
  })
  check('PUT tanpa CSRF → 403', tanpa.status === 403, `HTTP ${tanpa.status}`)
}

const LAP = '/api/v1/subbagsumda/laporan'
const sel2 = (l) => l.split(';').map((x) => x.replace(/^"|"$/g, '').replace(/""/g, '"'))
async function csv(a, path) {
  const r = await call(a, 'GET', path)
  const baris = r.status === 200 ? r.bytes.subarray(3).toString('utf8').split('\r\n').filter(Boolean) : []
  return { status: r.status, baris, header: baris[0], data: baris.slice(1).map(sel2), r }
}
const hdr = (m) => MODUL_EKSPOR[m].header.map(sel).join(';')

async function bagian5(staf, op, ka, C, P) {
  log('\n5. Ekspor, filter periode, dashboard (K9, R17, R18, R22)')
  const nm = (label) => `Uji UKP ${label}`
  // Berkas: periode eksplisit + golongan; catatan tidak ikut (K41/K12).
  const b1 = await csv(ka, `${LAP}/ekspor/ukp-berkas?periode=${P}&golongan=perwira`)
  const pama = b1.data.find((x) => x[2] === nm('C PAMA'))
  check(
    'CSV ukp-berkas: header persis, PAMA Belum lengkap, periode P, hanya perwira',
    b1.status === 200 &&
      b1.header === hdr('ukp-berkas') &&
      pama?.[13] === 'Belum lengkap' &&
      pama[6] === P &&
      b1.data.every((x) => x[5] === 'Perwira'),
    `${b1.status} ${b1.header} | ${pama}`,
  )
  check('CSV ukp-berkas: catatan tidak ikut', !b1.baris.join('\n').includes('RAHASIA'))
  const b0 = await csv(ka, `${LAP}/ekspor/ukp-berkas`)
  const uji0 = b0.data.filter((x) => x[2]?.startsWith('Uji UKP C '))
  check(
    'CSV ukp-berkas tanpa kueri → periode bawaan (= GET /berkas) + calon manual ikut',
    b0.status === 200 &&
      uji0.length >= 5 &&
      uji0.every((x) => x[6] === P) &&
      uji0.some((x) => x[2] === nm('C NANTI') && x[7] === 'Dibuka manual'),
    uji0.map((x) => x.slice(2, 8).join('/')).join(' | '),
  )
  const bl = await csv(ka, `${LAP}/ekspor/ukp-berkas?periode=${P}&kelengkapan=lengkap`)
  check(
    'CSV ukp-berkas kelengkapan=lengkap hanya Lengkap',
    bl.status === 200 && bl.data.every((x) => x[13] === 'Lengkap'),
  )
  for (const [q, label] of [
    ['periode=2027-03-01', 'periode 1 Mar'],
    ['periode=1999-01-01', 'periode < 2000'],
    ['periode=2027-1-1', 'periode format'],
    ['golongan=tamtama', 'golongan asing'],
    ['q=x', 'kunci q (bukan filter ekspor)'],
  ]) {
    check(`ekspor ukp-berkas ${label} → 400`, (await call(ka, 'GET', `${LAP}/ekspor/ukp-berkas?${q}`)).status === 400)
  }
  // Bintara: formula dinetralkan; tahun cocok reguler ATAU percepatan.
  await sql.query("UPDATE sdl_sumda_personel SET unit_kerja='=1+1' WHERE id=$1::uuid", [C.cepat.id])
  const t = Number(P.slice(0, 4))
  const bt = await csv(ka, `${LAP}/ekspor/ukp-bintara?tahun=${t}&pangkat=BRIGPOL`)
  const cp = bt.data.find((x) => x[2] === nm('C CEPAT'))
  check(
    'CSV ukp-bintara: header persis, BRIGPOL percepatan 6 bulan, TMT dengan percepatan = P',
    bt.status === 200 &&
      bt.header === hdr('ukp-bintara') &&
      cp?.[11] === '6' &&
      cp[12] === P &&
      cp[13] === 'Bisa' &&
      bt.data.every((x) => x[3] !== ''),
    `${bt.header} | ${cp}`,
  )
  check(
    'CSV ukp-bintara: sel =1+1 dinetralkan',
    bt.baris.some((l) => l.includes(N('C CEPAT')) && l.includes(`"'=1+1"`)),
  )
  check(
    'ekspor ukp-bintara pangkat AIPTU / keterangan tidak_bisa → 400',
    (await call(ka, 'GET', `${LAP}/ekspor/ukp-bintara?pangkat=AIPTU`)).status === 400 &&
      (await call(ka, 'GET', `${LAP}/ekspor/ukp-bintara?keterangan=tidak_bisa`)).status === 400,
  )
  // UKP perwira: 5 kolom di akhir (R18), urutan lama tetap.
  const up = await csv(ka, `${LAP}/ekspor/ukp?pangkat=KOMPOL`)
  const hu = MODUL_EKSPOR.ukp.header
  const sp = up.data.find((x) => x[2] === nm('P SESPIM'))
  check(
    'CSV ukp: 11 kolom lama + 5 di akhir; SESPIM KOMPOL IIIA2 → Syarat eselon Memenuhi',
    up.status === 200 &&
      up.header === hdr('ukp') &&
      hu.length === 16 &&
      hu.slice(0, 11).join() ===
        'NRP,NIP,Nama,Pangkat,Bagian,Dikbang akhir,Dikum,MDP,MDDP,TMT pangkat berikutnya,Keterangan' &&
      hu.slice(11).join() === 'Status dikum,Akreditasi,Nivelering,Syarat eselon,Kurang data pendidikan' &&
      sp?.[13] === 'IIIA2' &&
      sp[14] === 'Memenuhi',
    `${sp}`,
  )
  const hp = MODUL_EKSPOR.personel.header
  const pe = await csv(ka, `${LAP}/ekspor/personel?status=Aktif`)
  check(
    'CSV personel: 15 kolom lama + Status dikum, Akreditasi, Dikjur',
    pe.status === 200 &&
      pe.header === hdr('personel') &&
      hp.length === 18 &&
      hp.slice(15).join() === 'Status dikum,Akreditasi,Dikjur' &&
      pe.data.find((x) => x[2] === nm('C CEPAT'))?.[17] === 'DIKJUR SABHARA',
  )
  check(
    'operator (tanpa laporan.export) → 403 untuk ukp-bintara dan ukp-berkas',
    (await call(op, 'GET', `${LAP}/ekspor/ukp-bintara`)).status === 403 &&
      (await call(op, 'GET', `${LAP}/ekspor/ukp-berkas`)).status === 403,
  )
  const lc = (await call(ka, 'GET', `${LAP}/capabilities`)).body
  check(
    'capabilities: 21 modul (R5H46 +kendaraan), ukp-bintara & ukp-berkas true',
    Object.keys(lc?.modul ?? {}).length === 21 && lc.modul['ukp-bintara'] === true && lc.modul['ukp-berkas'] === true,
    JSON.stringify(lc?.modul),
  )
  const dk = (await call(staf, 'GET', '/api/v1/subbagsumda/dashboard')).body?.totals
  const tab = (await call(staf, 'GET', `${UKP}/berkas?size=5`)).body?.ringkasan
  const ukp = (await call(staf, 'GET', `${UKP}?size=5`)).body
  const depan = (await call(staf, 'GET', `${UKP}?size=5&keterangan=ok&tahun=${ukp?.tahunIni + 1}`)).body?.total
  check(
    'dashboard ukpBerkasBelumLengkap = ringkasan.belum tab Berkas (periode bawaan)',
    Number.isInteger(dk?.ukpBerkasBelumLengkap) && dk.ukpBerkasBelumLengkap === tab?.belum && tab.belum >= 1,
    `${dk?.ukpBerkasBelumLengkap} vs ${tab?.belum}`,
  )
  check(
    'dashboard ukpTahunDepan = total tab UKP tahun depan (ok)',
    Number.isInteger(dk?.ukpTahunDepan) && dk.ukpTahunDepan === depan,
    `${dk?.ukpTahunDepan} vs ${depan}`,
  )
}

async function main() {
  bagian0()
  if (process.env.R5H42_MURNI === '1') return
  config = loadConfig()
  db = new HarnessDb(config.databaseUrl)
  sql = new pg.Pool({ connectionString: config.databaseUrl, max: 3, options: '-c timezone=UTC' })
  try {
    await db.ping()
    log(`\nBackend: ${config.apiBase}`)
    const nama = ['op-subbagsumda', 'staf-subbagsumda', 'kasubbagsumda', 'kabagrenmin']
    const mcp = (
      await sql.query('SELECT username FROM sdl_users WHERE username = ANY($1) AND must_change_password', [nama])
    ).rows
    if (mcp.length)
      throw new Error(`Masih must_change_password: ${mcp.map((r) => r.username).join(', ')}; ganti password dulu.`)
    const [op, staf, kasub, kabag] = await Promise.all(nama.map(actorFor))
    await bersihkan()
    try {
      await bagian12(op, staf)
      await bagian3(op)
      await bagian4(op, staf, kasub, kabag)
    } finally {
      await bersihkan()
    }
  } finally {
    await sql.end()
    await db.close()
  }
}

main()
  .catch((e) => {
    fail++
    console.error(e)
  })
  .finally(() => {
    log(fail ? `\nR5H42: ${fail} GAGAL` : '\nR5H42: semua lulus')
    process.exitCode = fail ? 1 : 0
  })
