import { createPeraturanRouter, hakBaca, jenisPeraturan } from './peraturan.js'

/**
 * R5H41: Subbagbinfung — Dokumen Hukum (migrasi 084). Hanya pengaturan jenis; seluruh logika di cetakan peraturan.js
 * (R5H43 P5). Rute dan kontrak: API-CONTRACT § R5H41, dipasang di /api/v1/subbagbinfung/dokumen-hukum.
 */
export const JENIS = jenisPeraturan({ kunci: 'dokumen_hukum', label: 'Dokumen hukum' })
export const P = JENIS.P
export { hakBaca }

export function createDokumenHukumRouter(deps) {
  return createPeraturanRouter(JENIS, deps)
}
