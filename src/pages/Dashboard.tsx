// Home: notices, the ring of every part of the community (Help, Games, Tours, Jobs, AI, Points, To-let), eight quick
// buttons, then the community feed (posts, photos, videos, reactions, comments). The streak is under Points.
import { Notices } from '../components/Notices'
import { Link } from 'react-router'
import { TO_LET } from '../components/navItems'
import { HomeRing } from '../components/HomeRing'
import { RingDock } from '../components/RingDock'
import { Building2, Dices, Mountain, BriefcaseBusiness, Gamepad2, Plus, ScanLine, Bell } from 'lucide-react'
import { useSession } from '../hooks/useSession'
import { Feed } from '../components/feed/Feed'
import { FinishDetails } from '../components/FinishDetails'

// quick buttons cover the whole community: make something in each part, or look around
const QUICK = [
  { to: '/new', label: 'Ask', icon: Plus },
  { to: '/games/new', label: 'Add game', icon: Gamepad2 },
  { to: '/tours/new', label: 'Plan tour', icon: Mountain },
  { to: '/opportunities/new', label: 'Post job', icon: BriefcaseBusiness },
  { to: '/games/daily', label: 'Daily games', icon: Dices },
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

// The page is always tall enough (min-h) to scroll the ring all the way into the corner, even with an empty feed.
export default function Dashboard() {
  const { profile, circle } = useSession()
  const firstName = profile?.full_name?.split(' ')[0] ?? ''

  return (
    <div className="mx-auto min-h-[calc(100dvh+340px)] max-w-[720px] px-4 pt-3 pb-8 md:px-6 md:pt-6">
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
      <RingDock>
      <HomeRing />

      {/* one small tile for every part, all the same size */}
      <div className="mx-1 mb-4 grid grid-cols-4 gap-1.5 md:mx-0 md:gap-2">
        {QUICK.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} data-fold="button" className="glass-lite flex h-10 md:h-11 flex-col items-center justify-center gap-0.5 rounded-[12px] text-[11px] leading-3 font-medium text-ink-950 active:scale-[0.97]">
            <Icon size={14} strokeWidth={1.7} className="text-accent-strong" />
            {label}
          </Link>
        ))}
      </div>
      </RingDock>

      {/* the community feed (the streak now lives under Points; help, games and jobs are one tap away in the bottom bar) */}
      <Feed />
    </div>
  )
}
