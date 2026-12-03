// Haatmilao logo: two rounded code squares linked like a chain (two people, one handshake, one relay).
// Each ring passes over the other once and under once; the gaps are real cut-outs, so it works on
// any background. Masters live in /brand (see brand/README.md).
export const RING_L =
  'M84 172H80A36 36 0 0 1 44 136V88A36 36 0 0 1 80 52H128A36 36 0 0 1 164 88V136A36 36 0 0 1 128 172H124V148H128A12 12 0 0 0 140 136V88A12 12 0 0 0 128 76H80A12 12 0 0 0 68 88V136A12 12 0 0 0 80 148H84Z'
export const RING_R =
  'M172 84H176A36 36 0 0 1 212 120V168A36 36 0 0 1 176 204H128A36 36 0 0 1 92 168V120A36 36 0 0 1 128 84H132V108H128A12 12 0 0 0 116 120V168A12 12 0 0 0 128 180H176A12 12 0 0 0 188 168V120A12 12 0 0 0 176 108H172Z'

export function LogoMark({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="40 48 176 160"
      className={className}
      fill="currentColor"
      aria-hidden
    >
      <path d={RING_L} />
      <path d={RING_R} />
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
