// Pick a tour's destination: from the Bangladesh places list (grouped by division), or by tapping
// the spot on a map. A map pick is named after the nearest listed place ("Near Sreemangal"), and the
// name can be changed. Used when planning a tour and in the tour's Map tab.
import { useState } from 'react'
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import { List, MapPinned } from 'lucide-react'
import { usePlaces, type BdPlace } from '../../lib/places'
import { Button, inputClass } from '../ui'
import { PlaceSelect } from './TourMap'
import { t } from '../../lib/i18n'

export type Destination = { name: string; lat: number; lng: number }

const pin = L.divIcon({
  className: '',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
  html: '<span style="display:block;width:22px;height:22px;border-radius:999px;background:#d63c28;border:3px solid #08090b;box-shadow:0 1px 4px rgba(0,0,0,.3)"></span>',
})

// inside Bangladesh only (the database checks the same box)
const inBangladesh = (lat: number, lng: number) => lat >= 20 && lat <= 27 && lng >= 88 && lng <= 93

/** The nearest listed place, for a friendly name ("Near ..."). */
export function nearestPlace(places: BdPlace[], lat: number, lng: number): BdPlace | null {
  let best: BdPlace | null = null
  let bestD = Infinity
  for (const p of places) {
    const d = (p.lat - lat) ** 2 + ((p.lng - lng) * Math.cos((lat * Math.PI) / 180)) ** 2
    if (d < bestD) {
      bestD = d
      best = p
    }
  }
  return best
}

function TapToPick({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) })
  return null
}

export function DestinationPicker({
  value,
  onChange,
  confirmLabel,
}: {
  value: Destination | null
  onChange: (d: Destination) => void
  /** in the Map tab a map pick is saved with a button; when planning, it is used at once */
  confirmLabel?: string
}) {
  const places = usePlaces()
  const [mode, setMode] = useState<'list' | 'map'>('list')
  const [spot, setSpot] = useState<{ lat: number; lng: number } | null>(null)
  const [name, setName] = useState('')
  const [msg, setMsg] = useState('')

  function pickOnMap(lat: number, lng: number) {
    if (!inBangladesh(lat, lng)) return setMsg(t('Pick a spot inside Bangladesh.'))
    setMsg('')
    setSpot({ lat, lng })
    const near = nearestPlace(places, lat, lng)
    const label = near ? `Near ${near.name}` : 'Pinned place'
    setName(label)
    if (!confirmLabel) onChange({ name: label, lat, lng })
  }

  return (
    <div className="space-y-2">
      {mode === 'list' ? (
        <PlaceSelect
          places={places}
          value={value && places.some((p) => p.name === value.name) ? value.name : ''}
          label={value ? t('{name}. Change…', { name: value.name }) : t('Pick a place')}
          onPick={(p) => onChange({ name: p.name, lat: p.lat, lng: p.lng })}
        />
      ) : (
        <>
          <div className="overflow-hidden rounded-xl border border-ink-100">
            <MapContainer
              center={value ? [value.lat, value.lng] : [23.7, 90.35]}
              zoom={value ? 9 : 6}
              className="h-[240px] w-full"
              zoomControl={false}
            >
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            maxZoom={19}
              />
              <TapToPick onPick={pickOnMap} />
              {(spot ?? value) && <Marker position={[(spot ?? value)!.lat, (spot ?? value)!.lng]} icon={pin} />}
            </MapContainer>
          </div>
          <p className="text-xs text-ink-500">{msg || t('Tap the spot on the map. Zoom in with two fingers.')}</p>
          {spot && (
            <div className="flex gap-2">
              <input
                aria-label={t('Name of the place')}
                value={name}
                maxLength={80}
                onChange={(e) => {
                  setName(e.target.value)
                  if (!confirmLabel && e.target.value.trim().length >= 2) onChange({ name: e.target.value.trim(), ...spot })
                }}
                className={`${inputClass} min-w-0 flex-1`}
              />
              {confirmLabel && (
                <Button
                  type="button"
                  className="h-11! shrink-0 px-4! text-sm!"
                  disabled={name.trim().length < 2}
                  onClick={() => onChange({ name: name.trim(), ...spot })}
                >
                  {confirmLabel}
                </Button>
              )}
            </div>
          )}
        </>
      )}
      <button
        type="button"
        onClick={() => setMode(mode === 'list' ? 'map' : 'list')}
        className="flex min-h-11 items-center gap-1.5 text-sm font-medium text-accent-strong"
      >
        {mode === 'list' ? <MapPinned size={15} strokeWidth={1.9} /> : <List size={15} strokeWidth={1.9} />}
        {mode === 'list' ? t('Choose on the map') : t('Choose from the list')}
      </button>
    </div>
  )
}
