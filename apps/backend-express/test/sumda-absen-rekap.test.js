/** R5H53: rumus murni lima rekap Absen + putusan periode tutup buku. Angka di bawah dihitung tangan (dokumen § 7.1 C). */
import assert from 'node:assert/strict'
import test from 'node:test'

import { buildXlsx } from '../src/http/xlsx.js'
import {
  GOLONGAN_DSP,
  NAMA_SHEET_REKAP,
  adaPenugasan,
  hitungRekap,
  kelompokBawaan,
  lembarRekap,
  normNivelering,
  periodeSah,
  petaTujuan,
  putusanTutup,
  tujuanPenugasan,
} from '../src/modules/subbagsumda/absen-rekap.js'

const BAGIAN = [
  { id: 'A', nama: 'BAGRENMIN', namaSingkat: 'RENMIN', urutan: 1, dspResmi: 5, kelompok: null, alias: ['SPRI'] },
  { id: 'S', nama: 'SATGASWIL JAWA', namaSingkat: '', urutan: 2, dspResmi: null, kelompok: null, alias: [] },
  { id: 'SB', nama: 'SATGASWIL JAWA BARAT', namaSingkat: 'JABAR', urutan: 3, dspResmi: 3, kelompok: null, alias: [] },
  { id: 'L', nama: 'LUAR STRUKTUR', namaSingkat: '', urutan: 4, dspResmi: 9, kelompok: null, alias: [] },
]
let n = 0
const r = (keadaan, grup, b_id, jabatan, nivelering, orang = null) => ({
  keadaan,
  grup,
  b_id,
  f_id: grup === 0 ? `f${++n}` : null,
  jabatan,
  nivelering,
  p_id: orang ? `p${n}${keadaan}` : null,
  jenis: orang?.jenis ?? null,
  pangkat: orang?.pangkat ?? null,
  tanda: orang?.tanda ?? null,
  kel: orang?.kel ?? 0,
  status_penugasan: orang?.status ?? null,
})
const polri = (pangkat, tanda = '') => ({ jenis: 'Polri', pangkat, tanda, kel: 2 })
const BARIS = [
  r('terisi', 0, 'A', 'KASUBBAG', 'III A 1', polri('KOMBES')),
  r('terisi', 0, 'A', 'BANUM (PENUGASAN PD SPRI)', 'IVB', polri('BRIPTU', 'Polwan')),
  r('lowong', 0, 'A', 'BAMIN (PENUGASAN PD JABAR)', 'IVB'),
  r('lebih', 0, 'A', 'KASUBBAG', 'III A 1', { jenis: 'PNS', pangkat: 'III/a', tanda: 'PNS Wanita', kel: 1 }),
  r('luar', 1, 'A', 'X', '', polri('KOMJEN')),
  r('terisi', 0, 'S', 'PAMIN (PENUGASAN PADA satgaswil jawa barat)', 'IIIA1', polri('AKP')),
  r('terisi', 0, 'S', 'BA (PENUGASANX PD BAGRENMIN)', '', polri('BRIPDA')),
  r('terisi', 0, 'S', 'BA (PENUGASAN PD BNPT)', 'zz', polri('BRIPDA')),
  r('lowong', 0, 'SB', 'KANIT', 'III.A-1'),
  r('terisi', 0, 'L', 'PATI', '', polri('IRJEN')),
  r('luar', 2, null, 'APA SAJA', '', { jenis: 'Polri', pangkat: '', tanda: 'Polwan', kel: 0 }),
]
const DSP = { BINTARA: 4, AKP: 0, KOMBES: null }
const hasil = hitungRekap(BARIS, { bagian: BAGIAN, dspGolongan: DSP })

test('R5H53 kelompok bawaan dari nama (R1/K3)', () => {
  assert.equal(kelompokBawaan('Satgaswil Jawa'), 'Satgaswil')
  assert.equal(kelompokBawaan('SATGASWIL'), 'Satgaswil')
  assert.equal(kelompokBawaan('SATGASWILX'), 'Bag/Dit')
  assert.equal(kelompokBawaan('  luar   struktur '), 'Luar Struktur')
  assert.equal(kelompokBawaan('BAGOPS'), 'Bag/Dit')
  assert.deepEqual(
    hasil.perbagian.items.map((i) => i.kelompok),
    ['Bag/Dit', 'Satgaswil', 'Satgaswil', 'Luar Struktur'],
  )
})

