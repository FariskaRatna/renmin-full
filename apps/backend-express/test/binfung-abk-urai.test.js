import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import * as zlib from 'node:zlib'

import { buildXlsx } from '../src/http/xlsx.js'
import { angkaDari, daftarKurang90, periodeDari, subtotal, uraiBukuAbk } from '../src/modules/subbagbinfung/abk-urai.js'
import { bukuAbk, dataAbk } from '../src/modules/subbagbinfung/abk-buku-contoh.js'

const kode = (h, k) => h.galat.some((g) => g.kode === k)
const ingat = (h, k) => h.peringatan.filter((g) => g.kode === k)
const lempar = (fn, status, k) => assert.throws(fn, (e) => e.status === status && e.code === k, `${status} ${k}`)

test('bentuk SI ABK: judul, periode, total, 4 kelompok 12/5/15/14, nomor dalam kelompok, tanpa galat', () => {
  const h = uraiBukuAbk(bukuAbk())
  assert.equal(h.sheet, 'Table 1')
  assert.equal(h.judul, 'SI ABK Presisi - Laporan | Rekap ABK 2026')
  assert.deepEqual(h.periode, { teks: '2026/1 - 2026/11', awal: '2026-01-01', akhir: '2026-11-30', tahun: 2026 })
  assert.deepEqual(
    h.kelompok.map((k) => [k.urut, k.nama, k.jumlah]),
    [
      [1, 'BAG DAN DIT', 12],
      [2, 'SATGASWIL TIPE A', 5],
      [3, 'SATGASWIL TIPE B', 15],
      [4, 'SATGASWIL TIPE C', 14],
    ],
  )
  assert.equal(h.baris.length, 46)
  assert.equal(h.total.kesatuan, 'DENSUS 88 AT POLRI')
  assert.deepEqual(h.galat, [])
  assert.deepEqual(h.peringatan, [])
  assert.equal(h.baris[12].nomor, 1, 'kolom tanpa judul di kanan NO = nomor dalam kelompok')
  assert.equal(h.baris[12].kelompok, 'SATGASWIL TIPE A')
  assert.equal(h.baris[0].teks.jumlahWaktu, '950.25')
})

test('sheet dipilih berdasarkan header (sheet lain di depan dilewati); sheet= memaksa; tanpa header → kolom_wajib_hilang', () => {
  const lain = { name: 'Sheet1', rows: [['catatan bebas']] }
  const buf = bukuAbk({
    sheetLain: [
      lain,
      {
        name: 'Table 2',
        rows: [
          ['NO', 'TANGGAL', 'Jumlah Beban Kerja'],
          [1, 'x', 'DITCEGAH'],
        ],
      },
    ],
  })
  assert.equal(uraiBukuAbk(buf).sheet, 'Table 1')
  lempar(() => uraiBukuAbk(buf, { sheet: 'Sheet1' }), 400, 'kolom_wajib_hilang')
  lempar(() => uraiBukuAbk(buf, { sheet: 'Tidak Ada' }), 400, 'sheet_tidak_ditemukan')
  lempar(() => uraiBukuAbk(buildXlsx([{ name: 'A', rows: [['halo']] }])), 400, 'kolom_wajib_hilang')
  lempar(() => uraiBukuAbk(Buffer.from('bukan zip')), 400, 'bukan_xlsx')
  const ganda = buildXlsx([
    {
      name: 'X',
      rows: [
        [
          'NO',
          'TANGGAL',
          'KESATUAN',
          'KESATUAN',
          'JUMLAH BEBAN KERJA',
          'JUMLAH WAKTU',
          'JUMLAH PENGINPUTAN PERSONIL',
          'DSP',
          'PERSENTASE',
        ],
      ],
    },
  ])
  lempar(() => uraiBukuAbk(ganda), 400, 'kolom_ganda')
})

