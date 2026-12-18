import { Router } from 'express'

/**
 * R5H8: sepuluh pilihan dropdown umum (migrasi 047, tabel sdl_opsi_dropdown).
 * EXPRESS SAJA -- Go tidak mengenal tabel ini. Kalau prefix dikembalikan ke Go,
 * frontend jatuh ke daftar bawaannya sendiri (OpsiDropdownR5H8.ts).
 *
 * Satu sumber untuk Master Data Superadmin (didaftarkan ke SETS di
 * master-data.js) dan daftar baca operasional per unit:
 *
 *   GET /api/v1/urmin/opsi-dropdown/
 *   GET /api/v1/subbagsumda/opsi-dropdown/
 *   GET /api/v1/subbagbinfung/opsi-dropdown/
 *
 * `registry`/`kind`/`field` menunjuk tempat NAMA pilihan tersimpan, dipakai
 * untuk menolak penghapusan pilihan yang masih dipakai data.
 * Semua nilai di larik ini konstanta, tidak pernah berasal dari request.
 */
export const OPSI_DROPDOWN = [
  { set: 'arsip-jenis', unit: 'urmin', registry: 'sdl_urmin_registry', kind: 'arsip', field: 'jenisArsip' },
  { set: 'arsip-status', unit: 'urmin', registry: 'sdl_urmin_registry', kind: 'arsip', field: 'statusArsip' },
  // Migrasi 048. Pilih-banyak: tersimpan sebagai nama-nama digabung ", ".
  { set: 'agenda-hadir', unit: 'urmin', registry: 'sdl_urmin_registry', kind: 'agenda', field: 'yangMenghadiri', multi: true },
  { set: 'personel-status', unit: 'subbagsumda', registry: 'sdl_sumda_registry', kind: 'personel', field: 'status' },
  { set: 'kondisi-barang', unit: 'subbagsumda', registry: 'sdl_sumda_registry', kind: 'inventaris', field: 'kondisi' },
  { set: 'sop-jenis', unit: 'subbagbinfung', registry: 'sdl_binfung_registry', kind: 'sop', field: 'jenis' },
  { set: 'sop-status', unit: 'subbagbinfung', registry: 'sdl_binfung_registry', kind: 'sop', field: 'statusDokumen' },
  { set: 'pid-kategori', unit: 'subbagbinfung', registry: 'sdl_binfung_registry', kind: 'pid', field: 'kategori' },
  { set: 'pid-tingkat-akses', unit: 'subbagbinfung', registry: 'sdl_binfung_registry', kind: 'pid', field: 'tingkatAkses' },
  { set: 'pid-status', unit: 'subbagbinfung', registry: 'sdl_binfung_registry', kind: 'pid', field: 'statusDokumen' },
  { set: 'rb-status', unit: 'subbagbinfung', registry: 'sdl_binfung_registry', kind: 'rb', field: 'statusTindakLanjut' },
  // R5H33 K11/K26/K27 (migrasi 075): pilihan Jabatan dan Bagian Master Personel. Nama tersimpan di kolom personel
  // (jabatan, unit_kerja = Bagian), bukan JSONB registry, jadi pemeriksaan "masih dipakai" memakai inUseSql sendiri.
  { set: 'sumda-jabatan', unit: 'subbagsumda', kolom: 'jabatan' },
  { set: 'sumda-bagian', unit: 'subbagsumda', kolom: 'unit_kerja' },
  // R5H56 (migrasi 105): lima daftar Master Personel yang HANYA dikelola Superadmin (tidak ada di SET_OPSI personel-opsi.js).
  // `nameMax` = lebar kolom personel (R5): nama yang lebih panjang tidak akan pernah bisa disimpan ke data.
  // Pangkat pertama tambahan khusus PNS (R3; mis. CAPEG) — bukan pangkat sekarang, tidak ikut urutan/rekap.
  // `bacaUnit: false` (review S3): TIDAK dikirim lewat GET /subbagsumda/opsi-dropdown/ (rute itu hanya `operational`, tanpa
  // permission unit). Formulir membacanya lewat /personel/opsi yang menuntut personel.read.
  { set: 'sumda-pangkat-pertama', unit: 'subbagsumda', kolom: 'pangkat_pertama', nameMax: 40, bacaUnit: false },
  { set: 'sumda-agama', unit: 'subbagsumda', kolom: 'agama', nameMax: 40, bacaUnit: false },
  { set: 'sumda-dikpol', unit: 'subbagsumda', kolom: 'dikpol_pertama', nameMax: 100, bacaUnit: false },
  { set: 'sumda-dikbang', unit: 'subbagsumda', kolom: 'dikbang_akhir', nameMax: 100, bacaUnit: false },
  { set: 'sumda-dikum', unit: 'subbagsumda', kolom: 'dikum', nameMax: 60, bacaUnit: false },
  // R5H57 (migrasi 106): enam daftar Sumda tahap 2, HANYA Superadmin (K4). Kunci `pakai` (bukan `kolom`, T9): tabel/kolom
  // pemakai di luar Master Personel, predikat "baris hidup" untuk cek dipakai (R2/K11), dan `versi` = naikkan version saat
  // ganti nama berantai (K10). `berantai`: PATCH nama ikut mengganti data (K3). `urut`: urutan baca formulir (K14).
  // `huruf: 'besar'`: nama disimpan HURUF BESAR (K9, sama dengan formulir/impor Kendaraan).
  { set: 'sumda-jenis-diklat', unit: 'subbagsumda', nameMax: 60, bacaUnit: false, berantai: true, urut: 'seq',
    pakai: [{ tabel: 'sdl_sumda_diklat', kolom: 'jenis', hidup: 'belumTerarsip', versi: true }] },
  { set: 'sumda-kategori-kompetensi', unit: 'subbagsumda', nameMax: 60, bacaUnit: false, berantai: true, urut: 'seq',
    pakai: [{ tabel: 'sdl_sumda_kompetensi', kolom: 'kategori', hidup: 'belumTerarsip', versi: true }] },
  { set: 'sumda-kategori-aset', unit: 'subbagsumda', nameMax: 60, bacaUnit: false, berantai: true, urut: 'seq',
    pakai: [{ tabel: 'sdl_sumda_aset', kolom: 'kategori', hidup: 'belumDihapus', versi: true }] },
  { set: 'sumda-kondisi-aset', unit: 'subbagsumda', nameMax: 60, bacaUnit: false, berantai: true, urut: 'seq',
    pakai: [{ tabel: 'sdl_sumda_aset', kolom: 'kondisi', hidup: 'belumDihapus', versi: true },
      { tabel: 'sdl_sumda_aset_pemeliharaan', kolom: 'kondisi', hidup: 'asetBelumDihapus', versi: false }] },
  { set: 'sumda-jenis-paket', unit: 'subbagsumda', nameMax: 60, bacaUnit: false, berantai: true, urut: 'seq',
    pakai: [{ tabel: 'sdl_sumda_pengadaan', kolom: 'jenis', hidup: 'semua', versi: true }] },
  { set: 'sumda-jenis-kendaraan', unit: 'subbagsumda', nameMax: 60, bacaUnit: false, berantai: true, urut: 'nama', huruf: 'besar',
    pakai: [{ tabel: 'sdl_sumda_kendaraan', kolom: 'jenis', hidup: 'belumDihapus', versi: true }] },
]

