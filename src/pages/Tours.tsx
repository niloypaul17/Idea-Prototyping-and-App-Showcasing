// Tours: plan a trip with friends. This screen lists my tours (coming up first, then past ones),
// with "Plan a tour" and "Join with a code". One tour: Tour.tsx. Rules and credits: migration
// 20261205090000_tours.sql.
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { CalendarDays, ChevronRight, MapPin, Plus, UsersRound } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { datesLabel, dhakaToday, tourPhase } from '../lib/tours'
import { Card, EmptyState, Notice, PageHeader, inputClass } from '../components/ui'
import type { Tour } from '../types'

type Row = Tour & { tour_members: { count: number }[] }

// a small status pill: how far away, on now, ended, completed
export function TourStatus({ tour }: { tour: Pick<Tour, 'start_date' | 'end_date' | 'status'> }) {
  const today = dhakaToday()
  const phase = tourPhase(tour.start_date, tour.end_date, today)
  const days = Math.round(
    (Date.parse(`${tour.start_date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000,
  )
  const [text, strong] =
    tour.status === 'cancelled'
      ? ['Cancelled', false]
      : tour.status === 'done'
      ? ['Completed', true]
      : phase === 'on'
        ? ['On now', true]
        : phase === 'ended'
          ? ['Ended', false]
          : [days === 1 ? 'Tomorrow' : `In ${days} days`, false]
  return (
    <span
      className={`shrink-0 rounded-md px-2.5 py-1 text-[12px] font-semibold ${
        strong ? 'bg-accent-tint text-accent-strong' : 'bg-ink-100 text-ink-700'
      }`}
    >
      {text}
    </span>
  )
}

export default function Tours() {
  const [tours, setTours] = useState<Row[] | null>(null)
  const [error, setError] = useState('')
  const [code, setCode] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    supabase
      .from('tours')
      .select('*, tour_members(count)')
      .order('start_date')
      .then(({ data, error }) => {
        if (error) setError(errorText(error))
        setTours((data as Row[]) ?? [])
      })
  }, [])

  const today = dhakaToday()
  const coming = (tours ?? []).filter((t) => t.status !== 'done' && t.end_date >= today)
  const past = (tours ?? []).filter((t) => !(t.status !== 'done' && t.end_date >= today)).reverse()

  function join(e: FormEvent) {
    e.preventDefault()
    const c = code.trim().toUpperCase()
    if (c.length === 8) navigate(`/tours/join/${c}`)
    else setError('An invite code has 8 letters and numbers.')
  }

  return (
    <div className="page-wide pb-8">
      <PageHeader
        title="Tours"
        subtitle="Plan a trip with friends"
        action={
          <Link to="/tours/new" className="btn-primary h-10 shrink-0 rounded-[10px] px-4 text-sm">
            <Plus size={16} strokeWidth={2} /> Plan a tour
          </Link>
        }
      />

      <div className="space-y-5 px-4 md:px-6">
        <Link to="/tickets" className="btn-glass h-11 w-full justify-between px-4 text-sm md:w-auto">
          Book tickets: train, bus or flight
          <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
        </Link>
        <Card className="p-4">
          <p className="text-[15px] font-medium text-ink-950">Have an invite code?</p>
          <form onSubmit={join} className="mt-2.5 flex gap-2">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              maxLength={8}
              placeholder="K7Q2M9XA"
              aria-label="Invite code"
              className={`${inputClass} h-11! font-mono tracking-[0.2em] uppercase`}
            />
            <button type="submit" className="btn-glass h-11 shrink-0 px-4 text-sm">
              Join
            </button>
          </form>
        </Card>

        {error && <Notice>{error}</Notice>}

        {tours === null ? (
          <div className="h-24" />
        ) : tours.length === 0 ? (
          <EmptyState title="No tours yet">
            Plan one, invite friends, finish it together: 2 Shabash points each.
          </EmptyState>
        ) : (
          <>
            {coming.length > 0 && <TourList title="Coming up" tours={coming} />}
            {past.length > 0 && <TourList title="Past" tours={past} />}
          </>
        )}
      </div>
    </div>
  )
}

function TourList({ title, tours }: { title: string; tours: Row[] }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-[15px] font-semibold text-ink-950">{title}</h2>
      <div className="grid gap-2.5 lg:grid-cols-2 2xl:grid-cols-3">
        {tours.map((t) => (
          <Link key={t.id} to={`/tours/${t.id}`} className="block">
            <Card className="flex items-center gap-3 p-4 transition-transform active:scale-[0.99]">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-[15px] font-medium text-ink-950">{t.title}</p>
                  <TourStatus tour={t} />
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-ink-500">
                  <span className="flex items-center gap-1">
                    <MapPin size={13} strokeWidth={1.7} /> {t.destination}
                  </span>
                  <span className="flex items-center gap-1">
                    <CalendarDays size={13} strokeWidth={1.7} /> {datesLabel(t)}
                  </span>
                  <span className="flex items-center gap-1">
                    <UsersRound size={13} strokeWidth={1.7} /> {t.tour_members[0]?.count ?? 1}
                  </span>
                </p>
              </div>
              <ChevronRight size={18} strokeWidth={1.6} className="shrink-0 text-ink-300" />
            </Card>
          </Link>
        ))}
      </div>
    </section>
  )
}
