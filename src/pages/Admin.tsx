// Admin panel: Haatmilao's main admins see the whole app here.
// Every number and list comes from admin_* functions that check the caller in the database
// (migration 20261206110000_main_admin.sql). None of them returns an email, a credit balance,
// a location, a chat or anything else private: people are found by name.
//   Overview: app numbers + the notice everyone sees on Home.
//   People: search by name, open a person (ban / unban there).
//   Circles: every circle; manage it, or delete an empty or finished one.
//   Reports: every open report in the app.
import { GameReview } from '../components/GameReview'
import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { BadgeCheck, ChevronRight, Search, ShieldCheck } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { AdminInbox } from '../components/AdminInbox'
import { AdminStorage } from '../components/AdminStorage'
import { useSession } from '../hooks/useSession'
import { plural, timeAgo } from '../lib/format'
import { Avatar, Button, Card, EmptyState, Notice, Spinner, inputClass } from '../components/ui'
import {
  AdminHeader,
  ConfirmSheet,
  NumberTile,
  ReportCard,
  Tabs,
  type AdminReport,
} from '../components/adminParts'
import { num, t as tr } from '../lib/i18n'

type Tab = 'overview' | 'inbox' | 'people' | 'communities' | 'reports' | 'games' | 'uploads' | 'storage'
const TABS: Tab[] = ['overview', 'inbox', 'people', 'communities', 'reports', 'games', 'uploads', 'storage']

interface Overview {
  people: number
  circles: number
  open_posts: number
  helps_done: number
  credits_moved: number
  open_reports: number
  ai_today: number
  banned: number
}

export default function Admin() {
  const { isAppAdmin } = useSession()
  const [params, setParams] = useSearchParams()
  const tab = (TABS.includes(params.get('tab') as Tab) ? params.get('tab') : 'overview') as Tab
  const [overview, setOverview] = useState<Overview | null>(null)
  const [inbox, setInbox] = useState<{ appeals: number; ai_flags: number } | null>(null)

  const loadOverview = useCallback(async () => {
    const { data } = await supabase.rpc('admin_overview')
    setOverview(data as Overview | null)
    const counts = await supabase.rpc('admin_inbox_counts')
    setInbox(counts.data as { appeals: number; ai_flags: number } | null)
  }, [])
  useEffect(() => {
    if (isAppAdmin) void loadOverview()
  }, [isAppAdmin, loadOverview])

  if (!isAppAdmin) return <Navigate to="/" replace />

  return (
    <div className="page-wide pb-8 md:pt-4">
      <AdminHeader title={tr('Admin panel')} subtitle={tr('All of Haatmilao, without anyone\'s private details')} />
      <div className="rise-in space-y-4 px-4">
        <Tabs
          label={tr('Admin sections')}
          value={tab}
          onChange={(t) => setParams({ tab: t }, { replace: true })}
          tabs={[
            { id: 'overview', label: 'Overview' },
            { id: 'inbox', label: 'Inbox', count: inbox ? inbox.appeals + inbox.ai_flags : undefined },
            { id: 'people', label: 'People' },
            { id: 'communities', label: 'Communities' },
            { id: 'reports', label: 'Reports', count: overview?.open_reports },
            { id: 'games', label: 'Games' },
            { id: 'uploads', label: 'Game uploads' },
            { id: 'storage', label: 'Storage' },
          ]}
        />
        {tab === 'overview' && <OverviewTab overview={overview} />}
        {tab === 'inbox' && <AdminInbox />}
        {tab === 'people' && <People />}
        {tab === 'communities' && <Circles onChange={loadOverview} />}
        {tab === 'reports' && <Reports onChange={loadOverview} />}
        {tab === 'games' && <GamesWatch />}
        {tab === 'uploads' && <GameReview />}
        {tab === 'storage' && <AdminStorage />}
      </div>
    </div>
  )
}

function OverviewTab({ overview }: { overview: Overview | null }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <NumberTile value={overview?.people} label={tr('People')} />
        <NumberTile value={overview?.circles} label={tr('Communities')} />
        <NumberTile value={overview?.open_posts} label={tr('Open requests')} />
        <NumberTile value={overview?.helps_done} label={tr('Helps done')} />
        <NumberTile value={overview?.credits_moved} label={tr('Shabash points earned')} />
        <NumberTile value={overview?.open_reports} label={tr('Open reports')} />
        <NumberTile value={overview?.ai_today} label={tr('AI calls today')} />
        <NumberTile value={overview?.banned} label={tr('Banned')} />
      </div>
      <NoticeEditor />
    </>
  )
}

