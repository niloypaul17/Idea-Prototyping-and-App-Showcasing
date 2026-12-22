// People asking to join a tour (from a post about it). The tour's admin or a moderator adds them or says no.
import { useEffect, useState } from 'react'
import { errorText, supabase } from '../lib/supabase'
import { Avatar, Button, Card } from './ui'
import { t } from '../lib/i18n'

type Ask = { user_id: string; full_name: string; avatar: string | null }

export function JoinRequests({ tour, onAdded }: { tour: string; onAdded: () => void }) {
  const [list, setList] = useState<Ask[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    // an older database has no requests: show nothing
    void supabase.rpc('tour_requests', { p_tour: tour }).then(({ data }) => setList((data ?? []) as Ask[]))
  }, [tour])
  async function answer(user: string, accept: boolean) {
    setError('')
    const { error: e } = await supabase.rpc('respond_tour_request', { p_tour: tour, p_user: user, p_accept: accept })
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
          <Button className="h-10! px-3! text-sm!" onClick={() => void answer(a.user_id, true)}>{t('Add')}</Button>
          <Button kind="secondary" className="h-10! px-3! text-sm!" onClick={() => void answer(a.user_id, false)}>{t('No')}</Button>
        </div>
      ))}
      {error && <p role="alert" className="text-sm text-urgent">{error}</p>}
    </Card>
  )
}
