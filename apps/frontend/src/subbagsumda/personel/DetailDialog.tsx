import { useState, useEffect, type ReactNode } from 'react'
import { UUID_RE, tgl, Shade } from '../SumdaBersama'
import { JENIS_CUTI } from '../SumdaCuti'
import type { Personel, Caps } from './tipe'
import { api } from './api'
import { tglIsi, StatusBadge, isi, TahapBadge, sisaTeks } from './Komponen'
import { SL_KOLOM, JENIS_KARIER_LABEL } from './konstanta'

export function DetailDialog({
  p,
  caps,
  onClose,
  onEdit,
  onArchive,
}: {
  p: Personel
  caps: Caps | null
  onClose: () => void
  onEdit: (full: Personel) => void
  onArchive: () => void
}) {
  const [full, setFull] = useState<Personel | null>(null)
  useEffect(() => {
    if (!UUID_RE.test(p.id)) return
    api<{ item: Personel }>(`/personel/${encodeURIComponent(p.id)}`)
      .then((r) => setFull(r.item))
      .catch(() => setFull({ ...p, riwayatKarier: [] }))
  }, [p])
  const x = full ?? p
  const riwayat = full ? (full.riwayatKarier ?? []) : null
  const diklat = full?.riwayatDiklat ?? []
  const kompetensi = full?.kompetensi ?? []
  const cuti = full?.cutiTahunIni ?? null
  const arsip = full && Array.isArray(full.arsip) ? full.arsip : null
  const rows: [string, ReactNode][] = [
    [x.nip ? 'NIP' : 'NRP', <span className="sdl-sumda__mono">{x.nip || x.nrp || '—'}</span>],
    ['Jenis', x.jenis || 'Belum diisi'],
    ['Pangkat / golongan', x.pangkatLabel || '—'],
    ['Jabatan', x.jabatan || '—'],
    ['Nivelering', x.nivelering || '—'],
    ['Bagian', x.bagian || '—'],
    ['Status (penugasan)', x.statusPenugasan || '—'],
    ['Jabatan lama', x.jabatanLama || '—'],
    ['TMT pangkat pertama', tglIsi(x.tmtPangkatPertama)],
    [
      'Tanggal pensiun',
      <span className="sdl-sumda__mono">{x.tanggalPensiun ? tgl(x.tanggalPensiun) : 'Belum diisi'}</span>,
    ],
    ['Status', <StatusBadge status={x.status} />],
  ]
  const sl = SL_KOLOM.filter(([k]) => x[k])
    .map(([k, label]) => `${label}: ${x[k]}`)
    .join(' · ')
  const kepegawaian: [string, ReactNode][] = full
    ? [
        ['Tanggal lahir', tglIsi(full.tanggalLahir)],
        ['Tanda', isi(full.tanda)],
        ['Agama', isi(full.agama)],
        ['Status pernikahan', isi(full.statusPernikahan)],
        ['Pangkat pertama', isi(full.pangkatPertamaLabel || full.pangkatPertama)],
        ['TMT pangkat terakhir', tglIsi(full.tmtPangkatTerakhir)],
        ['TMT MDS', tglIsi(full.tmtMds)],
        ['TMT pangkat perwira', tglIsi(full.tmtPangkatPerwira)],
        ['Tahun dikpol', full.tahunDikpol ? <span className="sdl-sumda__mono">{full.tahunDikpol}</span> : '—'],
        [
          'Lama dinas',
          full.lamaDinas !== null && full.lamaDinas !== undefined ? (
            <span className="sdl-sumda__mono">{full.lamaDinas} tahun</span>
          ) : (
            '—'
          ),
        ],
        ['Dikpol pertama', isi(full.dikpolPertama)],
        ['Dikbang akhir', isi(full.dikbangAkhir)],
        ['Dikum', isi(full.dikum)],
        ['Status dikum', isi(full.dikumStatus)],
        ['Akreditasi dikum', isi(full.dikumAkreditasi)],
        ['Dikjur', isi(full.dikjur)],
        [
          'Percepatan UKP dipakai',
          [full.percepatanDikjurDipakai && 'Dikjur', full.percepatanIjazahDipakai && 'Ijazah']
            .filter(Boolean)
            .join(', ') || '—',
        ],
        ['TMT KGB', tglIsi(full.tmtKgb)],
        ['KGB (MKG)', isi(full.kgb)],
        ['Satyalancana', sl || '—'],
        ['Tanda kehormatan', isi(full.tandaKehormatan)],
      ]
    : []
  return (
    <Shade onClose={onClose} label={`Detail ${x.nama}`}>
      <header>
        <span className="sdl-progar__eyebrow">MASTER PERSONEL</span>
        <h2>{x.nama}</h2>
      </header>
      {x.tahap && (
        <p className="sdl-sumda__notice is-warn">
          <TahapBadge tahap={x.tahap} /> {sisaTeks(x.sisaHari)} menuju tanggal pensiun. Pastikan administrasi pensiun
          disiapkan.
        </p>
      )}
      {x.perluDilengkapi && (
        <p className="sdl-sumda__notice">
          {x.salinan ? 'Data ini disalin dari registry lama. ' : ''}Lengkapi jenis personel dan tanggal pensiun agar
          alert pensiun berjalan.
        </p>
      )}
      <dl className="sdl-sumda__detail">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <section className="sdl-sumda__riwayat" aria-label="Data kepegawaian">
        <strong>Data kepegawaian</strong>
        {full ? (
          <dl className="sdl-sumda__detail">
            {kepegawaian.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="sdl-sumda__muted">Memuat…</p>
        )}
      </section>
      <section className="sdl-sumda__riwayat" aria-label="Riwayat karier dan mutasi">
        <strong>Riwayat karier &amp; mutasi</strong>
        {riwayat === null ? (
          <p className="sdl-sumda__muted">Memuat…</p>
        ) : riwayat.length === 0 ? (
          <p className="sdl-sumda__muted">Belum ada pengajuan.</p>
        ) : (
          <ol>
            {riwayat.map((r) => (
              <li key={r.id}>
                <span className="sdl-sumda__mono">{tgl(r.tanggalEfektif || r.tanggalUsulan)}</span>
                <span>
                  {JENIS_KARIER_LABEL[r.jenis] ?? r.jenis} · {r.ringkas}
                </span>
                <span className="sdl-sumda__muted">{r.status}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
      {riwayat !== null && (
        <section className="sdl-sumda__riwayat" aria-label="Riwayat diklat">
          <strong>Riwayat diklat</strong>
          {diklat.length === 0 ? (
            <p className="sdl-sumda__muted">Belum pernah tercatat sebagai peserta.</p>
          ) : (
            <ol>
              {diklat.map((r) => (
                <li key={r.pesertaId}>
                  <span className="sdl-sumda__mono">{r.tanggalMulai ? tgl(r.tanggalMulai) : '—'}</span>
                  <span>
                    {r.nama} · {r.jenis}
                  </span>
                  <span className="sdl-sumda__muted">{r.status === 'Selesai' ? r.hasil : r.status}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
      {riwayat !== null && (
        <section className="sdl-sumda__riwayat" aria-label="Kompetensi">
          <strong>Kompetensi</strong>
          {kompetensi.length === 0 ? (
            <p className="sdl-sumda__muted">Belum ada kompetensi tercatat.</p>
          ) : (
            <ol>
              {kompetensi.map((k) => (
                <li key={k.id}>
                  <span className="sdl-sumda__mono">{k.berlakuSampai ? tgl(k.berlakuSampai) : 'Tanpa batas'}</span>
                  <span>
                    {k.nama} · {k.kategori}
                  </span>
                  <span className={k.tahap ? 'sdl-sumda__flag' : 'sdl-sumda__muted'}>
                    {k.tahap === 'KEDALUWARSA' ? 'Kedaluwarsa' : (k.tahap ?? '')}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
      {cuti && (
        <section className="sdl-sumda__riwayat" aria-label="Cuti tahun ini">
          <strong>
            Cuti {cuti.tahun} · jatah tahunan terpakai {cuti.terpakai} dari {cuti.jatah}, sisa {cuti.sisa}
            {cuti.dalamProses ? ` (${cuti.dalamProses} hari dalam proses)` : ''}
          </strong>
          {cuti.items.length === 0 ? (
            <p className="sdl-sumda__muted">Belum ada cuti tahun ini.</p>
          ) : (
            <ol>
              {cuti.items.map((c) => (
                <li key={c.id}>
                  <span className="sdl-sumda__mono">{tgl(c.tanggalMulai)}</span>
                  <span>
                    {JENIS_CUTI[c.jenis] ?? c.jenis} · {c.jumlahHari} hari
                  </span>
                  <span className="sdl-sumda__muted">{c.status}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
      {riwayat !== null && arsip !== null && (
        <section className="sdl-sumda__riwayat" aria-label="Arsip dokumen">
          <strong>Arsip dokumen</strong>
          {arsip.length === 0 ? (
            <p className="sdl-sumda__muted">Belum ada arsip dokumen yang menautkan personel ini.</p>
          ) : (
            <ol>
              {arsip.map((a) => (
                <li key={a.id}>
                  <span className="sdl-sumda__mono">{tgl(a.tanggal)}</span>
                  <span>
                    {a.perihal}
                    {a.nomor ? ` · ${a.nomor}` : ''}
                    {a.kerahasiaan === 'TERBATAS' ? ' · Terbatas' : ''}
                  </span>
                  <span className="sdl-sumda__muted">
                    {a.status}
                    {a.tahapRetensi ? ' · retensi' : ''}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
      <footer>
        {caps?.canArchive && (
          <button type="button" className="btn sdl-progar__danger" onClick={onArchive}>
            Arsipkan
          </button>
        )}
        <span className="sdl-sumda__grow" />
        <button type="button" className="btn" onClick={onClose}>
          Tutup
        </button>
        {caps?.canUpdate && (
          <button type="button" className="btn primary" disabled={!full} onClick={() => full && onEdit(full)}>
            Ubah data
          </button>
        )}
      </footer>
    </Shade>
  )
}
