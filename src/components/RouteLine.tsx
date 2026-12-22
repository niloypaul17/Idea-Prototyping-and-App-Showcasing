import { t } from '../lib/i18n'
// The signature detail: a dashed accent line ending in a dot, followed by a mono ETA.
// Used only where a match is explained ("8 min · on your way").
export function RouteLine({ minutes, label }: { minutes: number; label: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-accent-strong">
      <svg width="28" height="8" viewBox="0 0 28 8" aria-hidden className="shrink-0">
        <line
          x1="1"
          y1="4"
          x2="21"
          y2="4"
          stroke="currentColor"
          strokeWidth="2"
          strokeDasharray="3 3"
          strokeLinecap="round"
        />
        <circle cx="24" cy="4" r="3" fill="currentColor" />
      </svg>
      <span className="font-mono text-[12px] tabular-nums">
        {minutes} {t('min ·')} {label}
      </span>
    </span>
  )
}
