import { kunciNama } from './absen-urai.js'
import { HttpError } from './umum.js'

/** Versi rumus; disimpan di arsip (K9, R18). Naikkan bila hasil rekap berubah untuk masukan yang sama. */
export const RUMUS_VERSI = 1

export const KELOMPOK = Object.freeze(['Bag/Dit', 'Satgaswil', 'Luar Struktur'])
export const JENIS_REKAP = Object.freeze(['perbagian', 'perpangkat', 'detail', 'jabatan', 'polwan'])

const batasKata = (kunci, kata) => new RegExp(`(^|[^\\p{L}\\p{N}])${kata}([^\\p{L}\\p{N}]|$)`, 'u').test(kunci)

/** R1/K3: kelompok bawaan dari nama bagian. */
export function kelompokBawaan(nama) {
  const k = kunciNama(nama)
  if (k === 'luar struktur') return 'Luar Struktur'
  if (/^satgaswil([^\p{L}\p{N}]|$)/u.test(k)) return 'Satgaswil'
  return 'Bag/Dit'
}
export const kelompokEfektif = (b) => b.kelompok ?? kelompokBawaan(b.nama)

export const PANGKAT_POLRI = Object.freeze(
  [
    ['IRJEN', 'IRJEN POL', 'PATI'],
    ['BRIGJEN', 'BRIGJEN POL', 'PATI'],
    ['KOMBES', 'KOMBES POL', 'PAMEN'],
    ['AKBP', 'AKBP', 'PAMEN'],
    ['KOMPOL', 'KOMPOL', 'PAMEN'],
    ['AKP', 'AKP', 'PAMA'],
    ['IPTU', 'IPTU', 'PAMA'],
    ['IPDA', 'IPDA', 'PAMA'],
    ['AIPTU', 'AIPTU', 'BINTARA'],
    ['AIPDA', 'AIPDA', 'BINTARA'],
    ['BRIPKA', 'BRIPKA', 'BINTARA'],
    ['BRIGPOL', 'BRIGPOL', 'BINTARA'],
    ['BRIPTU', 'BRIPTU', 'BINTARA'],
    ['BRIPDA', 'BRIPDA', 'BINTARA'],
    ['ABRIP', 'ABRIPPOL', 'TAMTAMA'],
    ['ABRIPTU', 'ABRIPTU', 'TAMTAMA'],
    ['ABRIPDA', 'ABRIPDA', 'TAMTAMA'],
    ['BHARAKA', 'BHARAKA', 'TAMTAMA'],
    ['BHARATU', 'BHARATU', 'TAMTAMA'],
    ['BHARADA', 'BHARADA', 'TAMTAMA'],
  ].map((x) => Object.freeze(x)),
)
export const SUBTOTAL_POLRI = Object.freeze(['PATI', 'PAMEN', 'PAMA', 'BINTARA', 'TAMTAMA'])

/** Golongan PNS urut Excel (tertinggi dulu): [kode GOLONGAN_PNS, label Excel, kelompok]. IV/e tidak ada di Excel → "Lain" (R8). */
export const PNS_KOLOM = Object.freeze(
  [
    ['IV/d', 'PEMBINA UTAMA MADYA / IV D', 'PNS_IV'],
    ['IV/c', 'PEMBINA UTAMA MUDA / IV C', 'PNS_IV'],
    ['IV/b', 'PEMBINA TK I / IV B', 'PNS_IV'],
    ['IV/a', 'PEMBINA / IV A', 'PNS_IV'],
    ['III/d', 'PENATA TK I / III D', 'PNS_III'],
    ['III/c', 'PENATA / III C', 'PNS_III'],
    ['III/b', 'PENDA TK I / III B', 'PNS_III'],
    ['III/a', 'PENDA / III A', 'PNS_III'],
    ['II/d', 'PENGATUR TK I / II D', 'PNS_II'],
    ['II/c', 'PENGATUR / II C', 'PNS_II'],
    ['II/b', 'PENGDA TK I / II B', 'PNS_II'],
    ['II/a', 'PENGDA / II A', 'PNS_II'],
    ['I/d', 'JURU TK I / I D', 'PNS_I'],
    ['I/c', 'JURU / I C', 'PNS_I'],
    ['I/b', 'JURU MUDA TK I / I B', 'PNS_I'],
    ['I/a', 'JURU MUDA / I A', 'PNS_I'],
  ].map((x) => Object.freeze(x)),
)
export const SUBTOTAL_PNS = Object.freeze(['PNS_IV', 'PNS_III', 'PNS_II', 'PNS_I'])
const LABEL_SUBTOTAL = {
  PATI: 'PATI',
  PAMEN: 'PAMEN',
  PAMA: 'PAMA',
  BINTARA: 'BINTARA',
  TAMTAMA: 'TAMTAMA',
  PNS_IV: 'PNS GOL IV',
  PNS_III: 'PNS GOL III',
  PNS_II: 'PNS GOL II',
  PNS_I: 'PNS GOL I',
}

