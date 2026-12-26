import type { PersonelCari } from '../SumdaBersama'
import type { Awal, Isian, Kgb } from './tipe'
import { MKG_MAKS } from './konstanta'
import { api, enc } from './api'
import { tambahTahun } from './format'

export function isianDariAwal(a: Awal): Isian {
  const u = a.usulan
  return {
    pangkatGolongan: a.personel.pangkatLabel || a.personel.pangkat || '',
    bagian: a.personel.bagian ?? '',
    tmt: u?.tmt ?? a.tmtKgb ?? '',
    mkg: u?.mkg === null || u?.mkg === undefined ? '' : String(u.mkg),
    gajiLama: '',
    gajiBaru: '',
    kepDari: '',
    kepNomor: '',
    kepTanggal: '',
    kepTmt: '',
    kepMkg: '',
    berikutnya: u?.berikutnya ?? '',
    sudahMaksimal: false,
    skGajiNomor: '',
    skGajiTanggal: '',
    keterangan: '',
  }
}

export function isianDariItem(k: Kgb): Isian {
  return {
    pangkatGolongan: k.pangkatGolongan,
    bagian: k.bagian,
    tmt: k.tmt,
    mkg: String(k.mkg),
    gajiLama: String(k.gajiLama),
    gajiBaru: String(k.gajiBaru),
    kepDari: k.kepDari,
    kepNomor: k.kepNomor,
    kepTanggal: k.kepTanggal,
    kepTmt: k.kepTmt,
    kepMkg: k.kepMkg,
    berikutnya: k.berikutnya,
    sudahMaksimal: k.sudahMaksimal,
    skGajiNomor: k.skGajiNomor,
    skGajiTanggal: k.skGajiTanggal,
    keterangan: k.keterangan,
  }
}

export const tanggalSah = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`))

export const mkgSah = (s: string) => /^\d{1,2}$/.test(s.trim()) && Number(s) <= MKG_MAKS

export async function awalDariPersonel(p: PersonelCari): Promise<Awal> {
  const m = (await api<{ item: Awal['personel'] & { tmtKgb: string; kgb: string } }>(`/personel/${enc(p.id)}`)).item
  const mkg = mkgSah(m.kgb ?? '') ? Number(m.kgb) : null
  return {
    personel: {
      id: m.id,
      nrp: m.nrp,
      nip: m.nip,
      nama: m.nama,
      jenis: m.jenis,
      pangkat: m.pangkat,
      pangkatLabel: m.pangkatLabel,
      bagian: m.bagian,
      version: m.version,
    },
    tmtKgb: m.tmtKgb,
    kgb: m.kgb ?? '',
    usulan: m.tmtKgb
      ? {
          tmt: m.tmtKgb,
          mkg,
          berikutnya: tambahTahun(m.tmtKgb, 2),
          mkgBerikutnya: mkg === null ? null : Math.min(mkg + 2, MKG_MAKS),
        }
      : null,
  }
}
