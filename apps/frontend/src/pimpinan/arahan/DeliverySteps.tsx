export function DeliverySteps({ total, read, accepted }: { total: number; read: number; accepted: number }) {
  const all = Math.max(total, 1)
  const stages = [
    { name: 'Terkirim', num: total, tone: 'sent', current: total > 0 },
    {
      name: 'Dibaca',
      num: Math.min(total, Math.max(read, accepted)),
      tone: 'read',
      current: Math.max(read, accepted) > 0,
    },
    { name: 'Diterima', num: Math.min(total, accepted), tone: 'accepted', current: accepted > 0 },
  ]
  return (
    <div
      className="sdl-arahan__steps"
      aria-label={`Status arahan: ${total} terkirim, ${read} dibaca, ${accepted} diterima`}
    >
      {stages.map((step, index) => (
        <div
          key={step.name}
          className={`sdl-arahan__step ${step.tone} ${step.current ? 'is-active' : 'is-pending'} ${step.num === all ? 'is-complete' : ''}`}
        >
          <span className="sdl-arahan__step-symbol" aria-hidden="true">
            {step.current ? '✓' : index + 1}
          </span>
          <span className="sdl-arahan__step-copy">
            <strong>{step.name}</strong>
            <small>
              {step.num}/{total} staf
            </small>
          </span>
        </div>
      ))}
    </div>
  )
}
