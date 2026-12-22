// Polls in the tour chat, like Messenger. A poll is a normal encrypted chat message ({ t: question, poll: { o: options } });
// a vote is a hidden encrypted message ({ vote: { p: poll message id, i: option number } }). Each phone counts the
// latest vote of every person, so the server never sees the question, the options or who voted for what.
import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { t } from '../../lib/i18n'

export type Tally = Record<string, Record<string, number>> // poll message id -> person id -> option number

export function PollCard({
  id,
  question,
  options,
  tally,
  me,
  canVote,
  onVote,
}: {
  id: string
  question: string
  options: string[]
  tally: Tally
  me: string
  canVote: boolean
  onVote: (pollId: string, option: number) => void
}) {
  const votes = tally[id] ?? {}
  const total = Object.keys(votes).length
  const mine = votes[me]
  return (
    <div className="min-w-[220px] space-y-2">
      <p className="text-[15px] font-semibold">{question}</p>
      {options.map((label, i) => {
        const n = Object.values(votes).filter((v) => v === i).length
        const pct = total ? Math.round((100 * n) / total) : 0
        return (
          <button
            key={i}
            type="button"
            disabled={!canVote}
            onClick={() => mine !== i && onVote(id, i)}
            className="relative block w-full overflow-hidden rounded-[10px] border border-current/20 px-3 py-2 text-left text-sm"
            aria-pressed={mine === i}
          >
            <span className="absolute inset-y-0 left-0 bg-current opacity-15" style={{ width: `${pct}%` }} aria-hidden />
            <span className="relative flex items-center justify-between gap-3">
              <span className={mine === i ? 'font-semibold' : ''}>
                {mine === i ? '✓ ' : ''}
                {label}
              </span>
              <span className="tabular-nums text-xs opacity-80">{n}</span>
            </span>
          </button>
        )
      })}
      <p className="text-xs opacity-85">{t('Votes: {n} · tap to vote or change', { n: total })}</p>
    </div>
  )
}

export function PollMaker({ onCreate, onClose }: { onCreate: (q: string, options: string[]) => Promise<void>; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [opts, setOpts] = useState(['', ''])
  const [busy, setBusy] = useState(false)
  const clean = opts.map((o) => o.trim()).filter(Boolean)
  const ok = q.trim().length >= 2 && clean.length >= 2

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3 sm:items-center" role="dialog" aria-modal="true" aria-label={t('New poll')}>
      <div className="w-full max-w-sm space-y-3 rounded-[18px] bg-surface p-4 text-ink-950 shadow-xl">
        <div className="flex items-center justify-between">
          <p className="text-[17px] font-semibold">{t('New poll')}</p>
          <button type="button" onClick={onClose} aria-label={t('Close')} className="p-1">
            <X size={20} />
          </button>
        </div>
        <input
          className="w-full rounded-[10px] border border-ink-900/15 px-3 py-2.5 text-[15px]"
          placeholder={t('Ask the group something')}
          maxLength={120}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {opts.map((o, i) => (
          <input
            key={i}
            className="w-full rounded-[10px] border border-ink-900/15 px-3 py-2.5 text-[15px]"
            placeholder={t('Option {n}', { n: i + 1 })}
            maxLength={60}
            value={o}
            onChange={(e) => setOpts((a) => a.map((x, j) => (j === i ? e.target.value : x)))}
          />
        ))}
        {opts.length < 6 && (
          <button type="button" className="flex items-center gap-1 text-sm text-accent-strong" onClick={() => setOpts((a) => [...a, ''])}>
            <Plus size={16} /> {t('Add an option')}
          </button>
        )}
        <button
          type="button"
          disabled={!ok || busy}
          className="h-11 w-full rounded-[12px] bg-ink-950 text-[15px] font-medium text-paper disabled:opacity-40"
          onClick={async () => {
            setBusy(true)
            await onCreate(q.trim(), clean)
            setBusy(false)
          }}
        >
          {t('Send poll')}
        </button>
      </div>
    </div>
  )
}
