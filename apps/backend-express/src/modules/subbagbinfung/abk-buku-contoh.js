import { buildXlsx } from '../../http/xlsx.js'

/**
 * R5H48: pembuat workbook berbentuk ekspor "Rekapitulasi SI ABK" (sheet "Table 1") untuk test unit, verify r5h48, dan
 * skenario x27. Data sintetis: 46 kesatuan dalam 4 kelompok (12/5/15/14) seperti contoh DUMMY, angka deterministik.
 * Diletakkan di src/ karena hanya src yang ikut ketiga image (stage verify `npm test`, harness, security-test); tidak
 * dipasang di rute mana pun.
 */

const KELOMPOK = [
  ['BAG DAN DIT', ['SI PROVOS', 'URKEU', 'TAUD', 'BAGOPS', 'BAGBANOPS', 'BAG RENMIN', 'BAGWASIDIK', 'DITINTEL', 'DITCEGAH', 'DITTINDAK', 'DITSIDIK', 'DITIDENSOS']],
  ['SATGASWIL TIPE A', ['SATGASWIL DKI JKT', 'SATGASWIL JATENG', 'SATGASWIL JABAR', 'SATGASWIL JATIM', 'SATGASWIL SULTENG']],
  ['SATGASWIL TIPE B', ['SATGASWIL SULSEL', 'SATGASWIL SUMUT', 'SATGASWIL LAMPUNG', 'SATGASWIL KALTIM', 'SATGASWIL ACEH', 'SATGASWIL RIAU',
    'SATGASWIL SUMBAR', 'SATGASWIL JAMBI', 'SATGASWIL BANTEN', 'SATGASWIL DIY', 'SATGASWIL MALUKU', 'SATGASWIL PAPUA', 'SATGASWIL BALI',
    'SATGASWIL NTB', 'SATGASWIL SUMSEL']],
  ['SATGASWIL TIPE C', ['SATGASWIL KALBAR', 'SATGASWIL KALTENG', 'SATGASWIL KALSEL', 'SATGASWIL KALTARA', 'SATGASWIL SULUT', 'SATGASWIL SULBAR',
    'SATGASWIL KEPRI', 'SATGASWIL KEP. BABEL', 'SATGASWIL SULTRA', 'SATGASWIL MALUT', 'SATGASWIL GORONTALO', 'SATGASWIL BENGKULU',
    'SATGASWIL NTT', 'SATGASWIL PAPUA BARAT']],
]

/** Baris data deterministik: [kesatuan, beban, waktu, input, dsp, persen]. Setiap ke-4 di bawah 90%. */
export function dataAbk({ awalan = '' } = {}) {
  let i = 0
  return KELOMPOK.map(([nama, daftar]) => ({
    nama,
    baris: daftar.map((k) => {
      i++
      const dsp = 70 + (i % 5) * 5
      const input = i % 4 === 0 ? Math.floor(dsp * 0.8) : i % 7 === 0 ? dsp + 1 : dsp - (i % 3)
      return [`${awalan}${k}`, 1000 * i + 7, Number((950.25 * i).toFixed(2)), input, dsp, input / dsp]
    }),
  }))
}

/**
 * Workbook SI ABK. Opsi: `judul`, `periode`, `kelompok` (bentuk dataAbk), `total` (override baris total
 * [beban, waktu, input, dsp, persen]), `ubahBaris(row, ctx)` untuk menyuntik kerusakan, `sheetLain` (sheet tambahan di depan).
 */
export function bukuAbk({ judul = 'SI ABK Presisi - Laporan | Rekap ABK 2026', periode = '2026/1 - 2026/11', kelompok = dataAbk(), total = null,
  ubahBaris = null, sheetLain = [], namaSheet = 'Table 1' } = {}) {
  const semua = kelompok.flatMap((k) => k.baris)
  const jumlah = (j) => semua.reduce((s, b) => s + Number(b[j]), 0)
  const t = total ?? [jumlah(1), Number(jumlah(2).toFixed(2)), jumlah(3), jumlah(4), jumlah(4) ? jumlah(3) / jumlah(4) : 0]
  const rows = [
    [judul],
    ['NO', null, 'TANGGAL', 'KESATUAN', 'JUMLAH BEBAN KERJA', 'JUMLAH WAKTU', 'Jumlah\r\npenginputan Personil', 'DSP', 'PERSENTASE'],
    [null, null, periode, 'DENSUS 88 AT POLRI', ...t],
  ]
  let no = 0
  for (const k of kelompok) {
    rows.push([k.nama])
    k.baris.forEach((b, j) => {
      no++
      let row = [no, j + 1, periode, ...b]
      if (ubahBaris) row = ubahBaris(row, { no, kelompok: k.nama }) ?? row
      rows.push(row)
    })
  }
  return buildXlsx([...sheetLain, { name: namaSheet, rows }])
}
