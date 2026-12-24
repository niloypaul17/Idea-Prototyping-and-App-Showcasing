// The picture of a trip for social media: 1080 x 1350 (a post) or 1080 x 1920 (a story). The map is drawn by MapLibre
// outside the screen, then the title and the numbers are written on it. The map's makers must be named on it (licence).
import { firstName, MAP_STYLE, maplibregl } from './mapLibre'
import { modeOf, type Part } from './trip'

const W = 1080
const FONT = '"Inter Tight Variable", "Anek Bangla Variable", system-ui, sans-serif'
const INK = '#17324d'

export async function tripPicture(p: {
  parts: Part[]
  height: 1350 | 1920
  title: string
  under: string
  numbers: [string, string][]
  ways: { color: string; text: string }[]
  made: string
}): Promise<Blob> {
  const H = p.height
  const top = H === 1920 ? 210 : 70 // a story has the app's own bars over its top and bottom
  const foot = H === 1920 ? 560 : 370 // the paper at the bottom with the numbers
  const box = document.createElement('div')
  box.style.cssText = `position:fixed;left:-9999px;top:0;width:${W / 2}px;height:${H / 2}px`
  document.body.append(box)
  const map = new maplibregl.Map({
    container: box, style: MAP_STYLE, interactive: false, attributionControl: false, pixelRatio: 2, fadeDuration: 0,
    canvasContextAttributes: { preserveDrawingBuffer: true }, // so the drawing can be read back
  })
  try {
    await new Promise<void>((ok, no) => {
      const late = window.setTimeout(() => no(new Error('slow map')), 25_000)
      map.once('load', () => {
        const all = p.parts.flatMap((x) => x.p)
        map.addSource('trip', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: p.parts.map((x) => ({ type: 'Feature', properties: { color: modeOf(x.m).color }, geometry: { type: 'LineString', coordinates: x.p.map((q) => [q[0], q[1]]) } })) },
        })
        const layout = { 'line-cap': 'round', 'line-join': 'round' } as const
        map.addLayer({ id: 'rim', type: 'line', source: 'trip', layout, paint: { 'line-color': '#fff', 'line-width': 10 } }, firstName(map))
        map.addLayer({ id: 'trip', type: 'line', source: 'trip', layout, paint: { 'line-color': ['get', 'color'], 'line-width': 6 } }, firstName(map))
        const b = all.reduce((x, q) => x.extend([q[0], q[1]]), new maplibregl.LngLatBounds())
        map.fitBounds(b, { duration: 0, maxZoom: 16, padding: { top: top / 2 + 100, bottom: foot / 2 + 40, left: 45, right: 45 } })
        map.once('idle', () => (window.clearTimeout(late), ok()))
      })
    })
    await document.fonts.ready
    const c = document.createElement('canvas')
    c.width = W
    c.height = H
    const g = c.getContext('2d')!
    g.drawImage(map.getCanvas(), 0, 0, W, H)
    const write = (text: string, x: number, y: number, size: number, weight = 500, color = INK, wide = W - 140) => {
      // a long title gets smaller, then is cut
      for (g.font = `${weight} ${size}px ${FONT}`; g.measureText(text).width > wide && size > 34; ) g.font = `${weight} ${(size -= 2)}px ${FONT}`
      while (g.measureText(text).width > wide && text.length > 4) text = `${text.replace(/…$/, '').slice(0, -1)}…`
      g.fillStyle = color
      g.fillText(text, x, y)
      return g.measureText(text).width
    }
    // the title on paper-coloured light, so it reads on any map
    const fade = g.createLinearGradient(0, 0, 0, top + 230)
    fade.addColorStop(0, '#fff8e8')
    fade.addColorStop(0.62, '#fff8e8ee')
    fade.addColorStop(1, '#fff8e800')
    g.fillStyle = fade
    g.fillRect(0, 0, W, top + 230)
    write(p.title, 70, top + 56, 68, 650)
    write(p.under, 70, top + 112, 36, 450, '#41566b')

    // the numbers on a sheet of paper with the app's three waves above it
    const y = H - foot
    for (const [i, color] of ['#0b8a7d', '#e0532f', '#ffc247', '#fff8e8'].entries()) {
      g.fillStyle = color
      g.beginPath()
      g.moveTo(0, y - 54 + i * 16)
      g.bezierCurveTo(W * 0.3, y - 100 + i * 16, W * 0.62, y + 26 + i * 16, W, y - 48 + i * 16)
      g.lineTo(W, H)
      g.lineTo(0, H)
      g.fill()
    }
    const col = (W - 140) / p.numbers.length
    p.numbers.forEach(([v, l], i) => {
      write(v, 70 + i * col, y + 108, 62, 650, INK, col - 24)
      write(l, 70 + i * col, y + 152, 30, 450, '#41566b', col - 24)
    })
    let x = 70, row = y + 218
    for (const w of p.ways.slice(0, 6)) {
      g.font = `500 30px ${FONT}`
      const wide = 58 + g.measureText(w.text).width
      if (x > 70 && x + wide > W - 70) (x = 70), (row += 46)
      g.fillStyle = w.color
      g.fillRect(x, row - 15, 34, 10)
      write(w.text, x + 46, row, 30)
      x += wide + 28
    }
    const last = H - (H === 1920 ? 190 : 36)
    write(p.made, 70, last, 28, 600)
    g.textAlign = 'right'
    write('© OpenStreetMap contributors · OpenMapTiles · OpenFreeMap', W - 70, last, 22, 450, '#41566b', 700)
    return await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/jpeg', 0.92))
  } finally {
    map.remove()
    box.remove()
  }
}
