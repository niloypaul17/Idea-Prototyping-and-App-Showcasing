import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Bike, Bus, Car, Footprints, Search, X } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { useSession } from '../hooks/useSession'
import { currentPosition, placeName, searchPlace, DEFAULT_CENTER } from '../lib/geo'
import { clock } from '../lib/format'
import { MapView } from '../components/MapView'
import { PostCard } from '../components/PostCard'
import {
  Button,
  LoadFailed,
  Card,
  EmptyState,
  Field,
  Notice,
  PageHeader,
  Spinner,
  inputClass,
} from '../components/ui'
import { MyRelays } from '../components/MyRelays'
import { RouteTwins } from '../components/RouteTwins'
import { WayStats } from '../components/WayStats'
import type { LatLng, Post, Trip } from '../types'
import { t as tr } from '../lib/i18n'

const MODES = [
  { key: 'walk', label: 'Walk', icon: Footprints },
  { key: 'rickshaw', label: 'Rickshaw', icon: Bike },
  { key: 'bus', label: 'Bus', icon: Bus },
  { key: 'car', label: 'Car/CNG', icon: Car },
] as const

const LEAVES = [0, 15, 30, 60]

// "My way": tell the app where you are going, and it lists open requests along that route,
// so you can help without a detour. The trip itself stays private. "Your week" (below on phones, beside
// the trip on computers) shows how far you went by each way of travelling (WayStats).
export default function MyWay() {
  const { session } = useSession()
  const [trip, setTrip] = useState<Trip | null>(null)
  const [along, setAlong] = useState<{ post: Post; eta: number }[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadAlong = useCallback(async (t: Trip) => {
    const { data, error } = await supabase.rpc('posts_on_my_way', { p_trip: t.id })
    if (error) return setError(errorText(error))
    const rows = (data ?? []) as { post_id: string; eta_min: number }[]
    if (!rows.length) return setAlong([])
    const { data: posts } = await supabase
      .from('posts')
      .select('*')
      .in(
        'id',
        rows.map((r) => r.post_id),
      )
    const byId = Object.fromEntries((posts ?? []).map((p) => [p.id, p]))
    setAlong(
      rows.filter((r) => byId[r.post_id]).map((r) => ({ post: byId[r.post_id], eta: r.eta_min })),
    )
  }, [])

  const load = useCallback(async () => {
    setError('')
    const { data, error } = await supabase
      .from('trips')
      .select('*')
      .eq('active', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (error) return setError(errorText(error)) // the form for a new trip would end the one that did not load
    setTrip(data ?? null)
    setLoading(false)
    if (data) await loadAlong(data)
  }, [loadAlong])

  useEffect(() => {
    void load()
  }, [load])

  async function endTrip() {
    if (!trip) return
    await supabase.from('trips').update({ active: false }).eq('id', trip.id)
    setTrip(null)
    setAlong(null)
  }

  return (
    <div className="page-wide pb-8 md:pt-4">
      <PageHeader
        title={tr('My way')}
        subtitle={
          trip
            ? tr('To {v1} · leaves {v2}', { v1: trip.to_label || 'your stop', v2: clock(trip.leaves_at) })
            : tr('Help on the trip you are already making')
        }
        action={
          trip && (
            <Button kind="quiet" className="h-11 px-4 text-sm" onClick={endTrip}>
              <X size={16} strokeWidth={1.5} />
              {tr('End')}
            </Button>
          )
        }
      />
      {error && (
        <div className="px-4 pb-4 md:px-6">
          <LoadFailed error={error} again={load} />
        </div>
      )}
      <MyRelays />
      <div className="space-y-4 px-4 md:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(340px,440px)] lg:items-start lg:gap-6 lg:space-y-0">
        {loading ? (
          !error && <Spinner shape="profile" rows={1} />
        ) : trip ? (
          <div className="rise-in space-y-4">
            <div>
              <MapView
                center={{
                  lat: (trip.from_lat + trip.to_lat) / 2,
                  lng: (trip.from_lng + trip.to_lng) / 2,
                }}
                zoom={15}
                route={{
                  from: { lat: trip.from_lat, lng: trip.from_lng },
                  to: { lat: trip.to_lat, lng: trip.to_lng },
                }}
                posts={along?.map((a) => a.post) ?? []}
                className="h-[34dvh] min-h-52 md:h-[40dvh] md:rounded-2xl"
              />
            </div>
            <section>
              <RouteTwins trip={trip} onTripChange={load} />
            </section>
            <section className="space-y-2">
              <p className="text-sm font-medium text-ink-700">
                {tr('Requests within 600 m of your route')}
              </p>
              {along === null ? (
                !error && <Spinner label={tr('Checking your route')} />
              ) : along.length === 0 ? (
                <EmptyState title={tr('Nothing on your way yet')}>
                  {tr('New requests along this route will show up here.')}
                </EmptyState>
              ) : (
                along.map(({ post, eta }) => (
                  <PostCard key={post.id} post={post} onTheWay={{ eta }} />
                ))
              )}
            </section>
          </div>
        ) : (
          <NewTrip userId={session?.user.id} onSaved={load} />
        )}
        <WayStats key={trip?.id ?? 'none'} />
      </div>
    </div>
  )
}

function NewTrip({ userId, onSaved }: { userId?: string; onSaved: () => void }) {
  const [from, setFrom] = useState<{ label: string; point: LatLng } | null>(null)
  const [to, setTo] = useState<{ label: string; point: LatLng } | null>(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<{ label: string; point: LatLng }[]>([])
  const [mode, setMode] = useState<Trip['mode']>('walk')
  const [leaves, setLeaves] = useState(0)
  const [daily, setDaily] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    currentPosition()
      .then(async (point) => setFrom({ point, label: (await placeName(point)) || 'Here' }))
      .catch(() => setFrom({ point: DEFAULT_CENTER, label: 'AIUB' }))
  }, [])

  async function search(e: FormEvent) {
    e.preventDefault()
    setError('')
    try {
      const r = await searchPlace(query)
      setResults(r)
      if (!r.length) setError(tr('No place found. Tap the map instead.'))
    } catch {
      setError(tr('Search is unavailable. Tap the map instead.'))
    }
  }

  async function save() {
    if (!from || !to || !userId) return
    setBusy(true)
    await supabase.from('trips').update({ active: false }).eq('user_id', userId).eq('active', true)
    const { error } = await supabase.from('trips').insert({
      from_label: from.label,
      from_lat: from.point.lat,
      from_lng: from.point.lng,
      to_label: to.label,
      to_lat: to.point.lat,
      to_lng: to.point.lng,
      mode,
      leaves_at: new Date(Date.now() + leaves * 60_000).toISOString(),
      repeat_daily: daily,
    })
    setBusy(false)
    if (error) setError(errorText(error))
    else onSaved()
  }

  return (
    <div className="rise-in space-y-4">
      <Card className="space-y-4 p-4">
        <p className="text-sm text-ink-700">
          {tr('From')} <span className="font-medium text-ink-950">{from?.label ?? tr('finding you…')}</span>
        </p>
        <form onSubmit={search} className="flex gap-2">
          <input
            className={inputClass}
            placeholder={tr('Where are you going? e.g. Banani 11')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={tr('Destination')}
          />
          <Button kind="secondary" type="submit" className="w-12 shrink-0 px-0" aria-label={tr('Search')}>
            <Search size={18} strokeWidth={1.5} />
          </Button>
        </form>
        {results.length > 0 && (
          <ul className="hairline divide-y divide-ink-900/8 overflow-hidden rounded-xl">
            {results.map((r) => (
              <li key={`${r.point.lat},${r.point.lng}`}>
                <button
                  className="w-full px-4 py-4 text-left text-sm text-ink-900 hover:bg-ink-100"
                  onClick={() => {
                    setTo(r)
                    setResults([])
                  }}
                >
                  {tr(r.label)}
                </button>
              </li>
            ))}
          </ul>
        )}
        {from && (
          <div className="overflow-hidden rounded-2xl">
            <MapView
              center={to?.point ?? from.point}
              zoom={14}
              me={from.point}
              pin={to?.point}
              route={to ? { from: from.point, to: to.point } : null}
              onPick={async (point) =>
                setTo({ point, label: (await placeName(point)) || 'Pinned spot' })
              }
              className="h-52 lg:h-[320px]"
            />
          </div>
        )}
        {to && (
          <p className="text-sm text-ink-700">
            {tr('To')} <span className="font-medium text-ink-950">{tr(to.label)}</span>
          </p>
        )}

        <Field label={tr('How')}>
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-ink-100 p-1">
            {MODES.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => setMode(key)}
                className={`flex h-14 flex-col items-center justify-center gap-1 rounded-lg text-xs font-medium ${mode === key ? 'bg-surface text-ink-950 shadow-sm' : 'text-ink-500'}`}
              >
                <Icon size={18} strokeWidth={1.5} />
                {tr(label)}
              </button>
            ))}
          </div>
        </Field>
        <Field label={tr('Leaving')}>
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-ink-100 p-1">
            {LEAVES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setLeaves(m)}
                className={`h-11 rounded-lg text-sm font-medium ${leaves === m ? 'bg-surface text-ink-950 shadow-sm' : 'text-ink-500'}`}
              >
                {m === 0 ? tr('Now') : tr('{m} min', { m })}
              </button>
            ))}
          </div>
        </Field>
        <label className="flex items-center justify-between gap-2 text-sm text-ink-700">
          <span>
            {tr('I take this route every day')}
            <span className="block text-xs text-ink-500">
              {tr('Saved as a regular route for Route Twins')}
            </span>
          </span>
          <input
            type="checkbox"
            className="size-5 accent-[var(--color-accent-strong)]"
            checked={daily}
            onChange={(e) => setDaily(e.target.checked)}
          />
        </label>
        {error && <Notice tone="caution">{error}</Notice>}
        <Button className="w-full" disabled={!to || !from} busy={busy} onClick={save}>
          {tr('Show requests on my way')}
        </Button>
      </Card>
      <p className="px-1 text-xs leading-5 text-ink-500">
        {tr('Your route is private. Others only see that someone will pass, and when.')}
      </p>
    </div>
  )
}
