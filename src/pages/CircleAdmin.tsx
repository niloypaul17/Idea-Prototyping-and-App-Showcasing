// Manage a circle: for that circle's admins (and the main admins). The database checks every action
// (migration 20261206100000_moderation.sql); this page only shows what it allows.
//   Numbers: members, helps and credits this week, open asks, most needed.
//   Reports: what members reported in this circle (the reported words only, never who reported).
//   Members: make admin / member, remove.
//   Announce: a short message members see at the top of Home.
import { useCallback, useEffect, useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { Megaphone, Trash2 } from 'lucide-react'
import { errorText, supabase } from '../lib/supabase'
import { useSession } from '../hooks/useSession'
import { timeAgo } from '../lib/format'
import { Avatar, Button, Card, EmptyState, Notice, Spinner, inputClass } from '../components/ui'
import { Sheet } from '../components/Sheet'
import {
  AdminHeader,
  ConfirmSheet,
  NumberTile,
  ReportCard,
  Tabs,
  type AdminReport,
} from '../components/adminParts'
import { t } from '../lib/i18n'

type Tab = 'reports' | 'members' | 'announce'

interface Stats {
  members: number
  helps_week: number
  credits_week: number
  open_asks: number
  open_reports: number
  top_categories: string[]
}

export default function CircleAdmin() {
  const { id = '' } = useParams()
  const { adminCircleIds, isAppAdmin, circles } = useSession()
  const allowed = isAppAdmin || adminCircleIds.includes(id)
  const [tab, setTab] = useState<Tab>('reports')
  const [stats, setStats] = useState<Stats | null>(null)
  const [name, setName] = useState(circles.find((c) => c.id === id)?.name ?? '')

  const loadStats = useCallback(async () => {
    const [{ data }, c] = await Promise.all([
      supabase.rpc('circle_stats', { p_circle: id }),
      supabase.from('circles').select('name').eq('id', id).maybeSingle(),
    ])
    setStats(data as Stats | null)
    if (c.data?.name) setName(c.data.name)
  }, [id])

  useEffect(() => {
    if (allowed) void loadStats()
  }, [allowed, loadStats])

  if (!allowed) return <Navigate to="/" replace />

  return (
    <div className="page-wide pb-8 md:pt-4">
      <AdminHeader
        title={name ? t('Manage {name}', { name }) : t('Manage community')}
        subtitle={t('You keep this community safe and useful')}
      />
      <div className="rise-in space-y-4 px-4">
        {stats ? (
          <>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <NumberTile value={stats.members} label={t('Members')} />
              <NumberTile value={stats.helps_week} label={t('Helps this week')} />
              <NumberTile value={stats.credits_week} label={t('Shabash points this week')} />
              <NumberTile value={stats.open_asks} label={t('Open asks')} />
            </div>
            {stats.top_categories.length > 0 && (
              <p className="px-1 text-sm text-ink-500">
                {t('Most asked for this month:')}{' '}
                <span className="text-ink-900">{stats.top_categories.join(', ')}</span>
              </p>
            )}
          </>
        ) : (
          <Spinner />
        )}

        <Tabs
          label={t('Community admin sections')}
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'reports', label: 'Reports', count: stats?.open_reports },
            { id: 'members', label: 'Members' },
            { id: 'announce', label: 'Announce' },
          ]}
        />

        {tab === 'reports' && <Reports circleId={id} onChange={loadStats} />}
        {tab === 'members' && <Members circleId={id} onChange={loadStats} />}
        {tab === 'announce' && <Announce circleId={id} />}
      </div>
    </div>
  )
}

function Reports({ circleId, onChange }: { circleId: string; onChange: () => void }) {
  const [rows, setRows] = useState<AdminReport[] | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_reports', { p_circle: circleId })
    if (error) setError(errorText(error))
    setRows((data as AdminReport[]) ?? [])
  }, [circleId])
  useEffect(() => {
    void load()
  }, [load])

  if (error) return <Notice>{error}</Notice>
  if (!rows) return <Spinner />
  if (rows.length === 0)
    return (
      <Card>
        <EmptyState title={t('No reports')}>
          {t('When someone in this community reports a request, message or question, it shows up here.')}
        </EmptyState>
      </Card>
    )
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <ReportCard
          key={`${r.kind}-${r.target_id}`}
          r={r}
          onHandled={() => {
            void load()
            onChange()
          }}
        />
      ))}
    </div>
  )
}

interface Member {
  user_id: string
  role: 'admin' | 'member'
  joined_at: string
  name: string
}

function Members({ circleId, onChange }: { circleId: string; onChange: () => void }) {
  const { session, refresh } = useSession()
  const me = session?.user.id
  const [rows, setRows] = useState<Member[] | null>(null)
  const [open, setOpen] = useState<Member | null>(null)

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('circle_members')
      .select('user_id, role, joined_at')
      .eq('circle_id', circleId)
    const list = data ?? []
    const { data: people } = list.length
      ? await supabase
          .from('profiles')
          .select('id, full_name')
          .in(
            'id',
            list.map((m) => m.user_id),
          )
      : { data: [] }
    const names = new Map((people ?? []).map((p) => [p.id, p.full_name as string]))
    setRows(
      list
        .map((m) => ({ ...m, name: names.get(m.user_id) || 'Member' }) as Member)
        .sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === 'admin' ? -1 : 1)),
    )
  }, [circleId])
  useEffect(() => {
    void load()
  }, [load])

  if (!rows) return <Spinner />
  return (
    <>
      <Card className="divide-y divide-ink-900/8">
        {rows.map((m) => (
          <div key={m.user_id} className="flex items-center gap-3 px-4 py-2.5">
            <Avatar name={m.name} size={36} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] text-ink-950">
                {m.name}
                {m.user_id === me && <span className="text-ink-500"> {t('(you)')}</span>}
              </p>
              <p className="text-xs text-ink-500">
                {m.role === 'admin' ? t('Admin') : t('Member')} {t('· joined')} {timeAgo(m.joined_at)}
              </p>
            </div>
            <Button
              kind="secondary"
              className="h-11! shrink-0 px-3! text-sm!"
              onClick={() => setOpen(m)}
            >
              {t('Manage')}
            </Button>
          </div>
        ))}
      </Card>
      {open && (
        <MemberSheet
          circleId={circleId}
          m={open}
          self={open.user_id === me}
          onClose={(done) => {
            const self = open.user_id === me
            setOpen(null)
            if (!done) return
            void load()
            onChange()
            if (self) void refresh() // I stepped down: my admin rights change
          }}
        />
      )}
    </>
  )
}

