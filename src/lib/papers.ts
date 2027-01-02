// Backgrounds for words: our own drawings, any plain colour ("#rrggbb") or, in a post, the author's photo ("photo").
// The same drawing is the background of a post (CSS) and the picture of a story (paperFile). Nothing is loaded for it.
export const PAPER_LETTERS = 280 // longer words are easier to read as a normal post
const PAPER_LINES = 10

const WHITE = '#ffffff', INK = '#000000' // true black: on a middle colour a softer one is too weak
type Paper = { id: string; label: string; colour: string; ink: 'white' | 'ink'; art: (h: number) => string } // 600 wide, h high

const many = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('')
/** the same "chance" every time, so a picture never changes */
const luck = (i: number, k: number) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x) }
const flower = (x: number, y: number, r: number, petal: string, heart: string) =>
  `<g transform="translate(${x} ${y})">${many(8, (i) => `<ellipse cy="${-r * 0.62}" rx="${r * 0.24}" ry="${r * 0.4}" fill="${petal}" transform="rotate(${i * 45})"/>`)}<circle r="${r * 0.26}" fill="${heart}"/></g>`
/** the same thing in all four corners, turned to the middle */
const corners = (h: number, one: string) => `<g>${one}</g><g transform="translate(600 0) scale(-1 1)">${one}</g><g transform="translate(0 ${h}) scale(1 -1)">${one}</g><g transform="translate(600 ${h}) scale(-1 -1)">${one}</g>`
const wave = (y: number, high: number, fill: string, h: number) => `<path d="M0 ${y}C150 ${y - high} 300 ${y + high} 600 ${y - high / 3}V${h}H0Z" fill="${fill}"/>`

export const PAPERS: Paper[] = [
  { id: 'rickshaw', label: 'Rickshaw', colour: '#a8321c', ink: 'white', art: (h) =>
    `<rect x="22" y="22" width="556" height="${h - 44}" fill="none" stroke="#ffc247" stroke-width="5"/><rect x="34" y="34" width="532" height="${h - 68}" fill="none" stroke="#fff8e8" stroke-width="2" stroke-dasharray="2 10" stroke-linecap="round"/>` +
    corners(h, `<path d="M22 130Q60 120 74 74Q120 60 130 22H22Z" fill="#0b6f65" stroke="#ffc247" stroke-width="4"/>${flower(56, 56, 34, '#ffc247', '#fff8e8')}`) },
  { id: 'khata', label: 'Notebook', colour: '#fffaf0', ink: 'ink', art: (h) =>
    many(Math.floor((h - 60) / 40), (i) => `<path d="M0 ${70 + i * 40}H600" stroke="#b9d3de" stroke-width="1.5"/>`) + `<path d="M58 0V${h}M64 0V${h}" stroke="#e0907c" stroke-width="1.5"/>` + many(3, (i) => `<circle cx="28" cy="${h * (0.2 + i * 0.3)}" r="9" fill="#d9cdb8"/>`) },
  { id: 'nakshi', label: 'Nakshi kantha', colour: '#fff3dc', ink: 'ink', art: (h) =>
    many(4, (i) => `<rect x="${20 + i * 11}" y="${20 + i * 11}" width="${560 - i * 22}" height="${h - 40 - i * 22}" fill="none" stroke="${['#b93a22', '#0b6f65', '#e0a020', '#b93a22'][i]}" stroke-width="3" stroke-dasharray="12 8" stroke-dashoffset="${i * 7}"/>`) +
    corners(h, `<circle cx="74" cy="74" r="50" fill="#fff3dc"/>${flower(74, 74, 44, '#b93a22', '#e0a020')}`) },
  { id: 'alpona', label: 'Alpona', colour: '#0b5a52', ink: 'white', art: (h) =>
    corners(h, `<g fill="none" stroke="#fff8e8" stroke-width="4" stroke-linecap="round"><path d="M0 150A150 150 0 0 0 150 0M0 122A122 122 0 0 0 122 0M0 62A62 62 0 0 0 62 0"/></g>${many(5, (i) => { const a = (i * 2 + 1) * 9 * Math.PI / 180; return `<ellipse cx="${92 * Math.cos(a)}" cy="${92 * Math.sin(a)}" rx="20" ry="8" fill="#ffc247" transform="rotate(${(i * 2 + 1) * 9} ${92 * Math.cos(a)} ${92 * Math.sin(a)})"/><circle cx="${168 * Math.cos(a)}" cy="${168 * Math.sin(a)}" r="6" fill="#fff8e8"/>` })}`) },
  { id: 'rain', label: 'Rain', colour: '#1f5673', ink: 'white', art: (h) =>
    many(Math.round(h / 9), (i) => { const x = luck(i, 1) * 640, y = luck(i, 2) * h * 0.9, l = 16 + luck(i, 3) * 26; return `<path d="M${x} ${y}l${-l * 0.3} ${l}" stroke="#cfe6ee" stroke-opacity="${0.14 + luck(i, 4) * 0.2}" stroke-width="2.5" stroke-linecap="round"/>` }) +
    wave(h - 54, 14, '#174459', h) + many(5, (i) => `<ellipse cx="${60 + i * 120}" cy="${h - 24 + (i % 2) * 9}" rx="${24 + (i % 3) * 8}" ry="5" fill="none" stroke="#cfe6ee" stroke-opacity=".55" stroke-width="2"/>`) },
  { id: 'night', label: 'City night', colour: '#17324d', ink: 'white', art: (h) =>
    many(Math.round(h / 22), (i) => `<circle cx="${luck(i, 5) * 600}" cy="${luck(i, 6) * h * 0.3}" r="${1 + luck(i, 7) * 1.8}" fill="#fff8e8" fill-opacity=".7"/>`) + `<circle cx="512" cy="78" r="34" fill="#ffe1a0"/><circle cx="498" cy="70" r="30" fill="#17324d"/>` +
    many(9, (i) => { const x = i * 68 - 6, t = 40 + luck(i, 8) * 52; return `<path d="M${x} ${h}V${h - t}H${x + 60}V${h}Z" fill="#0c1f31"/>${many(4, (k) => luck(i * 4 + k, 9) > 0.45 ? `<rect x="${x + 12 + (k % 2) * 24}" y="${h - t + 12 + (k >> 1) * 18}" width="9" height="10" fill="#ffc247"/>` : '')}` }) },
  { id: 'mustard', label: 'Mustard field', colour: '#ffd15c', ink: 'ink', art: (h) =>
    wave(h - 70, 16, '#8fae3c', h) + wave(h - 44, 12, '#5d8a35', h) + many(26, (i) => { const x = 12 + i * 23.5, y = h - 46 - luck(i, 10) * 42; return `<path d="M${x} ${h}V${y}" stroke="#3f6b2a" stroke-width="3"/>${flower(x, y, 15, '#fff3a8', '#e08a00')}` }) },
  { id: 'river', label: 'River', colour: '#d3ebe4', ink: 'ink', art: (h) =>
    `<circle cx="96" cy="88" r="36" fill="#f08a5d"/>` + wave(h - 78, 12, '#8cc7bb', h) + `<path d="M330 ${h - 74}q84 34 168 0q-26 40-84 40t-84-40Z" fill="#5b3a22"/><path d="M408 ${h - 64}V${h - 168}q52 40 50 96Z" fill="#e0532f"/>` + wave(h - 42, 12, '#4f9f91', h) },
]

