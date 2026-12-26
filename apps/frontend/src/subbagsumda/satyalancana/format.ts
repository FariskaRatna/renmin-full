export const angka = (n: number) => n.toLocaleString('id-ID')

export const batasKep = () => new Date(Date.now() + 7 * 3600e3 + 30 * 86400e3).toISOString().slice(0, 10)

export const tanggalSah = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`))

export const belumMemenuhi = (dasar: string, jenis: number, kep: string) =>
  Boolean(dasar && tanggalSah(kep)) &&
  `${Number(dasar.slice(0, 4)) + jenis}${dasar.slice(4)}` > `${kep.slice(0, 4)}-07-01`