// The notice everyone sees at the top of Home (one at a time; empty clears it)
function NoticeEditor() {
  const [current, setCurrent] = useState<{ body: string; created_at: string } | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState<'post' | 'clear' | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('app_notices')
      .select('body, created_at')
      .eq('active', true)
      .maybeSingle()
    setCurrent(data)
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  async function save(body: string, kind: 'post' | 'clear') {
    setBusy(kind)
    setError('')
    const { error } = await supabase.rpc('set_app_notice', { p_body: body })
    setBusy(null)
    if (error) return setError(errorText(error))
    setText('')
    void load()
  }

  return (
    <Card className="space-y-3 p-4">
      <div>
        <h2 className="text-[15px] font-medium text-ink-950">{tr('Notice for everyone')}</h2>
        <p className="text-sm leading-5 text-ink-500">{tr('Shown at the top of Home, for example before maintenance')}</p>
      </div>
      {current && (
        <div className="rounded-[12px] bg-accent-tint px-3 py-2.5 text-sm leading-5 text-accent-strong">
          <span className="font-medium">{tr('Showing now (')}{timeAgo(current.created_at)}): </span>
          {current.body}
        </div>
      )}
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={2}
        maxLength={280}
        className={`${inputClass} h-auto py-2.5`}
        placeholder={tr('For example: the app is down for 10 minutes at 11 pm')}
      />
      {error && <Notice>{error}</Notice>}
      <div className="flex gap-2">
        <Button
          className="flex-1"
          busy={busy === 'post'}
          disabled={text.trim().length < 2}
          onClick={() => save(text, 'post')}
        >
          {current ? tr('Replace notice') : tr('Post notice')}
        </Button>
        {current && (
          <Button kind="secondary" className="flex-1" busy={busy === 'clear'} onClick={() => save('', 'clear')}>
            {tr('Clear')}
          </Button>
        )}
      </div>
    </Card>
  )
}

interface Person {
  id: string
  full_name: string
  verified: boolean
  joined_at: string
  circles: number
  posts: number
  helps_given: number
  rating: number | null
  open_reports: number
  banned: boolean
  is_admin: boolean
}

function People() {
  const [q, setQ] = useState('')
  const [rows, setRows] = useState<Person[] | null>(null)

  // search as you type, a moment after the last key
  useEffect(() => {
    const t = window.setTimeout(async () => {
      const { data } = await supabase.rpc('admin_users', { p_search: q, p_limit: 100 })
      setRows((data as Person[]) ?? [])
    }, 250)
    return () => window.clearTimeout(t)
  }, [q])

  return (
    <div className="space-y-3">
      <label className="relative block">
        <span className="sr-only">{tr('Search people by name')}</span>
        <Search
          size={17}
          strokeWidth={1.75}
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-500"
        />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className={`${inputClass} pl-10`}
          placeholder={tr('Search by name')}
          type="search"
        />
      </label>
      {rows === null ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState title={tr('Nobody by that name')} />
        </Card>
      ) : (
        <Card className="divide-y divide-ink-900/8">
          {rows.map((p) => (
            <Link
              key={p.id}
              to={`/admin/user/${p.id}`}
              className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-ink-100/40"
            >
              <Avatar name={p.full_name} size={36} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-[15px] text-ink-950">
                  <span className="truncate">{p.full_name || tr('No name')}</span>
                  {p.verified && (
                    <BadgeCheck size={15} strokeWidth={1.6} className="shrink-0 text-accent-strong" aria-label={tr('Verified')} />
                  )}
                  {p.is_admin && (
                    <ShieldCheck size={15} strokeWidth={1.6} className="shrink-0 text-ink-500" aria-label={tr('Main admin')} />
                  )}
                </p>
                <p className="truncate text-xs text-ink-500">
                  {num(p.circles)} {p.circles === 1 ? tr('community') : tr('communities')} · {plural(p.posts, 'post')} {tr('· helped')} {p.helps_given}
                  {p.rating != null && tr(' · rated {rating}', { rating: p.rating })}
                </p>
              </div>
              {p.banned ? (
                <span className="shrink-0 rounded-md bg-urgent-tint px-2 py-0.5 text-xs text-urgent">{tr('Banned')}</span>
              ) : (
                p.open_reports > 0 && (
                  <span className="tabular-nums shrink-0 rounded-md bg-urgent-tint px-2 py-0.5 text-xs text-urgent">
                    {p.open_reports} {p.open_reports === 1 ? tr('report') : tr('reports')}
                  </span>
                )
              )}
              <ChevronRight size={18} strokeWidth={1.5} className="shrink-0 text-ink-300" />
            </Link>
          ))}
        </Card>
      )}
    </div>
  )
}

interface CircleRow {
  id: string
  name: string
  kind: string
  members: number
  admins: string[]
  posts: number
  open_reports: number
  created_at: string
}