test('periode: bentuk bulan dan tanggal, berbeda antarbaris, tidak sah, lintas tahun, tahun judul berbeda', () => {
  assert.deepEqual(periodeDari('2025/1/01 - 2025/12/22'), {
    teks: '2025/1/01 - 2025/12/22',
    awal: '2025-01-01',
    akhir: '2025-12-22',
    tahun: 2025,
  })
  assert.equal(periodeDari('2026/13 - 2026/11'), null)
  assert.equal(periodeDari('2026/11 - 2026/1'), null)
  assert.equal(periodeDari('Nov 2026'), null)
  assert.equal(periodeDari('2024/2 - 2024/2').akhir, '2024-02-29')
  const beda = uraiBukuAbk(
    bukuAbk({ ubahBaris: (r, c) => (c.no === 5 ? [r[0], r[1], '2026/1 - 2026/10', ...r.slice(3)] : r) }),
  )
  assert.ok(kode(beda, 'periode_berbeda'))
  assert.ok(kode(uraiBukuAbk(bukuAbk({ periode: 'Januari s.d. November' })), 'periode_tidak_sah'))
  assert.equal(ingat(uraiBukuAbk(bukuAbk({ periode: '2025/12 - 2026/2' })), 'periode_lintas_tahun').length, 1)
  assert.equal(ingat(uraiBukuAbk(bukuAbk({ judul: 'Rekap ABK 2025' })), 'tahun_judul_berbeda').length, 1)
})

test('angka: desimal, eksponen, teks koma, ribuan ambigu, negatif, bukan bulat, kosong, galat Excel', () => {
  assert.deepEqual(angkaDari({ v: '162670.03', num: true }), { nilai: 162670.03, teks: '162670.03' })
  assert.equal(angkaDari({ v: '1.5E-2', num: true }).nilai, 0.015)
  assert.equal(angkaDari({ v: '12,5', num: false }).nilai, 12.5)
  assert.equal(angkaDari({ v: '1.234.567', num: false }).galat, 'angka_ambigu')
  assert.equal(angkaDari({ v: '1.234', num: false }, { bulat: true }).galat, 'angka_ambigu')
  assert.equal(angkaDari({ v: '-3', num: true }).galat, 'angka_negatif')
  assert.equal(angkaDari({ v: '3.5', num: true }, { bulat: true }).galat, 'bukan_bulat')
  assert.equal(angkaDari({ v: '', num: false }).galat, 'sel_kosong')
  assert.equal(angkaDari({ v: '', num: false, galat: true }).galat, 'sel_galat_excel')
  assert.equal(angkaDari({ v: '86,96%', num: false }, { persen: true }).nilai.toFixed(4), '0.8696')
  const rusak = uraiBukuAbk(
    bukuAbk({
      ubahBaris: (r, c) =>
        c.no === 3 ? [...r.slice(0, 6), 'dua puluh', ...r.slice(7)] : c.no === 4 ? [...r.slice(0, 7), 70.5, r[8]] : r,
    }),
  )
  assert.ok(rusak.galat.some((g) => g.kode === 'angka_tidak_sah' && g.kolom === 'jumlahInput' && g.baris === 7))
  assert.ok(rusak.galat.some((g) => g.kode === 'bukan_bulat' && g.kolom === 'dsp'))
})

test('persentase: > 1 sah, meleset > 0,005 peringatan, ≤ 0,005 tidak, kosong dihitung, DSP 0 → null, skala 0–100 galat', () => {
  const lebih = uraiBukuAbk(
    bukuAbk({ ubahBaris: (r, c) => (c.no === 8 ? [r[0], r[1], r[2], r[3], r[4], r[5], 331, 330, 331 / 330] : r) }),
  )
  assert.equal(lebih.baris[7].persentase.toFixed(4), '1.0030')
  const meleset = uraiBukuAbk(
    bukuAbk({
      ubahBaris: (r, c) =>
        c.no === 2 ? [...r.slice(0, 8), r[8] + 0.006] : c.no === 3 ? [...r.slice(0, 8), r[8] + 0.004] : r,
    }),
  )
  assert.deepEqual(
    ingat(meleset, 'persentase_tidak_cocok').map((p) => p.baris),
    [6],
  )
  const kosong = uraiBukuAbk(bukuAbk({ ubahBaris: (r, c) => (c.no === 2 ? [...r.slice(0, 8), null] : r) }))
  assert.equal(ingat(kosong, 'persentase_kosong').length, 1)
  assert.equal(kosong.baris[1].persentase, kosong.baris[1].jumlahInput / kosong.baris[1].dsp)
  const nol = uraiBukuAbk(bukuAbk({ ubahBaris: (r, c) => (c.no === 43 ? [...r.slice(0, 6), 0, 0, null] : r) }))
  assert.deepEqual(nol.galat, [])
  assert.equal(nol.baris[42].persentase, null)
  assert.equal(ingat(nol, 'dsp_nol').length, 1)
  const skala = uraiBukuAbk(bukuAbk({ ubahBaris: (r) => [...r.slice(0, 8), r[8] * 100], total: null }))
  assert.ok(kode(skala, 'skala_persentase'))
})