/**
 * R5H57 R1/R2: predikat "baris hidup" (alias tabel `t`) untuk cek dipakai. Konstanta; dipilih lewat nama di entri `pakai`.
 * Pengadaan tidak punya arsip/hapus dan paket Selesai/Dibatalkan tetap tampil (T17) -> semua paket dihitung (K11).
 */
export const HIDUP = Object.freeze({
  belumTerarsip: 't.deleted_at IS NULL',
  belumDihapus: "t.status<>'Dihapus'",
  asetBelumDihapus: "EXISTS(SELECT 1 FROM sdl_sumda_aset a WHERE a.id=t.aset_id AND a.status<>'Dihapus')",
  semua: 'TRUE',
})
/** Daftar putih tabel pemakai (R1). Identifier SQL hanya dari sini, tidak pernah dari request. */
export const TABEL_PILIHAN = Object.freeze(['sdl_sumda_diklat', 'sdl_sumda_kompetensi', 'sdl_sumda_aset',
  'sdl_sumda_aset_pemeliharaan', 'sdl_sumda_pengadaan', 'sdl_sumda_kendaraan'])
const IDENT = /^[a-z_]+$/
for (const o of OPSI_DROPDOWN) {
  for (const p of o.pakai ?? []) {
    if (!TABEL_PILIHAN.includes(p.tabel) || !IDENT.test(p.kolom) || !Object.hasOwn(HIDUP, p.hidup) || typeof p.versi !== 'boolean') {
      throw new Error(`OPSI_DROPDOWN ${o.set}: entri pakai tidak sah`)
    }
  }
}

