// Home: notices, the ring of every part of the community (Help, Games, Tours, Jobs, AI, Points, To-let), eight quick
// buttons, then the community feed (posts, photos, videos, reactions, comments). The streak is under Points.
import { Notices } from '../components/Notices'
import { Link } from 'react-router'
import { TO_LET } from '../components/navItems'
import { HomeRing, MiniDeck } from '../components/HomeRing'
import { RingDock } from '../components/RingDock'
import { Building2, Dices, Mountain, BriefcaseBusiness, Gamepad2, Plus, ScanLine, Bell } from 'lucide-react'
import { useSession } from '../hooks/useSession'
import { useSyncExternalStore } from 'react'
import { Feed } from '../components/feed/Feed'
import { FinishDetails } from '../components/FinishDetails'
import { StreakCard } from '../components/StreakCard'

// the big ring is for tablets and laptops; drawn only there, so phones do not run its animation
const wide = window.matchMedia('(min-width: 768px)')
const useWide = () =>
  useSyncExternalStore((change) => (wide.addEventListener('change', change), () => wide.removeEventListener('change', change)), () => wide.matches)
// big PC windows: a side column beside the feed, so the screen is not mostly empty margin
const huge = window.matchMedia('(min-width: 1280px)')
const useHuge = () =>
  useSyncExternalStore((change) => (huge.addEventListener('change', change), () => huge.removeEventListener('change', change)), () => huge.matches)

// quick buttons cover the whole community: make something in each part, or look around
const QUICK = [
  { to: '/new', label: 'Ask', icon: Plus },
  { to: '/games/new', label: 'Add game', short: 'Game', icon: Gamepad2 },
  { to: '/tours/new', label: 'Plan tour', short: 'Tour', icon: Mountain },
  { to: '/opportunities/new', label: 'Post job', short: 'Job', icon: BriefcaseBusiness },
  { to: '/games/daily', label: 'Daily games', short: 'Daily', icon: Dices },
  { to: '/scan', label: 'Scan', icon: ScanLine },
  { to: '/notifications', label: 'Alerts', icon: Bell },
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

// Laptops: the page is tall enough (min-h) to scroll the ring into the corner, even with an empty feed.
export default function Dashboard() {
  const { profile, circle } = useSession()
  const firstName = profile?.full_name?.split(' ')[0] ?? ''
  const big = useWide()
  const side = useHuge()

  return (
    <div className={`mx-auto px-4 pt-3 pb-8 md:px-6 md:pt-6 ${side ? 'max-w-[1760px] grid grid-cols-[minmax(0,1fr)_clamp(340px,26vw,480px)] items-start gap-6' : 'max-w-[720px] lg:max-w-[1100px] md:min-h-[calc(100dvh+340px)]'}`}>
      <div className={`min-w-0 ${side ? 'md:min-h-[calc(100dvh+340px)]' : ''}`}>
      <header className="mb-1 flex items-center justify-between gap-3">
        <div className="min-w-0">
        <p className="text-[13px] text-ink-500">
          {greeting()}
          {circle ? ` · ${circle.name}` : ''}
        </p>
        <h1 className="text-[26px] leading-8 font-semibold tracking-tight text-ink-950">
          {firstName ? `Hi, ${firstName}` : 'Welcome'}
        </h1>
        </div>
        {!big && <MiniDeck />}
      </header>

      {/* a notice from Haatmilao's admins and my community's newest announcement, if any */}
      <Notices />

      {/* mobile (and city) still missing: added later in Settings (owner, 7 Dec) */}
      <FinishDetails />

      {big ? (
        // every part of the community on one turning ring (same ring as the sign-in page), then a button for each
        <RingDock>
          <HomeRing />
          {!side && (
            <div className="mb-4 grid grid-cols-4 gap-2">
              {QUICK.map(({ to, label, icon: Icon }) => (
                <Link key={to} to={to} data-fold="button" className="glass-lite flex h-11 flex-col items-center justify-center gap-0.5 rounded-[12px] text-[11px] leading-3 font-medium text-ink-950 active:scale-[0.97]">
                  <Icon size={14} strokeWidth={1.7} className="text-accent-strong" />
                  {label}
                </Link>
              ))}
            </div>
          )}
        </RingDock>
      ) : (
        // phones: two rows of small round icons, so stories and posts start high on the screen
        <nav aria-label="Quick actions" className="mt-2 grid grid-cols-4 gap-y-1">
          {QUICK.map(({ to, label, short, icon: Icon }) => (
            <Link key={to} to={to} aria-label={label} className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] leading-4 font-medium text-ink-950 active:scale-[0.96]">
              <span className="glass-lite grid size-10 place-items-center rounded-full">
                <Icon size={18} strokeWidth={1.7} className="text-accent-strong" aria-hidden />
              </span>
              {short ?? label}
            </Link>
          ))}
        </nav>
      )}

      {/* the community feed (the streak now lives under Points; help, games and jobs are one tap away in the bottom bar) */}
      <Feed />
      </div>

      {/* big PC windows: quick buttons and the streak stay in view beside the feed */}
      {side && (
        <aside aria-label="Shortcuts" className="sticky top-20 space-y-4">
          <nav aria-label="Quick actions" className="grid grid-cols-2 gap-2">
            {QUICK.map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} className="glass-lite flex h-12 items-center gap-2.5 rounded-[12px] px-3 text-[13px] font-medium text-ink-950 active:scale-[0.97]">
                <Icon size={16} strokeWidth={1.7} className="shrink-0 text-accent-strong" aria-hidden />
                {label}
              </Link>
            ))}
          </nav>
          <StreakCard />
        </aside>
      )}
    </div>
  )
}
