// Home: the dashboard people see first. Everything at a glance, each part a door to its screen:
//   Active now + Quick scan (two big buttons) · streak · credits and helps ·
//   Explore: four large tiles on phones, the feature ring on tablets and laptops ·
//   my daily trip and Route Twins · what is in progress · nearest open asks (with how many are open).
// No quick-action tiles: Ask, the map and Haatmilao AI are already in the navigation, so Home shows
// each thing once (owner, 3 Dec: "less crowded").
// Under 1100 px: one centred column. From 1100 px: see .dash-grid in index.css.
import { Notices } from '../components/Notices'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { BriefcaseBusiness, ChevronRight, Clock3, HandHeart, Link2, MapPinned, Mountain, Route, Timer, Wallet } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useSession } from '../hooks/useSession'
import { useOpenPosts } from '../hooks/usePosts'
import { useLocation } from '../hooks/useLocation'
import { DEFAULT_CENTER, distanceM, formatDistance } from '../lib/geo'
import { clock, timeAgo } from '../lib/format'
import { CATEGORIES } from '../lib/categories'
import { StreakCard } from '../components/StreakCard'
import { NowTiles } from '../components/NowButtons'
import { GamesEntry } from '../games/GamesEntry'
import { Card } from '../components/ui'
import { FeatureRing, type RingLinks } from '../components/FeatureRing'
import { FEATURES, type Feature } from '../components/featureCards'
import type { Post, Trip } from '../types'

// The Home ring: 7 of the welcome page's cards, worded for someone already using the app, each
// opening its screen (5 are in view at a time, like the welcome page)
const RING_TEXT: Record<string, Pick<Feature, 'label' | 'title' | 'line'>> = {
  route: {
    label: 'My way',
    title: 'Help on a trip you already make',
    line: 'Save your daily trip and see asks along it.',
  },
  writer: {
    label: 'Ask for help',
    title: 'Ask in Bangla, English or Banglish',
    line: 'Type it the way you talk; the app fills in the rest.',
  },
  relay: {
    label: 'Relay Chain',
    title: 'Send something hand to hand',
    line: 'People already travelling carry it, one leg each.',
  },
  spare: {
    label: 'Spare minutes',
    title: 'Got ten free minutes?',
    line: 'See quick asks you can finish in the time you have.',
  },
  twins: {
    label: 'Route Twins',
    title: 'Same route, every day',
    line: 'Go together with people on your trip; women-only option.',
  },
  credits: {
    label: 'Credits',
    title: 'Pay with time, never money',
    line: 'Help someone today, get help back tomorrow.',
  },
  blood: {
    label: 'Urgent nearby',
    title: 'Urgent asks go first',
    line: 'Blood and other urgent requests near you, on the map.',
  },
}
const RING_ITEMS: Feature[] = Object.keys(RING_TEXT).map((key) => ({
  ...FEATURES.find((f) => f.key === key)!,
  ...RING_TEXT[key],
}))
const RING_LINKS: RingLinks = {
  route: { to: '/route', cta: 'Open My way' },
  writer: { to: '/new', cta: 'Ask now' },
  relay: { to: '/new', cta: 'Send something' },
  spare: { to: '/spare', cta: 'Find quick asks' },
  twins: { to: '/route', cta: 'Find Route Twins' },
  credits: { to: '/wallet', cta: 'See my credits' },
  blood: { to: '/nearby', cta: 'Open the map' },
}

// Phone Home tiles: the four things that are not already in the bottom bar
const TILES = [
  { to: '/new', state: { draft: 'Send this by relay to ' }, label: 'Send by relay', line: 'Hand to hand', icon: Link2, tint: 'bg-accent-tint text-accent-strong' },
  { to: '/spare', state: undefined, label: 'Spare minutes', line: 'Quick asks nearby', icon: Timer, tint: 'bg-caution-tint text-caution' },
  { to: '/tours', state: undefined, label: 'Tours', line: 'Plan with friends', icon: Mountain, tint: 'bg-ink-100 text-ink-700' },
  { to: '/opportunities', state: undefined, label: 'Opportunities', line: 'Jobs and rooms', icon: BriefcaseBusiness, tint: 'bg-ink-100 text-ink-700' },
]

