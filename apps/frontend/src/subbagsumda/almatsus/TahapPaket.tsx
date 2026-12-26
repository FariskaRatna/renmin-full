import { useState } from 'react'
import type { PaketMini, Persiapan, Pemilihan, Kontrak, Pelaksanaan, SerahTerima, TahapSelesai } from './tipe'
import { TAHAP, TAHAP_PENDEK } from './bersama'
import { LembarPersiapan } from './LembarPersiapan'
import { LembarPemilihan } from './LembarPemilihan'
import { LembarKontrak } from './LembarKontrak'
import { LembarPelaksanaan } from './LembarPelaksanaan'
import { LembarSerahTerima } from './LembarSerahTerima'

export function TahapPaket({
  p,
  persiapan,
  pemilihan,
  kontrak,
  pelaksanaan,
  serahTerima,
  tahapSelesai,
  kelola,
  onChanged,
}: {
  p: PaketMini
  persiapan: Persiapan
  pemilihan: Pemilihan
  kontrak: Kontrak
  pelaksanaan: Pelaksanaan
  serahTerima: SerahTerima
  tahapSelesai: TahapSelesai[]
  kelola: boolean
  onChanged: () => void
}) {
  const selesaiPaket = p.status === 'Selesai'
  const [pilih, setPilih] = useState(selesaiPaket ? 4 : p.tahap)
  const boleh = kelola && p.status !== 'Dibatalkan'
  const lewat = (i: number) => selesaiPaket || i < p.tahap
  return (
    <>
      <ol className="sdl-r5h51__tahap" aria-label="Tahapan paket — pilih untuk melihat isiannya">
        {TAHAP.map((t, i) => {
          const s = lewat(i) ? 'lewat' : i === p.tahap ? 'aktif' : ''
          return (
            <li key={t}>
              <button
                type="button"
                aria-pressed={pilih === i}
                aria-current={s === 'aktif' ? 'step' : undefined}
                className={[s && `is-${s}`, pilih === i && 'is-pilih'].filter(Boolean).join(' ')}
                onClick={() => setPilih(i)}
              >
                <small>
                  {String(i + 1).padStart(2, '0')}
                  <span className="sdl-r5h51__lebar-saja"> / 05</span>
                </small>
                <strong>
                  <span className="sdl-r5h51__lebar-saja">{t}</span>
                  <span className="sdl-r5h51__hp-saja" aria-hidden="true">
                    {TAHAP_PENDEK[i]}
                  </span>
                </strong>
                <em>
                  {lewat(i) ? 'Selesai' : i === p.tahap ? 'Aktif' : 'Belum'}
                  {i === 0 && !lewat(0) && ` · ${persiapan.jumlahLengkap}/${persiapan.jumlahButir}`}
                  {i === 1 && p.tahap === 1 && !lewat(1) && ` · ${pemilihan.jumlahLengkap}/${pemilihan.jumlahButir}`}
                  {i === 2 && p.tahap === 2 && !lewat(2) && ` · ${kontrak.jumlahLengkap}/${kontrak.jumlahButir}`}
                  {i === 3 &&
                    p.tahap === 3 &&
                    !lewat(3) &&
                    ` · ${pelaksanaan.jumlahLengkap}/${pelaksanaan.jumlahButir}`}
                  {i === 4 && p.tahap === 4 && !lewat(4) && ` · ${serahTerima.lengkap ? 1 : 0}/1`}
                </em>
              </button>
            </li>
          )
        })}
      </ol>
      <p className="sdl-sumda__rule">
        Progres dihitung otomatis: 20% per tahap yang selesai; di Persiapan 5% per butir yang lengkap, di Pemilihan 10%
        per jenis dokumen (kualifikasi, penawaran); di Kontrak 5% per butir; di Pelaksanaan 5% kick off, 5% rapat
        pengendalian, dan sampai 10% sesuai termin yang sudah ber-BAST; di Serah Terima 10% saat BAST diunggah, 100%
        saat ditandai selesai. Sekarang {p.fisik}%.
      </p>
      {p.status === 'Dibatalkan' && (
        <p className="sdl-sumda__notice">Paket dibatalkan: isian tahap tidak bisa diubah.</p>
      )}
      {pilih === 0 ? (
        <LembarPersiapan p={p} d={persiapan} ts={tahapSelesai[0]} boleh={boleh} onChanged={onChanged} />
      ) : pilih === 1 ? (
        <LembarPemilihan p={p} d={pemilihan} ts={tahapSelesai[1]} boleh={boleh} onChanged={onChanged} />
      ) : pilih === 2 ? (
        <LembarKontrak p={p} d={kontrak} ts={tahapSelesai[2]} boleh={boleh} onChanged={onChanged} />
      ) : pilih === 3 ? (
        <LembarPelaksanaan p={p} d={pelaksanaan} ts={tahapSelesai[3]} boleh={boleh} onChanged={onChanged} />
      ) : (
        <LembarSerahTerima p={p} d={serahTerima} boleh={boleh} onChanged={onChanged} />
      )}
    </>
  )
}
