// The bell in the phone's top bar: a still icon with the number of unread notifications -> /notifications.
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { Bell } from 'lucide-react'
import { supabase } from '../lib/supabase'

export function BellLink() {
  const where = useLocation().pathname
  const [unread, setUnread] = useState(0)
  // asked again on every page change (opening the notifications page marks them read)
  useEffect(() => {
    void supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .is('read_at', null)
      .then(({ count }) => setUnread(where === '/notifications' ? 0 : (count ?? 0)))
  }, [where])
  return (
    <Link to="/notifications" aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'} className="relative grid size-9 place-items-center rounded-full text-ink-900">
      <Bell size={18} aria-hidden />
      {unread > 0 && (
        <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-urgent px-1 text-[11px] font-semibold leading-none text-white tabular-nums">
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </Link>
  )
}
