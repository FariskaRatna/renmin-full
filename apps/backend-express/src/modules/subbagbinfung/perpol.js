import { createPeraturanRouter, hakBaca, jenisPeraturan } from './peraturan.js'

/**
 * R5H43: Subbagbinfung — Perpol (migrasi 086). Sama persis dengan Dokumen Hukum (P3) dengan tabel dan permission
 * sendiri (P2/P4); seluruh logika di cetakan peraturan.js. Rute: API-CONTRACT § R5H43, /api/v1/subbagbinfung/perpol.
 */
export const JENIS = jenisPeraturan({ kunci: 'perpol', label: 'Perpol' })
export const P = JENIS.P
export { hakBaca }

export function createPerpolRouter(deps) {
  return createPeraturanRouter(JENIS, deps)
}
