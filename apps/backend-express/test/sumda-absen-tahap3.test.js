import assert from 'node:assert/strict'
import test from 'node:test'

import { buildXlsx } from '../src/http/xlsx.js'
import {
  AMBANG_SPRIN_HARI,
  JENIS_KM,
  instansiDariJabatan,
  kelompokSprin,
  kunciKejadian,
  kunciSprin,
  sheetKeluarMasuk,
  sprinBaris,
  statusSprin,
} from '../src/modules/subbagsumda/absen-tahap3.js'
import { sheetRekap, uraiBerkas } from '../src/modules/subbagsumda/absen-urai.js'

const J = [
  'NAMA',
  'PANGKAT',
  'NRP',
  'JABATAN',
  'NIVELERING',
  'BAGIAN',
  'TANDA POLWAN / PNS WANITA',
  'STATUS',
  'URUTAN PANGKAT',
  'URUTAN BAGIAN',
  'JABATAN LAMA',
]
const JS = [
  ...J,
  'NO SURAT 2024',
  'TMT MULAI 2024',
  'TMT BERAKHIR 2025',
  'NO SURAT 2026',
  'TMT MULAI 2026',
  'TMT BERAKHIR 2027',
]
const JKM = ['NO', 'NAMA', 'PANGKAT', 'NRP', 'JABATAN', 'STATUS', 'TMT', 'KETERANGAN', 'NO TR']
const nominatif = {
  name: 'PIMPINAN',
  rows: [J, ['A', 'AKBP', '70010001', 'KADEN', 'III', 'PIMPINAN', '', '', 29, 1, '']],
}
const kode = (h) => h.peringatan.map((x) => x.kode)

test('R5H55 kunci kejadian: jabatan/keterangan tidak memengaruhi; nomor kosong → nama + pangkat; dinormalkan', () => {
  const a = {
    jenis: 'MASUK',
    tmt: '2026-11-26',
    nomor: '79041532',
    noTr: 'ST/1588/VI/KEP./2019',
    nama: 'X',
    pangkat: 'AKP',
  }
  assert.equal(kunciKejadian(a), kunciKejadian({ ...a, nama: 'Y', jabatan: 'BEDA', keterangan: 'BEDA' }))
  assert.equal(kunciKejadian(a), kunciKejadian({ ...a, noTr: ' st/1588/VI/KEP./2019 ' }))
  assert.notEqual(kunciKejadian(a), kunciKejadian({ ...a, jenis: 'KELUAR' }))
  assert.notEqual(kunciKejadian(a), kunciKejadian({ ...a, tmt: '2026-11-27' }))
  const b = { jenis: 'MASUK', tmt: '2026-11-26', nomor: '', nama: 'Budi  Santoso', pangkat: 'AKP' }
  assert.equal(kunciKejadian(b), kunciKejadian({ ...b, nama: 'budi santoso' }))
  assert.notEqual(kunciKejadian(b), kunciKejadian({ ...b, pangkat: 'IPTU' }))
  assert.match(kunciKejadian(a), /^[0-9a-f]{64}$/)
})

test('R5H55 kunci Sprin: per personel; tanpa nomor → TMT mulai', () => {
  const p = '22222222-2222-4222-8222-222222222222'
  assert.equal(
    kunciSprin({ personelId: p, nomor: 'SPRIN/1/I/2026' }),
    kunciSprin({ personelId: p.toUpperCase(), nomor: 'sprin/1/i/2026 ' }),
  )
  assert.notEqual(
    kunciSprin({ personelId: p, nomor: 'SPRIN/1' }),
    kunciSprin({ personelId: '33333333-3333-4333-8333-333333333333', nomor: 'SPRIN/1' }),
  )
  assert.notEqual(
    kunciSprin({ personelId: p, tmtMulai: '2026-01-01' }),
    kunciSprin({ personelId: p, tmtMulai: '2026-02-01' }),
  )
})

test('R5H55 instansi dari jabatan (R9)', () => {
  assert.equal(instansiDariJabatan('PAMEN DENSUS 88 AT POLRI (PENUGASAN PD BNPT)'), 'BNPT')
  assert.equal(instansiDariJabatan('PATI DENSUS 88 AT POLRI (PENUGASAN PD SKK MIGAS)'), 'SKK MIGAS')
  assert.equal(instansiDariJabatan('PAMEN DENSUS 88 AT POLRI (PENUGASAN \nPADA BNPT)'), 'BNPT')
  assert.equal(instansiDariJabatan('BA DENSUS 88 AT POLRI (PENUGASAN PD KEMENKOP UKM)'), 'KEMENKOP UKM')
  assert.equal(instansiDariJabatan('KASUBBAG SPDAM BAGREN'), '')
  assert.equal(instansiDariJabatan('PATI DENSUS 88 AT POLRI'), '')
  assert.equal(instansiDariJabatan(''), '')
})

