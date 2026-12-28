// Opening an invite link (/events/join/CODE): see what the tour is, then join it.
// Only basic facts are shown before joining (tour_preview); the rest is for members. A private event asks its admin first.
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { CalendarDays, Lock, MapPin, UsersRound } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { datesLabel } from '../lib/tours'
import { EventBadge } from '../components/EventBadge'
import type { Tour } from '../types'
import { AFTER_LOGIN } from '../lib/afterLogin'
import { inviteStoreKey } from '../lib/e2ee'
import { secretFromHash } from '../lib/inviteKey'
import { Button, Card, EmptyState, Notice, PageHeader } from '../components/ui'
import { t } from '../lib/i18n'
import { didSomething } from '../lib/push'

type Preview = {
  id: string
  title: string
  destination: string | null
  start_date: string | null
  end_date: string | null
  event_type: Tour['event_type']
  members: number | null // null: private
  entry: 'old' | 'open' | 'private'
  asked: boolean
  owner_first_name: string | null
  joined: boolean
}

export default function TourJoin() {
  const { code = '' } = useParams()
  const [tour, setTour] = useState<Preview | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    sessionStorage.removeItem(AFTER_LOGIN) // we got here: no need to come back after signing in
    supabase.rpc('tour_preview', { p_code: code }).then(({ data, error }) => {
      if (error) setError(errorText(error))
      setTour(((data as Preview[]) ?? [])[0] ?? null)
    })
  }, [code])

  async function join() {
    setBusy(true)
    setError('')
    const { data, error } = await supabase.rpc('join_event', { p_code: code })
    setBusy(false)
    if (error) return setError(errorText(error))
    const { id, state } = data as { id: string; state: 'joined' | 'asked' }
    // the link's secret (after the #) opens the old chat keys on this phone as soon as the tour opens
    const secret = secretFromHash(window.location.hash)
    if (secret) (state === 'joined' ? sessionStorage : localStorage).setItem(inviteStoreKey(id), secret)
    didSomething()
    if (state === 'asked') return setTour((x) => x && { ...x, asked: true })
    navigate(`/events/${id}`, { replace: true })
  }
  async function takeBack() {
    setBusy(true)
    const { error } = await supabase.rpc('withdraw_join', { p_tour: tour?.id })
    setBusy(false)
    if (error) return setError(errorText(error))
    localStorage.removeItem(inviteStoreKey(tour?.id ?? ''))
    setTour((x) => x && { ...x, asked: false })
  }

  return (
    <div className="page pb-8">
      <PageHeader title={t('You’re invited')} />
      <div className="pc-cols space-y-3 px-4 md:px-6">
        {tour === undefined ? (
          <div className="h-24" />
        ) : tour === null ? (
          <EmptyState title={t('No event with this code')}>
            {t('Check the code with whoever sent it.')} <Link to="/events">{t('Back to Events')}</Link>
          </EmptyState>
        ) : (
          <Card className="p-5">
            <p className="text-xs text-ink-500">
              {tour.owner_first_name ? t('{owner_first_name} invited you', { owner_first_name: tour.owner_first_name }) : t('You are invited')}
            </p>
            <div className="mt-3"><EventBadge type={tour.event_type} /></div>
            <h2 className="mt-3 text-[22px] font-semibold leading-7 tracking-tight text-ink-950">
              {tour.title}
            </h2>
            <div className="mt-3 space-y-1.5 text-sm text-ink-700">
              {tour.destination && (
                <p className="flex items-center gap-2">
                  <MapPin size={16} strokeWidth={1.7} className="text-accent-strong" />
                  {tour.destination}
                </p>
              )}
              <p className="flex items-center gap-2">
                <CalendarDays size={16} strokeWidth={1.7} className="text-accent-strong" />
                {datesLabel(tour)}
              </p>
              {tour.members !== null && (
                <p className="flex items-center gap-2">
                  <UsersRound size={16} strokeWidth={1.7} className="text-accent-strong" />
                  {tour.members === 1 ? t('1 person so far') : t('{n} people so far', { n: tour.members })}
                </p>
              )}
              {tour.entry === 'private' && !tour.joined && (
                <p className="flex items-center gap-2">
                  <Lock size={16} strokeWidth={1.7} className="text-accent-strong" />
                  {t('Private: the admin says yes first, then you see the rest.')}
                </p>
              )}
            </div>
            <div className="mt-5">
              {tour.joined ? (
                <Link to={`/events/${tour.id}`} className="btn-primary h-12 w-full">
                  {t('Open it')}
                </Link>
              ) : tour.asked ? (
                <div role="status">
                  <p className="text-base font-medium text-ink-950">{t('Waiting for approval')}</p>
                  <p className="mt-1 text-sm leading-5 text-ink-700">{t('You get a notification with the answer. You can close this page.')}</p>
                  <Button kind="secondary" onClick={takeBack} busy={busy} className="mt-3 w-full">{t('Take my request back')}</Button>
                </div>
              ) : (
                <Button onClick={join} busy={busy} className="w-full">
                  {tour.entry === 'private' ? t('Ask to join') : t('Join')}
                </Button>
              )}
            </div>
          </Card>
        )}
        {error && <Notice>{error}</Notice>}
      </div>
    </div>
  )
}
