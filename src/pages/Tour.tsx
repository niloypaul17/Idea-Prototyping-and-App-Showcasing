// One tour, for its members, laid out like Messenger: the group chat fills the screen (the app's own
// bars hide on phones). Top: back, the tour (tap it for chat settings), voice call, video call.
// Everything else opens from the "+" tray or chat settings, in a panel over the chat (docked on the
// right on wide screens). Open a panel from a link with ?tab=map and so on:
//   settings  the tour, invite code, every section, chat theme and one-tap emoji
//   plan      day-by-day items with times          check   who brings what
//   costs     who paid what, "who pays whom"        map     destination, checkpoints, check-ins
//   files     photos, voice notes, tickets, files   people  roles, safety codes, leave, cancel, delete
//   pinned    pinned messages                       look    chat background and one-tap emoji
// The chat is end-to-end encrypted (components/tour/TourChat.tsx), so are calls (lib/call.ts).
// The database decides who may see or change what (RLS) and pays the credits (confirm_tour_done).
import { JoinRequests } from '../components/JoinRequests'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckSquare,
  ChevronRight,
  Copy,
  FolderOpen,
  ImagePlus,
  Info,
  LoaderCircle,
  LogOut,
  Map as MapIcon,
  MapPin,
  Palette,
  PartyPopper,
  Link2,
  ListTodo,
  Utensils,
  Phone,
  Pin,
  Share2,
  ShieldCheck,
  Trash2,
  Users,
  Video,
  Wallet,
  X,
} from 'lucide-react'
import { clearWallpaper, setWallpaper, useWallpaper } from '../lib/chatWallpaper'
import { TourChat, useTourLock } from '../components/tour/TourChat'
import { CallScreen } from '../components/tour/CallScreen'
import { TourFiles } from '../components/tour/TourFiles'
import { TourMap } from '../components/tour/TourMap'
import { QUICK_EMOJI } from '../components/tour/EmojiPicker'
import { Sheet } from '../components/Sheet'
import { safetyCode, type TourLock } from '../lib/e2ee'
import type { CallKind } from '../lib/call'
import { CHAT_BACKGROUNDS, TOUR_TABS, type TourTabId } from '../lib/tourChat'
import { supabase, errorText } from '../lib/supabase'
import { ReportButton } from '../components/ReportSheet'
import { useSession } from '../hooks/useSession'
import { datesLabel, dayLabel, dhakaToday, inviteLink, settleUp, tourPhase } from '../lib/tours'
import { Avatar, Button, Card, EmptyState, Notice, Spinner, inputClass } from '../components/ui'
import { hasTool, headCount, inOrder } from '../lib/events'
import { Faces, TickBox } from '../components/Motion'
import { ReorderList } from '../components/ReorderList'
import { AddForm, RemoveButton, Row, WhoSelect, WhoTag, type Act, type PanelProps } from '../components/tour/parts'
import { FoodTab, GuestsTab, LinksTab, TasksTab } from '../components/tour/EventTabs'
import type { Tour as TourT, TourCost, TourItem, TourMember } from '../types'
import { TourStatus } from './Tours'
import { locale, moneyLocale, num, t as tr } from '../lib/i18n'

type Panel = TourTabId | 'pinned' | 'settings' | 'look'
const PANELS: readonly string[] = [...TOUR_TABS, 'pinned', 'settings', 'look']
const TITLES: Record<Exclude<Panel, 'chat' | 'pinned'>, string> = {
  settings: 'Chat settings',
  plan: 'Plan',
  check: 'Checklist',
  costs: 'Costs',
  map: 'Map',
  files: 'Files',
  people: 'Members',
  look: 'Theme and emoji',
  guests: 'Who is coming',
  food: 'Food list',
  tasks: 'Tasks',
  links: 'Links',
}

const taka = (n: number) => `৳${n.toLocaleString(moneyLocale(), { maximumFractionDigits: 2 })}`

/** Share the invite link (the phone's share sheet), or copy it on a computer. Returns a short note. */
async function shareInvite(tour: TourT, lock: TourLock | null): Promise<string> {
  const secret = (await lock?.inviteSecret().catch(() => '')) ?? ''
  const link = inviteLink(window.location.origin, tour.invite_code, secret)
  if (typeof navigator.share === 'function') {
    await navigator
      .share({ title: tour.title, text: tr('Join “{title}” on Haatmilao (code {code}): {link}', { title: tour.title, code: tour.invite_code, link }), url: link })
      .catch(() => {})
    return ''
  }
  await navigator.clipboard.writeText(link).catch(() => {})
  return tr('Invite link copied')
}

