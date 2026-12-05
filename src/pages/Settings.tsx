// Settings: everything you change about your account, in one place (owner, 3 Dec):
//   your information (name, skills, about) · appearance (light / dark / system) · circles ·
//   about and impact · blocked people · sign out · delete account.
// Profile (Me.tsx) shows who you are; this page is where you change it.
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ChevronRight, FileText, Info, Lock, LogOut, ShieldCheck, Users } from 'lucide-react'
import { leaveApp } from '../components/LeaveOverlay'
import { supabase, errorText } from '../lib/supabase'
import { useSession } from '../hooks/useSession'
import { Avatar, Button, Card, Field, Notice, PageHeader, inputClass } from '../components/ui'
import { AppearancePicker } from '../components/AppearancePicker'

export default function Settings() {
  const { profile, circles, circle, session, adminCircleIds, isAppAdmin } = useSession()
  const managed = circles.filter((c) => adminCircleIds.includes(c.id))
  if (!profile) return null

  return (
    <div className="page md:pt-4">
      <PageHeader title="Settings" />
      <div className="rise-in space-y-6 px-4 pb-8">
        <Group title="Your information">
          <ProfileForm />
        </Group>

        {/* has its own "Appearance" title */}
        <AppearancePicker />

        <Group title="Account">
          <Card className="divide-y divide-ink-900/8">
            <div className="px-4 py-3.5">
              <p className="text-sm text-ink-900">Email</p>
              <p className="truncate text-xs text-ink-500">{session?.user.email}</p>
            </div>
            <Row to="/join" icon={Users} label="Circles">
              {circles.length} joined{circle && ' · invite code '}
              {circle && <span className="font-mono">{circle.code}</span>}
            </Row>
            <Row to="/about" icon={Info} label="About and impact" />
            <Row to="/privacy" icon={Lock} label="Privacy policy" />
            <Row to="/terms" icon={FileText} label="Terms and conditions" />
            <button
              onClick={() =>
                void leaveApp('logout', async () => {
                  await supabase.auth.signOut()
                })
              }
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-ink-100/40"
            >
              <LogOut size={18} strokeWidth={1.5} className="text-ink-500" />
              <span className="flex-1 text-sm text-ink-900">Sign out</span>
            </button>
          </Card>
        </Group>

        {(managed.length > 0 || isAppAdmin) && (
          <Group title="Admin">
            <Card className="divide-y divide-ink-900/8">
              {isAppAdmin && (
                <Row to="/admin" icon={ShieldCheck} label="Admin panel">
                  People, circles, reports and bans across Haatmilao
                </Row>
              )}
              {managed.map((c) => (
                <Row key={c.id} to={`/circle-admin/${c.id}`} icon={ShieldCheck} label={`Manage ${c.name}`}>
                  Reports, members and announcements
                </Row>
              ))}
            </Card>
          </Group>
        )}

        <Group title="Blocked people">
          <BlockedPeople />
        </Group>

        <DeleteAccount />
      </div>
    </div>
  )
}

// A titled group, like the sections of macOS System Settings
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-[13px] font-medium text-ink-500">{title}</h2>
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
        {label}
        {children && <span className="block text-xs text-ink-500">{children}</span>}
      </span>
      <ChevronRight size={18} strokeWidth={1.5} className="text-ink-300" />
    </Link>
  )
}

// People I blocked (only I see this list). Unblock brings their posts back.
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
        Nobody. Blocking someone hides their posts from you and yours from them.
      </Card>
    )
  return (
    <Card className="divide-y divide-ink-900/8">
      {people.map((p) => (
        <div key={p.id} className="flex items-center gap-3 px-4 py-2.5">
          <Avatar name={p.full_name} size={32} />
          <span className="min-w-0 flex-1 truncate text-sm text-ink-900">{p.full_name}</span>
          <Button kind="secondary" className="h-9! px-3! text-sm!" busy={busy === p.id} onClick={() => unblock(p.id)}>
            Unblock
          </Button>
        </div>
      ))}
    </Card>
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
        bio: bio.trim(),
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
      <Field label="Name">
        <input
          className={inputClass}
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <Field label="Skills" hint="Comma separated. Requests with these topics rank you higher.">
        <input
          className={inputClass}
          value={skills}
          onChange={(e) => setSkills(e.target.value)}
          placeholder="recursion, figma, guitar"
        />
      </Field>
      <Field label="About you">
        <input
          className={inputClass}
          maxLength={280}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="CSE, 3rd year. Usually at the library after 2"
        />
      </Field>
      {error && <Notice>{error}</Notice>}
      {saved && !changed && <p className="text-sm text-accent-strong">Saved.</p>}
      <Button className="w-full" busy={busy} disabled={!changed || !name.trim()} onClick={save}>
        Save changes
      </Button>
    </Card>
  )
}

// Permanently delete my account. The delete-account Edge Function checks it's really me, refuses
// while someone is counting on me (a help or relay in progress), removes my private files and
// then the account; the database removes the rest.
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
        await supabase.auth.signOut()
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete the account.')
      setBusy(false)
    }
  }

  if (!open)
    return (
      // red (owner: "make the delete button a color"), so people can find it
      <button
        onClick={() => setOpen(true)}
        className="mx-auto flex h-11 items-center justify-center rounded-[10px] bg-urgent-tint px-5 text-[15px] font-medium text-urgent transition-colors hover:bg-urgent hover:text-white"
      >
        Delete my account
      </button>
    )

  return (
    <Card className="space-y-3 p-4">
      <p className="text-[15px] font-semibold text-urgent">Delete my account</p>
      <p className="text-sm leading-5 text-ink-700">
        This deletes your profile, credits, requests, chats, trips, listings, applications and CVs
        for good. It can’t be undone. Requests you helped with stay in the other person’s history
        without your name.
      </p>
      <Field label="Type DELETE to confirm">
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
          Keep it
        </Button>
        {/* solid red (owner): the one action here that can't be undone */}
        <Button
          kind="danger"
          busy={busy}
          disabled={typed !== 'DELETE'}
          onClick={remove}
          className="border-transparent! text-white! [background:var(--color-urgent)]! hover:brightness-110"
        >
          Delete forever
        </Button>
      </div>
    </Card>
  )
}
