import { Link } from 'react-router-dom';

export function FlowlyLogo({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="logo" aria-label="Flowly — на главную">
      <svg viewBox="0 0 48 48" width={28} height={28} aria-hidden="true">
        <rect x="7" y="18" width="8" height="22" rx="2.6" fill="var(--ink)" />
        <rect x="20" y="10" width="8" height="30" rx="2.6" fill="var(--ink)" />
        <rect x="33" y="22" width="8" height="18" rx="2.6" fill="var(--ink)" />
        <rect x="30.5" y="3.5" width="13" height="9.5" rx="2.6" fill="var(--flow)" transform="rotate(8 37 8.25)" />
      </svg>
      {!compact && (
        <span className="logo__text">
          flow<span className="logo__accent">ly</span>
        </span>
      )}
    </Link>
  );
}
