// Home: a greeting with every part of the community on a wave (HomeHead), notices, quick buttons, then the community feed
// (posts, photos, videos, reactions, comments). The streak is under Points; on big PC windows it also stands beside the feed.
import { Link } from 'react-router'
import { NavIcon } from '../components/AppShell'
import { FinishDetails } from '../components/FinishDetails'
import { HomeHead } from '../components/HomeHead'
import { Notices } from '../components/Notices'
import { StreakCard } from '../components/StreakCard'
import { Feed } from '../components/feed/Feed'
import { ACTIONS } from '../components/navItems'
import { useMedia } from '../hooks/useMedia'
import { useSession } from '../hooks/useSession'
import { t } from '../lib/i18n'

// "Good morning" etc. in Dhaka time
function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', timeZone: 'Asia/Dhaka' }).format(new Date()))
  return h < 5 ? t('Good night') : h < 12 ? t('Good morning') : h < 17 ? t('Good afternoon') : t('Good evening')
}

function Quick({ count, className }: { count: number; className: string }) {
  return (
    <nav aria-label={t('Quick actions')} className={className}>
      {ACTIONS.slice(0, count).map(({ to, label, icon, sec }) => (
        <Link key={to} to={to} className="quick glass-lite">
          <NavIcon icon={icon} sec={sec} />
          {t(label)}
        </Link>
      ))}
    </nav>
  )
}

export default function Dashboard() {
  const { profile, circle } = useSession()
  const name = profile?.full_name?.split(' ')[0] ?? ''
  const side = useMedia('(min-width: 1280px)') // big PC windows: a side column, so the screen is not mostly empty margin

  return (
    <div className={`mx-auto px-4 pt-3 pb-8 md:px-6 md:pt-2 ${side ? 'grid max-w-[1760px] grid-cols-[minmax(0,1fr)_clamp(320px,24vw,440px)] items-start gap-6' : 'max-w-[720px] lg:max-w-[1000px]'}`}>
      <div className="min-w-0">
        <HomeHead hello={circle ? `${greeting()} · ${circle.name}` : greeting()} name={name ? t('Hi, {name}', { name }) : t('Welcome')} />

        {/* a notice from Haatmilao's admins and my community's newest announcement, if any */}
        <Notices />

        {/* mobile (and city) still missing: added later in Settings (owner, 7 Dec) */}
        <FinishDetails />

        {!side && <Quick count={4} className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4" />}
        <Feed />
      </div>

      {side && (
        <aside aria-label={t('Shortcuts')} className="sticky top-20 space-y-4">
          <Quick count={ACTIONS.length} className="grid grid-cols-2 gap-2" />
          <StreakCard />
        </aside>
      )}
    </div>
  )
}
