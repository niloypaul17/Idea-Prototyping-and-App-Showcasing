// Top of Home: the notice from Haatmilao's admins (everyone sees it) and the newest announcement
// from my circle's admins (last 7 days). Each can be closed; closed ones stay closed on this device.
import { useEffect, useState } from 'react'
import { Megaphone, ShieldCheck, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useSession } from '../hooks/useSession'
import { timeAgo } from '../lib/format'
import { Card } from './ui'
import { t } from '../lib/i18n'

const CLOSED_KEY = 'haatmilao.closed-notices'
const closedIds = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(CLOSED_KEY) ?? '[]')
  } catch {
    return []
  }
}

interface Item {
  id: string
  body: string
  created_at: string
  from: 'app' | 'community'
  circle_id?: string
}

export function Notices() {
  const { chosen, circles } = useSession()
  const [items, setItems] = useState<Item[]>([])

  useEffect(() => {
    let live = true
    const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString()
    void Promise.all([
      supabase.from('app_notices').select('id, body, created_at').eq('active', true).limit(1),
      circles.length
        ? supabase
            .from('circle_announcements')
            .select('id, body, created_at, circle_id')
            .in('circle_id', chosen ? [chosen.id] : circles.map((c) => c.id))
            .gte('created_at', weekAgo)
            .order('created_at', { ascending: false })
            .limit(1)
        : Promise.resolve({ data: [] as Omit<Item, 'from'>[] }),
    ]).then(([app, ann]) => {
      if (!live) return
      const closed = closedIds()
      setItems(
        [
          ...(app.data ?? []).map((x) => ({ ...x, from: 'app' as const })),
          ...(ann.data ?? []).map((x) => ({ ...x, from: 'community' as const })),
        ].filter((x) => !closed.includes(x.id)),
      )
    })
    return () => {
      live = false
    }
  }, [chosen, circles])

  function close(id: string) {
    localStorage.setItem(CLOSED_KEY, JSON.stringify([...closedIds(), id].slice(-30)))
    setItems((list) => list.filter((x) => x.id !== id))
  }

  if (items.length === 0) return null
  return (
    <div className="mb-4 space-y-2.5">
      {items.map((n) => {
        const Icon = n.from === 'app' ? ShieldCheck : Megaphone
        return (
          <Card key={n.id} className="rise-in flex items-start gap-3 rounded-2xl p-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-accent-tint text-accent-strong">
              <Icon size={19} strokeWidth={1.6} />
            </span>
            <div className="min-w-0 flex-1 py-0.5">
              <p className="text-xs text-ink-500">
                {n.from === 'app' ? t('From Haatmilao') : t('{v1} admins', { v1: circles.find((c) => c.id === n.circle_id)?.name ?? t('Your community') })} ·{' '}
                {timeAgo(n.created_at)}
              </p>
              <p className="text-base leading-6 text-ink-950">{n.body}</p>
            </div>
            <button
              onClick={() => close(n.id)}
              className="flex size-11 shrink-0 items-center justify-center rounded-[10px] text-ink-500 transition-colors hover:bg-ink-100"
              aria-label={t('Close')}
            >
              <X size={16} strokeWidth={1.75} />
            </button>
          </Card>
        )
      })}
    </div>
  )
}
