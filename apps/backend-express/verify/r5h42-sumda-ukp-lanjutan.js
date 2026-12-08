/**
 * Verifikasi R5H42: Subbagsumda UKP lanjutan (migrasi 085). EXPRESS SAJA:
 *
 *   CLI="--env-file .env -f infra/compose.dev.yaml -f infra/compose.express.yaml -f infra/compose.harness.yaml --profile harness"
 *   docker compose $CLI run --rm --build --entrypoint node -e SDL_HARNESS_API_BASE=http://api-express:8080 harness verify/r5h42-sumda-ukp-lanjutan.js
 *
 * Bagian 0 (aturan murni) juga bisa dijalankan tanpa database: `R5H42_MURNI=1 node verify/r5h42-sumda-ukp-lanjutan.js`.
 *
 * Yang dijaga: 0 aturan pedoman perwira (setiap sel tabel § 1.1), periode 1 Jan/1 Jul, eselon, bintara + percepatan,
 * daftar berkas.
 */
import {
  ESELON, PANGKAT_BINTARA, daftarBerkas, golonganUkp, jenjangDikum, normEselon, periodeBerikut, periodeSah, prediksiBintara, prediksiUkp,
  syaratEselon, tambahTahunExcel,
} from '../src/modules/subbagsumda/ukp-aturan.js'

let fail = 0
const log = (...p) => console.log(...p)
const check = (label, ok, detail = '') => { if (!ok) fail++; log(`${ok ? '  OK    ' : '  GAGAL '} ${label}${detail ? ` — ${detail}` : ''}`) }

// --- 0. Aturan murni ----------------------------------------------------------------------------------------------

