// Admin panel > one person: what a main admin needs to judge a report, and Ban / Unban.
// Data: admin_user() (public profile, circles, post titles, reports about them, ban). It never
// includes their email, credits, locations, trips, chats, gender, CVs or AI requests.
// Banning goes through the admin-ban Edge Function (src/lib/adminApi.ts).
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { BadgeCheck, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { banUser } from '../lib/adminApi'
import { useSession } from '../hooks/useSession'
import { timeAgo } from '../lib/format'
import { kindLabel, reasonLabel, type ReportKind } from '../lib/moderation'
import { Avatar, Button, Card, Notice, Spinner, inputClass } from '../components/ui'
import { AdminHeader, ConfirmSheet } from '../components/adminParts'

interface PersonPage {
  profile: {
    id: string
    full_name: string
    bio: string
    skills: string[]
    verified: boolean
    helps_given: number
    rating: number | null
    joined_at: string
    is_admin: boolean
  }
  circles: { id: string; name: string; role: string }[]
  posts: { id: string; title: string; status: string; created_at: string; hidden: boolean }[]
  reports: { kind: ReportKind; reason: string; note: string; snapshot: string; status: string; created_at: string }[]
  ban: { reason: string; banned_at: string } | null
}

const STATUS: Record<string, string> = {
  open: 'Open',
  matched: 'In progress',
  done: 'Done',
  cancelled: 'Closed',
}

export default function AdminPerson() {
  const { id = '' } = useParams()
  const { isAppAdmin, session } = useSession()
  const [page, setPage] = useState<PersonPage | null>(null)
  const [error, setError] = useState('')
  const [ask, setAsk] = useState<'ban' | 'unban' | null>(null)
  const [reason, setReason] = useState('')

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_user', { p_user: id })
    if (error) setError(error.message)
    setPage(data as PersonPage | null)
  }, [id])
  useEffect(() => {
    if (isAppAdmin) void load()
  }, [isAppAdmin, load])

  if (!isAppAdmin) return <Navigate to="/" replace />
  if (error) return <div className="page p-4"><Notice>{error}</Notice></div>
  if (!page) return <Spinner />

  const p = page.profile
  const isMe = p.id === session?.user.id
  const canBan = !p.is_admin && !isMe

  return (
    <div className="page pb-8 md:pt-4">
      <AdminHeader title={p.full_name || 'No name'} subtitle={`Joined ${timeAgo(p.joined_at)}`} back="/admin?tab=people" />
      <div className="rise-in space-y-4 px-4">
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <Avatar name={p.full_name} size={48} />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-1.5 text-sm text-ink-700">
                {p.verified && (
                  <span className="inline-flex items-center gap-1">
                    <BadgeCheck size={15} strokeWidth={1.6} className="text-accent" /> Verified
                  </span>
                )}
                {p.is_admin && (
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck size={15} strokeWidth={1.6} className="text-ink-500" /> Main admin
                  </span>
                )}
              </p>
              <p className="text-sm text-ink-500">
                Helped {p.helps_given} {p.helps_given === 1 ? 'time' : 'times'}
                {p.rating != null && ` · rated ${p.rating}★`}
              </p>
            </div>
          </div>
          {p.bio && <p className="mt-3 text-[15px] leading-6 text-ink-700">{p.bio}</p>}
          {p.skills.length > 0 && (
            <p className="mt-3 flex flex-wrap gap-1.5">
              {p.skills.map((s) => (
                <span key={s} className="rounded-md bg-ink-100 px-2 py-0.5 font-mono text-xs text-ink-700">
                  {s}
                </span>
              ))}
            </p>
          )}
        </Card>

        {/* ban / unban */}
        {page.ban ? (
          <Card className="space-y-3 p-4">
            <Notice tone="caution">
              Banned {timeAgo(page.ban.banned_at)}
              {page.ban.reason && `: ${page.ban.reason}`}
            </Notice>
            <Button kind="secondary" className="w-full" onClick={() => setAsk('unban')}>
              Unban
            </Button>
          </Card>
        ) : canBan ? (
          <Button kind="danger" className="w-full" onClick={() => setAsk('ban')}>
            Ban {p.full_name.split(' ')[0] || 'this person'}
          </Button>
        ) : (
          <p className="px-1 text-sm text-ink-500">
            {isMe ? 'This is you.' : 'Main admins can\'t be banned.'}
          </p>
        )}

        <Section title={`Reports about them (${page.reports.length})`}>
          {page.reports.length === 0 ? (
            <p className="px-4 py-3.5 text-sm text-ink-500">None.</p>
          ) : (
            page.reports.map((r, i) => (
              <div key={i} className="px-4 py-3">
                <p className="text-xs text-ink-500">
                  {kindLabel(r.kind)} · {reasonLabel(r.reason)} · {timeAgo(r.created_at)} · {r.status}
                </p>
                <p className="mt-1 whitespace-pre-line text-[15px] leading-6 text-ink-900">{r.snapshot}</p>
                {r.note && <p className="text-sm text-ink-700">“{r.note}”</p>}
              </div>
            ))
          )}
        </Section>

        <Section title="Circles">
          {page.circles.length === 0 ? (
            <p className="px-4 py-3.5 text-sm text-ink-500">Not in any circle.</p>
          ) : (
            page.circles.map((c) => (
              <Link
                key={c.id}
                to={`/circle-admin/${c.id}`}
                className="flex items-center justify-between px-4 py-3 text-[15px] text-ink-950 hover:bg-ink-100/40"
              >
                {c.name}
                <span className="text-xs text-ink-500">{c.role === 'admin' ? 'Admin' : 'Member'}</span>
              </Link>
            ))
          )}
        </Section>

        <Section title="Recent requests">
          {page.posts.length === 0 ? (
            <p className="px-4 py-3.5 text-sm text-ink-500">None.</p>
          ) : (
            page.posts.map((x) => (
              <div key={x.id} className="flex items-center gap-3 px-4 py-3">
                <p className="min-w-0 flex-1 truncate text-[15px] text-ink-950">{x.title}</p>
                {x.hidden && (
                  <span className="shrink-0 rounded-full bg-urgent-tint px-2 py-0.5 text-xs text-urgent">Hidden</span>
                )}
                <span className="shrink-0 text-xs text-ink-500">{STATUS[x.status] ?? x.status}</span>
              </div>
            ))
          )}
        </Section>
      </div>

      {ask && (
        <ConfirmSheet
          title={ask === 'ban' ? `Ban ${p.full_name}?` : `Unban ${p.full_name}?`}
          body={
            ask === 'ban'
              ? 'They are signed out of Haatmilao and can\'t sign in again. Their open requests close and the reports about them are marked handled. You can unban them later.'
              : 'They can sign in and use Haatmilao again. Their closed requests stay closed.'
          }
          action={ask === 'ban' ? 'Ban' : 'Unban'}
          danger={ask === 'ban'}
          ready={ask === 'unban' || reason.trim().length >= 3}
          run={async () => banUser(p.id, ask === 'ban', reason)}
          onClose={(done) => {
            setAsk(null)
            setReason('')
            if (done) void load()
          }}
        >
          {ask === 'ban' && (
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-ink-700">
                Reason (they will see it)
              </span>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={200}
                className={inputClass}
                placeholder="For example: asked people for money"
              />
            </label>
          )}
        </ConfirmSheet>
      )}
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-[13px] font-medium text-ink-500">{title}</h2>
      <Card className="divide-y divide-ink-900/8">{children}</Card>
    </section>
  )
}
