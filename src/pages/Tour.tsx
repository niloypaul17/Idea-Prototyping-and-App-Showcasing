// One tour, for its members. Top: where, when, the meeting point and the invite link; when the tour
// is over, the "We did it" card (credits). Below, four tabs:
//   Plan      day-by-day items with times
//   Checklist who brings what (tick when done)
//   Costs     who paid what, split evenly, "who pays whom" (notes only, nobody pays in the app)
//   People    who is in, who confirmed; leave or delete
// The database decides who may see or change what (RLS) and pays the credits (confirm_tour_done).
import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router'
import {
  CalendarDays,
  Check,
  Clock,
  Copy,
  MapPin,
  PartyPopper,
  Plus,
  Share2,
  Trash2,
  X,
} from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { ReportButton } from '../components/ReportSheet'
import { useSession } from '../hooks/useSession'
import { datesLabel, dayLabel, dhakaToday, inviteLink, settleUp, tourPhase } from '../lib/tours'
import { Avatar, Button, Card, EmptyState, Notice, inputClass } from '../components/ui'
import type { Tour as TourT, TourCost, TourItem, TourMember } from '../types'
import { TourStatus } from './Tours'

type Tab = 'plan' | 'check' | 'costs' | 'people'
const TABS: { id: Tab; label: string }[] = [
  { id: 'plan', label: 'Plan' },
  { id: 'check', label: 'Checklist' },
  { id: 'costs', label: 'Costs' },
  { id: 'people', label: 'People' },
]

const taka = (n: number) => `৳${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

export default function Tour() {
  const { id = '' } = useParams()
  const { session } = useSession()
  const me = session?.user.id ?? ''
  const navigate = useNavigate()
  const [tour, setTour] = useState<TourT | null | undefined>(undefined)
  const [members, setMembers] = useState<TourMember[]>([])
  const [items, setItems] = useState<TourItem[]>([])
  const [costs, setCosts] = useState<TourCost[]>([])
  const [tab, setTab] = useState<Tab>('plan')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const [t, m, i, c] = await Promise.all([
      supabase.from('tours').select('*').eq('id', id).maybeSingle(),
      supabase
        .from('tour_members')
        .select('*, profiles(full_name)')
        .eq('tour_id', id)
        .order('joined_at'),
      supabase.from('tour_items').select('*').eq('tour_id', id).order('created_at'),
      supabase.from('tour_costs').select('*').eq('tour_id', id).order('created_at'),
    ])
    const err = t.error ?? m.error ?? i.error ?? c.error
    if (err) setError(errorText(err))
    setTour((t.data as TourT) ?? null)
    setMembers((m.data as TourMember[]) ?? [])
    setItems((i.data as TourItem[]) ?? [])
    setCosts(((c.data as TourCost[]) ?? []).map((x) => ({ ...x, amount: Number(x.amount) })))
  }, [id])

  useEffect(() => {
    void load()
  }, [load])

  // first names by id, for "Rafi brings…" and "Mitu paid…"
  const names = useMemo(
    () =>
      Object.fromEntries(
        members.map((m) => [
          m.user_id,
          m.user_id === me ? 'You' : (m.profiles?.full_name?.split(' ')[0] ?? 'Someone'),
        ]),
      ),
    [members, me],
  )

  // run a change, then reload; show the database's message if it refuses
  async function act(run: () => PromiseLike<{ error: unknown }>) {
    setError('')
    const { error } = await run()
    if (error) setError(errorText(error as Parameters<typeof errorText>[0]))
    await load()
  }

  if (tour === undefined) return <div className="h-40" />
  if (tour === null)
    return (
      <div className="mx-auto max-w-[620px] p-4">
        <EmptyState title="Tour not found">You may have left it, or it was deleted.</EmptyState>
      </div>
    )

  const mine = members.find((m) => m.user_id === me)
  const isOwner = mine?.role === 'owner'

  return (
    <div className="mx-auto max-w-[760px] px-4 pb-8 pt-4 md:px-6 md:pt-6">
      <Header tour={tour} members={members.length} />
      <Finish tour={tour} members={members} me={me} onDone={load} />

      {/* tabs */}
      <div
        role="tablist"
        aria-label="Tour sections"
        className="glass mt-4 grid grid-cols-4 gap-1 rounded-2xl p-1"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`h-9 rounded-xl text-[13px] font-medium transition-colors ${
              tab === t.id ? 'bg-surface text-ink-950 shadow-sm' : 'text-ink-500 hover:text-ink-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {error && (
          <div className="mb-3">
            <Notice>{error}</Notice>
          </div>
        )}
        {tab === 'plan' && <PlanTab tour={tour} items={items} me={me} act={act} />}
        {tab === 'check' && (
          <CheckTab tour={tour} items={items} members={members} names={names} act={act} />
        )}
        {tab === 'costs' && (
          <CostsTab tour={tour} costs={costs} members={members} names={names} me={me} act={act} />
        )}
        {tab === 'people' && (
          <PeopleTab
            tour={tour}
            members={members}
            names={names}
            me={me}
            isOwner={isOwner}
            onLeft={() => navigate('/tours', { replace: true })}
            act={act}
          />
        )}
      </div>
    </div>
  )
}

