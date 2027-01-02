// The seven pictures at the top of Home, drawn here as SVG text (nothing to download, no licence). One unit is one pixel.
// Every picture is a Dhaka scene in layers of its section's own colour, like a paper cut: far, middle, near, ground. On the
// left hangs the section's panel, made of something from that place (a rickshaw's back plate, a fair ticket, a bus board...).
// Three layers: scene() is the street that folds, figure() what moves in front of it, panel() the board with the words on it
// (real text, HomeStage.tsx). The classes mv-... say what moves; how is in stage.css.
export type SceneId = 'help' | 'games' | 'events' | 'jobs' | 'tolet' | 'ai' | 'points'
export const STAGE_H = 360
const GROUND = 296 // where the street begins; the dots lie on it

// colour: the section's fill from index.css; ink, button, on: the words and the button on the panel
export const LOOKS: Record<SceneId, { colour: string; ink: string; button: string; on: string }> = {
  help: { colour: '#d63c28', ink: '#fff6e3', button: '#ffc23d', on: '#3a1500' },
  games: { colour: '#e08a12', ink: '#3a2200', button: '#b3301f', on: '#ffffff' },
  events: { colour: '#0b7770', ink: '#ffc23d', button: '#ffc23d', on: '#1c1503' },
  jobs: { colour: '#2a8047', ink: '#12331f', button: '#1f6a39', on: '#ffffff' },
  tolet: { colour: '#1a76ab', ink: '#ffffff', button: '#ffffff', on: '#0d466a' },
  ai: { colour: '#b8356b', ink: '#fff6e3', button: '#fff0c9', on: '#5c1233' },
  points: { colour: '#c99a12', ink: '#3a2200', button: '#3a2200', on: '#ffe9ae' },
}

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
/** `a` with a share of `b` in it */
export const mix = (a: string, b: string, share: number) => {
  const [x, y] = [hex(a), hex(b)]
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * share).toString(16).padStart(2, '0')).join('')}`
}
/** The layers of a section: from the sky down to the ground. At night the sky is dark, so the bar above it stays readable. */
export function tones(id: SceneId, dark: boolean) {
  const c = LOOKS[id].colour
  return dark
    ? { sky: '#0c1a38', low: mix(c, '#0c1a38', 0.66), far: mix(c, '#0c1a38', 0.74), mid: mix(c, '#0c1a38', 0.54), near: mix(c, '#0c1a38', 0.3), ground: mix(c, '#0a1226', 0.66), lit: '#ffd98a', sun: '#f3ead0' }
    : { sky: mix(c, '#fff3dc', 0.84), low: mix(c, '#fff3dc', 0.58), far: mix(c, '#fff3dc', 0.62), mid: mix(c, '#fff3dc', 0.34), near: c, ground: mix(c, '#1a0f14', 0.42), lit: '#fff0c9', sun: '#ffc23d' }
}
type Tones = ReturnType<typeof tones>

const box = (x: number, y: number, w: number, h: number, fill: string, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${more}/>`
const dot = (x: number, y: number, r: number, fill: string, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`
const path = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`
const line = (d: string, stroke: string, width: number, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`
const many = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('')
const at = (x: number, y: number, inner: string, more = '') => `<g transform="translate(${x} ${y}) ${more}">${inner}</g>`
/** a part that moves, around the point x,y */
const mv = (how: string, x: number, y: number, inner: string) => at(x, y, `<g class="mv-${how}">${inner}</g>`)

// Roofs of old and new Dhaka, each from its own ground line upward: water tank, stairs, dome, slanted roof, mast.
// [width, height, top]
type House = [number, number, '' | 'tank' | 'step' | 'dome' | 'slant' | 'mast' | 'rail']
const FAR: House[] = [[34, 92, 'step'], [26, 126, 'mast'], [40, 78, ''], [30, 112, 'slant'], [44, 88, 'tank'], [28, 138, 'step'], [36, 96, 'dome'], [32, 118, '']]
const MID: House[] = [[42, 62, 'tank'], [30, 96, 'slant'], [50, 54, 'rail'], [34, 84, 'step'], [46, 68, 'dome'], [28, 104, 'mast'], [52, 58, 'tank']]
function row(houses: House[], fill: string, shift: number, base = GROUND) {
  let out = '', x = -190 - shift
  for (let i = 0; x < 610; i++) {
    const [w, h, top] = houses[i % houses.length]
    const y = base - h
    out += box(x, y, w + 0.5, h + 4, fill)
    if (top === 'tank') out += box(x + w - 19, y - 11, 13, 9, fill) + box(x + w - 17, y - 3, 2, 4, fill) + box(x + w - 10, y - 3, 2, 4, fill)
    if (top === 'step') out += box(x + w * 0.22, y - 12, w * 0.56, 13, fill) + box(x + w * 0.4, y - 20, w * 0.22, 9, fill)
    if (top === 'dome') out += path(`M${x + w / 2 - 13} ${y}q-3-15 13-24 16 9 13 24z`, fill) + box(x + w / 2 - 1, y - 32, 2, 10, fill)
    if (top === 'slant') out += path(`M${x} ${y}v-20l${w} 20z`, fill)
    if (top === 'mast') out += box(x + w / 2 - 6, y - 8, 12, 9, fill) + box(x + w / 2 - 1, y - 27, 2, 20, fill)
    if (top === 'rail') out += box(x, y - 7, w, 1.6, fill) + many(Math.floor(w / 7) + 1, (k) => box(x + k * 7, y - 7, 1.4, 8, fill))
    x += w + (i % 3 === 1 ? 6 : 0)
  }
  return out
}
const windows = (x: number, y: number, cols: number, rows: number, fill: string, dx = 11, dy = 14, w = 5, h = 7, skip = 3) =>
  many(cols * rows, (i) => ((i * 7 + Math.floor(i / cols)) % skip === 1 ? '' : box(x + (i % cols) * dx, y + Math.floor(i / cols) * dy, w, h, fill, 'opacity=".8"')))

const palm = (x: number, y: number, h: number, fill: string) =>
  line(`M${x} ${y}q${h * 0.1}-${h * 0.5} ${h * 0.03}-${h}`, fill, 4) +
  at(x + h * 0.03, y - h, [-165, -130, -50, -15, 20, 160].map((a) => path('M0 0q14-11 30 3-16-4-30-3z', fill, `transform="rotate(${a})"`)).join(''))

const wheel = (x: number, y: number, r: number, rim: string, spoke: string) =>
  many(8, (i) => line(`M${x} ${y}l${(Math.cos((i * Math.PI) / 4) * r).toFixed(1)} ${(Math.sin((i * Math.PI) / 4) * r).toFixed(1)}`, spoke, 1)) +
  dot(x, y, r, 'none', `stroke="${rim}" stroke-width="3.4"`) + dot(x, y, 2.8, rim)

// ---------- what stands on the right ----------
/** a cycle rickshaw from the side: painted hood with fringe, bench, three wheels */
const rickshaw = (t: Tones, dark: boolean) => {
  const iron = dark ? '#dfe6ee' : '#2b1512'
  return (
    line('M34-52 78-50 104-22M78-50 64-22M34-22 64-22', iron, 3) + line('M72-62 78-50M66-64q10-5 15 1', iron, 2.6) + box(56, -66, 16, 4, iron, 'rx="2"') +
    path('M-6-26H46l-5 12H2z', '#0b6b66') + path('M-13-60H7l5 16h33l2 19H-7z', '#d63c28') + line('M-12-59H6l5 15h33', '#ffc23d', 2) + [6, 20, 34].map((x) => dot(x, -32, 3, '#ffc23d')).join('') + box(2, -44, 40, 9, '#ffc23d', 'rx="3"') + box(-4, -68, 9, 34, '#ffc23d', 'rx="4"') +
    path('M-14-58C-16-98 8-112 40-104l8 13C26-95 10-86 6-56z', '#1a76ab') + path('M-14-58C-15-82-7-96 6-103 0-92-3-76-3-57z', '#0d4f78') + line('M6-103q-9 18-8 46M24-106q-15 14-17 49', '#ffc23d', 1.8) +
    many(6, (i) => dot(7 + i * 7.4, -91.5 - Math.sin(i * 0.9) * 2.4, 2.6, i % 2 ? '#ffc23d' : '#e8452f')) +
    [8, 104].map((x) => mv('wheel', x, -15, wheel(0, 0, 15, iron, mix(iron, t.mid, 0.4)))).join('') + path('M-9-20A18 18 0 0 1 24-22', 'none', `stroke="#e8452f" stroke-width="4"`)
  )
}
const ferris = (t: Tones, dark: boolean) => {
  const iron = dark ? mix(t.lit, t.mid, 0.3) : mix(t.near, '#3a1500', 0.5)
  const cars = ['#b3301f', '#0b7770', '#fff0c9', '#1a76ab']
  const p = (i: number, r: number) => [Math.cos((i / 10) * Math.PI * 2 + 0.2) * r, Math.sin((i / 10) * Math.PI * 2 + 0.2) * r]
  return (
    line('M0 0-32 106M0 0 32 106M-20 66H20', iron, 5) + mv('turn', 0, 0, dot(0, 0, 68, 'none', `stroke="${iron}" stroke-width="3.4"`) + dot(0, 0, 57, 'none', `stroke="${iron}" stroke-width="1.6"`) +
    many(10, (i) => line(`M0 0L${p(i, 68).map((v) => v.toFixed(1)).join(' ')}`, iron, 1.5)) +
    many(10, (i) => mv('upright', p(i, 68)[0], p(i, 68)[1], path('M-9 4H9q-1 11-9 11T-9 4z', cars[i % 4]) + path('M-10 2Q0-9 10 2z', mix(cars[i % 4], '#1a0f14', 0.25)) + box(-0.8, -3, 1.6, 8, iron)))) + dot(0, 0, 8, '#b3301f') + dot(0, 0, 3.4, '#fff0c9')
  )
}
const bus = (t: Tones) =>
  mv('bob', 0, 0, path('M-64-58q0-9 9-9H49q9 0 11 9l7 27v21h-131z', '#e8452f') + path('M-64-27H66l1 9h-131z', '#ffc23d') + box(-64, -66, 122, 5, mix('#e8452f', '#1a0f14', 0.25), 'rx="2.5"') +
  many(4, (i) => box(-57 + i * 24, -56, 19, 20, t.lit, 'rx="3"')) + path('M42-56h9q3 0 4 4l4 18H42z', t.lit) + box(18, -12, 20, 2, '#8d1f12') +
  box(-44, -76, 26, 11, '#5b3417', 'rx="2"') + box(-14, -73, 20, 8, '#0b7770', 'rx="2"') + line('M-48-66q40-20 62 0', '#3a2200', 1.4)) +
  [-36, 38].map((x) => dot(x, -9, 11, '#1c1512') + dot(x, -9, 4.6, '#d9cdb5')).join('') + dot(63, -16, 2.6, '#fff0c9')
const towers = (t: Tones, dark: boolean) => {
  const g = dark ? t.near : mix(t.near, '#0e2f1b', 0.3), g2 = dark ? mix(t.near, t.sky, 0.3) : mix(t.near, '#0e2f1b', 0.55)
  return (
    box(-62, -96, 40, 98, t.near) + windows(-56, -88, 3, 6, t.lit) +
    box(-16, -138, 46, 140, g) + path('M-16-138v-16l46 16z', g) + windows(-9, -130, 3, 9, t.lit, 12.5, 14.5) + box(0, -168, 2, 22, g) +
    box(38, -100, 52, 102, g2) + windows(45, -91, 4, 6, t.lit, 11, 14) + box(38, -107, 52, 4, g2) +
    // a crane: the city is still being built
    line('M68-103V-156M40-150H104M68-164 44-150M68-164 100-150', dark ? '#ffc23d' : '#a35c00', 2.4) + mv('sway', 50, -150, line('M0 0v20', dark ? '#ffc23d' : '#a35c00', 2.4) + box(-4, 20, 9, 7, '#e8452f')) +
    path('M-74 2q3-20 12-20t12 20z', dark ? t.mid : mix(t.near, '#12331f', 0.5))
  )
}
const homes = (t: Tones, dark: boolean) => {
  const wall = dark ? mix('#e9a06b', t.sky, 0.45) : '#f3b184', wall2 = dark ? mix('#ffc23d', t.sky, 0.5) : '#ffcf66', trim = dark ? t.near : '#0d466a'
  const flat = (x: number, y: number, cloth: string) =>
    box(x, y, 15, 20, trim, 'rx="1"') + box(x + 2, y + 2, 5, 16, t.lit) + box(x + 8.5, y + 2, 4.5, 16, mix(t.lit, trim, 0.35)) +
    box(x - 4, y + 21, 32, 3, trim) + many(8, (k) => box(x - 3.5 + k * 4.3, y + 11, 1.2, 11, trim)) + box(x - 4, y + 10, 32, 1.6, trim) + (cloth ? box(x + 15, y + 11, 8, 12, cloth) : '')
  return (
    box(-54, -140, 74, 142, wall) + box(-58, -144, 82, 6, trim) + box(2, -160, 15, 12, trim, 'rx="2"') + box(4, -149, 2, 6, trim) + box(13, -149, 2, 6, trim) +
    many(4, (r) => flat(-46, -130 + r * 33, r % 2 ? '#e8452f' : '') + flat(-10, -130 + r * 33, r % 2 ? '' : '#2a8047')) +
    box(28, -98, 62, 100, wall2) + box(24, -102, 70, 6, trim) + many(3, (r) => flat(36, -90 + r * 32, r === 1 ? '#b8356b' : '') + flat(68, -90 + r * 32, r === 0 ? '#1a76ab' : '')) +
    // washing between two poles on the roof
    line('M32-102v-20M86-102v-20M32-120q27 9 54 0', trim, 1.6) + mv('sway', 45, -117, box(-4, 0, 9, 13, '#e8452f')) + mv('sway', 59, -115, box(-5, 0, 11, 10, '#fffcf4')) + mv('sway', 73, -117, box(-4, 0, 8, 14, '#2a8047'))
  )
}
const boat = (t: Tones, dark: boolean) =>
  path('M4-96v76H52Q48-70 4-96z', '#fff0c9') + path('M0-86v66H-32q4-46 32-66z', '#e8452f') + line('M2-100V-12', '#3a1a10', 3) + line('M14-76h23M12-58h33M12-40h37', mix('#fff0c9', '#b8356b', 0.35), 1.6) +
  path('M-62-16q62 15 128-5-10 27-36 27h-62q-22 0-30-22z', dark ? '#8a4a2a' : '#4a2013') + line('M-58-13q60 14 118-4', '#ffc23d', 2) + path('M-38-14v-9q11-12 24 0v11z', '#a5622c') + dot(58, -28, 4.6, '#ffd98a') + line('M58-22v5', '#3a1a10', 1.6) + line('M-76 12q10-5 20 0t20 0M12 14q10-5 20 0t20 0 20 0', mix(t.ground, '#ffffff', 0.35), 2)
const stall = (dark: boolean) => {
  const wood = dark ? '#8a5a2b' : '#7a4517'
  const pile = (x: number, c: string) => [[-9, 0], [0, 0], [9, 0], [-4.5, -7.5], [4.5, -7.5], [0, -14]].map(([a, b]) => dot(x + a, -51 + b, 5.2, c) + dot(x + a - 1.5, -52.6 + b, 1.3, '#fff6e3', 'opacity=".7"')).join('')
  return (
    box(-62, -112, 5, 114, wood) + box(61, -112, 5, 114, wood) + many(7, (i) => path(`M${-72 + i * 21}-122h21l2 22a10.5 10 0 0 1-21 0z`, i % 2 ? '#fff6e3' : '#d63c28')) + box(-72, -128, 149, 8, '#a5281a', 'rx="2"') +
    mv('sway', 2, -100, line('M0 0v12', wood, 1.6) + path('M-7 12h14l3 11h-20z', '#2b1a10') + dot(0, 26, 5, '#ffd98a')) +
    pile(-38, '#f08a1d') + pile(2, '#2a8047') + pile(42, '#d63c28') +
    box(-68, -45, 139, 9, wood) + box(-62, -36, 127, 38, mix(wood, '#ffc23d', 0.28)) + line('M-62-23H65M-62-10H65', wood, 1.6) + line('M-20-36v38M23-36v38', wood, 1.6)
  )
}

// ---------- the panels, all about 200 wide and 124 high ----------
const flower = (x: number, y: number, s: number) => at(x, y, many(8, (i) => path('M0 0q-5-8 0-13 5 5 0 13z', i % 2 ? '#ffc23d' : '#ff9a6b', `transform="rotate(${i * 45})"`)) + dot(0, 0, 3.4, '#fff6e3'), `scale(${s})`)
const bulb = (i: number, x: number, y: number) => dot(x, y, 2.9, '#fff6e3', `class="mv-bulb${i % 2 ? ' is-odd' : ''}"`)
const PANELS: Record<SceneId, (dark: boolean) => string> = {
  // a rickshaw's tin back plate: painted border, flowers, two leaves
  help: () =>
    path('M10 16q44 0 56-8 34-14 68 0 12 8 56 8 8 0 8 9v88q0 9-9 9H11q-9 0-9-9V25q0-9 8-9z', '#3b120c', 'transform="translate(2 4)" opacity=".35"') +
    path('M10 16q44 0 56-8 34-14 68 0 12 8 56 8 8 0 8 9v88q0 9-9 9H11q-9 0-9-9V25q0-9 8-9z', '#ffc23d') + path('M14 22q46 0 58-8 28-11 56 0 12 8 58 8 6 0 6 7v80q0 7-7 7H15q-7 0-7-7V29q0-7 6-7z', '#0b6b66') +
    path('M18 28q44 0 56-8 26-9 52 0 12 8 56 8 4 0 4 5v72q0 5-5 5H19q-5 0-5-5V33q0-5 4-5z', '#b3261e') +
    many(13, (i) => dot(20 + i * 13.3, 116, 2, '#ffc23d')) + flower(100, 20, 0.85) + path('M84 24q-16-4-24 4 14 5 24-4zM116 24q16-4 24 4-14 5-24-4z', '#7fd6a0') + flower(170, 50, 1.25) + path('M170 68q-15 2-18 14 15 1 18-14zM172 68q13 3 14 15-13-2-14-15z', '#7fd6a0'),
  // a ticket from the fair: notched, with a stub to tear off
  games: () => {
    const shape = 'M8 8H192a8 8 0 0 1 8 8v36a10 10 0 0 0 0 20v36a8 8 0 0 1-8 8H8a8 8 0 0 1-8-8V72a10 10 0 0 0 0-20V16a8 8 0 0 1 8-8z'
    return path(shape, '#3a1500', 'transform="translate(2 4)" opacity=".3"') + path(shape, '#fff3d6') + path('M12 16H144V108H12q-4 0-4-4V78q6-5 6-16T8 46V20q0-4 4-4z', 'none', 'stroke="#b3301f" stroke-width="2"') +
      line('M152 12V112', '#b3301f', 2, 'stroke-dasharray="1 7"') + at(176, 62, path('M0-16 4.7-5 16-4.5 7 3l3 12L0 8.5-10 15l3-12-9-7.500L-4.7-5z', '#b3301f')) + many(4, (i) => box(168, 20 + i * 4, 16, 1.6, '#e0b98a') + box(168, 92 + i * 4, 16, 1.6, '#e0b98a'))
  },
  // the destination board of a bus: enamel frame, rivets, amber letters
  events: () =>
    box(24, 0, 7, 16, '#5d6a68') + box(168, 0, 7, 16, '#5d6a68') + box(2, 14, 200, 108, '#06302d', 'rx="10" opacity=".4"') + box(0, 10, 200, 108, '#d8dcd2', 'rx="10"') + box(7, 17, 186, 94, '#14181a', 'rx="6"') +
    many(4, (i) => dot([8, 192, 8, 192][i], [18, 18, 110, 110][i], 2.2, '#7c8782')) + line('M134 90h36m-9-8 9 8-9 8', '#ffc23d', 3) + dot(128, 90, 3.4, '#ffc23d'),
  // an identity card on its strap
  jobs: () =>
    line('M103-20 97 10M103-20 109 10', '#e8452f', 5) + dot(103, -20, 4, '#5d6a68') + box(92, 6, 22, 9, '#5d6a68', 'rx="3"') + box(4, 18, 196, 106, '#12331f', 'rx="12" opacity=".3"') + box(0, 14, 200, 106, '#fdfbf2', 'rx="12"') +
    path('M12 14H188a12 12 0 0 1 12 12v5H0v-5A12 12 0 0 1 12 14z', '#1f6a39') + box(86, 19, 34, 6, '#0e2f1b', 'rx="3"') + box(146, 42, 42, 50, '#cfe6d3', 'rx="5"') + dot(167, 60, 8.5, '#1f6a39') + path('M150 92q2-20 17-20t17 20z', '#1f6a39') + box(146, 99, 42, 4, '#b9cdbd', 'rx="2"') + box(146, 107, 28, 4, '#b9cdbd', 'rx="2"'),
  // the tin sign that hangs at every gate
  tolet: (dark) =>
    line('M-20-8H178', dark ? '#9fb4c8' : '#39424a', 5) + line('M34-6 30 14M166-6 170 14', dark ? '#9fb4c8' : '#39424a', 2, 'stroke-dasharray="4 3"') + box(3, 17, 200, 104, '#06283d', 'rx="6" opacity=".35"') +
    box(0, 13, 200, 104, '#f4f1e4', 'rx="6"') + box(5, 18, 190, 94, '#15618f', 'rx="3"') + box(9, 22, 182, 86, 'none', 'rx="2" stroke="#f4f1e4" stroke-width="1.5"') +
    dot(30, 16, 2.4, '#8b5a3a') + dot(170, 16, 2.4, '#8b5a3a') + path('M194 112l-15 1q7-4 8-12l7-5zM6 19h13q-6 3-7 10l-6 4z', '#a86a42', 'opacity=".75"') +
    at(162, 62, path('M-17 2 0-14 17 2v19h-34z', 'none', 'stroke="#f4f1e4" stroke-width="2.6" stroke-linejoin="round"') + box(-5, 6, 10, 15, '#ffc23d')),
  // a shop sign with bulbs
  ai: () =>
    box(3, 15, 200, 106, '#2d0a1a', 'rx="14" opacity=".4"') + box(0, 11, 200, 106, '#ffc23d', 'rx="14"') + box(4, 15, 192, 98, '#7d1c46', 'rx="11"') + box(15, 26, 170, 76, '#a82d5f', 'rx="6"') +
    many(13, (i) => bulb(i, 14 + i * 14.3, 20.5) + bulb(i + 1, 14 + i * 14.3, 107.5)) + many(5, (i) => bulb(i + 1, 9.6, 35 + i * 14.5) + bulb(i, 190.4, 35 + i * 14.5)) +
    at(160, 54, path('M-17-12h34q5 0 5 5v15q0 5-5 5H-3l-9 9v-9h-5q-5 0-5-5V-7q0-5 5-5z', '#fff0c9') + many(3, (i) => dot(-9 + i * 9, 0.5, 2.6, '#7d1c46'))),
  // a brown paper price tag on a string
  points: () => {
    const shape = 'M0 20q0-8 8-8H158q5 0 8 4l33 42q3 5 0 10l-33 44q-3 4-8 4H8q-8 0-8-8z'
    return path(shape, '#3a2200', 'transform="translate(2 4)" opacity=".3"') + path(shape, '#e2b877') + path('M6 24q0-6 6-6H155q4 0 6 3l30 39q2 3 0 6l-30 41q-2 3-6 3H12q-6 0-6-6z', 'none', 'stroke="#9a6a2c" stroke-width="1.5" stroke-dasharray="5 4"') +
      dot(176, 63, 9, '#9a6a2c') + dot(176, 63, 5, '#5b3417') + line('M176 63C192 54 200 34 190 20S196-2 206-3', '#a5281a', 2.4)
  },
}

const stars = (fill: string) => many(34, (i) => dot(((i * 97) % 760) - 180, ((i * 53) % 190) - 20, i % 5 ? 0.9 : 1.7, fill, 'opacity=".75"'))
const hills = (y: number, h: number, fill: string, shift: number) => path(`M-200 400V${y}${many(6, (i) => `q${70}-${h + ((i * 37 + shift) % 30)} 140 0`)}V400z`, fill)

// [the street, more of the same for wide windows, the figure]. The sun stays below the line of words (y 134).
const SCENE: Record<SceneId, (t: Tones, dark: boolean) => [string, string, string]> = {
  help: (t, d) => [dot(330, 164, 26, t.sun) + row(FAR, t.far, 0) + row(MID, t.mid, 20) + palm(386, GROUND, 104, t.near) + palm(-40, GROUND, 120, t.near) + palm(520, GROUND, 110, t.near), '', at(250, 306, rickshaw(t, d))],
  games: (t, d) => [
    dot(356, 160, 22, t.sun) + row(FAR, t.far, 50) + many(7, (i) => at(-170 + i * 116, GROUND, path('M-44 2 0-62 44 2z', t.mid) + path('M-15 2 0-62 15 2z', mix(t.mid, t.sky, 0.45)) + line('M0-62v-12', t.mid, 2) + path('M0-75l14 5-14 5z', t.mid))),
    '',
    at(312, 206, ferris(t, d)),
  ],
  events: (t) => [dot(320, 168, 30, t.sun) + hills(236, 70, t.far, 0) + hills(262, 46, t.mid, 11) + hills(290, 26, t.near, 21) + palm(262, 292, 62, t.ground) + palm(-60, 292, 80, t.ground) + palm(480, 292, 80, t.ground), '', at(312, 312, bus(t))],
  jobs: (t, d) => [dot(242, 160, 20, t.sun) + row(FAR, t.far, 30) + row(MID, t.mid, 64), at(560, GROUND, towers(t, d)) + at(-90, GROUND, towers(t, d)), at(296, GROUND, towers(t, d))],
  tolet: (t, d) => [dot(352, 162, 24, t.sun) + row(MID.map(([w, h, x]) => [w, h + 34, x] as House), t.far, 12) + row(MID, t.mid, 44), at(520, GROUND, homes(t, d)) + at(-80, GROUND, homes(t, d)), at(296, GROUND, homes(t, d))],
  ai: (t, d) => [
    dot(344, 164, 24, t.sun) + row(FAR.map(([w, h, x]) => [w, h * 0.62, x] as House), t.far, 0, 262) + row(MID.map(([w, h, x]) => [w, h * 0.46, x] as House), t.mid, 30, 264) +
    box(-200, 262, 820, 60, t.near) + many(9, (i) => line(`M${-170 + i * 88} ${274 + (i % 3) * 8}q9-4 18 0t18 0 18 0`, mix(t.near, '#ffffff', 0.32), 1.8)),
    '',
    at(304, 292, mv('rock', 0, 0, boat(t, d))),
  ],
  points: (t, d) => [
    dot(290, 160, 20, t.sun) + row(FAR, t.far, 74) + row(MID, t.mid, 8) +
    line('M-200 158q70 24 140 0t140 0 140 0 140 0 140 0', d ? t.near : mix(t.near, '#3a2200', 0.3), 1.6) + many(20, (i) => path(`M${-192 + i * 35} ${164 + Math.sin(i * 1.57) * 5}h13l-6.5 14z`, ['#d63c28', '#0b7770', '#fff6e3', '#1a76ab'][i % 4])),
    at(540, 304, stall(d)) + at(-100, 304, stall(d)), at(312, 304, stall(d)),
  ],
}

/** The street as SVG text, without figure and panel. `above`: the height of the phone's own status bar, which gets more sky. */
export function scene(id: SceneId, dark: boolean, width: number, above = 0) {
  const t = tones(id, dark)
  const left = leftEdge(width)
  const [back, more] = SCENE[id](t, dark)
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${STAGE_H + above}" viewBox="${left} ${-above} ${width} ${STAGE_H + above}">` +
    `<defs><linearGradient id="s" gradientUnits="userSpaceOnUse" x1="0" y1="60" x2="0" y2="280"><stop stop-color="${t.sky}"/><stop offset="1" stop-color="${t.low}"/></linearGradient></defs>` +
    box(-220, -200, 860, 620, 'url(#s)') + (dark ? stars('#fff6e3') : '') + back + box(-220, GROUND, 860, 120, t.ground) + more + '</svg>'
  )
}
/** What moves in front of the street. Houses come out of the ground, so they are cut off at its edge. */
export const figure = (id: SceneId, dark: boolean) =>
  `<svg width="414" height="${id === 'points' ? 306 : id === 'jobs' || id === 'tolet' ? GROUND + 2 : 320}" aria-hidden="true"><g class="mv-in">${SCENE[id](tones(id, dark), dark)[2]}</g></svg>`
export const panel = (id: SceneId, dark: boolean) => `<svg width="200" height="124" aria-hidden="true">${PANELS[id](dark)}</svg>`
/** the scenery is wider than a phone: on a wider window it shows more on both sides, and the panel moves along */
export const leftEdge = (width: number) => (width > 414 ? Math.round((414 - width) / 2) : 0)
