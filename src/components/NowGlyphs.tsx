// Our own icons (owner, 3 Dec: the stock ones looked AI-made; 6 Dec: the AI one too). All are drawn
// from the Haatmilao mark (two brackets around a shared square), in one line style (stroke in
// currentColor, so they take the button's colour). Masters: brand/icons/*.svg.
//   ActiveGlyph: the logo's two brackets and shared square + a live dot in the open corner =
//                "you are linked with someone right now".
//   ScanGlyph:   the rounded square as a radar ripple around a dot (you) = "who needs help right here".
//   AiGlyph:     the logo's two brackets with three small squares between them = Haatmilao AI talking.
type Props = { size?: number; className?: string }

// Below 17 px the line is a little heavier so the shapes don't go faint (drawn on a 256 grid)
const weight = (size: number) => (size < 17 ? 26 : 22)

export function ActiveGlyph({ size = 20, className }: Props) {
  return (
    <svg
      viewBox="0 0 256 256"
      width={size}
      height={size}
      className={className}
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth={weight(size)}
      strokeLinejoin="round"
    >
      {/* the two brackets (two people) */}
      <path d="M36 150V78A40 40 0 0 1 76 38H144" strokeLinecap="round" />
      <path d="M220 106V178A40 40 0 0 1 180 218H112" strokeLinecap="round" />
      {/* the shared square */}
      <rect x="104" y="104" width="48" height="48" rx="12" fill="currentColor" stroke="none" />
      {/* the live dot */}
      <circle cx="206" cy="50" r="22" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function ScanGlyph({ size = 20, className }: Props) {
  return (
    <svg
      viewBox="0 0 256 256"
      width={size}
      height={size}
      className={className}
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth={weight(size)}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* the inner ring */}
      <rect x="86" y="86" width="84" height="84" rx="26" />
      {/* the outer ripple: four corners */}
      <path d="M36 98V86A50 50 0 0 1 86 36H98" />
      <path d="M158 36H170A50 50 0 0 1 220 86V98" />
      <path d="M220 158V170A50 50 0 0 1 170 220H158" />
      <path d="M98 220H86A50 50 0 0 1 36 170V158" />
      {/* you */}
      <circle cx="128" cy="128" r="15" fill="currentColor" stroke="none" />
    </svg>
  )
}

// Haatmilao AI (replaces the stock "sparkles", owner 6 Dec). Drawn on a 24 grid like the app's other icons.
export function AiGlyph({ size = 18, className, x, y }: Props & { x?: number; y?: number }) {
  return (
    <svg
      x={x}
      y={y}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3.5 13.5V7A3 3 0 0 1 6.5 4H14" />
      <path d="M20.5 10.5V17A3 3 0 0 1 17.5 20H10" />
      <g fill="currentColor" stroke="none">
        <rect x="7" y="11" width="2" height="2" rx="0.5" />
        <rect x="11" y="11" width="2" height="2" rx="0.5" />
        <rect x="15" y="11" width="2" height="2" rx="0.5" />
      </g>
    </svg>
  )
}
