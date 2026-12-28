// What can be added to a post or story besides words and photos: a place, tagged people, an event, a photo
// filter and things placed on a story. The database checks all of it again (20261229100000_post_extras.sql).
export type EventKind = 'tour' | 'game' | 'date' | 'help' | 'job' | 'to_let' | 'tuition'
export type PostEvent = { kind: EventKind; ref?: string; title: string; at?: string; place?: string }
// x, y: a part of the stage; s: size; r: turned by so many degrees; v: its words; c: colour; f: way of writing (STYLES);
// o: the answers of a poll; a: the day and time of a countdown (Dhaka); p: the lines of a drawing
export type Overlay = { t: 'text' | 'sticker' | 'location' | 'people' | 'event' | 'poll' | 'question' | 'countdown' | 'pen'; x: number; y: number; s: number; r?: number; v?: string; c?: string; f?: string; o?: string[]; a?: string; p?: PenLine[] }
export type PenLine = { c: string; w: 1 | 2 | 3; d: string } // d: "x y x y ...", from 0 to 1000 of the stage
/** a song from our own list of free music, and the part of it that plays (from, len: seconds; own: the video keeps its sound, the opposite of `mute`) */
export type Song = { id: number; title: string; artist: string; licence: string; licence_url: string; page: string; mp3: string; seconds?: number }
export type SongPart = Song & { from: number; len: number; own?: boolean }
export type Extras = {
  blur?: string // the AI marked it: people see it after a tap (BLUR says why)
  checked?: string; location?: string; filter?: string; event?: PostEvent; overlays?: Overlay[]
  look?: string // how the photos are laid out (LOOKS)
  places?: string[] // one for each photo or video, '' when it has none
  song?: SongPart
  mute?: boolean // the videos go up without their own sound
  fit?: 'fill' | 'whole' // a story's photo or video: over the whole stage, or all of it with its edges
}
/** the videos of this post or story have no sound of their own (stories from before `mute` only say it with the song) */
export const isQuiet = (x?: Extras) => Boolean(x?.mute || (x?.song && x.song.own === false))
export type Tagged = { id: string; name: string; avatar?: string | null; shook?: boolean }
export type Social = { mentions: Tagged[]; going: number; im_going: boolean; card?: Card | null; story?: StoryState }
/** the poll and the question of a story: my vote, the sums (only after voting, or on my own story), whether I answered */
export type StoryState = { voted?: number; votes?: number[]; answered?: boolean }
/** what the card in a post shows, read from the real row each time (event_card in the database) */
export type Card = {
  state: 'closed' | 'member' | 'asked' | 'join' | 'ask' | 'mine' | 'open' | 'members'
  title?: string; at?: string; type?: string; place?: string; by?: string; pay?: string; rent?: number; community?: string
}

/** why a post is blurred until somebody taps it; the names come from the AI check (_shared/postCheck.ts) */
export const BLUR: Record<string, string> = {
  politics: 'Politics', abuse: 'May hurt or shame someone', sexual: 'Sexual content', violence: 'Violence', self_harm: 'About hurting oneself',
  scam_spam: 'Looks like spam or a scam', private_info: 'May show private details', illegal: 'About illegal things', unchecked: 'Could not be checked', other: 'May not suit everyone',
}
export const blurWhy = (why: string) => BLUR[why] ?? BLUR.other

export const FILTERS = [
  { id: '', label: 'None', css: '' },
  { id: 'warm', label: 'Warm', css: 'sepia(0.3) saturate(1.25)' },
  { id: 'cool', label: 'Cool', css: 'hue-rotate(12deg) saturate(1.1) brightness(1.03)' },
  { id: 'mono', label: 'Mono', css: 'grayscale(1) contrast(1.05)' },
  { id: 'faded', label: 'Faded', css: 'contrast(0.82) brightness(1.12) saturate(0.8)' },
  { id: 'vivid', label: 'Vivid', css: 'saturate(1.45) contrast(1.08)' },
]
export const filterCss = (id?: string) => FILTERS.find((f) => f.id === id)?.css || undefined

// ways to show the photos and videos of a post (MediaLook.tsx); one: works for a single file, many: for two or more
export const LOOKS = [
  { id: '', label: 'Mosaic', one: true, many: true },
  { id: 'swipe', label: 'Swipe', many: true },
  { id: 'pile', label: 'Pile', many: true },
  { id: 'ribbon', label: 'Ribbon', one: true, many: true },
  { id: 'kite', label: 'Kite', many: true },
  { id: 'marigold', label: 'Marigold', many: true },
  { id: 'fan', label: 'Fan', many: true },
  { id: 'stairs', label: 'Stairs', many: true },
  { id: 'weave', label: 'Weave', many: true },
  { id: 'tape', label: 'Scrapbook', one: true, many: true },
  { id: 'film', label: 'Film', one: true, many: true },
  { id: 'ticket', label: 'Ticket', one: true },
] as const satisfies { id: string; label: string; one?: boolean; many?: boolean }[]
export const looksFor = (files: number) => LOOKS.filter((l) => (files > 1 ? 'many' in l : 'one' in l))

export const TEXT_COLOURS: Record<string, string> = { white: '#ffffff', ink: '#08090b', teal: '#0f5e58', coral: '#e8583b', gold: '#f2b53a' }

