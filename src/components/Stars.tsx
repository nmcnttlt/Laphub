import { Star } from 'lucide-react'

export function Stars({
  value,
  size = 14,
  interactive = false,
  onChange,
  label,
}: {
  value: number
  size?: number
  interactive?: boolean
  onChange?: (value: number) => void
  label?: string
}) {
  return (
    <span className={`stars ${interactive ? 'stars-interactive' : ''}`} aria-label={label ?? `${value} trên 5 sao`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const filled = value >= n - 0.25
        const content = <Star size={size} strokeWidth={1.8} fill={filled ? 'currentColor' : 'none'} />
        if (!interactive) {
          return (
            <span key={n} className={filled ? 'star filled' : 'star'}>
              {content}
            </span>
          )
        }
        return (
          <button
            key={n}
            type="button"
            className={filled ? 'star filled' : 'star'}
            onClick={() => onChange?.(n)}
            aria-label={`${n} sao`}
          >
            {content}
          </button>
        )
      })}
    </span>
  )
}