/** K1: 13 golongan DSP resmi (urutan = kolom `urutan` migrasi 103; diuji sama persis). */
export const GOLONGAN_DSP = Object.freeze(
  [
    ['IRJEN', 'IRJEN POL', ['IRJEN']],
    ['BRIGJEN', 'BRIGJEN POL', ['BRIGJEN']],
    ['KOMBES', 'KOMBES POL', ['KOMBES']],
    ['AKBP', 'AKBP', ['AKBP']],
    ['KOMPOL', 'KOMPOL', ['KOMPOL']],
    ['AKP', 'AKP', ['AKP']],
    ['IPTU_IPDA', 'IPTU / IPDA', ['IPTU', 'IPDA']],
    ['BINTARA', 'BINTARA', PANGKAT_POLRI.filter((p) => p[2] === 'BINTARA').map((p) => p[0])],
    ['TAMTAMA', 'TAMTAMA', PANGKAT_POLRI.filter((p) => p[2] === 'TAMTAMA').map((p) => p[0])],
    ...SUBTOTAL_PNS.map((g) => [g, LABEL_SUBTOTAL[g], PNS_KOLOM.filter((p) => p[2] === g).map((p) => p[0])]),
  ].map((x) => Object.freeze(x)),
)

/** R9: kode nivelering REKAP JABATAN dan grup judulnya (dibaca dari baris 4–5 sheet REKAP JABATAN). */
export const NIVELERING_REKAP = Object.freeze([
  'IB',
  'IIA',
  'IIB1',
  'IIB2',
  'IIB3',
  'IIIA1',
  'IIIA2',
  'IIIB1',
  'IIIB2',
  'IVA',
  'IVB',
])
export const GRUP_NIVELERING = Object.freeze([
  { label: 'JENDERAL', nivelering: ['IB', 'IIA'] },
  { label: 'KOMBES POL', nivelering: ['IIB1', 'IIB2', 'IIB3'] },
  { label: 'AKBP MANTAP', nivelering: ['IIIA1'] },
  { label: 'AKBP PROMOSI', nivelering: ['IIIA2'] },
  { label: 'KOMPOL', nivelering: ['IIIB1', 'IIIB2'] },
  { label: 'AKP', nivelering: ['IVA'] },
  { label: 'IPDA/IPTU', nivelering: ['IVB'] },
])
export const PINJAM_MULAI = 'IIIA1'
export const normNivelering = (s) =>
  String(s ?? '')
    .toUpperCase()
    .replace(/[\s.\-]/g, '')

/** K2: jabatan slot memuat kata `penugasan` (tanpa peka huruf, batas kata). */
export const adaPenugasan = (jabatan) => batasKata(kunciNama(jabatan), 'penugasan')

/** K2/R2: kunci tujuan penugasan → bagianId; kunci milik dua bagian masuk `ganda` dan tidak pernah dipetakan. */
export function petaTujuan(bagian) {
  const milik = new Map()
  for (const b of bagian) {
    for (const k of new Set([b.nama, b.namaSingkat, ...(b.alias ?? [])].map(kunciNama).filter(Boolean))) {
      if (!milik.has(k)) milik.set(k, new Set())
      milik.get(k).add(b.id)
    }
  }
  const peta = new Map()
  const ganda = new Set()
  for (const [k, ids] of milik) {
    if (ids.size === 1) peta.set(k, [...ids][0])
    else ganda.add(k)
  }
  const kunci = [...peta.keys(), ...ganda].sort((a, b) => b.length - a.length)
  return { peta, ganda, kunci }
}

const POLA_TUJUAN = /(^|[^\p{L}\p{N}])penugasan\s+(pd|pada)\.?\s+/u

/** K2: tujuan "PENUGASAN PD/PADA <x>" → {bagianId} | {tanpaTujuan:true} | {ganda:true}. Cocok terpanjang + batas kata. */
export function tujuanPenugasan(jabatan, { peta, ganda, kunci }) {
  const k = kunciNama(jabatan)
  const m = POLA_TUJUAN.exec(k)
  if (!m) return { tanpaTujuan: true }
  const sisa = k.slice(m.index + m[0].length)
  for (const c of kunci) {
    if (!sisa.startsWith(c)) continue
    const sesudah = sisa.slice(c.length)
    if (sesudah !== '' && /^[\p{L}\p{N}]/u.test(sesudah)) continue
    return ganda.has(c) ? { ganda: true } : { bagianId: peta.get(c) }
  }
  return { tanpaTujuan: true }
}

