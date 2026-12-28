// The bell in the phone's top bar: a still icon with the number of unread notifications -> /notifications.
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { Bell } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { t } from '../lib/i18n'
import { Unread } from './ui'

export function BellLink() {
  const where = useLocation().pathname
  const [unread, setUnread] = useState(0)
  // asked again on every page change (opening the notifications page marks them read)
  useEffect(() => {
    void supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .is('read_at', null)
      .neq('kind', 'message') // private messages have their own button
      .then(({ count }) => {
        const n = where === '/notifications' ? 0 : (count ?? 0)
        setUnread(n)
        // the number on the app's own icon (phones and computers where the app is installed)
        void (n ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.())?.catch(() => undefined)
      })
  }, [where])
  return (
    <Link to="/notifications" aria-label={unread ? t('Notifications, {unread} new', { unread }) : t('Notifications')} className="relative grid size-10 place-items-center rounded-full text-ink-900">
      <Bell size={20} aria-hidden />
      <Unread n={unread} />
    </Link>
  )
}
