// The messages button in the top bar, with the number of chats that have something new -> /messages.
import { Link, useLocation } from 'react-router'
import { MessageCircle } from 'lucide-react'
import { useUnreadChats } from '../lib/chats'
import { num, t } from '../lib/i18n'

export function ChatLink() {
  const unread = useUnreadChats(useLocation().pathname)
  return (
    <Link to="/messages" aria-label={unread ? t('Messages, {unread} new', { unread }) : t('Messages')} className="relative grid size-10 place-items-center rounded-full text-ink-900">
      <MessageCircle size={20} aria-hidden />
      {unread > 0 && (
        <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-urgent px-1 text-[11px] font-semibold leading-none text-white tabular-nums">
          {unread > 9 ? num('9+') : num(unread)}
        </span>
      )}
    </Link>
  )
}
