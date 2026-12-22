import { useEffect } from 'react'
import {
  Circle,
  MapContainer,
  Marker,
  Polyline,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet'
import L from 'leaflet'
import { useNavigate } from 'react-router'
import type { LatLng, Post } from '../types'
import { t } from '../lib/i18n'

// Markers are plain HTML (divIcon), so they follow our colours and need no image files.
const postIcon = (urgent: boolean, selected: boolean) =>
  L.divIcon({
    className: '',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `<span style="display:block;width:22px;height:22px;border-radius:999px;background:${urgent ? '#b3261e' : '#262521'};border:3px solid ${selected ? '#d63c28' : '#fff'};outline:${selected ? '2px solid #08090b' : 'none'};box-shadow:0 1px 3px rgba(0,0,0,.25)"></span>`,
  })

const meIcon = L.divIcon({
  className: '',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
  html: '<span style="display:block;width:18px;height:18px;border-radius:999px;background:#d63c28;border:3px solid #08090b;box-shadow:0 0 0 6px rgba(232,88,59,.35)"></span>',
})

const pinIcon = L.divIcon({
  className: '',
  iconSize: [26, 26],
  iconAnchor: [13, 13],
  html: '<span style="display:block;width:26px;height:26px;border-radius:999px;background:#d63c28;border:4px solid #08090b;box-shadow:0 1px 4px rgba(0,0,0,.3)"></span>',
})

const endIcon = L.divIcon({
  className: '',
  iconSize: [12, 12],
  iconAnchor: [6, 6],
  html: '<span style="display:block;width:12px;height:12px;border-radius:999px;background:#0b6b66"></span>',
})

function FollowCenter({ center, zoom }: { center: LatLng; zoom: number }) {
  const map = useMap()
  useEffect(() => {
    map.setView([center.lat, center.lng], zoom)
  }, [map, center.lat, center.lng, zoom])
  return null
}

// Leaflet measures its box once; when the layout changes size (rotating a phone, resizing a laptop
// window, switching between phone and desktop layouts) it must measure again or tiles go missing.
function KeepSized() {
  const map = useMap()
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(map.getContainer())
    return () => observer.disconnect()
  }, [map])
  return null
}

function TapToPick({ onPick }: { onPick: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) })
  return null
}

export function MapView({
  center,
  zoom = 16,
  posts = [],
  me,
  pin,
  exact,
  route,
  selectedId,
  onPick,
  className = 'h-64',
}: {
  center: LatLng
  zoom?: number
  posts?: Post[]
  me?: LatLng | null
  pin?: LatLng | null // a chosen spot (new post, trip end)
  exact?: LatLng | null // exact spot, shown only to matched partners
  route?: { from: LatLng; to: LatLng } | null
  selectedId?: string
  onPick?: (p: LatLng) => void
  className?: string
}) {
  const navigate = useNavigate()
  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={zoom}
      className={`w-full ${className}`}
      zoomControl={false}
      attributionControl
    >
      <KeepSized />
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        maxZoom={19}
      />
      <FollowCenter center={center} zoom={zoom} />
      {onPick && <TapToPick onPick={onPick} />}

      {/* Each post shows only its blurred ~200 m cell, never the exact spot */}
      {posts.map((p) => (
        <Circle
          key={`area-${p.id}`}
          center={[p.approx_lat, p.approx_lng]}
          radius={110}
          pathOptions={{
            color: p.urgency === 'high' ? '#b3261e' : '#262521',
            weight: 1,
            opacity: 0.25,
            fillOpacity: 0.06,
          }}
        />
      ))}
      {posts.map((p) => (
        <Marker
          key={p.id}
          position={[p.approx_lat, p.approx_lng]}
          icon={postIcon(p.urgency === 'high', p.id === selectedId)}
          eventHandlers={{ click: () => navigate(`/post/${p.id}`) }}
          title={p.title}
        />
      ))}

      {route && (
        <>
          <Polyline
            positions={[
              [route.from.lat, route.from.lng],
              [route.to.lat, route.to.lng],
            ]}
            pathOptions={{ color: '#0b6b66', weight: 4, dashArray: '2 10', lineCap: 'round' }}
          />
          <Marker position={[route.to.lat, route.to.lng]} icon={endIcon} title={t('Your stop')} />
        </>
      )}
      {exact && <Marker position={[exact.lat, exact.lng]} icon={pinIcon} title={t('Place')} />}
      {pin && <Marker position={[pin.lat, pin.lng]} icon={pinIcon} title={t('Place')} />}
      {me && <Marker position={[me.lat, me.lng]} icon={meIcon} title={t('You')} />}
    </MapContainer>
  )
}
