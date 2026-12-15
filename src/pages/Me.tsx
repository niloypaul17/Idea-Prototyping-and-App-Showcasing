import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import {
  BadgeCheck,
  BriefcaseBusiness,
  ChevronRight,
  Gamepad2,
  History,
  Mountain,
  Settings as SettingsIcon,
  Share2,
  Timer,
  Wallet,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useSession } from '../hooks/useSession'
import { averageRating, clock } from '../lib/format'
import { CATEGORIES } from '../lib/categories'
import { Avatar, Card, PageHeader } from '../components/ui'
import type { Post } from '../types'

// The rest of the app, for phones (the laptop sidebar lists these too)
const MORE = [
  { to: '/games/daily', label: 'Daily games, points and badges', icon: Gamepad2 },
  { to: '/wallet', label: 'Shabash points and streak', icon: Wallet },
  { to: '/tours', label: 'Tours', icon: Mountain },
  { to: '/spare', label: 'Spare minutes', icon: Timer },
  { to: '/opportunities', label: 'Opportunities', icon: BriefcaseBusiness },
  { to: '/history', label: 'History', icon: History },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
]

// Profile (the "Me" screen, renamed 3 Dec; the URL stays /me): who you are, your numbers and
// Proof of Help (every help confirmed by a QR handshake). Changing anything happens in Settings.
export default function Me() {
  const { profile, session } = useSession()
  const [helps, setHelps] = useState<Post[]>([])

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
    <div className="page md:pt-4">
      <PageHeader
        title="Profile"
        action={
          <Link
            to="/settings"
            aria-label="Settings"
            className="btn-glass mt-0.5 size-10 rounded-full p-0"
          >
            <SettingsIcon size={18} strokeWidth={1.6} />
          </Link>
        }
      />
      <div className="rise-in space-y-4 px-4 pb-8">
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <Avatar name={profile.full_name} photo={profile.avatar} size={52} />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1 text-[17px] font-semibold text-ink-950">
                <span className="truncate">{profile.full_name}</span>
                {profile.verified && (
                  <BadgeCheck
                    size={18}
                    strokeWidth={1.5}
                    className="shrink-0 text-accent-strong"
                    aria-label="Verified institution email"
                  />
                )}
              </p>
              <p className="truncate text-sm text-ink-500">
                {profile.verified ? 'Verified institution email' : session?.user.email}
              </p>
            </div>
          </div>
          {profile.bio && <p className="mt-3 text-sm leading-5 text-ink-700">{profile.bio}</p>}
          {profile.skills.length > 0 && (
            <p className="mt-3 flex flex-wrap gap-1.5">
              {profile.skills.map((s) => (
                <span
                  key={s}
                  className="tabular-nums rounded-md bg-ink-100 px-2 py-0.5 text-xs text-ink-700"
                >
                  {s}
                </span>
              ))}
            </p>
          )}
          <Link to="/settings" className="btn-glass mt-4 h-11 w-full">
            Edit profile
          </Link>
        </Card>

        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            ['Helps given', profile.helps_given],
            ['Minutes', minutes],
            ['Rating', rating ? `${rating} of 5` : '–'],
          ].map(([k, v]) => (
            <div key={k as string} className="rounded-2xl bg-surface/70 px-2 py-3">
              <p className="text-[18px] font-medium tabular-nums text-ink-950">{v}</p>
              <p className="mt-0.5 text-xs text-ink-500">{k}</p>
            </div>
          ))}
        </div>

        <section>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[13px] font-medium text-ink-700">Proof of Help</p>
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
                Share
              </button>
            )}
          </div>
          {helps.length === 0 ? (
            <Card className="p-4 text-sm leading-5 text-ink-500">
              Each help you give is confirmed by QR and listed here. Add it to your CV.
            </Card>
          ) : (
            <Card className="divide-y divide-ink-900/8">
              {helps.map((p) => (
                <Link
                  key={p.id}
                  to={`/post/${p.id}`}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-ink-100/40"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink-950">{p.title}</p>
                    <p className="text-xs text-ink-500">
                      {CATEGORIES[p.category].label} · {p.minutes} min ·{' '}
                      {p.done_at
                        ? `${new Date(p.done_at).toLocaleDateString('en-GB')} ${clock(p.done_at)}`
                        : ''}
                    </p>
                  </div>
                  <BadgeCheck
                    size={16}
                    strokeWidth={1.5}
                    className="text-accent-strong"
                    aria-label="Confirmed by QR handshake"
                  />
                </Link>
              ))}
            </Card>
          )}
        </section>

        <section>
          <p className="mb-2 text-[13px] font-medium text-ink-700">More</p>
          <Card className="divide-y divide-ink-900/8">
            {MORE.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                className="flex items-center gap-3 px-4 py-3.5 hover:bg-ink-100/40"
              >
                <Icon size={18} strokeWidth={1.5} className="text-ink-500" />
                <span className="flex-1 text-sm text-ink-900">{label}</span>
                <ChevronRight size={18} strokeWidth={1.5} className="text-ink-300" />
              </Link>
            ))}
          </Card>
        </section>
      </div>
    </div>
  )
}