/**
 * R5H57 K3/K10: ganti nama berantai satu target ($1 = nama baru, $2 = nama lama). SEMUA baris (termasuk terarsip/Dihapus),
 * tanpa beda huruf; `updated_by/updated_at` sengaja tidak disentuh (pelabelan ulang oleh sistem, bukan suntingan operator).
 */
export const gantiNamaSql = (p) =>
  `UPDATE ${p.tabel} SET ${p.kolom}=$1${p.versi ? ', version=version+1' : ''} WHERE lower(${p.kolom})=lower($2) AND ${p.kolom}<>$1`
/** Jumlah baris yang akan diganti satu target (parameter sama dengan gantiNamaSql). */
export const hitungGantiSql = (p) => `SELECT count(*)::int AS n FROM ${p.tabel} WHERE lower(${p.kolom})=lower($2) AND ${p.kolom}<>$1`

/** EXISTS satu parameter ($1 = kode): data yang masih memakai NAMA pilihan itu. */
export function opsiDropdownInUse(o) {
  if (o.pakai) {
    return `SELECT EXISTS(SELECT 1 FROM sdl_opsi_dropdown x WHERE x.set_key='${o.set}' AND x.code=$1 AND (` +
      o.pakai.map((p) => `EXISTS(SELECT 1 FROM ${p.tabel} t WHERE ${HIDUP[p.hidup]} AND lower(t.${p.kolom})=lower(x.name))`).join(' OR ') + '))'
  }
  if (o.kolom) {
    return `SELECT EXISTS(SELECT 1 FROM sdl_sumda_personel p JOIN sdl_opsi_dropdown x ON x.set_key='${o.set}' AND x.code=$1
	 WHERE p.deleted_at IS NULL AND lower(p.${o.kolom})=lower(x.name))`
  }
  const match = o.multi
    ? `x.name=ANY(string_to_array(r.fields->>'${o.field}', ', '))`
    : `r.fields->>'${o.field}'=x.name`
  return `SELECT EXISTS(SELECT 1 FROM ${o.registry} r JOIN sdl_opsi_dropdown x ON x.set_key='${o.set}' AND x.code=$1
	 WHERE r.deleted_at IS NULL AND r.kind='${o.kind}' AND ${match})`
}

export function createOpsiDropdownRouter({ pool, unit }) {
  const sets = OPSI_DROPDOWN.filter((o) => o.unit === unit && o.bacaUnit !== false).map((o) => o.set)
  const router = Router()
  router.get('/', async (req, res, next) => {
    try {
      let rows
      try {
        rows = (await pool.query(
          'SELECT set_key,code,name FROM sdl_opsi_dropdown WHERE set_key=ANY($1) ORDER BY set_key,seq',
          [sets],
        )).rows
      } catch {
        res.set('Cache-Control', 'no-store')
        res.status(503).json({ error: 'database_unavailable' })
        return
      }
      const out = Object.fromEntries(sets.map((s) => [s, []]))
      for (const r of rows) out[r.set_key].push({ code: r.code, name: r.name })
      res.set('Cache-Control', 'no-store')
      res.status(200).json(out)
    } catch (error) {
      next(error)
    }
  })
  return router
}
