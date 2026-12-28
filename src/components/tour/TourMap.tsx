// Map tab: the destination (from the Bangladesh places list or a spot on the map), the route's checkpoints in
// order, and "We're here" check-ins. Tours get the 3D map with recorded trips (TripMap.tsx) and "Where we went", a
// picture of the stops drawn on this phone. Parties and other events keep this simple map, with no tracking.
// The admin and moderators choose the destination and checkpoints; everyone can check in.
import { ErrorBoundary } from '../ErrorBoundary'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet'
import L from 'leaflet'
import { Flag, LocateFixed, MapPin, Share2, Trash2 } from 'lucide-react'
import { supabase, errorText } from '../../lib/supabase'
import { usePlaces, type BdPlace } from '../../lib/places'
import { datesLabel } from '../../lib/tours'
import { Button, Card, Notice, Spinner, inputClass } from '../ui'
import type { Tour } from '../../types'
import { DestinationPicker } from './DestinationPicker'
import { t as tr } from '../../lib/i18n'
import { sharePicture } from '../../lib/sharePicture'

const TripMap = lazy(() => import('./TripMap')) // the 3D map library is big: only tours load it

type Checkpoint = { id: string; name: string; lat: number; lng: number; position: number }
type Checkin = { id: string; user_id: string; checkpoint_id: string | null; lat: number; lng: number; created_at: string }

const BANGLADESH: [number, number] = [23.7, 90.35]

// Free OpenStreetMap tiles (no key). index.css (.tour-map) softens their colours for a calmer look;
// dark mode tints them too.
const TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
const CREDIT = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'

