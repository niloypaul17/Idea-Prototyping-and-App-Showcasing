// New event: first what it is (tour, party, study project, something else), then a short form with only
// what that kind needs. A tour needs a place and dates; a party needs a day; the rest can be added later.
// The database makes me the admin and gives the event an invite code (create_tour / create_event).
import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { DateBoxes } from '../components/DateBoxes'
import { EventBadge } from '../components/EventBadge'
import { supabase, errorText } from '../lib/supabase'
import { keyFor, once } from '../lib/once'
import { dhakaToday } from '../lib/tours'
import { EVENT_TYPES } from '../lib/events'
import { PlaceSearch, type Place } from '../components/PlaceSearch'
import { DestinationPicker, type Destination } from '../components/tour/DestinationPicker'
import { EventEntry, type Entry } from '../components/tour/EventEntry'
import { Button, Card, Field, Notice, PageHeader, inputClass } from '../components/ui'
import { t } from '../lib/i18n'
import { didSomething } from '../lib/push'

type Kind = (typeof EVENT_TYPES)[number]['id']
const label = 'mb-1.5 block text-sm font-medium text-ink-700'

export default function TourNew() {
  const today = dhakaToday()
  const [params, setParams] = useSearchParams()
  const type = EVENT_TYPES.find((x) => x.id === params.get('type'))
  const kind: Kind | undefined = type?.id
  const [title, setTitle] = useState('')
  const [destination, setDestination] = useState<Destination | null>(null)
  const [venue, setVenue] = useState<Place | null>(null)
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [meet, setMeet] = useState<Place | null>(null)
  const [meetAt, setMeetAt] = useState('')
  const [time, setTime] = useState('')
  const [budget, setBudget] = useState('')
  const [entry, setEntry] = useState<Entry>({ entry: 'open', circle: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!kind) return
    if (title.trim().length < 3) return setError(t('Give it a name of 3 letters or more.'))
    if (kind === 'tour' && !destination) return setError(t('Where are you going? Pick a place or a spot on the map.'))
    if (kind === 'tour' && !start) return setError(t('Pick the first day.'))
    if (kind === 'party' && !start) return setError(t('Pick the day of the party'))
    if (start && end && end < start) return setError(t('The last day can’t be before the first day.'))
    setBusy(true)
    setError('')
    const [make, plan] =
      kind === 'tour'
        ? ['create_tour', {
            p_title: title.trim(),
            p_destination: destination!.name,
            p_start: start,
            p_end: end || start,
            p_meet_label: meet?.label ?? null,
            p_meet_lat: meet?.point.lat ?? null,
            p_meet_lng: meet?.point.lng ?? null,
            p_meet_at: meetAt ? new Date(meetAt).toISOString() : null,
          }]
        : ['create_event', {
            p_type: kind,
            p_title: title.trim(),
            p_destination: venue?.label.slice(0, 80) ?? null,
            // a study project starts today and ends on its due date
            p_start: (kind === 'study' ? end && today : start) || null,
            p_end: (kind === 'study' ? end : start) || null,
            p_lat: venue?.point.lat ?? null,
            p_lng: venue?.point.lng ?? null,
            p_meet_at: start && time ? new Date(`${start}T${time}:00+06:00`).toISOString() : null,
            p_budget: budget ? Number(budget) : null,
          }]
    const { data, error } = await once(keyFor(plan), (key) => supabase.rpc(make as string, plan as object).setHeader('x-client-key', key))
    if (error) {
      setBusy(false)
      return setError(errorText(error))
    }
    if (kind === 'tour')
      // the spot on the map
      await supabase.rpc('set_tour_destination', { p_tour: data, p_name: destination!.name, p_lat: destination!.lat, p_lng: destination!.lng })
    // if this fails the event keeps the careful setting: a post asks first. The admin sees and changes it in the settings
    await supabase.rpc('set_event_entry', { p_tour: data, p_entry: entry.entry, p_circle: entry.circle || null })
    setBusy(false)
    didSomething()
    navigate(`/events/${data}`, { replace: true, state: { share: 'new' } })
  }

  return (
    <div className="page pb-8">
      <PageHeader title={t('New event')} subtitle={kind ? t('Then send the invite link to your friends') : t('What are you planning?')} />
      <div className="space-y-4 px-4 md:px-6">
        <div role="radiogroup" aria-label={t('What are you planning?')} className={`grid gap-2.5 ${kind ? 'grid-cols-2' : 'sm:grid-cols-2'}`}>
          {EVENT_TYPES.map((x) => (
            <button
              key={x.id}
              type="button"
              role="radio"
              aria-checked={kind === x.id}
              onClick={() => (setError(''), setParams({ type: x.id }, { replace: true }))}
              className={`glass flex items-center rounded-[16px] text-left ${kind ? 'min-h-14 gap-2 p-2' : 'min-h-18 gap-3 p-3'} ${kind === x.id ? 'outline-2 -outline-offset-2 outline-accent-strong' : ''}`}
            >
              <EventBadge type={x.id} />
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold text-ink-950">{t(x.label)}</span>
                {!kind && <span className="block text-sm leading-5 text-ink-500">{t(x.hint)}</span>}
              </span>
            </button>
          ))}
        </div>

        {type && (
          <form onSubmit={submit} key={kind} className="rise-in">
            <Card className="space-y-4 p-4">
              <Field label={t('Name')}>
                <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder={t(type.name)} className={inputClass} />
              </Field>

              {kind === 'tour' && (
                <>
                  {/* not a <label>: a tap on the map must not open the list */}
                  <div role="group" aria-labelledby="where-to">
                    <span id="where-to" className={label}>{t('Where to')}</span>
                    <DestinationPicker value={destination} onChange={setDestination} />
                  </div>
                  {/* stacked on phones: two date boxes side by side don't fit at 375 px */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <span className={label}>{t('First day')}</span>
                      <DateBoxes label={t('First day')} min={today} value={start} onChange={setStart} />
                    </div>
                    <div>
                      <span className={label}>{t('Last day')}</span>
                      <DateBoxes label={t('Last day')} min={start || today} value={end} onChange={setEnd} />
                    </div>
                  </div>
                  <Field label={t('Meeting point (optional)')}>
                    <PlaceSearch value={meet} onChange={setMeet} placeholder={t('e.g. Kuril bus stop')} />
                  </Field>
                  <div>
                    <span className={label}>{t('Meeting time (optional)')}</span>
                    <DateBoxes label={t('Meeting')} time value={meetAt} onChange={setMeetAt} />
                  </div>
                </>
              )}

              {(kind === 'party' || kind === 'other') && (
                <>
                  <div>
                    <span className={label}>{kind === 'party' ? t('Which day') : t('Which day (optional)')}</span>
                    <DateBoxes label={t('Day')} min={today} value={start} onChange={setStart} />
                  </div>
                  {start && (
                    <Field label={t('Time (optional)')}>
                      <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={inputClass} />
                    </Field>
                  )}
                  <Field label={t('Place (optional)')}>
                    <PlaceSearch value={venue} onChange={setVenue} placeholder={t('e.g. Dhanmondi lake')} />
                  </Field>
                  <Field label={t('Budget in taka (optional)')}>
                    <input value={budget} onChange={(e) => setBudget(e.target.value.replace(/\D/g, '').slice(0, 7))} inputMode="numeric" placeholder="5000" className={inputClass} />
                  </Field>
                </>
              )}

              {kind === 'study' && (
                <div>
                  <span className={label}>{t('Due date (optional)')}</span>
                  <DateBoxes label={t('Due date')} min={today} value={end} onChange={setEnd} />
                </div>
              )}

              <div>
                <span className={label}>{t('Who can join?')}</span>
                <EventEntry value={entry} onChange={setEntry} />
              </div>

              {error && <Notice>{error}</Notice>}
              <Button type="submit" busy={busy} className="w-full">
                {t('Create')}
              </Button>
              {kind === 'tour' && (
                <p className="text-center text-sm leading-5 text-ink-500">
                  {t('After the tour, if most of you confirm it (3+ people), everyone who joined in time earns 2 Shabash points.')}
                </p>
              )}
            </Card>
          </form>
        )}
      </div>
    </div>
  )
}