function bagian0() {
  log('\n0a. Perwira: setiap sel tabel pedoman')
  const PERW = '2000-03-10'; const AKHIR = '2020-03-10'
  const U = (x) => prediksiUkp({ dikbangAkhir: '', dikum: '', dikumStatus: '', dikumAkreditasi: '', nivelering: '', tmtMds: '',
    tmtPangkatPerwira: PERW, tmtPangkatTerakhir: AKHIR, ...x })
  // [label, masukan, cabang, MDP tahun | null (tidak_bisa), MDDP tahun, kurangPendidikan]
  const kasus = [
    ...['SESPIMMEN', 'SESKO TNI', 'SESKO AD', 'SESKO AL', 'SESKO AU', 'PKN TK II', 'DIKLATPIM TK.II', 'SESPIMTI', 'LEMHANNAS', 'SUB SPESIALIS']
      .flatMap((d) => [[`AKBP ${d}`, { pangkat: 'AKBP', dikbangAkhir: d }, 'sespim', 21, 4, ''],
        [`KOMPOL ${d}`, { pangkat: 'KOMPOL', dikbangAkhir: d }, 'sespim', 17, 4, '']]),
    ['AKBP sespimmen huruf kecil', { pangkat: 'AKBP', dikbangAkhir: ' sespimmen ' }, 'sespim', 21, 4, ''],
    ['AKBP S3 Dinas (R4)', { pangkat: 'AKBP', dikum: 'S3', dikumStatus: 'Dinas' }, 'sespim', 21, 4, ''],
    ['AKBP S2 STIK PTIK tanpa status (R1)', { pangkat: 'AKBP', dikbangAkhir: 'S2 STIK PTIK' }, 's2_s3', 27, 8, ''],
    ['AKBP S2 Dinas', { pangkat: 'AKBP', dikum: 'S2', dikumStatus: 'Dinas' }, 's2_s3', 27, 8, ''],
    ['AKBP S3 Non Dinas B', { pangkat: 'AKBP', dikum: 'S3', dikumStatus: 'Non Dinas', dikumAkreditasi: 'B' }, 's2_s3', 27, 8, ''],
    ['AKBP S3 Non Dinas A', { pangkat: 'AKBP', dikum: 'S3', dikumStatus: 'Non Dinas', dikumAkreditasi: 'A' }, 's2_s3', 27, 8, ''],
    ['AKBP S3 Non Dinas C → tidak bisa', { pangkat: 'AKBP', dikum: 'S3', dikumStatus: 'Non Dinas', dikumAkreditasi: 'C' }, 'lain', null, null, ''],
    ['AKBP S2 Non Dinas B → tidak bisa', { pangkat: 'AKBP', dikum: 'S2', dikumStatus: 'Non Dinas', dikumAkreditasi: 'B' }, 'lain', null, null, ''],
    ['AKBP S3 tanpa status → tidak bisa + data kurang', { pangkat: 'AKBP', dikum: 'S3' }, 'lain', null, null, 'dikumStatus'],
    ['AKBP PTIK → tidak bisa', { pangkat: 'AKBP', dikbangAkhir: 'PTIK' }, 'lain', null, null, ''],
    ['KOMPOL S3 Dinas', { pangkat: 'KOMPOL', dikum: 'S3', dikumStatus: 'Dinas' }, 'sespim', 17, 4, ''],
    ['KOMPOL SESPIMMEN + S3 tanpa status (cabang terbaik, tanpa tanda)', { pangkat: 'KOMPOL', dikbangAkhir: 'SESPIMMEN', dikum: 'S3' }, 'sespim', 17, 4, ''],
    ['KOMPOL S2 Dinas', { pangkat: 'KOMPOL', dikum: 'S2', dikumStatus: 'Dinas' }, 's2_s3', 19, 6, ''],
    ['KOMPOL S-2 HUKUM Dinas (R7)', { pangkat: 'KOMPOL', dikum: 'S-2 HUKUM', dikumStatus: 'Dinas' }, 's2_s3', 19, 6, ''],
    ['KOMPOL S2 STIK PTIK (R1)', { pangkat: 'KOMPOL', dikbangAkhir: 'S2 STIK PTIK' }, 's2_s3', 19, 6, ''],
    ...['PTIK', 'S1 STIK PTIK', 'SESPIMMA', 'PKN TK III', 'DIKLATPIM TK.III', 'SPESIALIS']
      .flatMap((d) => [[`KOMPOL ${d}`, { pangkat: 'KOMPOL', dikbangAkhir: d }, 'ptik', 21, 8, ''],
        [`AKP ${d}`, { pangkat: 'AKP', dikbangAkhir: d }, 'ptik', 13, 5, '']]),
    ['KOMPOL S2 Non Dinas B (24/9)', { pangkat: 'KOMPOL', dikum: 'S2', dikumStatus: 'Non Dinas', dikumAkreditasi: 'B' }, 's2_non_dinas', 24, 9, ''],
    ['KOMPOL S3 Non Dinas A (R2)', { pangkat: 'KOMPOL', dikum: 'S3', dikumStatus: 'Non Dinas', dikumAkreditasi: 'A' }, 's2_non_dinas', 24, 9, ''],
    ['KOMPOL S2 Non Dinas C → lain', { pangkat: 'KOMPOL', dikum: 'S2', dikumStatus: 'Non Dinas', dikumAkreditasi: 'C' }, 'lain', 27, 10, ''],
    ['KOMPOL S2 Non Dinas tanpa akreditasi → lain + data kurang', { pangkat: 'KOMPOL', dikum: 'S2', dikumStatus: 'Non Dinas' }, 'lain', 27, 10, 'dikumAkreditasi'],
    ['KOMPOL S2 tanpa status → lain + data kurang (K2)', { pangkat: 'KOMPOL', dikum: 'S2' }, 'lain', 27, 10, 'dikumStatus'],
    ['KOMPOL S1 → lain', { pangkat: 'KOMPOL', dikum: 'S1', dikumStatus: 'Non Dinas', dikumAkreditasi: 'A' }, 'lain', 27, 10, ''],
    ['AKP S2 Dinas', { pangkat: 'AKP', dikum: 'S2', dikumStatus: 'Dinas' }, 's2_s3', 13, 5, ''],
    ['AKP S3 Dinas', { pangkat: 'AKP', dikum: 'S3', dikumStatus: 'Dinas' }, 's2_s3', 13, 5, ''],
    ['AKP S3 Non Dinas B', { pangkat: 'AKP', dikum: 'S3', dikumStatus: 'Non Dinas', dikumAkreditasi: 'B' }, 's2_s3', 13, 5, ''],
    ['AKP S3 Non Dinas C → lain (R3)', { pangkat: 'AKP', dikum: 'S3', dikumStatus: 'Non Dinas', dikumAkreditasi: 'C' }, 'lain', 17, 9, ''],
    ['AKP SESPIMMEN', { pangkat: 'AKP', dikbangAkhir: 'SESPIMMEN' }, 's2_s3', 13, 5, ''],
    ['AKP S2 Non Dinas B (15/7)', { pangkat: 'AKP', dikum: 's2', dikumStatus: 'Non Dinas', dikumAkreditasi: 'B' }, 's2_non_dinas', 15, 7, ''],
    ['AKP S2 Non Dinas C → lain', { pangkat: 'AKP', dikum: 'S2', dikumStatus: 'Non Dinas', dikumAkreditasi: 'C' }, 'lain', 17, 9, ''],
    ['AKP S2 tanpa status → lain + data kurang', { pangkat: 'AKP', dikum: 'S2' }, 'lain', 17, 9, 'dikumStatus'],
    ['AKP Non Dikbang', { pangkat: 'AKP', dikum: 'SMA' }, 'lain', 17, 9, ''],
    ['IPTU', { pangkat: 'IPTU', dikum: 'S2' }, 'semua', 8, 4, ''],
    ['IPDA', { pangkat: 'IPDA' }, 'semua', 4, 4, ''],
  ]
  for (const [label, x, cabang, mdp, mddp, kp] of kasus) {
    const h = U(x)
    const okKp = h.kurangPendidikan.join() === kp
    if (mdp === null) {
      check(`UKP ${label}`, h.keterangan === 'tidak_bisa' && h.cabang === cabang && h.tmtBerikutnya === null && okKp,
        `${h.keterangan} ${h.cabang} [${h.kurangPendidikan}]`)
      continue
    }
    const m1 = tambahTahunExcel(PERW, mdp); const m2 = tambahTahunExcel(AKHIR, mddp)
    check(`UKP ${label}`, h.keterangan === 'ok' && h.cabang === cabang && h.mdp === m1 && h.mddp === m2 &&
      h.tmtBerikutnya === periodeBerikut(m1 > m2 ? m1 : m2) && okKp && h.kurang.length === 0,
    `${h.keterangan} ${h.cabang} ${h.mdp}/${h.mddp}/${h.tmtBerikutnya} [${h.kurangPendidikan}]`)
  }
  check('UKP KOMBES / BRIPKA → tidak_bisa', U({ pangkat: 'KOMBES' }).keterangan === 'tidak_bisa' && U({ pangkat: 'BRIPKA' }).keterangan === 'tidak_bisa')
  const kurang = U({ pangkat: 'IPTU', tmtPangkatPerwira: '', tmtPangkatTerakhir: '' })
  check('UKP tanpa TMT → data_kurang, kurang[] hanya TMT (R8)', kurang.keterangan === 'data_kurang' &&
    kurang.kurang.join() === 'tmtPangkatPerwira,tmtPangkatTerakhir' && kurang.kurangPendidikan.length === 0)
  const mds = U({ pangkat: 'IPDA', tmtMds: '2023-02-10', tmtPangkatPerwira: '2020-01-01', tmtPangkatTerakhir: '2024-05-31' })
  check('UKP IPDA ber-MDS: MDP dari MDS, MDDP dari TMT terakhir apa adanya (K1c)',
    mds.dasarMdp === 'tmtMds' && mds.mdp === '2027-02-10' && mds.mddp === '2028-05-31' && mds.tmtBerikutnya === '2028-07-01', JSON.stringify(mds))
  const hari = U({ pangkat: 'IPTU', tmtPangkatPerwira: '2019-07-02', tmtPangkatTerakhir: '2023-07-01' })
  check('UKP max memperhitungkan hari (2 Jul > 1 Jul → 1 Jan berikutnya)', hari.tmtBerikutnya === '2028-01-01', hari.tmtBerikutnya)
  check('29 Feb + 1 tahun melimpah ke 1 Mar (R11)', tambahTahunExcel('2024-02-29', 1) === '2025-03-01')

  log('\n0b. Periode UKP (K1b)')
  const per = [['2027-01-01', '2027-01-01'], ['2027-01-02', '2027-07-01'], ['2027-02-28', '2027-07-01'], ['2028-02-29', '2028-07-01'],
    ['2027-06-30', '2027-07-01'], ['2027-07-01', '2027-07-01'], ['2027-07-02', '2028-01-01'], ['2027-08-31', '2028-01-01'], ['2027-12-31', '2028-01-01']]
  for (const [a, b] of per) check(`periodeBerikut(${a}) = ${b}`, periodeBerikut(a) === b, periodeBerikut(a))
  check('periodeBerikut kosong/salah → null', periodeBerikut('') === null && periodeBerikut('2027-1-1') === null)
  check('periodeSah hanya 1 Jan / 1 Jul 2000–2100', periodeSah('2027-01-01') && periodeSah('2027-07-01') && !periodeSah('2027-03-01') &&
    !periodeSah('2027-07-02') && !periodeSah('1999-07-01') && !periodeSah('2101-01-01') && !periodeSah('2027-1-01') && !periodeSah('2027-13-01'))

  log('\n0c. Eselon (K3/K8)')
  check('daftar eselon = Perkap 9/2016 (12 nilai)', ESELON.join() === 'I.A,I.B,II.A,II.B.1,II.B.2,II.B.3,III.A.1,III.A.2,III.B.1,III.B.2,IV.A,IV.B')
  for (const [e, m, want] of [['II.B.3', 'II.B.3', 'memenuhi'], ['II.B.1', 'II.B.3', 'memenuhi'], ['I.A', 'II.B.3', 'memenuhi'],
    ['III.A.1', 'II.B.3', 'belum'], ['III.A.2', 'III.A.2', 'memenuhi'], ['III.B.1', 'III.A.2', 'belum'],
    ['III.B.1', 'III.B', 'memenuhi'], ['III.B.2', 'III.B', 'memenuhi'], ['IV.A', 'III.B', 'belum'], ['IV.A', 'IV.B', 'memenuhi'],
    ['IV.B', 'IV.B', 'memenuhi'], ['', 'IV.B', 'kosong'], ['  ', 'IV.B', 'kosong'], ['V.A', 'IV.B', 'tidak_dikenal'],
    ['IIIB2', 'III.B', 'memenuhi'], ['IIB3', 'II.B.3', 'memenuhi'], ['IVA', 'III.B', 'belum'], ['Kasubbag', 'IV.B', 'tidak_dikenal'],
    ['III.B', 'III.B', 'memenuhi'], ['III.A.3', 'III.A.2', 'tidak_dikenal']]) {
    check(`syaratEselon(${e || '∅'}, ${m}) = ${want}`, syaratEselon(e, m) === want, syaratEselon(e, m))
  }
  for (const [t, want] of [['IIIB2', 'III.B.2'], ['III.B.2', 'III.B.2'], ['iii b 2', 'III.B.2'], ['III-B-2', 'III.B.2'], ['IVA', 'IV.A'],
    ['IV.B', 'IV.B'], ['IA', 'I.A'], ['IIA', 'II.A'], ['IIIB', 'III.B'], ['IIB', 'II.B'], ['IIIA3', null], ['VA', null], ['IIA1', null],
    ['', null], ['Kasubbag', null], ['III/a', 'III.A']]) {
    check(`normEselon(${t || '∅'}) = ${want}`, normEselon(t) === want, String(normEselon(t)))
  }
  const es = [U({ pangkat: 'AKP', nivelering: 'IVA' }), U({ pangkat: 'AKP', nivelering: 'IIIB2' }), U({ pangkat: 'AKP' }), U({ pangkat: 'AKP', nivelering: 'Kanit' })]
  check('UKP AKP: minimal III.B; Nivelering tidak menggeser tanggal', es.every((h) => h.eselonMinimal === 'III.B' && h.tmtBerikutnya === es[2].tmtBerikutnya) &&
    es.map((h) => h.syaratEselon).join() === 'belum,memenuhi,kosong,tidak_dikenal' && es[1].eselon === 'III.B.2' && es[3].eselon === null)
  check('UKP IPDA → IPTU minimal IV.B (M2); AKBP → KOMBES II.B.3; tidak_bisa tetap membawa syarat eselon',
    U({ pangkat: 'IPDA' }).eselonMinimal === 'IV.B' && U({ pangkat: 'AKBP', dikbangAkhir: 'PTIK', nivelering: 'IIB3' }).syaratEselon === 'memenuhi')

  log('\n0d. Bintara (K4, K6)')
  const B = (x) => prediksiBintara({ tmtPangkatTerakhir: '2020-03-10', dikum: '', dikumAkreditasi: '', dikjur: '', ...x })
  for (const [p, tujuan, th, reg] of [['BRIPDA', 'BRIPTU', 5, '2025-07-01'], ['BRIPTU', 'BRIGPOL', 5, '2025-07-01'],
    ['BRIGPOL', 'BRIPKA', 6, '2026-07-01'], ['BRIPKA', 'AIPDA', 6, '2026-07-01'], ['AIPDA', 'AIPTU', 5, '2025-07-01']]) {
    const h = B({ pangkat: p })
    check(`bintara ${p} → ${tujuan} MDDP ${th}`, h.keterangan === 'ok' && h.pangkatTujuan === tujuan && h.mddp === `${2020 + th}-03-10` &&
      h.tmtReguler === reg && h.tmtPercepatan === null && h.percepatan.bulan === 0, JSON.stringify(h))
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
    ['Dikjur + ijazah kumulatif 18 bulan', { dikjur: 'DIKJUR LANTAS', dikum: 'S1', dikumAkreditasi: 'B' }, 18, true, true, '2025-01-01'],
    ['Dikjur sudah dipakai → ijazah saja', { dikjur: 'X', percepatanDikjurDipakai: true, dikum: 'S1', dikumAkreditasi: 'A' }, 12, false, true, '2025-07-01'],
    ['keduanya sudah dipakai → tanpa percepatan', { dikjur: 'X', percepatanDikjurDipakai: true, dikum: 'S1', dikumAkreditasi: 'A', percepatanIjazahDipakai: true }, 0, false, false, null],
    ['Dikjur spasi saja → tanpa percepatan', { dikjur: '   ' }, 0, false, false, null],
  ]) {
    const h = B({ pangkat: 'BRIGPOL', ...x })
    check(`bintara ${label}`, h.percepatan.bulan === bulan && h.percepatan.dikjur === dikjur && h.percepatan.ijazah === ijazah &&
      h.tmtPercepatan === tmtP && h.tmtReguler === '2026-07-01', JSON.stringify(h))
  }
  const bk = B({ pangkat: 'BRIPKA', tmtPangkatTerakhir: '', dikjur: 'X' })
  check('bintara tanpa TMT → data_kurang, percepatan tetap terbaca', bk.keterangan === 'data_kurang' && bk.kurang.join() === 'tmtPangkatTerakhir' &&
    bk.tmtReguler === null && bk.tmtPercepatan === null && bk.percepatan.bulan === 6)
  check('bintara AIPTU → tidak_bisa', B({ pangkat: 'AIPTU' }).keterangan === 'tidak_bisa')
  check('jenjangDikum S1/S-2/s3/SMA/S21', [jenjangDikum('S1'), jenjangDikum('S-2'), jenjangDikum('s3 x'), jenjangDikum('SMA'), jenjangDikum('S21')].join() === '1,2,3,,')

  log('\n0e. Daftar berkas (K5, R14)')
  const pama = daftarBerkas('AKP'); const pamen = daftarBerkas('KOMPOL'); const bin = daftarBerkas('BRIPDA')
  check('PAMA 12 butir p01–p12, tanpa kunci', pama.length === 12 && pama[11].kode === 'p12' && pama.every((b) => !b.terkunci))
  check('PAMEN p12 terkunci, butir lain tidak', pamen.filter((b) => b.terkunci).map((b) => b.kode).join() === 'p12')
  check('bintara 11 butir b01–b11', bin.length === 11 && bin[0].kode === 'b01' && bin[10].kode === 'b11' && bin.every((b) => !b.terkunci))
  check('bukan calon → null (AIPTU, KOMBES, PNS)', daftarBerkas('AIPTU') === null && daftarBerkas('KOMBES') === null && daftarBerkas('') === null)
  check('golongan', golonganUkp('IPDA') === 'perwira' && golonganUkp('AIPDA') === 'bintara' && golonganUkp('AIPTU') === null)
}

async function main() {
  bagian0()
  if (process.env.R5H42_MURNI === '1') return
  // Bagian 1–6 (API) ditambahkan per irisan implementasi.
}

main()
  .catch((e) => { fail++; console.error(e) })
  .finally(() => {
    log(fail ? `\nR5H42: ${fail} GAGAL` : '\nR5H42: semua lulus')
    process.exitCode = fail ? 1 : 0
  })
