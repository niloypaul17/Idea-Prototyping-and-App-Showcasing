// Settings: everything you change about your account, in one place (owner, 3 Dec):
//   your information (name, skills, about) · appearance (light / dark / system) · circles ·
//   about and impact · blocked people · sign out · delete account.
// Profile (Me.tsx) shows who you are; this page is where you change it.
import { extrasReady } from '../lib/feed'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Camera, ChevronRight, LoaderCircle, FileText, Info, Lock, LogOut, Mail, ShieldCheck, TriangleAlert, Users } from 'lucide-react'
import { leaveApp } from '../components/LeaveOverlay'
import { PUBLIC_PROFILE, supabase, errorText } from '../lib/supabase'
import { getProfile, setPrivate } from '../lib/people'
import { signInWithEmail } from '../lib/auth'
import { useSession } from '../hooks/useSession'
import { Avatar, Button, Card, Field, Notice, PageHeader, inputClass } from '../components/ui'
import { removeAvatar, setAvatar } from '../lib/avatars'
import { AppearancePicker } from '../components/AppearancePicker'
import { PushToggle } from '../components/PushToggle'
import { forgetAllTrips } from '../lib/tripRecorder'
import type { Part } from '../lib/trip'
import { RecoveryCard } from '../components/RecoveryCard'
import { PermissionsSettings } from '../components/PermissionsSheet'
import {
  ChangeEmail,
  ChangePassword,
  EmailUpdates,
  MyCv,
  PrivateDetails,
} from '../components/AccountSettings'
import { t as tr } from '../lib/i18n'

export default function Settings() {
  const { profile, circles, circle, session, adminCircleIds, isAppAdmin } = useSession()
  const managed = circles.filter((c) => adminCircleIds.includes(c.id))
  // links like /settings#private (Home card) or #emails (email footers) open at that part
  useEffect(() => {
    const id = decodeURIComponent(location.hash.slice(1))
    if (!id) return
    const t = window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 350)
    return () => window.clearTimeout(t)
  }, [])
  if (!profile) return null

  return (
    <div className="page-wide md:pt-4">
      <PageHeader title={tr('Settings')} />
      {/* two columns of groups on laptops */}
      <div className="rise-in px-4 pb-8 md:px-6 lg:columns-2 lg:gap-6">
        <Group title={tr('Your information')}>
          <ProfileForm />
        </Group>

        <Group title={tr('Private details')}>
          <PrivateDetails />
        </Group>

        <Group title={tr('Your CV')}>
          <MyCv />
        </Group>

        <Group title={tr('Look')}>
          <div className="space-y-3">
            <AppearancePicker />
          </div>
        </Group>

        <Group title={tr('Notifications')}>
          <div className="space-y-3">
            <PushToggle />
            <EmailUpdates />
          </div>
        </Group>

        <Group title={tr('Permissions')}>
          <PermissionsSettings />
        </Group>

        <Group title={tr('Sign-in')}>
          <div className="space-y-2.5">
            <ChangeEmail />
            <ChangePassword />
          </div>
        </Group>

        <Group title={tr('Account')}>
          <Card className="divide-y divide-ink-900/8">
            <div className="px-4 py-3.5">
              <p className="text-sm text-ink-900">{tr('Email')}</p>
              <p className="truncate text-xs text-ink-500">{session?.user.email}</p>
            </div>
            <Row to="/join" icon={Users} label={tr('Communities')}>
              {circles.length} {tr('joined')}{circle && tr(' · invite code ')}
              {circle && <span className="font-mono">{circle.code}</span>}
            </Row>
            <Row to="/about" icon={Info} label={tr('About and impact')} />
            <Row to="/privacy" icon={Lock} label={tr('Privacy policy')} />
            <Row to="/terms" icon={FileText} label={tr('Terms and conditions')} />
            <Row to="/contact" icon={Mail} label={tr('Contact us')} />
            <button
              onClick={() =>
                void leaveApp('logout', async () => {
                  await supabase.auth.signOut()
                })
              }
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-ink-100/40"
            >
              <LogOut size={18} strokeWidth={1.5} className="text-ink-500" />
              <span className="flex-1 text-sm text-ink-900">{tr('Sign out')}</span>
            </button>
          </Card>
        </Group>

        {(managed.length > 0 || isAppAdmin) && (
          <Group title={tr('Admin')}>
            <Card className="divide-y divide-ink-900/8">
              {isAppAdmin && (
                <Row to="/admin" icon={ShieldCheck} label={tr('Admin panel')}>
                  {tr('People, communities, reports and bans across Haatmilao')}
                </Row>
              )}
              {managed.map((c) => (
                <Row key={c.id} to={`/circle-admin/${c.id}`} icon={ShieldCheck} label={tr('Manage {name}', { name: c.name })}>
                  {tr('Reports, members and announcements')}
                </Row>
              ))}
            </Card>
          </Group>
        )}

        <Group title={tr('Messages')}>
          <RecoveryCard />
        </Group>

        <Group title={tr('Private account')}>
          <PrivateAccount />
        </Group>

        <Group title={tr('Blocked people')}>
          <BlockedPeople />
        </Group>

        {/* far from Sign out, behind its own confirm step, so nobody deletes by mistake */}
        <section className="mt-12 rounded-[18px] border border-urgent/25 p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-urgent">
            <TriangleAlert size={15} strokeWidth={2} aria-hidden /> {tr('Danger zone')}
          </h2>
          <p className="mt-1 text-xs leading-4 text-ink-700">{tr('Deleting your account removes everything and can\'t be undone. You can download a copy of your data first.')}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-3">
            <DownloadMyData />
            <DeleteAccount />
          </div>
        </section>
      </div>
    </div>
  )
}

