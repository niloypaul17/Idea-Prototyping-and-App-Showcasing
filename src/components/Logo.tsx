// Temporary mark (logo concept A, "Linked codes"): two rounded code squares linked like a
// chain, i.e. two people meeting for a QR handshake. Replace when the team picks the final logo.
export function LogoMark({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="40 48 176 160" className={className} aria-hidden>
      <rect x="104" y="96" width="96" height="96" rx="24" fill="none" stroke="currentColor" strokeWidth="24" />
      <path d="M152 76 V116" stroke="var(--logo-bg, #f7f6f3)" strokeWidth="40" />
      <rect x="56" y="64" width="96" height="96" rx="24" fill="none" stroke="currentColor" strokeWidth="24" />
      <path d="M84 160 H124" stroke="var(--logo-bg, #f7f6f3)" strokeWidth="40" />
      <path d="M104 140 V180" stroke="currentColor" strokeWidth="24" />
    </svg>
  )
}

export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 text-ink-950 ${className}`}>
      <LogoMark size={26} className="text-accent" />
      <span className="text-[19px] font-semibold tracking-tight">Haatmilao</span>
    </span>
  )
}