export default function Tour() {
  const { id = '' } = useParams()
  const { session } = useSession()
  const me = session?.user.id ?? ''
  const navigate = useNavigate()
  const [tour, setTour] = useState<TourT | null | undefined>(undefined)
  const [members, setMembers] = useState<TourMember[]>([])
  const [items, setItems] = useState<TourItem[]>([])
  const [costs, setCosts] = useState<TourCost[]>([])
  const [params, setParams] = useSearchParams()
  // a place sent from the hotel map arrives as ?share=; it goes into the message box once, then leaves the address
  const [draft] = useState(() => params.get('share') ?? '')
  useEffect(() => {
    if (params.has('share')) {
      const next = new URLSearchParams(params)
      next.delete('share')
      setParams(next, { replace: true })
    }
  }, [params, setParams])
  const asked = params.get('tab')
  const panel: Panel = asked && PANELS.includes(asked) && (asked === 'settings' || !tour || hasTool(tour.event_type, asked)) ? (asked as Panel) : 'chat'
  const open = (p: Panel | null) => setParams(!p || p === 'chat' ? {} : { tab: p }, { replace: panel !== 'chat' })
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [undo, setUndo] = useState<(() => void) | null>(null) // the toast's Undo button
  const [codeOpen, setCodeOpen] = useState(false)
  const [call, setCall] = useState<{ kind: CallKind; joining: boolean } | null>(null)
  const callRef = useRef<((k: CallKind) => void) | null>(null)

  const load = useCallback(async () => {
    const [t, m, i, c] = await Promise.all([
      supabase.from('tours').select('*').eq('id', id).maybeSingle(),
      supabase.from('tour_members').select('*, profiles(full_name, avatar)').eq('tour_id', id).order('joined_at'),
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
    // the chat's theme or emoji changed on someone's phone
    const ch = supabase
      .channel(`tour-row:${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tours', filter: `id=eq.${id}` }, (p) =>
        setTour((t) => (t ? { ...t, ...(p.new as Partial<TourT>) } : t)),
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(ch)
    }
  }, [id, load])

  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => (setToast(''), setUndo(null)), undo ? 6000 : 2200)
    return () => window.clearTimeout(t)
  }, [toast, undo])

  // the chat's keys: opened once, shared with new members' phones while this screen is open
  const { lock, error: lockError, tick: keysTick } = useTourLock(id, me, members.length)
  const groupPic = useWallpaper(id ?? '', lock, keysTick, 'g') // the group's round picture (locked like the messages)

  // first names by id, for "Rafi brings…" and "Mitu paid…"
  const names = useMemo(
    () =>
      Object.fromEntries(
        members.map((m) => [m.user_id, m.user_id === me ? tr('You') : (m.profiles?.full_name?.split(' ')[0] ?? tr('Someone'))]),
      ),
    [members, me],
  )
  const fullNames = useMemo(
    () => Object.fromEntries(members.map((m) => [m.user_id, m.profiles?.full_name ?? 'Member'])),
    [members],
  )

  // run a change, then reload; show the database's message if it refuses
  async function act(run: () => PromiseLike<{ error: unknown }>) {
    setError('')
    const { error } = await run()
    if (error) setError(errorText(error as Parameters<typeof errorText>[0]))
    await load()
  }

  // small things go at once, with Undo for six seconds (it is written again, as mine)
  function remove(i: TourItem) {
    void act(() => supabase.from('tour_items').delete().eq('id', i.id))
    const { id: _id, created_at: _at, created_by: _by, ...again } = i
    setToast(tr('Removed: {name}', { name: i.text.slice(0, 30) }))
    setUndo(() => () => (setToast(''), setUndo(null), void act(() => supabase.from('tour_items').insert(again))))
  }
  const reorder = (ids: string[]) => void act(() => supabase.rpc('reorder_event_items', { p_tour: id, p_ids: ids }))

  if (tour === undefined) return <div className="chat-screen"><div className="w-full p-4"><Spinner /></div></div>
  if (tour === null)
    return (
      <div className="mx-auto max-w-[620px] p-4">
        <EmptyState title={tr('Event not found')}>{tr('You may have left it, or it was deleted.')}</EmptyState>
        <Button kind="quiet" className="mt-4" onClick={() => navigate('/events')}>
          {tr('Back to events')}
        </Button>
      </div>
    )

  const mine = members.find((m) => m.user_id === me)
  const isOwner = mine?.role === 'owner'
  const canEdit = isOwner || mine?.role === 'moderator'
  const panelProps: PanelProps = { tour, items, members, names, me, act, remove, reorder }
  const canCall = Boolean(lock?.version) && tour.status !== 'cancelled'

  async function tray(a: 'code' | 'share' | 'games' | 'tickets' | 'stay' | 'travel') {
    if (a === 'stay' || a === 'travel') {
      // the hotel map and the ticket page open on the tour's place and dates
      const q = new URLSearchParams({ from: tour!.start_date ?? '', to: tour!.end_date ?? '', n: String(members.length), tour: tour!.id })
      if (tour!.dest_lat != null && tour!.dest_lng != null) (q.set('lat', String(tour!.dest_lat)), q.set('lng', String(tour!.dest_lng)), q.set('name', tour!.destination ?? ''))
      return navigate(`/${a === 'stay' ? 'stay' : 'tickets'}?${q}`)
    }
    if (a === 'tickets') return setParams({ tab: 'files', show: 'ticket' })
    if (a === 'games') return navigate('/games/daily')
    if (a === 'code') return setCodeOpen(true)
    const note = await shareInvite(tour!, lock)
    if (note) setToast(note)
  }

  return (
    <div className="chat-screen">
      <div className="chat-main">
        <header className="chat-head">
          <button type="button" className="chat-head-btn" aria-label={tr('Back to events')} onClick={() => navigate('/events')}>
            <ArrowLeft size={22} strokeWidth={2} />
          </button>
          <button type="button" className="chat-head-title" onClick={() => open('settings')} aria-label={tr('Chat settings')}>
            <span className="chat-badge" aria-hidden style={groupPic ? { background: `url("${groupPic}") center / cover` } : undefined}>
              {!groupPic && tour.title.trim().charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-semibold leading-5 text-ink-950">{tour.title}</span>
              <span className="block truncate text-xs leading-4 text-ink-500">
                {members.length === 1 ? tr('1 person') : tr('{length} people', { length: members.length })}{tour.destination ? ` · ${tour.destination}` : ''}
              </span>
            </span>
          </button>
          <button
            type="button"
            className={`chat-head-btn max-md:hidden! ${panel === 'people' ? 'is-on' : ''}`}
            aria-label={tr('Members')}
            title={tr('Members, leave and delete')}
            onClick={() => open(panel === 'people' ? null : 'people')}
          >
            <Users size={21} strokeWidth={1.9} />
          </button>
          <button type="button" className="chat-head-btn" aria-label={tr('Voice call')} disabled={!canCall || Boolean(call)} onClick={() => callRef.current?.('audio')}>
            <Phone size={21} strokeWidth={1.9} />
          </button>
          <button type="button" className="chat-head-btn" aria-label={tr('Video call')} disabled={!canCall || Boolean(call)} onClick={() => callRef.current?.('video')}>
            <Video size={23} strokeWidth={1.9} />
          </button>
          <button
            type="button"
            className={`chat-head-btn ${panel === 'settings' ? 'is-on' : ''}`}
            aria-label={tr('Chat settings')}
            onClick={() => open(panel === 'settings' ? null : 'settings')}
          >
            <Info size={21} strokeWidth={1.9} />
          </button>
        </header>

        <TourChat
          tour={tour}
          members={members}
          me={me}
          role={mine?.role}
          lock={lock}
          lockError={lockError}
          keysTick={keysTick}
          pinnedOpen={panel === 'pinned'}
          onOpen={(p) => open(p)}
          onTray={(a) => void tray(a)}
          onCall={(kind, joining) => setCall({ kind, joining })}
          callRef={callRef}
          draft={draft}
        />
      </div>

      {panel !== 'chat' && panel !== 'pinned' && (
        <aside className="chat-panel" aria-label={tr(TITLES[panel])}>
          <header className="chat-panel-head">
            <button
              type="button"
              className="chat-head-btn"
              aria-label={panel === 'settings' ? tr('Back to the chat') : tr('Back to chat settings')}
              onClick={() => (panel === 'settings' ? open(null) : open('settings'))}
            >
              <ArrowLeft size={22} strokeWidth={2} />
            </button>
            <h2 className="min-w-0 flex-1 truncate text-[17px] font-semibold text-ink-950">{tr(TITLES[panel])}</h2>
            <button type="button" className="chat-head-btn hidden lg:flex" aria-label={tr('Close')} onClick={() => open(null)}>
              <X size={20} />
            </button>
          </header>
          <div className="chat-panel-body">
            {error && (
              <div className="mb-3">
                <Notice>{error}</Notice>
              </div>
            )}
            {panel === 'settings' && (
              <SettingsPanel
                tour={tour}
                members={members}
                lock={lock}
                pic={groupPic}
                open={open}
                finish={<Finish tour={tour} members={members} me={me} onDone={load} />}
                onShare={async () => {
                  const note = await shareInvite(tour, lock)
                  if (note) setToast(note)
                }}
                onCode={() => setCodeOpen(true)}
                danger={<LeaveActions tour={tour} members={members.length} isOwner={isOwner} onLeft={() => navigate('/events', { replace: true })} act={act} />}
              />
            )}
            {panel === 'look' && <LookPanel tour={tour} lock={lock} onSaved={(t) => setTour((x) => (x ? { ...x, ...t } : x))} />}
            {panel === 'map' && <TourMap tour={tour} me={me} canEdit={canEdit} names={names} onChanged={load} />}
            {panel === 'files' && <TourFiles tourId={tour.id} lock={lock} show={params.get('show')} />}
            {panel === 'plan' && <PlanTab {...panelProps} />}
            {panel === 'check' && <CheckTab {...panelProps} />}
            {panel === 'guests' && <GuestsTab {...panelProps} />}
            {panel === 'food' && <FoodTab {...panelProps} />}
            {panel === 'tasks' && <TasksTab {...panelProps} />}
            {panel === 'links' && <LinksTab {...panelProps} />}
            {panel === 'costs' && <CostsTab tour={tour} costs={costs} members={members} names={names} me={me} act={act} />}
            {panel === 'people' && (
              <PeopleTab
                tour={tour}
                members={members}
                names={names}
                me={me}
                isOwner={isOwner}
                myRole={mine?.role}
                onLeft={() => navigate('/events', { replace: true })}
                act={act}
              />
            )}
          </div>
        </aside>
      )}

      {codeOpen && (
        <Sheet title={tr('Invite code')} subtitle={tr('Friends type this code in Events, or open the link.')} onClose={() => setCodeOpen(false)}>
          <p className="chat-code">{tour.invite_code}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button
              kind="quiet"
              className="h-11! text-sm!"
              onClick={async () => {
                await navigator.clipboard.writeText(tour.invite_code).catch(() => {})
                setToast(tr('Code copied'))
                setCodeOpen(false)
              }}
            >
              <Copy size={16} /> {tr('Copy code')}
            </Button>
            <Button
              className="h-11! text-sm!"
              onClick={async () => {
                const note = await shareInvite(tour, lock)
                if (note) setToast(note)
                setCodeOpen(false)
              }}
            >
              <Share2 size={16} /> {tr('Share link')}
            </Button>
          </div>
        </Sheet>
      )}

      {toast && (
        <p className="chat-toast" role="status">
          <Check size={15} aria-hidden /> {toast}
          {undo && <button type="button" className="-my-2 ml-1 min-h-11 px-2 font-semibold underline" onClick={undo}>{tr('Undo')}</button>}
        </p>
      )}

      {call && lock && (
        <CallScreen
          tourId={tour.id}
          title={tour.title}
          me={me}
          lock={lock}
          kind={call.kind}
          joining={call.joining}
          names={fullNames}
          onEnd={(note) => {
            setCall(null)
            if (note) setToast(note)
          }}
        />
      )}
    </div>
  )
}

// Chat settings, like Messenger's: the tour at the top, the invite, then every section.
function SettingsPanel({
  tour,
  members,
  lock,
  pic,
  open,
  finish,
  onShare,
  onCode,
  danger,
}: {
  tour: TourT
  members: TourMember[]
  lock: TourLock | null
  pic: string | null
  open: (p: Panel) => void
  finish: ReactNode
  onShare: () => void
  onCode: () => void
  danger: ReactNode
}) {
  const osm =
    tour.meet_lat != null && tour.meet_lng != null
      ? `https://www.openstreetmap.org/?mlat=${tour.meet_lat}&mlon=${tour.meet_lng}#map=17/${tour.meet_lat}/${tour.meet_lng}`
      : null
  const type = tour.event_type
  const n = headCount(members)
  const rows = ([
    { id: 'guests', label: tr('Who is coming ({n})', { n: n.going }), icon: PartyPopper },
    { id: 'food', label: tr('Food list'), icon: Utensils },
    { id: 'tasks', label: tr('Tasks'), icon: ListTodo },
    { id: 'links', label: tr('Links'), icon: Link2 },
    { id: 'people', label: tr('Members ({n})', { n: members.length }), icon: Users },
    { id: 'plan', label: tr('Plan'), icon: CalendarDays },
    { id: 'check', label: tr('Checklist'), icon: CheckSquare },
    { id: 'costs', label: tr('Costs'), icon: Wallet },
    { id: 'map', label: tr('Map'), icon: MapIcon },
    { id: 'files', label: tr('Files, photos and voice notes'), icon: FolderOpen },
    { id: 'pinned', label: tr('Pinned messages'), icon: Pin },
    { id: 'look', label: tr('Theme and one-tap emoji'), icon: Palette },
  ] as { id: Panel; label: string; icon: typeof MapIcon }[]).filter((r) => hasTool(type, r.id))
  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center text-center">
        <GroupPicture tourId={tour.id} title={tour.title} lock={lock} pic={pic} />
        <h3 className="mt-3 text-[20px] font-semibold leading-7 text-ink-950">{tour.title}</h3>
        {tour.destination && (
          <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-700">
            <MapPin size={15} className="text-accent-strong" aria-hidden /> {tour.destination}
          </p>
        )}
        <p className="mt-0.5 text-sm text-ink-500">{datesLabel(tour)}</p>
        {(tour.meet_label || tour.meet_at) && (
          <p className="mt-0.5 text-sm text-ink-500">
            {tr('Meeting:')}
            {tour.meet_label && (
              <>
                {' '}
                {osm ? (
                  <a href={osm} target="_blank" rel="noreferrer" className="font-medium text-accent-strong">
                    {tour.meet_label}
                  </a>
                ) : (
                  tour.meet_label
                )}
              </>
            )}
            {tour.meet_at &&
              ` · ${new Intl.DateTimeFormat(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dhaka' }).format(new Date(tour.meet_at))}`}
          </p>
        )}
        <button type="button" className="mt-2 min-h-11 rounded-full px-2" aria-label={tr('Members')} onClick={() => open('people')}>
          <Faces people={members.map((m) => ({ name: m.profiles?.full_name ?? '', photo: m.profiles?.avatar }))} max={6} size={34} />
        </button>
        <div className="mt-1 flex items-center gap-1">
          <TourStatus tour={tour} />
          <ReportButton kind="tour" target={tour.id} targetUser={tour.created_by} look="text" />
        </div>
      </div>

      {finish}

      {tour.status === 'planning' && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="chat-setting-tile" onClick={onCode}>
            <span className="font-mono text-[15px] font-semibold tracking-[0.18em] text-ink-950">{tour.invite_code}</span>
            <span className="text-xs text-ink-500">{tr('Invite code')}</span>
          </button>
          <button type="button" className="chat-setting-tile" onClick={onShare}>
            <Share2 size={20} className="text-accent-strong" aria-hidden />
            <span className="text-xs text-ink-500">{tr('Share the link')}</span>
          </button>
        </div>
      )}

      <ul className="chat-setting-list">
        {rows.map(({ id, label, icon: Icon }) => (
          <li key={id}>
            <button type="button" onClick={() => open(id)}>
              <span className="chat-setting-ico">
                <Icon size={18} strokeWidth={1.9} aria-hidden />
              </span>
              <span className="min-w-0 flex-1 text-left">{label}</span>
              <ChevronRight size={17} className="text-ink-500" aria-hidden />
            </button>
          </li>
        ))}
      </ul>

      {danger}
    </div>
  )
}

// The group's picture, like a WhatsApp group icon: tap it to choose a photo, everyone in the tour sees it.
// It is locked with the tour key like the messages, so the server only holds scrambled bytes.
function GroupPicture({ tourId, title, lock, pic }: { tourId: string; title: string; lock: TourLock | null; pic: string | null }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <>
      <button
        type="button"
        className="chat-badge is-big relative"
        style={pic ? { background: `url("${pic}") center / cover` } : undefined}
        aria-label={pic ? tr('Change the group picture') : tr('Choose a group picture')}
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        {!pic && title.trim().charAt(0).toUpperCase()}
        <span className="absolute -bottom-0.5 -right-0.5 grid h-7 w-7 place-items-center rounded-full border border-ink-300 bg-surface text-ink-900" aria-hidden>
          {busy ? <LoaderCircle size={14} className="animate-spin" /> : <ImagePlus size={14} />}
        </span>
      </button>
      {pic && (
        <button type="button" className="mt-2 text-xs text-ink-500 hover:text-urgent" onClick={() => void clearWallpaper(tourId, 'g')}>
          {tr('Remove picture')}
        </button>
      )}
      {error && <p className="mt-1 text-xs text-urgent">{error}</p>}
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          setBusy(true)
          setError('')
          const job = lock ? setWallpaper(tourId, lock, f, 'g') : Promise.reject(new Error('The chat is still setting up. Try again in a moment.'))
          job.catch((err: Error) => setError(err.message)).finally(() => setBusy(false))
        }}
      />
    </>
  )
}