// our own stickers: a lucide icon, a word and a small motion (stories.css)
export const STICKERS = [
  'lets-go', 'study', 'food', 'game', 'tea', 'rain', 'happy', 'help', 'morning', 'night', 'thanks', 'best-wishes', 'exam', 'on-the-way', 'cricket', 'football',
  'music', 'photo', 'jam', 'home',
] as const
// ways of writing words on a story (stories.css)
export const STYLES = [{ id: 'plain', label: 'Plain' }, { id: 'label', label: 'Label' }, { id: 'outline', label: 'Outline' }, { id: 'book', label: 'Book' }, { id: 'typed', label: 'Typed' }] as const
// one a day, the same for everybody
export const PROMPTS = [
  'What made you smile today?', 'The best cha near you?', 'A place you want to see this year?', 'What are you reading?', 'Show your study table', 'A song you cannot stop playing?', 'What did you eat today?',
  'Who helped you this week?', 'The view from your window', 'One thing you learned today', 'Your favourite rainy day food?', 'A skill you can teach?', 'Your way to campus', 'The oldest photo on your phone',
  'What would you do with a free day?', 'Your favourite corner of the city?', 'A small win today', 'Which word do you use too much?', 'Something you made yourself', 'Sunrise or sunset?', 'What do you miss from school?',
]
export const promptOf = (day: string) => PROMPTS[Math.floor(Date.parse(day) / 86_400_000) % PROMPTS.length]

/** Cut text into plain pieces, https links and #hashtags, in order. */
export function textParts(text: string) {
  return text.split(/(https?:\/\/[^\s]+|#[A-Za-z0-9_ঀ-৿]{2,30})/g).filter(Boolean)
}

/** Keep a placed thing on the stage and at a sensible size. */
export function clampOverlay(o: Overlay): Overlay {
  const c = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n * 1000) / 1000))
  const r = c(((((o.r ?? 0) + 180) % 360) + 360) % 360 - 180, -180, 180)
  return { ...o, x: c(o.x, 0, 1), y: c(o.y, 0, 1), s: c(o.s, 0.5, 3), ...(o.r === undefined ? {} : { r }) }
}

type Spot = { x: number; y: number } // pixels
/** Two fingers: how much bigger, and turned how far, since they came down. Nearly straight becomes straight. */
export function twoFingers(start: { s: number; r?: number }, before: [Spot, Spot], now: [Spot, Spot]): { s: number; r: number } {
  const wide = ([a, b]: [Spot, Spot]) => Math.hypot(b.x - a.x, b.y - a.y) || 1
  const angle = ([a, b]: [Spot, Spot]) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
  const r = (start.r ?? 0) + angle(now) - angle(before)
  const straight = Math.round(r / 90) * 90
  return { s: (start.s * wide(now)) / wide(before), r: Math.abs(r - straight) < 4 ? straight : r }
}
/** One finger: the middle of the stage pulls a little, and says so (the lines the editor shows). */
export function pullToMiddle(x: number, y: number): Spot & { midX: boolean; midY: boolean } {
  const midX = Math.abs(x - 0.5) < 0.02, midY = Math.abs(y - 0.5) < 0.012
  return { x: midX ? 0.5 : x, y: midY ? 0.5 : y, midX, midY }
}

/** Points of a finger (0 to 1 of the stage) as a short text; points that say nothing new are left out. */
export function penLine(points: Spot[]): string {
  const kept: Spot[] = []
  for (const [i, p] of points.entries()) {
    const at = { x: Math.round(Math.min(1, Math.max(0, p.x)) * 1000), y: Math.round(Math.min(1, Math.max(0, p.y)) * 1000) }
    const last = kept.at(-1)
    if (!last || Math.hypot(at.x - last.x, at.y - last.y) >= 7 || i === points.length - 1) kept.push(at)
  }
  if (kept.length === 1) kept.push(kept[0]) // a dot
  return kept.map((p) => `${p.x} ${p.y}`).join(' ')
}
export const PEN_ROOM = 9000 // letters: what a drawing may take (the database allows 16000 for everything on a story)
export const penSize = (lines: PenLine[]) => lines.reduce((n, l) => n + l.d.length + 24, 0)

/** Whole days, hours and minutes until a day and time in Dhaka; null when it has come. */
export function timeLeft(at: string, now = Date.now()): { d: number; h: number; m: number } | null {
  const m = Math.ceil((Date.parse(`${at}:00+06:00`) - now) / 60_000)
  return m > 0 ? { d: Math.floor(m / 1440), h: Math.floor((m % 1440) / 60), m: m % 60 } : null
}
/** What is missing on a story before it can go up. */
export function overlayProblem(o: Overlay): string | null {
  if (o.t === 'poll' && (!o.v?.trim() || (o.o ?? []).filter((x) => x.trim()).length < 2)) return 'The poll needs a question and two answers.'
  if (o.t === 'question' && !o.v?.trim()) return 'Write your question first.'
  if (o.t === 'countdown' && (!o.v?.trim() || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(o.a ?? '') || !timeLeft(o.a!))) return 'The countdown needs a name and a time that is still to come.'
  return null
}

/** Nothing chosen: nothing to save. */
export const hasExtras = (e: Extras, tagged: Tagged[]) => tagged.length > 0 || Object.values(e).some((v) => (Array.isArray(v) ? v.length > 0 : Boolean(v)))