// A titled group, like the sections of macOS System Settings
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-6 break-inside-avoid">
      <h2 className="mb-2 px-1 text-sm font-medium text-ink-500">{tr(title)}</h2>
      {children}
    </section>
  )
}

function Row({
  to,
  icon: Icon,
  label,
  children,
}: {
  to: string
  icon: typeof Users
  label: string
  children?: ReactNode
}) {
  return (
    <Link to={to} className="flex items-center gap-3 px-4 py-3.5 hover:bg-ink-100/40">
      <Icon size={18} strokeWidth={1.5} className="text-ink-500" />
      <span className="flex-1 text-sm text-ink-900">
        {tr(label)}
        {children && <span className="block text-xs text-ink-500">{children}</span>}
      </span>
      <ChevronRight size={18} strokeWidth={1.5} className="text-ink-300" />
    </Link>
  )
}

// People I blocked (only I see this list). Unblock brings their posts back.
// Private account: only handshakes and followers you approve see your posts and stories
function PrivateAccount() {
  const me = useSession().session?.user.id ?? ''
  const [on, setOn] = useState<boolean | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    getProfile(me).then((p) => setOn(p?.is_private ?? false), () => setOn(false))
  }, [me])
  async function flip() {
    const next = !on
    setOn(next)
    try {
      await setPrivate(next)
      setError('')
    } catch (e) {
      setOn(!next)
      setError(errorText(e))
    }
  }
  return (
    <Card className="p-4">
      <label className="flex items-start gap-3">
        <input type="checkbox" checked={Boolean(on)} disabled={on === null} onChange={() => void flip()} className="mt-1 size-5 shrink-0 accent-[var(--color-accent-strong)]" />
        <span className="text-sm text-ink-900">
          <span className="block font-medium">{tr('Make my account private')}</span>
          <span className="mt-0.5 block text-xs leading-5 text-ink-700">{tr('Only people you shook hands with, and followers you approve, see your posts and stories. Your name and photo can still be found in search so people can ask.')}</span>
        </span>
      </label>
      {error && <p role="alert" className="mt-2 text-sm text-urgent">{error}</p>}
    </Card>
  )
}

function BlockedPeople() {
  const [people, setPeople] = useState<{ id: string; full_name: string }[] | null>(null)
  const [busy, setBusy] = useState('')

  async function load() {
    const { data: blocks } = await supabase.from('blocks').select('blocked_id')
    const ids = (blocks ?? []).map((b) => b.blocked_id as string)
    if (ids.length === 0) return setPeople([])
    const { data } = await supabase.from('profiles').select('id, full_name').in('id', ids)
    setPeople(data ?? [])
  }
  useEffect(() => {
    void load()
  }, [])

  async function unblock(id: string) {
    setBusy(id)
    await supabase.rpc('unblock_user', { p_user: id })
    setBusy('')
    void load()
  }

  if (!people) return null
  if (people.length === 0)
    return (
      <Card className="px-4 py-3.5 text-sm text-ink-500">
        {tr('Nobody. Blocking someone hides their posts from you and yours from them.')}
      </Card>
    )
  return (
    <Card className="divide-y divide-ink-900/8">
      {people.map((p) => (
        <div key={p.id} className="flex items-center gap-3 px-4 py-2.5">
          <Avatar name={p.full_name} size={32} />
          <span className="min-w-0 flex-1 truncate text-sm text-ink-900">{p.full_name}</span>
          <Button kind="secondary" className="h-11! px-3! text-sm!" busy={busy === p.id} onClick={() => unblock(p.id)}>
            {tr('Unblock')}
          </Button>
        </div>
      ))}
    </Card>
  )
}

