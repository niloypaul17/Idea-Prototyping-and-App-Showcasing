import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { LatLng } from '../types'

// Follows the device position while a screen is open (only after the user allowed location).
// Every 2 minutes it saves the position as "presence", so nearby requests can find this helper.
// Nothing is tracked in the background: closing the app stops it.
export function useLocation(share: boolean) {
  const [position, setPosition] = useState<LatLng | null>(null)
  const [error, setError] = useState('')
  const lastSaved = useRef(0)

  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setError('This browser has no location')
      return
    }
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const here = { lat: p.coords.latitude, lng: p.coords.longitude }
        setPosition(here)
        setError('')
        if (share && Date.now() - lastSaved.current > 120_000) {
          lastSaved.current = Date.now()
          void supabase.from('presence').upsert({ ...here, updated_at: new Date().toISOString() })
        }
      },
      () => setError('Location is off'),
      { enableHighAccuracy: true, maximumAge: 30_000, timeout: 15_000 },
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [share])

  return { position, error }
}
