// The picture for each kind of event, in the Events colour.
import { BookOpen, CalendarHeart, Mountain, PartyPopper, type LucideIcon } from 'lucide-react'
import type { Tour } from '../types'

const ICON: Record<string, LucideIcon> = { tour: Mountain, party: PartyPopper, study: BookOpen, other: CalendarHeart }

export function EventBadge({ type = 'tour', size = 22 }: { type?: Tour['event_type']; size?: number }) {
  const Icon = ICON[type] ?? Mountain
  return (
    <span className="sec-events grid size-11 shrink-0 place-items-center rounded-[13px] bg-(--sec) text-(--on-sec)">
      <Icon size={size} strokeWidth={1.9} aria-hidden />
    </span>
  )
}
