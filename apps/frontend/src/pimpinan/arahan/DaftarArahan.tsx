import type { ViewItem } from './tipe'
import { fmt } from './format'

export function DaftarArahan({
  loading,
  items,
  outstanding,
  pagedItems,
  statusInfo,
  open,
}: {
  loading: boolean
  items: ViewItem[]
  outstanding: number
  pagedItems: ViewItem[]
  statusInfo: (item: ViewItem) => { text: string; kind: string }
  open: (item: ViewItem) => Promise<void>
}) {
  return (
    <div className="sdl-arahan__list">
      <div className="sdl-arahan__list-head">
        <div>
          <h2>Daftar Arahan</h2>
          <p>Arahan masuk, terkirim, dan konfirmasi penerimaan dalam satu tempat.</p>
        </div>
        {!loading && items.length > 0 && (
          <span className="sdl-arahan__list-count">{outstanding} belum dikonfirmasi</span>
        )}
      </div>
      {loading ? (
        <div className="sdl-arahan__empty">Memuat arahan…</div>
      ) : items.length === 0 ? (
        <div className="sdl-arahan__empty">Belum ada arahan.</div>
      ) : (
        pagedItems.map((item) => {
          const status = statusInfo(item)
          return (
            <button
              type="button"
              className={`sdl-arahan__item ${item.priority} ${status.kind}`}
              key={item.id}
              onClick={() => void open(item)}
            >
              <span className="sdl-arahan__item-icon">{item.direction === 'sent' ? '↗' : '↙'}</span>
              <span className="sdl-arahan__itembody">
                <span className="sdl-arahan__itemtop">
                  <strong>{item.title}</strong>
                  <span className={`sdl-arahan__priority ${item.priority}`}>{item.priority.toUpperCase()}</span>
                  <span className={`sdl-arahan__status-badge ${status.kind}`}>{status.text}</span>
                </span>
                <small>
                  {item.direction === 'received' ? `Dari ${item.issuerName}` : `Kepada ${item.total} staf`} · Dikirim{' '}
                  {fmt(item.createdAt)}
                </small>
                {item.direction === 'received' && item.myAcknowledgedAt && (
                  <small className="sdl-arahan__received-at">✓ Diterima {fmt(item.myAcknowledgedAt)}</small>
                )}
              </span>
              <span className="sdl-arahan__arrow">→</span>
            </button>
          )
        })
      )}
    </div>
  )
}
