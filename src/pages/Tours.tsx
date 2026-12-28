// Events: plan something with friends: a tour, a party, a study project or anything else. This screen lists
// my events (coming up first, then past ones), with "New event" and "Join with a code". Coming ones can be
// dragged into my own order (saved for me only); pinned ones stay on top. Hold a card (computer: right-click or
// "…") for its menu, EventMenu.tsx. One event: Tour.tsx. What each kind has: lib/events.ts.
import { keep, kept } from '../lib/kept'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowDownUp, BellOff, CalendarDays, MapPin, MoreHorizontal, Pin, Plus } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { datesLabel, dhakaToday, tourPhase } from '../lib/tours'
import { inOrder, pinnedFirst } from '../lib/events'
import { myChats, type ChatRow } from '../lib/chats'
import { useHold } from '../hooks/useHold'
import { EventMenu } from '../components/tour/EventMenu'
import { EventBadge } from '../components/EventBadge'
import { Faces } from '../components/Motion'
import { Happening } from '../components/tour/Happening'
import { ReorderList } from '../components/ReorderList'
import { Card, EmptyState, Spinner, PageHeader, inputClass, LoadFailed } from '../components/ui'
import { useSession } from '../hooks/useSession'
import { num, t as tr } from '../lib/i18n'
import type { Tour } from '../types'

type Row = Tour & {
  tour_members: { user_id: string; position: number | null; role: string; profiles: { full_name: string; avatar: string | null } | null }[]
  position?: number | null // my own order
}

