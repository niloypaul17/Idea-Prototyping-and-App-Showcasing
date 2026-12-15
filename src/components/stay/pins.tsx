// One look per kind of stay: its colour and its icon, used for the map pin and the cards. Colours are told apart by
// hue and by the icon (not by colour alone), and avoid red against green.
import { renderToStaticMarkup } from 'react-dom/server'
import { BedDouble, Building2, Backpack, CarFront, House, Palmtree, Tent, type LucideIcon } from 'lucide-react'

export const KIND_STYLE: Record<string, { color: string; Icon: LucideIcon; plural: string }> = {
  Hotel: { color: '#f4770b', Icon: BedDouble, plural: 'Hotels' },
  'Guest house': { color: '#1d6fd8', Icon: House, plural: 'Guest houses' },
  Resort: { color: '#0e9f6e', Icon: Palmtree, plural: 'Resorts' },
  Hostel: { color: '#d6336c', Icon: Backpack, plural: 'Hostels' },
  Motel: { color: '#5b6770', Icon: CarFront, plural: 'Motels' },
  Apartment: { color: '#8a5a2b', Icon: Building2, plural: 'Apartments' },
  Cabin: { color: '#b8860b', Icon: Tent, plural: 'Cabins' },
}
export const KINDS_IN_ORDER = Object.keys(KIND_STYLE)
const style = (kind: string) => KIND_STYLE[kind] ?? KIND_STYLE.Hotel

/** The pin as SVG text for a map marker: a coloured drop with the kind's icon in a white circle. */
export function pinSvg(kind: string) {
  const { color, Icon } = style(kind)
  const icon = renderToStaticMarkup(<Icon size={12} color="#171717" strokeWidth={2.6} />).replace('<svg ', '<svg x="12" y="8" ')
  return `<svg viewBox="0 0 36 36" aria-hidden="true"><path d="M18 34C18 34 5 22.5 5 14a13 13 0 0 1 26 0c0 8.5-13 20-13 20Z" fill="${color}" stroke="#171717" stroke-width="2"/><circle cx="18" cy="14" r="7.5" fill="#fff"/>${icon}</svg>`
}

/** A small round badge for the cards and the details sheet. */
export function KindBadge({ kind, size = 28 }: { kind: string; size?: number }) {
  const { color, Icon } = style(kind)
  return (
    <span aria-hidden className="grid shrink-0 place-items-center rounded-full" style={{ width: size, height: size, background: color }}>
      <Icon size={size * 0.55} color="#fff" strokeWidth={2.4} />
    </span>
  )
}
