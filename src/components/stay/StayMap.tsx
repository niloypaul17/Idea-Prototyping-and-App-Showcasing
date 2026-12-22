// The Stay map (MapLibre + OpenFreeMap, free, no key). Zoomed out it is the flat top-down map; zoom in past
// ZOOM_3D and the camera tilts smoothly into a 3D view where buildings stand up; zoom out and it eases flat.
// Each hotel gets an orange pin that sits on top of the building in both views. Tapping a pin flies the
// camera down to a tilted view of that hotel. Reduced-motion users get the same changes without the flights.
import { useEffect, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url' // our own copy of the map worker (served from this site, so the content rules allow it)
import 'maplibre-gl/dist/maplibre-gl.css'
import './stay.css'
import { pinSvg } from './pins'
import { tierOf, type Bounds, type Hotel } from '../../lib/hotels'
import { t as tr } from '../../lib/i18n'

maplibregl.setWorkerUrl(workerUrl)

const STYLE = 'https://tiles.openfreemap.org/styles/liberty'
const ZOOM_3D = 15

export type StayMapProps = {
  centre: { lat: number; lng: number }
  hotels: Hotel[]
  selectedId: string | null
  /** which kind is in focus: the other kind's pins fade */
  focus: 'all' | 'saver' | 'comfort'
  dark: boolean
  /** someone tapped a pin */
  onSelect: (id: string) => void
  /** the view changed to 3D (true) or back to flat (false): the page tells the person */
  onThreeD: (on: boolean) => void
  /** the map stopped moving: the area now in view (for "Search this area") */
  onMoved: (b: Bounds, centre: { lat: number; lng: number }) => void
  /** pin-drop mode: the next tap on the map chooses a place */
  dropping: boolean
  onDrop: (p: { lat: number; lng: number }) => void
}

export function StayMap(p: StayMapProps) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const markers = useRef(new Map<string, maplibregl.Marker>())
  const threeD = useRef(false)
  const me = useRef<maplibregl.Marker | null>(null) // the pin for the place searched
  const flying = useRef(false) // a flight to a hotel or a new place is running
  const live = useRef(p)
  useEffect(() => {
    live.current = p // the map is made once; its handlers read the newest props from here
  })

  useEffect(() => {
    const m = new maplibregl.Map({
      container: box.current!,
      style: STYLE,
      center: [p.centre.lng, p.centre.lat],
      zoom: 13.6,
      pitch: 0,
      maxPitch: 75,
      attributionControl: false, // the credit is printed in the panels at the bottom (see Stay.tsx), where it is not hidden by them
    })
    map.current = m
    m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right')
    const dot = document.createElement('div')
    dot.className = 'stay-me'
    dot.setAttribute('role', 'img')
    dot.setAttribute('aria-label', 'The place you searched')
    me.current = new maplibregl.Marker({ element: dot }).setLngLat([p.centre.lng, p.centre.lat]).addTo(m)

    // The camera tilts a little with every step of the zoom (flat when far out, side-on when close in), instead
    // of jumping to a tilt after the zoom stops. That is smooth with a mouse wheel, the +/- buttons and a pinch.
    // While a flight to a hotel is running the flight sets the tilt itself.
    const settle = () => {
      const z = m.getZoom()
      const want = z >= ZOOM_3D
      box.current?.setAttribute('data-labels', z >= 15.8 ? '1' : '0')
      if (!flying.current) {
        const t = Math.min(1, Math.max(0, (z - 14.3) / 2)) // 0 at zoom 14.3, 1 at 16.3
        const pitch = 64 * t * t * (3 - 2 * t) // smoothstep
        if (Math.abs(m.getPitch() - pitch) > 0.4) m.setPitch(pitch)
      }
      if (want !== threeD.current) {
        threeD.current = want
        live.current.onThreeD(want)
        markers.current.forEach((mk) => mk.getElement().setAttribute('data-3d', want ? '1' : '0'))
      }
    }
    m.on('zoom', settle)
    m.on('moveend', () => (flying.current = false))
    m.on('moveend', () => {
      const b = m.getBounds()
      const c = m.getCenter()
      live.current.onMoved({ south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() }, { lat: c.lat, lng: c.lng })
    })
    m.on('click', (e) => live.current.dropping && live.current.onDrop({ lat: e.lngLat.lat, lng: e.lngLat.lng }))
    const mk = markers.current
    return () => {
      mk.clear()
      m.remove()
      map.current = null
    }
    // the map is made once; everything else arrives through `live`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // pins follow the list
  useEffect(() => {
    const m = map.current
    if (!m) return
    const have = markers.current
    const ids = new Set(p.hotels.map((h) => h.id))
    for (const [id, mk] of have) if (!ids.has(id)) (mk.remove(), have.delete(id))
    for (const h of p.hotels) {
      if (have.has(h.id)) continue
      const el = document.createElement('button')
      el.type = 'button'
      el.className = 'stay-pin'
      el.dataset['3d'] = threeD.current ? '1' : '0'
      el.dataset.tier = tierOf(h) // fades when the other price tab is chosen; the pin's colour and icon come from its kind (pins.tsx)
      el.setAttribute('aria-label', `${h.name}, ${h.kind}. Show details`)
      el.setAttribute('aria-pressed', 'false')
      el.innerHTML = `${pinSvg(h.kind)}<span class="stay-pin-name"></span>`
      el.querySelector('.stay-pin-name')!.textContent = h.name
      el.addEventListener('click', (e) => {
        e.stopPropagation()
        live.current.onSelect(h.id)
      })
      have.set(h.id, new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([h.lng, h.lat]).addTo(m))
    }
  }, [p.hotels])

  // the other kind fades when one is picked
  useEffect(() => {
    markers.current.forEach((mk) => {
      const el = mk.getElement()
      el.dataset.dim = p.focus !== 'all' && el.dataset.tier !== p.focus ? '1' : '0'
    })
  }, [p.focus, p.hotels])

  // the chosen hotel: pin grows, camera flies down to a tilted view of it
  useEffect(() => {
    markers.current.forEach((mk, id) => mk.getElement().setAttribute('aria-pressed', id === p.selectedId ? 'true' : 'false'))
    const h = p.hotels.find((x) => x.id === p.selectedId)
    if (h && map.current) {
      threeD.current = true
      flying.current = true
      map.current.flyTo({ center: [h.lng, h.lat], zoom: 17.8, pitch: 68, bearing: -28, duration: 2400 })
    }
  }, [p.selectedId, p.hotels])

  // a new search place: the marker moves there and the camera flies there flat. "Search this area" gives a centre
  // the map is already looking at: then nothing moves (no jump back to the first zoom).
  useEffect(() => {
    const m = map.current
    if (!m) return
    me.current?.setLngLat([p.centre.lng, p.centre.lat])
    const c = m.getCenter()
    if (Math.abs(c.lat - p.centre.lat) < 0.0005 && Math.abs(c.lng - p.centre.lng) < 0.0005) return
    flying.current = true
    m.flyTo({ center: [p.centre.lng, p.centre.lat], zoom: 13.6, pitch: 0, bearing: 0, duration: 1600 })
    threeD.current = false
  }, [p.centre.lat, p.centre.lng])

  return (
    <div
      ref={box}
      className={`stay-map ${p.dark ? 'stay-dark' : ''}`}
      style={{ cursor: p.dropping ? 'crosshair' : undefined }}
      role="application"
      aria-label={tr('Hotel map. Pins mark hotels. Zoom in for a 3D view.')}
    />
  )
}