const KOLOM_KELOMPOK = { 'Bag/Dit': 'bagDit', Satgaswil: 'satgaswil', 'Luar Struktur': 'luarStruktur' }
const kolomKosong = () => ({ bagDit: 0, satgaswil: 0, luarStruktur: 0, tanpaFormasi: 0, ril: 0 })
const tambahKolom = (a, b) => {
  for (const k of Object.keys(a)) a[k] += b[k]
  return a
}
const persen = (ril, dsp) => (dsp ? Math.round((ril / dsp) * 1000) / 10 : null)
const POLRI_IDX = new Map(PANGKAT_POLRI.map((p, i) => [p[0], i]))
const PNS_IDX = new Map(PNS_KOLOM.map((p, i) => [p[0], i]))

/** Golongan baris berpersonel: {jenis:'polri'|'pns'|'lainPolri'|'lainPns'|'tanpa', kode}. kel: 2 Polri dikenal, 1 PNS dikenal, 0 lain. */
function golonganOrang(r) {
  if (r.kel === 2) return POLRI_IDX.has(r.pangkat) ? { jenis: 'polri', kode: r.pangkat } : { jenis: 'lainPolri' }
  if (r.kel === 1) return PNS_IDX.has(r.pangkat) ? { jenis: 'pns', kode: r.pangkat } : { jenis: 'lainPns' }
  return { jenis: 'tanpa' }
}