type Act = (run: () => PromiseLike<{ error: unknown }>) => Promise<void>

function Header({ tour, members }: { tour: TourT; members: number }) {
  const [copied, setCopied] = useState(false)
  const link = inviteLink(window.location.origin, tour.invite_code)
  const canShare = typeof navigator.share === 'function' // phones: the share sheet; else copy

  async function share() {
    const text = `Join my tour “${tour.title}” on Haatmilao: ${link}`
    if (canShare) {
      await navigator.share({ title: tour.title, text, url: link }).catch(() => {})
    } else {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    }
  }

  const osm =
    tour.meet_lat != null && tour.meet_lng != null
      ? `https://www.openstreetmap.org/?mlat=${tour.meet_lat}&mlon=${tour.meet_lng}#map=17/${tour.meet_lat}/${tour.meet_lng}`
      : null

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <h1 className="text-[24px] font-semibold leading-8 tracking-tight text-ink-950">
          {tour.title}
        </h1>
        <div className="flex shrink-0 items-center gap-1">
          <TourStatus tour={tour} />
          <ReportButton kind="tour" target={tour.id} targetUser={tour.created_by} look="icon" />
        </div>
      </div>
      <div className="mt-2 space-y-1.5 text-sm text-ink-700">
        <p className="flex items-center gap-2">
          <MapPin size={16} strokeWidth={1.7} className="shrink-0 text-accent-strong" />
          {tour.destination} · {members === 1 ? '1 person' : `${members} people`}
        </p>
        <p className="flex items-center gap-2">
          <CalendarDays size={16} strokeWidth={1.7} className="shrink-0 text-accent-strong" />
          {datesLabel(tour)}
        </p>
        {(tour.meet_label || tour.meet_at) && (
          <p className="flex items-center gap-2">
            <Clock size={16} strokeWidth={1.7} className="shrink-0 text-accent-strong" />
            <span className="min-w-0">
              Meet
              {tour.meet_label && (
                <>
                  {' at '}
                  {osm ? (
                    <a
                      href={osm}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-accent-strong"
                    >
                      {tour.meet_label}
                    </a>
                  ) : (
                    tour.meet_label
                  )}
                </>
              )}
              {tour.meet_at &&
                ` · ${new Intl.DateTimeFormat('en-GB', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                  timeZone: 'Asia/Dhaka',
                }).format(new Date(tour.meet_at))}`}
            </span>
          </p>
        )}
      </div>
      {tour.status === 'planning' && (
        <div className="mt-4 flex items-center gap-2 rounded-[14px] bg-ink-100/60 p-2 pl-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-ink-500">Invite code</p>
            <p className="font-mono text-[15px] font-semibold tracking-[0.2em] text-ink-950">
              {tour.invite_code}
            </p>
          </div>
          <button onClick={() => void share()} className="btn-glass h-10 shrink-0 px-3 text-sm">
            {copied ? <Check size={16} /> : canShare ? <Share2 size={16} /> : <Copy size={16} />}
            {copied ? 'Link copied' : 'Invite'}
          </button>
        </div>
      )}
    </Card>
  )
}

