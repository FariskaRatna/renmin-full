import { KGB_MAKS, MKG_MAKS, selisihBulan, SIKLUS_TAHUN } from './kgb-aturan.js'
import { GalatBaris, nomorSel, pangkatPns, pangkatPolri, tanggalSel, teksSel } from './personel-normalisasi.js'

/**
 * R5H39 K13: normalisasi baris Excel "RAKAP DAFTAR KGB YANG SUDAH SELESAI" (sheet `2025-2026`). Fungsi MURNI (tanpa DB):
 * kode pangkat Polri aktif dikirim pemanggil. Tidak menebak: nilai yang tidak dikenali = galat baris. Parser tanggal,
 * nomor, pangkat, dan teks dipakai ulang dari R5H33/R5H37 (T10). Pencocokan personel dan klasifikasi di kgb-impor.js.
 */

/** Judul kolom (dinormalkan `normJudul`) -> isian. */
export const KOLOM_KGB = Object.freeze({
  NAMA: 'nama', NRP: 'nomor', 'NRP/NIP': 'nomor', NIP: 'nip', PANGKAT: 'pangkat', 'GAJI POKOK': 'gajiLama', 'GAJI TERBARU': 'gajiBaru',
  KGB: 'mkg', TMT: 'tmt', 'KEP DARI': 'kepDari', 'NOMOR KEP': 'kepNomor', 'TANGGAL KEP': 'kepTanggal', 'TMT KEP': 'kepTmt',
  'MASA KERJA GOLONGAN': 'kepMkg', 'KGB BERIKUTNYA': 'berikutnya', BAGIAN: 'bagian', 'NO KEP GAJI': 'skGajiNomor',
  'TGL KEP GAJI': 'skGajiTanggal', KET: 'keterangan', KETERANGAN: 'keterangan',
})
/** Ada di berkas, tidak diimpor: dihitung sistem (NO, WAKTU PENGAJUAN) atau sudah di Master (TANGGAL LAHIR). */
export const JUDUL_DIABAIKAN_KGB = new Set(['NO', 'TANGGAL LAHIR', 'TGL LAHIR', 'WAKTU PENGAJUAN'])
export const WAJIB_KGB = ['nama', ['nomor', 'nip'], 'pangkat', 'tmt', 'mkg', 'gajiLama', 'gajiBaru', 'berikutnya']
const TEKS = { kepDari: 100, kepNomor: 100, kepMkg: 40, bagian: 200, skGajiNomor: 100, keterangan: 100 }

/** Gaji: sel angka bulat, atau teks "Rp 3.123.400" / "3.123.400,00" / "3123400". 1 – 1.000.000.000. */
export function gajiSel(sel, kolom) {
  if (!sel || sel.v === '') throw new GalatBaris('gaji_tidak_sah', kolom)
  let n
  if (sel.num) n = Number(sel.v)
  else {
    const t = sel.v.toUpperCase().replace(/^RP\.?\s*/, '').replace(/\s+/g, '').replace(/,0{1,2}$/, '')
    n = /^\d{1,3}(\.\d{3})+$/.test(t) ? Number(t.replace(/\./g, '')) : /^\d{1,10}$/.test(t) ? Number(t) : NaN
  }
  if (!Number.isSafeInteger(n) || n < 1 || n > 1_000_000_000) throw new GalatBaris('gaji_tidak_sah', kolom)
  return n
}

/** MKG (kolom KGB RAKAP): angka 0–40 atau "8 TAHUN". */
export function mkgSel(sel, kolom) {
  if (!sel || sel.v === '') throw new GalatBaris('mkg_tidak_sah', kolom)
  let n = NaN
  if (sel.num) n = Number(sel.v)
  else {
    const m = /^(\d{1,2})\s*(?:TAHUN|THN|TH)?\.?$/.exec(sel.v.trim().toUpperCase())
    if (m) n = Number(m[1])
  }
  if (!Number.isInteger(n) || n < 0 || n > MKG_MAKS) throw new GalatBaris('mkg_tidak_sah', kolom)
  return n
}

/**
 * Satu baris -> `{nilai, ada, peringatan}` atau `{galat:{kode,kolom}}`. `nilai.nomor` = nomor terisi (NRP atau NIP),
 * `nilai.nomorJenis` 'NRP'|'NIP' (kolom NRP berisi 18 digit = NIP, K13). `ctx` = {peta, judulKolom, kodePolri, date1904}.
 */
