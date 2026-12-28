// Who can see it: one part for posts and stories. The last choice is chosen again the next time.
import { useState } from 'react'
import { useSession } from '../../hooks/useSession'
import { AUDIENCES, type Audience } from '../../lib/feed'
import { inputClass } from '../ui'
import { t } from '../../lib/i18n'

export type Seen = { audience: Audience; community: string }
const KEY = 'haatmilao.audience'

/** What is chosen, how to change it, and the community the post belongs to (null: none). */
export function useAudience() {
  const { circles, circle, chosen } = useSession()
  const [value, setValue] = useState<Seen>(() => {
    let last: Partial<Seen> = {}
    try {
      last = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}
    } catch {
      // unreadable: start fresh
    }
    const audience = AUDIENCES.find((a) => a.id === last.audience)?.id ?? 'community'
    const community = chosen?.id ?? circles.find((c) => c.id === last.community)?.id ?? circle?.id ?? ''
    return { audience: audience === 'community' && !community ? 'public' : audience, community }
  })
  const change = (next: Seen) => {
    localStorage.setItem(KEY, JSON.stringify(next))
    setValue(next)
  }
  return { value, change, circleId: value.audience === 'community' ? value.community : (chosen?.id ?? null) }
}

/** `dark`: one short list, for the black story editor */
export function AudiencePick({ value, onChange, dark }: { value: Seen; onChange: (v: Seen) => void; dark?: boolean }) {
  const { circles } = useSession()
  if (dark)
    return (
      <label className="min-w-0 flex-1">
        <span className="sr-only">{t('Who can see it')}</span>
        <select
          value={value.audience === 'community' ? value.community : value.audience}
          onChange={(e) => {
            const a = AUDIENCES.find((x) => x.id === e.target.value)
            onChange(a ? { ...value, audience: a.id } : { audience: 'community', community: e.target.value })
          }}
          className="h-12 w-full rounded-[12px] bg-white/15 px-3 text-sm text-white [&>option]:text-black"
        >
          {AUDIENCES.flatMap((a) =>
            a.id === 'community' ? circles.map((c) => <option key={c.id} value={c.id}>{t('My community')}: {c.name}</option>) : [<option key={a.id} value={a.id}>{t(a.label)}</option>],
          )}
        </select>
      </label>
    )
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-ink-700">{t('Who can see this?')}</legend>
      <div className="space-y-1.5">
        {AUDIENCES.filter((a) => a.id !== 'community' || circles.length > 0).map((a) => (
          <div key={a.id}>
            <button type="button" aria-pressed={value.audience === a.id} onClick={() => onChange({ ...value, audience: a.id })} className={`flex min-h-12 w-full items-center gap-3 rounded-[12px] px-3 py-2 text-left ${value.audience === a.id ? 'bg-accent-tint text-accent-strong ring-1 ring-accent-strong/50' : 'glass-lite text-ink-900'}`}>
              <a.icon size={18} aria-hidden className="shrink-0" />
              <span className="min-w-0">
                <span className="block text-[15px] font-medium">{t(a.label)}</span>
                <span className="block truncate text-xs text-ink-700">{a.id === 'community' && circles.length === 1 ? circles[0].name : t(a.note)}</span>
              </span>
            </button>
            {a.id === 'community' && value.audience === 'community' && circles.length > 1 && (
              <select aria-label={t('Which community?')} value={value.community} onChange={(e) => onChange({ ...value, community: e.target.value })} className={`${inputClass} mt-1.5`}>
                {circles.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            )}
          </div>
        ))}
      </div>
    </fieldset>
  )
}
