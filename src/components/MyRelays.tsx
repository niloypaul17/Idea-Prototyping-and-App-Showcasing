// "Relays for you": relay hops where you are a carrier (asked, said yes, or carrying now).
// Tapping one opens the relay page, where you answer or do the QR hand-over.
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ChevronRight, Package } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { clock } from '../lib/format'
import { t } from '../lib/i18n'

type MyHop = {
  hop_id: string
  post_id: string
  hop_no: number
  hops: number
  title: string
  status: 'asked' | 'accepted' | 'carrying'
  pickup_label: string
  drop_label: string
  pickup_at: string
  credits: number
}

const STATUS = { asked: 'Asks you', accepted: 'You said yes', carrying: 'You are carrying it' }

export function MyRelays() {
  const [hops, setHops] = useState<MyHop[]>([])

  useEffect(() => {
    let alive = true
    void supabase.rpc('my_relay_hops').then(({ data }) => {
      if (alive) setHops((data ?? []) as MyHop[])
    })
    return () => {
      alive = false
    }
  }, [])

  if (hops.length === 0) return null
  return (
    <section className="px-4 pb-3" aria-label={t('Relays for you')}>
      <h2 className="mb-2 text-[13px] font-medium text-ink-500">{t('Relays for you')}</h2>
      <ul className="space-y-2">
        {hops.map((h) => (
          <li key={h.hop_id}>
            <Link
              to={`/post/${h.post_id}`}
              className="glass-lite flex items-center gap-3 rounded-2xl p-3 hover:bg-surface"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-tint text-accent-strong">
                <Package size={18} strokeWidth={1.75} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium text-ink-950">
                  {h.title}
                </span>
                <span className="block truncate text-xs text-ink-500">
                  {t('Hop')} {h.hop_no} {t('of')} {h.hops} · {h.pickup_label} → {h.drop_label} ·{' '}
                  {clock(h.pickup_at)}
                </span>
                <span className="mt-0.5 block text-xs font-medium text-accent-strong">
                  {STATUS[h.status]} · {h.credits} {t('Shabash points')}
                </span>
              </span>
              <ChevronRight size={18} strokeWidth={1.5} className="text-ink-300" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
