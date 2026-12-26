import { useState } from 'react'
import { Shade, tgl } from '../SumdaBersama'
import type { Cuti } from './tipe'
import { hariIniWib, hariKerja } from './format'

export function SelesaiCuti({
  c,
  onClose,
  onSubmit,
}: {
  c: Cuti
  onClose: () => void
  onSubmit: (extra: Record<string, unknown>) => Promise<void>
}) {
  const hari = hariIniWib()
  const batas = c.tanggalSelesai < hari ? c.tanggalSelesai : hari
  const [kembali, setKembali] = useState(batas)
  const [manual, setManual] = useState('')
  const [error, setError] = useState('')
  const lebihAwal = kembali !== c.tanggalSelesai
  return (
    <Shade onClose={onClose} label="Tandai cuti selesai">
      <form
        className="sdl-sumda__form"
        onSubmit={(e) => {
          e.preventDefault()
          if (kembali < c.tanggalMulai || kembali > batas) {
            setError(`Hari terakhir harus antara ${tgl(c.tanggalMulai)} dan ${tgl(batas)}.`)
            return
          }
          if (lebihAwal && manual !== '' && (Number(manual) < 1 || Number(manual) > c.jumlahHari)) {
            setError(`Jumlah hari 1–${c.jumlahHari}.`)
            return
          }
          void onSubmit(
            lebihAwal ? { tanggalKembali: kembali, ...(manual !== '' ? { jumlahHari: Number(manual) } : {}) } : {},
          )
        }}
      >
        <header>
          <span className="sdl-progar__eyebrow">CUTI &amp; PERIZINAN</span>
          <h2>Tandai selesai</h2>
          <p>Isi hari terakhir cuti yang benar-benar dijalani bila personel kembali lebih awal.</p>
        </header>
        <div className="sdl-progar__fields sdl-sumda__grid">
          <label>
            <span>Hari terakhir cuti</span>
            <input
              type="date"
              min={c.tanggalMulai}
              max={batas}
              value={kembali}
              onChange={(e) => setKembali(e.target.value)}
            />
          </label>
          <label>
            <span>Jumlah hari (opsional)</span>
            <input
              type="number"
              min={1}
              max={c.jumlahHari}
              inputMode="numeric"
              disabled={!lebihAwal}
              placeholder={`Otomatis: ${lebihAwal ? Math.min(hariKerja(c.tanggalMulai, kembali), c.jumlahHari) : c.jumlahHari}`}
              value={lebihAwal ? manual : ''}
              onChange={(e) => setManual(e.target.value.replace(/\D/g, ''))}
            />
            <small>Hanya bila kembali lebih awal; tidak melebihi {c.jumlahHari} hari yang disetujui.</small>
          </label>
        </div>
        {error && (
          <p className="sdl-progar__error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" onClick={onClose}>
            Kembali
          </button>
          <button type="submit" className="btn primary">
            Tandai selesai
          </button>
        </footer>
      </form>
    </Shade>
  )
}
