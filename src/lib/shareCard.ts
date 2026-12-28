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

export async function shareCard(kind: keyof typeof CARD, title: string, under: string[]): Promise<File> {
  await document.fonts.ready
  const [W, H] = [1080, 1920]
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H })
  const g = c.getContext('2d')!
  g.fillStyle = CARD[kind].colour
  g.fillRect(0, 0, W, H)
  const font = (size: number, weight: number) => (g.font = `${weight} ${size}px ${FONT}`)
  const fits = (s: string) => g.measureText(s).width <= W - 180
  g.fillStyle = '#ffd48a'
  font(46, 600)
  g.fillText(t(CARD[kind].label), 90, 520)
  g.fillStyle = '#ffffff'
  font(112, 700)
  let y = 520
  for (const line of wrap(title, fits, 5)) g.fillText(line, 90, (y += 128))
  y += 30
  font(48, 500)
  for (const line of under.filter(Boolean).flatMap((u) => wrap(u, fits, 2)).slice(0, 4)) g.fillText(line, 90, (y += 70))
  const low = H - 250
  for (const [i, color] of ['#e0532f', '#ffc247', '#fff8e8'].entries()) {
    g.fillStyle = color
    g.beginPath()
    g.moveTo(0, low + i * 18)
    g.bezierCurveTo(W * 0.3, low - 60 + i * 18, W * 0.62, low + 80 + i * 18, W, low + i * 18)
    g.lineTo(W, H)
    g.lineTo(0, H)
    g.fill()
  }
  g.fillStyle = '#17324d'
  font(44, 650)
  g.fillText(t('Haatmilao'), 90, H - 90)
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.92))
  if (!blob) throw new Error(t('Could not make the picture. Try again.'))
  return new File([blob], 'card.jpg', { type: 'image/jpeg' })
}
