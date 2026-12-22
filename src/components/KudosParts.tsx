// Shabash points and trust, the screens' building blocks: Trust card, thank-you cards received, the weekly
// board, and the "say thanks" form after a help. The database enforces who may give what.
import { useCallback, useEffect, useState } from 'react'
import { Check, ShieldCheck, Sparkles } from 'lucide-react'
import { aiTask } from '../lib/aiTask'
import { supabase, errorText } from '../lib/supabase'
import { timeAgo } from '../lib/format'
import {
  STICKERS,
  STICKER_KEYS,
  TRUST_NAMES,
  TRUST_UNLOCKS,
  badgesFor,
  nextStep,
  type Sticker,
  type TrustProgress,
} from '../lib/kudos'
import { Button, Card, Field, Notice, inputClass } from './ui'
import { t as tr } from '../lib/i18n'

type KudosData = {
  total: number
  stickers: Record<string, number>
  latest: { sticker: Sticker; note: string; created_at: string; from_name: string }[]
}

export function useKudos(userId: string | undefined) {
  const [data, setData] = useState<KudosData | null>(null)
  useEffect(() => {
    if (!userId) return
    void supabase.rpc('kudos_for', { p_user: userId }).then(({ data: d }) => setData(d as KudosData))
  }, [userId])
  return data
}

export function useTrust() {
  const [p, setP] = useState<TrustProgress | null>(null)
  useEffect(() => {
    void supabase.rpc('my_trust_progress').then(({ data }) => setP(data as TrustProgress))
  }, [])
  return p
}