function Circles({ onChange }: { onChange: () => void }) {
  const [rows, setRows] = useState<CircleRow[] | null>(null)
  const [remove, setRemove] = useState<CircleRow | null>(null)
  const [typed, setTyped] = useState('')

  const load = useCallback(async () => {
    const { data } = await supabase.rpc('admin_circles')
    setRows((data as CircleRow[]) ?? [])
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  if (!rows) return <Spinner />
  return (
    <>
      <div className="space-y-3">
        {rows.map((c) => (
          <Card key={c.id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[15px] font-medium text-ink-950">{c.name}</p>
                <p className="text-xs text-ink-500">
                  {c.kind} · {plural(c.members, 'member')} · {plural(c.posts, 'post')} {tr('· started')}{' '}
                  {timeAgo(c.created_at)}
                </p>
              </div>
              {c.open_reports > 0 && (
                <span className="tabular-nums shrink-0 rounded-md bg-urgent-tint px-2 py-0.5 text-xs text-urgent">
                  {c.open_reports} {tr('open')}
                </span>
              )}
            </div>
            <p className="mt-2 text-sm text-ink-700">
              {tr('Admins:')} {c.admins.length ? c.admins.join(', ') : <span className="text-ink-500">{tr('none yet')}</span>}
            </p>
            <div className="mt-3 flex gap-2">
              <Link to={`/circle-admin/${c.id}`} className="btn-glass h-11 flex-1 px-3 text-sm">
                {tr('Manage')}
              </Link>
              <Button
                kind="danger"
                className="h-11! flex-1 px-3! text-sm!"
                onClick={() => {
                  setTyped('')
                  setRemove(c)
                }}
              >
                {tr('Delete')}
              </Button>
            </div>
          </Card>
        ))}
      </div>
      {remove && (
        <ConfirmSheet
          title={tr('Delete {name}?', { name: remove.name })}
          body={tr('The community, its members list, requests and reports are deleted for good. Refused while someone is in the middle of a help there.')}
          action="Delete community"
          danger
          ready={typed.trim() === remove.name}
          run={async () => supabase.rpc('admin_delete_circle', { p_circle: remove.id })}
          onClose={(done) => {
            setRemove(null)
            if (done) {
              void load()
              onChange()
            }
          }}
        >
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-ink-700">
              {tr('Type')} <span className="tabular-nums">{remove.name}</span> {tr('to confirm')}
            </span>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} className={inputClass} />
          </label>
        </ConfirmSheet>
      )}
    </>
  )
}

function Reports({ onChange }: { onChange: () => void }) {
  const [rows, setRows] = useState<AdminReport[] | null>(null)
  const load = useCallback(async () => {
    const { data } = await supabase.rpc('admin_reports', { p_circle: null })
    setRows((data as AdminReport[]) ?? [])
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  if (!rows) return <Spinner />
  if (rows.length === 0)
    return (
      <Card>
        <EmptyState title={tr('No open reports')}>{tr('Reports from every community show up here.')}</EmptyState>
      </Card>
    )
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <ReportCard
          key={`${r.kind}-${r.target_id}`}
          r={r}
          showCircle
          onHandled={() => {
            void load()
            onChange()
          }}
          extra={
            r.target_user && (
              <Link to={`/admin/user/${r.target_user}`} className="btn-glass h-11 flex-1 px-3 text-sm">
                {tr('Open person')}
              </Link>
            )
          }
        />
      ))}
    </div>
  )
}

// Games watch list (anti-cheat, owner 6 Dec): people with 5+ days in a row where every scored play (3+ a
// day) got full marks. Not proof of cheating: open the person, look, and ban only if it is clearly a script.
interface Watched {
  user_id: string
  full_name: string
  days: number
  last_day: string
}

function GamesWatch() {
  const [rows, setRows] = useState<Watched[] | null>(null)
  useEffect(() => {
    void supabase.rpc('game_watch_list').then(({ data }) => setRows((data as Watched[]) ?? []))
  }, [])
  if (rows === null) return <Spinner />
  return (
    <div className="space-y-3">
      <p className="px-1 text-sm leading-5 text-ink-500">
        {tr('Full marks in every game, 5 or more days in a row. Could be a script; could be a very good player.')}
      </p>
      {rows.length === 0 ? (
        <Card>
          <EmptyState title={tr('Nobody to check')}>{tr('No one has a run of perfect days.')}</EmptyState>
        </Card>
      ) : (
        <Card className="divide-y divide-ink-900/8">
          {rows.map((w) => (
            <Link
              key={`${w.user_id}-${w.last_day}`}
              to={`/admin/user/${w.user_id}`}
              className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-ink-100/40"
            >
              <Avatar name={w.full_name} size={36} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] text-ink-950">{w.full_name || tr('No name')}</p>
                <p className="truncate text-xs text-ink-500">
                  {w.days} {tr('perfect days in a row, last on')} {w.last_day}
                </p>
              </div>
              <ChevronRight size={18} strokeWidth={1.5} className="shrink-0 text-ink-300" />
            </Link>
          ))}
        </Card>
      )}
    </div>
  )
}