test('R5H55 status Sprin (padanan STATUS_SPRIN_SQL)', () => {
  const h = '2026-12-15'
  assert.equal(AMBANG_SPRIN_HARI, 60)
  assert.equal(statusSprin({ tmtMulai: '2026-01-01', tmtBerakhir: '2027-02-13' }, h), 'segera_berakhir')
  assert.equal(statusSprin({ tmtMulai: '2026-01-01', tmtBerakhir: '2027-02-14' }, h), 'berlaku')
  assert.equal(statusSprin({ tmtMulai: '2026-01-01', tmtBerakhir: '2026-12-15' }, h), 'segera_berakhir')
  assert.equal(statusSprin({ tmtMulai: '2026-01-01', tmtBerakhir: '2026-12-14' }, h), 'berakhir')
  assert.equal(statusSprin({ tmtMulai: '2027-01-01', tmtBerakhir: '2027-12-31' }, h), 'belum_mulai')
  assert.equal(statusSprin({ tmtMulai: '2026-01-01', tmtBerakhir: null }, h), 'berlaku')
  assert.equal(statusSprin({ tmtMulai: '2025-04-11', tmtBerakhir: '2025-03-31' }, h), 'periksa')
})

test('R5H55 nama sheet KELUAR-MASUK dikenali longgar (T15) dan tetap bukan nominatif', () => {
  for (const n of ['KELUAR-MASUK', 'Keluar Masuk', ' KELUARMASUK ', 'KELUAR - MASUK']) {
    assert.ok(sheetKeluarMasuk(n), n)
    assert.ok(sheetRekap(n), n)
  }
  assert.ok(!sheetKeluarMasuk('KELUAR'))
})

test('R5H55 urai KELUAR-MASUK: TMT serial + teks; masalah = peringatan (bukan galat); kembar dihitung sekali', () => {
  const h = uraiBerkas(
    buildXlsx([
      nominatif,
      {
        name: 'KELUAR-MASUK',
        rows: [
          JKM,
          [1, 'A', 'AKBP', '79041532', 'KANIT', 'PENSIUN', 46352, '', 'ST/1588/VI/KEP./2019'],
          [2, 'A', 'AKBP', '79041532', 'KANIT LAIN', 'PENSIUN', 46352, 'koreksi', 'ST/1588/VI/KEP./2019'], // kembar beda isi
          [3, 'A', 'AKBP', '79041532', 'KANIT', 'PENSIUN', 46352, '', 'ST/1588/VI/KEP./2019'],
          [4, 'B', 'AKP', '', 'PAMA', 'masuk', '20 Februari 2026', 'SUDAH MENGHADAP', ''],
          [5, 'C', 'AKP', '79041533', 'PAMA', 'MUTASI', 46352, '', ''], // jenis tak dikenal
          [6, 'D', 'AKP', '79041534', 'PAMA', 'KELUAR', 'besok', '', ''], // TMT tidak sah
          [7, '', '', '', 'PAMA', 'KELUAR', 46352, '', ''],
          [8, 'E‮', '', '79041535', '', 'MENINGGAL', 46352, '', ''],
        ],
      },
    ]),
  )
  assert.equal(h.galat.length, 0)
  assert.equal(h.sheets.keluarMasuk, 'KELUAR-MASUK')
  const km = h.keluarMasuk
  assert.deepEqual(km.hitung, { baris: 8, dilewati: 4, gandaDiBerkas: 2 })
  assert.deepEqual(
    km.kejadian.map((k) => [k.jenis, k.tmt, k.nomor, k.jabatan]),
    [
      ['PENSIUN', '2026-11-26', '79041532', 'KANIT'],
      ['MASUK', '2026-02-20', '', 'PAMA'],
    ],
  )
  assert.deepEqual(
    kode(km).sort(),
    [
      'kejadian_ganda_beda_isi',
      'kejadian_ganda_di_berkas',
      'km_identitas_kosong',
      'km_jenis_tidak_dikenal',
      'km_teks_tidak_sah',
      'km_tmt_tidak_sah',
    ].sort(),
  )
  assert.ok(JENIS_KM.includes(km.kejadian[0].jenis))
})

test('R5H55 urai: dengan sheet= tahap 3 tidak dibaca; judul KM tak dikenal → peringatan, sheet dilewati', () => {
  const kmSheet = { name: 'KELUAR MASUK', rows: [JKM, [1, 'A', 'AKBP', '79041532', 'X', 'MASUK', 46352, '', '']] }
  const a = uraiBerkas(buildXlsx([nominatif, kmSheet]), { sheet: 'PIMPINAN' })
  assert.equal(a.sheets.keluarMasuk, null)
  assert.equal(a.keluarMasuk.kejadian.length, 0)
  const b = uraiBerkas(
    buildXlsx([
      nominatif,
      {
        name: 'KELUAR-MASUK',
        rows: [
          ['A', 'B'],
          ['x', 'y'],
        ],
      },
    ]),
  )
  assert.equal(b.sheets.keluarMasuk, null)
  assert.deepEqual(kode(b.keluarMasuk), ['km_kolom_tidak_dikenali'])
  assert.equal(b.galat.length, 0)
})

