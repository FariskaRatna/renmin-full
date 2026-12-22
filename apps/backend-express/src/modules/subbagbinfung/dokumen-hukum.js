import { createPeraturanRouter, hakBaca, jenisPeraturan } from './peraturan.js'

export const JENIS = jenisPeraturan({ kunci: 'dokumen_hukum', label: 'Dokumen hukum' })
export const P = JENIS.P
export { hakBaca }

export function createDokumenHukumRouter(deps) {
  return createPeraturanRouter(JENIS, deps)
}
