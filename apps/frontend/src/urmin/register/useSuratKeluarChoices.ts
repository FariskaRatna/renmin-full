import { useState, useEffect } from 'react'
import type { SuratKeluarChoices, SuratOpsi } from './tipe'
import { call } from './api'
import { clip } from './format'

const SURAT_TAK_TAMPIL = 'Surat asal arahan (tidak dapat ditampilkan untuk akun ini)'

export function useSuratKeluarChoices(active: boolean): SuratKeluarChoices {
  const [choices, setChoices] = useState<SuratKeluarChoices>({ choices: {}, suratOfArahan: {}, arahanIdOf: {} })
  useEffect(() => {
    if (!active) return
    let alive = true
    void (async () => {
      const [opsi, surat, inbox, sent] = await Promise.allSettled([
        call<SuratOpsi>('/api/v1/urmin/surat-opsi/'),
        call<{ items: { id: string; agendaNo: number; letterNumber: string; subject: string }[] }>(
          '/api/v1/urmin/surat-masuk/?q=',
        ),
        call<{ items: { id: string; title: string; issuerName: string; createdAt: string; incomingId?: string }[] }>(
          '/api/v1/leadership/directives/inbox',
        ),
        call<{ items: { id: string; title: string; issuerName: string; createdAt: string; incomingId?: string }[] }>(
          '/api/v1/leadership/directives/sent',
        ),
      ])
      const next: Record<string, string[]> = {}
      if (opsi.status === 'fulfilled')
        for (const [k, rows] of Object.entries(opsi.value)) next[k] = rows.map((r) => r.name)
      const suratLabel = new Map<string, string>()
      if (surat.status === 'fulfilled')
        for (const l of surat.value.items)
          suratLabel.set(l.id, clip(`#${l.agendaNo} · ${l.letterNumber} — ${l.subject}`))
      if (surat.status === 'fulfilled') next.rujukanSurat = [...suratLabel.values()]
      const seen = new Set<string>()
      const arahan = [
        ...(inbox.status === 'fulfilled' ? inbox.value.items : []),
        ...(sent.status === 'fulfilled' ? sent.value.items : []),
      ]
        .filter((d) => !seen.has(d.id) && seen.add(d.id))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      const suratOfArahan: Record<string, string> = {}
      const arahanIdOf: Record<string, string> = {}
      next.rujukanArahan = arahan.map((d) => {
        const label = clip(
          `${d.title} — ${d.issuerName}, ${new Date(d.createdAt).toLocaleDateString('id-ID', { dateStyle: 'medium', timeZone: 'Asia/Jakarta' })}`,
        )
        if (d.incomingId) suratOfArahan[label] = suratLabel.get(d.incomingId) ?? SURAT_TAK_TAMPIL
        if (!arahanIdOf[label]) arahanIdOf[label] = d.id
        return label
      })
      if (alive) setChoices({ choices: next, suratOfArahan, arahanIdOf })
    })()
    return () => {
      alive = false
    }
  }, [active])
  return choices
}
