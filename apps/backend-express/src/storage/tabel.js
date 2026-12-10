/**
 * R6C: registri tabel berkas yang isinya boleh berada di object storage (RustFS).
 *
 * - `prefix`: awalan kunci objek per tabel (K7). Kunci = `<prefix>/<uuid-v4>`; tanpa nama berkas,
 *   id baris, atau unit. Prefix tetap per tabel supaya pembersih objek yatim (K10) cukup memeriksa
 *   satu tabel per prefix.
 * - `column`: kolom isi lama (dipakai bila `storage_key` NULL).
 * - `segel`:
 *     'file'     -> isi di kolom lama POLOS; di bucket disegel SDL_FILE_KEY oleh lapisan ini (K2).
 *     'evidence' -> modul sudah menyegel dengan SDL_EVIDENCE_KEY; diunggah BYTE-IDENTIK, dibuka modul.
 *
 * Daftar tabel+kolom harus sama dengan R6C_FILE_TABLES + FILE_TABLES_SESUDAH_074 di migrations/safety.js (dijaga test).
 */
export const FILE_TABLES = Object.freeze({
  sdl_urmin_incoming_attachments: { prefix: 'um', column: 'body', segel: 'file' },
  sdl_unit_work_files: { prefix: 'uw', column: 'file_data', segel: 'file' },
  sdl_leadership_directive_files: { prefix: 'ar', column: 'file_data', segel: 'file' },
  sdl_urmin_disposition_files: { prefix: 'ds', column: 'body', segel: 'file' },
  sdl_outgoing_signed_files: { prefix: 'ttd', column: 'file_data', segel: 'file' },
  sdl_subbagren_evidence: { prefix: 'ev', column: 'body', segel: 'evidence' },
  sdl_ren_realisasi_bukti: { prefix: 'rb', column: 'body', segel: 'evidence' },
  sdl_ren_realisasi_dok_bukti: { prefix: 'rdb', column: 'body', segel: 'evidence' },
  sdl_ren_dokumen_berkas: { prefix: 'dk', column: 'body', segel: 'evidence' },
  sdl_ren_dokumen_tahap_lampiran: { prefix: 'dtl', column: 'body', segel: 'evidence' },
  sdl_ren_dokumen_lampiran: { prefix: 'dl', column: 'body', segel: 'evidence' },
  sdl_surat_antar_berkas: { prefix: 'sa', column: 'body', segel: 'evidence' },
  sdl_leadership_directive_followup_files: { prefix: 'atl', column: 'body', segel: 'evidence' },
  sdl_sumda_karier_lampiran: { prefix: 'sd-kr', column: 'body', segel: 'evidence' },
  sdl_sumda_diklat_lampiran: { prefix: 'sd-dk', column: 'body', segel: 'evidence' },
  sdl_sumda_cuti_lampiran: { prefix: 'sd-ct', column: 'body', segel: 'evidence' },
  sdl_sumda_kesejahteraan_lampiran: { prefix: 'sd-ks', column: 'body', segel: 'evidence' },
  sdl_sumda_kinerja_lampiran: { prefix: 'sd-kn', column: 'body', segel: 'evidence' },
  sdl_sumda_aset_lampiran: { prefix: 'sd-as', column: 'body', segel: 'evidence' },
  sdl_sumda_arsip_lampiran: { prefix: 'sd-ar', column: 'body', segel: 'evidence' },
  // R5H36: dokumen pengadaan (PDF opsional per dokumen).
  sdl_sumda_pengadaan_dokumen: { prefix: 'sd-pg', column: 'body', segel: 'evidence' },
  // R5H38: versi lampiran Perkasatfung (versi hanya ditambah, tidak pernah dihapus).
  sdl_binfung_perkasatfung_lampiran_versi: { prefix: 'bf-ps', column: 'body', segel: 'evidence' },
  // R5H41: versi berkas Dokumen Hukum (versi hanya ditambah, tidak pernah dihapus).
  sdl_binfung_dokumen_hukum_lampiran_versi: { prefix: 'bf-dh', column: 'body', segel: 'evidence' },
  // R5H43: versi berkas Perpol (versi hanya ditambah, tidak pernah dihapus).
  sdl_binfung_perpol_lampiran_versi: { prefix: 'bf-pp', column: 'body', segel: 'evidence' },
  // R5H46: lampiran kendaraan dinas (BA serah terima, SK penghapusan, STNK, BPKB, lainnya).
  sdl_sumda_kendaraan_lampiran: { prefix: 'sd-kd', column: 'body', segel: 'evidence' },
  // R5H47: versi berkas data dukung SPIP (versi hanya ditambah, tidak pernah dihapus).
  sdl_binfung_spip_berkas_versi: { prefix: 'bf-sp', column: 'body', segel: 'evidence' },
  // R5H48: Excel asli snapshot impor ABK (tidak pernah diubah atau dihapus).
  sdl_binfung_abk_impor: { prefix: 'bf-ab', column: 'body', segel: 'evidence' },
  // R5H49: versi berkas Peta Proses Bisnis (versi hanya ditambah, tidak pernah dihapus).
  sdl_binfung_peta_proses_versi: { prefix: 'bf-pb', column: 'body', segel: 'evidence' },
  // R5H50: PDF kontrak Belanja Rutin (satu per item, boleh diganti/dihapus).
  sdl_sumda_rutin_item: { prefix: 'sd-rt', column: 'body', segel: 'evidence' },
  // R5H51: versi PDF butir Persiapan Paket Almatsus (SPH, spektek, HPS); tidak pernah dihapus.
  sdl_sumda_pengadaan_berkas: { prefix: 'sd-pb', column: 'body', segel: 'evidence' },
})

/** Pola kunci objek yang sah (dipakai sebelum GET/DELETE agar kunci asing tidak pernah diteruskan). */
export const STORAGE_KEY_PATTERN = /^[a-z][a-z-]{1,5}\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

export function tableSpec(table) {
  const spec = FILE_TABLES[table]
  if (!spec) throw new Error(`unknown file table: ${table}`)
  return spec
}