export function hitungRekap(baris, { bagian, dspGolongan = {} }) {
  const bag = bagian.map((b) => ({ ...b, kel: kelompokEfektif(b) }))
  const perId = new Map(bag.map((b) => [b.id, b]))
  const orang = baris.filter((r) => r.p_id)
  const tujuan = petaTujuan(bagian)
  const kolomBaris = (r) =>
    r.grup === 2 || !perId.has(r.b_id) ? 'tanpaFormasi' : KOLOM_KELOMPOK[perId.get(r.b_id).kel]

  const pb = new Map(bag.map((b) => [b.id, { jumlah: 0, pinjamDalam: 0, pinjamLuar: 0, slotFormasi: 0, lowong: 0 }]))
  let tanpaFormasiJumlah = 0
  const tanpaTujuan = new Map()
  const tujuanGanda = new Map()
  const catat = (m, r) => {
    const k = `${r.b_id}\u0000${r.jabatan}`
    m.set(k, { bagianId: r.b_id, jabatan: r.jabatan, jumlah: (m.get(k)?.jumlah ?? 0) + 1 })
  }
  for (const r of baris) {
    const x = pb.get(r.b_id)
    if (!x) {
      if (r.p_id) tanpaFormasiJumlah++
      continue
    }
    if (r.p_id) x.jumlah++
    if (r.grup === 0 && (r.keadaan === 'terisi' || r.keadaan === 'lowong')) x.slotFormasi++
    if (r.keadaan === 'lowong') x.lowong++
    if (r.grup === 0 && (r.keadaan === 'terisi' || r.keadaan === 'lebih') && adaPenugasan(r.jabatan)) {
      x.pinjamDalam++
      const t = tujuanPenugasan(r.jabatan, tujuan)
      if (t.bagianId) {
        if (t.bagianId !== r.b_id) pb.get(t.bagianId).pinjamLuar++
      } else if (t.ganda) catat(tujuanGanda, r)
      else catat(tanpaTujuan, r)
    }
  }
  const pbItems = bag.map((b) => {
    const x = pb.get(b.id)
    const base = { bagianId: b.id, nama: b.nama, namaSingkat: b.namaSingkat ?? '', kelompok: b.kel, jumlah: x.jumlah }
    if (b.kel === 'Luar Struktur')
      return {
        ...base,
        dspResmi: null,
        selisih: null,
        pinjamDalam: null,
        pinjamLuar: null,
        ril: null,
        slotFormasi: null,
        lowong: null,
      }
    const dsp = b.dspResmi ?? null
    return {
      ...base,
      dspResmi: dsp,
      selisih: dsp === null ? null : x.jumlah - dsp,
      pinjamDalam: x.pinjamDalam,
      pinjamLuar: x.pinjamLuar,
      ril: x.jumlah - x.pinjamDalam,
      slotFormasi: x.slotFormasi,
      lowong: x.lowong,
    }
  })
  const strukt = pbItems.filter((i) => i.kelompok !== 'Luar Struktur')
  const jumlahSemua = orang.length
  const dspIsi = strukt.filter((i) => i.dspResmi !== null)
  const dspTotal = dspIsi.length ? dspIsi.reduce((n, i) => n + i.dspResmi, 0) : null
  const sum = (k) => strukt.reduce((n, i) => n + i[k], 0)
  const daftar = (m) =>
    [...m.values()].sort((a, b) => b.jumlah - a.jumlah || a.jabatan.localeCompare(b.jabatan)).slice(0, 200)
  const perbagian = {
    items: pbItems,
    tanpaFormasi: { jumlah: tanpaFormasiJumlah },
    total: {
      jumlah: jumlahSemua,
      dspResmi: dspTotal,
      dspKosong: strukt.length - dspIsi.length,
      selisih: dspTotal === null ? null : jumlahSemua - dspTotal,
      pinjamDalam: sum('pinjamDalam'),
      pinjamLuar: sum('pinjamLuar'),
      ril: sum('ril'),
      slotFormasi: sum('slotFormasi'),
      lowong: sum('lowong'),
    },
    penugasan: { tanpaTujuan: daftar(tanpaTujuan), tujuanGanda: daftar(tujuanGanda) },
  }

  const polri = PANGKAT_POLRI.map(() => kolomKosong())
  const pns = PNS_KOLOM.map(() => kolomKosong())
  const lain = { polri: kolomKosong(), pns: kolomKosong(), tanpaPangkat: kolomKosong() }
  for (const r of orang) {
    const g = golonganOrang(r)
    const kol = kolomBaris(r)
    const t =
      g.jenis === 'polri'
        ? polri[POLRI_IDX.get(g.kode)]
        : g.jenis === 'pns'
          ? pns[PNS_IDX.get(g.kode)]
          : g.jenis === 'lainPolri'
            ? lain.polri
            : g.jenis === 'lainPns'
              ? lain.pns
              : lain.tanpaPangkat
    t[kol]++
    t.ril++
  }
  const sub = (daftarP, isi, kode) =>
    daftarP.reduce((a, p, i) => (p[2] === kode ? tambahKolom(a, isi[i]) : a), kolomKosong())
  const rilPangkat = (kode) =>
    POLRI_IDX.has(kode) ? polri[POLRI_IDX.get(kode)].ril : PNS_IDX.has(kode) ? pns[PNS_IDX.get(kode)].ril : 0
  const golongan = GOLONGAN_DSP.map(([kode, label, pangkat]) => {
    const ril = pangkat.reduce((n, p) => n + rilPangkat(p), 0)
    const dsp = dspGolongan[kode] ?? null
    return {
      kode,
      label,
      pangkat: [...pangkat],
      dsp,
      ril,
      selisih: dsp === null ? null : ril - dsp,
      persen: dsp === null ? null : persen(ril, dsp),
    }
  })
  const jumlahPolri = tambahKolom(
    polri.reduce((a, x) => tambahKolom(a, x), kolomKosong()),
    lain.polri,
  )
  const jumlahPns = tambahKolom(
    pns.reduce((a, x) => tambahKolom(a, x), kolomKosong()),
    lain.pns,
  )
  const totalKol = tambahKolom(tambahKolom({ ...jumlahPolri }, jumlahPns), lain.tanpaPangkat)
  const dspGolIsi = golongan.filter((g) => g.dsp !== null)
  const dspGolTotal = dspGolIsi.length ? dspGolIsi.reduce((n, g) => n + g.dsp, 0) : null
  const perpangkat = {
    baris: PANGKAT_POLRI.map(([kode, label, g], i) => ({ kode, label, golongan: g, ...polri[i] })),
    subtotal: SUBTOTAL_POLRI.map((k) => ({ kode: k, label: LABEL_SUBTOTAL[k], ...sub(PANGKAT_POLRI, polri, k) })),
    pnsBaris: PNS_KOLOM.map(([kode, label, g], i) => ({ kode, label, golongan: g, ...pns[i] })),
    pns: SUBTOTAL_PNS.map((k) => ({ kode: k, label: LABEL_SUBTOTAL[k], ...sub(PNS_KOLOM, pns, k) })),
    golongan,
    jumlahPolri,
    jumlahPns,
    lain,
    total: {
      ...totalKol,
      dsp: dspGolTotal,
      dspKosong: golongan.length - dspGolIsi.length,
      selisih: dspGolTotal === null ? null : totalKol.ril - dspGolTotal,
      persen: dspGolTotal === null ? null : persen(totalKol.ril, dspGolTotal),
    },
  }

  const kolomDetail = [...PANGKAT_POLRI]
    .reverse()
    .map(([kode, label, g]) => ({ kode, label, kelompok: g }))
    .concat([...PNS_KOLOM].reverse().map(([kode, label, g]) => ({ kode, label, kelompok: g })))
  const kosongDetail = () => ({
    n: Object.fromEntries(kolomDetail.map((k) => [k.kode, 0])),
    lainPolri: 0,
    lainPns: 0,
    tanpaPangkat: 0,
  })
  const det = new Map(bag.map((b) => [b.id, kosongDetail()]))
  const detTanpa = kosongDetail()
  for (const r of orang) {
    const t = det.get(r.b_id) ?? detTanpa
    const g = golonganOrang(r)
    if (g.jenis === 'polri' || g.jenis === 'pns') t.n[g.kode]++
    else if (g.jenis === 'lainPolri') t.lainPolri++
    else if (g.jenis === 'lainPns') t.lainPns++
    else t.tanpaPangkat++
  }
  const selesaiDetail = (x) => {
    const subtotal = Object.fromEntries(
      [...SUBTOTAL_POLRI, ...SUBTOTAL_PNS].map((s) => [
        s,
        kolomDetail.filter((k) => k.kelompok === s).reduce((n, k) => n + x.n[k.kode], 0),
      ]),
    )
    const pol = SUBTOTAL_POLRI.reduce((n, s) => n + subtotal[s], 0) + x.lainPolri
    const pn = SUBTOTAL_PNS.reduce((n, s) => n + subtotal[s], 0) + x.lainPns
    return {
      n: x.n,
      subtotal,
      polri: pol,
      pns: pn,
      lainPolri: x.lainPolri,
      lainPns: x.lainPns,
      tanpaPangkat: x.tanpaPangkat,
      total: pol + pn + x.tanpaPangkat,
    }
  }
  const detItems = bag.map((b) => ({ bagianId: b.id, nama: b.nama, kelompok: b.kel, ...selesaiDetail(det.get(b.id)) }))
  const detAll = kosongDetail()
  for (const x of [...det.values(), detTanpa]) {
    for (const k of Object.keys(detAll.n)) detAll.n[k] += x.n[k]
    detAll.lainPolri += x.lainPolri
    detAll.lainPns += x.lainPns
    detAll.tanpaPangkat += x.tanpaPangkat
  }
  const detail = {
    kolom: kolomDetail,
    items: detItems,
    tanpaFormasi: selesaiDetail(detTanpa),
    total: selesaiDetail(detAll),
  }

  const kosongJab = () => ({
    n: Object.fromEntries(NIVELERING_REKAP.map((k) => [k, { tersedia: 0, sisa: 0, pinjam: 0 }])),
    lain: { tersedia: 0, sisa: 0 },
  })
  const jab = new Map(bag.map((b) => [b.id, kosongJab()]))
  for (const r of baris) {
    const t = jab.get(r.b_id)
    if (!t || r.grup !== 0 || (r.keadaan !== 'terisi' && r.keadaan !== 'lowong')) continue
    const nv = normNivelering(r.nivelering)
    if (nv === '') continue
    const c = t.n[nv] ?? t.lain
    c.tersedia++
    if (r.keadaan === 'lowong') c.sisa++
    else if (c !== t.lain && adaPenugasan(r.jabatan)) c.pinjam++
  }
  const totalJab = (x) =>
    NIVELERING_REKAP.reduce((a, k) => ({ tersedia: a.tersedia + x.n[k].tersedia, sisa: a.sisa + x.n[k].sisa }), {
      tersedia: 0,
      sisa: 0,
    })
  const jabSemua = bag.map((b) => ({ bagianId: b.id, nama: b.nama, ...jab.get(b.id), total: totalJab(jab.get(b.id)) }))
  // T5: bagian tanpa satu pun nivelering yang dikenali tidak tampil; total tetap menghitung semua bagian (termasuk "lain").
  const jabItems = jabSemua.filter((i) => i.total.tersedia > 0)
  const jabAll = kosongJab()
  for (const i of jabSemua) {
    for (const k of NIVELERING_REKAP) for (const f of ['tersedia', 'sisa', 'pinjam']) jabAll.n[k][f] += i.n[k][f]
    jabAll.lain.tersedia += i.lain.tersedia
    jabAll.lain.sisa += i.lain.sisa
  }
  const jabatan = {
    nivelering: [...NIVELERING_REKAP],
    grup: GRUP_NIVELERING.map((g) => ({ ...g, nivelering: [...g.nivelering] })),
    pinjamMulai: PINJAM_MULAI,
    items: jabItems,
    total: { ...jabAll, total: totalJab(jabAll) },
  }

  const wanita = orang.filter((r) => r.tanda === 'Polwan' || r.tanda === 'PNS Wanita')
  const kolPangkat = () => ({ bagDit: 0, satgaswil: 0, luarStruktur: 0, tanpaFormasi: 0, jumlah: 0 })
  const pwPangkat = new Map([...PANGKAT_POLRI, ...PNS_KOLOM].map((p) => [p[0], kolPangkat()]))
  const pwLain = kolPangkat()
  const pwBagian = new Map(bag.map((b) => [b.id, { polwan: 0, pnsWanita: 0 }]))
  const pwTanpa = { polwan: 0, pnsWanita: 0 }
  for (const r of wanita) {
    const g = golonganOrang(r)
    const t = (g.kode && pwPangkat.get(g.kode)) || pwLain
    t[kolomBaris(r)]++
    t.jumlah++
    const bb = pwBagian.get(r.b_id) ?? pwTanpa
    if (r.tanda === 'Polwan') bb.polwan++
    else bb.pnsWanita++
  }
  const pwItem = (id, nama, kel, x) => ({
    bagianId: id,
    nama,
    kelompok: kel,
    polwan: x.polwan,
    pnsWanita: x.pnsWanita,
    jumlah: x.polwan + x.pnsWanita,
  })
  const pwItems = bag.map((b) => pwItem(b.id, b.nama, b.kel, pwBagian.get(b.id)))
  if (pwTanpa.polwan + pwTanpa.pnsWanita > 0) pwItems.push(pwItem(null, 'Tanpa formasi', null, pwTanpa))
  const polwan = {
    pangkat: [...PANGKAT_POLRI, ...PNS_KOLOM].map(([kode, label, g]) => ({
      kode,
      label,
      golongan: g,
      ...pwPangkat.get(kode),
    })),
    lain: pwLain,
    items: pwItems,
    total: {
      polwan: wanita.filter((r) => r.tanda === 'Polwan').length,
      pnsWanita: wanita.filter((r) => r.tanda !== 'Polwan').length,
      jumlah: wanita.length,
    },
  }

  return { perbagian, perpangkat, detail, jabatan, polwan }
}