// My own photo behind this chat. Kept only on this phone, so nobody else sees it and nothing is uploaded.
function WallpaperPicker({ tourId, lock }: { tourId: string; lock: TourLock | null }) {
  const wall = useWallpaper(tourId, lock)
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <section>
      <h3 className="mb-1 text-sm font-semibold text-ink-950">{tr('Chat photo')}</h3>
      <p className="mb-2 text-xs text-ink-500">{tr('Put a photo behind this chat. Everyone here sees the same one, on every device. It is locked like the messages.')}</p>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="chat-bg-preview grid w-20! shrink-0 place-items-center overflow-hidden text-ink-500"
          style={wall ? { background: `url("${wall}") center / cover` } : undefined}
          aria-label={wall ? tr('Change the chat photo') : tr('Choose a chat photo')}
        >
          {!wall && (busy ? <LoaderCircle size={18} className="animate-spin" /> : <ImagePlus size={20} strokeWidth={1.6} />)}
        </button>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <button type="button" className="font-medium text-accent-strong" disabled={busy} onClick={() => input.current?.click()}>
            {wall ? tr('Change photo') : tr('Choose a photo')}
          </button>
          {wall && (
            <button type="button" className="text-ink-500 hover:text-urgent" onClick={() => void clearWallpaper(tourId)}>
              {tr('Remove')}
            </button>
          )}
        </div>
      </div>
      {error && <p className="mt-1 text-xs text-urgent">{error}</p>}
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          setBusy(true)
          setError('')
          const job = lock ? setWallpaper(tourId, lock, f) : Promise.reject(new Error('The chat is still setting up. Try again in a moment.'))
          job
            .catch((err: Error) => setError(err.message))
            .finally(() => setBusy(false))
        }}
      />
    </section>
  )
}

