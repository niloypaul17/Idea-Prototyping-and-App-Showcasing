// History: everything I have done in Haatmilao, newest first: requests I asked, helps I gave,
// offers I posted, relay legs I carried and applications I sent. The merge is buildHistory()
// in src/lib/history.ts (unit-tested); this page only loads the rows and draws the list.
import { useEffect, useMemo, useState, useCallback } from 'react'
import { Link } from 'react-router'
import {
  BriefcaseBusiness,
  ChevronRight,
  HandHeart,
  HandHelping,
  Megaphone,
  Truck,
  type LucideIcon,
} from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { useSession } from '../hooks/useSession'
import { timeAgo } from '../lib/format'
import {
  buildHistory,
  type HistoryApp,
  type HistoryHop,
  type HistoryItem,
  type HistoryKind,
  type HistoryPost,
} from '../lib/history'
import { EmptyState, PageHeader, Spinner, LoadFailed } from '../components/ui'
import { num, t } from '../lib/i18n'

const KIND: Record<HistoryKind, { label: string; icon: LucideIcon }> = {
  asked: { label: 'Asked', icon: HandHelping },
  helped: { label: 'Helped', icon: HandHeart },
  offered: { label: 'Offered', icon: Megaphone },
  carried: { label: 'Relay', icon: Truck },
  applied: { label: 'Applied', icon: BriefcaseBusiness },
}
const FILTERS: { key: 'all' | HistoryKind; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'asked', label: 'Asked' },
  { key: 'helped', label: 'Helped' },
  { key: 'carried', label: 'Relays' },
  { key: 'applied', label: 'Applied' },
]

export default function History() {
  const { session } = useSession()
  const me = session?.user.id ?? ''
  const [items, setItems] = useState<HistoryItem[] | null>(null)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<'all' | HistoryKind>('all')

  const load = useCallback(() => {
    if (!me) return
    const postCols =
      'id, title, type, status, author_id, requester_id, helper_id, created_at, matched_at, done_at'
    Promise.all([
      supabase
        .from('posts')
        .select(postCols)
        .or(`author_id.eq.${me},requester_id.eq.${me},helper_id.eq.${me}`)
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('relay_hops')
        .select('id, post_id, hop_no, status, drop_label, pickup_at, delivered_at, credits')
        .eq('carrier_id', me)
        .limit(100),
      supabase
        .from('applications')
        .select('id, listing_id, status, created_at, listing:listings(title, kind)')
        .eq('applicant_id', me)
        .limit(100),
    ]).then(([posts, hops, apps]) => {
      const failed = posts.error ?? hops.error ?? apps.error
      setError(failed ? errorText(failed) : '')
      if (failed) return
      setItems(
        buildHistory(me, {
          posts: (posts.data as HistoryPost[]) ?? [],
          hops: (hops.data as HistoryHop[]) ?? [],
          apps: (apps.data as unknown as HistoryApp[]) ?? [],
        }),
      )
    })
  }, [me])
  useEffect(load, [load])

  const shown = useMemo(
    () =>
      (items ?? []).filter(
        (i) =>
          filter === 'all' || i.kind === filter || (filter === 'asked' && i.kind === 'offered'),
      ),
    [items, filter],
  )
  const count = (k: HistoryKind) => (items ?? []).filter((i) => i.kind === k).length

  return (
    <div className="page-wide pb-6">
      <PageHeader title={t('History')} subtitle={t('Everything you asked, gave and applied for')} />

      {items && items.length > 0 && (
        <div className="grid grid-cols-3 gap-2 px-4 md:px-6">
          {(['helped', 'asked', 'applied'] as const).map((k) => (
            <div key={k} className="glass-lite rounded-2xl px-4 py-2 text-center">
              <p className="text-xl font-semibold text-ink-950 tabular-nums">
                {num(k === 'helped' ? count('helped') + count('carried') : count(k))}
              </p>
              <p className="text-xs text-ink-500">{t(KIND[k].label)}</p>
            </div>
          ))}
        </div>
      )}

      <div
        className="no-scrollbar mt-4 flex gap-2 overflow-x-auto px-4 md:px-6"
        role="tablist"
        aria-label={t('Show')}
      >
        {FILTERS.map((f) => (
          <button
            key={f.key}
            role="tab"
            aria-selected={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={`h-11 shrink-0 rounded-xl px-4 text-sm font-medium transition-colors ${
              filter === f.key ? 'bg-ink-900 text-paper' : 'hairline bg-surface/70 text-ink-700'
            }`}
          >
            {t(f.label)}
          </button>
        ))}
      </div>

      <div className="mt-4 px-4 md:px-6">
        {error && <LoadFailed error={error} again={load} />}
        {items === null ? (
          !error && <Spinner />
        ) : shown.length === 0 ? (
          <EmptyState title={t('Nothing here yet')}>
            {t('When you ask, help, carry a relay or apply, it shows up here.')}
          </EmptyState>
        ) : (
          <ol className="glass-lite divide-y divide-ink-900/8 overflow-hidden rounded-2xl lg:grid lg:grid-cols-2 2xl:grid-cols-3">
            {shown.map((i) => {
              const { icon: Icon, label } = KIND[i.kind]
              return (
                <li key={i.key}>
                  <Link
                    to={i.to}
                    className="flex items-center gap-2 px-4 py-4 transition-colors hover:bg-surface"
                  >
                    <span
                      className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${
                        i.kind === 'helped' || i.kind === 'carried'
                          ? 'bg-accent-tint text-accent-strong'
                          : 'bg-ink-100 text-ink-700'
                      }`}
                    >
                      <Icon size={17} strokeWidth={1.6} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-ink-950">{i.title}</span>
                      <span className="block text-xs text-ink-500">
                        {t(label)} · {i.status} · {timeAgo(i.at)}
                      </span>
                    </span>
                    <ChevronRight size={17} strokeWidth={1.5} className="shrink-0 text-ink-300" />
                  </Link>
                </li>
              )
            })}
          </ol>
        )}
      </div>
    </div>
  )
}