test('R5H53 penugasan: batas kata, cocok terpanjang, alias tanpa peka huruf, ganda (K2/R2)', () => {
  assert.equal(adaPenugasan('BANUM (PENUGASAN PD SPRI)'), true)
  assert.equal(adaPenugasan('BA (PENUGASANX PD X)'), false)
  assert.equal(adaPenugasan('penugasan'), true)
  const t = petaTujuan(BAGIAN)
  assert.deepEqual(tujuanPenugasan('X (PENUGASAN PADA satgaswil jawa barat)', t), { bagianId: 'SB' })
  assert.deepEqual(tujuanPenugasan('X (PENUGASAN PD SATGASWIL JAWA)', t), { bagianId: 'S' })
  assert.deepEqual(tujuanPenugasan('X (PENUGASAN PD. spri)', t), { bagianId: 'A' })
  assert.deepEqual(tujuanPenugasan('X (PENUGASAN PD JABAR)', t), { bagianId: 'SB' })
  assert.deepEqual(tujuanPenugasan('X (PENUGASAN PD SPRIX)', t), { tanpaTujuan: true })
  assert.deepEqual(tujuanPenugasan('X (PENUGASAN)', t), { tanpaTujuan: true })
  const g = petaTujuan([
    { id: '1', nama: 'A1', alias: ['DUA'] },
    { id: '2', nama: 'B1', alias: ['dua'] },
  ])
  assert.deepEqual(tujuanPenugasan('X PENUGASAN PD DUA', g), { ganda: true })
})

test('R5H53 rekap per bagian (R3–R7, K1)', () => {
  const [a, s, sb, l] = hasil.perbagian.items
  assert.deepEqual(
    { ...a, nama: undefined },
    {
      bagianId: 'A',
      nama: undefined,
      namaSingkat: 'RENMIN',
      kelompok: 'Bag/Dit',
      jumlah: 4,
      dspResmi: 5,
      selisih: -1,
      pinjamDalam: 1,
      pinjamLuar: 0,
      ril: 3,
      slotFormasi: 3,
      lowong: 1,
    },
  )
  assert.deepEqual(
    [s.jumlah, s.dspResmi, s.selisih, s.pinjamDalam, s.pinjamLuar, s.ril, s.slotFormasi, s.lowong],
    [3, null, null, 2, 0, 1, 3, 0],
  )
  assert.deepEqual(
    [sb.jumlah, sb.selisih, sb.pinjamDalam, sb.pinjamLuar, sb.ril, sb.slotFormasi, sb.lowong],
    [0, -3, 0, 1, 0, 1, 1],
  )
  assert.deepEqual(
    [l.jumlah, l.dspResmi, l.selisih, l.pinjamDalam, l.ril, l.slotFormasi],
    [1, null, null, null, null, null],
  )
  assert.deepEqual(hasil.perbagian.tanpaFormasi, { jumlah: 1 })
  assert.deepEqual(hasil.perbagian.total, {
    jumlah: 9,
    dspResmi: 8,
    dspKosong: 1,
    selisih: 1,
    pinjamDalam: 3,
    pinjamLuar: 1,
    ril: 4,
    slotFormasi: 7,
    lowong: 2,
  })
  assert.deepEqual(hasil.perbagian.penugasan, {
    tanpaTujuan: [{ bagianId: 'S', jabatan: 'BA (PENUGASAN PD BNPT)', jumlah: 1 }],
    tujuanGanda: [],
  })
})