// After the last day: "We did it". Credits when most of the group confirms (rules in the migration).
function Finish({
  tour,
  members,
  me,
  onDone,
}: {
  tour: TourT
  members: TourMember[]
  me: string
  onDone: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const today = dhakaToday()
  if (tourPhase(tour.start_date, tour.end_date, today) === 'upcoming') return null
  if (tour.status === 'planning' && today < tour.end_date) return null // still on: wait for the last day

  const confirmed = members.filter((m) => m.confirmed_done).length
  const iConfirmed = members.find((m) => m.user_id === me)?.confirmed_done

  async function confirm() {
    setBusy(true)
    setMsg('')
    const { data, error } = await supabase.rpc('confirm_tour_done', { p_tour: tour.id })
    setBusy(false)
    if (error) return setMsg(errorText(error))
    const r = data as { status: string; paid_me: number }
    setMsg(
      r.paid_me
        ? 'Well done! You earned 2 credits.'
        : r.status === 'done'
          ? 'Thanks for confirming.'
          : 'Thanks! Credits come when most of the group confirms.',
    )
    onDone()
  }

  return (
    <Card className="mt-3 flex items-start gap-3 p-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-tint text-accent-strong">
        <PartyPopper size={20} strokeWidth={1.7} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium text-ink-950">
          {tour.status === 'done' ? 'Tour completed' : 'Did the tour happen?'}
        </p>
        <p className="mt-0.5 text-xs leading-5 text-ink-500">
          {confirmed} of {members.length} confirmed.{' '}
          {members.length < 3
            ? 'Credits need 3 or more people on the tour.'
            : 'When more than half confirm, everyone who confirmed earns 2 credits.'}
        </p>
        {msg && <p className="mt-1.5 text-sm font-medium text-accent-strong">{msg}</p>}
        {!iConfirmed && (
          <Button onClick={confirm} busy={busy} className="mt-3 h-10! px-4! text-sm!">
            We did it
          </Button>
        )}
      </div>
    </Card>
  )
}

// every day of the tour, in order ('YYYY-MM-DD')
function tourDays(t: TourT) {
  const out: string[] = []
  for (
    let d = Date.parse(`${t.start_date}T00:00:00Z`);
    d <= Date.parse(`${t.end_date}T00:00:00Z`);
    d += 86400000
  )
    out.push(new Date(d).toISOString().slice(0, 10))
  return out
}

function PlanTab({ tour, items, act }: { tour: TourT; items: TourItem[]; me: string; act: Act }) {
  const days = tourDays(tour)
  const [day, setDay] = useState(days[0])
  const [time, setTime] = useState('')
  const [text, setText] = useState('')
  const plan = items
    .filter((i) => i.kind === 'plan')
    .sort((a, b) => `${a.day}${a.at_time ?? '99'}`.localeCompare(`${b.day}${b.at_time ?? '99'}`))

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    await act(() =>
      supabase.from('tour_items').insert({
        tour_id: tour.id,
        kind: 'plan',
        day,
        at_time: time || null,
        text: text.trim(),
      }),
    )
    setText('')
    setTime('')
  }

  return (
    <div className="space-y-4">
      {days.map((d, n) => {
        const list = plan.filter((i) => i.day === d)
        return (
          <section key={d}>
            <h3 className="mb-2 px-1 text-[13px] font-semibold text-ink-700">
              Day {n + 1} · {dayLabel(d)}
            </h3>
            {list.length === 0 ? (
              <p className="px-1 text-sm text-ink-500">Nothing planned yet.</p>
            ) : (
              <Card className="divide-y divide-ink-100/80 overflow-hidden">
                {list.map((i) => (
                  <Row key={i.id}>
                    <span className="w-12 shrink-0 font-mono text-xs text-ink-500">
                      {i.at_time?.slice(0, 5) ?? ''}
                    </span>
                    <span className="min-w-0 flex-1 text-sm text-ink-900">{i.text}</span>
                    <RemoveButton
                      label={`Remove ${i.text}`}
                      onClick={() => act(() => supabase.from('tour_items').delete().eq('id', i.id))}
                    />
                  </Row>
                ))}
              </Card>
            )}
          </section>
        )
      })}

      <AddForm onSubmit={add} label="Add to the plan">
        <div className="flex gap-2">
          <select
            value={day}
            onChange={(e) => setDay(e.target.value)}
            aria-label="Day"
            className={`${inputClass} h-11! w-auto! shrink-0 pr-2`}
          >
            {days.map((d, n) => (
              <option key={d} value={d}>
                Day {n + 1}
              </option>
            ))}
          </select>
          <input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            aria-label="Time"
            className={`${inputClass} h-11! w-[110px]! shrink-0`}
          />
        </div>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={140}
          placeholder="Bus leaves from Kalabagan"
          aria-label="What"
          className={`${inputClass} h-11!`}
        />
      </AddForm>
    </div>
  )
}