// A numbered stop on the route: green once someone checked in there
const stopPin = (n: number, reached: boolean) =>
  L.divIcon({
    className: '',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<span class="map-stop${reached ? ' is-reached' : ''}">${n}</span>`,
  })

// The destination: a pin with a flag, its point at the exact spot
export const DEST_HTML = '<span class="map-dest"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.3 2A6 6 0 0 0 20 3v11a6 6 0 0 1-4.7 1.9C13 16 11 14 8 14a6 6 0 0 0-4 1.5"/></svg></span>'
const destPin = L.divIcon({
  className: '',
  iconSize: [34, 42],
  iconAnchor: [17, 40],
  html: DEST_HTML,
})

// Straight-line distance in km between two points (haversine), for the route card
function km(a: [number, number], b: [number, number]) {
  const r = (d: number) => (d * Math.PI) / 180
  const h =
    Math.sin(r(b[0] - a[0]) / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(r(b[1] - a[1]) / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(h))
}

function FitTo({ points }: { points: [number, number][] }) {
  const map = useMap()
  const key = points.map((p) => p.join(',')).join(';')
  useEffect(() => {
    const fit = () => {
      if (points.length === 1) map.setView(points[0], 11)
      else if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 12 })
    }
    fit()
    // the panel may still be opening: measure the map again, then fit once more
    const t = window.setTimeout(() => {
      map.invalidateSize()
      fit()
    }, 350)
    return () => window.clearTimeout(t)
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

export function PlaceSelect({
  places,
  value,
  onPick,
  label,
}: {
  places: BdPlace[]
  value: string
  onPick: (p: BdPlace) => void
  label: string
}) {
  // grouped by division, the way people think of the country
  const groups = useMemo(() => {
    const g = new Map<string, BdPlace[]>()
    for (const p of places) g.set(p.division, [...(g.get(p.division) ?? []), p])
    return [...g].sort(([a], [b]) => a.localeCompare(b))
  }, [places])
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => {
        const p = places.find((x) => x.name === e.target.value)
        if (p) onPick(p)
      }}
      className={inputClass}
    >
      <option value="">{label}</option>
      {groups.map(([division, list]) => (
        <optgroup key={division} label={tr('{division} division', { division })}>
          {list.map((p) => (
            <option key={p.name} value={p.name}>
              {p.name}
              {p.kind === 'spot' ? tr(' (place to visit)') : ''}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  )
}

export function TourMap({
  tour,
  me,
  canEdit,
  names,
  onChanged,
}: {
  tour: Tour
  me: string
  canEdit: boolean
  names: Record<string, string>
  onChanged: () => void
}) {
  const places = usePlaces()
  const [points, setPoints] = useState<Checkpoint[]>([])
  const [checkins, setCheckins] = useState<Checkin[]>([])
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)

  async function load() {
    const [c, k] = await Promise.all([
      supabase.from('tour_checkpoints').select('id, name, lat, lng, position').eq('tour_id', tour.id).order('position'),
      supabase
        .from('tour_checkins')
        .select('id, user_id, checkpoint_id, lat, lng, created_at')
        .eq('tour_id', tour.id)
        .order('created_at', { ascending: false })
        .limit(100),
    ])
    setPoints((c.data ?? []) as Checkpoint[])
    setCheckins((k.data ?? []) as Checkin[])
  }
  useEffect(() => {
    void load()
  }, [tour.id]) // eslint-disable-line react-hooks/exhaustive-deps

  async function run(fn: () => PromiseLike<{ error: unknown }>, done?: string) {
    setError('')
    setInfo('')
    setBusy(true)
    const { error } = await fn()
    setBusy(false)
    if (error) return setError(errorText(error as Parameters<typeof errorText>[0]))
    if (done) setInfo(done)
    await load()
  }

  function checkIn() {
    if (!navigator.geolocation) return setError(tr('This phone cannot share its location.'))
    setBusy(true)
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        void run(
          () => supabase.rpc('tour_checkin', { p_tour: tour.id, p_lat: pos.coords.latitude, p_lng: pos.coords.longitude }),
          'Checked in. Your group can see it on the map.',
        ),
      () => {
        setBusy(false)
        setError(tr('Location is off. Allow it for this site to check in.'))
      },
      { enableHighAccuracy: true, timeout: 12000 },
    )
  }

  const dest: [number, number] | null =
    tour.dest_lat != null && tour.dest_lng != null ? [tour.dest_lat, tour.dest_lng] : null
  const stops = points.map((p) => [p.lat, p.lng] as [number, number])
  // the line runs through the stops in order and ends at the destination
  const route = dest ? [...stops, dest] : stops
  const length = route.slice(1).reduce((sum, pt, i) => sum + km(route[i], pt), 0)
  const all = [...route, ...checkins.slice(0, 20).map((c) => [c.lat, c.lng] as [number, number])]
  const reached = useMemo(() => new Set(checkins.map((c) => c.checkpoint_id).filter(Boolean)), [checkins])
  const isTour = tour.event_type === 'tour'
  const destSpot = useMemo(
    () => (tour.dest_lat != null && tour.dest_lng != null ? { name: tour.destination ?? '', lat: tour.dest_lat, lng: tour.dest_lng } : null),
    [tour.destination, tour.dest_lat, tour.dest_lng],
  )
  const here = useMemo(() => checkins.slice(0, 20).map((c) => ({ lat: c.lat, lng: c.lng, name: tr('{name} was here', { name: names[c.user_id] ?? tr('Someone') }) })), [checkins, names])

  const glance = (
    <div className="flex items-center gap-3 border-t border-ink-900/8 px-4 py-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent/12 text-accent-strong">
        <Flag size={17} strokeWidth={1.9} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold text-ink-950">{tour.destination || tr('No place yet')}</p>
        <p className="truncate text-xs text-ink-500">
          {datesLabel(tour)}
          {points.length > 0 && ` · ${points.length === 1 ? tr('1 stop') : tr('{n} stops', { n: points.length })}`}
          {length >= 1 && tr(' · about {v1} km', { v1: Math.round(length) })}
        </p>
      </div>
    </div>
  )

  return (
    <div className="space-y-3">
      {isTour ? (
        // tours: a 3D map that can record a trip
        <Suspense fallback={<Spinner shape="card" rows={1} />}>
          <ErrorBoundary part="map"><TripMap tour={tour} me={me} names={names} dest={destSpot} stops={points} here={here} reached={reached}>
            {glance}
          </TripMap></ErrorBoundary>
        </Suspense>
      ) : (
        <Card className="overflow-hidden p-0">
          <MapContainer center={dest ?? BANGLADESH} zoom={dest ? 10 : 6} className="tour-map h-[300px] w-full md:h-[420px]" zoomControl={false}>
            <TileLayer url={TILES} attribution={CREDIT} maxZoom={19} />
            <FitTo points={all.length ? all : [BANGLADESH]} />
            {route.length > 1 && (
              <>
                {/* a soft white band under the dashes, so the trail reads on any map colour */}
                <Polyline positions={route} pathOptions={{ color: '#ffffff', weight: 7, opacity: 0.85 }} />
                <Polyline positions={route} pathOptions={{ color: '#0b6b66', weight: 3, dashArray: '2 8', lineCap: 'round' }} />
              </>
            )}
            {dest && (
              <Marker position={dest} icon={destPin}>
                <Tooltip direction="top" offset={[0, -38]}>{tour.destination}</Tooltip>
              </Marker>
            )}
            {points.map((p, i) => (
              <Marker key={p.id} position={[p.lat, p.lng]} icon={stopPin(i + 1, reached.has(p.id))}>
                <Tooltip direction="top" offset={[0, -14]}>{p.name}</Tooltip>
              </Marker>
            ))}
            {checkins.slice(0, 20).map((c) => (
              <CircleMarker key={c.id} center={[c.lat, c.lng]} radius={6} pathOptions={{ color: '#0b6b66', weight: 2, fillOpacity: 0.5 }}>
                <Tooltip>{tr('{name} was here', { name: names[c.user_id] ?? tr('Someone') })}</Tooltip>
              </CircleMarker>
            ))}
          </MapContainer>
          {glance}
        </Card>
      )}

      {error && <Notice>{error}</Notice>}
      {info && <Notice tone="info">{info}</Notice>}

      <div className="grid grid-cols-2 gap-2">
        <Button kind="quiet" className="h-11! text-sm!" onClick={checkIn} disabled={busy || tour.status !== 'planning'}>
          <LocateFixed size={16} strokeWidth={1.9} /> {tr('We\'re here')}
        </Button>
        {isTour && (
          <Button kind="quiet" className="h-11! text-sm!" onClick={() => void shareRoute(tour, points, reached, setError)} disabled={!points.length && !dest}>
            <Share2 size={16} strokeWidth={1.9} /> {tr('Where we went')}
          </Button>
        )}
      </div>

      {canEdit && tour.status === 'planning' && (
        <Card className="space-y-3 p-4">
          <div>
            <p className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink-950">
              <Flag size={15} strokeWidth={1.9} aria-hidden /> {tr('Place')}
            </p>
            <DestinationPicker
              value={
                tour.dest_lat != null && tour.dest_lng != null
                  ? { name: tour.destination ?? '', lat: tour.dest_lat, lng: tour.dest_lng }
                  : null
              }
              confirmLabel={tr('Use this place')}
              onChange={(d) =>
                void run(() => supabase.rpc('set_tour_destination', { p_tour: tour.id, p_name: d.name, p_lat: d.lat, p_lng: d.lng })).then(onChanged)
              }
            />
          </div>
          <div>
            <p className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink-950">
              <MapPin size={15} strokeWidth={1.9} aria-hidden /> {tr('Add a checkpoint')}
            </p>
            <PlaceSelect
              places={places}
              value=""
              label={tr('Pick a stop on the way')}
              onPick={(p) => void run(() => supabase.rpc('add_tour_checkpoint', { p_tour: tour.id, p_name: p.name, p_lat: p.lat, p_lng: p.lng }))}
            />
          </div>
        </Card>
      )}

      {points.length > 0 && (
        <Card className="divide-y divide-ink-100/80 overflow-hidden">
          {points.map((p, i) => (
            <div key={p.id} className="flex items-center gap-3 px-4 py-2.5">
              <span className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${reached.has(p.id) ? 'bg-accent text-on-accent' : 'bg-ink-100 text-ink-700'}`}>
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm text-ink-900">{p.name}</span>
              {reached.has(p.id) && <span className="text-xs font-medium text-accent-strong">{tr('Reached')}</span>}
              {canEdit && (
                <button
                  type="button"
                  aria-label={tr('Remove {name}', { name: p.name })}
                  className="grid size-11 place-items-center rounded-full text-ink-500 hover:text-urgent"
                  onClick={() => void run(() => supabase.rpc('remove_tour_checkpoint', { p_id: p.id }))}
                >
                  <Trash2 size={15} strokeWidth={1.7} />
                </button>
              )}
            </div>
          ))}
        </Card>
      )}
      {checkins.some((c) => c.user_id === me) && (
        <p className="px-1 text-xs text-ink-500">{tr('Your check-ins are seen only by people in this event.')}</p>
      )}
    </div>
  )
}

