// What can be added to a post or story besides words and photos: a place, tagged people, an event, a photo
// filter and things placed on a story. The database checks all of it again (20261229100000_post_extras.sql).
export type EventKind = 'tour' | 'game' | 'date' | 'help' | 'job' | 'to_let'
export type PostEvent = { kind: EventKind; ref?: string; title: string; at?: string; place?: string }
export type Overlay = { t: 'text' | 'sticker' | 'location' | 'people' | 'event'; x: number; y: number; s: number; v?: string; c?: string }
/** a song from our own list of free music, and the part of it that plays (from, len: seconds; own: the video keeps its sound, the opposite of `mute`) */
export type Song = { id: number; title: string; artist: string; licence: string; licence_url: string; page: string; mp3: string; seconds?: number }
export type SongPart = Song & { from: number; len: number; own?: boolean }
export type Extras = {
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
export type Social = { mentions: Tagged[]; going: number; im_going: boolean; card?: Card | null }
/** what the card in a post shows, read from the real row each time (event_card in the database) */
export type Card = {
  state: 'closed' | 'member' | 'asked' | 'join' | 'ask' | 'mine' | 'open' | 'members'
  title?: string; at?: string; type?: string; place?: string; by?: string; pay?: string; rent?: number; community?: string
}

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
export const STICKERS = ['lets-go', 'study', 'food', 'game', 'tea', 'rain', 'happy', 'help'] as const

/** Cut text into plain pieces, https links and #hashtags, in order. */
export function textParts(text: string) {
  return text.split(/(https?:\/\/[^\s]+|#[A-Za-z0-9_ঀ-৿]{2,30})/g).filter(Boolean)
}

/** Keep a placed thing on the stage and at a sensible size. */
export function clampOverlay(o: Overlay): Overlay {
  const c = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n * 1000) / 1000))
  return { ...o, x: c(o.x, 0, 1), y: c(o.y, 0, 1), s: c(o.s, 0.5, 3) }
}

/** Nothing chosen: nothing to save. */
export const hasExtras = (e: Extras, tagged: Tagged[]) => tagged.length > 0 || Object.values(e).some((v) => (Array.isArray(v) ? v.length > 0 : Boolean(v)))