function CheckTab({
  tour,
  items,
  members,
  names,
  act,
}: {
  tour: TourT
  items: TourItem[]
  members: TourMember[]
  names: Record<string, string>
  act: Act
}) {
  const [text, setText] = useState('')
  const [who, setWho] = useState('')
  const list = items
    .filter((i) => i.kind === 'check')
    .sort((a, b) => Number(a.done) - Number(b.done))

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    await act(() =>
      supabase
        .from('tour_items')
        .insert({ tour_id: tour.id, kind: 'check', text: text.trim(), assigned_to: who || null }),
    )
    setText('')
  }

  return (
    <div className="space-y-4">
      {list.length === 0 ? (
        <p className="px-1 text-sm text-ink-500">
          Add what to bring and who brings it: tickets, power bank, first-aid kit…
        </p>
      ) : (
        <Card className="divide-y divide-ink-100/80 overflow-hidden">
          {list.map((i) => (
            <Row key={i.id}>
              <button
                role="checkbox"
                aria-checked={i.done}
                aria-label={i.text}
                onClick={() =>
                  act(() => supabase.from('tour_items').update({ done: !i.done }).eq('id', i.id))
                }
                className={`flex size-6 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                  i.done ? 'border-accent bg-accent text-white' : 'border-ink-300 bg-surface/70'
                }`}
              >
                {i.done && <Check size={15} strokeWidth={2.5} />}
              </button>
              <span
                className={`min-w-0 flex-1 text-sm ${i.done ? 'text-ink-500 line-through' : 'text-ink-900'}`}
              >
                {i.text}
              </span>
              {i.assigned_to && (
                <span className="shrink-0 rounded-full bg-accent-tint px-2 py-0.5 text-[11px] font-medium text-accent-strong">
                  {names[i.assigned_to] ?? 'Someone'}
                </span>
              )}
              <RemoveButton
                label={`Remove ${i.text}`}
                onClick={() => act(() => supabase.from('tour_items').delete().eq('id', i.id))}
              />
            </Row>
          ))}
        </Card>
      )}

      <AddForm onSubmit={add} label="Add to the checklist">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={140}
          placeholder="Power bank"
          aria-label="What"
          className={`${inputClass} h-11!`}
        />
        <select
          value={who}
          onChange={(e) => setWho(e.target.value)}
          aria-label="Who brings it"
          className={`${inputClass} h-11!`}
        >
          <option value="">Anyone</option>
          {members.map((m) => (
            <option key={m.user_id} value={m.user_id}>
              {names[m.user_id]}
            </option>
          ))}
        </select>
      </AddForm>
    </div>
  )
}

