// The picture of a story that shares something from the app (a request, an event, a job, a room, a game): a colour, the
// name in big letters and the app's three waves, 1080 x 1920. Drawn here, nothing is loaded.
import type { EventKind } from './extras'
import { t } from './i18n.ts'

const FONT = '"Inter Tight Variable", "Anek Bangla Variable", system-ui, sans-serif'
export const CARD: Record<Exclude<EventKind, 'date'>, { label: string; colour: string }> = {
  help: { label: 'Help', colour: '#b93a22' },
  tour: { label: 'Event', colour: '#0b6f65' },
  job: { label: 'Job', colour: '#2a6b3f' },
  to_let: { label: 'To-let', colour: '#1a5f8a' },
  tuition: { label: 'Tuition', colour: '#17324d' },
  game: { label: 'Game', colour: '#8a5200' },
}

/** Breaks words into lines that fit; a word longer than a line is cut. */
export function wrap(text: string, fits: (s: string) => boolean, most: number): string[] {
  const lines: string[] = []
  let now = ''
  const words = text.split(/\s+/).filter(Boolean)
  for (const [i, word] of words.entries()) {
    const next = now ? `${now} ${word}` : word
    if (fits(next)) now = next
    else {
      if (now) lines.push(now)
      now = word
      while (!fits(now) && now.length > 1) now = `${[...now.replace(/…$/, '')].slice(0, -1).join('')}…`
    }
    if (lines.length === most) return [...lines.slice(0, -1), `${lines[most - 1]}…`]
    if (i === words.length - 1) lines.push(now)
  }
  return lines
}

export type CardWords = { kind: keyof typeof CARD; title: string; under: string[]; photo?: string }
export type CardStyle = { look: 'waves' | 'light' | 'frame' | 'photo'; colour: string }
export const CARD_LOOKS: { id: CardStyle['look']; label: string }[] = [
  { id: 'waves', label: 'Waves' },
  { id: 'light', label: 'Light' },
  { id: 'frame', label: 'Frame' },
  { id: 'photo', label: 'Picture' },
]
/** All dark enough for white words on them, and for themselves as words on the light card. */
export const CARD_COLOURS = [
  { hex: '#8a5200', label: 'Brown' },
  { hex: '#b93a22', label: 'Red' },
  { hex: '#0b6f65', label: 'Teal' },
  { hex: '#2a6b3f', label: 'Green' },
  { hex: '#1a5f8a', label: 'Blue' },
  { hex: '#17324d', label: 'Dark blue' },
]

async function picture(url: string) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(t('Could not make the picture. Try again.'))
  return createImageBitmap(await r.blob())
}

export async function shareCard({ kind, title, under, photo }: CardWords, style: CardStyle = { look: 'waves', colour: CARD[kind].colour }): Promise<File> {
  await document.fonts.ready
  const [W, H] = [1080, 1920]
  const { look, colour } = style
  const light = look === 'light'
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H })
  const g = c.getContext('2d')!
  g.fillStyle = light ? '#fff8e8' : colour
  g.fillRect(0, 0, W, H)
  const font = (size: number, weight: number) => (g.font = `${weight} ${size}px ${FONT}`)
  const fits = (s: string) => g.measureText(s).width <= W - 180
  let y = 520
  if (look === 'photo' && photo) {
    // the picture over the whole width, the words under it
    const pic = await picture(photo)
    const [w, h] = [W, 720]
    const k = Math.max(w / pic.width, h / pic.height)
    g.drawImage(pic, (pic.width - w / k) / 2, (pic.height - h / k) / 2, w / k, h / k, 0, 230, w, h)
    pic.close()
    y = 1060
  }
  if (look === 'frame') {
    g.strokeStyle = '#ffd48a'
    g.lineWidth = 6
    g.strokeRect(45, 230, W - 90, H - 560)
  }
  g.fillStyle = light ? '#5b4a33' : '#ffd48a'
  font(46, 600)
  g.fillText(t(CARD[kind].label), 90, y)
  g.fillStyle = light ? colour : '#ffffff'
  font(112, 700)
  for (const line of wrap(title, fits, look === 'photo' ? 2 : 5)) g.fillText(line, 90, (y += 128))
  y += 30
  if (light) g.fillStyle = '#17324d'
  font(48, 500)
  for (const line of under.filter(Boolean).flatMap((u) => wrap(u, fits, 2)).slice(0, look === 'photo' ? 2 : 4)) g.fillText(line, 90, (y += 70))
  const low = H - 250
  if (look !== 'frame') {
    for (const [i, color] of (light ? ['#ffc247', '#e0532f', colour] : ['#e0532f', '#ffc247', '#fff8e8']).entries()) {
      g.fillStyle = color
      g.beginPath()
      g.moveTo(0, low + i * 18)
      g.bezierCurveTo(W * 0.3, low - 60 + i * 18, W * 0.62, low + 80 + i * 18, W, low + i * 18)
      g.lineTo(W, H)
      g.lineTo(0, H)
      g.fill()
    }
  }
  g.fillStyle = light || look === 'frame' ? '#ffffff' : '#17324d'
  font(44, 650)
  g.fillText(t('Haatmilao'), 90, H - 90)
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.92))
  if (!blob) throw new Error(t('Could not make the picture. Try again.'))
  return new File([blob], 'card.jpg', { type: 'image/jpeg' })
}