// The chat's background and one-tap emoji, shared by everyone in the tour.
function LookPanel({ tour, lock, onSaved }: { tour: TourT; lock: TourLock | null; onSaved: (t: Partial<TourT>) => void }) {
  const [error, setError] = useState('')
  async function save(bg: string | null, emoji: string | null) {
    setError('')
    const { error } = await supabase.rpc('set_tour_chat_look', { p_tour: tour.id, p_bg: bg, p_emoji: emoji })
    if (error) return setError(errorText(error))
    onSaved({ ...(bg ? { chat_bg: bg } : {}), ...(emoji ? { chat_emoji: emoji } : {}) })
  }
  return (
    <div className="space-y-5">
      <p className="text-sm text-ink-500">{tr('Everyone here sees the same theme and emoji. Anyone can change them.')}</p>
      <section>
        <h3 className="mb-2 text-sm font-semibold text-ink-950">{tr('Background')}</h3>
        <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label={tr('Chat background')}>
          {CHAT_BACKGROUNDS.map((b) => {
            const on = (tour.chat_bg ?? 'plain') === b.id
            return (
              <button
                key={b.id}
                type="button"
                role="radio"
                aria-checked={on}
                className={`chat-bg-swatch ${on ? 'is-on' : ''}`}
                onClick={() => void save(b.id, null)}
              >
                <span className="chat-bg-preview" style={{ background: b.css === 'transparent' ? 'var(--color-paper)' : b.css }}>
                  <span className={`chat-bg-dot ${b.dark ? 'is-dark' : ''}`} />
                  <span className="chat-bg-dot is-mine" />
                </span>
                <span className="text-xs text-ink-700">{tr(b.label)}</span>
              </button>
            )
          })}
        </div>
      </section>
      <WallpaperPicker tourId={tour.id} lock={lock} />
      <section>
        <h3 className="mb-2 text-sm font-semibold text-ink-950">{tr('One-tap emoji')}</h3>
        <p className="mb-2 text-xs text-ink-500">{tr('The button next to the message box sends it with one tap.')}</p>
        <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label={tr('One-tap emoji')}>
          {QUICK_EMOJI.map((e) => (
            <button
              key={e}
              type="button"
              role="radio"
              aria-checked={(tour.chat_emoji ?? '👍') === e}
              className={`chat-emoji-choice ${(tour.chat_emoji ?? '👍') === e ? 'is-on' : ''}`}
              onClick={() => void save(null, e)}
            >
              {e}
            </button>
          ))}
        </div>
      </section>
      {error && <Notice>{error}</Notice>}
    </div>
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
  if ((tour.event_type ?? 'tour') !== 'tour' || !tour.end_date) return null // only tours earn points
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
        ? tr('Well done! You earned 2 Shabash points.')
        : r.status === 'done'
          ? tr('Thanks for confirming.')
          : tr('Thanks! Shabash points come when most of the group confirms.'),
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
          {tour.status === 'done' ? tr('Tour completed') : tr('Did the tour happen?')}
        </p>
        <p className="mt-0.5 text-xs leading-5 text-ink-500">
          {tr('{n} of {all} confirmed.', { n: confirmed, all: members.length })}{' '}
          {members.length < 3
            ? tr('Shabash points need 3 or more people on the tour.')
            : tr('When more than half confirm, everyone who confirmed earns 2 Shabash points.')}
        </p>
        {msg && <p className="mt-1.5 text-sm font-medium text-accent-strong">{msg}</p>}
        {!iConfirmed && (
          <Button onClick={confirm} busy={busy} className="mt-3 h-11! px-4! text-sm!">
            {tr('We did it')}
          </Button>
        )}
      </div>
    </Card>
  )
}

