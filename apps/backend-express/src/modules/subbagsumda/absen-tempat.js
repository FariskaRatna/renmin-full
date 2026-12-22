import { GOLONGAN_PNS } from './umum.js'

/** Kunci nama di SQL: rapat (spasi tunggal, NBSP = spasi, tanpa spasi tepi) dan huruf kecil. */
export const kunciNamaSql = (expr) =>
  `lower(btrim(regexp_replace(translate(${expr}, chr(160), ' '), '\\s+', ' ', 'g')))`

const GOL = `ARRAY[${GOLONGAN_PNS.map((g) => `'${g}'`).join(',')}]::text[]`

/** URUTAN PANGKAT Excel untuk Polri = sort_order + 12 (T15). PNS kosong sampai contohnya diketahui (R1). */
export const SELISIH_URUTAN_PANGKAT = 12

export const PENEMPATAN_CTE = `WITH
 b AS (SELECT id, nama, nama_singkat, urutan FROM sdl_sumda_absen_bagian),
 f AS (SELECT id, bagian_id, jabatan, nivelering, dsp, urutan FROM sdl_sumda_absen_formasi),
 p0 AS (
  SELECT p.id, p.nama, p.jenis, p.pangkat, coalesce(rm.short_name, p.pangkat) AS pangkat_label, p.nrp, p.nip, p.tanda,
         p.status_penugasan, p.jabatan_lama, p.unit_kerja, p.jabatan, p.nivelering,
         ${kunciNamaSql('p.unit_kerja')} AS kb, ${kunciNamaSql('p.jabatan')} AS kj,
         rm.sort_order, array_position(${GOL}, p.pangkat) AS gol
    FROM sdl_sumda_personel p
    LEFT JOIN sdl_polri_rank_master rm ON p.jenis IS DISTINCT FROM 'PNS' AND rm.code = p.pangkat
   WHERE p.deleted_at IS NULL AND p.status = 'Aktif'),
 p AS (
  SELECT p0.*,
         CASE WHEN p0.jenis = 'PNS' AND p0.gol IS NOT NULL THEN 1 WHEN p0.jenis IS DISTINCT FROM 'PNS' AND p0.sort_order IS NOT NULL THEN 2 ELSE 0 END AS kel,
         CASE WHEN p0.jenis = 'PNS' AND p0.gol IS NOT NULL THEN p0.gol
              WHEN p0.jenis IS DISTINCT FROM 'PNS' AND p0.sort_order IS NOT NULL THEN p0.sort_order + ${SELISIH_URUTAN_PANGKAT} ELSE 0 END AS nil
    FROM p0),
 pf AS (
  SELECT p.*, b.id AS bagian_id, f.id AS formasi_id,
         row_number() OVER (PARTITION BY f.id ORDER BY p.kel DESC, p.nil DESC, lower(p.nama), p.id) AS rn
    FROM p
    LEFT JOIN b ON lower(b.nama) = p.kb
    LEFT JOIN f ON f.bagian_id = b.id AND lower(f.jabatan) = p.kj),
 baris AS (
  SELECT CASE WHEN pf.id IS NULL THEN 'lowong' ELSE 'terisi' END AS keadaan, s.slot::int AS slot,
         b.id AS b_id, b.nama AS b_nama, b.nama_singkat AS b_singkat, b.urutan AS b_urut, 0 AS grup,
         f.id AS f_id, f.urutan AS f_urut, f.jabatan, f.nivelering,
         pf.id AS p_id, pf.nama, pf.jenis, pf.pangkat, pf.pangkat_label, pf.nrp, pf.nip, pf.tanda, pf.status_penugasan, pf.jabatan_lama,
         coalesce(pf.kel, 0) AS kel, coalesce(pf.nil, 0) AS nil, pf.unit_kerja AS unit_master
    FROM f JOIN b ON b.id = f.bagian_id
    CROSS JOIN LATERAL generate_series(1, f.dsp) AS s(slot)
    LEFT JOIN pf ON pf.formasi_id = f.id AND pf.rn = s.slot
  UNION ALL
  SELECT 'lebih', pf.rn::int, b.id, b.nama, b.nama_singkat, b.urutan, 0,
         f.id, f.urutan, f.jabatan, f.nivelering,
         pf.id, pf.nama, pf.jenis, pf.pangkat, pf.pangkat_label, pf.nrp, pf.nip, pf.tanda, pf.status_penugasan, pf.jabatan_lama, pf.kel, pf.nil, pf.unit_kerja
    FROM pf JOIN f ON f.id = pf.formasi_id JOIN b ON b.id = f.bagian_id
   WHERE pf.rn > f.dsp
  UNION ALL
  SELECT 'luar', NULL, b.id, b.nama, b.nama_singkat, b.urutan, 1,
         NULL, NULL, pf.jabatan, pf.nivelering,
         pf.id, pf.nama, pf.jenis, pf.pangkat, pf.pangkat_label, pf.nrp, pf.nip, pf.tanda, pf.status_penugasan, pf.jabatan_lama, pf.kel, pf.nil, pf.unit_kerja
    FROM pf JOIN b ON b.id = pf.bagian_id
   WHERE pf.formasi_id IS NULL
  UNION ALL
  SELECT 'luar', NULL, NULL, CASE WHEN pf.kb = '' THEN '(Tanpa bagian)' ELSE pf.unit_kerja END, '', 0, 2,
         NULL, NULL, pf.jabatan, pf.nivelering,
         pf.id, pf.nama, pf.jenis, pf.pangkat, pf.pangkat_label, pf.nrp, pf.nip, pf.tanda, pf.status_penugasan, pf.jabatan_lama, pf.kel, pf.nil, pf.unit_kerja
    FROM pf
   WHERE pf.bagian_id IS NULL)`

export const URUT_SQL = `ORDER BY (b_id IS NULL), (b_urut = 0), b_urut, lower(b_nama), b_id, grup, f_urut, lower(jabatan), f_id, slot,
  kel DESC, nil DESC, lower(nama), p_id`

/** Kunci kelompok tanpa formasi (nama bagian Master yang dirapatkan) untuk saringan `bagian=tanpa-formasi`. */
export const TANPA_FORMASI = 'tanpa-formasi'

/** Baris SQL -> objek API. */
export function mapBaris(r) {
  return {
    keadaan: r.keadaan,
    slot: r.slot ?? null,
    bagian: { id: r.b_id ?? null, nama: r.b_nama ?? '' },
    formasiId: r.f_id ?? null,
    jabatan: r.jabatan ?? '',
    nivelering: r.nivelering ?? '',
    personel: r.p_id
      ? {
          id: r.p_id,
          nama: r.nama,
          jenis: r.jenis ?? '',
          pangkat: r.pangkat ?? '',
          pangkatLabel: r.pangkat_label ?? '',
          nrp: r.nrp ?? '',
          nip: r.nip ?? '',
          tanda: r.tanda ?? '',
          statusPenugasan: r.status_penugasan ?? '',
          jabatanLama: r.jabatan_lama ?? '',
        }
      : null,
  }
}

/** URUTAN PANGKAT untuk unduhan: Polri = sort_order + 12, PNS/tak dikenal = kosong (R1), lowong = 0. */
export const urutanPangkatUnduh = (r) => (r.p_id ? (r.kel === 2 ? r.nil : '') : 0)
