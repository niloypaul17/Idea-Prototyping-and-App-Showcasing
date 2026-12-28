// "Happening in <community>": open events other people showed to my community, with a Join button. The list never holds an
// invite code (open_events in the database).
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { errorText, supabase } from '../../lib/supabase'
import { didSomething } from '../../lib/push'
import { datesLabel } from '../../lib/tours'
import { useSession } from '../../hooks/useSession'
import { EventBadge } from '../EventBadge'
import { Button, Notice } from '../ui'
import { t } from '../../lib/i18n'
import type { Tour } from '../../types'

type Open = Pick<Tour, 'id' | 'title' | 'event_type' | 'destination' | 'start_date' | 'end_date'> & { owner_first_name: string; members: number; circle_id: string }

export function Happening() {
  const { chosen, circles } = useSession()
  const [list, setList] = useState<Open[]>([])
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const load = useCallback(async () => {
    const { data } = await supabase.rpc('open_events', { p_circle: chosen?.id ?? null })
    setList((data as Open[]) ?? [])
  }, [chosen?.id])
  useEffect(() => void load(), [load])

  async function join(id: string) {
    setBusy(id)
    setError('')
    const { error: e } = await supabase.rpc('join_event', { p_tour: id })
    setBusy('')
    if (e) return (setError(errorText(e)), void load())
    didSomething()
    navigate(`/events/${id}`)
  }
  if (!list.length && !error) return null
  return (
    <section>
      <h2 className="mb-2 px-1 text-lg font-semibold text-ink-950">{chosen ? t('Happening in {name}', { name: chosen.name }) : t('Happening in your communities')}</h2>
      {error && <Notice>{error}</Notice>}
      <ul className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
        {list.map((e) => (
          <li key={e.id} className="glass flex items-center gap-3 rounded-2xl p-4">
            <EventBadge type={e.event_type} />
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-base leading-5 font-semibold text-ink-950">{e.title}</p>
              <p className="mt-1 text-sm leading-5 text-ink-700">{[datesLabel(e), e.destination, t('by {name}', { name: e.owner_first_name }), !chosen && circles.find((c) => c.id === e.circle_id)?.name].filter(Boolean).join(' · ')}</p>
            </div>
            <Button className="h-11! shrink-0 px-4! text-sm!" busy={busy === e.id} disabled={Boolean(busy)} onClick={() => void join(e.id)}>{t('Join')}</Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
