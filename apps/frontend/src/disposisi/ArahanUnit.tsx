import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../pimpinan/arahan/api'
import { cocokPantau, TabelPantau } from '../pimpinan/arahan/PemantauanArahan'
import type { ArahanPantau } from '../pimpinan/arahan/tipe'
import { DialogPantauArahan } from './DialogPantauArahan'

/** R5H58: arahan untuk anggota unit yang tidak ditujukan ke pimpinannya sendiri; baca saja (K3-K5, K10). */
export default function ArahanUnit({ umumSaja = false }: { umumSaja?: boolean }) {
  const [data, setData] = useState<{ items: ArahanPantau[]; limited: boolean } | null>(null)
  const [galat, setGalat] = useState('')
  const [cari, setCari] = useState('')
  const [buka, setBuka] = useState<string | null>(null)
  const urutan = useRef(0)
  const muat = useCallback(async () => {
    const ini = ++urutan.current
    try {
      const d = await api<{ items: ArahanPantau[]; limited: boolean }>('/unit')
      if (ini !== urutan.current) return
      setData(d)
      setGalat('')
    } catch (e) {
      if (ini === urutan.current) setGalat(e instanceof Error ? e.message : 'Arahan unit belum dapat dimuat.')
    }
  }, [])
  useEffect(() => {
    void muat()
    return () => {
      urutan.current++
    }
  }, [muat])

  const kunci = cari.trim().toLocaleLowerCase('id-ID')
  const tampil = (data?.items ?? []).filter((x) => cocokPantau(x, kunci))
  return (
    <section className="sdl-pantau" aria-label="Arahan untuk anggota unit">
      <div className="sdl-pantau__alat">
        <p className="sdl-pantau__catatan">
          {umumSaja
            ? 'Arahan umum Kabagrenmin untuk anggota Urmin. Disposisi surat ada di Seluruh Disposisi.'
            : 'Disposisi dan arahan Kabagrenmin untuk anggota unit Anda. Yang ditujukan ke Anda ada di Disposisi Saya.'}
        </p>
        <input
          type="search"
          value={cari}
          onChange={(e) => setCari(e.target.value)}
          placeholder="Cari perihal, nomor surat, atau tujuan"
          aria-label="Cari arahan unit"
        />
      </div>
      {galat && (
        <p className="sdl-pantau__kosong" role="alert">
          {galat}{' '}
          <button type="button" className="btn" onClick={() => void muat()}>
            Coba lagi
          </button>
        </p>
      )}
      {data?.limited && <p className="sdl-pantau__catatan">Menampilkan 500 arahan terbaru.</p>}
      {!data && !galat && (
        <p className="sdl-pantau__kosong" role="status">
          Memuat arahan…
        </p>
      )}
      {data && tampil.length === 0 && (
        <p className="sdl-pantau__kosong">
          {kunci ? 'Tidak ada yang cocok dengan pencarian.' : 'Belum ada arahan untuk anggota unit.'}
        </p>
      )}
      {tampil.length > 0 && <TabelPantau items={tampil} resetKeys={[kunci]} onOpen={setBuka} />}
      {buka && <DialogPantauArahan id={buka} onClose={() => setBuka(null)} />}
    </section>
  )
}
