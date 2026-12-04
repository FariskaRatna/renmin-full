import { kodeOpsi } from '../src/modules/subbagsumda/personel-opsi.js'

/**
 * R5H33 K28: jabatan/bagian personel dan usulan karier wajib nama dari master (`sumda-jabatan`/`sumda-bagian`).
 * Verify Sumda menyiapkan pilihan uji lewat SQL dan menghapusnya lagi — hanya kode yang benar-benar ditambahkan
 * oleh verify ini, dan hanya bila tidak dipakai personel belum terarsip (data pengembangan lain tidak disentuh).
 */
export async function siapkanMaster(sql, { jabatan = [], bagian = [] }) {
  const kode = []
  for (const [set, prefix, names] of [['sumda-jabatan', 'JB', jabatan], ['sumda-bagian', 'BG', bagian]]) {
    for (const name of names) {
      const r = await sql.query('INSERT INTO sdl_opsi_dropdown(set_key,code,name) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING code',
        [set, kodeOpsi(prefix, name), name])
      if (r.rowCount) kode.push([set, r.rows[0].code])
    }
  }
  return kode
}

export async function hapusMaster(sql, kode) {
  for (const [set, code] of kode) {
    await sql.query(
      `DELETE FROM sdl_opsi_dropdown x WHERE x.set_key=$1 AND x.code=$2 AND NOT EXISTS(SELECT 1 FROM sdl_sumda_personel p
        WHERE p.deleted_at IS NULL AND lower(CASE WHEN $1='sumda-jabatan' THEN p.jabatan ELSE p.unit_kerja END)=lower(x.name))`, [set, code])
  }
}
