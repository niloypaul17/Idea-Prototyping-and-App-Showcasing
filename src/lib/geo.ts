import type { LatLng } from '../types'

// AIUB, Kuratoli: the default map centre when location is off.
export const DEFAULT_CENTER: LatLng = { lat: 23.8223, lng: 90.4273 }

// Ask the browser for the current position (free, no API key). Rejects with a readable message.
export function currentPosition(): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('This browser has no location. Tap the map to choose a spot.'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => reject(new Error('Location is off. Tap the map to choose a spot.')),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
    )
  })
}

// Great-circle distance in metres (haversine formula).
export function distanceM(a: LatLng, b: LatLng): number {
  const R = 6371000
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export function formatDistance(m: number): string {
  if (m < 1000) return `${Math.max(50, Math.round(m / 50) * 50)} m`
  return `${(m / 1000).toFixed(1)} km`
}

// Name a point with OpenStreetMap's free Nominatim service (1 request/second, attribution required).
export async function placeName(p: LatLng): Promise<string> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&lat=${p.lat}&lon=${p.lng}`,
      { headers: { 'Accept-Language': 'en' } },
    )
    const data = await res.json()
    const a = data.address ?? {}
    return a.amenity || a.building || a.road || a.neighbourhood || a.suburb || data.name || ''
  } catch {
    return ''
  }
}

// A town-level name for a spot (used to name the map area and to fill the booking sites' search): not a street.
export async function areaName(p: LatLng): Promise<string> {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=11&lat=${p.lat}&lon=${p.lng}`, { headers: { 'Accept-Language': 'en' } })
    const a = (await res.json()).address ?? {}
    const town = a.city || a.town || a.village || a.suburb || a.municipality || a.county || ''
    return [town, a.state_district || a.state].filter((x, i, l) => x && l.indexOf(x) === i).slice(0, 2).join(', ')
  } catch {
    return ''
  }
}

// Search for a place by name, limited to Bangladesh.
export async function searchPlace(query: string): Promise<{ label: string; point: LatLng }[]> {
  if (query.trim().length < 3) return []
  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=bd&q=${encodeURIComponent(query)}`,
    { headers: { 'Accept-Language': 'en' } },
  )
  const rows: { display_name: string; lat: string; lon: string }[] = await res.json()
  return rows.map((r) => ({
    label: r.display_name.split(',').slice(0, 2).join(','),
    point: { lat: Number(r.lat), lng: Number(r.lon) },
  }))
}
