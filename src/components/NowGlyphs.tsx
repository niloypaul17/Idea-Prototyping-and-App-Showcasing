// Our own icons for the two "right now" buttons (owner, 3 Dec: the stock ones looked AI-made).
// Both are drawn from the Haatmilao mark's rounded QR square, in the same line style as the other
// icons (stroke in currentColor, so they take the chip's colour). Masters: brand/icons/*.svg.
//   ActiveGlyph: the logo's two linked squares (one passes over, one under) + a live dot =
//                "you are linked with someone right now".
//   ScanGlyph:   the rounded square as a radar ripple around a dot (you) = "who needs help right here".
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
      {/* left square, with a gap where the right one passes over it */}
      <path d="M117 160H132A28 28 0 0 0 160 132V60A28 28 0 0 0 132 32H60A28 28 0 0 0 32 60V132A28 28 0 0 0 60 160H75" />
      {/* right square, with a gap where the left one passes over it */}
      <path d="M181 96H196A28 28 0 0 1 224 124V196A28 28 0 0 1 196 224H124A28 28 0 0 1 96 196V124A28 28 0 0 1 124 96H139" />
      {/* the live dot */}
      <circle cx="206" cy="50" r="20" fill="currentColor" stroke="none" />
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