const sel = (v) => (v === null || v === undefined ? '-' : v)
const tebal = (v) => ({ v: v === null || v === undefined ? '-' : v, bold: true })
const judul = (xs) => xs.map(tebal)

/** Lima sheet `buildXlsx` (R20: DSP golongan di baris pertama tiap golongan, sel tidak digabung; null → '-'). */
export function lembarRekap(rekap, { periodeLabel = '' } = {}) {
  const ket = periodeLabel ? ` ${periodeLabel}` : ''
  const pb = rekap.perbagian
  const s1 = [
    [tebal(`REKAP PERBAGIAN${ket}`)],
    judul([
      'NO',
      'BAGIAN',
      'JUMLAH',
      'DSP',
      '+/-',
      'PERS SUBSATKER LAIN PINJAM JABATAN DIDALAM',
      'PERS PINJAM JABATAN DI SUBSATKER LAIN',
      'RIL',
      'SLOT FORMASI',
      'LOWONG',
    ]),
    ...pb.items.map((i, n) => [
      n + 1,
      i.nama,
      i.jumlah,
      sel(i.dspResmi),
      sel(i.selisih),
      sel(i.pinjamDalam),
      sel(i.pinjamLuar),
      sel(i.ril),
      sel(i.slotFormasi),
      sel(i.lowong),
    ]),
  ]
  if (pb.tanpaFormasi.jumlah) s1.push(['', 'TANPA FORMASI', pb.tanpaFormasi.jumlah, '-', '-', '-', '-', '-', '-', '-'])
  s1.push(
    judul([
      'JUMLAH',
      '',
      pb.total.jumlah,
      pb.total.dspResmi,
      pb.total.selisih,
      pb.total.pinjamDalam,
      pb.total.pinjamLuar,
      pb.total.ril,
      pb.total.slotFormasi,
      pb.total.lowong,
    ]),
  )

  const pp = rekap.perpangkat
  const dspGol = new Map()
  for (const g of pp.golongan) dspGol.set(g.pangkat[0], g)
  const kolRow = (label, x, bold = false) => {
    const g = dspGol.get(x.kode)
    const isi = [
      label,
      x.bagDit,
      x.satgaswil,
      x.luarStruktur,
      x.tanpaFormasi,
      x.ril,
      sel(g?.dsp ?? (g ? null : '')),
      sel(g ? g.selisih : ''),
      sel(g ? g.persen : ''),
    ]
    return bold ? isi.map(tebal) : isi
  }
  const s2 = [
    [tebal(`REKAP PERSONEL PERPANGKAT${ket}`)],
    judul(['PANGKAT', 'BAG / DIT', 'SATGASWIL', 'LUAR STRUKTUR', 'TANPA FORMASI', 'JUMLAH RIL', 'DSP', '+/-', '%']),
  ]
  for (const s of pp.subtotal) {
    s2.push([tebal(s.label)])
    for (const b of pp.baris.filter((x) => x.golongan === s.kode)) s2.push(kolRow(b.label, b))
    s2.push([tebal('JUMLAH'), ...[s.bagDit, s.satgaswil, s.luarStruktur, s.tanpaFormasi, s.ril].map(tebal)])
  }
  if (pp.lain.polri.ril)
    s2.push([
      'LAIN (POLRI)',
      pp.lain.polri.bagDit,
      pp.lain.polri.satgaswil,
      pp.lain.polri.luarStruktur,
      pp.lain.polri.tanpaFormasi,
      pp.lain.polri.ril,
    ])
  s2.push(
    judul([
      'JUMLAH POLRI',
      pp.jumlahPolri.bagDit,
      pp.jumlahPolri.satgaswil,
      pp.jumlahPolri.luarStruktur,
      pp.jumlahPolri.tanpaFormasi,
      pp.jumlahPolri.ril,
    ]),
  )
  for (const s of pp.pns) {
    s2.push([tebal(s.label)])
    for (const b of pp.pnsBaris.filter((x) => x.golongan === s.kode)) s2.push(kolRow(b.label, b))
    s2.push([tebal('JUMLAH'), ...[s.bagDit, s.satgaswil, s.luarStruktur, s.tanpaFormasi, s.ril].map(tebal)])
  }
  if (pp.lain.pns.ril)
    s2.push([
      'LAIN (PNS)',
      pp.lain.pns.bagDit,
      pp.lain.pns.satgaswil,
      pp.lain.pns.luarStruktur,
      pp.lain.pns.tanpaFormasi,
      pp.lain.pns.ril,
    ])
  s2.push(
    judul([
      'JUMLAH PNS',
      pp.jumlahPns.bagDit,
      pp.jumlahPns.satgaswil,
      pp.jumlahPns.luarStruktur,
      pp.jumlahPns.tanpaFormasi,
      pp.jumlahPns.ril,
    ]),
  )
  if (pp.lain.tanpaPangkat.ril)
    s2.push([
      'TANPA PANGKAT',
      pp.lain.tanpaPangkat.bagDit,
      pp.lain.tanpaPangkat.satgaswil,
      pp.lain.tanpaPangkat.luarStruktur,
      pp.lain.tanpaPangkat.tanpaFormasi,
      pp.lain.tanpaPangkat.ril,
    ])
  s2.push(
    judul([
      'TOTAL',
      pp.total.bagDit,
      pp.total.satgaswil,
      pp.total.luarStruktur,
      pp.total.tanpaFormasi,
      pp.total.ril,
      pp.total.dsp,
      pp.total.selisih,
      pp.total.persen,
    ]),
  )
  s2.push(
    [],
    judul(['GOLONGAN DSP', 'DSP', 'JUMLAH RIL', '+/-', '%']),
    ...pp.golongan.map((g) => [g.label, sel(g.dsp), g.ril, sel(g.selisih), sel(g.persen)]),
  )

  const dt = rekap.detail
  const detRow = (nama, x, bold = false) => {
    const isi = [
      nama,
      ...dt.kolom.map((k) => x.n[k.kode]),
      x.lainPolri,
      x.polri,
      x.lainPns,
      x.pns,
      x.tanpaPangkat,
      x.total,
    ]
    return bold ? isi.map(tebal) : isi
  }
  const s3 = [
    [tebal(`REKAP DETAIL PERSONEL${ket}`)],
    judul([
      'BAGIAN / PANGKAT',
      ...dt.kolom.map((k) => k.label),
      'LAIN POLRI',
      'JUMLAH POLRI',
      'LAIN PNS',
      'JUMLAH PNS',
      'TANPA PANGKAT',
      'JUMLAH POLRI+PNS',
    ]),
    ...dt.items.map((i) => detRow(i.nama, i)),
  ]
  if (dt.tanpaFormasi.total) s3.push(detRow('TANPA FORMASI', dt.tanpaFormasi))
  s3.push(detRow('JUMLAH', dt.total, true))

  const jb = rekap.jabatan
  const jabKol = jb.nivelering.flatMap((k) =>
    jb.nivelering.indexOf(k) >= jb.nivelering.indexOf(jb.pinjamMulai)
      ? [`${k} TERSEDIA`, `${k} SISA`, `${k} PINJAM JABATAN`]
      : [`${k} TERSEDIA`, `${k} SISA`],
  )
  const jabRow = (nama, x, bold = false) => {
    const isi = [
      nama,
      ...jb.nivelering.flatMap((k) =>
        jb.nivelering.indexOf(k) >= jb.nivelering.indexOf(jb.pinjamMulai)
          ? [x.n[k].tersedia, x.n[k].sisa, x.n[k].pinjam]
          : [x.n[k].tersedia, x.n[k].sisa],
      ),
      x.lain.tersedia,
      x.lain.sisa,
      x.total.tersedia,
      x.total.sisa,
    ]
    return bold ? isi.map(tebal) : isi
  }
  const s4 = [
    [tebal(`REKAP KETERSEDIAAN JABATAN BERDASARKAN GOLONGAN${ket}`)],
    [tebal('GRUP'), ...jb.grup.map((g) => `${g.label}: ${g.nivelering.join(', ')}`)],
    judul(['BAGIAN', ...jabKol, 'LAIN TERSEDIA', 'LAIN SISA', 'TOTAL TERSEDIA', 'TOTAL SISA']),
    ...jb.items.map((i) => jabRow(i.nama, i)),
    jabRow('TOTAL', jb.total, true),
  ]

  const pw = rekap.polwan
  const s5 = [
    [tebal(`REKAP POLWAN/PNS WANITA PERPANGKAT${ket}`)],
    judul(['PANGKAT', 'BAG / DIT', 'SATGASWIL', 'LUAR STRUKTUR', 'TANPA FORMASI', 'JUMLAH']),
    ...pw.pangkat
      .filter((p) => p.jumlah > 0)
      .map((p) => [p.label, p.bagDit, p.satgaswil, p.luarStruktur, p.tanpaFormasi, p.jumlah]),
  ]
  if (pw.lain.jumlah)
    s5.push(['LAIN', pw.lain.bagDit, pw.lain.satgaswil, pw.lain.luarStruktur, pw.lain.tanpaFormasi, pw.lain.jumlah])
  s5.push(
    judul(['TOTAL', '', '', '', '', pw.total.jumlah]),
    [],
    [tebal(`REKAP POLWAN/PNS WANITA PERBAGIAN${ket}`)],
    judul(['NO', 'BAGIAN', 'POLWAN', 'PNS WANITA', 'JUMLAH']),
    ...pw.items.map((i, n) => [n + 1, i.nama, i.polwan, i.pnsWanita, i.jumlah]),
    judul(['JUMLAH', '', pw.total.polwan, pw.total.pnsWanita, pw.total.jumlah]),
  )

  return [
    { name: 'REKAP PERBAGIAN', widths: [6, 34, 10, 10, 8, 16, 16, 8, 10, 10], rows: s1 },
    { name: 'REKAP PERPANGKAT', widths: [30, 10, 10, 12, 12, 12, 10, 10, 8], rows: s2 },
    { name: 'REKAP DETAIL', widths: [34], rows: s3 },
    { name: 'REKAP JABATAN', widths: [34], rows: s4 },
    { name: 'REKAP POLWAN', widths: [30, 10, 12, 12, 12, 10], rows: s5 },
  ]
}
export const NAMA_SHEET_REKAP = Object.freeze([
  'REKAP PERBAGIAN',
  'REKAP PERPANGKAT',
  'REKAP DETAIL',
  'REKAP JABATAN',
  'REKAP POLWAN',
])

