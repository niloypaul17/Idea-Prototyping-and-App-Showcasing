// Settings, arranged like Facebook's (owner, 25 Dec): a list in groups, and every topic on a page of its own.
//   phone: /settings is the list, /settings/<topic> the topic, with a back button;
//   PC:    the list stays on the left and the topic opens beside it (the first one when none is chosen).
// The forms themselves are in components/AccountSettings.tsx and components/SettingsParts.tsx.
import type { ReactNode } from 'react'
import { Link, Navigate, NavLink, useLocation, useParams } from 'react-router'
import { Ban, Bookmark, Bell, ChevronRight, Contrast, Cookie, FileText, FolderDown, Info, KeyRound, Lock, LogOut, Mail, MessageCircle, ScrollText, ShieldCheck, SlidersHorizontal, TriangleAlert, User, UserLock, Users, type LucideIcon } from 'lucide-react'
import { leaveApp } from '../components/LeaveOverlay'
import { AppearancePicker } from '../components/AppearancePicker'
import { ChangeEmail, ChangePassword, EmailUpdates, MyCv, PrivateDetails } from '../components/AccountSettings'
import { LangSwitch } from '../components/LangSwitch'
import { PermissionsSettings } from '../components/PermissionsSheet'
import { PushKinds, PushToggle } from '../components/PushToggle'
import { RecoveryCard } from '../components/RecoveryCard'
import { BlockedPeople, DeleteAccount, DownloadMyData, PrivateAccount, ProfileForm } from '../components/SettingsParts'
import { Card, PageHeader } from '../components/ui'
import { useMedia } from '../hooks/useMedia'
import { useSession } from '../hooks/useSession'
import { signOutHere } from '../lib/push'
import { t } from '../lib/i18n'

type Topic = { id: string; label: string; note: string; icon: LucideIcon; show: () => ReactNode }
const GROUPS: { title: string; topics: Topic[] }[] = [
  {
    title: 'Your account',
    topics: [
      { id: 'profile', label: 'Profile', note: 'Photo, name and skills', icon: User, show: () => <ProfileForm /> },
      { id: 'personal', label: 'Personal details', note: 'Birth date, mobile number and city', icon: UserLock, show: () => <PrivateDetails /> },
      { id: 'sign-in', label: 'Email and password', note: 'How you sign in', icon: KeyRound, show: () => <SignIn /> },
      { id: 'cv', label: 'Your CV', note: 'Apply for jobs with one tap', icon: FileText, show: () => <MyCv /> },
    ],
  },
  {
    title: 'How the app works for you',
    topics: [
      { id: 'notifications', label: 'Notifications', note: 'On this device and by email', icon: Bell, show: () => <><PushToggle test /><PushKinds /><EmailUpdates /></> },
      { id: 'look', label: 'Look and language', note: 'Light or dark, English or Bangla', icon: Contrast, show: () => <Look /> },
      { id: 'permissions', label: 'Permissions', note: 'Location, camera and microphone', icon: SlidersHorizontal, show: () => <PermissionsSettings /> },
    ],
  },
  {
    title: 'Privacy and safety',
    topics: [
      { id: 'privacy', label: 'Who sees your posts', note: 'Make your account private', icon: Lock, show: () => <PrivateAccount /> },
      { id: 'blocked', label: 'Blocked people', note: 'See and unblock them', icon: Ban, show: () => <BlockedPeople /> },
      { id: 'messages', label: 'Chat recovery code', note: 'Open your chats on a new phone', icon: MessageCircle, show: () => <RecoveryCard /> },
      { id: 'data', label: 'Your data and account', note: 'Download a copy, or delete your account', icon: FolderDown, show: () => <YourData /> },
    ],
  },
]
const TOPICS = GROUPS.flatMap((g) => g.topics)
// addresses from before the topics: emails and older links still use them
const OLD: Record<string, string> = { '#private': 'personal', '#emails': 'notifications' }

export default function Settings() {
  const { profile } = useSession()
  const { topic } = useParams()
  const { hash } = useLocation()
  const wide = useMedia('(min-width: 1024px)')
  if (!profile) return null
  if (!topic && OLD[hash]) return <Navigate to={`/settings/${OLD[hash]}`} replace />
  const open = TOPICS.find((x) => x.id === topic)
  if (topic && !open) return <Navigate to="/settings" replace />

  if (!wide)
    return open ? (
      <div className="page-wide">
        <PageHeader title={t(open.label)} icon={open.icon} back />
        <div key={open.id} className="rise-in space-y-4 px-4 pb-8 md:px-6">{open.show()}</div>
      </div>
    ) : (
      <div className="page-wide">
        <PageHeader title={t('Settings')} />
        <div className="rise-in px-4 pb-8 md:px-6"><List /></div>
      </div>
    )

  const shown = open ?? TOPICS[0]
  return (
    <div className="page-wide">
      <PageHeader title={t('Settings')} />
      <div className="grid grid-cols-[minmax(300px,2fr)_minmax(0,3fr)] items-start gap-6 px-6 pb-8">
        <List current={shown.id} />
        <section key={shown.id} aria-labelledby="topic" className="rise-in sticky top-20 space-y-4">
          <div className="px-1">
            <h2 id="topic" className="text-xl font-semibold leading-7 text-ink-950">{t(shown.label)}</h2>
            <p className="text-sm leading-5 text-ink-700">{t(shown.note)}</p>
          </div>
          {shown.show()}
        </section>
      </div>
    </div>
  )
}

