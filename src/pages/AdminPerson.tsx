// Admin panel > one person: what a main admin needs to judge a report, and Ban / Unban.
// Data: admin_user() (public profile, circles, post titles, reports about them, ban). It never
// includes their email, credits, locations, trips, chats, gender, CVs or AI requests.
// Banning goes through the admin-ban Edge Function (src/lib/adminApi.ts).
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { BadgeCheck, ShieldCheck } from 'lucide-react'
import { errorText, supabase } from '../lib/supabase'
import { accountAction } from '../lib/adminApi'
import { useSession } from '../hooks/useSession'
import { timeAgo } from '../lib/format'
import { kindLabel, reasonLabel, type ReportKind } from '../lib/moderation'
import { Avatar, BackButton, Button, Card, Notice, Spinner, inputClass } from '../components/ui'
import { AdminHeader, ConfirmSheet } from '../components/adminParts'
import { TRUST_NAMES } from '../lib/kudos'
import { t } from '../lib/i18n'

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
  const [ask, setAsk] = useState<'ban' | 'unban' | 'remove' | null>(null)
  const navigate = useNavigate()
  const [reason, setReason] = useState('')

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_user', { p_user: id })
    if (error) setError(errorText(error))
    setPage(data as PersonPage | null)
  }, [id])
  useEffect(() => {
    if (isAppAdmin) void load()
  }, [isAppAdmin, load])

  if (!isAppAdmin) return <Navigate to="/" replace />
  if (error) return <div className="page-wide p-4"><Notice>{error}</Notice></div>
  if (!page)
    return (
      <div className="page pb-8 md:pt-4">
        <header className="px-2 pt-3"><BackButton /></header>
        <div className="px-4"><Spinner /></div>
      </div>
    )

  const p = page.profile
  const isMe = p.id === session?.user.id
  const canBan = !p.is_admin && !isMe

  return (
    <div className="page pb-8 md:pt-4">
      <AdminHeader title={p.full_name || t('No name')} subtitle={t('Joined {v1}', { v1: timeAgo(p.joined_at) })} />
      <div className="rise-in space-y-4 px-4">
        <TrustAdmin userId={p.id} />
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <Avatar name={p.full_name} size={48} />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-1.5 text-sm text-ink-700">
                {p.verified && (
                  <span className="inline-flex items-center gap-1">
                    <BadgeCheck size={15} strokeWidth={1.6} className="text-accent-strong" /> {t('Verified')}
                  </span>
                )}
                {p.is_admin && (
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck size={15} strokeWidth={1.6} className="text-ink-500" /> {t('Main admin')}
                  </span>
                )}
              </p>
              <p className="text-sm text-ink-500">
                {t('Helped')} {p.helps_given} {p.helps_given === 1 ? t('time') : t('times')}
                {p.rating != null && t(' · rated {rating}', { rating: p.rating })}
              </p>
            </div>
          </div>
          {p.bio && <p className="mt-3 text-base leading-6 text-ink-700">{p.bio}</p>}
          {p.skills.length > 0 && (
            <p className="mt-3 flex flex-wrap gap-1.5">
              {p.skills.map((s) => (
                <span key={s} className="tabular-nums rounded-md bg-ink-100 px-2 py-0.5 text-xs text-ink-700">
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
              {t('Deactivated')} {timeAgo(page.ban.banned_at)}
              {page.ban.reason && `: ${page.ban.reason}`}
            </Notice>
            <Button kind="secondary" className="w-full" onClick={() => setAsk('unban')}>
              {t('Reactivate')}
            </Button>
            <Button kind="danger" className="w-full" onClick={() => setAsk('remove')}>
              {t('Remove account')}
            </Button>
          </Card>
        ) : canBan ? (
          <div className="grid grid-cols-2 gap-2">
            <Button kind="danger" onClick={() => setAsk('ban')}>
              {t('Deactivate')}
            </Button>
            <Button kind="danger" onClick={() => setAsk('remove')}>
              {t('Remove account')}
            </Button>
          </div>
        ) : (
          <p className="px-1 text-sm text-ink-500">
            {isMe ? t('This is you') : t('Main admins can\'t be deactivated')}
          </p>
        )}

        <Section title={t('Reports about them ({length})', { length: page.reports.length })}>
          {page.reports.length === 0 ? (
            <p className="px-4 py-3.5 text-sm text-ink-500">{t('None')}</p>
          ) : (
            page.reports.map((r, i) => (
              <div key={i} className="px-4 py-3">
                <p className="text-xs text-ink-500">
                  {t(kindLabel(r.kind))} · {t(reasonLabel(r.reason))} · {timeAgo(r.created_at)} · {r.status}
                </p>
                <p className="mt-1 whitespace-pre-line text-base leading-6 text-ink-900">{r.snapshot}</p>
                {r.note && <p className="text-sm text-ink-700">“{t(r.note)}”</p>}
              </div>
            ))
          )}
        </Section>

        <Section title={t('Communities')}>
          {page.circles.length === 0 ? (
            <p className="px-4 py-3.5 text-sm text-ink-500">{t('Not in any community')}</p>
          ) : (
            page.circles.map((c) => (
              <Link
                key={c.id}
                to={`/circle-admin/${c.id}`}
                className="flex items-center justify-between px-4 py-3 text-[15px] text-ink-950 hover:bg-ink-100/40"
              >
                {c.name}
                <span className="text-xs text-ink-500">{c.role === 'admin' ? t('Admin') : t('Member')}</span>
              </Link>
            ))
          )}
        </Section>

        <Section title={t('Recent requests')}>
          {page.posts.length === 0 ? (
            <p className="px-4 py-3.5 text-sm text-ink-500">{t('None')}</p>
          ) : (
            page.posts.map((x) => (
              <div key={x.id} className="flex items-center gap-3 px-4 py-3">
                <p className="min-w-0 flex-1 truncate text-[15px] text-ink-950">{x.title}</p>
                {x.hidden && (
                  <span className="shrink-0 rounded-md bg-urgent-tint px-2 py-0.5 text-xs text-urgent">{t('Hidden')}</span>
                )}
                <span className="shrink-0 text-xs text-ink-500">{STATUS[x.status] ?? x.status}</span>
              </div>
            ))
          )}
        </Section>
      </div>

      {ask && (
        <ConfirmSheet
          title={
            ask === 'ban' ? t('Deactivate {full_name}?', { full_name: p.full_name }) : ask === 'remove' ? t('Remove {full_name}?', { full_name: p.full_name }) : t('Reactivate {full_name}?', { full_name: p.full_name })
          }
          body={
            ask === 'ban'
              ? t('They can still sign in, but only see that the account is deactivated, the reason, and a box to write to you. Their open requests close. Their community and tour roles stay. You can reactivate them later.')
              : ask === 'remove'
                ? t('Their account, profile, posts, chats and files are deleted for good. This can\'t be undone.')
                : t('They can use Haatmilao again. Their closed requests stay closed.')
          }
          action={ask === 'ban' ? 'Deactivate' : ask === 'remove' ? 'Remove for good' : 'Reactivate'}
          danger={ask !== 'unban'}
          ready={ask === 'unban' || (ask === 'remove' ? reason === 'REMOVE' : reason.trim().length >= 3)}
          run={async () => {
            const r = await accountAction(p.id, ask === 'ban' ? 'deactivate' : ask === 'remove' ? 'remove' : 'reactivate', ask === 'remove' ? '' : reason)
            if (!r.error && ask === 'remove') navigate('/admin?tab=people', { replace: true })
            return r
          }}
          onClose={(done) => {
            setAsk(null)
            setReason('')
            if (done) void load()
          }}
        >
          {ask === 'remove' && (
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-ink-700">{t('Type REMOVE to confirm')}</span>
              <input value={reason} onChange={(e) => setReason(e.target.value)} autoCapitalize="characters" autoComplete="off" className={inputClass} />
            </label>
          )}
          {ask === 'ban' && (
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-ink-700">
                {t('Reason (they will see it)')}
              </span>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={200}
                className={inputClass}
                placeholder={t('For example: asked people for money')}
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
      <h2 className="mb-2 px-1 text-sm font-medium text-ink-500">{title}</h2>
      <Card className="divide-y divide-ink-900/8">{children}</Card>
    </section>
  )
}

// Trust level, and the admin's vouch: how a small circle gets its first Trusted people
// (Trusted people can carry items in Relay Chain). Strikes come only from the admins.
function TrustAdmin({ userId }: { userId: string }) {
  const [info, setInfo] = useState<{ level: number; vouched: number | null; strikes: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    const { data } = await supabase.rpc('admin_trust_info', { p_user: userId })
    setInfo(data as typeof info)
  }, [userId])
  useEffect(() => {
    void load()
  }, [load])

  async function vouch(level: number) {
    setBusy(true)
    setError('')
    const { error: e } = await supabase.rpc('vouch_user', { p_user: userId, p_level: level })
    if (e) setError(errorText(e))
    setBusy(false)
    await load()
  }
  async function clear() {
    setBusy(true)
    await supabase.rpc('clear_strikes', { p_user: userId })
    setBusy(false)
    await load()
  }

  if (!info) return null
  return (
    <Card className="space-y-3 p-4">
      <p className="text-[15px] font-medium text-ink-950">
        {t('Trust level:')} {t(TRUST_NAMES[info.level])}
        {info.vouched ? t(' (vouched: {v1})', { v1: t(TRUST_NAMES[info.vouched]) }) : ''}
      </p>
      <div className="grid grid-cols-3 gap-2">
        <Button kind="secondary" busy={busy} onClick={() => void vouch(2)}>
          {t('Vouch Trusted')}
        </Button>
        <Button kind="secondary" busy={busy} onClick={() => void vouch(3)}>
          {t('Vouch Guardian')}
        </Button>
        <Button kind="quiet" busy={busy} disabled={!info.vouched} onClick={() => void vouch(0)}>
          {t('Remove vouch')}
        </Button>
      </div>
      {info.strikes > 0 && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-ink-700">{info.strikes} {t('open strike(s): held at New.')}</p>
          <Button kind="secondary" busy={busy} onClick={() => void clear()}>
            {t('Clear strikes')}
          </Button>
        </div>
      )}
      {error && <Notice tone="caution">{error}</Notice>}
    </Card>
  )
}
