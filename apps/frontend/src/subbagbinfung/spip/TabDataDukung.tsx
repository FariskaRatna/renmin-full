import { useState, useCallback, useEffect, useMemo } from 'react'
import { TidakTersedia } from '../../subbagsumda/SumdaBersama'
import type { Caps, NavSpip, Org, Ringkasan, Pilihan } from './tipe'
import { api, enc } from './api'
import { PohonUraian } from './PohonUraian'
import { PanelKegiatan } from './PanelKegiatan'

export function TabDataDukung({
  caps,
  tahun,
  orgId,
  onNavigate,
  onLost,
}: {
  caps: Caps
  tahun: number
  orgId?: string
  onNavigate: NavSpip
  onLost: () => void
}) {
  const [orgs, setOrgs] = useState<Org[] | null>(null)
  const [tahunAda, setTahunAda] = useState<number[]>([])
  const [ring, setRing] = useState<Ringkasan | null>(null)
  const [error, setError] = useState('')
  const [pilih, setPilih] = useState<Pilihan | null>(null)
  const gagalMuat = useCallback(
    (e: unknown) => {
      if (e instanceof TidakTersedia) onLost()
      else setError((e as Error).message)
    },
    [onLost],
  )
  useEffect(() => {
    api<{ items: Org[] }>('/organisasi?nonaktif=1')
      .then((r) => setOrgs(r.items))
      .catch(gagalMuat)
    api<{ items: number[] }>('/tahun')
      .then((r) => setTahunAda(r.items))
      .catch(gagalMuat)
  }, [gagalMuat])
  const org = orgs?.find((o) => o.id === orgId) ?? orgs?.find((o) => o.aktif) ?? orgs?.[0]
  const muatRingkasan = useCallback(async () => {
    if (!org) return
    try {
      setRing(await api<Ringkasan>(`/ringkasan?tahun=${tahun}&organisasi=${enc(org.id)}`))
      setError('')
    } catch (e) {
      gagalMuat(e)
    }
  }, [org, tahun, gagalMuat])
  useEffect(() => {
    setRing(null)
    void muatRingkasan()
  }, [muatRingkasan])
  useEffect(() => {
    setPilih((p) => {
      if (!p || !ring) return p
      for (const u of ring.uraian) for (const b of u.butir) if (b.id === p.butir.id) return { uraian: u, butir: b }
      return null
    })
  }, [ring])
  useEffect(() => {
    setPilih(null)
  }, [tahun, org?.id])
  const daftarTahun = useMemo(
    () =>
      [...new Set([...tahunAda, caps.tahunBerjalan + 1, caps.tahunBerjalan, caps.tahunBerjalan - 1, tahun])]
        .filter((t) => t >= caps.tahunMin && t <= caps.tahunMax)
        .sort((a, b) => b - a),
    [tahunAda, caps, tahun],
  )
  if (orgs === null)
    return (
      <p className={error ? 'sdl-progar__error' : 'sdl-sumda__muted'} role={error ? 'alert' : undefined}>
        {error || 'Memuat…'}
      </p>
    )
  if (orgs.length === 0)
    return (
      <div className="panel sdl-sumda__notice" role="note">
        <strong>Daftar organisasi belum diisi.</strong>
        <p>
          {caps.canMaster
            ? 'Isi organisasi (Bag, Dit, Profos) dan daftar uraian lebih dulu.'
            : 'Daftar organisasi dan uraian diisi oleh Kasubbagbinfung.'}
        </p>
        {caps.canMaster && (
          <p>
            <button type="button" className="btn primary" onClick={() => onNavigate({ tab: 'master' })}>
              Buka daftar uraian &amp; organisasi
            </button>
          </p>
        )}
      </div>
    )
  const grup = caps.jenisOrganisasi
    .map((j) => ({ ...j, items: orgs.filter((o) => o.jenis === j.kode) }))
    .filter((g) => g.items.length > 0)
  return (
    <>
      <div className="sdl-sumda__toolbar sdl-spip__pemilih">
        <label>
          <span>Tahun</span>
          <select
            className="sdl-sumda__mono"
            value={tahun}
            onChange={(e) => onNavigate({ tab: e.target.value, recordID: org?.id })}
          >
            {daftarTahun.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="sdl-spip__org">
          <span>Organisasi</span>
          <select value={org?.id ?? ''} onChange={(e) => onNavigate({ tab: String(tahun), recordID: e.target.value })}>
            {grup.map((g) => (
              <optgroup key={g.kode} label={g.label}>
                {g.items.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nama}
                    {o.aktif ? '' : ' (nonaktif)'}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <p className="sdl-progar__error" role="alert">
          {error}
        </p>
      )}
      <div className={`sdl-spip__grid${pilih ? ' is-pilih' : ''}`}>
        <div className="panel table-panel sdl-spip__pohon">
          <PohonUraian
            ring={ring}
            caps={caps}
            pilih={pilih}
            onPilih={setPilih}
            onMaster={() => onNavigate({ tab: 'master' })}
          />
        </div>
        {pilih && ring && (
          <PanelKegiatan
            key={`${ring.tahun}:${ring.organisasi.id}:${pilih.butir.id}`}
            caps={caps}
            ring={ring}
            pilih={pilih}
            onTutup={() => setPilih(null)}
            onBerubah={() => void muatRingkasan()}
            onLost={onLost}
          />
        )}
      </div>
    </>
  )
}