// Profile photo: tap to pick one (cut to a square and made small on the phone), or remove it.
function PhotoPicker() {
  const { profile, refresh } = useSession()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!profile) return null

  async function run(job: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try {
      await job()
      await refresh()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        className="relative rounded-full"
        aria-label={profile.avatar ? tr('Change profile photo') : tr('Add a profile photo')}
        onClick={() => input.current?.click()}
        disabled={busy}
      >
        <Avatar name={profile.full_name} photo={profile.avatar} size={64} />
        <span className="absolute -right-0.5 -bottom-0.5 grid size-6 place-items-center rounded-full bg-accent text-on-accent ring-2 ring-white">
          {busy ? <LoaderCircle size={13} className="animate-spin" /> : <Camera size={13} strokeWidth={2} />}
        </span>
      </button>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink-950">{tr('Profile photo')}</p>
        <p className="text-xs leading-4 text-ink-500">{tr('Shown next to your name. Resized on your phone before it is uploaded.')}</p>
        <div className="mt-1 flex gap-3 text-sm">
          <button type="button" className="font-medium text-accent-strong" disabled={busy} onClick={() => input.current?.click()}>
            {profile.avatar ? tr('Change') : tr('Add photo')}
          </button>
          {profile.avatar && (
            <button
              type="button"
              className="text-ink-500 hover:text-urgent"
              disabled={busy}
              onClick={() => void run(() => removeAvatar(profile.id, profile.avatar))}
            >
              {tr('Remove')}
            </button>
          )}
        </div>
        {error && <p className="mt-1 text-xs text-urgent">{error}</p>}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void run(() => setAvatar(profile.id, profile.avatar, f))
        }}
      />
    </div>
  )
}

// Name, skills and about, always open for editing; Save is on only when something changed.
function ProfileForm() {
  const { profile, refresh } = useSession()
  const [name, setName] = useState('')
  const [skills, setSkills] = useState('')
  const [bio, setBio] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  // with the new database, bio is edited on the profile page (it is checked before saving)
  const [ready, setReady] = useState(false)
  useEffect(() => void extrasReady().then(setReady), [])

  useEffect(() => {
    if (!profile) return
    setName(profile.full_name)
    setSkills(profile.skills.join(', '))
    setBio(profile.bio)
  }, [profile])

  if (!profile) return null
  const changed =
    name.trim() !== profile.full_name ||
    bio.trim() !== profile.bio ||
    skills !== profile.skills.join(', ')

  async function save() {
    setBusy(true)
    setError('')
    setSaved(false)
    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: name.trim(),
        ...(ready ? {} : { bio: bio.trim() }),
        skills: skills
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 12),
      })
      .eq('id', profile!.id)
    setBusy(false)
    if (error) return setError(errorText(error))
    await refresh()
    setSaved(true)
  }

  return (
    <Card className="space-y-3 p-4">
      <PhotoPicker />
      <Field label={tr('Name')}>
        <input
          className={inputClass}
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <Field label={tr('Skills')} hint={tr('Comma separated. Requests with these topics rank you higher.')}>
        <input
          className={inputClass}
          value={skills}
          onChange={(e) => setSkills(e.target.value)}
          placeholder={tr('recursion, figma, guitar')}
        />
      </Field>
      {ready ? (
        <p className="text-sm text-ink-700">{tr('Bio, cover photo and links are edited on')} <Link to="/me" className="text-accent-strong underline">{tr('your profile')}</Link>.</p>
      ) : (
      <Field label={tr('About you')}>
        <input
          className={inputClass}
          maxLength={280}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder={tr('CSE, 3rd year. Usually at the library after 2')}
        />
      </Field>
      )}
      {error && <Notice>{error}</Notice>}
      {saved && !changed && <p className="text-sm text-accent-strong">{tr('Saved.')}</p>}
      <Button className="w-full" busy={busy} disabled={!changed || !name.trim()} onClick={save}>
        {tr('Save changes')}
      </Button>
    </Card>
  )
}

