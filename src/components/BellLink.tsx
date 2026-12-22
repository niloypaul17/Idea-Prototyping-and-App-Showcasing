// The bell in the phone's top bar: a still icon with the number of unread notifications -> /notifications.
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { Bell } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { num, t } from '../lib/i18n'

export function BellLink() {
  const where = useLocation().pathname
  const [unread, setUnread] = useState(0)
  // asked again on every page change (opening the notifications page marks them read)
  useEffect(() => {
    void supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .is('read_at', null)
      .neq('kind', 'message') // private messages have their own button (ChatLink)
      .then(({ count }) => setUnread(where === '/notifications' ? 0 : (count ?? 0)))
  }, [where])
  return (
    <Link to="/notifications" aria-label={unread ? t('Notifications, {unread} new', { unread }) : t('Notifications')} className="relative grid size-10 place-items-center rounded-full text-ink-900">
      <Bell size={20} aria-hidden />
      {unread > 0 && (
        <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-urgent px-1 text-[11px] font-semibold leading-none text-white tabular-nums">
          {unread > 9 ? num('9+') : num(unread)}
        </span>
      )}
    </Link>
  )
}
