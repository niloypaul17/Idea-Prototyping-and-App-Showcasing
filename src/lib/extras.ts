// What can be added to a post or story besides words and photos: a place, tagged people, an event, a photo
// filter and things placed on a story. The database checks all of it again (20261229100000_post_extras.sql).
export type EventKind = 'tour' | 'game' | 'date'
export type PostEvent = { kind: EventKind; ref?: string; title: string; at?: string; place?: string }
export type Overlay = { t: 'text' | 'sticker' | 'location' | 'people' | 'event'; x: number; y: number; s: number; v?: string; c?: string }
export type Extras = { checked?: string; location?: string; filter?: string; event?: PostEvent; overlays?: Overlay[] }
export type Tagged = { id: string; name: string }
export type Social = { mentions: Tagged[]; going: number; im_going: boolean; tour: 'member' | 'asked' | 'none' | null }

export const FILTERS = [
  { id: '', label: 'None', css: '' },
  { id: 'warm', label: 'Warm', css: 'sepia(0.3) saturate(1.25)' },
  { id: 'cool', label: 'Cool', css: 'hue-rotate(12deg) saturate(1.1) brightness(1.03)' },
  { id: 'mono', label: 'Mono', css: 'grayscale(1) contrast(1.05)' },
  { id: 'faded', label: 'Faded', css: 'contrast(0.82) brightness(1.12) saturate(0.8)' },
  { id: 'vivid', label: 'Vivid', css: 'saturate(1.45) contrast(1.08)' },
]
export const filterCss = (id?: string) => FILTERS.find((f) => f.id === id)?.css || undefined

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
