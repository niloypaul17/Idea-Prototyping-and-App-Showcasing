import { useEffect } from 'react'
import { ChevronDown } from 'lucide-react'
import { useSession } from '../hooks/useSession'
import { aiTask } from '../lib/aiTask'
import { t } from '../lib/i18n'

let asked = false // the AI is asked once per visit at most

// "For: Campus": on screens that need one community while the chooser at the top stands on All. What is picked here holds
// for these screens only; the chooser stays on All.
export function NeedCommunity({ className = '' }: { className?: string }) {
  const { chosen, circles, circle, circleByAi, circleUnsure, setNeed } = useSession()
  useEffect(() => {
    if (!circleUnsure || asked) return
    asked = true
    void aiTask<{ circle_id: string }>('pick_community', {}).then((r) => r.ok && setNeed(r.data.circle_id, 'ai'))
  }, [circleUnsure, setNeed])
  if (chosen || circles.length < 2 || !circle) return null
  return (
    <div className={className}>
      <label className="glass-lite relative flex min-h-11 items-center gap-2 rounded-[12px] px-3 text-sm text-ink-700">
        <span className="shrink-0">{t('For')}</span>
        <span className="min-w-0 flex-1 truncate font-medium text-ink-950">{circle.name}</span>
        <span className="flex shrink-0 items-center gap-1 font-medium text-accent-strong">{t('Change')} <ChevronDown size={15} aria-hidden /></span>
        <select aria-label={t('Community')} value={circle.id} onChange={(e) => setNeed(e.target.value, 'me')} className="absolute inset-0 size-full cursor-pointer opacity-0">
          {circles.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      {circleByAi && <p className="px-3 pt-1 text-xs text-ink-700">{t('Suggested by Haatmilao AI')}</p>}
    </div>
  )
}