// Permanently delete my account. The delete-account Edge Function checks it's really me, refuses
// while someone is counting on me (a help or relay in progress), removes my private files and
// then the account; the database removes the rest.
/** A copy of the data we hold about you that you are allowed to read, as a PDF made on this device (nothing is sent anywhere).
 *  It asks for the password first, so someone who picks up an unlocked phone cannot take it. People who signed up with
 *  Google have no password: they set one under Sign-in first. */
function DownloadMyData() {
  const { session } = useSession()
  const hasPassword = (session?.user.identities ?? []).some((i) => i.provider === 'email')
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function download() {
    setBusy(true)
    setError('')
    try {
      const r = await signInWithEmail(session?.user.email ?? '', password)
      if (r.error) throw new Error('That is not your password. Try again.')
      const id = session?.user.id
      if (!id) throw new Error('Sign in first.')
      const [profile, priv, posts, comments, chats, feed, feedComments, trips] = await Promise.all([
        supabase.from('profiles').select(PUBLIC_PROFILE).eq('id', id).maybeSingle(),
        supabase.from('profile_private').select('*').eq('user_id', id).maybeSingle(),
        supabase.from('posts').select('*').eq('requester_id', id),
        supabase.from('hub_comments').select('body, created_at').eq('user_id', id),
        supabase.from('application_messages').select('body, created_at').eq('sender_id', id),
        supabase.from('feed_posts').select('body, audience, status, created_at').eq('author_id', id).neq('status', 'deleted'),
        supabase.from('feed_comments').select('body, created_at').eq('author_id', id),
        supabase.from('tour_trips').select('started_at, summary, parts').eq('user_id', id),
      ])
      const [{ makePdf }, { myEventMessages }, { allRows }] = await Promise.all([import('../lib/dataPdf'), import('../lib/myMessages'), import('../lib/messageWords')])
      const day = (at: string) => new Date(at).toLocaleDateString()
      const helpChats = await allRows<{ body: string; created_at: string }>((a, b) =>
        supabase.from('messages').select('body, created_at').eq('sender_id', id).order('created_at').order('id').range(a, b))
      const eventChats = await myEventMessages(id)
      const show = (o: object | null | undefined) =>
        Object.entries(o ?? {}).filter(([k, v]) => !/^id$|^theme$|_id$|embedding/.test(k) && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0)).map(([k, v]) => ({ text: `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}` }))
      const lines = [
        { text: 'My Haatmilao data', style: 'title' as const },
        { text: `Made ${new Date().toLocaleString()} for ${session?.user.email ?? ''}. Only you can see this copy.` },
        { text: 'Profile', style: 'head' as const },
        ...show(profile.data),
        { text: 'Private details (only you see them)', style: 'head' as const },
        ...show(priv.data),
        { text: `My requests (${posts.data?.length ?? 0})`, style: 'head' as const },
        ...(posts.data ?? []).flatMap((p) => [...show(p), { text: ' ' }]),
        { text: `My game comments (${comments.data?.length ?? 0})`, style: 'head' as const },
        ...(comments.data ?? []).map((c) => ({ text: `${new Date(c.created_at).toLocaleDateString()}: ${c.body}` })),
        { text: `My to-let chat messages (${chats.data?.length ?? 0})`, style: 'head' as const },
        ...(chats.data ?? []).map((c) => ({ text: `${new Date(c.created_at).toLocaleDateString()}: ${c.body}` })),
        { text: `My feed posts (${feed.data?.length ?? 0})`, style: 'head' as const },
        ...(feed.data ?? []).map((c) => ({ text: `${new Date(c.created_at).toLocaleDateString()} (${c.audience}, ${c.status}): ${c.body || '(photo or video)'}` })),
        { text: `My feed comments (${feedComments.data?.length ?? 0})`, style: 'head' as const },
        ...(feedComments.data ?? []).map((c) => ({ text: `${new Date(c.created_at).toLocaleDateString()}: ${c.body}` })),
        { text: `Trips I shared in tours (${trips.data?.length ?? 0})`, style: 'head' as const },
        ...(trips.data ?? []).map((t) => ({ text: `${new Date(t.started_at).toLocaleString()}: ${JSON.stringify(t.summary)} Points (longitude, latitude, seconds): ${(t.parts as Part[]).map((x) => `${x.m} ${x.p.map((q) => q.join(',')).join('; ')}`).join(' | ')}` })),
        { text: `My messages in help chats (${helpChats.length})`, style: 'head' as const },
        ...helpChats.map((c) => ({ text: `${day(c.created_at)}: ${c.body || '(photo)'}` })),
        ...eventChats.flatMap((c) => [
          { text: `My messages in: ${c.name} (${c.lines.length})`, style: 'head' as const },
          ...c.lines.map((l) => ({ text: `${day(l.at)}: ${l.text}` })),
          ...(c.shut ? [{ text: `${c.shut} more are locked with a key this phone does not have.` }] : []),
        ]),
        { text: 'Not included: what other people wrote, chats you have left, and the photos and files themselves.' },
      ]
      const blob = await makePdf(lines)
      const url = URL.createObjectURL(blob)
      Object.assign(document.createElement('a'), { href: url, download: 'haatmilao-my-data.pdf' }).click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000) // Safari can cancel the download if it is revoked at once
      setOpen(false)
      setPassword('')
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }
  if (!hasPassword)
    return <p className="text-sm text-ink-700">{tr('To download your data, first set a password under Sign-in. We ask for it so nobody else can take your data.')}</p>
  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="text-sm font-medium text-ink-900 underline underline-offset-4">
        {tr('Download my data as a PDF')}
      </button>
    )
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault()
        void download()
      }}
    >
      <label className="block text-sm font-medium text-ink-900" htmlFor="data-pw">{tr('Enter your password to download')}</label>
      <input id="data-pw" type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
      <div className="flex gap-2">
        <Button type="submit" busy={busy} disabled={!password}>{tr('Download PDF')}</Button>
        <Button type="button" kind="quiet" onClick={() => { setOpen(false); setPassword(''); setError('') }}>{tr('Cancel')}</Button>
      </div>
      {error && <p role="alert" className="text-xs text-urgent">{error}</p>}
    </form>
  )
}

