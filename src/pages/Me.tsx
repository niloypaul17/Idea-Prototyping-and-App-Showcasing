import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import {
  BriefcaseBusiness,
  ChevronRight,
  Gamepad2,
  History,
  CalendarHeart,
  Settings as SettingsIcon,
  Share2,
  Timer,
  Wallet,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useSession } from '../hooks/useSession'
import { averageRating, clock } from '../lib/format'
import { Card, PageHeader } from '../components/ui'
import { ProfileBody } from '../components/ProfileBody'
import type { Post } from '../types'
import { locale, t } from '../lib/i18n'

// The rest of the app, for phones (the laptop sidebar lists these too)
const MORE = [
  { to: '/games/daily', label: 'Daily games, points and badges', icon: Gamepad2 },
  { to: '/wallet', label: 'Shabash points and streak', icon: Wallet },
  { to: '/events', label: 'Events', icon: CalendarHeart },
  { to: '/spare', label: 'Spare minutes', icon: Timer },
  { to: '/opportunities', label: 'Jobs', icon: BriefcaseBusiness },
  { to: '/history', label: 'History', icon: History },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
]

// Profile (the "Me" screen, renamed 3 Dec; the URL stays /me): who you are, your numbers and
// Proof of Help (every help confirmed by a QR handshake). Changing anything happens in Settings.
export default function Me() {
  const { profile, session } = useSession()
  const [helps, setHelps] = useState<Post[]>([])
  const [all, setAll] = useState(false)

  useEffect(() => {
    if (!session) return
    supabase
      .from('posts')
      .select('*')
      .eq('helper_id', session.user.id)
      .eq('status', 'done')
      .order('done_at', { ascending: false })
      .limit(20)
      .then(({ data }) => setHelps(data ?? []))
  }, [session])

  if (!profile) return null
  const rating = averageRating(profile.rating_sum, profile.rating_count)
  const minutes = helps.reduce((sum, p) => sum + p.minutes, 0)

  return (
    <div className="page-wide md:pt-4">
      <PageHeader
        title={t('Profile')}
        action={
          <Link
            to="/settings"
            aria-label={t('Settings')}
            className="btn-glass mt-0.5 size-11 rounded-full p-0"
          >
            <SettingsIcon size={18} strokeWidth={1.6} />
          </Link>
        }
      />
      <div className="rise-in space-y-4 px-4 pb-8 md:px-6">
        <ProfileBody id={profile.id} me={profile.id} proof={
        <section>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-medium text-ink-700">{t('Proof of Help')}{rating ? t(' · rated {rating} of 5', { rating }) : ''}{minutes ? t(' · {minutes} min', { minutes }) : ''}</p>
            {helps.length > 0 && (
              <button
                className="flex items-center gap-1 text-xs font-medium text-accent-strong"
                onClick={() =>
                  navigator.share?.({
                    title: `${profile.full_name} on Haatmilao`,
                    text: `${profile.helps_given} ${profile.helps_given === 1 ? 'help' : 'helps'} given, ${minutes} minutes, each confirmed face to face with a QR handshake.`,
                  })
                }
              >
                <Share2 size={14} strokeWidth={1.5} />
                {t('Share')}
              </button>
            )}
          </div>
          {helps.length === 0 ? (
            <Card className="p-4 text-sm leading-5 text-ink-500">
              {t('Each help you give is confirmed by QR and listed here. Add it to your CV.')}
            </Card>
          ) : (
            <>
              {/* the route line: one dot for each help, newest first */}
              <ol className="ml-2 space-y-3 border-l-2 border-dashed border-accent-strong/60 pl-4">
                {helps.slice(0, all ? 20 : 3).map((p) => (
                  <li key={p.id} className="relative">
                    <span className="absolute -left-[22px] top-1.5 size-2.5 rounded-full bg-accent-strong" aria-hidden />
                    <Link to={`/post/${p.id}`} className="block min-h-11">
                      <p className="truncate text-sm font-medium text-ink-950">{p.title}</p>
                      <p className="font-mono text-xs text-ink-700">
                        {p.minutes} {t('min')}{p.done_at ? ` · ${new Date(p.done_at).toLocaleDateString(locale())} ${clock(p.done_at)}` : ''}
                      </p>
                    </Link>
                  </li>
                ))}
              </ol>
              {helps.length > 3 && (
                <button type="button" onClick={() => setAll(!all)} className="btn-glass mt-2 h-11 w-full text-sm">
                  {all ? t('Show fewer') : t('Show {length} helps', { length: helps.length })}
                </button>
              )}
            </>
          )}
        </section>

        } footer={
        <section>
          <p className="mb-2 text-sm font-medium text-ink-700">{t('More')}</p>
          <Card className="divide-y divide-ink-900/8">
            {MORE.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                className="flex items-center gap-3 px-4 py-3.5 hover:bg-ink-100/40"
              >
                <Icon size={18} strokeWidth={1.5} className="text-ink-500" />
                <span className="flex-1 text-sm text-ink-900">{t(label)}</span>
                <ChevronRight size={18} strokeWidth={1.5} className="text-ink-300" />
              </Link>
            ))}
          </Card>
        </section>
        } />
      </div>
    </div>
  )
}
