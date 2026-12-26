import { useState, useEffect } from 'react'
import { makeApi, unduhCsv as unduhCsvSumda, TidakTersedia } from '../SumdaBersama'
import type { Hak } from './tipe'

const ERRORS: Record<string, string> = {
  access_denied: 'Akun ini tidak berwenang melakukan tindakan tersebut.',
  invalid_input: 'Isian tidak sesuai. Periksa kembali.',
  invalid_body: 'Isian tidak dapat diproses.',
  version_conflict: 'Data sudah diubah orang lain. Data dimuat ulang; periksa lalu ulangi.',
  bukan_calon_ukp: 'Personel ini bukan calon UKP (harus Polri Aktif IPDA–AKBP atau BRIPDA–AIPDA).',
  not_found: 'Personel tidak ditemukan atau sudah diarsipkan.',
  terlalu_banyak: 'Data terlalu banyak untuk diunduh sekaligus.',
  database_unavailable: 'Server sedang tidak dapat diakses. Coba beberapa saat lagi.',
}

export const api = makeApi(ERRORS, 'Prediksi & Rekap UKP tidak tersedia di server saat ini.')

export const unduhCsv = (modul: string, qs: string) => unduhCsvSumda(modul, qs, ERRORS)

export function useHak(onLost: () => void) {
  const [hak, setHak] = useState<Hak | null>(null)
  useEffect(() => {
    Promise.all([
      api<{ canEditDsp?: boolean; canUpdate?: boolean }>('/personel/capabilities'),
      api<{ modul: Record<string, boolean> }>('/laporan/capabilities').catch(() => ({
        modul: {} as Record<string, boolean>,
      })),
    ])
      .then(([p, l]) =>
        setHak({
          dsp: p.canEditDsp === true,
          ekspor: l.modul['ukp-rekap'] === true,
          eksporBintara: l.modul['ukp-bintara'] === true,
          eksporBerkas: l.modul['ukp-berkas'] === true,
          ubahBerkas: p.canUpdate === true,
        }),
      )
      .catch((e) => {
        if (e instanceof TidakTersedia) onLost()
      })
  }, [onLost])
  return hak
}
