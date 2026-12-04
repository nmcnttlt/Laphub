import { Link } from 'react-router-dom'

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="logo" aria-label="LapHub – Trang chủ">
      <img src="/images/laphub-mark.png" alt="" className="logo-mark" />
      {!compact && (
        <span className="logo-word">
          <span>Lap</span>
          <span>Hub</span>
        </span>
      )}
    </Link>
  )
}
