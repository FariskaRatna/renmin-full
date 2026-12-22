export const HIERARKI = Object.freeze({ perkadensus: 'Perkadensus', perkap: 'Perkap', sop: 'SOP' })

function menuDokumen({ kunci, hierarki, label, teksBuat }) {
  if (!/^[a-z_]+$/.test(kunci) || !Object.hasOwn(HIERARKI, hierarki)) throw new Error('menu dokumen tidak sah')
  const P = Object.freeze({
    read: `subbagbinfung.${kunci}.read`,
    manage: `subbagbinfung.${kunci}.manage`,
    sahkan: `subbagbinfung.${kunci}.sahkan`,
  })
  return Object.freeze({
    kunci,
    hierarki,
    label,
    hierarkiLabel: HIERARKI[hierarki],
    teksBuat,
    P,
    SUBJEK: `subbagbinfung.${kunci}`,
    argHak: (actor) => [String(actor), [P.read, P.manage]],
  })
}

export const MENU = Object.freeze({
  perkap: menuDokumen({ kunci: 'perkap', hierarki: 'perkap', label: 'Perkap', teksBuat: 'Perkap dibuat' }),
  // Teks riwayat Perkasatfung tetap persis seperti R5H38.
  perkasatfung: menuDokumen({
    kunci: 'perkasatfung',
    hierarki: 'perkadensus',
    label: 'Perkasatfung',
    teksBuat: 'Perkasatfung dibuat (Perkadensus)',
  }),
  sop: menuDokumen({ kunci: 'sop', hierarki: 'sop', label: 'SOP', teksBuat: 'SOP dibuat' }),
})

const SAH = new Set(Object.values(MENU))

/** Fail-closed: hanya objek MENU di atas yang boleh dipakai router (bukan salinan atau objek buatan pemanggil). */
export function cekMenu(M) {
  if (!SAH.has(M)) throw new Error('menu dokumen tidak dikenal')
  return M
}