test('total: tidak ada / ganda → galat; tidak cocok dengan jumlah baris → peringatan per kolom', () => {
  const tanpa = bukuAbk({ ubahBaris: null })
  const h = uraiBukuAbk(tanpa)
  assert.ok(!kode(h, 'total_tidak_ada'))
  const ganda = uraiBukuAbk(
    bukuAbk({ ubahBaris: (r, c) => (c.no === 10 ? [r[0], r[1], r[2], 'Densus 88', ...r.slice(4)] : r) }),
  )
  assert.ok(kode(ganda, 'total_ganda'))
  const meleset = uraiBukuAbk(bukuAbk({ total: [1, 2, 3, 4, 0.75] }))
  assert.deepEqual(
    ingat(meleset, 'total_tidak_cocok')
      .map((p) => p.kolom)
      .sort(),
    ['bebanKerja', 'dsp', 'jumlahInput', 'jumlahWaktu', 'persentase'],
  )
  const tanpaTotal = buildXlsx([
    {
      name: 'T',
      rows: [
        [
          'NO',
          null,
          'TANGGAL',
          'KESATUAN',
          'JUMLAH BEBAN KERJA',
          'JUMLAH WAKTU',
          'JUMLAH PENGINPUTAN PERSONIL',
          'DSP',
          'PERSENTASE',
        ],
        [1, 1, '2026/1 - 2026/11', 'BAGOPS', 1, 1, 9, 10, 0.9],
      ],
    },
  ])
  const t = uraiBukuAbk(tanpaTotal)
  assert.ok(kode(t, 'total_tidak_ada'))
  assert.equal(ingat(t, 'tanpa_kelompok').length, 1, 'baris sebelum kelompok pertama')
})

test('kesatuan ganda (huruf/spasi beda), teks berawalan =, kelompok kosong di kaki dibuang, terlalu banyak → 413', () => {
  const ganda = uraiBukuAbk(
    bukuAbk({ ubahBaris: (r, c) => (c.no === 20 ? [r[0], r[1], r[2], ' si  provos ', ...r.slice(4)] : r) }),
  )
  assert.ok(ganda.galat.some((g) => g.kode === 'kesatuan_ganda' && g.barisPertama === 5))
  const rumus = uraiBukuAbk(
    bukuAbk({
      ubahBaris: (r, c) => (c.no === 2 ? [r[0], r[1], r[2], '=HYPERLINK("http://x","URKEU")', ...r.slice(4)] : r),
    }),
  )
  assert.ok(kode(rumus, 'teks_tidak_sah'))
  const kaki = bukuAbk({ kelompok: [...dataAbk(), { nama: 'Catatan: data sementara', baris: [] }] })
  const hk = uraiBukuAbk(kaki)
  assert.equal(hk.kelompok.length, 4)
  assert.equal(ingat(hk, 'kelompok_kosong').length, 1)
  const banyak = [{ nama: 'BESAR', baris: Array.from({ length: 301 }, (_, i) => [`KESATUAN ${i}`, 1, 1, 1, 1, 1]) }]
  lempar(() => uraiBukuAbk(bukuAbk({ kelompok: banyak })), 413, 'terlalu_banyak')
})

