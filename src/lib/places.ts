// Places in Bangladesh (table bd_places): the 64 district towns, other big towns and trip spots.
// Read once per visit and kept in memory; the city picker and the tour map use it.
import { useEffect, useState } from 'react'
import { supabase } from './supabase'

export interface BdPlace {
  name: string
  kind: 'city' | 'town' | 'spot'
  division: string
  lat: number
  lng: number
}

let cache: Promise<BdPlace[]> | null = null

export function loadPlaces(): Promise<BdPlace[]> {
  if (!cache) {
    cache = Promise.resolve(
      supabase.from('bd_places').select('name, kind, division, lat, lng').order('name'),
    ).then(({ data, error }) => {
      if (error || !data) {
        cache = null // try again next time
        return []
      }
      return data as BdPlace[]
    })
  }
  return cache
}

export function usePlaces(): BdPlace[] {
  const [places, setPlaces] = useState<BdPlace[]>([])
  useEffect(() => {
    let live = true
    void loadPlaces().then((p) => live && setPlaces(p))
    return () => {
      live = false
    }
  }, [])
  return places
}

/** Cities and towns (not trip spots), A to Z: the sign-up city list. */
export function useCities(): string[] {
  return usePlaces()
    .filter((p) => p.kind !== 'spot')
    .map((p) => p.name)
}
