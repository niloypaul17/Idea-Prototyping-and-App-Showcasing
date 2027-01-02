// Home: a greeting with every part of the community (phones: pictures that fold, HomeStage; wider: on a wave, HomeHead), notices, quick buttons, then the community feed
// (posts, photos, videos, reactions, comments). The streak is under Points; on big PC windows it also stands beside the feed.
import { useState } from 'react'
import { ArrowDownUp } from 'lucide-react'
import { Link } from 'react-router'
import { NavIcon } from '../components/AppShell'
import { FinishDetails } from '../components/FinishDetails'
import { HomeHead } from '../components/HomeHead'
import { HomeStage } from '../components/HomeStage'
import { Notices } from '../components/Notices'
import { StreakCard } from '../components/StreakCard'
import { Feed } from '../components/feed/Feed'
import { ACTIONS, SHORTCUTS } from '../components/navItems'
import { useMedia } from '../hooks/useMedia'
import { useSession } from '../hooks/useSession'
import { Sheet } from '../components/Sheet'
import { ReorderList } from '../components/ReorderList'
import { t } from '../lib/i18n'

// "Good morning" etc. in Dhaka time
function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', timeZone: 'Asia/Dhaka' }).format(new Date()))
  return h < 5 ? t('Good night') : h < 12 ? t('Good morning') : h < 17 ? t('Good afternoon') : t('Good evening')
}

// My own order of the quick buttons, kept on this device; new buttons of a later version come last.
const ORDER = 'hm-quick'
const savedOrder = (): string[] => JSON.parse(localStorage.getItem(ORDER) ?? '[]')

function Quick({ count, className }: { count: number; className: string }) {
  const [ids, setIds] = useState(savedOrder)
  const [sorting, setSorting] = useState(false)
  const rank = (to: string) => (ids.includes(to) ? ids.indexOf(to) : 99)
  const list = ACTIONS.map((a) => ({ ...a, id: a.to })).sort((a, b) => rank(a.to) - rank(b.to))
  return (
    <section aria-label={t('Quick actions')} className="mt-4">
      <nav aria-label={t('Quick actions')} className={className}>
        {list.slice(0, count).map(({ to, label, icon, sec }) => (
          <Link key={to} to={to} className="quick glass-lite">
            <NavIcon icon={icon} sec={sec} />
            {t(label)}
          </Link>
        ))}
      </nav>
      <button type="button" className="ml-auto flex min-h-11 items-center gap-2 px-2 text-sm text-ink-700" onClick={() => setSorting(true)}>
        <ArrowDownUp size={14} aria-hidden /> {t('Change the order')}
      </button>
      {sorting && (
        <Sheet title={t('Quick buttons')} subtitle={t('Drag them, or tap the dots for arrows.')} onClose={() => setSorting(false)}>
          <ReorderList items={list} nameOf={(a) => t(a.label)} onOrder={(next) => (localStorage.setItem(ORDER, JSON.stringify(next)), setIds(next))}>
            {(a) => (
              <span className="flex min-h-13 items-center gap-2 text-base text-ink-950">
                <NavIcon icon={a.icon} sec={a.sec} /> {t(a.label)}
              </span>
            )}
          </ReorderList>
        </Sheet>
      )}
    </section>
  )
}

export default function Dashboard() {
  const { profile, chosen } = useSession()
  const name = profile?.full_name?.split(' ')[0] ?? ''
  const wide = useMedia('(min-width: 768px)') // phones have no quick buttons here (owner, 24 Dec): they are in Create
  const side = useMedia('(min-width: 1280px)') // big PC windows: a side column, so the screen is not mostly empty margin

  if (!wide)
    return (
      <div className="px-4 pt-4">
        <HomeStage hello={name ? t('{greeting}, {name}', { greeting: greeting(), name }) : greeting()} />
        <div className="home-sheet">
          <Notices />
          <FinishDetails />
          <Feed />
        </div>
      </div>
    )
  return (
    <div className={`mx-auto px-4 pt-4 pb-8 md:px-6 md:pt-2 ${side ? 'grid max-w-[1760px] grid-cols-[minmax(0,1fr)_clamp(320px,24vw,440px)] items-start gap-6' : 'max-w-[720px] lg:max-w-[1000px]'}`}>
      <div className="min-w-0">
        <HomeHead hello={chosen ? `${greeting()} · ${chosen.name}` : greeting()} name={name ? t('Hi, {name}', { name }) : t('Welcome')} />

        {/* a notice from Haatmilao's admins and my community's newest announcement, if any */}
        <Notices />

        {/* mobile (and city) still missing: added later in Settings (owner, 7 Dec) */}
        <FinishDetails />

        {!side && <Quick count={4} className="grid grid-cols-2 gap-2 lg:grid-cols-4" />}
        <Feed />
      </div>

      {side && (
        <aside aria-label={t('Shortcuts')} className="sticky top-20 space-y-4">
          <Quick count={ACTIONS.length} className="grid grid-cols-2 gap-2 [&>:last-child:nth-child(odd)]:col-span-2" />
          <StreakCard />
          {/* the pages the side bar has no room for; not on low windows, where it would end below the screen */}
          <section className="hidden [@media(min-height:850px)]:block">
            <h2 className="mb-2 px-1 text-sm font-semibold text-ink-950">{t('Shortcuts')}</h2>
            <ul className="glass-lite grid grid-cols-2 gap-x-1 rounded-2xl p-2">
              {SHORTCUTS.filter((s) => !ACTIONS.some((a) => a.to === s.to)).map(({ to, label, icon, sec }) => (
                <li key={to} className="last:odd:col-span-2">
                  <Link to={to} className="flex h-11 items-center gap-2 rounded-xl px-2 text-sm font-medium text-ink-950 hover:bg-surface/60">
                    <NavIcon icon={icon} sec={sec} /> <span className="truncate">{t(label)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      )}
    </div>
  )
}