// Your trust level, what it unlocks, and the one next step
export function TrustCard({ progress }: { progress: TrustProgress | null }) {
  if (!progress) return null
  return (
    <Card className="p-5">
      <p className="flex items-center gap-2 text-sm text-ink-500">
        <ShieldCheck size={16} strokeWidth={1.75} aria-hidden /> {tr('Trust level')}
      </p>
      <p className="mt-1 text-[28px] font-medium leading-none text-ink-950">{tr(TRUST_NAMES[progress.level])}</p>
      <ul className="mt-3 space-y-1 text-sm leading-5 text-ink-700">
        {TRUST_UNLOCKS.slice(0, progress.level + 1).map((t) => (
          <li key={t} className="flex gap-2">
            <Check size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-accent-strong" aria-hidden /> {tr(t)}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm leading-5 text-ink-500">{nextStep(progress)}</p>
    </Card>
  )
}

export function BadgeRow({ helps, kudos, level, bestStreak }: { helps: number; kudos: number; level: number; bestStreak: number }) {
  return (
    <div className="flex flex-wrap gap-2">
      {badgesFor({ helps, kudos, level, bestStreak }).map((b) => (
        <span
          key={b.key}
          className={`rounded-[10px] px-3 py-1.5 text-xs font-medium ${b.got ? 'bg-accent-tint text-accent-strong' : 'bg-ink-100/60 text-ink-500'}`}
        >
          {tr(b.label)}
        </span>
      ))}
    </div>
  )
}

// Thank-you cards someone received
export function KudosCards({ data }: { data: KudosData | null }) {
  if (!data) return null
  if (data.total === 0)
    return <p className="text-sm text-ink-500">{tr('No thank-you cards yet. Help someone and they can send you one.')}</p>
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {Object.entries(data.stickers).map(([k, n]) => {
          const s = STICKERS[k as Sticker]
          if (!s) return null
          const Icon = s.icon
          return (
            <span key={k} className="flex items-center gap-1.5 rounded-[10px] bg-ink-100/60 px-3 py-1.5 text-xs text-ink-700">
              <Icon size={14} strokeWidth={1.75} aria-hidden /> {tr(s.label)} × {n}
            </span>
          )
        })}
      </div>
      {data.latest.map((c, i) => {
        const s = STICKERS[c.sticker]
        const Icon = s?.icon
        return (
          <div key={i} className="flex items-start gap-3 rounded-[12px] bg-ink-100/60 p-3">
            {Icon && <Icon size={18} strokeWidth={1.75} className="mt-0.5 shrink-0 text-accent-strong" aria-hidden />}
            <p className="min-w-0 text-sm leading-5 text-ink-700">
              <span className="font-medium text-ink-950">{s?.label}</span> {tr('from')} {c.from_name || tr('a neighbour')}
              {c.note && <> · {tr(c.note)}</>}
              <span className="block text-xs text-ink-500">{timeAgo(c.created_at)}</span>
            </p>
          </div>
        )
      })}
    </div>
  )
}

export function KudosBoard({ circleId }: { circleId: string | undefined }) {
  const [rows, setRows] = useState<{ user_id: string; full_name: string; cards: number }[] | null>(null)
  useEffect(() => {
    if (!circleId) return
    void supabase.rpc('kudos_board', { p_circle: circleId }).then(({ data }) => setRows(data ?? []))
  }, [circleId])
  if (!rows || rows.length === 0) return <p className="text-sm text-ink-500">{tr('No thank-you cards this week yet.')}</p>
  return (
    <ol className="space-y-1">
      {rows.map((r, i) => (
        <li key={r.user_id} className="flex items-center gap-3 text-sm">
          <span className="w-5 tabular-nums text-ink-500">{i + 1}</span>
          <span className="min-w-0 flex-1 truncate text-ink-950">{r.full_name}</span>
          <span className="tabular-nums text-ink-700">{r.cards}</span>
        </li>
      ))}
    </ol>
  )
}

// After a help is done, the person who got it says thanks. `to` is needed only for relays.
export function GiveKudos({ postId, to, helperName, onDone }: { postId: string; to?: string; helperName: string; onDone?: () => void }) {
  const [can, setCan] = useState<boolean | null>(null)
  const [sticker, setSticker] = useState<Sticker>('thanks')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [drafting, setDrafting] = useState(false)

  const check = useCallback(async () => {
    if (to) return setCan(true) // relay carriers: the database checks
    const { data } = await supabase.rpc('can_give_kudos', { p_post: postId })
    setCan(Boolean(data))
  }, [postId, to])
  useEffect(() => {
    void check()
  }, [check])

  // Optional: Haatmilao AI drafts a short note; you can edit it before sending
  async function draft() {
    setDrafting(true)
    setError('')
    const r = await aiTask<{ note: string }>('thanks', { post_id: postId, sticker })
    setDrafting(false)
    if (r.ok) setNote(tr(r.data.note))
    else setError(r.message)
  }

  async function send() {
    setBusy(true)
    setError('')
    const { error: e } = await supabase.rpc('give_kudos', { p_post: postId, p_sticker: sticker, p_note: note, p_to: to ?? null })
    setBusy(false)
    if (e) return setError(errorText(e))
    setSent(true)
    onDone?.()
  }

  if (sent) return <Notice tone="info">{tr('Thank-you sent to')} {helperName}.</Notice>
  if (!can) return null
  return (
    <Card className="space-y-3 p-4">
      <p className="text-[15px] font-medium text-ink-950">{tr('Say thanks to')} {helperName}</p>
      <div className="grid grid-cols-3 gap-2">
        {STICKER_KEYS.map((k) => {
          const Icon = STICKERS[k].icon
          const on = sticker === k
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              onClick={() => setSticker(k)}
              className={`flex flex-col items-center gap-1 rounded-[12px] px-2 py-3 text-xs ${on ? 'bg-accent-tint text-accent-strong ring-1 ring-accent-strong/50' : 'bg-ink-100/60 text-ink-700'}`}
            >
              <Icon size={20} strokeWidth={1.75} aria-hidden /> {tr(STICKERS[k].label)}
            </button>
          )
        })}
      </div>
      <Field label={tr('A few words (optional)')}>
        <input className={inputClass} maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {!to && (
        <Button kind="quiet" busy={drafting} onClick={() => void draft()}>
          <Sparkles size={16} strokeWidth={1.75} aria-hidden /> {tr('Write it for me')}
        </Button>
      )}
      {error && <Notice tone="caution">{error}</Notice>}
      <Button className="w-full" busy={busy} onClick={() => void send()}>
        {tr('Send thank-you')}
      </Button>
    </Card>
  )
}
