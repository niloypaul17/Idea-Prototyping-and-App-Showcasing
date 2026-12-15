// Home: a clean feed. Notices, a ring of every part of the community (Help, Games, Tours, Jobs, AI, Points), your streak and points,
// what needs help near you and what is in progress. Everything else is one tap away in the bottom bar's
// sections (Help, Games, Tours, Jobs) or the side bar. Each thing appears once.
import { Notices } from '../components/Notices'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { TO_LET } from '../components/navItems'
import { HomeRing } from '../components/HomeRing'
import {
  ChevronRight,
  Clock3,
  HandHeart,
  Building2,
  Dices,
  MapPinned,
  Mountain,
  BriefcaseBusiness,
  Gamepad2,
  Plus,
  ScanLine,
  Users,
  Wallet,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useSession } from '../hooks/useSession'
import { useOpenPosts } from '../hooks/usePosts'
import { useLocation } from '../hooks/useLocation'
import { DEFAULT_CENTER, distanceM, formatDistance } from '../lib/geo'
import { timeAgo } from '../lib/format'
import { CATEGORIES } from '../lib/categories'
import { StreakCard } from '../components/StreakCard'
import { Card } from '../components/ui'
import type { Post } from '../types'
import { FinishDetails } from '../components/FinishDetails'

// quick buttons cover the whole community: make something in each part, or look around
const QUICK = [
  { to: '/new', label: 'Ask', icon: Plus },
  { to: '/games/new', label: 'Add game', icon: Gamepad2 },
  { to: '/tours/new', label: 'Plan tour', icon: Mountain },
  { to: '/opportunities/new', label: 'Post job', icon: BriefcaseBusiness },
  { to: '/games/daily', label: 'Daily games', icon: Dices },
  { to: '/scan', label: 'Scan', icon: ScanLine },
  { to: '/active', label: 'Active', icon: Users },
  { to: TO_LET, label: 'To-let', icon: Building2 },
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
  // newest games and jobs posted under this community
  const [fresh, setFresh] = useState<{ to: string; title: string; note: string }[]>([])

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

  useEffect(() => {
    if (!circle?.id) return
    let live = true
    Promise.all([
      supabase.from('hub_games').select('id, title').eq('circle_id', circle.id).eq('status', 'approved').order('approved_at', { ascending: false }).limit(2),
      supabase.from('listings').select('id, title, kind').eq('circle_id', circle.id).eq('active', true).order('created_at', { ascending: false }).limit(2),
    ]).then(([g, l]) => {
      if (!live) return
      setFresh([
        ...(g.data ?? []).map((x) => ({ to: `/games/g/${x.id}`, title: x.title, note: 'Game' })),
        ...(l.data ?? []).map((x) => ({ to: `${x.kind === 'to_let' ? '/to-let' : '/opportunities'}/${x.id}`, title: x.title, note: x.kind === 'to_let' ? 'To-let' : x.kind === 'internship' ? 'Internship' : 'Job' })),
      ])
    })
    return () => {
      live = false
    }
  }, [circle?.id])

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
    <div className="mx-auto max-w-[720px] px-4 pt-3 pb-8 md:px-6 md:pt-6 min-[1100px]:max-w-[1000px]">
      <header className="mb-1">
        <p className="text-[13px] text-ink-500">
          {greeting()}
          {circle ? ` · ${circle.name}` : ''}
        </p>
        <h1 className="text-[26px] leading-8 font-semibold tracking-tight text-ink-950">
          {firstName ? `Hi, ${firstName}` : 'Welcome'}
        </h1>
      </header>

      {/* a notice from Haatmilao's admins and my community's newest announcement, if any */}
      <Notices />

      {/* mobile (and city) still missing: added later in Settings (owner, 7 Dec) */}
      <FinishDetails />

      {/* every part of the community, equal, on one turning ring (same ring as the sign-in page) */}
      <HomeRing />

      {/* one small tile for every part, all the same size */}
      <div className="mb-4 grid grid-cols-4 gap-2">
        {QUICK.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} className="glass-lite flex h-[60px] flex-col items-center justify-center gap-1 rounded-[14px] text-[12px] font-medium text-ink-950 transition-transform active:scale-[0.97]">
            <Icon size={19} strokeWidth={1.7} className="text-accent-strong" />
            {label}
          </Link>
        ))}
      </div>

      <div className="mb-4 grid gap-2.5 lg:grid-cols-[1fr_1fr]">
        <StreakCard />
        <div className="grid grid-cols-2 gap-2.5">
          <Stat to="/wallet" icon={Wallet} value={profile?.credits ?? 0} label="Shabash points" />
          <Stat to="/history" icon={HandHeart} value={profile?.helps_given ?? 0} label="Helped" />
        </div>
      </div>

      {fresh.length > 0 && (
        <section className="glass-strong mb-3 rounded-2xl p-2">
          <h2 className="px-2 pt-1.5 pb-2 text-[15px] font-semibold text-ink-950">New in {circle?.name}</h2>
          <div className="divide-y divide-ink-900/8 overflow-hidden rounded-[8px] bg-surface/60">
            {fresh.map((f) => (
              <Link key={f.to} to={f.to} className="flex items-center gap-3 px-3 py-3 hover:bg-ink-100/40">
                <span className="rounded-md bg-accent-tint px-2 py-0.5 text-[12px] font-semibold text-accent-strong">{f.note}</span>
                <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-ink-950">{f.title}</span>
                <ChevronRight size={15} className="shrink-0 text-ink-500" />
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Panel
          icon={MapPinned}
          title="Needs help near you"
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
      <Card className="flex h-full items-center gap-3 rounded-2xl p-3 transition-transform active:scale-[0.98]">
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
    <section className="glass-strong flex h-full min-w-0 flex-col rounded-2xl p-2">
      <header className="flex items-center gap-2.5 px-2 pt-1.5 pb-2.5">
        <span className="flex size-8 items-center justify-center rounded-[8px] bg-accent-tint text-accent-strong">
          <Icon size={16} strokeWidth={1.8} />
        </span>
        <h2 className="text-[15px] font-semibold text-ink-950">{title}</h2>
        {count && (
          <span className="rounded-md bg-ink-100 px-2 py-0.5 text-[12px] font-semibold tabular-nums text-ink-700">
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
      <span className="shrink-0 rounded-md bg-accent-tint px-2 py-1 text-[12px] font-semibold tabular-nums text-accent-strong">
        +{post.credits} Shabash points
      </span>
    </Link>
  )
}
