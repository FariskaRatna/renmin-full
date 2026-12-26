import type { ReactNode } from 'react'
import type { Jenis } from './tipe'

export const CATATAN: Record<Jenis, ReactNode> = {
  perbagian: (
    <>
      Jumlah = personel terisi + lebih dari DSP + di luar formasi di bagian itu. Pinjam di dalam = slot berpersonel yang
      jabatannya memuat kata PENUGASAN; pinjam di luar = personel bagian lain yang ditugaskan ke bagian ini (dikenali
      dari nama, nama singkat, atau alias). Ril = Jumlah − pinjam di dalam. DSP = DSP resmi bagian (diisi di Formasi);
      tanda – berarti belum diisi.
    </>
  ),
  perpangkat: (
    <>
      Kolom kelompok mengikuti kelompok bagian (otomatis dari nama atau diisi di Formasi). DSP per golongan diisi di
      tabel di bawah; persen = ril ÷ DSP.
    </>
  ),
  detail: <>Jumlah personel per bagian menurut pangkat. "Lain" = pangkat di luar daftar Excel (mis. KOMJEN, IV/e).</>,
  jabatan: (
    <>
      Tersedia = slot jabatan bernivelering itu; sisa = slot lowong; pinjam = slot terisi oleh personel berjabatan
      PENUGASAN. Nivelering ditulis bebas di Formasi (III A 1 = IIIA1).
    </>
  ),
  polwan: <>Sumber: tanda Polwan / PNS wanita di Master Personel.</>,
}

export function Tabel({ judul, children, kelas = '' }: { judul: string; children: ReactNode; kelas?: string }) {
  return (
    <div className="table-scroll">
      <table className={`data-table sdl-sumda__table sdl-rekap__tabel ${kelas}`}>
        <caption className="sdl-sumda__sr">{judul}</caption>
        {children}
      </table>
    </div>
  )
}
