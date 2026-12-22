// Pieces shared by the circle admin screen and the main admin screen, so both look and move the same:
// segmented tabs (as on a tour's page), number tiles (as on Home), a reported-thing card, and a
// confirm sheet for actions that can't be undone from the app.
import { useState, type ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { useNavigate } from 'react-router'
import { supabase, errorText } from '../lib/supabase'
import { kindLabel, reasonLabel, type ReportKind } from '../lib/moderation'
import { timeAgo } from '../lib/format'
import { Sheet } from './Sheet'
import { Button, Card, Notice } from './ui'
import { t as tr } from '../lib/i18n'

// one row of admin_reports(): one reported thing, never who reported it
export interface AdminReport {
  kind: ReportKind
  target_id: string
  target_user: string | null
  target_name: string | null
  circle_id: string | null
  circle_name: string | null
  reasons: string[]
  notes: string[]
  snapshot: string
  reports: number
  first_at: string
  status: string
}

// Back + title, like a detail page (PostDetail's header row, then a page title)
export function AdminHeader({ title, subtitle, back }: { title: string; subtitle?: string; back?: string }) {
  const navigate = useNavigate()
  return (
    <>
      <div className="flex items-center gap-2 px-2 pt-3">
        <button
          onClick={() => (back ? navigate(back) : navigate(-1))}
          className="flex size-11 items-center justify-center rounded-[10px] text-ink-700 hover:bg-ink-100"
          aria-label={tr('Back')}
        >
          <ArrowLeft size={20} strokeWidth={1.5} />
        </button>
      </div>
      <header className="px-4 pb-3">
        <h1 className="text-[22px] font-semibold leading-7 tracking-tight text-ink-950">{tr(title)}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-ink-500">{subtitle}</p>}
      </header>
    </>
  )
}

// segmented tabs, the same as on a tour's page
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: { id: T; label: string; count?: number }[]
  value: T
  onChange: (t: T) => void
  label: string
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="glass grid gap-1 rounded-2xl p-1"
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
    >
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={`h-9 rounded-xl text-[13px] font-medium transition-colors ${
            value === t.id ? 'bg-surface text-ink-950 shadow-sm' : 'text-ink-500 hover:text-ink-900'
          }`}
        >
          {tr(t.label)}
          {t.count ? <span className="tabular-nums ml-1 text-[12px] text-urgent">{t.count}</span> : null}
        </button>
      ))}
    </div>
  )
}

// a number with its label, like Home's Credits / Helped tiles
export function NumberTile({ value, label }: { value: number | string; label: string }) {
  return (
    <Card className="rounded-2xl px-3 py-2.5">
      <p className="text-[20px] font-semibold leading-7 tabular-nums text-ink-950">{value}</p>
      <p className="text-xs leading-4 text-ink-500">{tr(label)}</p>
    </Card>
  )
}

// Ask before an action; shows the database's message if it refuses
export function ConfirmSheet({
  title,
  body,
  action,
  danger = false,
  ready = true,
  run,
  onClose,
  children,
}: {
  title: string
  body: ReactNode
  action: string
  danger?: boolean
  ready?: boolean // false keeps the action off (e.g. until the name is typed)
  run: () => Promise<{ error: unknown }>
  onClose: (done: boolean) => void
  children?: ReactNode
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [finished, setFinished] = useState(false)
  const [cancelled, setCancelled] = useState(false)
  async function go() {
    setBusy(true)
    setError('')
    const { error } = await run()
    setBusy(false)
    if (error) return setError(errorText(error))
    setFinished(true) // the sheet slides down, then tells the parent
  }
  return (
    <Sheet title={title} dismiss={finished || cancelled} onClose={() => onClose(finished)}>
      <div className="space-y-4">
        <div className="text-[15px] leading-6 text-ink-700">{body}</div>
        {children}
        {error && <Notice>{error}</Notice>}
        <div className="grid grid-cols-2 gap-2">
          <Button kind="secondary" onClick={() => setCancelled(true)} disabled={busy}>
            {tr('Cancel')}
          </Button>
          <Button kind={danger ? 'danger' : 'primary'} busy={busy} disabled={!ready} onClick={go}>
            {action}
          </Button>
        </div>
      </div>
    </Sheet>
  )
}

// One reported thing: the reported words, why, how many people, and Hide / Dismiss.
// People and tours can only be dismissed here (a main admin bans a person from their page).
export function ReportCard({
  r,
  showCircle = false,
  onHandled,
  extra,
}: {
  r: AdminReport
  showCircle?: boolean
  onHandled: () => void
  extra?: ReactNode
}) {
  const [confirm, setConfirm] = useState<'hide' | 'dismiss' | null>(null)
  const canHide = r.kind !== 'user' && r.kind !== 'tour'
  const what = kindLabel(r.kind)
  return (
    <Card className="p-4">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-500">
        <span className="rounded-md bg-ink-100 px-2 py-0.5 font-medium text-ink-700">{what}</span>
        {r.target_name ?? tr('Someone')}
        {showCircle && r.circle_name && ` · ${r.circle_name}`}
        <span className="ml-auto">
          {r.reports === 1 ? tr('Reported once') : tr('Reported by {reports}', { reports: r.reports })} · {timeAgo(r.first_at)}
        </span>
      </p>
      <blockquote className="mt-2.5 whitespace-pre-line rounded-[12px] bg-ink-100/60 px-3 py-2.5 text-[15px] leading-6 text-ink-900">
        {r.snapshot}
      </blockquote>
      <p className="mt-2.5 flex flex-wrap gap-1.5">
        {r.reasons.map((x) => (
          <span key={x} className="rounded-md bg-urgent-tint px-2 py-0.5 text-xs text-urgent">
            {reasonLabel(x)}
          </span>
        ))}
      </p>
      {r.notes.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm leading-5 text-ink-700">
          {r.notes.map((n, i) => (
            <li key={i}>“{n}”</li>
          ))}
        </ul>
      )}
      {r.status === 'open' && (
        <div className="mt-3 flex flex-wrap gap-2">
          {canHide && (
            <Button kind="danger" className="h-10! flex-1 px-3! text-sm!" onClick={() => setConfirm('hide')}>
              {tr('Hide')} {what}
            </Button>
          )}
          <Button kind="secondary" className="h-10! flex-1 px-3! text-sm!" onClick={() => setConfirm('dismiss')}>
            {tr('Dismiss')}
          </Button>
          {extra}
        </div>
      )}
      {confirm && (
        <ConfirmSheet
          title={confirm === 'hide' ? tr('Hide this {what}?', { what }) : tr('Dismiss the report?')}
          body={
            confirm === 'hide'
              ? tr('Nobody else in the community will see it. {v1}Its author still sees it, marked as hidden.', { v1: r.kind === 'post' ? tr('An open request is closed too. ') : '' })
              : tr('It stays as it is, and the report is closed.')
          }
          action={confirm === 'hide' ? 'Hide' : 'Dismiss'}
          danger={confirm === 'hide'}
          run={async () =>
            supabase.rpc('handle_report', { p_kind: r.kind, p_target: r.target_id, p_action: confirm })
          }
          onClose={(done) => {
            setConfirm(null)
            if (done) onHandled()
          }}
        />
      )}
    </Card>
  )
}
