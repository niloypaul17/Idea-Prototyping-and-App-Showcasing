// "Your week" on My way, like a sports tracker: how far you went in the last 7 days by walking,
// rickshaw or cycle, bus and car, a bar for each day, the CO2 saved next to doing it all by car,
// and your latest trips. Numbers count up and bars grow when the card opens (not with reduced motion).
// Distances are straight lines between the start and end you saved, so they say "about".
import { useEffect, useState } from 'react'
import { Bike, Bus, Car, Footprints, Leaf } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { summarize, tripKm, MODE_GROUP, type ModeGroup } from '../lib/tripStats'
import { Card } from './ui'
import type { Trip } from '../types'
import { locale, t as tr } from '../lib/i18n'

const GROUPS: { id: ModeGroup; label: string; icon: typeof Bus }[] = [
  { id: 'walk', label: 'Walked', icon: Footprints },
  { id: 'ride', label: 'Rickshaw or cycle', icon: Bike },
  { id: 'bus', label: 'Bus', icon: Bus },
  { id: 'car', label: 'Car or CNG', icon: Car },
]
const ICON: Record<ModeGroup, typeof Bus> = { walk: Footprints, ride: Bike, bus: Bus, car: Car }

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// a number that runs up from 0 to its value in about 0.9 s
function useCountUp(value: number) {
  const [shown, setShown] = useState(still() ? value : 0)
  useEffect(() => {
    if (still()) return setShown(value)
    let frame = 0
    const start = performance.now()
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / 900)
      setShown(value * (1 - (1 - p) ** 3))
      if (p < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value])
  return shown
}

function Km({ value, className = '' }: { value: number; className?: string }) {
  const n = useCountUp(value)
  // the main font with even-width digits (the mono font left a wide gap around the decimal point)
  return <span className={`tabular-nums ${className}`}>{n.toFixed(1)}</span>
}

type Row = Pick<Trip, 'id' | 'mode' | 'leaves_at' | 'from_label' | 'to_label' | 'from_lat' | 'from_lng' | 'to_lat' | 'to_lng'>

export function WayStats() {
  const [trips, setTrips] = useState<Row[] | null>(null)
  const [grown, setGrown] = useState(false)

  useEffect(() => {
    void supabase
      .from('trips') // only my own trips (row rule "Users manage their own trips")
      .select('id, mode, leaves_at, from_label, to_label, from_lat, from_lng, to_lat, to_lng')
      .lte('leaves_at', new Date().toISOString())
      .order('leaves_at', { ascending: false })
      .limit(60)
      .then(({ data }) => {
        setTrips((data ?? []) as Row[])
        requestAnimationFrame(() => requestAnimationFrame(() => setGrown(true))) // bars grow after the first paint
      })
  }, [])

  if (trips === null) return <Card className="p-4"><span className="skeleton block h-4 w-24 rounded-md" /><span className="skeleton mt-4 block h-24 rounded-md" /></Card>
  const s = summarize(trips)
  const top = Math.max(...s.perDay, 0.1)
  const most = Math.max(...Object.values(s.km), 0.1)
  const today = new Date()
  const dayLetter = (i: number) =>
    new Date(today.getTime() - (6 - i) * 86_400_000).toLocaleDateString(locale(), { weekday: 'narrow', timeZone: 'Asia/Dhaka' })

  return (
    <section aria-labelledby="way-week">
      <Card className="p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="way-week" className="text-[15px] font-semibold text-ink-950">
            {tr('Your week')}
          </h2>
          <span className="text-xs text-ink-500">{tr('Last 7 days')}</span>
        </div>

        {s.trips === 0 ? (
          <p className="mt-2 text-sm leading-5 text-ink-500">
            {tr('No trips in the last 7 days. Plan your next trip on this page and it counts here: walking, rickshaw, bus or car.')}
          </p>
        ) : (
          <>
            <p className="mt-2 flex items-baseline gap-1.5 text-ink-950">
              <span className="text-sm text-ink-500">{tr('about')}</span>
              <Km value={s.totalKm} className="text-[34px] font-semibold leading-none tracking-tight" />
              <span className="text-sm text-ink-700">{tr('km')}</span>
            </p>
            <p className="mt-1 text-xs text-ink-500">
              {s.trips} {s.trips === 1 ? tr('trip') : tr('trips')}
              {s.co2SavedKg > 0 && (
                <>
                  {' · '}
                  <Leaf size={12} strokeWidth={2} className="inline align-[-1px] text-accent-strong" aria-hidden /> {tr('about')}{' '}
                  <span className="tabular-nums">{s.co2SavedKg}</span> {tr('kg CO2 saved next to going by car')}
                </>
              )}
            </p>

            {/* km per day */}
            <div className="mt-4 grid h-24 grid-cols-7 items-end gap-1.5" role="img" aria-label={tr('Km per day: {v1}', { v1: s.perDay.join(', ') })}>
              {s.perDay.map((d, i) => (
                <div key={i} className="flex h-full flex-col items-center justify-end gap-1">
                  <div
                    className={`w-full max-w-7 rounded-md transition-[height] duration-700 ease-out motion-reduce:transition-none ${
                      i === 6 ? 'bg-accent ring-1 ring-ink-950/60' : d > 0 ? 'bg-accent/70 ring-1 ring-ink-950/35' : 'bg-ink-900/8'
                    }`}
                    style={{ height: grown ? `${Math.max(d > 0 ? 8 : 4, (d / top) * 100)}%` : '4%', transitionDelay: `${i * 45}ms` }}
                  />
                  <span className={`text-xs ${i === 6 ? 'font-semibold text-ink-950' : 'text-ink-500'}`}>{dayLetter(i)}</span>
                </div>
              ))}
            </div>

            {/* by mode */}
            <ul className="mt-4 space-y-2.5">
              {GROUPS.map(({ id, label, icon: Icon }, i) => (
                <li key={id} className="flex items-center gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent-strong">
                    <Icon size={16} strokeWidth={1.8} aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="text-ink-900">{tr(label)}</span>
                      <span className="text-ink-700">
                        <Km value={s.km[id]} /> {tr('km')}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-900/8">
                      <div
                        className="h-full rounded-full bg-accent ring-1 ring-ink-950/60 transition-[width] duration-700 ease-out motion-reduce:transition-none"
                        style={{ width: grown ? `${(s.km[id] / most) * 100}%` : '0%', transitionDelay: `${150 + i * 70}ms` }}
                      />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}

        {trips.length > 0 && (
          <>
            <h3 className="mt-5 text-sm font-medium text-ink-700">{tr('Latest trips')}</h3>
            <ul className="mt-1.5 divide-y divide-ink-900/8">
              {trips.slice(0, 4).map((t) => {
                const Icon = ICON[MODE_GROUP[t.mode] ?? 'walk']
                return (
                  <li key={t.id} className="flex items-center gap-3 py-2">
                    <Icon size={16} strokeWidth={1.8} className="shrink-0 text-ink-500" aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-sm text-ink-900">
                      {t.from_label || tr('Start')} {tr('to')} {t.to_label || tr('your stop')}
                    </span>
                    <span className="shrink-0 font-mono text-xs tabular-nums text-ink-500">{tripKm(t)} {tr('km')}</span>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </Card>
    </section>
  )
}