/** The list of topics, then the pages about communities and Haatmilao, and Sign out. */
function List({ current }: { current?: string }) {
  const { circles, circle, adminCircleIds, isAppAdmin } = useSession()
  return (
    <nav aria-label={t('Settings')} className="space-y-6">
      {GROUPS.map((g) => (
        <Group key={g.title} title={t(g.title)}>
          {g === GROUPS[0] && <Row to="/saved" icon={Bookmark} label={t('Saved posts')} note={t('Only you see them')} />}
          {g.topics.map((x) => <Row key={x.id} to={`/settings/${x.id}`} icon={x.icon} label={t(x.label)} note={t(x.note)} on={x.id === current} />)}
        </Group>
      ))}
      <Group title={t('Communities')}>
        <Row to="/join" icon={Users} label={t('Your communities')} note={circle ? t('{n} joined, invite code {code}', { n: circles.length, code: circle.code }) : t('Join one with its code')} />
        {circles.filter((c) => adminCircleIds.includes(c.id)).map((c) => (
          <Row key={c.id} to={`/circle-admin/${c.id}`} icon={ShieldCheck} label={t('Manage {name}', { name: c.name })} note={t('Reports, members and announcements')} />
        ))}
        {isAppAdmin && <Row to="/admin" icon={ShieldCheck} label={t('Admin panel')} note={t('People, communities, reports and bans across Haatmilao')} />}
      </Group>
      <Group title={t('Help and rules')}>
        <Row to="/about" icon={Info} label={t('About and impact')} />
        <Row to="/contact" icon={Mail} label={t('Contact us')} />
        <Row to="/privacy" icon={Lock} label={t('Privacy policy')} />
        <Row to="/terms" icon={ScrollText} label={t('Terms and conditions')} />
        <Row to="/cookies" icon={Cookie} label={t('Cookies')} />
      </Group>
      <button
        type="button"
        onClick={() => void leaveApp('logout', signOutHere)}
        className="btn-glass h-12 w-full gap-2 text-sm"
      >
        <LogOut size={18} strokeWidth={1.6} aria-hidden /> {t('Sign out')}
      </button>
    </nav>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-sm font-semibold text-ink-950">{title}</h2>
      <Card className="divide-y divide-ink-900/8 overflow-hidden">{children}</Card>
    </section>
  )
}

function Row({ to, icon: Icon, label, note, on = false }: { to: string; icon: LucideIcon; label: string; note?: string; on?: boolean }) {
  // from topic to topic the new one takes the place of the open one
  const inside = Boolean(useParams().topic) && to.startsWith('/settings/')
  return (
    <NavLink to={to} replace={inside} aria-current={on ? 'page' : undefined} className={`flex min-h-13 items-center gap-2 px-4 py-2 ${on ? 'bg-accent-tint' : 'hover:bg-ink-100/40'}`}>
      <Icon size={20} strokeWidth={1.6} className={`shrink-0 ${on ? 'text-accent-strong' : 'text-ink-700'}`} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium leading-5 text-ink-950">{label}</span>
        {note && <span className="block text-xs leading-[18px] text-ink-700">{note}</span>}
      </span>
      <ChevronRight size={18} strokeWidth={1.6} className="shrink-0 text-ink-500" aria-hidden />
    </NavLink>
  )
}

function SignIn() {
  const email = useSession().session?.user.email
  return (
    <>
      <Card className="px-4 py-4">
        <p className="text-sm text-ink-700">{t('Email')}</p>
        <p className="truncate text-sm font-medium text-ink-950">{email}</p>
      </Card>
      <ChangeEmail />
      <ChangePassword />
    </>
  )
}

function Look() {
  return (
    <>
      <AppearancePicker />
      <Card className="flex items-center justify-between gap-2 px-4 py-4 text-sm font-medium text-ink-950">{t('Language')} <LangSwitch /></Card>
    </>
  )
}

function YourData() {
  return (
    <>
      <Card className="space-y-2 p-4">
        <h2 className="text-sm font-semibold text-ink-950">{t('A copy of your data')}</h2>
        <DownloadMyData />
      </Card>
      {/* behind its own confirm step, so nobody deletes by mistake */}
      <section className="space-y-2 rounded-2xl border border-urgent/25 p-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-urgent"><TriangleAlert size={16} strokeWidth={2} aria-hidden /> {t('Danger zone')}</h2>
        <p className="text-sm leading-5 text-ink-700">{t('Deleting your account removes everything and can\'t be undone. You can download a copy of your data first.')}</p>
        <DeleteAccount />
      </section>
      <p className="px-1 text-sm text-ink-700">{t('What we keep, and why:')} <Link to="/privacy" className="text-accent-strong underline">{t('Privacy policy')}</Link></p>
    </>
  )
}
