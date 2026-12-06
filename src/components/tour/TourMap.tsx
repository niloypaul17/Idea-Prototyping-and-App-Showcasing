// Map tab: the destination (picked from the Bangladesh places list), the route's checkpoints in
// order, and "We're here" check-ins. "Share where we went" draws a picture of the route on this
// phone (no map service needed) and shares it, or saves it.
// The admin and moderators choose the destination and checkpoints; everyone can check in.
import { useEffect, useMemo, useState } from 'react'
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet'
import L from 'leaflet'
import { Flag, LocateFixed, MapPin, Share2, Trash2 } from 'lucide-react'
import { supabase, errorText } from '../../lib/supabase'
import { usePlaces, type BdPlace } from '../../lib/places'
import { datesLabel } from '../../lib/tours'
import { Button, Card, Notice, inputClass } from '../ui'
import type { Tour } from '../../types'

type Checkpoint = { id: string; name: string; lat: number; lng: number; position: number }
type Checkin = { id: string; user_id: string; checkpoint_id: string | null; lat: number; lng: number; created_at: string }

const BANGLADESH: [number, number] = [23.7, 90.35]

const dot = (bg: string, size = 18) =>
  L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<span style="display:block;width:${size}px;height:${size}px;border-radius:999px;background:${bg};border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.3)"></span>`,
  })

function FitTo({ points }: { points: [number, number][] }) {
  const map = useMap()
  const key = points.map((p) => p.join(',')).join(';')
  useEffect(() => {
    if (points.length === 1) map.setView(points[0], 11)
    else if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 12 })
    const t = window.setTimeout(() => map.invalidateSize(), 200)
    return () => window.clearTimeout(t)
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

function PlaceSelect({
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
        <optgroup key={division} label={`${division} division`}>
          {list.map((p) => (
            <option key={p.name} value={p.name}>
              {p.name}
              {p.kind === 'spot' ? ' (place to visit)' : ''}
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
    if (!navigator.geolocation) return setError('This phone cannot share its location.')
    setBusy(true)
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        void run(
          () => supabase.rpc('tour_checkin', { p_tour: tour.id, p_lat: pos.coords.latitude, p_lng: pos.coords.longitude }),
          'Checked in. Your group can see it on the map.',
        ),
      () => {
        setBusy(false)
        setError('Location is off. Allow it for this site to check in.')
      },
      { enableHighAccuracy: true, timeout: 12000 },
    )
  }

  const dest: [number, number] | null =
    tour.dest_lat != null && tour.dest_lng != null ? [tour.dest_lat, tour.dest_lng] : null
  const route = points.map((p) => [p.lat, p.lng] as [number, number])
  const all = [...(dest ? [dest] : []), ...route, ...checkins.slice(0, 20).map((c) => [c.lat, c.lng] as [number, number])]
  const reached = new Set(checkins.map((c) => c.checkpoint_id).filter(Boolean))

  return (
    <div className="space-y-3">
      <Card className="overflow-hidden p-0">
        <MapContainer center={dest ?? BANGLADESH} zoom={dest ? 10 : 6} className="h-[300px] w-full md:h-[380px]" zoomControl={false}>
          <TileLayer
            url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
            subdomains="abcd"
            maxZoom={18}
          />
          <FitTo points={all.length ? all : [BANGLADESH]} />
          {dest && (
            <Marker position={dest} icon={dot('#0f7a4d', 22)}>
              <Tooltip direction="top" offset={[0, -10]}>{tour.destination}</Tooltip>
            </Marker>
          )}
          {route.length > 1 && <Polyline positions={route} pathOptions={{ color: '#0f7a4d', weight: 3, dashArray: '6 6' }} />}
          {points.map((p, i) => (
            <Marker key={p.id} position={[p.lat, p.lng]} icon={dot(reached.has(p.id) ? '#0f7a4d' : '#262521', 16)}>
              <Tooltip direction="top" offset={[0, -8]}>
                {i + 1}. {p.name}
              </Tooltip>
            </Marker>
          ))}
          {checkins.slice(0, 20).map((c) => (
            <CircleMarker key={c.id} center={[c.lat, c.lng]} radius={6} pathOptions={{ color: '#c2410c', weight: 2, fillOpacity: 0.5 }}>
              <Tooltip>{names[c.user_id] ?? 'Someone'} was here</Tooltip>
            </CircleMarker>
          ))}
        </MapContainer>
      </Card>

      {error && <Notice>{error}</Notice>}
      {info && <Notice tone="info">{info}</Notice>}

      <div className="grid grid-cols-2 gap-2">
        <Button kind="quiet" className="h-11! text-sm!" onClick={checkIn} disabled={busy || tour.status !== 'planning'}>
          <LocateFixed size={16} strokeWidth={1.9} /> We're here
        </Button>
        <Button kind="quiet" className="h-11! text-sm!" onClick={() => void shareRoute(tour, points, reached, setError)} disabled={!points.length && !dest}>
          <Share2 size={16} strokeWidth={1.9} /> Where we went
        </Button>
      </div>

      {canEdit && tour.status === 'planning' && (
        <Card className="space-y-3 p-4">
          <div>
            <p className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink-950">
              <Flag size={15} strokeWidth={1.9} aria-hidden /> Destination
            </p>
            <PlaceSelect
              places={places}
              value={places.some((p) => p.name === tour.destination) ? tour.destination : ''}
              label={tour.destination ? `Now: ${tour.destination}. Change…` : 'Pick the destination'}
              onPick={(p) =>
                void run(() => supabase.rpc('set_tour_destination', { p_tour: tour.id, p_name: p.name, p_lat: p.lat, p_lng: p.lng })).then(onChanged)
              }
            />
          </div>
          <div>
            <p className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink-950">
              <MapPin size={15} strokeWidth={1.9} aria-hidden /> Add a checkpoint
            </p>
            <PlaceSelect
              places={places}
              value=""
              label="Pick a stop on the way"
              onPick={(p) => void run(() => supabase.rpc('add_tour_checkpoint', { p_tour: tour.id, p_name: p.name, p_lat: p.lat, p_lng: p.lng }))}
            />
          </div>
        </Card>
      )}

      {points.length > 0 && (
        <Card className="divide-y divide-ink-100/80 overflow-hidden">
          {points.map((p, i) => (
            <div key={p.id} className="flex items-center gap-3 px-4 py-2.5">
              <span className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${reached.has(p.id) ? 'bg-accent text-white' : 'bg-ink-100 text-ink-700'}`}>
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm text-ink-900">{p.name}</span>
              {reached.has(p.id) && <span className="text-xs font-medium text-accent-strong">Reached</span>}
              {canEdit && (
                <button
                  type="button"
                  aria-label={`Remove ${p.name}`}
                  className="grid size-8 place-items-center rounded-full text-ink-500 hover:text-urgent"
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
        <p className="px-1 text-xs text-ink-500">Your check-ins are seen only by people in this tour.</p>
      )}
    </div>
  )
}

/** Draw the route as a picture (1080 x 1350) and share or save it. */
async function shareRoute(tour: Tour, points: Checkpoint[], reached: Set<string | null>, setError: (s: string) => void) {
  const stops = [...points]
  if (!stops.length && tour.dest_lat != null && tour.dest_lng != null)
    stops.push({ id: 'dest', name: tour.destination, lat: tour.dest_lat, lng: tour.dest_lng, position: 0 })
  const W = 1080
  const H = 1350
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim() || '#0f7a4d'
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
  g.fillText(`${stops.length} ${stops.length === 1 ? 'stop' : 'stops'} · made with Haatmilao`, 80, H - 90)

  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'))
  if (!blob) return setError('Could not make the picture.')
  const file = new File([blob], 'where-we-went.png', { type: 'image/png' })
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: tour.title, text: `Where we went: ${tour.title}` })
      return
    }
  } catch {
    return // the person closed the share sheet
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'where-we-went.png'
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(a.href), 30_000)
}
