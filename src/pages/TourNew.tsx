// Plan a new tour: name, where (from the places list or a spot on the map), dates, and (optional)
// where and when everyone meets.
// The database makes me the owner and gives the tour an invite code (create_tour).
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { supabase, errorText } from '../lib/supabase'
import { dhakaToday } from '../lib/tours'
import { PlaceSearch, type Place } from '../components/PlaceSearch'
import { DestinationPicker, type Destination } from '../components/tour/DestinationPicker'
import { Button, Card, Field, Notice, PageHeader, inputClass } from '../components/ui'

export default function TourNew() {
  const today = dhakaToday()
  const [title, setTitle] = useState('')
  const [destination, setDestination] = useState<Destination | null>(null)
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
    if (!destination) return setError('Where are you going? Pick a place or a spot on the map.')
    if (!start) return setError('Pick the first day.')
    const last = end || start
    if (last < start) return setError('The last day can’t be before the first day.')
    setBusy(true)
    setError('')
    const { data, error } = await supabase.rpc('create_tour', {
      p_title: title.trim(),
      p_destination: destination.name,
      p_start: start,
      p_end: last,
      p_meet_label: meet?.label ?? null,
      p_meet_lat: meet?.point.lat ?? null,
      p_meet_lng: meet?.point.lng ?? null,
      p_meet_at: meetAt ? new Date(meetAt).toISOString() : null,
    })
    if (error) {
      setBusy(false)
      return setError(errorText(error))
    }
    // the spot on the tour map
    await supabase.rpc('set_tour_destination', {
      p_tour: data,
      p_name: destination.name,
      p_lat: destination.lat,
      p_lng: destination.lng,
    })
    setBusy(false)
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
          {/* not a <label>: a tap on the map must not open the list */}
          <div role="group" aria-labelledby="where-to">
            <span id="where-to" className="mb-1.5 block text-[13px] font-medium text-ink-700">
              Where to
            </span>
            <DestinationPicker value={destination} onChange={setDestination} />
          </div>
          {/* stacked on phones: two date boxes side by side don't fit at 375 px */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
            After the tour, if most of you confirm it (3+ people), everyone who joined in time earns 2 Shabash points.
          </p>
        </Card>
      </form>
    </div>
  )
}