// every day of the tour, in order ('YYYY-MM-DD')
function tourDays(t: TourT) {
  const out: string[] = []
  if (!t.start_date || !t.end_date) return out
  for (
    let d = Date.parse(`${t.start_date}T00:00:00Z`);
    d <= Date.parse(`${t.end_date}T00:00:00Z`);
    d += 86400000
  )
    out.push(new Date(d).toISOString().slice(0, 10))
  return out
}

function PlanTab({ tour, items, act, remove, reorder }: PanelProps) {
  const days = tourDays(tour)
  const [day, setDay] = useState(days[0])
  const [time, setTime] = useState('')
  const [text, setText] = useState('')
  // the group's own order inside a day, else by time
  const plan = inOrder(items.filter((i) => i.kind === 'plan'), (a, b) => (a.at_time ?? '99').localeCompare(b.at_time ?? '99'))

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
            <h3 className="mb-2 px-1 text-sm font-semibold text-ink-700">
              {tr('Day {n}', { n: n + 1 })} · {dayLabel(d)}
            </h3>
            {list.length === 0 ? (
              <p className="px-1 text-sm text-ink-500">{tr('Nothing planned yet.')}</p>
            ) : (
              <Card className="overflow-hidden [&_li+li]:border-t [&_li+li]:border-ink-100/80">
                <ReorderList items={list} onOrder={reorder} nameOf={(i) => i.text}>
                  {(i) => (
                    <div className="flex min-h-13 items-center gap-3 py-2 pl-4">
                      {i.at_time && <span className="w-12 shrink-0 text-sm tabular-nums text-ink-500">{num(i.at_time.slice(0, 5))}</span>}
                      <span className="min-w-0 flex-1 text-base text-ink-900">{i.text}</span>
                      <RemoveButton label={tr('Remove {text}', { text: i.text })} onClick={() => remove(i)} />
                    </div>
                  )}
                </ReorderList>
              </Card>
            )}
          </section>
        )
      })}

      <AddForm onSubmit={add} label={tr('Add to the plan')}>
        <div className="flex gap-2">
          <select
            value={day}
            onChange={(e) => setDay(e.target.value)}
            aria-label={tr('Day')}
            className={`${inputClass} h-11! w-auto! shrink-0 pr-2`}
          >
            {days.map((d, n) => (
              <option key={d} value={d}>
                {tr('Day {n}', { n: n + 1 })}
              </option>
            ))}
          </select>
          <input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            aria-label={tr('Time')}
            className={`${inputClass} h-11! w-[110px]! shrink-0`}
          />
        </div>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={140}
          placeholder={tr('Bus leaves from Kalabagan')}
          aria-label={tr('What')}
          className={`${inputClass} h-11!`}
        />
      </AddForm>
    </div>
  )
}

