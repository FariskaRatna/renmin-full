import type { Details } from './tipe'
import { eventNames } from './konstanta'

export function TabRiwayat({ current }: { current: Details }) {
  return (
    <div className="sdl-work-details__section">
      <div className="sdl-work-section-head">
        <h3>Riwayat Aktivitas</h3>
        <span>{current.events.length} catatan terbaru</span>
      </div>
      {current.events.length === 0 ? (
        <p className="sdl-work-muted">Belum ada aktivitas.</p>
      ) : (
        <ol className="sdl-work-r5f4__events">
          {current.events.map((event, i) => (
            <li key={`${i}-${event.at}-${event.action}`}>
              <div>
                <strong>{eventNames[event.action] || 'Pembaruan Berkas'}</strong>
                <small>
                  {event.user} · {event.at} WIB
                </small>
              </div>
              {event.note && <p>{event.note}</p>}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