function CostsTab({
  tour,
  costs,
  members,
  names,
  me,
  act,
}: {
  tour: TourT
  costs: TourCost[]
  members: TourMember[]
  names: Record<string, string>
  me: string
  act: Act
}) {
  const [note, setNote] = useState('')
  const [amount, setAmount] = useState('')
  const [payer, setPayer] = useState(me)
  const s = settleUp(
    members.map((m) => m.user_id),
    costs,
  )
  const name = (id: string) => names[id] ?? 'Someone who left'

  async function add(e: FormEvent) {
    e.preventDefault()
    const n = Number(amount)
    if (!note.trim() || !(n > 0)) return
    await act(() =>
      supabase
        .from('tour_costs')
        .insert({ tour_id: tour.id, paid_by: payer || me, amount: n, note: note.trim() }),
    )
    setNote('')
    setAmount('')
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5">
        <Card className="p-3">
          <p className="text-xs text-ink-500">Spent in all</p>
          <p className="mt-1 font-mono text-[20px] font-semibold tabular-nums text-ink-950">
            {taka(s.total)}
          </p>
        </Card>
        <Card className="p-3">
          <p className="text-xs text-ink-500">Each person’s share</p>
          <p className="mt-1 font-mono text-[20px] font-semibold tabular-nums text-ink-950">
            {taka(s.share)}
          </p>
        </Card>
      </div>

      {s.transfers.length > 0 && (
        <section>
          <h3 className="mb-2 px-1 text-[13px] font-semibold text-ink-700">To even it out</h3>
          <Card className="divide-y divide-ink-100/80 overflow-hidden">
            {s.transfers.map((t, n) => (
              <Row key={n}>
                <span className="min-w-0 flex-1 text-sm text-ink-900">
                  <b className="font-medium">{name(t.from)}</b> {t.from === me ? 'pay' : 'pays'}{' '}
                  <b className="font-medium">{name(t.to)}</b>
                </span>
                <span className="shrink-0 font-mono text-sm font-semibold tabular-nums">
                  {taka(t.amount)}
                </span>
              </Row>
            ))}
          </Card>
        </section>
      )}

      {costs.length > 0 && (
        <section>
          <h3 className="mb-2 px-1 text-[13px] font-semibold text-ink-700">Who paid what</h3>
          <Card className="divide-y divide-ink-100/80 overflow-hidden">
            {costs.map((c) => (
              <Row key={c.id}>
                <span className="min-w-0 flex-1 text-sm text-ink-900">
                  {c.note}
                  <span className="block text-xs text-ink-500">{name(c.paid_by)} paid</span>
                </span>
                <span className="shrink-0 font-mono text-sm tabular-nums">{taka(c.amount)}</span>
                {(c.created_by === me || c.paid_by === me) && (
                  <RemoveButton
                    label={`Remove ${c.note}`}
                    onClick={() => act(() => supabase.from('tour_costs').delete().eq('id', c.id))}
                  />
                )}
              </Row>
            ))}
          </Card>
        </section>
      )}

      <AddForm onSubmit={add} label="Note a cost">
        <div className="flex gap-2">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={80}
            placeholder="Bus tickets"
            aria-label="What for"
            className={`${inputClass} h-11! min-w-0`}
          />
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
            inputMode="decimal"
            placeholder="৳ 1200"
            aria-label="Amount in taka"
            className={`${inputClass} h-11! w-[110px]! shrink-0`}
          />
        </div>
        <select
          value={payer}
          onChange={(e) => setPayer(e.target.value)}
          aria-label="Who paid"
          className={`${inputClass} h-11!`}
        >
          {members.map((m) => (
            <option key={m.user_id} value={m.user_id}>
              {m.user_id === me ? 'I paid' : `${names[m.user_id]} paid`}
            </option>
          ))}
        </select>
      </AddForm>
      <p className="px-1 text-xs leading-5 text-ink-500">
        Notes only: settle up in cash or bKash among yourselves. Haatmilao never handles money.
      </p>
    </div>
  )
}

