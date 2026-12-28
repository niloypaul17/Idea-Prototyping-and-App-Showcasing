// Notifications in parts: reactions, comments, shares and tags; follow and handshake requests; chats (with
// what is going on right now); and news. Opening the page marks them read. Phones and browsers can also get
// them as push notifications (the switch at the bottom).
import { useEffect, useState, useCallback } from 'react'
import { Link } from 'react-router'
import { AtSign, Bell, BriefcaseBusiness, CalendarClock, Gamepad2, HeartHandshake, PhoneMissed, Megaphone, MessageCircle, Share2, ShieldCheck, ThumbsUp, Trash2, UserPlus, Users } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { timeAgo } from '../lib/format'
import { useActive } from '../hooks/useActive'
import { EmptyState, PageHeader, Spinner, LoadFailed } from '../components/ui'
import { PushToggle } from '../components/PushToggle'
import { noteText } from '../lib/dbText'
import { SwipeRow } from '../components/SwipeRow'
import { AnswerJoin } from '../components/JoinRequests'
import { foldAway } from '../components/Motion'
import { t as tr } from '../lib/i18n'

interface Note {
  id: string
  kind: 'mention' | 'everyone' | 'tour' | 'admin' | 'enquiry' | 'feed_comment' | 'people' | 'like' | 'share' | 'help' | 'job' | 'game' | 'event_soon' | 'call' | 'post'
  title: string
  body: string
  link: string
  read_at: string | null
  created_at: string
  actor_id: string | null
}

const ICON = { mention: AtSign, everyone: Users, tour: Megaphone, admin: Bell, enquiry: MessageCircle, feed_comment: MessageCircle, people: UserPlus, like: ThumbsUp, share: Share2, help: HeartHandshake, job: BriefcaseBusiness, game: Gamepad2, event_soon: CalendarClock, call: PhoneMissed, post: ShieldCheck }
const TABS = ['All', 'Activity', 'People', 'Chats', 'News'] as const
type Tab = (typeof TABS)[number]

function tabOf(n: Note): Tab {
  if (n.kind === 'post' || n.kind === 'like' || n.kind === 'share' || n.kind === 'feed_comment' || n.title === 'You were tagged') return 'Activity'
  if (n.kind === 'people') return 'People'
  if (n.kind === 'mention' || n.kind === 'everyone' || n.kind === 'enquiry' || n.kind === 'call') return 'Chats'
  return 'News'
}

const row = 'glass flex gap-3 rounded-[16px] p-3.5 transition-transform active:scale-[0.99]'

export default function Notifications() {
  const [notes, setNotes] = useState<Note[] | null>(null)
  const [tab, setTab] = useState<Tab>('All')
  const { items } = useActive()

  const [error, setError] = useState('')
  const load = useCallback(() => {
    void supabase
      .from('notifications')
      .select('id, kind, title, body, link, read_at, created_at, actor_id')
      .neq('kind', 'message') // private messages are on the Messages page
      .order('created_at', { ascending: false })
      .limit(60)
      .then(({ data, error: e }) => {
        setError(e ? errorText(e) : '')
        setNotes((l) => (e ? (l ?? []) : (data as Note[])))
        if (!e) void supabase.rpc('mark_notifications_read').then()
      })
  }, [])
  useEffect(load, [load])

  function remove(id: string) {
    setNotes((l) => (l ?? []).filter((x) => x.id !== id))
    void supabase.from('notifications').delete().eq('id', id).then(({ error }) => error && setNotes(notes)) // not deleted: show it again
  }

  const shown = (notes ?? []).filter((n) => tab === 'All' || tabOf(n) === tab)
  const active = tab === 'Chats' ? (items ?? []) : []

  return (
    <div className="page-wide pb-8">
      <PageHeader title={tr('Notifications')} />
      <div className="space-y-4 px-4 md:px-6">
      <div role="tablist" aria-label={tr('Kind of notification')} className="flex gap-1 overflow-x-auto">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`h-11 shrink-0 rounded-[10px] px-3 text-sm ${tab === t ? 'bg-accent-tint font-semibold text-accent-strong' : 'glass-lite text-ink-700'}`}>
            {tr(t)}
          </button>
        ))}
      </div>
      {tab === 'People' && <Link to="/people" className="btn-glass flex h-11 w-full gap-2 text-sm"><UserPlus size={16} aria-hidden /> {tr('Answer follow and handshake requests')}</Link>}
      {active.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-medium text-ink-700">{tr('Going on now')}</h2>
          <ul className="space-y-2">
            {active.map((a) => (
              <li key={a.id}>
                <Link to={a.to} className={`${row} flex-col gap-0.5`}>
                  <span className="block truncate text-[15px] font-medium text-ink-950">{a.title}</span>
                  <span className="block text-sm text-ink-700">{tr(a.label)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {error && <LoadFailed error={error} again={load} />}
      {notes === null ? (
        <Spinner />
      ) : shown.length === 0 && active.length === 0 ? (!error &&
        <EmptyState title={tr('Nothing here yet')}>{tr('Reactions, requests, chats and news show up here.')}</EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2 2xl:grid-cols-3">
          {shown.map((n) => {
            const Icon = ICON[n.kind] ?? Bell
            return (
              <li key={n.id}>
                <SwipeRow label={noteText(n.title)} actions={[{ label: tr('Delete'), icon: Trash2, danger: true, run: (r) => void foldAway(r).then(() => remove(n.id)) }]}>
                <Link to={n.link} state={n.title === 'Your game is live' ? { share: 'new' } : undefined} className={`flex gap-3 p-3.5 pr-1 ${n.read_at ? '' : 'border-l-4 border-accent-strong'}`}>
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-tint text-accent-strong">
                    <Icon size={17} strokeWidth={1.8} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-medium leading-5 text-ink-950">{noteText(n.title)}</span>
                    {n.body && <span className="mt-0.5 line-clamp-2 block text-sm leading-5 text-ink-700">{(n.kind === 'feed_comment' && n.title !== 'New reply') || n.kind === 'enquiry' ? n.body : noteText(n.body)}</span>}
                    <span className="mt-1 block text-[13px] text-ink-700">{timeAgo(n.created_at)}</span>
                  </span>
                </Link>
                {n.title === 'Join request' && n.actor_id && <AnswerJoin tour={n.link.split('/')[2]} user={n.actor_id} />}
                </SwipeRow>
              </li>
            )
          })}
        </ul>
      )}
      <PushToggle />
      </div>
    </div>
  )
}