// One member: change their role or remove them. The sheet is the confirmation.
function MemberSheet({
  circleId,
  m,
  self,
  onClose,
}: {
  circleId: string
  m: Member
  self: boolean
  onClose: (done: boolean) => void
}) {
  const [busy, setBusy] = useState<'role' | 'remove' | null>(null)
  const [error, setError] = useState('')
  const [finished, setFinished] = useState(false)
  const toAdmin = m.role !== 'admin'

  async function run(kind: 'role' | 'remove') {
    setBusy(kind)
    setError('')
    const { error } =
      kind === 'remove'
        ? await supabase.rpc('remove_member', { p_circle: circleId, p_user: m.user_id })
        : await supabase.rpc('set_member_role', {
            p_circle: circleId,
            p_user: m.user_id,
            p_role: toAdmin ? 'admin' : 'member',
          })
    setBusy(null)
    if (error) return setError(errorText(error))
    setFinished(true)
  }

  return (
    <Sheet
      title={self ? t('You') : m.name}
      subtitle={t('{v1} · joined {v2}', { v1: m.role === 'admin' ? t('Admin') : t('Member'), v2: timeAgo(m.joined_at) })}
      dismiss={finished}
      onClose={() => onClose(finished)}
    >
      <div className="space-y-3">
        <div className="text-base leading-6 text-ink-700">
          {toAdmin
            ? t('An admin handles reports, manages members and posts announcements.')
            : self
              ? t('Stepping down keeps you in the community as a member.')
              : t('They stay in the community but can no longer manage it.')}
        </div>
        {error && <Notice>{error}</Notice>}
        <Button className="w-full" kind="secondary" busy={busy === 'role'} onClick={() => run('role')}>
          {toAdmin ? t('Make admin') : self ? t('Step down to member') : t('Make member')}
        </Button>
        {!self && (
          <>
            <Button className="w-full" kind="danger" busy={busy === 'remove'} onClick={() => run('remove')}>
              {t('Remove from the community')}
            </Button>
            <p className="text-xs leading-5 text-ink-500">
              {t('Removed people can join again with the code. For something serious, report the person so Haatmilao\'s admins can ban them.')}
            </p>
          </>
        )}
      </div>
    </Sheet>
  )
}

interface Announcement {
  id: string
  body: string
  created_at: string
}

function Announce({ circleId }: { circleId: string }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [rows, setRows] = useState<Announcement[] | null>(null)
  const [remove, setRemove] = useState<Announcement | null>(null)

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('circle_announcements')
      .select('id, body, created_at')
      .eq('circle_id', circleId)
      .order('created_at', { ascending: false })
      .limit(20)
    setRows(data ?? [])
  }, [circleId])
  useEffect(() => {
    void load()
  }, [load])

  async function post() {
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc('post_announcement', { p_circle: circleId, p_body: text })
    setBusy(false)
    if (error) return setError(errorText(error))
    setText('')
    void load()
  }

  return (
    <div className="space-y-3">
      <Card className="space-y-3 p-4">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-ink-700">
            {t('New announcement')}
          </span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            maxLength={280}
            className={`${inputClass} h-auto py-2.5`}
            placeholder={t('For example: the library closes at 6 today')}
          />
          <span className="tabular-nums mt-1 block text-right text-xs text-ink-500">{text.length}/280</span>
        </label>
        {error && <Notice>{error}</Notice>}
        <Button className="w-full" busy={busy} disabled={text.trim().length < 2} onClick={post}>
          <Megaphone size={17} strokeWidth={1.75} /> {t('Post to members')}
        </Button>
      </Card>

      {rows === null ? (
        <Spinner />
      ) : (
        rows.length > 0 && (
          <Card className="divide-y divide-ink-900/8">
            {rows.map((a) => (
              <div key={a.id} className="flex items-start gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-base leading-6 text-ink-900">{a.body}</p>
                  <p className="text-xs text-ink-500">{timeAgo(a.created_at)}</p>
                </div>
                <button
                  onClick={() => setRemove(a)}
                  className="flex size-11 shrink-0 items-center justify-center rounded-[10px] text-ink-500 transition-colors hover:bg-ink-100 hover:text-urgent"
                  aria-label={t('Delete announcement')}
                >
                  <Trash2 size={16} strokeWidth={1.75} />
                </button>
              </div>
            ))}
          </Card>
        )
      )}
      {remove && (
        <ConfirmSheet
          title={t('Delete this announcement?')}
          body={t('“{body}” disappears from members\' Home.', { body: remove.body })}
          action="Delete"
          danger
          run={async () => supabase.rpc('delete_announcement', { p_id: remove.id })}
          onClose={(done) => {
            setRemove(null)
            if (done) void load()
          }}
        />
      )}
    </div>
  )
}
