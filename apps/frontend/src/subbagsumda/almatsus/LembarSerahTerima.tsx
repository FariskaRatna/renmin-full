import { useState } from 'react'
import { showToast } from '../../umum/UIFeedback'
import { tgl, SUMDA_BASE } from '../SumdaBersama'
import { LampiranPreview } from '../../umum/LampiranPreview'
import type { PaketMini, SerahTerima, VersiPel } from './tipe'
import { unduhBerkas, tandaiSelesai, TERIMA_PEL, unggahSemua, unggahPel, enc, MAKS_PEL } from './bersama'
import { KartuButir, DaftarDokumen } from './Komponen'

export function LembarSerahTerima({
  p,
  d,
  boleh,
  onChanged,
}: {
  p: PaketMini
  d: SerahTerima
  boleh: boolean
  onChanged: () => void
}) {
  const [preview, setPreview] = useState<VersiPel | null>(null)
  const selesai = p.status === 'Selesai'
  const mulai = p.tahap >= 4 || selesai
  const bisaUbah = boleh && mulai
  function buka(v: VersiPel) {
    if (['pdf', 'jpg', 'png'].includes(v.tipe)) setPreview(v)
    else unduhBerkas(p.id, v).catch((e) => showToast((e as Error).message, 'error'))
  }
  return (
    <section className="panel sdl-sumda__block sdl-r5h51__lembar" aria-labelledby="r5h51-st-h">
      <header>
        <div>
          <h2 id="r5h51-st-h">Serah Terima</h2>
          {mulai && !selesai && <span className="sdl-sumda__muted">{d.lengkap ? 1 : 0} dari 1 butir lengkap</span>}
        </div>
        {selesai ? (
          <span className="sdl-r5h51__selesai">
            Paket selesai{p.tanggalSerahTerima && ` · serah terima ${tgl(p.tanggalSerahTerima)}`}
          </span>
        ) : (
          boleh &&
          p.tahap === 4 && (
            <div className="sdl-r5h51__tandai">
              {!d.bisaSelesai && <small id="r5h51-kurang-st">Unggah BAST serah terima dulu</small>}
              <button
                type="button"
                className="btn primary"
                disabled={!d.bisaSelesai}
                aria-describedby={d.bisaSelesai ? undefined : 'r5h51-kurang-st'}
                onClick={() => void tandaiSelesai(p, 4, onChanged)}
              >
                Tandai Serah Terima selesai
              </button>
            </div>
          )
        )}
      </header>
      {p.status === 'Dibatalkan' ? (
        <p className="sdl-sumda__muted">Paket dibatalkan.</p>
      ) : !mulai ? (
        <p className="sdl-sumda__muted">Dimulai setelah tahap Pelaksanaan ditandai selesai.</p>
      ) : (
        <>
          <div className="sdl-r5h51__kartu-daftar">
            <KartuButir
              no={1}
              judul="Berita Acara Serah Terima (BAST)"
              sub={`Bisa lebih dari satu; ganti berkas menyimpan versi baru${d.dokumen.length ? ` · ${d.dokumen.length} dokumen` : ''}`}
              ok={d.lengkap}
            >
              {d.dokumenLama && d.dokumen.length === 0 && (
                <p className="sdl-r5h51__kosong-teks">BAST tercatat di tab Dokumen (data lama).</p>
              )}
              <DaftarDokumen
                docs={d.dokumen}
                onBuka={buka}
                bisa={bisaUbah}
                konteks="BAST serah terima"
                label="BAST"
                terima={TERIMA_PEL}
                onTambah={(f) => void unggahSemua(f, (x) => unggahPel(p.id, {}, x, 'serah-terima/berkas'), onChanged)}
                onGanti={(x, f) =>
                  void unggahSemua([f], (y) => unggahPel(p.id, { gantiId: x.id }, y, 'serah-terima/berkas'), onChanged)
                }
              />
            </KartuButir>
          </div>
          <p className="sdl-sumda__rule">
            BAST boleh PDF, JPG, PNG, DOCX, XLSX, atau PPTX (maks. 10 MB). Setelah BAST diunggah, tandai Serah Terima
            selesai: paket menjadi Selesai (100%) dengan tanggal serah terima hari ini.
          </p>
        </>
      )}
      {preview && (
        <LampiranPreview
          stored={{
            url: `${SUMDA_BASE}/pengadaan/${enc(p.id)}/berkas/${enc(preview.id)}`,
            name: preview.filename,
            mime: preview.tipe === 'pdf' ? 'application/pdf' : preview.tipe === 'png' ? 'image/png' : 'image/jpeg',
          }}
          maxBytes={MAKS_PEL}
          title={preview.filename}
          note="BAST serah terima paket."
          onClose={() => setPreview(null)}
        />
      )}
    </section>
  )
}
