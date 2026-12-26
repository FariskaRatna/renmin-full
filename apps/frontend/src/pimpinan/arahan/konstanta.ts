export const maxUpload = 100 * 1024 * 1024

export const displayKind: Record<string, string> = {
  umum: 'Umum',
  persuratan: 'Persiapan Surat',
  sprint: 'Persiapan Sprint',
  lainnya: 'Lainnya',
}

export const displayClass: Record<string, string> = { biasa: 'Biasa', penting: 'Rahasia' }

export const fallbackSectionLabel: Record<string, string> = {
  kasubbagren: 'Kasubbagren',
  kasubbagsumda: 'Kasubbagsumda',
  kasubbagbinfung: 'Kasubbagbinfung',
  kasubbagurmin: 'Kaurmin',
  subbagren: 'Subbagren',
  subbagsumda: 'Subbagsumda',
  subbagbinfung: 'Subbagbinfung',
  urmin: 'Urmin',
  paur_sumda: 'Paur Sumda',
  paur_log: 'Paur Log',
  paur_ada: 'Paur ADA',
}

export const sectionKindCap: Record<string, string> = {
  jabatan: 'KEPALA SAJA',
  bagian: 'SELURUH BAGIAN',
  paur: 'PAUR SUBBAGSUMDA',
}
