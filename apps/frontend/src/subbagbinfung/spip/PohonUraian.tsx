import type { Ringkasan, Caps, Pilihan } from './tipe'

export function PohonUraian({
  ring,
  caps,
  pilih,
  onPilih,
  onMaster,
}: {
  ring: Ringkasan | null
  caps: Caps
  pilih: Pilihan | null
  onPilih: (p: Pilihan) => void
  onMaster: () => void
}) {
  if (!ring) return <p className="sdl-sumda__muted sdl-spip__kosong">Memuat…</p>
  if (ring.uraian.length === 0)
    return (
      <div className="sdl-sumda__empty sdl-spip__kosong">
        <strong>Daftar uraian belum diisi.</strong>{' '}
        {caps.canMaster ? (
          <button type="button" className="sdl-sumda__link" onClick={onMaster}>
            Isi daftar uraian
          </button>
        ) : (
          'Daftar uraian diisi oleh Kasubbagbinfung.'
        )}
      </div>
    )
  return (
    <div className="table-scroll">
      <table className="data-table sdl-sumda__table sdl-spip__tabel">
        <caption className="sdl-sumda__sr">
          Uraian dan butir SPIP {ring.organisasi.nama} tahun {ring.tahun}
        </caption>
        <thead>
          <tr>
            <th>Uraian / butir</th>
            <th className="is-num">Kegiatan</th>
            <th className="is-num">Berkas</th>
          </tr>
        </thead>
        {ring.uraian.map((u) => (
          <tbody key={u.id}>
            <tr className="sdl-spip__uraian">
              <th scope="rowgroup" colSpan={3}>
                <span className="sdl-spip__kode">{u.kode}</span> {u.judul}
                {!u.aktif && <span className="sdl-spip__nonaktif">nonaktif</span>}
              </th>
            </tr>
            {u.butir.length === 0 ? (
              <tr>
                <td colSpan={3} className="sdl-sumda__muted sdl-spip__butir">
                  Belum ada butir.
                </td>
              </tr>
            ) : (
              u.butir.map((b) => {
                const aktif = pilih?.butir.id === b.id
                return (
                  <tr key={b.id} className={aktif ? 'is-pilih' : undefined}>
                    <td className="sdl-spip__butir">
                      <button
                        type="button"
                        className="sdl-spip__pilihbutir"
                        aria-pressed={aktif}
                        onClick={() => onPilih({ uraian: u, butir: b })}
                      >
                        <span className="sdl-spip__nomor">{b.nomor}</span>
                        <span>
                          {b.teks}
                          {!b.aktif && <span className="sdl-spip__nonaktif">nonaktif</span>}
                        </span>
                      </button>
                    </td>
                    <td className="is-num sdl-sumda__mono">{b.jumlahKegiatan}</td>
                    <td className="is-num sdl-sumda__mono">{b.jumlahBerkas}</td>
                  </tr>
                )
              })
            )}
          </tbody>
        ))}
      </table>
    </div>
  )
}