// "Good morning" etc. in Dhaka time
function greeting() {
  const h = Number(
    new Intl.DateTimeFormat('en-GB', { hour: 'numeric', timeZone: 'Asia/Dhaka' }).format(
      new Date(),
    ),
  )
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export default function Dashboard() {
  const { session, profile, circle } = useSession()
  const me = session?.user.id
  const { posts } = useOpenPosts(circle?.id)
  const { position } = useLocation(false)
  const [mine, setMine] = useState<Post[] | null>(null)
  const [trip, setTrip] = useState<Trip | null | undefined>(undefined)
  const [twins, setTwins] = useState(0)

  // what is in progress for me: my open asks/offers and the helps I'm part of
  useEffect(() => {
    if (!me) return
    supabase
      .from('posts')
      .select('*')
      .or(`author_id.eq.${me},helper_id.eq.${me},requester_id.eq.${me}`)
      .in('status', ['open', 'matched'])
      .order('created_at', { ascending: false })
      .limit(3)
      .then(({ data }) => setMine((data as Post[]) ?? []))
  }, [me])

  // my daily trip and how many Route Twins it has
  useEffect(() => {
    supabase
      .from('trips')
      .select('*')
      .eq('active', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(async ({ data }) => {
        setTrip((data as Trip) ?? null)
        if (data?.twins) {
          const { data: t } = await supabase.rpc('my_route_twins')
          setTwins(((t as { trip_id: string }[]) ?? []).filter((x) => x.trip_id === data.id).length)
        }
      })
  }, [])

  const here =
    position ??
    (circle?.center_lat != null && circle.center_lng != null
      ? { lat: circle.center_lat, lng: circle.center_lng }
      : DEFAULT_CENTER)
  const nearest = useMemo(
    () =>
      posts
        .filter((p) => p.author_id !== me)
        .map((post) => ({
          post,
          distance: distanceM(here, { lat: post.approx_lat, lng: post.approx_lng }),
        }))
        .sort(
          (a, b) =>
            Number(b.post.urgency === 'high') - Number(a.post.urgency === 'high') ||
            a.distance - b.distance,
        )
        .slice(0, 3),
    [posts, here.lat, here.lng, me], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const firstName = profile?.full_name?.split(' ')[0] ?? ''

  return (
    <div className="mx-auto max-w-[720px] px-4 pt-3 pb-8 md:px-6 md:pt-6 min-[1100px]:max-w-[1120px]">
      <header className="mb-4">
        <p className="text-[13px] text-ink-500">
          {greeting()}
          {circle ? ` · ${circle.name}` : ''}
        </p>
        <h1 className="text-[26px] leading-8 font-semibold tracking-tight text-ink-950">
          {firstName ? `Hi, ${firstName}` : 'Welcome'}
        </h1>
      </header>

      {/* a notice from Haatmilao's admins and my circle's newest announcement, if any */}
      <Notices />

      {/* Daily games, big and colourful so people open them (owner, 4 Dec) */}
      <GamesEntry />

      {/* Active now + Quick scan first, big and easy to spot (owner, 3 Dec) */}
      <div className="mb-4 hidden md:block">
        <NowTiles />
      </div>

      {/* one column in this order; from 1100 px two columns by area (see .dash-grid in index.css) */}
      <div className="dash-grid">
        <div className="min-w-0 dash-streak">
          <StreakCard />
        </div>
        {/* beside the streak on laptops: the two numbers, and My way under them */}
        <div className="min-w-0 space-y-2.5 dash-stats">
          <div className="grid grid-cols-2 gap-2.5">
            <Stat to="/wallet" icon={Wallet} value={profile?.credits ?? 0} label="Credits" />
            <Stat to="/history" icon={HandHeart} value={profile?.helps_given ?? 0} label="Helped" />
          </div>
          <Link to="/route" className="hidden md:block">
            <Card className="flex items-center gap-3 rounded-2xl p-3 transition-transform active:scale-[0.99]">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-accent-tint text-accent-strong">
                <Route size={19} strokeWidth={1.6} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-medium text-ink-950">My way</p>
                <p className="truncate text-xs leading-5 text-ink-500">
                  {trip === undefined
                    ? ' '
                    : trip
                      ? `To ${trip.to_label || 'your stop'} · leaves ${clock(trip.leaves_at)}`
                      : 'Add the trip you make every day'}
                  {trip?.twins &&
                    (twins === 0
                      ? ' · Route Twins on'
                      : ` · ${twins} Route ${twins === 1 ? 'Twin' : 'Twins'}`)}
                </p>
              </div>
              <ChevronRight size={18} strokeWidth={1.6} className="shrink-0 text-ink-300" />
            </Card>
          </Link>
        </div>
        <div className="min-w-0 dash-ring">
          <h2 className="mb-2 px-1 text-[15px] font-semibold text-ink-950">Explore</h2>
          {/* phones: four large labelled tiles (owner, 6 Dec: the ring was busy on a small screen) */}
          <div className="grid grid-cols-2 gap-2.5 md:hidden">
            {TILES.map((t) => (
              <Link
                key={t.to}
                to={t.to}
                state={t.state}
                className="glass-lite flex min-h-[104px] flex-col justify-between rounded-[16px] p-3"
              >
                <span className={`flex size-10 items-center justify-center rounded-[12px] ${t.tint}`}>
                  <t.icon size={20} strokeWidth={1.6} />
                </span>
                <span>
                  <span className="block text-[15px] font-semibold text-ink-950">{t.label}</span>
                  <span className="block text-[13px] leading-5 text-ink-500">{t.line}</span>
                </span>
              </Link>
            ))}
          </div>
          {/* tablets and laptops keep the turning ring, a little smaller than the welcome page's */}
          <div className="hidden md:block">
            <FeatureRing items={RING_ITEMS} links={RING_LINKS} label="Haatmilao features" compact />
          </div>
        </div>
        {/* the two lists, as matching frosted panels side by side on laptops (same height) */}
        <div className="min-w-0 dash-mine">
          <Panel
            icon={Clock3}
            title="In progress"
            count={mine?.length ? `${mine.length}` : undefined}
            to="/history"
            more="History"
          >
            {mine === null ? (
              <div className="h-16" />
            ) : mine.length === 0 ? (
              <p className="px-4 py-5 text-sm leading-5 text-ink-500">
                Nothing in progress. Ask for something you need, or help someone nearby.
              </p>
            ) : (
              mine.map((p) => <PostRow key={p.id} post={p} />)
            )}
          </Panel>
        </div>
        <div className="min-w-0 dash-nearby">
          <Panel
            icon={MapPinned}
            title="Nearby now"
            count={posts.length > 0 ? `${posts.length} open` : undefined}
            to="/nearby"
            more="Map"
          >
            {nearest.length === 0 ? (
              <p className="px-4 py-5 text-sm leading-5 text-ink-500">
                No open requests near you right now.
              </p>
            ) : (
              nearest.map(({ post, distance }) => (
                <PostRow key={post.id} post={post} distance={distance} />
              ))
            )}
          </Panel>
        </div>
      </div>
    </div>
  )
}

type IconType = typeof Wallet

function Stat({
  to,
  icon: Icon,
  value,
  label,
}: {
  to: string
  icon: IconType
  value: number
  label: string
}) {
  return (
    <Link to={to} className="block">
      <Card className="flex items-center gap-3 rounded-2xl p-3 transition-transform active:scale-[0.98]">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-accent-tint text-accent-strong">
          <Icon size={19} strokeWidth={1.7} />
        </span>
        <span>
          <span className="block text-[22px] leading-7 font-semibold tabular-nums text-ink-950">
            {value}
          </span>
          <span className="block text-xs leading-4 text-ink-500">{label}</span>
        </span>
      </Card>
    </Link>
  )
}

// A macOS-widget-style panel: one frosted surface (real blur, so the background shapes never show
// sharply behind text), a header with an icon, a count and a link, the rows grouped on an inset
// sheet that fills the panel, so side-by-side panels end level.
function Panel({
  icon: Icon,
  title,
  count,
  to,
  more,
  children,
}: {
  icon: IconType
  title: string
  count?: string
  to: string
  more: string
  children: ReactNode
}) {
  return (
    <section className="glass-strong flex h-full flex-col rounded-2xl p-2">
      <header className="flex items-center gap-2.5 px-2 pt-1.5 pb-2.5">
        <span className="flex size-8 items-center justify-center rounded-[8px] bg-accent-tint text-accent-strong">
          <Icon size={16} strokeWidth={1.8} />
        </span>
        <h2 className="text-[15px] font-semibold text-ink-950">{title}</h2>
        {count && (
          <span className="rounded-md bg-ink-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-ink-700">
            {count}
          </span>
        )}
        <Link
          to={to}
          className="ml-auto flex items-center text-[13px] font-medium text-accent-strong"
        >
          {more}
          <ChevronRight size={15} strokeWidth={1.8} />
        </Link>
      </header>
      {/* the sheet fills the panel, so side-by-side panels end level */}
      <div className="flex-1 divide-y divide-ink-900/8 overflow-hidden rounded-[8px] bg-surface/60">
        {children}
      </div>
    </section>
  )
}

// One request as a compact row inside a Panel
function PostRow({ post, distance }: { post: Post; distance?: number }) {
  const cat = CATEGORIES[post.category]
  const Icon = cat.icon
  const urgent = post.urgency === 'high'
  return (
    <Link
      to={`/post/${post.id}`}
      className="flex items-center gap-3 px-3 py-3 transition-colors hover:bg-ink-100/40"
    >
      <span
        className={`flex size-10 shrink-0 items-center justify-center rounded-[12px] ${urgent ? 'bg-urgent-tint text-urgent' : 'bg-ink-100 text-ink-700'}`}
      >
        <Icon size={18} strokeWidth={1.6} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-medium leading-5 text-ink-950">
          {post.title}
        </span>
        <span className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-ink-500">
          {urgent && <span className="font-medium text-urgent">Urgent</span>}
          {urgent && <span aria-hidden>·</span>}
          <span className="truncate">{post.place_label || cat.label}</span>
          {distance !== undefined && (
            <>
              <span aria-hidden>·</span>
              <span className="shrink-0 tabular-nums">{formatDistance(distance)}</span>
            </>
          )}
          <span aria-hidden>·</span>
          <span className="shrink-0">{timeAgo(post.created_at)}</span>
        </span>
      </span>
      <span className="shrink-0 rounded-md bg-accent-tint px-2 py-1 text-[11px] font-semibold tabular-nums text-accent-strong">
        {post.credits} {post.credits === 1 ? 'credit' : 'credits'}
      </span>
    </Link>
  )
}
