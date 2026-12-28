// People asking to join an event (from a post, a story, a link or a code). Its admin or a moderator says yes or no: on the
// event's page, or right in the notification.
import { useEffect, useState } from 'react'
import { errorText, supabase } from '../lib/supabase'
import { Avatar, Button, Card } from './ui'
import { t } from '../lib/i18n'

type Ask = { user_id: string; full_name: string; avatar: string | null }

const respond = (tour: string, user: string, accept: boolean) => supabase.rpc('respond_tour_request', { p_tour: tour, p_user: user, p_accept: accept })

/** Approve and Decline under the notification "Join request". Shows nothing once somebody has answered. */
export function AnswerJoin({ tour, user }: { tour: string; user: string }) {
  const [state, setState] = useState<'' | 'open' | 'busy' | 'yes' | 'no'>('')
  const [error, setError] = useState('')
  useEffect(() => {
    void supabase.rpc('tour_requests', { p_tour: tour }).then(({ data }) => (data as Ask[] | null)?.some((a) => a.user_id === user) && setState('open'))
  }, [tour, user])
  async function answer(accept: boolean) {
    setState('busy')
    setError('')
    const { error: e } = await respond(tour, user, accept)
    if (e) return (setError(errorText(e)), setState('open'))
    setState(accept ? 'yes' : 'no')
  }
  if (!state) return null
  return (
    <div className="px-3.5 pb-3.5 pl-15">
      {state === 'yes' || state === 'no' ? (
        <p role="status" className="text-sm font-medium text-ink-950">{state === 'yes' ? t('Approved') : t('Declined')}</p>
      ) : (
        <div className="flex gap-2">
          <Button className="h-11! px-4! text-sm!" disabled={state === 'busy'} onClick={() => void answer(true)}>{t('Approve')}</Button>
          <Button kind="secondary" className="h-11! px-4! text-sm!" disabled={state === 'busy'} onClick={() => void answer(false)}>{t('Decline')}</Button>
        </div>
      )}
      {error && <p role="alert" className="mt-1 text-sm text-urgent">{error}</p>}
    </div>
  )
}

export function JoinRequests({ tour, onAdded }: { tour: string; onAdded: () => void }) {
  const [list, setList] = useState<Ask[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    // an older database has no requests: show nothing
    void supabase.rpc('tour_requests', { p_tour: tour }).then(({ data }) => setList((data ?? []) as Ask[]))
  }, [tour])
  const [busy, setBusy] = useState('')
  async function answer(user: string, accept: boolean) {
    setError('')
    setBusy(user)
    const { error: e } = await respond(tour, user, accept)
    setBusy('')
    if (e) return setError(errorText(e))
    setList((l) => l.filter((x) => x.user_id !== user))
    if (accept) onAdded()
  }
  if (!list.length) return null
  return (
    <Card className="space-y-2 p-4">
      <p className="text-sm font-semibold text-ink-950">{t('Asking to join')}</p>
      {list.map((a) => (
        <div key={a.user_id} className="flex items-center gap-3">
          <Avatar name={a.full_name} photo={a.avatar} size={34} />
          <span className="min-w-0 flex-1 truncate text-sm text-ink-900">{a.full_name}</span>
          <Button className="h-11! px-3! text-sm!" disabled={Boolean(busy)} onClick={() => void answer(a.user_id, true)}>{t('Approve')}</Button>
          <Button kind="secondary" className="h-11! px-3! text-sm!" disabled={Boolean(busy)} onClick={() => void answer(a.user_id, false)}>{t('Decline')}</Button>
        </div>
      ))}
      {error && <p role="alert" className="text-sm text-urgent">{error}</p>}
    </Card>
  )
}
