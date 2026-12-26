import { type BerkasBaru, extCocok, labelTipe, namaAman } from '../BinfungBersama'
import type { Caps, MenuDokumen } from './tipe'

export const tipeBerkasBaru = (caps: Caps, rapat: boolean, jenis: string) =>
  caps.tipePerJenis[rapat ? jenis : 'umum'] ?? []

export function cekBerkasBaru(baru: BerkasBaru[], rapat: boolean, caps: Caps) {
  const mb = Math.round(caps.maksUkuran / 1048576)
  for (const b of baru) {
    const tipe = tipeBerkasBaru(caps, rapat, b.jenis)
    if (!extCocok(b.file.name, tipe)) return `"${b.file.name}": format untuk lampiran ini ${labelTipe(tipe)}.`
    if (b.file.size > caps.maksUkuran) return `"${b.file.name}" lebih dari ${mb} MB.`
  }
  return ''
}

export async function unggahBerkasBaru(
  m: MenuDokumen,
  base: string,
  baru: BerkasBaru[],
  rapat: boolean,
  gagal: string[],
) {
  for (const b of baru) {
    const fd = new FormData()
    if (rapat) fd.append('jenis', b.jenis)
    fd.append('file', b.file, namaAman(b.file))
    try {
      await m.api(base, 'POST', fd)
    } catch (err) {
      gagal.push(`Unggah ${b.file.name}: ${(err as Error).message.replace(/\.$/, '')}`)
    }
  }
}
