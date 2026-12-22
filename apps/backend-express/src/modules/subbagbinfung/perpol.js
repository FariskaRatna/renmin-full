import { createPeraturanRouter, hakBaca, jenisPeraturan } from './peraturan.js'

export const JENIS = jenisPeraturan({ kunci: 'perpol', label: 'Perpol' })
export const P = JENIS.P
export { hakBaca }

export function createPerpolRouter(deps) {
  return createPeraturanRouter(JENIS, deps)
}
