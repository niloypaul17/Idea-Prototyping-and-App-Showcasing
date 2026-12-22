// Events: plan something with friends: a tour, a party, a study project or anything else. This screen lists
// my events (coming up first, then past ones), with "New event" and "Join with a code". Coming ones can be
// dragged into my own order (saved for me only). One event: Tour.tsx. What each kind has: lib/events.ts.
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowDownUp, CalendarDays, ChevronRight, MapPin, Plus } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { datesLabel, dhakaToday, tourPhase } from '../lib/tours'
import { inOrder } from '../lib/events'
import { EventBadge } from '../components/EventBadge'
import { Faces } from '../components/Motion'
import { ReorderList } from '../components/ReorderList'
import { Card, EmptyState, Spinner, Notice, PageHeader, inputClass } from '../components/ui'
import { useSession } from '../hooks/useSession'
import { t as tr } from '../lib/i18n'
import type { Tour } from '../types'

type Row = Tour & {
  tour_members: { user_id: string; position: number | null; profiles: { full_name: string; avatar: string | null } | null }[]
  position?: number | null // my own order
}

// a small label: how far away, on now, ended, completed
export function TourStatus({ tour }: { tour: Pick<Tour, 'start_date' | 'end_date' | 'status'> }) {
  const today = dhakaToday()
  const phase = tourPhase(tour.start_date, tour.end_date, today)
  const days = Math.round((Date.parse(`${tour.start_date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000)
  const [text, strong] =
    tour.status === 'cancelled'
      ? [tr('Cancelled'), false]
      : tour.status === 'done'
        ? [tr('Completed'), true]
        : phase === 'open'
          ? [tr('Open now'), true]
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
  const navigate = useNavigate()

  useEffect(() => {
    if (!me) return
    supabase
      .from('tours')
      .select('*, tour_members(user_id, position, profiles(full_name, avatar))')
      .neq('event_type', 'direct')
      .order('start_date', { nullsFirst: false })
      .then(({ data, error }) => {
        if (error) setError(errorText(error))
        setTours(((data as Row[]) ?? []).map((t) => ({ ...t, position: t.tour_members.find((m) => m.user_id === me)?.position })))
      })
  }, [me])

  const today = dhakaToday()
  const isComing = (t: Row) => t.status === 'planning' && (!t.end_date || t.end_date >= today)
  const coming = inOrder((tours ?? []).filter(isComing))
  const past = (tours ?? []).filter((t) => !isComing(t)).reverse()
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
        {error && <Notice>{error}</Notice>}

        {tours === null ? (
          <Spinner />
        ) : tours.length === 0 ? (
          <EmptyState title={tr('No events yet')}>{tr('Plan a tour, a party or a study project, then send your friends the link. Everyone gets one group chat with its lists, files and calls.')}</EmptyState>
        ) : (
          <>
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
                  {(t) => <EventCard t={t} />}
                </ReorderList>
              </section>
            )}
            {past.length > 0 && (
              <section>
                <h2 className="mb-2 px-1 text-lg font-semibold text-ink-950">{tr('Past')}</h2>
                <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">{past.map((t) => <EventCard key={t.id} t={t} />)}</div>
              </section>
            )}
          </>
        )}

        <div className="grid gap-3 md:grid-cols-2">
          <Card className="p-4">
            <p className="text-base font-medium text-ink-950">{tr('Have an invite code?')}</p>
            <form onSubmit={join} className="mt-2.5 flex gap-2">
              <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={8} placeholder="K7Q2M9XA" aria-label={tr('Invite code')} className={`${inputClass} h-11! min-w-0 font-mono tracking-[0.2em] uppercase`} />
              <button type="submit" className="btn-glass h-11 shrink-0 px-4 text-sm">
                {tr('Join')}
              </button>
            </form>
          </Card>
          <Card className="p-4">
            <p className="text-base font-medium text-ink-950">{tr('Going somewhere?')}</p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <Link to="/tickets" className="btn-glass h-11 text-sm">{tr('Tickets')}</Link>
              <Link to="/stay" className="btn-glass h-11 text-sm">{tr('Hotels')}</Link>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}

function EventCard({ t }: { t: Row }) {
  return (
    <Link to={`/events/${t.id}`} className="block">
      <Card className="flex items-center gap-3 p-4 transition-transform active:scale-[0.99]">
        <EventBadge type={t.event_type} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="min-w-0 truncate text-base font-semibold text-ink-950">{t.title}</p>
            <TourStatus tour={t} />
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
        <ChevronRight size={18} strokeWidth={1.8} className="shrink-0 text-ink-500" aria-hidden />
      </Card>
    </Link>
  )
}
