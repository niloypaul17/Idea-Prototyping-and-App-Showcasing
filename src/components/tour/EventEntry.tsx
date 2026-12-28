// Who may come into an event: Open (a tap on Join in a post is enough) or Private (the admin says yes first). An open event
// can also be shown on the Events page of one community.
import { DoorOpen, Lock } from 'lucide-react'
import { useSession } from '../../hooks/useSession'
import { inputClass } from '../ui'
import { t } from '../../lib/i18n'

export type Entry = { entry: 'old' | 'open' | 'private'; circle: string }
const WAYS = [
  { id: 'open', icon: DoorOpen, label: 'Open', note: 'Anyone with the link, or who sees your post, joins with one tap.' },
  { id: 'private', icon: Lock, label: 'Private', note: 'Everyone asks first. Until you say yes they see only the name, the date and your first name.' },
] as const

export function EventEntry({ value, busy, onChange }: { value: Entry; busy?: boolean; onChange: (v: Entry) => void }) {
  const { circles } = useSession()
  return (
    <div className="space-y-2">
      <div role="radiogroup" aria-label={t('Who can join?')} className="space-y-1.5">
        {WAYS.map((w) => (
          <button key={w.id} type="button" role="radio" aria-checked={value.entry === w.id} disabled={busy} onClick={() => onChange({ ...value, entry: w.id })} className={`flex min-h-12 w-full items-center gap-3 rounded-[12px] px-3 py-2 text-left disabled:opacity-60 ${value.entry === w.id ? 'bg-accent-tint text-accent-strong ring-1 ring-accent-strong/50' : 'glass-lite text-ink-900'}`}>
            <w.icon size={18} aria-hidden className="shrink-0" />
            <span className="min-w-0">
              <span className="block text-[15px] font-medium">{t(w.label)}</span>
              <span className="block text-sm leading-5 text-ink-700">{t(w.note)}</span>
            </span>
          </button>
        ))}
      </div>
      {value.entry === 'old' && <p className="text-sm leading-5 text-ink-700">{t('Now: the code lets people in at once, and people who come from a post ask first.')}</p>}
      {value.entry === 'open' && circles.length > 0 && (
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-ink-700">{t('Show it on the Events page of')}</span>
          <select className={inputClass} disabled={busy} value={value.circle} onChange={(e) => onChange({ ...value, circle: e.target.value })}>
            <option value="">{t('No community')}</option>
            {circles.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      )}
    </div>
  )
}