function PeopleTab({
  tour,
  members,
  names,
  me,
  isOwner,
  onLeft,
  act,
}: {
  tour: TourT
  members: TourMember[]
  names: Record<string, string>
  me: string
  isOwner: boolean
  onLeft: () => void
  act: Act
}) {
  const [sure, setSure] = useState(false)

  async function leaveOrDelete() {
    const { error } = isOwner
      ? await supabase.from('tours').delete().eq('id', tour.id)
      : await supabase.from('tour_members').delete().eq('tour_id', tour.id).eq('user_id', me)
    if (!error) onLeft()
    else await act(async () => ({ error }))
  }

  return (
    <div className="space-y-4">
      <Card className="divide-y divide-ink-100/80 overflow-hidden">
        {members.map((m) => (
          <Row key={m.user_id}>
            <Avatar name={m.profiles?.full_name ?? names[m.user_id]} size={34} />
            <span className="min-w-0 flex-1 truncate text-sm text-ink-900">
              {m.user_id === me ? 'You' : (m.profiles?.full_name ?? 'Someone')}
              {m.role === 'owner' && <span className="ml-1.5 text-xs text-ink-500">· planner</span>}
            </span>
            {m.confirmed_done && (
              <span className="flex shrink-0 items-center gap-1 text-[11px] font-medium text-accent-strong">
                <Check size={13} strokeWidth={2.4} /> Confirmed
              </span>
            )}
          </Row>
        ))}
      </Card>

      {tour.status === 'planning' &&
        (sure ? (
          <Card className="p-4">
            <p className="text-sm text-ink-900">
              {isOwner
                ? 'Delete this tour for everyone? The plan, checklist and costs go too.'
                : 'Leave this tour? You can join again with the code.'}
            </p>
            <div className="mt-3 flex gap-2">
              <Button kind="danger" className="h-10! px-4! text-sm!" onClick={leaveOrDelete}>
                {isOwner ? 'Delete tour' : 'Leave'}
              </Button>
              <Button kind="quiet" className="h-10! px-4! text-sm!" onClick={() => setSure(false)}>
                Cancel
              </Button>
            </div>
          </Card>
        ) : (
          <button
            onClick={() => setSure(true)}
            className="flex items-center gap-2 px-1 text-sm text-ink-500 hover:text-urgent"
          >
            <Trash2 size={15} strokeWidth={1.7} /> {isOwner ? 'Delete tour' : 'Leave tour'}
          </button>
        ))}
    </div>
  )
}

// small shared pieces
function Row({ children }: { children: ReactNode }) {
  return <div className="flex items-center gap-3 px-4 py-3">{children}</div>
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className="flex size-7 shrink-0 items-center justify-center rounded-lg text-ink-300 hover:bg-ink-100 hover:text-ink-700"
    >
      <X size={15} strokeWidth={2} />
    </button>
  )
}

function AddForm({
  onSubmit,
  label,
  children,
}: {
  onSubmit: (e: FormEvent) => void
  label: string
  children: ReactNode
}) {
  return (
    <form onSubmit={onSubmit}>
      <Card className="space-y-2 p-3">
        <p className="px-1 text-[13px] font-medium text-ink-700">{label}</p>
        {children}
        <button type="submit" className="btn-glass h-10 w-full text-sm">
          <Plus size={16} strokeWidth={2} /> Add
        </button>
      </Card>
    </form>
  )
}
