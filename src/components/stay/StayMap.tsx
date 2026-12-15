// The Stay map (MapLibre + OpenFreeMap, free, no key). Zoomed out it is the flat top-down map; zoom in past
// ZOOM_3D and the camera tilts smoothly into a 3D view where buildings stand up; zoom out and it eases flat.
// Each hotel gets an orange pin that sits on top of the building in both views. Tapping a pin flies the
// camera down to a tilted view of that hotel. Reduced-motion users get the same changes without the flights.
import { useEffect, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url' // our own copy of the map worker (served from this site, so the content rules allow it)
import 'maplibre-gl/dist/maplibre-gl.css'
import './stay.css'
import { tierOf, type Bounds, type Hotel } from '../../lib/hotels'

maplibregl.setWorkerUrl(workerUrl)

const STYLE = 'https://tiles.openfreemap.org/styles/liberty'
const ZOOM_3D = 15
const PIN = `<svg viewBox="0 0 36 36" aria-hidden="true"><path class="pin-body" d="M18 34C18 34 5 22.5 5 14a13 13 0 0 1 26 0c0 8.5-13 20-13 20Z" stroke="#171717" stroke-width="2"/><circle cx="18" cy="14" r="5" fill="#171717"/></svg>`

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
    const me = document.createElement('div')
    me.className = 'stay-me'
    me.setAttribute('role', 'img')
    me.setAttribute('aria-label', 'The place you searched')
    new maplibregl.Marker({ element: me }).setLngLat([p.centre.lng, p.centre.lat]).addTo(m)

    // the notice and labels follow the zoom; the tilt waits for the zoom to finish, because a tilt started in the
    // middle of a wheel or pinch zoom is cancelled by it
    const settle = () => {
      const z = m.getZoom()
      const want = z >= ZOOM_3D
      box.current?.setAttribute('data-labels', z >= 15.8 ? '1' : '0')
      if (want !== threeD.current) {
        threeD.current = want
        live.current.onThreeD(want)
        markers.current.forEach((mk) => mk.getElement().setAttribute('data-3d', want ? '1' : '0'))
      }
    }
    const tilt = () => {
      settle()
      const want = threeD.current
      if (want && m.getPitch() < 55) m.easeTo({ pitch: 68, bearing: m.getBearing() || -28, duration: 1500, easing: (x) => 1 - Math.pow(1 - x, 3) }) // side-on, like looking down a street
      else if (!want && m.getPitch() > 0) m.easeTo({ pitch: 0, bearing: 0, duration: 1100 })
    }
    m.on('zoom', settle)
    m.on('zoomend', tilt)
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
      el.dataset.tier = tierOf(h) // orange = more comfort, blue = save money (see stay.css)
      el.setAttribute('aria-label', `${h.name}, ${h.kind}. Show details`)
      el.setAttribute('aria-pressed', 'false')
      el.innerHTML = `${PIN}<span class="stay-pin-name"></span>`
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
      map.current.flyTo({ center: [h.lng, h.lat], zoom: 17.8, pitch: 68, bearing: -28, duration: 2400 })
    }
  }, [p.selectedId, p.hotels])

  // a new search place: fly there flat
  useEffect(() => {
    map.current?.flyTo({ center: [p.centre.lng, p.centre.lat], zoom: 13.6, pitch: 0, bearing: 0, duration: 1600 })
    threeD.current = false
  }, [p.centre.lat, p.centre.lng])

  return (
    <div
      ref={box}
      className={`stay-map ${p.dark ? 'stay-dark' : ''}`}
      style={{ cursor: p.dropping ? 'crosshair' : undefined }}
      role="application"
      aria-label="Hotel map. Pins mark hotels. Zoom in for a 3D view."
    />
  )
}