function CheckTab({ tour, items, members, names, act, remove, reorder }: PanelProps) {
  const [text, setText] = useState('')
  const [who, setWho] = useState('')
  const list = inOrder(items.filter((i) => i.kind === 'check'), (a, b) => Number(a.done) - Number(b.done))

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
          {tr('Add what to bring and who brings it: tickets, power bank, first-aid kit…')}
        </p>
      ) : (
        <Card className="overflow-hidden [&_li+li]:border-t [&_li+li]:border-ink-100/80">
          <ReorderList items={list} onOrder={reorder} nameOf={(i) => i.text}>
            {(i) => (
              <div className="flex min-h-13 items-center gap-3 py-2 pl-4">
                <TickBox on={i.done} label={i.text} onToggle={() => void act(() => supabase.from('tour_items').update({ done: !i.done }).eq('id', i.id))} />
                <span className={`min-w-0 flex-1 text-base ${i.done ? 'text-ink-500 line-through' : 'text-ink-900'}`}>{i.text}</span>
                {i.assigned_to && <WhoTag name={names[i.assigned_to] ?? tr('Someone')} />}
                <RemoveButton label={tr('Remove {text}', { text: i.text })} onClick={() => remove(i)} />
              </div>
            )}
          </ReorderList>
        </Card>
      )}

      <AddForm onSubmit={add} label={tr('Add to the checklist')}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={140}
          placeholder={tr('Power bank')}
          aria-label={tr('What')}
          className={`${inputClass} h-11!`}
        />
        <WhoSelect value={who} onChange={setWho} members={members} names={names} label={tr('Who brings it')} none={tr('Anyone')} />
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
  const name = (id: string) => names[id] ?? tr('Someone who left')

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
          <p className="text-xs text-ink-500">{tr('Spent in all')}</p>
          <p className="mt-1 text-[20px] font-semibold tabular-nums text-ink-950">
            {taka(s.total)}
          </p>
        </Card>
        <Card className="p-3">
          <p className="text-xs text-ink-500">{tr('Each person’s share')}</p>
          <p className="mt-1 text-[20px] font-semibold tabular-nums text-ink-950">
            {taka(s.share)}
          </p>
        </Card>
      </div>

      {s.transfers.length > 0 && (
        <section>
          <h3 className="mb-2 px-1 text-sm font-semibold text-ink-700">{tr('To even it out')}</h3>
          <Card className="divide-y divide-ink-100/80 overflow-hidden">
            {s.transfers.map((t, n) => (
              <Row key={n}>
                <span className="min-w-0 flex-1 text-sm text-ink-900">
                  {t.from === me ? tr('You pay {name}', { name: name(t.to) }) : t.to === me ? tr('{name} pays you', { name: name(t.from) }) : tr('{from} pays {to}', { from: name(t.from), to: name(t.to) })}
                </span>
                <span className="shrink-0 text-sm font-semibold tabular-nums">
                  {taka(t.amount)}
                </span>
              </Row>
            ))}
          </Card>
        </section>
      )}

      {costs.length > 0 && (
        <section>
          <h3 className="mb-2 px-1 text-sm font-semibold text-ink-700">{tr('Who paid what')}</h3>
          <Card className="divide-y divide-ink-100/80 overflow-hidden">
            {costs.map((c) => (
              <Row key={c.id}>
                <span className="min-w-0 flex-1 text-sm text-ink-900">
                  {c.note}
                  <span className="block text-xs text-ink-500">{c.paid_by === me ? tr('I paid') : tr('{name} paid', { name: name(c.paid_by) })}</span>
                </span>
                <span className="shrink-0 text-sm tabular-nums">{taka(c.amount)}</span>
                {(c.created_by === me || c.paid_by === me) && (
                  <RemoveButton
                    label={tr('Remove {note}', { note: c.note })}
                    onClick={() => act(() => supabase.from('tour_costs').delete().eq('id', c.id))}
                  />
                )}
              </Row>
            ))}
          </Card>
        </section>
      )}

      <AddForm onSubmit={add} label={tr('Note a cost')}>
        <div className="flex gap-2">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={80}
            placeholder={tr('Bus tickets')}
            aria-label={tr('What for')}
            className={`${inputClass} h-11! min-w-0`}
          />
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
            inputMode="decimal"
            placeholder="৳ 1200"
            aria-label={tr('Amount in taka')}
            className={`${inputClass} h-11! w-[110px]! shrink-0`}
          />
        </div>
        <select
          value={payer}
          onChange={(e) => setPayer(e.target.value)}
          aria-label={tr('Who paid')}
          className={`${inputClass} h-11!`}
        >
          {members.map((m) => (
            <option key={m.user_id} value={m.user_id}>
              {m.user_id === me ? tr('I paid') : tr('{name} paid', { name: names[m.user_id] })}
            </option>
          ))}
        </select>
      </AddForm>
      <p className="px-1 text-xs leading-5 text-ink-500">
        {tr('Notes only: settle up in cash or bKash among yourselves. Haatmilao never handles money.')}
      </p>
    </div>
  )
}