/** Draw the route as a picture (1080 x 1350) and share or save it. */
async function shareRoute(tour: Tour, points: Checkpoint[], reached: Set<string | null>, setError: (s: string) => void) {
  const stops = [...points]
  if (!stops.length && tour.dest_lat != null && tour.dest_lng != null)
    stops.push({ id: 'dest', name: tour.destination ?? '', lat: tour.dest_lat, lng: tour.dest_lng, position: 0 })
  const W = 1080
  const H = 1350
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--color-accent-strong').trim() || '#2f4a12'
  g.fillStyle = '#f4f1ea'
  g.fillRect(0, 0, W, H)
  g.fillStyle = '#1d1c19'
  g.font = '600 64px system-ui, sans-serif'
  g.fillText(tour.title.slice(0, 26), 80, 150)
  g.font = '400 36px system-ui, sans-serif'
  g.fillStyle = '#5c5a53'
  g.fillText(`${tour.destination} · ${datesLabel(tour)}`, 80, 210)

  // fit the stops into the box below the title
  const box = { x: 120, y: 300, w: W - 240, h: 820 }
  const lats = stops.map((s) => s.lat)
  const lngs = stops.map((s) => s.lng)
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)]
  const span = Math.max(maxLat - minLat, maxLng - minLng, 0.05)
  const xy = (s: Checkpoint): [number, number] => [
    box.x + box.w / 2 + ((s.lng - (minLng + maxLng) / 2) / span) * box.w * 0.9,
    box.y + box.h / 2 - ((s.lat - (minLat + maxLat) / 2) / span) * box.h * 0.9,
  ]
  g.strokeStyle = accent
  g.lineWidth = 8
  g.setLineDash([18, 16])
  g.beginPath()
  stops.forEach((s, i) => (i ? g.lineTo(...xy(s)) : g.moveTo(...xy(s))))
  g.stroke()
  g.setLineDash([])
  stops.forEach((s, i) => {
    const [x, y] = xy(s)
    g.beginPath()
    g.arc(x, y, 20, 0, Math.PI * 2)
    g.fillStyle = reached.has(s.id) || s.id === 'dest' ? accent : '#1d1c19'
    g.fill()
    g.lineWidth = 6
    g.strokeStyle = '#fff'
    g.stroke()
    g.fillStyle = '#1d1c19'
    g.font = '500 32px system-ui, sans-serif'
    g.textAlign = x > W * 0.6 ? 'right' : 'left'
    g.fillText(`${i + 1}. ${s.name}`, x + (x > W * 0.6 ? -34 : 34), y + 11)
    g.textAlign = 'left'
  })
  g.fillStyle = '#5c5a53'
  g.font = '500 32px system-ui, sans-serif'
  g.fillText(`${stops.length === 1 ? tr('1 stop') : tr('{n} stops', { n: stops.length })} · ${tr('made with Haatmilao')}`, 80, H - 90)

  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'))
  if (!blob) return setError(tr('Could not make the picture.'))
  await sharePicture(blob, 'where-we-went.png', tour.title, `Where we went: ${tour.title}`)
}
