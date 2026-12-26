import type { Dispatch, SetStateAction } from 'react'
import type { Doc } from './tipe'

export function BilahDokumen({
  tahun,
  setTahun,
  years,
  dalgar,
  jenisOptions,
  jenisF,
  setJenisF,
  statusF,
  setStatusF,
  canSahkan,
  final,
  hanyaCek,
  setHanyaCek,
  antreCek,
  load,
  loading,
  canManage,
  add,
  mode,
}: {
  tahun: number | 'semua'
  setTahun: Dispatch<SetStateAction<number | 'semua'>>
  years: number[]
  dalgar: boolean
  jenisOptions: [string, string][]
  jenisF: string
  setJenisF: Dispatch<SetStateAction<string>>
  statusF: '' | 'proses' | 'selesai'
  setStatusF: Dispatch<SetStateAction<'' | 'proses' | 'selesai'>>
  canSahkan: boolean
  final: boolean
  hanyaCek: boolean
  setHanyaCek: Dispatch<SetStateAction<boolean>>
  antreCek: Doc[]
  load: () => Promise<void>
  loading: boolean
  canManage: boolean
  add: () => void
  mode: 'rancang' | 'final' | 'laporan' | 'revisi'
}) {
  return (
    <div className="sdl-progar__toolbar">
      <label className="sdl-progar__year">
        Filter Tahun Anggaran
        <select value={tahun} onChange={(e) => setTahun(e.target.value === 'semua' ? 'semua' : Number(e.target.value))}>
          <option value="semua">Semua tahun</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </label>
      {dalgar && jenisOptions.length > 1 && (
        <label className="sdl-progar__year">
          Jenis
          <select value={jenisF} onChange={(e) => setJenisF(e.target.value)}>
            <option value="">Semua jenis</option>
            {jenisOptions.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
      )}
      {dalgar && (
        <label className="sdl-progar__year">
          Status
          <select value={statusF} onChange={(e) => setStatusF(e.target.value as '' | 'proses' | 'selesai')}>
            <option value="">Semua</option>
            <option value="proses">Dalam proses</option>
            <option value="selesai">Selesai</option>
          </select>
        </label>
      )}
      {canSahkan && !final && (
        <label className="sdl-progar__check">
          <input type="checkbox" checked={hanyaCek} onChange={(e) => setHanyaCek(e.target.checked)} /> Perlu dicek saya{' '}
          <b>{antreCek.length}</b>
        </label>
      )}
      <span className="sdl-progar__grow" />
      <button type="button" className="btn" onClick={() => void load()} disabled={loading}>
        Muat ulang
      </button>
      {canManage && !final && (
        <button type="button" className="btn primary" onClick={add}>
          {mode === 'laporan' ? '＋ Laporan Baru' : mode === 'revisi' ? '＋ Revisi Baru' : '＋ Unggah Dokumen'}
        </button>
      )}
    </div>
  )
}