test('deterministik, subtotal, dan daftar < 90% (ketat, DSP 0 dikecualikan, terendah dulu lalu nama)', () => {
  const a = uraiBukuAbk(bukuAbk())
  const b = uraiBukuAbk(bukuAbk())
  const sidik = (h) => createHash('sha256').update(JSON.stringify(h)).digest('hex')
  assert.equal(sidik(a), sidik(b))
  const s = subtotal([
    { bebanKerja: 1.5, jumlahWaktu: 2.25, jumlahInput: 9, dsp: 10 },
    { bebanKerja: 2, jumlahWaktu: 1, jumlahInput: 0, dsp: 0 },
  ])
  assert.deepEqual(s, { bebanKerja: 3.5, jumlahWaktu: 3.25, jumlahInput: 9, dsp: 10, persentase: 0.9 })
  assert.equal(subtotal([{ bebanKerja: 0, jumlahWaktu: 0, jumlahInput: 0, dsp: 0 }]).persentase, null)
  const d = daftarKurang90([
    { kesatuan: 'B', kelompok: 'K', persentase: 0.8, jumlahInput: 8, dsp: 10 },
    { kesatuan: 'A', kelompok: 'K', persentase: 0.8, jumlahInput: 8, dsp: 10 },
    { kesatuan: 'C', kelompok: 'K', persentase: 0.9, jumlahInput: 9, dsp: 10 },
    { kesatuan: 'D', kelompok: 'K', persentase: null, jumlahInput: 0, dsp: 0 },
    { kesatuan: 'E', kelompok: 'K', persentase: 0.5, jumlahInput: 5, dsp: 10 },
  ])
  assert.deepEqual(
    d.map((x) => x.kesatuan),
    ['E', 'A', 'B'],
  )
  assert.equal(daftarKurang90(a.baris).length, a.baris.filter((x) => x.persentase < 0.9).length)
})

test('review W1/D1: nama sheet tidak sah → 400 sheet_tidak_sah; sheet bertarget sama dicoba sekali (tanpa membaca ulang)', () => {
  const { crc32 } = zlib
  const zip = (files) => {
    const lokal = []
    const pusat = []
    let off = 0
    for (const { name, text } of files) {
      const data = Buffer.from(text, 'utf8')
      const nm = Buffer.from(name)
      const crc = crc32(data)
      const h = Buffer.alloc(30)
      h.writeUInt32LE(0x04034b50, 0)
      h.writeUInt16LE(20, 4)
      h.writeUInt32LE(crc, 14)
      h.writeUInt32LE(data.length, 18)
      h.writeUInt32LE(data.length, 22)
      h.writeUInt16LE(nm.length, 26)
      lokal.push(h, nm, data)
      const c = Buffer.alloc(46)
      c.writeUInt32LE(0x02014b50, 0)
      c.writeUInt16LE(20, 4)
      c.writeUInt16LE(20, 6)
      c.writeUInt32LE(crc, 16)
      c.writeUInt32LE(data.length, 20)
      c.writeUInt32LE(data.length, 24)
      c.writeUInt16LE(nm.length, 28)
      c.writeUInt32LE(off, 42)
      pusat.push(c, nm)
      off += 30 + nm.length + data.length
    }
    const cd = Buffer.concat(pusat)
    const e = Buffer.alloc(22)
    e.writeUInt32LE(0x06054b50, 0)
    e.writeUInt16LE(files.length, 8)
    e.writeUInt16LE(files.length, 10)
    e.writeUInt32LE(cd.length, 12)
    e.writeUInt32LE(off, 16)
    return Buffer.concat([...lokal, cd, e])
  }
  const buku = (nama) =>
    zip([
      {
        name: 'xl/workbook.xml',
        text: `<workbook><sheets>${nama.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId1"/>`).join('')}</sheets></workbook>`,
      },
      {
        name: 'xl/_rels/workbook.xml.rels',
        text: '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
      },
      {
        name: 'xl/worksheets/sheet1.xml',
        text: '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>halo</t></is></c></row></sheetData></worksheet>',
      },
    ])
  lempar(() => uraiBukuAbk(buku(['&#1;Table'])), 400, 'sheet_tidak_sah')
  lempar(() => uraiBukuAbk(buku(['X'.repeat(32)])), 400, 'sheet_tidak_sah')
  lempar(() => uraiBukuAbk(buku(['   '])), 400, 'sheet_tidak_sah')
  lempar(() => uraiBukuAbk(buku([])), 400, 'sheet_tidak_sah')
  // Sepuluh sheet ke target yang sama: dicoba sekali, hasilnya tetap kolom_wajib_hilang (bukan 10× pembacaan).
  lempar(() => uraiBukuAbk(buku(Array.from({ length: 10 }, (_, i) => `S${i}`))), 400, 'kolom_wajib_hilang')
})