test('R5H53 rekap per pangkat: kelompok, subtotal, DSP golongan, lain (R8, R11)', () => {
  const pp = hasil.perpangkat
  const b = (k) => pp.baris.find((x) => x.kode === k)
  assert.deepEqual(b('KOMBES'), {
    kode: 'KOMBES',
    label: 'KOMBES POL',
    golongan: 'PAMEN',
    bagDit: 1,
    satgaswil: 0,
    luarStruktur: 0,
    tanpaFormasi: 0,
    ril: 1,
  })
  assert.deepEqual([b('BRIPDA').satgaswil, b('BRIPDA').ril, b('IRJEN').luarStruktur, b('AKP').satgaswil], [2, 2, 1, 1])
  assert.deepEqual(
    pp.subtotal.map((s) => [s.kode, s.ril]),
    [
      ['PATI', 1],
      ['PAMEN', 1],
      ['PAMA', 1],
      ['BINTARA', 3],
      ['TAMTAMA', 0],
    ],
  )
  assert.equal(pp.lain.polri.ril, 1)
  assert.equal(pp.lain.polri.bagDit, 1)
  assert.equal(pp.lain.tanpaPangkat.tanpaFormasi, 1)
  assert.deepEqual([pp.jumlahPolri.ril, pp.jumlahPns.ril, pp.total.ril], [7, 1, 9])
  const g = (k) => pp.golongan.find((x) => x.kode === k)
  assert.deepEqual([g('BINTARA').dsp, g('BINTARA').ril, g('BINTARA').selisih, g('BINTARA').persen], [4, 3, -1, 75])
  assert.deepEqual([g('AKP').dsp, g('AKP').selisih, g('AKP').persen], [0, 1, null])
  assert.deepEqual([g('KOMBES').dsp, g('KOMBES').selisih, g('KOMBES').persen], [null, null, null])
  assert.deepEqual([pp.total.dsp, pp.total.dspKosong, pp.total.selisih, pp.total.persen], [4, 11, 5, 225])
  assert.equal(pp.pns.find((x) => x.kode === 'PNS_III').bagDit, 1)
})

test('R5H53 rekap detail dan jabatan (R9)', () => {
  const a = hasil.detail.items[0]
  assert.deepEqual([a.n.KOMBES, a.n.BRIPTU, a.n['III/a'], a.lainPolri, a.polri, a.pns, a.total], [1, 1, 1, 1, 3, 1, 4])
  assert.equal(hasil.detail.kolom.length, 36)
  assert.equal(hasil.detail.kolom[0].kode, 'BHARADA')
  assert.equal(hasil.detail.tanpaFormasi.tanpaPangkat, 1)
  assert.equal(hasil.detail.total.total, 9)
  assert.equal(normNivelering(' iii.a-1 '), 'IIIA1')
  const jb = hasil.jabatan
  assert.deepEqual(
    jb.items.map((i) => i.bagianId),
    ['A', 'S', 'SB'],
  )
  const [ja, js, jsb] = jb.items
  assert.deepEqual(
    [ja.n.IIIA1, ja.n.IVB, ja.total],
    [
      { tersedia: 1, sisa: 0, pinjam: 0 },
      { tersedia: 2, sisa: 1, pinjam: 1 },
      { tersedia: 3, sisa: 1 },
    ],
  )
  assert.deepEqual([js.n.IIIA1.pinjam, js.lain, js.total.tersedia], [1, { tersedia: 1, sisa: 0 }, 1])
  assert.deepEqual(jsb.n.IIIA1, { tersedia: 1, sisa: 1, pinjam: 0 })
  assert.deepEqual(
    [jb.total.n.IIIA1, jb.total.n.IVB],
    [
      { tersedia: 3, sisa: 1, pinjam: 1 },
      { tersedia: 2, sisa: 1, pinjam: 1 },
    ],
  )
  const hanyaLain = hitungRekap([r('terisi', 0, 'L', 'PATI', 'X9', polri('IRJEN'))], { bagian: BAGIAN }).jabatan
  assert.deepEqual(
    [hanyaLain.items.length, hanyaLain.total.lain.tersedia],
    [0, 1],
    'bagian hanya nivelering lain: tidak tampil, tetap di total',
  )
  assert.deepEqual(
    jb.grup.map((g) => g.label),
    ['JENDERAL', 'KOMBES POL', 'AKBP MANTAP', 'AKBP PROMOSI', 'KOMPOL', 'AKP', 'IPDA/IPTU'],
  )
})

test('R5H53 rekap polwan', () => {
  const pw = hasil.polwan
  assert.deepEqual(pw.total, { polwan: 2, pnsWanita: 1, jumlah: 3 })
  assert.deepEqual(pw.items[0], {
    bagianId: 'A',
    nama: 'BAGRENMIN',
    kelompok: 'Bag/Dit',
    polwan: 1,
    pnsWanita: 1,
    jumlah: 2,
  })
  assert.deepEqual(pw.items.at(-1), {
    bagianId: null,
    nama: 'Tanpa formasi',
    kelompok: null,
    polwan: 1,
    pnsWanita: 0,
    jumlah: 1,
  })
  assert.equal(pw.pangkat.find((p) => p.kode === 'BRIPTU').bagDit, 1)
  assert.equal(pw.lain.tanpaFormasi, 1)
})

