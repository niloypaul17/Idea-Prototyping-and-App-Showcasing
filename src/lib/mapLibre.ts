// The 3D map (MapLibre + OpenFreeMap: free, no key), set up once for the hotel map and the trip map.
// Only import this from pages that are loaded on demand: the library is big.
import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url' // our own copy of the map worker (served from this site, so the content rules allow it)
import 'maplibre-gl/dist/maplibre-gl.css'

maplibregl.setWorkerUrl(workerUrl)

export const MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty'
export { maplibregl }
/** Lines go over the buildings (or the 3D houses hide them) and under the names that come after. */
export function firstName(m: maplibregl.Map) {
  const layers = m.getStyle().layers
  return layers.slice(layers.findLastIndex((l) => l.type === 'fill-extrusion') + 1).find((l) => l.type === 'symbol')?.id
}