const RE_PERIODE = /^(\d{4})-(0[1-9]|1[0-2])$/
export function periodeSah(s) {
  if (typeof s !== 'string') return false
  const m = RE_PERIODE.exec(s)
  return !!m && Number(m[1]) >= 2020 && Number(m[1]) <= 2100
}

export function putusanTutup({ periode, bulanIni, bulanLalu, terakhir, aktifPeriode, versiKlien, alasan }) {
  if (!periodeSah(periode)) throw new HttpError(400, 'invalid_input')
  if (periode > bulanIni) throw new HttpError(400, 'periode_masa_depan')
  if (terakhir && periode < terakhir.periode) throw new HttpError(409, 'periode_terkunci')
  if (terakhir && periode === terakhir.periode) {
    const aktif = aktifPeriode ?? terakhir.versi
    if (versiKlien !== aktif) throw new HttpError(409, 'version_conflict')
    const n = [...(alasan ?? '')].length
    if (n < 10 || n > 500) throw new HttpError(400, 'alasan_wajib')
    if (aktif >= 20) throw new HttpError(409, 'batas_tutup_ulang')
    return { mode: 'ulang', versi: aktif + 1 }
  }
  if (versiKlien !== 0) throw new HttpError(409, 'version_conflict')
  if (periode !== bulanIni && periode !== bulanLalu) throw new HttpError(400, 'periode_terlalu_lama')
  if ([...(alasan ?? '')].length > 500) throw new HttpError(400, 'invalid_input')
  return { mode: 'tutup', versi: 1 }
}
