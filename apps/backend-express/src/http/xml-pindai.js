/**
 * Pemindai elemen XML LINEAR untuk pembaca XLSX (review keamanan R5H36 W1, 2026-12-04).
 *
 * Menggantikan regex berbentuk `<tag\b[^>]*?(?:\/>|>([\s\S]*?)<\/tag>)`: untuk setiap tag pembuka yang tidak
 * ditutup, regex itu menelusuri sampai ujung string lalu mencoba lagi dari posisi berikutnya — kuadratik. Berkas
 * ~16 KB terkompres (16 MB `<si>` berulang) membekukan event loop berjam-jam.
 *
 * Di sini setiap karakter dipindai paling banyak sekali: pencarian selalu maju dari posisi terakhir, dan begitu tag
 * pembuka tidak punya `>` atau tag penutupnya tidak ada, pemindaian BERHENTI (XML rusak; sisa isinya diabaikan).
 * Elemen bersarang dengan nama sama tidak didukung (tidak dipakai SpreadsheetML untuk tag yang dibaca).
 */

/** Karakter yang boleh tepat setelah nama tag: `>`, `/`, spasi, tab, LF, CR. */
const BATAS = new Set([62, 47, 32, 9, 10, 13])

/**
 * Elemen `<tag …/>` atau `<tag …>isi</tag>` berurutan.
 * Hasil: `{attrs, inner, start, end}`; `inner` = null untuk elemen kosong `<tag/>`; `end` = indeks setelah elemen.
 */
export function* elemen(xml, tag) {
  const buka = `<${tag}`
  const tutup = `</${tag}>`
  let i = 0
  for (;;) {
    i = xml.indexOf(buka, i)
    if (i === -1) return
    const j = i + buka.length
    if (!BATAS.has(xml.charCodeAt(j))) { i = j; continue } // `<sheets` bukan `<sheet`
    const gt = xml.indexOf('>', j)
    if (gt === -1) return
    if (xml.charCodeAt(gt - 1) === 47) {
      yield { attrs: xml.slice(j, gt - 1), inner: null, start: i, end: gt + 1 }
      i = gt + 1
      continue
    }
    const akhir = xml.indexOf(tutup, gt + 1)
    if (akhir === -1) return
    yield { attrs: xml.slice(j, gt), inner: xml.slice(gt + 1, akhir), start: i, end: akhir + tutup.length }
    i = akhir + tutup.length
  }
}

/** Elemen pertama `tag`, atau null. */
export function pertama(xml, tag) {
  const r = elemen(xml, tag).next()
  return r.done ? null : r.value
}

/** `xml` tanpa semua elemen `tag` (mis. teks fonetik `<rPh>`). */
export function tanpa(xml, tag) {
  let out = ''
  let i = 0
  for (const e of elemen(xml, tag)) { out += xml.slice(i, e.start); i = e.end }
  return out + xml.slice(i)
}

/** Nilai atribut `nama="…"` dari teks atribut sebuah tag (linear; tanpa regex yang bisa mundur). */
export function atribut(attrs, nama) {
  let i = 0
  for (;;) {
    i = attrs.indexOf(`${nama}="`, i)
    if (i === -1) return undefined
    const sebelum = attrs.charCodeAt(i - 1)
    if (i === 0 || sebelum === 32 || sebelum === 9 || sebelum === 10 || sebelum === 13) {
      const awal = i + nama.length + 2
      const akhir = attrs.indexOf('"', awal)
      return akhir === -1 ? undefined : attrs.slice(awal, akhir)
    }
    i += nama.length
  }
}