// Delete every chat file of a tour from storage (before the chat or the tour itself is deleted).
async function removeTourFiles(tourId: string) {
  for (;;) {
    const { data } = await supabase.storage.from('tour-files').list(tourId, { limit: 100 })
    if (!data?.length) return
    const { error } = await supabase.storage.from('tour-files').remove(data.map((f) => `${tourId}/${f.name}`))
    if (error) return
  }
}

const ROLE_LABEL = { owner: 'admin', moderator: 'moderator', member: '' } as const

function PeopleTab({
  tour,
  members,
  names,
  me,
  isOwner,
  myRole,
  onLeft,
  act,
}: {
  tour: TourT
  members: TourMember[]
  names: Record<string, string>
  me: string
  isOwner: boolean
  myRole: TourMember['role'] | undefined
  onLeft: () => void
  act: Act
}) {
  const [codes, setCodes] = useState<Record<string, string>>({})

  // safety codes: the same code on two phones = the chat key went to the right person
  useEffect(() => {
    let live = true
    void supabase
      .from('device_keys')
      .select('user_id, public_key, created_at')
      .in('user_id', members.map((m) => m.user_id))
      .order('created_at', { ascending: false })
      .then(async ({ data }) => {
        const out: Record<string, string> = {}
        for (const d of data ?? []) if (!out[d.user_id]) out[d.user_id] = await safetyCode(d.public_key)
        if (live) setCodes(out)
      })
    return () => {
      live = false
    }
  }, [members])

  return (
    <div className="space-y-4">
      {(isOwner || myRole === 'moderator') && <JoinRequests tour={tour.id} onAdded={() => void act(async () => ({ error: null }))} />}
      <Card className="divide-y divide-ink-100/80 overflow-hidden">
        {members.map((m) => {
          const canRemove =
            m.user_id !== me && (isOwner ? m.role !== 'owner' : myRole === 'moderator' && m.role === 'member')
          return (
            <div key={m.user_id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3">
              <Avatar name={m.profiles?.full_name ?? names[m.user_id]} photo={m.profiles?.avatar} size={34} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-ink-900">
                  {m.user_id === me ? tr('You') : (m.profiles?.full_name ?? tr('Someone'))}
                  {ROLE_LABEL[m.role] && <span className="ml-1.5 text-xs text-ink-500">· {tr(ROLE_LABEL[m.role])}</span>}
                </span>
                {codes[m.user_id] && (
                  <span className="flex items-center gap-1 text-xs text-ink-500 tabular-nums">
                    <ShieldCheck size={12} strokeWidth={1.9} aria-hidden /> {tr('Safety code')} {codes[m.user_id]}
                  </span>
                )}
              </span>
              {m.confirmed_done && (
                <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-accent-strong">
                  <Check size={13} strokeWidth={2.4} /> {tr('Confirmed')}
                </span>
              )}
              {(isOwner && m.role !== 'owner') || canRemove ? (
                <span className="flex w-full justify-end gap-1.5 sm:w-auto">
                  {isOwner && m.role !== 'owner' && (
                    <button
                      type="button"
                      className="tour-quick"
                      onClick={() =>
                        void act(() =>
                          supabase.rpc('set_tour_role', {
                            p_tour: tour.id,
                            p_user: m.user_id,
                            p_role: m.role === 'moderator' ? 'member' : 'moderator',
                          }),
                        )
                      }
                    >
                      {m.role === 'moderator' ? tr('Make member') : tr('Make moderator')}
                    </button>
                  )}
                  {canRemove && (
                    <button
                      type="button"
                      className="tour-quick hover:text-urgent!"
                      onClick={() => void act(() => supabase.rpc('remove_tour_member', { p_tour: tour.id, p_user: m.user_id }))}
                    >
                      {tr('Remove')}
                    </button>
                  )}
                </span>
              ) : null}
            </div>
          )
        })}
      </Card>
      <p className="px-1 text-xs leading-5 text-ink-500">
        {tr('Meeting in person? Compare safety codes. If a friend\'s code on your phone matches the one on theirs, your chat is locked to the right people.')}
      </p>

      <LeaveActions tour={tour} members={members.length} isOwner={isOwner} onLeft={onLeft} act={act} />
    </div>
  )
}

// leave (anyone); cancel, delete chat and delete tour (admin). Each asks first.
function LeaveActions({ tour, members, isOwner, onLeft, act }: { tour: TourT; members: number; isOwner: boolean; onLeft: () => void; act: Act }) {
  const [sure, setSure] = useState<'' | 'leave' | 'delete' | 'cancel' | 'clear'>('')

  async function confirm() {
    const what = sure
    setSure('')
    if (what === 'leave') {
      // the last person out ends the group, so its files go first
      if (isOwner && members === 1) await removeTourFiles(tour.id)
      const { error } = await supabase.rpc('leave_tour', { p_tour: tour.id })
      return error ? act(async () => ({ error })) : onLeft()
    }
    if (what === 'delete') {
      await removeTourFiles(tour.id)
      const { error } = await supabase.rpc('delete_tour', { p_tour: tour.id })
      return error ? act(async () => ({ error })) : onLeft()
    }
    if (what === 'clear') {
      await removeTourFiles(tour.id)
      return act(() => supabase.rpc('clear_tour_chat', { p_tour: tour.id }))
    }
    if (what === 'cancel') return act(() => supabase.rpc('cancel_tour', { p_tour: tour.id }))
  }

  const ASK = {
    leave: 'Leave this event? You can join again with the code while it is still planned. The chat gets a new key, so you will not see new messages. If you are the admin, the role passes to someone else, or the event ends if you are the last one.',
    delete: 'Delete this event for everyone? Its lists, costs, chat and files go too.',
    cancel: 'Cancel this event? Everyone is told. The chat and lists stay, read-only.',
    clear: 'Delete the whole chat for everyone, with every photo, voice note and file?',
  }
  const BUTTON = { leave: 'Leave', delete: 'Delete event', cancel: 'Cancel event', clear: 'Delete chat' }

  if (sure)
    return (
      <Card className="p-4">
        <p className="text-sm text-ink-900">{tr(ASK[sure])}</p>
        <div className="mt-3 flex gap-2">
          <Button kind="danger" className="h-11! px-4! text-sm!" onClick={() => void confirm()}>
            {tr(BUTTON[sure])}
          </Button>
          <Button kind="quiet" className="h-11! px-4! text-sm!" onClick={() => setSure('')}>
            {tr('Keep it')}
          </Button>
        </div>
      </Card>
    )
  const row = 'btn-glass h-11 gap-2 text-sm text-urgent'
  return (
    <div className="grid grid-cols-2 gap-2">
      <button type="button" onClick={() => setSure('leave')} className={row}>
        <LogOut size={15} strokeWidth={1.7} aria-hidden /> {tr('Leave')}
      </button>
      {isOwner && tour.status === 'planning' && (
        <button type="button" onClick={() => setSure('cancel')} className={row}>
          <X size={15} strokeWidth={1.7} aria-hidden /> {tr('Cancel event')}
        </button>
      )}
      {isOwner && (
        <button type="button" onClick={() => setSure('clear')} className={row}>
          <Trash2 size={15} strokeWidth={1.7} aria-hidden /> {tr('Delete chat')}
        </button>
      )}
      {isOwner && (
        <button type="button" onClick={() => setSure('delete')} className={row}>
          <Trash2 size={15} strokeWidth={1.7} aria-hidden /> {tr('Delete event')}
        </button>
      )}
    </div>
  )
}