function DeleteAccount() {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function remove() {
    setBusy(true)
    setError('')
    try {
      // the leaving animation runs while the account is deleted; on a problem it goes away again
      await leaveApp('delete', async () => {
        const { error } = await supabase.functions.invoke('delete-account', {
          body: { confirm: typed },
        })
        if (error) {
          const body = await (error as { context?: Response }).context?.json?.().catch(() => null)
          throw new Error(body?.error ?? errorText(error))
        }
        sessionStorage.clear()
        forgetAllTrips()
        await supabase.auth.signOut()
      })
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  if (!open)
    return (
      // red (owner: "make the delete button a color"), so people can find it
      <button
        onClick={() => setOpen(true)}
        className="text-sm font-medium text-urgent underline decoration-urgent/40 underline-offset-4 hover:decoration-urgent"
      >
        {tr('Delete my account...')}
      </button>
    )

  return (
    <Card className="space-y-3 p-4">
      <p className="text-[15px] font-semibold text-urgent">{tr('Delete my account')}</p>
      <p className="text-sm leading-5 text-ink-700">
        {tr('This deletes your profile, Shabash points, requests, chats, trips, listings, applications and CVs for good. It can’t be undone. Requests you helped with stay in the other person’s history without your name.')}
      </p>
      <Field label={tr('Type DELETE to confirm')}>
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoCapitalize="characters"
          autoComplete="off"
          className={inputClass}
        />
      </Field>
      {error && <Notice>{error}</Notice>}
      <div className="grid grid-cols-2 gap-2">
        <Button kind="secondary" onClick={() => setOpen(false)} disabled={busy}>
          {tr('Keep it')}
        </Button>
        {/* solid red (owner): the one action here that can't be undone */}
        <Button
          kind="danger"
          busy={busy}
          disabled={typed !== 'DELETE'}
          onClick={remove}
          className="border-transparent! text-white! [background:var(--color-urgent)]! hover:brightness-110"
        >
          {tr('Delete forever')}
        </Button>
      </div>
    </Card>
  )
}