test('R5H53 K5: status_penugasan tidak memengaruhi satu angka pun', () => {
  const ubah = BARIS.map((x, i) => ({ ...x, status_penugasan: x.p_id ? `NKRI ${i}` : null }))
  assert.deepEqual(hitungRekap(ubah, { bagian: BAGIAN, dspGolongan: DSP }), hasil)
})

test('R5H53 GOLONGAN_DSP: 13 butir, setiap pangkat Excel tepat sekali', () => {
  assert.equal(GOLONGAN_DSP.length, 13)
  const semua = GOLONGAN_DSP.flatMap((g) => g[2])
  assert.equal(new Set(semua).size, semua.length)
  assert.equal(semua.length, 20 + 16)
})

test('R5H53 lembarRekap: lima sheet, tanpa rumus, null → "-"', () => {
  const sheets = lembarRekap(hasil, { periodeLabel: 'DESEMBER 2026' })
  assert.deepEqual(
    sheets.map((s) => s.name),
    [...NAMA_SHEET_REKAP],
  )
  const buf = buildXlsx(sheets)
  assert.ok(!buf.includes('<f>'))
  assert.ok(sheets[0].rows.some((row) => row[1] === 'SATGASWIL JAWA' && row[3] === '-'))
})

test('R5H53 putusan periode tutup buku (§ 1.4, R12–R16)', () => {
  const dasar = {
    bulanIni: '2026-12',
    bulanLalu: '2026-11',
    terakhir: null,
    aktifPeriode: null,
    versiKlien: 0,
    alasan: '',
  }
  const kode = (o) => {
    try {
      putusanTutup({ ...dasar, ...o })
      return 'ok'
    } catch (e) {
      return `${e.status} ${e.code}`
    }
  }
  assert.equal(periodeSah('2026-12'), true)
  for (const x of ['2026-13', '2026-1', '2019-12', '../x', 202612, '2101-01'])
    assert.equal(periodeSah(x), false, String(x))
  assert.deepEqual(putusanTutup({ ...dasar, periode: '2026-12' }), { mode: 'tutup', versi: 1 })
  assert.deepEqual(putusanTutup({ ...dasar, periode: '2026-11' }), { mode: 'tutup', versi: 1 })
  assert.equal(kode({ periode: '2026-13' }), '400 invalid_input')
  assert.equal(kode({ periode: '2027-01' }), '400 periode_masa_depan')
  assert.equal(kode({ periode: '2026-10' }), '400 periode_terlalu_lama')
  assert.equal(kode({ periode: '2026-12', versiKlien: 1 }), '409 version_conflict')
  assert.equal(kode({ periode: '2026-12', alasan: 'x'.repeat(501) }), '400 invalid_input')
  const tutup = { terakhir: { periode: '2026-11', versi: 2 }, aktifPeriode: 2 }
  assert.equal(kode({ ...tutup, periode: '2026-10' }), '409 periode_terkunci')
  assert.equal(kode({ ...tutup, periode: '2026-11', versiKlien: 2 }), '400 alasan_wajib')
  assert.equal(kode({ ...tutup, periode: '2026-11', versiKlien: 2, alasan: '123456789' }), '400 alasan_wajib')
  assert.equal(
    kode({ ...tutup, periode: '2026-11', versiKlien: 1, alasan: 'alasan cukup panjang' }),
    '409 version_conflict',
  )
  assert.deepEqual(
    putusanTutup({ ...dasar, ...tutup, periode: '2026-11', versiKlien: 2, alasan: 'alasan cukup panjang' }),
    { mode: 'ulang', versi: 3 },
  )
  assert.equal(
    kode({
      terakhir: { periode: '2026-11', versi: 20 },
      aktifPeriode: 20,
      periode: '2026-11',
      versiKlien: 20,
      alasan: 'alasan cukup panjang',
    }),
    '409 batas_tutup_ulang',
  )
  assert.deepEqual(putusanTutup({ ...dasar, ...tutup, periode: '2026-12' }), { mode: 'tutup', versi: 1 })
  assert.equal(kode({ ...tutup, periode: '2026-12', versiKlien: 2 }), '409 version_conflict')
})
