import { type Pratinjau, waktu, bisaPratinjau, TIPE, ukuran } from '../BinfungBersama'
import { tgl } from '../../subbagsumda/SumdaBersama'
import type { Tahap, Dok, Caps, Dialog } from './tipe'
import { useMenu } from './menu'
import { urutLampiran, urlBerkas } from './format'

export function TabelTahapan({
  tahapan,
  p,
  caps,
  kelola,
  onDialog,
  onPreview,
}: {
  tahapan: Tahap[]
  p: Dok
  caps: Caps
  kelola: boolean
  onDialog: (d: Dialog) => void
  onPreview: (x: Pratinjau) => void
}) {
  const m = useMenu()
  return (
    <div className="table-scroll">
      <table className="data-table sdl-sumda__table sdl-r5h38__tabel">
        <thead>
          <tr>
            <th>Tanggal</th>
            <th>Tahapan</th>
            <th>Lampiran</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          {tahapan.map((t) => {
            const bisa = kelola && !t.ditarik
            const kurang =
              t.jenis === 'rapat'
                ? caps.opsi.jenisLampiran.filter((o) => !t.lampiran.some((l) => !l.ditarik && l.jenis === o.kode))
                : []
            const lamp = urutLampiran(t, caps)
            return (
              <tr key={t.id} className={`is-${t.jenis}${t.ditarik ? ' is-ditarik' : ''}`}>
                <td className="sdl-sumda__mono sdl-r5h38__tgl">{tgl(t.tanggal)}</td>
                <td>
                  <div className="sdl-r5h38__sel">
                    <span className="sdl-r5h38__jenis">{t.jenisLabel}</span>
                    <strong className="sdl-r5h38__namatahap">{t.nama}</strong>
                    {t.ditarik && <span className="sdl-r5h38__ditarik">Dihapus</span>}
                    {t.catatan && <p className="sdl-r5h38__pre sdl-r5h38__catatan">{t.catatan}</p>}
                    <small className="sdl-sumda__sub">
                      Dicatat {waktu(t.createdAt)}
                      {t.createdByName && ` oleh ${t.createdByName}`}
                    </small>
                    {t.ditarik && (
                      <p className="sdl-r5h38__alasan">
                        Dihapus {waktu(t.ditarikAt)}
                        {t.ditarikByName && ` oleh ${t.ditarikByName}`}
                        {t.ditarikAlasan ? ` — ${t.ditarikAlasan}` : ' (tanpa alasan)'}
                      </p>
                    )}
                  </div>
                </td>
                <td>
                  <div className="sdl-r5h38__sel">
                    {lamp.length === 0 ? (
                      <span className="sdl-sumda__muted">Belum ada lampiran</span>
                    ) : (
                      <ul className="sdl-r5h38__berkaslist" aria-label={`Lampiran ${t.nama}`}>
                        {lamp.map((l) => {
                          const v = l.versiTerbaru
                          const url = urlBerkas(m.path, p.id, t.id, l.id, v.versi)
                          return (
                            <li key={l.id} className={l.ditarik ? 'is-ditarik' : ''}>
                              {l.jenisLabel && <span className="sdl-r5h38__jenislamp">{l.jenisLabel}</span>}
                              {bisaPratinjau(v) ? (
                                <button
                                  type="button"
                                  className="sdl-sumda__link"
                                  onClick={() =>
                                    onPreview({ url, name: v.filename, title: `${v.filename} (v${v.versi})` })
                                  }
                                >
                                  {v.filename}
                                </button>
                              ) : (
                                <a className="sdl-sumda__link" href={url} download>
                                  {v.filename}
                                </a>
                              )}{' '}
                              <button
                                type="button"
                                className="sdl-r5h38__vbtn"
                                title="Riwayat versi"
                                aria-label={`Riwayat versi ${v.filename}, versi ${v.versi} dari ${l.jumlahVersi}`}
                                onClick={() => onDialog({ k: 'versi', t, l })}
                              >
                                v{v.versi}
                              </button>
                              <span className="sdl-sumda__muted">
                                {' '}
                                · {TIPE[v.tipe ?? 'pdf']?.label ?? v.tipe} · {ukuran(v.size)}
                              </span>
                              {l.ditarik && (
                                <span className="sdl-r5h38__alasan">
                                  {' '}
                                  · Dihapus {waktu(l.ditarikAt)}
                                  {l.ditarikAlasan ? ` — ${l.ditarikAlasan}` : ''}
                                </span>
                              )}
                            </li>
                          )
                        })}
                      </ul>
                    )}
                    {t.jenis === 'rapat' && !t.ditarik && (
                      <small className="sdl-r5h38__kelengkapan">
                        {kurang.length === 0
                          ? 'Semua jenis lampiran rapat sudah ada.'
                          : `Belum ada: ${kurang.map((o) => o.label).join(', ')}.`}
                      </small>
                    )}
                  </div>
                </td>
                <td className="sdl-r5h38__aksisel">
                  <span className="sdl-r5h38__aksi">
                    {bisa && (
                      <button
                        type="button"
                        className="btn"
                        aria-label={`Edit tahapan ${t.nama}`}
                        onClick={() => onDialog({ k: 'tahap', t })}
                      >
                        Edit
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn"
                      aria-label={`Riwayat revisi tahapan ${t.nama}`}
                      onClick={() => onDialog({ k: 'revisi', t })}
                    >
                      Riwayat revisi
                    </button>
                    {bisa && (
                      <button
                        type="button"
                        className="btn sdl-progar__danger"
                        aria-label={`Hapus tahapan ${t.nama}`}
                        onClick={() => onDialog({ k: 'tarikTahap', t })}
                      >
                        Hapus
                      </button>
                    )}
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