export function normalisasiBarisKgb(sel, ctx) {
  const ambil = (isian) => {
    for (const [c, f] of ctx.peta) if (f === isian) return sel.get(c) ?? null
    return null
  }
  const ada = new Set(ctx.peta.values())
  const judulDari = (isian) => {
    for (const [c, f] of ctx.peta) if (f === isian) return ctx.judulKolom.get(c)
    return isian
  }
  try {
    for (const [c, f] of ctx.peta) if (sel.get(c)?.galat) throw new GalatBaris('nilai_tidak_dikenal', judulDari(f))
    const nilai = {}
    nilai.nama = teksSel(ambil('nama'), 200, 'NAMA', 3)
    const nomorKol = ada.has('nomor') ? nomorSel(ambil('nomor'), 'nrp_tidak_sah', judulDari('nomor')) : null
    const nipKol = ada.has('nip') ? nomorSel(ambil('nip'), 'nip_tidak_sah', judulDari('nip')) : null
    if (nomorKol !== null && nipKol !== null) throw new GalatBaris('nomor_ganda', judulDari('nip'))
    if (nomorKol === null && nipKol === null) throw new GalatBaris('nomor_kosong', judulDari(ada.has('nomor') ? 'nomor' : 'nip'))
    nilai.nomor = nipKol ?? nomorKol
    nilai.nomorJenis = nipKol !== null || /^\d{18}$/.test(nomorKol) ? 'NIP' : 'NRP'

    // Review W1: lewat teksSel (= teks()) seperti isian lain, jadi karakter kendali/NUL/bidi/zero-width ditolak sebagai galat
    // baris, bukan tersimpan (atau ditolak Postgres saat simpan -> 503 tanpa petunjuk baris).
    const pangkatRaw = teksSel(ambil('pangkat'), 40, 'PANGKAT').replace(/\s+/g, ' ')
    if (pangkatRaw === '') throw new GalatBaris('pangkat_tidak_dikenal', 'PANGKAT')
    const polri = pangkatPolri(pangkatRaw, ctx.kodePolri)
    if (polri) { nilai.jenis = 'Polri'; nilai.pangkatKode = polri } else {
      const gol = pangkatPns(pangkatRaw, 'PANGKAT')
      if (!gol) throw new GalatBaris('pangkat_tidak_dikenal', 'PANGKAT')
      nilai.jenis = 'PNS'; nilai.pangkatKode = gol
    }
    nilai.pangkatGolongan = pangkatRaw

    nilai.gajiLama = gajiSel(ambil('gajiLama'), judulDari('gajiLama'))
    nilai.gajiBaru = gajiSel(ambil('gajiBaru'), judulDari('gajiBaru'))
    if (nilai.gajiBaru < nilai.gajiLama) throw new GalatBaris('gaji_turun', judulDari('gajiBaru'))
    nilai.mkg = mkgSel(ambil('mkg'), judulDari('mkg'))
    nilai.tmt = tanggalSel(ambil('tmt'), ctx.date1904, judulDari('tmt'))
    // CHECK 081: TMT 1970-01-01 – 2100-12-01 (tanggalSel menerima mulai 1940).
    if (!nilai.tmt || nilai.tmt < '1970-01-01') throw new GalatBaris('tanggal_tidak_sah', judulDari('tmt'))
    if (!nilai.tmt.endsWith('-01')) throw new GalatBaris('tmt_bukan_tanggal_1', judulDari('tmt'))
    const b = ambil('berikutnya')
    if (b && !b.num && b.v.trim().replace(/\s+/g, ' ').toUpperCase() === KGB_MAKS) {
      nilai.sudahMaksimal = true; nilai.berikutnya = null
    } else {
      nilai.sudahMaksimal = false
      nilai.berikutnya = tanggalSel(b, ctx.date1904, judulDari('berikutnya'))
      if (!nilai.berikutnya) throw new GalatBaris('tanggal_tidak_sah', judulDari('berikutnya'))
    }
    for (const f of ['kepTanggal', 'kepTmt', 'skGajiTanggal']) nilai[f] = ada.has(f) ? tanggalSel(ambil(f), ctx.date1904, judulDari(f)) : null
    for (const [f, maks] of Object.entries(TEKS)) nilai[f] = ada.has(f) ? teksSel(ambil(f), maks, judulDari(f)).split(/\s+/).filter(Boolean).join(' ') : ''
    // T3: selisih TMT -> KGB berikutnya bukan 24 bulan disimpan apa adanya, hanya diberi peringatan.
    const peringatan = !nilai.sudahMaksimal && selisihBulan(nilai.tmt, nilai.berikutnya) !== SIKLUS_TAHUN * 12
      ? { kode: 'selisih_bukan_24_bulan', bulan: selisihBulan(nilai.tmt, nilai.berikutnya) } : null
    return { nilai, ada, peringatan }
  } catch (e) {
    if (e instanceof GalatBaris) return { galat: { kode: e.kode, kolom: e.kolom } }
    throw e
  }
}