test('R5H55 urai: KM > 5.000 baris → 413 terlalu_banyak; batas nominatif tidak tergerus', () => {
  const banyak = Array.from({ length: 5001 }, (_, i) => [i + 1, `N${i}`, 'AKP', '', 'X', 'MASUK', 46352, '', ''])
  assert.throws(
    () => uraiBerkas(buildXlsx([nominatif, { name: 'KELUAR-MASUK', rows: [JKM, ...banyak] }])),
    (e) => e.status === 413,
  )
  const pas = uraiBerkas(buildXlsx([nominatif, { name: 'KELUAR-MASUK', rows: [JKM, ...banyak.slice(0, 5000)] }]))
  assert.equal(pas.keluarMasuk.kejadian.length, 5000)
})

test('R5H55 kolom Sprin: dua kelompok dipasangkan menurut urutan; tanggal campuran; terbalik bertanda; tanpa Sprin', () => {
  const rows = new Map([[1, new Map(JS.map((v, i) => [i + 1, { v }]))]])
  const k = kelompokSprin(rows.get(1))
  assert.deepEqual(k, [
    { nomor: 12, mulai: 13, berakhir: 14 },
    { nomor: 15, mulai: 16, berakhir: 17 },
  ])
  const sel = (o) =>
    new Map(Object.entries(o).map(([c, v]) => [Number(c), typeof v === 'number' ? { v: String(v), num: true } : { v }]))
  const a = sprinBaris(
    sel({
      12: 'SPRIN/947/IV/KEP./2025',
      13: 45758,
      14: 45747,
      15: 'SPRIN/478/II/KEP./2026',
      16: '20 Februari 2026',
      17: '31 Maret 2027',
    }),
    k,
    false,
  )
  assert.deepEqual(a.sprin, [
    { nomor: 'SPRIN/947/IV/KEP./2025', tmtMulai: '2025-04-11', tmtBerakhir: '2025-03-31', tanggalTerbalik: true },
    { nomor: 'SPRIN/478/II/KEP./2026', tmtMulai: '2026-02-20', tmtBerakhir: '2027-03-31', tanggalTerbalik: false },
  ])
  assert.deepEqual(a.peringatan, ['sprin_tanggal_terbalik'])
  assert.deepEqual(sprinBaris(sel({}), k, false), { sprin: [], peringatan: [] })
  assert.deepEqual(sprinBaris(sel({ 13: 'kemarin' }), k, false).peringatan, ['sprin_tanggal_tidak_sah'])
  assert.deepEqual(sprinBaris(sel({ 14: 46000 }), k, false).peringatan, ['sprin_tidak_lengkap'])
  const tanpaNomor = sprinBaris(sel({ 16: 46000 }), k, false)
  assert.equal(tanpaNomor.sprin.length, 1)
  assert.deepEqual(tanpaNomor.peringatan, ['sprin_tanpa_nomor'])
})

test('R5H55 urai LUAR STRUKTUR: Sprin per NRP; kolom Sprin dikenali (tidak lagi diabaikan); tanpa NRP → peringatan', () => {
  const h = uraiBerkas(
    buildXlsx([
      nominatif,
      {
        name: 'LUAR STRUKTUR',
        rows: [
          JS,
          [
            'U',
            'IRJEN POL',
            '74010677',
            'PATI DENSUS 88 AT POLRI (PENUGASAN PD SKK MIGAS)',
            '',
            'LUAR STRUKTUR',
            '',
            '',
            32,
            '',
            '',
            'SPRIN/947/IV/KEP./2025',
            45758,
            45747,
            'SPRIN/478/II/KEP./2026',
            '20 Februari 2026',
            '31 Maret 2027',
          ],
          ['V', 'KOMBES POL', '74010678', 'PAMEN', '', 'LUAR STRUKTUR', '', '', 30, '', ''],
          ['', '', '', 'PAMEN', '', 'LUAR STRUKTUR', '', '', 0, '', '', 'SPRIN/1/2026', 46000, 46300],
        ],
      },
    ]),
  )
  assert.equal(h.galat.length, 0)
  assert.deepEqual(
    h.sprin.map((s) => s.tmtMulai),
    ['2025-04-11', '2026-02-20'],
  )
  // Nomor personel TIDAK menimpa nomor Sprin (ditemukan verify R5H55 F: dua Sprin berkunci sama → satu hilang).
  assert.deepEqual(
    h.sprin.map((s) => [s.nomorPersonel, s.nomor]),
    [
      ['74010677', 'SPRIN/947/IV/KEP./2025'],
      ['74010677', 'SPRIN/478/II/KEP./2026'],
    ],
  )
  for (const j of ['NO SURAT 2024', 'TMT MULAI 2026', 'TMT BERAKHIR 2027']) {
    assert.ok(h.kolom.dikenali.includes(j), j)
    assert.ok(!h.kolom.diabaikan.includes(j), j)
  }
  assert.ok(kode(h).includes('sprin_tanggal_terbalik'))
  assert.ok(kode(h).includes('sprin_nomor_tidak_dikenal'))
})
