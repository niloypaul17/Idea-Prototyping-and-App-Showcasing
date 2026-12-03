// Home: the dashboard people see first. Everything at a glance, each part a door to its screen:
//   streak (first, as the owner asked) · credits, helps, open requests near you ·
//   the feature ring (the welcome page's turning ring, 5 cards in view; the front card opens it) ·
//   quick actions · my daily trip and Route Twins · what is in progress · nearest open asks.
// Under 1100 px: one centred column. From 1100 px: see .dash-grid in index.css.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import {
  BriefcaseBusiness,
  ChevronRight,
  HandHeart,
  History,
  MapPinned,
  Plus,
  Route,
  Sparkles,
  Timer,
  UsersRound,
  Wallet,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useSession } from '../hooks/useSession'
import { useOpenPosts } from '../hooks/usePosts'
import { useLocation } from '../hooks/useLocation'
import { DEFAULT_CENTER, distanceM } from '../lib/geo'
import { clock } from '../lib/format'
import { StreakCard } from '../components/StreakCard'
import { PostCard } from '../components/PostCard'
import { openAssistant } from '../components/Assistant'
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

      {/* one column in this order; from 1100 px two columns by area (see .dash-grid in index.css) */}
      <div className="dash-grid">
        <div className="min-w-0 dash-streak">
          <StreakCard />
        </div>
        <div className="min-w-0 dash-stats">
          <div className="grid h-full grid-cols-3 gap-2.5">
            <Stat to="/wallet" icon={Wallet} value={profile?.credits ?? 0} label="Credits" />
            <Stat to="/history" icon={HandHeart} value={profile?.helps_given ?? 0} label="Helped" />
            <Stat to="/nearby" icon={MapPinned} value={posts.length} label="Open near you" />
          </div>
        </div>
        <div className="min-w-0 dash-ring">
          <h2 className="mb-1 px-1 text-[15px] font-semibold text-ink-950">Explore Haatmilao</h2>
          <FeatureRing items={RING_ITEMS} links={RING_LINKS} label="Haatmilao features" />
        </div>
        <div className="min-w-0 dash-quick">
          <div>
            <h2 className="mb-2 px-1 text-[15px] font-semibold text-ink-950">Quick actions</h2>
            <div className="grid grid-cols-3 gap-2.5 min-[1100px]:grid-cols-6">
              <Action to="/new" icon={Plus} label="Ask for help" strong />
              <Action to="/nearby" icon={MapPinned} label="Map" />
              <Action to="/spare" icon={Timer} label="Spare minutes" />
              <Action to="/opportunities" icon={BriefcaseBusiness} label="Opportunities" />
              <Action onClick={openAssistant} icon={Sparkles} label="Haatmilao AI" />
              <Action to="/history" icon={History} label="History" />
            </div>
          </div>
        </div>
        {/* My way + what is in progress, kept together */}
        <div className="min-w-0 space-y-4 dash-mine">
          <Link to="/route" className="block">
            <Card className="flex items-center gap-3 p-4 transition-transform active:scale-[0.99]">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-accent-tint text-accent-strong">
                <Route size={20} strokeWidth={1.6} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-medium text-ink-950">My way</p>
                <p className="truncate text-xs leading-5 text-ink-500">
                  {trip === undefined
                    ? ' '
                    : trip
                      ? `To ${trip.to_label || 'your stop'} · leaves ${clock(trip.leaves_at)}`
                      : 'Add the trip you make every day'}
                </p>
                {trip?.twins && (
                  <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-accent-strong">
                    <UsersRound size={13} strokeWidth={1.8} />
                    {twins === 0
                      ? 'Route Twins on · none yet'
                      : twins === 1
                        ? '1 Route Twin'
                        : `${twins} Route Twins`}
                  </p>
                )}
              </div>
              <ChevronRight size={18} strokeWidth={1.6} className="shrink-0 text-ink-300" />
            </Card>
          </Link>
          <Section title="In progress" to="/history" more="History">
            {mine === null ? (
              <div className="h-20" />
            ) : mine.length === 0 ? (
              <Card className="p-4 text-sm leading-5 text-ink-500">
                Nothing in progress. Ask for something you need, or help someone nearby.
              </Card>
            ) : (
              <div className="space-y-2.5">
                {mine.map((p) => (
                  <PostCard key={p.id} post={p} />
                ))}
              </div>
            )}
          </Section>
        </div>
        <div className="min-w-0 dash-nearby">
          <Section title="Nearby now" to="/nearby" more="See all on the map">
            {nearest.length === 0 ? (
              <Card className="p-4 text-sm leading-5 text-ink-500">
                No open requests near you right now.
              </Card>
            ) : (
              <div className="space-y-2.5">
                {nearest.map(({ post, distance }) => (
                  <PostCard key={post.id} post={post} distance={distance} />
                ))}
              </div>
            )}
          </Section>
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
    <Link to={to} className="block h-full">
      <Card className="h-full p-3 transition-transform active:scale-[0.98]">
        <Icon size={17} strokeWidth={1.7} className="text-accent-strong" />
        <p className="mt-2 font-mono text-[22px] leading-7 font-semibold tabular-nums text-ink-950">
          {value}
        </p>
        <p className="text-xs leading-4 text-ink-500">{label}</p>
      </Card>
    </Link>
  )
}

function Section({
  title,
  to,
  more,
  children,
}: {
  title: string
  to: string
  more: string
  children: ReactNode
}) {
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between px-1">
        <h2 className="text-[15px] font-semibold text-ink-950">{title}</h2>
        <Link to={to} className="text-[13px] font-medium text-accent-strong">
          {more}
        </Link>
      </div>
      {children}
    </section>
  )
}

// A square tile: a link, or a button (for opening Haatmilao AI)
function Action({
  to,
  onClick,
  icon: Icon,
  label,
  strong = false,
}: {
  to?: string
  onClick?: () => void
  icon: IconType
  label: string
  strong?: boolean
}) {
  const inner = (
    <Card
      className={`flex h-full flex-col items-start gap-2 p-3 transition-transform active:scale-[0.97] ${
        strong ? 'bg-accent! text-white' : ''
      }`}
    >
      <Icon size={20} strokeWidth={1.7} className={strong ? 'text-white' : 'text-accent-strong'} />
      <span
        className={`text-[13px] leading-4 font-medium ${strong ? 'text-white' : 'text-ink-900'}`}
      >
        {label}
      </span>
    </Card>
  )
  return to ? (
    <Link to={to} className="block">
      {inner}
    </Link>
  ) : (
    <button onClick={onClick} className="block w-full text-left">
      {inner}
    </button>
  )
}
