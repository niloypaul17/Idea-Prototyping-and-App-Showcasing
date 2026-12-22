// Haatmilao logo, "Finder handshake" (owner's pick, 6 Dec): two L-shaped brackets, one per person, reach
// past each other around one shared square, like the corner eye of a QR code. Two people, one help,
// confirmed by a scan. Three solid shapes, so it works on any background. Masters live in /brand
// (see brand/README.md); the old "linked codes" mark is kept in brand/old-linked-codes/.
export const LOGO_PATHS = [
  // top-left bracket (one person)
  'M28 160V72A40 40 0 0 1 68 32H156A16 16 0 0 1 156 64H68A8 8 0 0 0 60 72V160A16 16 0 0 1 28 160Z',
  // bottom-right bracket (the other person)
  'M228 96V184A40 40 0 0 1 188 224H100A16 16 0 0 1 100 192H188A8 8 0 0 0 196 184V96A16 16 0 0 1 228 96Z',
  // the shared square in the middle (the help, the scan)
  'M114 104H142A10 10 0 0 1 152 114V142A10 10 0 0 1 142 152H114A10 10 0 0 1 104 142V114A10 10 0 0 1 114 104Z',
]
// Line-drawn handshake from the Lucide icon set (ISC licence, the same icons the app uses), split into the two hands so
// each can have its own colour (LogoAssemble.tsx, PullRefresh.tsx).
export const HAND_GREEN = ['M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3', 'M3 4h8']
export const HAND_DARK = [
  'm11 17 2 2a1 1 0 1 0 3-3',
  'm14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4',
  'm21 3 1 11h-2',
]
// the square the mark is drawn in (a little room around it so round ends aren't cut)
export const LOGO_VIEWBOX = '24 24 208 208'

export function LogoMark({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={LOGO_VIEWBOX}
      className={className}
      fill="currentColor"
      aria-hidden
    >
      {LOGO_PATHS.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}

export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 text-ink-950 ${className}`}>
      <LogoMark size={26} className="text-accent-strong" />
      <span className="text-[19px] font-semibold tracking-tight">Haatmilao</span>
    </span>
  )
}
