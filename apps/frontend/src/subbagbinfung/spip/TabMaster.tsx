import { useState, useCallback, useEffect } from 'react'
import { TidakTersedia } from '../../subbagsumda/SumdaBersama'
import { showToast } from '../../umum/UIFeedback'
import type { Caps, Org, Uraian, DialogMaster } from './tipe'
import { api, MUAT_ULANG, enc } from './api'
import { kode } from './format'
import { DialogIsian, HapusMaster } from './DialogMaster'

export function TabMaster({ caps, onLost }: { caps: Caps; onLost: () => void }) {
  const [orgs, setOrgs] = useState<Org[] | null>(null)
  const [uraian, setUraian] = useState<Uraian[] | null>(null)
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<DialogMaster | null>(null)
  const muat = useCallback(async () => {
    try {
      const [o, u] = await Promise.all([
        api<{ items: Org[] }>('/organisasi?nonaktif=1'),
        api<{ items: Uraian[] }>('/uraian?nonaktif=1'),
      ])
      setOrgs(o.items)
      setUraian(u.items)
      setError('')
    } catch (e) {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    }
  }, [onLost])
  useEffect(() => {
    void muat()
  }, [muat])
  const selesai = () => {
    setDialog(null)
    void muat()
  }
  const gagal = (e: unknown) => {
    showToast((e as Error).message, 'error')
    if (MUAT_ULANG.includes(kode(e))) selesai()
  }
  async function sakelar(path: string, aktif: boolean, version: number, label: string) {
    try {
      await api(path, 'PATCH', { aktif, version })
      showToast(`${label} ${aktif ? 'diaktifkan' : 'dinonaktifkan'}.`)
      void muat()
    } catch (e) {
      gagal(e)
    }
  }
  const jenisLabel = (k: string) => caps.jenisOrganisasi.find((j) => j.kode === k)?.label ?? k
  return (
    <>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      <p className="sdl-sumda__muted sdl-spip__catatan">
        Organisasi dan uraian dipakai bersama untuk semua tahun. Yang sudah dipakai kegiatan tidak bisa dihapus, hanya
        dinonaktifkan; data lamanya tetap tampil. Perubahan teks uraian atau butir juga tampil pada data tahun
        sebelumnya.
      </p>
      <section className="panel sdl-sumda__block" aria-labelledby="spip-org-h">
        <header>
          <h2 id="spip-org-h">Organisasi</h2>
          <span className="sdl-r5h38__alat">
            <button type="button" className="btn primary" onClick={() => setDialog({ k: 'org', o: null })}>
              Tambah organisasi
            </button>
          </span>
        </header>
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table">
            <thead>
              <tr>
                <th>Nama</th>
                <th>Jenis</th>
                <th className="is-num">Urutan</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {orgs === null ? (
                <tr>
                  <td colSpan={5} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              ) : orgs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="sdl-sumda__empty">
                    <strong>Belum ada organisasi.</strong> Tambahkan Bag, Dit, atau Profos.
                  </td>
                </tr>
              ) : (
                orgs.map((o) => (
                  <tr key={o.id} className={o.aktif ? undefined : 'is-ditarik'}>
                    <td>{o.nama}</td>
                    <td>{jenisLabel(o.jenis)}</td>
                    <td className="is-num sdl-sumda__mono">{o.urutan}</td>
                    <td>{o.aktif ? 'Aktif' : <span className="sdl-spip__nonaktif">nonaktif</span>}</td>
                    <td className="sdl-r5h38__aksisel">
                      <span className="sdl-r5h38__aksi">
                        <button
                          type="button"
                          className="btn"
                          aria-label={`Ubah ${o.nama}`}
                          onClick={() => setDialog({ k: 'org', o })}
                        >
                          Ubah
                        </button>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => void sakelar(`/organisasi/${enc(o.id)}`, !o.aktif, o.version, o.nama)}
                        >
                          {o.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                        <button
                          type="button"
                          className="btn sdl-progar__danger"
                          aria-label={`Hapus ${o.nama}`}
                          onClick={() =>
                            setDialog({
                              k: 'hapus',
                              label: o.nama,
                              path: `/organisasi/${enc(o.id)}?version=${o.version}`,
                            })
                          }
                        >
                          Hapus
                        </button>
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel sdl-sumda__block" aria-labelledby="spip-uraian-h">
        <header>
          <h2 id="spip-uraian-h">Uraian dan butir</h2>
          <span className="sdl-r5h38__alat">
            <button type="button" className="btn primary" onClick={() => setDialog({ k: 'uraian', u: null })}>
              Tambah uraian
            </button>
          </span>
        </header>
        <div className="table-scroll">
          <table className="data-table sdl-sumda__table sdl-spip__tabel">
            <thead>
              <tr>
                <th>Uraian / butir</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            {uraian === null ? (
              <tbody>
                <tr>
                  <td colSpan={3} className="sdl-sumda__muted">
                    Memuat…
                  </td>
                </tr>
              </tbody>
            ) : uraian.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={3} className="sdl-sumda__empty">
                    <strong>Belum ada uraian.</strong> Tambahkan uraian (mis. 1.1), lalu butir di bawahnya (1, 2, 3).
                  </td>
                </tr>
              </tbody>
            ) : (
              uraian.map((u) => (
                <tbody key={u.id}>
                  <tr className={`sdl-spip__uraian${u.aktif ? '' : ' is-ditarik'}`}>
                    <th scope="rowgroup">
                      <span className="sdl-spip__kode">{u.kode}</span> {u.judul}
                    </th>
                    <td>{u.aktif ? 'Aktif' : <span className="sdl-spip__nonaktif">nonaktif</span>}</td>
                    <td className="sdl-r5h38__aksisel">
                      <span className="sdl-r5h38__aksi">
                        {u.aktif && (
                          <button
                            type="button"
                            className="btn"
                            aria-label={`Tambah butir di ${u.kode}`}
                            onClick={() => setDialog({ k: 'butir', u, b: null })}
                          >
                            + Butir
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn"
                          aria-label={`Ubah uraian ${u.kode}`}
                          onClick={() => setDialog({ k: 'uraian', u })}
                        >
                          Ubah
                        </button>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => void sakelar(`/uraian/${enc(u.id)}`, !u.aktif, u.version, `Uraian ${u.kode}`)}
                        >
                          {u.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                        <button
                          type="button"
                          className="btn sdl-progar__danger"
                          aria-label={`Hapus uraian ${u.kode}`}
                          onClick={() =>
                            setDialog({
                              k: 'hapus',
                              label: `Uraian ${u.kode}`,
                              path: `/uraian/${enc(u.id)}?version=${u.version}`,
                            })
                          }
                        >
                          Hapus
                        </button>
                      </span>
                    </td>
                  </tr>
                  {u.butir.map((b) => (
                    <tr key={b.id} className={b.aktif ? undefined : 'is-ditarik'}>
                      <td className="sdl-spip__butir">
                        <span className="sdl-spip__pilihbutir is-statis">
                          <span className="sdl-spip__nomor">{b.nomor}</span>
                          <span>{b.teks}</span>
                        </span>
                      </td>
                      <td>{b.aktif ? 'Aktif' : <span className="sdl-spip__nonaktif">nonaktif</span>}</td>
                      <td className="sdl-r5h38__aksisel">
                        <span className="sdl-r5h38__aksi">
                          <button
                            type="button"
                            className="btn"
                            aria-label={`Ubah butir ${u.kode} nomor ${b.nomor}`}
                            onClick={() => setDialog({ k: 'butir', u, b })}
                          >
                            Ubah
                          </button>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => void sakelar(`/butir/${enc(b.id)}`, !b.aktif, b.version, `Butir ${b.nomor}`)}
                          >
                            {b.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                          <button
                            type="button"
                            className="btn sdl-progar__danger"
                            aria-label={`Hapus butir ${u.kode} nomor ${b.nomor}`}
                            onClick={() =>
                              setDialog({
                                k: 'hapus',
                                label: `Butir ${u.kode} nomor ${b.nomor}`,
                                path: `/butir/${enc(b.id)}?version=${b.version}`,
                              })
                            }
                          >
                            Hapus
                          </button>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              ))
            )}
          </table>
        </div>
      </section>
      {dialog?.k === 'org' && (
        <DialogIsian
          judul={dialog.o ? 'Ubah organisasi' : 'Tambah organisasi'}
          onClose={() => setDialog(null)}
          onGagal={gagal}
          onSaved={selesai}
          fields={[
            {
              k: 'nama',
              label: 'Nama',
              jenis: 'teks',
              wajib: true,
              min: 2,
              max: 150,
              hint: 'mis. Bagian Renmin, Dit Samapta',
            },
            { k: 'jenis', label: 'Jenis', jenis: 'pilih', opsi: caps.jenisOrganisasi, wajib: true },
            { k: 'urutan', label: 'Urutan tampil', jenis: 'angka', min: 0, max: 9999 },
          ]}
          awal={
            dialog.o
              ? { nama: dialog.o.nama, jenis: dialog.o.jenis, urutan: String(dialog.o.urutan) }
              : { nama: '', jenis: '', urutan: '0' }
          }
          kirim={(x) =>
            dialog.o
              ? api(`/organisasi/${enc(dialog.o.id)}`, 'PATCH', { ...x, version: dialog.o.version })
              : api('/organisasi', 'POST', x)
          }
        />
      )}
      {dialog?.k === 'uraian' && (
        <DialogIsian
          judul={dialog.u ? 'Ubah uraian' : 'Tambah uraian'}
          onClose={() => setDialog(null)}
          onGagal={gagal}
          onSaved={selesai}
          fields={[
            { k: 'kode', label: 'Kode', jenis: 'teks', wajib: true, min: 1, max: 20, hint: 'mis. 1.1' },
            {
              k: 'judul',
              label: 'Uraian',
              jenis: 'panjang',
              wajib: true,
              min: 3,
              max: 500,
              hint: dialog.u ? 'Perubahan juga tampil pada data tahun sebelumnya.' : undefined,
            },
            {
              k: 'urutan',
              label: 'Urutan tampil',
              jenis: 'angka',
              min: 0,
              max: 9999,
              hint: 'Kosongkan (0) untuk mengurutkan menurut kode.',
            },
          ]}
          awal={
            dialog.u
              ? { kode: dialog.u.kode, judul: dialog.u.judul, urutan: String(dialog.u.urutan) }
              : { kode: '', judul: '', urutan: '0' }
          }
          kirim={(x) =>
            dialog.u
              ? api(`/uraian/${enc(dialog.u.id)}`, 'PATCH', { ...x, version: dialog.u.version })
              : api('/uraian', 'POST', x)
          }
        />
      )}
      {dialog?.k === 'butir' && (
        <DialogIsian
          judul={`${dialog.b ? 'Ubah' : 'Tambah'} butir · uraian ${dialog.u.kode}`}
          onClose={() => setDialog(null)}
          onGagal={gagal}
          onSaved={selesai}
          fields={[
            { k: 'nomor', label: 'Nomor', jenis: 'angka', wajib: true, min: 1, max: 999 },
            {
              k: 'teks',
              label: 'Butir',
              jenis: 'panjang',
              wajib: true,
              min: 3,
              max: 1000,
              hint: dialog.b ? 'Perubahan juga tampil pada data tahun sebelumnya.' : undefined,
            },
          ]}
          awal={
            dialog.b
              ? { nomor: String(dialog.b.nomor), teks: dialog.b.teks }
              : { nomor: String((dialog.u.butir.at(-1)?.nomor ?? 0) + 1), teks: '' }
          }
          kirim={(x) =>
            dialog.b
              ? api(`/butir/${enc(dialog.b.id)}`, 'PATCH', { ...x, version: dialog.b.version })
              : api(`/uraian/${enc(dialog.u.id)}/butir`, 'POST', x)
          }
        />
      )}
      {dialog?.k === 'hapus' && (
        <HapusMaster
          label={dialog.label}
          onClose={() => setDialog(null)}
          onGagal={gagal}
          onSaved={selesai}
          kirim={() => api(dialog.path, 'DELETE')}
        />
      )}
    </>
  )
}