export const isColour = (id: string) => /^#[0-9a-f]{6}$/.test(id)
/** black or white words: whichever can be read better on this colour */
export function inkOn(hex: string): 'white' | 'ink' {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? 'ink' : 'white'
}
/** The background with this name, or null when this version of the app does not know it. */
export function paperOf(id?: string): { ink: 'white' | 'ink'; letters: string; svg: (h: number) => string } | null {
  const p = PAPERS.find((x) => x.id === id)
  const colour = p?.colour ?? (id && isColour(id) ? id : '')
  if (!colour) return null
  const ink = p?.ink ?? inkOn(colour)
  return { ink, letters: ink === 'ink' ? INK : WHITE, svg: (h) => `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="${h}" viewBox="0 0 600 ${h}" preserveAspectRatio="xMidYMid slice"><rect width="600" height="${h}" fill="${colour}"/>${p?.art(h) ?? ''}</svg>` }
}
export const paperUrl = (id: string, h = 600) => `data:image/svg+xml,${encodeURIComponent(paperOf(id)?.svg(h) ?? '')}`

/** Few enough words, and nothing else in the post: then they stand on their background. Otherwise it is a normal post. */
export const onPaper = (id: string | undefined, text: string, files: { kind: string }[]) =>
  Boolean(id && text.trim()) && text.length <= PAPER_LETTERS && text.split('\n').length <= PAPER_LINES &&
  (id === 'photo' ? files.length === 1 && files[0].kind === 'photo' : files.length === 0 && Boolean(paperOf(id)))

/** A story needs a picture: the background alone, 1080 x 1920. The words lie on it and can be moved. */
export async function paperFile(id: string): Promise<File> {
  const img = new Image()
  img.src = paperUrl(id, 1066.67)
  await img.decode()
  const c = Object.assign(document.createElement('canvas'), { width: 1080, height: 1920 })
  c.getContext('2d')!.drawImage(img, 0, 0, 1080, 1920)
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.92))
  if (!blob) throw new Error('Could not make the picture. Try again.')
  return new File([blob], 'words.jpg', { type: 'image/jpeg' })
}
