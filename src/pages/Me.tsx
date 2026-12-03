import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import {
  BadgeCheck,
  BriefcaseBusiness,
  ChevronRight,
  History,
  Info,
  LogOut,
  Mountain,
  Share2,
  Timer,
  Users,
} from 'lucide-react'
import { leaveApp } from '../components/LeaveOverlay'
import { supabase, errorText } from '../lib/supabase'
import { useSession } from '../hooks/useSession'
import { averageRating, clock } from '../lib/format'
import { CATEGORIES } from '../lib/categories'
import { Avatar, Button, Card, Field, Notice, PageHeader, inputClass } from '../components/ui'
import { AppearancePicker } from '../components/AppearancePicker'
import type { Post } from '../types'

// Profile, skills, circles and Proof of Help (every help confirmed by a QR handshake).
export default function Me() {
  const { profile, circles, circle, refresh, session } = useSession()
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [skills, setSkills] = useState('')
  const [bio, setBio] = useState('')
  const [error, setError] = useState('')
  const [helps, setHelps] = useState<Post[]>([])

  useEffect(() => {
    if (!profile) return
    setName(profile.full_name)
    setSkills(profile.skills.join(', '))
    setBio(profile.bio)
  }, [profile])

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

  async function save() {
    setError('')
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
    if (error) return setError(errorText(error))
    await refresh()
    setEditing(false)
  }

  if (!profile) return null
  const rating = averageRating(profile.rating_sum, profile.rating_count)
  const minutes = helps.reduce((sum, p) => sum + p.minutes, 0)

  return (
    <div className="page md:pt-4">
      <PageHeader title="Me" />
      <div className="rise-in space-y-4 px-4 pb-8">
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <Avatar name={profile.full_name} size={52} />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1 text-[17px] font-semibold text-ink-950">
                <span className="truncate">{profile.full_name}</span>
                {profile.verified && (
                  <BadgeCheck
                    size={18}
                    strokeWidth={1.5}
                    className="shrink-0 text-accent"
                    aria-label="Verified institution email"
                  />
                )}
              </p>
              <p className="truncate text-sm text-ink-500">
                {profile.verified ? 'Verified institution email' : session?.user.email}
              </p>
            </div>
          </div>
          {profile.bio && !editing && (
            <p className="mt-3 text-sm leading-5 text-ink-700">{profile.bio}</p>
          )}
          {!editing && profile.skills.length > 0 && (
            <p className="mt-3 flex flex-wrap gap-1.5">
              {profile.skills.map((s) => (
                <span
                  key={s}
                  className="rounded-md bg-ink-100 px-2 py-0.5 font-mono text-xs text-ink-700"
                >
                  {s}
                </span>
              ))}
            </p>
          )}
          {editing ? (
            <div className="mt-4 space-y-3">
              <Field label="Name">
                <input
                  className={inputClass}
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </Field>
              <Field
                label="Skills"
                hint="Comma separated. Requests with these topics rank you higher."
              >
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
              <div className="flex gap-2">
                <Button className="flex-1" onClick={save}>
                  Save
                </Button>
                <Button kind="secondary" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <Button kind="secondary" className="mt-4 w-full" onClick={() => setEditing(true)}>
              Edit profile and skills
            </Button>
          )}
        </Card>

        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            ['Helps given', profile.helps_given],
            ['Minutes', minutes],
            ['Rating', rating ? `★ ${rating}` : '–'],
          ].map(([k, v]) => (
            <div key={k as string} className="rounded-2xl bg-surface/70 px-2 py-3">
              <p className="font-mono text-[18px] font-medium tabular-nums text-ink-950">{v}</p>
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
                    text: `${profile.helps_given} helps given, ${minutes} minutes, each confirmed face to face with a QR handshake.`,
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
              Every help you give is confirmed with a QR handshake and listed here, a record you can
              add to a CV.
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
                    className="text-accent"
                    aria-label="Confirmed by QR handshake"
                  />
                </Link>
              ))}
            </Card>
          )}
        </section>

        <AppearancePicker />

        <Card className="divide-y divide-ink-900/8">
          <Link to="/join" className="flex items-center gap-3 px-4 py-3.5 hover:bg-ink-100/40">
            <Users size={18} strokeWidth={1.5} className="text-ink-500" />
            <span className="flex-1 text-sm text-ink-900">
              Circles
              <span className="block text-xs text-ink-500">
                {circles.length} joined{circle && ` · invite code `}
                {circle && <span className="font-mono">{circle.code}</span>}
              </span>
            </span>
            <ChevronRight size={18} strokeWidth={1.5} className="text-ink-300" />
          </Link>
          <Link to="/tours" className="flex items-center gap-3 px-4 py-3.5 hover:bg-ink-100/40">
            <Mountain size={18} strokeWidth={1.5} className="text-ink-500" />
            <span className="flex-1 text-sm text-ink-900">Tours</span>
            <ChevronRight size={18} strokeWidth={1.5} className="text-ink-300" />
          </Link>
          <Link to="/spare" className="flex items-center gap-3 px-4 py-3.5 hover:bg-ink-100/40">
            <Timer size={18} strokeWidth={1.5} className="text-ink-500" />
            <span className="flex-1 text-sm text-ink-900">Spare minutes</span>
            <ChevronRight size={18} strokeWidth={1.5} className="text-ink-300" />
          </Link>
          <Link
            to="/opportunities"
            className="flex items-center gap-3 px-4 py-3.5 hover:bg-ink-100/40"
          >
            <BriefcaseBusiness size={18} strokeWidth={1.5} className="text-ink-500" />
            <span className="flex-1 text-sm text-ink-900">Opportunities</span>
            <ChevronRight size={18} strokeWidth={1.5} className="text-ink-300" />
          </Link>
          <Link to="/history" className="flex items-center gap-3 px-4 py-3.5 hover:bg-ink-100/40">
            <History size={18} strokeWidth={1.5} className="text-ink-500" />
            <span className="flex-1 text-sm text-ink-900">History</span>
            <ChevronRight size={18} strokeWidth={1.5} className="text-ink-300" />
          </Link>
          <Link to="/about" className="flex items-center gap-3 px-4 py-3.5 hover:bg-ink-100/40">
            <Info size={18} strokeWidth={1.5} className="text-ink-500" />
            <span className="flex-1 text-sm text-ink-900">About and impact</span>
            <ChevronRight size={18} strokeWidth={1.5} className="text-ink-300" />
          </Link>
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

        <DeleteAccount />
      </div>
    </div>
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
      <button
        onClick={() => setOpen(true)}
        className="mx-auto block px-3 py-2 text-[13px] text-ink-500 hover:text-urgent"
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
        <Button kind="danger" busy={busy} disabled={typed !== 'DELETE'} onClick={remove}>
          Delete forever
        </Button>
      </div>
    </Card>
  )
}
