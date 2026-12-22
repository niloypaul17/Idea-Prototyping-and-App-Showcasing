// The "+" tray above the message box, like Messenger's "more" button: it slides up and its tiles
// appear one after another. Each tile opens a part of the tour or attaches something.
import {
  BarChart3,
  CalendarDays,
  CheckSquare,
  FileText,
  FolderOpen,
  ImagePlus,
  ImageUpscale,
  Gamepad2,
  KeyRound,
  BedDouble,
  Map as MapIcon,
  Grid3x3,
  Pin,
  Search,
  Share2,
  Ticket, TrainFront,
  TicketPlus,
  Users,
  Wallet,
  Link2,
  ListTodo,
  PartyPopper,
  Utensils,
} from 'lucide-react'
import { hasTool } from '../../lib/events'
import type { Tour } from '../../types'
import { t } from '../../lib/i18n'

export type TrayAction =
  | 'code'
  | 'share'
  | 'plan'
  | 'check'
  | 'costs'
  | 'map'
  | 'games'
  | 'play'
  | 'search'
  | 'files'
  | 'pinned'
  | 'people'
  | 'ticket'
  | 'tickets'
  | 'document'
  | 'poll'
  | 'photo'
  | 'hd'
  | 'stay'
  | 'travel'
  | 'guests'
  | 'food'
  | 'tasks'
  | 'links'

const TILES: { id: TrayAction; label: string; icon: typeof MapIcon }[] = [
  { id: 'code', label: 'Invite code', icon: KeyRound },
  { id: 'share', label: 'Share link', icon: Share2 },
  { id: 'guests', label: 'Who is coming', icon: PartyPopper },
  { id: 'food', label: 'Food list', icon: Utensils },
  { id: 'tasks', label: 'Tasks', icon: ListTodo },
  { id: 'links', label: 'Links', icon: Link2 },
  { id: 'costs', label: 'Costs', icon: Wallet },
  { id: 'map', label: 'Map', icon: MapIcon },
  { id: 'stay', label: 'Book a stay', icon: BedDouble },
  { id: 'travel', label: 'Book tickets', icon: TrainFront },
  { id: 'plan', label: 'Plan', icon: CalendarDays },
  { id: 'check', label: 'Checklist', icon: CheckSquare },
  { id: 'games', label: 'Mini games', icon: Gamepad2 },
  { id: 'play', label: 'Play here', icon: Grid3x3 },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'files', label: 'Files', icon: FolderOpen },
  { id: 'pinned', label: 'Pinned', icon: Pin },
  { id: 'people', label: 'People', icon: Users },
  { id: 'tickets', label: 'My tickets', icon: Ticket },
  { id: 'ticket', label: 'Send a ticket', icon: TicketPlus },
  { id: 'document', label: 'Send a file', icon: FileText },
  { id: 'photo', label: 'Photo', icon: ImagePlus },
  { id: 'hd', label: 'Photo quality', icon: ImageUpscale },
  { id: 'poll', label: 'Poll', icon: BarChart3 },
]

export function ChatTray({
  onPick,
  pinnedCount,
  canSend,
  hd = false,
  type,
}: {
  type: Tour['event_type']
  onPick: (a: TrayAction) => void
  pinnedCount: number
  canSend: boolean
  hd?: boolean
}) {
  return (
    <div className="chat-tray" role="menu" aria-label={t('More')}>
      {TILES.filter((x) => hasTool(type, x.id)).map(({ id, label, icon: Icon }, i) => {
        const needsKey = id === 'ticket' || id === 'document' || id === 'poll' || id === 'photo'
        return (
          <button
            key={id}
            type="button"
            role="menuitem"
            className="chat-tray-tile"
            style={{ animationDelay: `${i * 22}ms` }}
            disabled={needsKey && !canSend}
            onClick={() => onPick(id)}
          >
            <span className="chat-tray-icon">
              <Icon size={21} strokeWidth={1.8} aria-hidden />
              {id === 'pinned' && pinnedCount > 0 && <span className="chat-tray-count">{pinnedCount}</span>}
            </span>
            <span className="chat-tray-label">{id === 'hd' ? (hd ? t('Full quality') : t('Smaller photos')) : t(label)}</span>
          </button>
        )
      })}
    </div>
  )
}
