// Plan a new tour: name, where, dates, and (optional) where and when everyone meets.
// The database makes me the owner and gives the tour an invite code (create_tour).
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { supabase, errorText } from '../lib/supabase'
import { dhakaToday } from '../lib/tours'
import { PlaceSearch, type Place } from '../components/PlaceSearch'
import { Button, Card, Field, Notice, PageHeader, inputClass } from '../components/ui'

export default function TourNew() {
  const today = dhakaToday()
  const [title, setTitle] = useState('')
  const [destination, setDestination] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [meet, setMeet] = useState<Place | null>(null)
  const [meetAt, setMeetAt] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (title.trim().length < 3) return setError('Give the tour a name, like “Sajek weekend”.')
    if (destination.trim().length < 2) return setError('Where are you going?')
    if (!start) return setError('Pick the first day.')
    const last = end || start
    if (last < start) return setError('The last day can’t be before the first day.')
    setBusy(true)
    setError('')
    const { data, error } = await supabase.rpc('create_tour', {
      p_title: title.trim(),
      p_destination: destination.trim(),
      p_start: start,
      p_end: last,
      p_meet_label: meet?.label ?? null,
      p_meet_lat: meet?.point.lat ?? null,
      p_meet_lng: meet?.point.lng ?? null,
      p_meet_at: meetAt ? new Date(meetAt).toISOString() : null,
    })
    setBusy(false)
    if (error) return setError(errorText(error))
    navigate(`/tours/${data}`, { replace: true })
  }

  return (
    <div className="mx-auto max-w-[620px] pb-8">
      <PageHeader title="Plan a tour" subtitle="Then send the invite link to your friends" />
      <form onSubmit={submit} className="px-4 md:px-6">
        <Card className="space-y-4 p-4">
          <Field label="Name">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
              placeholder="Sajek weekend"
              className={inputClass}
            />
          </Field>
          <Field label="Where to">
            <input
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              maxLength={80}
              placeholder="Sajek Valley"
              className={inputClass}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="First day">
              <input
                type="date"
                min={today}
                value={start}
                onChange={(e) => setStart(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Last day">
              <input
                type="date"
                min={start || today}
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
          <Field label="Meeting point (optional)">
            <PlaceSearch value={meet} onChange={setMeet} placeholder="e.g. Kuril bus stop" />
          </Field>
          <Field label="Meeting time (optional)">
            <input
              type="datetime-local"
              value={meetAt}
              onChange={(e) => setMeetAt(e.target.value)}
              className={inputClass}
            />
          </Field>
          {error && <Notice>{error}</Notice>}
          <Button type="submit" busy={busy} className="w-full">
            Create tour
          </Button>
          <p className="text-center text-xs leading-5 text-ink-500">
            When the tour is over and most of you confirm it happened, everyone who joined before it
            started earns 2 credits (3 or more people).
          </p>
        </Card>
      </form>
    </div>
  )
}