// a small label: how far away, on now, ended, completed
export function TourStatus({ tour }: { tour: Pick<Tour, 'start_date' | 'end_date' | 'status'> }) {
  const today = dhakaToday()
  const phase = tourPhase(tour.start_date, tour.end_date, today)
  if (phase === 'open' && tour.status === 'planning') return null // no date: the line with the dates says so
  const days = Math.round((Date.parse(`${tour.start_date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000)
  const [text, strong] =
    tour.status === 'cancelled'
      ? [tr('Cancelled'), false]
      : tour.status === 'done'
        ? [tr('Completed'), true]
        : phase === 'on'
          ? [tr('On now'), true]
          : phase === 'ended'
            ? [tr('Ended'), false]
            : [days === 1 ? tr('Tomorrow') : tr('In {n} days', { n: days }), false]
  return (
    <span className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold ${strong ? 'bg-accent-tint text-accent-strong' : 'bg-ink-100 text-ink-700'}`}>
      {text}
    </span>
  )
}

export default function Tours() {
  const me = useSession().session?.user.id ?? ''
  const [tours, setTours] = useState<Row[] | null>(null)
  const [error, setError] = useState('')
  const [code, setCode] = useState('')
  const [chats, setChats] = useState<Record<string, ChatRow>>({}) // pinned, muted, unread
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const hold = useHold(setMenuFor)
  const round = tours?.length ?? 0 // the list of open events is asked again when my own list changes
  const navigate = useNavigate()

  const load = useCallback(() => {
    if (!me) return
    setTours((l) => l ?? kept(me, 'events'))
    void myChats().then((r) => setChats(Object.fromEntries(r.map((c) => [c.id, c]))), () => {})
    void supabase
      .from('tours')
      .select('*, tour_members(user_id, position, role, profiles(full_name, avatar))')
      .neq('event_type', 'direct')
      .order('start_date', { nullsFirst: false })
      .then(({ data, error }) => {
        setError(error ? errorText(error) : '')
        if (error) return setTours((l) => l ?? [])
        const rows = (data as Row[]).map((t) => ({ ...t, position: t.tour_members.find((m) => m.user_id === me)?.position }))
        setTours(rows)
        keep(me, 'events', rows)
      })
  }, [me])
  useEffect(load, [load])
  useEffect(() => {
    if (!note) return
    const timer = window.setTimeout(() => setNote(''), 2500)
    return () => window.clearTimeout(timer)
  }, [note])

  const today = dhakaToday()
  const isComing = (t: Row) => t.status === 'planning' && (!t.end_date || t.end_date >= today)
  const all = (tours ?? []).map((t) => ({ ...t, pinned_at: chats[t.id]?.pinned_at }))
  const pinned = pinnedFirst(all.filter((t) => t.pinned_at)) // on top, whatever the dragged order
  const coming = inOrder(all.filter((t) => !t.pinned_at && isComing(t)))
  const past = all.filter((t) => !t.pinned_at && !isComing(t)).reverse()
  const menuTour = all.find((t) => t.id === menuFor)
  const card = (t: Row) => <EventCard key={t.id} t={t} chat={chats[t.id]} hold={hold(t.id)} onMenu={() => setMenuFor(t.id)} />
  const byDate = coming.every((t, i) => i === 0 || (coming[i - 1].start_date ?? '9') <= (t.start_date ?? '9'))

  async function order(ids: string[]) {
    setTours((all) => (all ?? []).map((t) => (ids.includes(t.id) ? { ...t, position: ids.indexOf(t.id) + 1 } : t)))
    const { error } = await supabase.rpc('reorder_my_events', { p_ids: ids })
    if (error) setError(errorText(error))
  }

  function join(e: FormEvent) {
    e.preventDefault()
    const c = code.trim().toUpperCase()
    if (c.length === 8) navigate(`/events/join/${c}`)
    else setError(tr('An invite code has 8 letters and numbers.'))
  }

  return (
    <div className="page-wide pb-8">
      <PageHeader
        title={tr('Events')}
        subtitle={tr('Tours, parties and study projects with friends')}
        action={
          <Link to="/events/new" className="btn-primary">
            <Plus size={18} strokeWidth={2} aria-hidden /> {tr('New')}
          </Link>
        }
      />

      <div className="space-y-5 px-4 md:px-6">
        {error && <LoadFailed error={error} again={load} />}

        <Card className="p-4 md:flex md:items-center md:justify-between md:gap-6">
          <p className="text-base font-medium text-ink-950">{tr('Have an invite code?')}</p>
          <form onSubmit={join} className="mt-2.5 flex gap-2 md:mt-0 md:w-96">
            <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={8} placeholder="K7Q2M9XA" aria-label={tr('Invite code')} className={`${inputClass} h-11! min-w-0 font-mono tracking-[0.2em] uppercase`} />
            <button type="submit" className="btn-glass h-11 shrink-0 px-4 text-sm">
              {tr('Join')}
            </button>
          </form>
        </Card>

        <Happening key={round} />

        {tours === null ? (
          <Spinner />
        ) : tours.length === 0 ? (
          <EmptyState title={tr('No events yet')}>{tr('Plan a tour, a party or a study project, then send your friends the link. Everyone gets one group chat with its lists, files and calls.')}</EmptyState>
        ) : (
          <>
            {pinned.length > 0 && (
              <section>
                <h2 className="mb-2 flex min-h-11 items-center px-1 text-lg font-semibold text-ink-950">{tr('Pinned')}</h2>
                <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">{pinned.map(card)}</div>
              </section>
            )}
            {coming.length > 0 && (
              <section>
                <div className="mb-2 flex min-h-11 items-center gap-2 px-1">
                  <h2 className="flex-1 text-lg font-semibold text-ink-950">{tr('Coming up')}</h2>
                  {!byDate && (
                    <button type="button" className="btn-glass h-11 gap-1.5 px-3 text-sm" onClick={() => void order([...coming].sort((a, b) => (a.start_date ?? '9').localeCompare(b.start_date ?? '9')).map((t) => t.id))}>
                      <ArrowDownUp size={15} aria-hidden /> {tr('Sort by date')}
                    </button>
                  )}
                </div>
                <ReorderList items={coming} onOrder={(ids) => void order(ids)} nameOf={(t) => t.title} className="space-y-2.5">
                  {card}
                </ReorderList>
              </section>
            )}
            {past.length > 0 && (
              <section>
                <h2 className="mb-2 px-1 text-lg font-semibold text-ink-950">{tr('Past')}</h2>
                <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">{past.map(card)}</div>
              </section>
            )}
          </>
        )}
      </div>
      {menuTour && (
        <EventMenu
          tour={menuTour}
          chat={chats[menuTour.id]}
          me={me}
          isOwner={menuTour.tour_members.find((m) => m.user_id === me)?.role === 'owner'}
          members={menuTour.tour_members.length}
          onChanged={(n) => (load(), n && setNote(n))}
          onClose={() => setMenuFor(null)}
        />
      )}
      {note && <p className="chat-toast" role="status">{note}</p>}
    </div>
  )
}

function EventCard({ t, chat, hold, onMenu }: { t: Row; chat?: ChatRow; hold: ReturnType<ReturnType<typeof useHold>>; onMenu: () => void }) {
  return (
    <div className="event-card glass flex items-center rounded-2xl transition-transform active:scale-[0.99]" {...hold}>
      <Link to={`/events/${t.id}`} draggable={false} className="flex min-w-0 flex-1 items-center gap-3 p-4 md:pr-1">
        <EventBadge type={t.event_type} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="min-w-0 truncate text-base font-semibold text-ink-950">{t.title}</p>
            <TourStatus tour={t} />
            {chat?.pinned_at && <Pin size={15} className="shrink-0 text-ink-500" aria-label={tr('Pinned')} />}
            {chat?.muted && <BellOff size={15} className="shrink-0 text-ink-500" aria-label={tr('Muted')} />}
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-ink-500">
            <span className="flex items-center gap-1">
              <CalendarDays size={14} strokeWidth={1.8} aria-hidden /> {datesLabel(t)}
            </span>
            {t.destination && (
              <span className="flex min-w-0 items-center gap-1">
                <MapPin size={14} strokeWidth={1.8} className="shrink-0" aria-hidden /> <span className="truncate">{t.destination}</span>
              </span>
            )}
          </p>
          <span className="mt-2 flex items-center gap-2 text-sm text-ink-500">
            <Faces people={t.tour_members.map((m) => ({ name: m.profiles?.full_name ?? '', photo: m.profiles?.avatar }))} size={26} />
            {t.tour_members.length === 1 ? tr('1 person') : tr('{n} people', { n: t.tour_members.length })}
          </span>
        </div>
        {Boolean(chat?.unread) && (
          <span className="grid h-6 min-w-6 shrink-0 place-items-center rounded-full bg-urgent px-1.5 text-[13px] font-semibold text-white tabular-nums" aria-label={tr('{n} unread', { n: chat!.unread })}>
            {chat!.unread > 99 ? num('99+') : num(chat!.unread)}
          </span>
        )}
      </Link>
      {/* phones: hold the card; the button is still there for screen readers and keyboards */}
      <button type="button" onClick={onMenu} aria-label={tr('More for {name}', { name: t.title })} className="size-11 shrink-0 place-items-center rounded-[10px] text-ink-700 hover:bg-ink-100 max-md:sr-only focus-visible:not-sr-only md:mr-2 md:grid">
        <MoreHorizontal size={20} aria-hidden />
      </button>
    </div>
  )
}
