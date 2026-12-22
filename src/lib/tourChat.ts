// Tour chat helpers, no React (tested in tests/tourChat.test.ts):
//   handles      @mitu for each member (made unique when two share a first name)
//   mentions     what is being typed after @, suggestions, putting the chosen one in, finding them
//   AI messages  "[[show:map]]" at the end of a Haatmilao AI message becomes a button

import type { ChatPayload } from './e2ee.ts'
import type { GameKind, Move } from './chatGames.ts'
import type { ReactionKind } from './feed.ts'

export type Person = { id: string; name: string }
export type MentionOption = { id: string | null; handle: string; label: string; kind: 'person' | 'everyone' | 'ai' }

export const AI_HANDLE = 'haatmilaoai'
export const ALL_HANDLE = 'everyone'
export const TOUR_TABS = ['chat', 'plan', 'check', 'costs', 'map', 'files', 'people', 'guests', 'food', 'tasks', 'links'] as const
export type TourTabId = (typeof TOUR_TABS)[number]

const clean = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9ঀ-৿]/g, '')

/** id -> handle: the first name, or the whole name without spaces when two people share it. */
export function handlesFor(people: Person[]): Map<string, string> {
  const first = (p: Person) => clean(p.name.split(' ')[0] ?? '') || 'member'
  const count = new Map<string, number>()
  for (const p of people) count.set(first(p), (count.get(first(p)) ?? 0) + 1)
  const out = new Map<string, string>()
  for (const p of people) {
    let h = count.get(first(p))! > 1 ? clean(p.name) || first(p) : first(p)
    while ([...out.values()].includes(h)) h += '1'
    out.set(p.id, h)
  }
  return out
}

/** The word typed after @ right before the cursor, or null when the cursor is not in a mention. */
export function mentionQuery(text: string, caret: number): string | null {
  const m = /(^|\s)@([^\s@]*)$/.exec(text.slice(0, caret))
  return m ? m[2] : null
}

/** Who can be mentioned: other members, @everyone and @haatmilaoai, filtered by the typed part. */
export function suggestMentions(query: string, people: Person[], me: string): MentionOption[] {
  const handles = handlesFor(people)
  const q = clean(query)
  const options: MentionOption[] = [
    ...people
      .filter((p) => p.id !== me)
      .map((p) => ({ id: p.id, handle: handles.get(p.id)!, label: p.name, kind: 'person' as const })),
    { id: null, handle: ALL_HANDLE, label: 'Everyone here', kind: 'everyone' },
    { id: null, handle: AI_HANDLE, label: 'Haatmilao AI', kind: 'ai' },
  ]
  return options.filter((o) => !q || o.handle.startsWith(q) || clean(o.label).includes(q)).slice(0, 8)
}

/** Put @handle in place of the part being typed; returns the new text and cursor. */
export function applyMention(text: string, caret: number, handle: string) {
  const before = text.slice(0, caret).replace(/@([^\s@]*)$/, `@${handle} `)
  return { text: before + text.slice(caret), caret: before.length }
}

/** The members mentioned in a message, and whether it says @everyone or @haatmilaoai. */
export function findMentions(text: string, handles: Map<string, string>) {
  const byHandle = new Map([...handles].map(([id, h]) => [h, id]))
  const ids = new Set<string>()
  let all = false
  let ai = false
  for (const m of text.matchAll(/(^|\s)@([^\s@,.!?;:]+)/g)) {
    const h = clean(m[2])
    if (h === ALL_HANDLE) all = true
    else if (h === AI_HANDLE) ai = true
    else if (byHandle.has(h)) ids.add(byHandle.get(h)!)
  }
  return { ids: [...ids], all, ai }
}

/** Split a message into plain parts and @mentions (only real handles), for highlighting. */
export function splitMentions(text: string, handles: Map<string, string>) {
  const known = new Set([...handles.values(), ALL_HANDLE, AI_HANDLE])
  const parts: { text: string; mention: boolean }[] = []
  let last = 0
  for (const m of text.matchAll(/@([^\s@,.!?;:]+)/g)) {
    const start = m.index!
    if (start > 0 && !/\s/.test(text[start - 1])) continue
    if (!known.has(clean(m[1]))) continue
    if (start > last) parts.push({ text: text.slice(last, start), mention: false })
    parts.push({ text: m[0], mention: true })
    last = start + m[0].length
  }
  if (last < text.length) parts.push({ text: text.slice(last), mention: false })
  // join neighbouring plain parts
  return parts.reduce<typeof parts>((acc, p) => {
    const prev = acc[acc.length - 1]
    if (prev && !prev.mention && !p.mention) prev.text += p.text
    else acc.push({ ...p })
    return acc
  }, [])
}

/** A Haatmilao AI message: its text, and the tab its "[[show:tab]]" button opens (if a real tab). */
export function readAiMessage(body: string): { text: string; show: TourTabId | null } {
  const m = /\s*\[\[show:([a-z]+)\]\]\s*$/.exec(body)
  if (!m) return { text: body, show: null }
  const tab = (TOUR_TABS as readonly string[]).includes(m[1]) ? (m[1] as TourTabId) : null
  return { text: body.slice(0, m.index).trim(), show: tab }
}

// ---------- what is inside a locked message ----------
export const CHAT_REACTIONS: readonly ReactionKind[] = ['like', 'love', 'haha', 'wow', 'sad', 'care', 'angry']

/** Check an opened message before using it: it came from another phone, so nothing in it is trusted. */
export function readPayload(o: unknown): ChatPayload | null {
  const x = o as Record<string, unknown> | null
  if (typeof x?.t !== 'string') return null
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : undefined)
  const options = (x.poll as { o?: unknown } | undefined)?.o
  const vote = x.vote as { p?: unknown; i?: unknown } | undefined
  const re = x.re as { m?: unknown; k?: unknown } | undefined
  const ed = x.ed as { m?: unknown; t?: unknown } | undefined
  const mv = x.mv as { m?: unknown; c?: unknown } | undefined
  return {
    t: x.t,
    n: str(x.n, 120),
    r: str(x.r, 40),
    rq: str(x.rq, 120),
    rw: str(x.rw, 60),
    call: x.call === 'audio' || x.call === 'video' ? x.call : undefined,
    poll:
      Array.isArray(options) && options.length >= 2 && options.length <= 10 && options.every((v) => typeof v === 'string')
        ? { o: options.map((v: string) => v.slice(0, 120)) }
        : undefined,
    vote:
      typeof vote?.p === 'string' && Number.isInteger(vote.i) && (vote.i as number) >= 0 && (vote.i as number) < 10
        ? { p: vote.p.slice(0, 40), i: vote.i as number }
        : undefined,
    re: typeof re?.m === 'string' && (re.k === '' || CHAT_REACTIONS.includes(re.k as ReactionKind)) ? { m: re.m.slice(0, 40), k: re.k as ReactionKind | '' } : undefined,
    ed: typeof ed?.m === 'string' && typeof ed.t === 'string' ? { m: ed.m.slice(0, 40), t: ed.t.slice(0, 1500) } : undefined,
    game: x.game === 'three' || x.game === 'four' ? x.game : undefined,
    mv: typeof mv?.m === 'string' && Number.isInteger(mv.c) && (mv.c as number) >= 0 && (mv.c as number) < 9 ? { m: mv.m.slice(0, 40), c: mv.c as number } : undefined,
    fw: x.fw === true || undefined,
  }
}

/** A hidden message: it changes another one (a vote, a reaction, an edit, a game move) and is never shown itself. */
export const isControl = (p: ChatPayload | null | undefined) => Boolean(p?.vote || p?.re || p?.ed || p?.mv)

export type Controls = {
  votes: Record<string, Record<string, number>> // poll -> person -> option
  reactions: Record<string, Record<string, ReactionKind>> // message -> person -> reaction
  edits: Record<string, string> // message -> its new words
  moves: Record<string, Move[]> // game -> moves in order
}

/** What the hidden messages say, oldest first. An edit counts only when it comes from the message's own author. */
export function foldControls(messages: { id: string; author_id: string | null; p: ChatPayload | null | undefined }[]): Controls {
  const none = <T>() => Object.create(null) as Record<string, T> // ids come from other phones: no "__proto__" tricks
  const c: Controls = { votes: none(), reactions: none(), edits: none(), moves: none() }
  const author = new Map(messages.map((m) => [m.id, m.author_id]))
  for (const { author_id: by, p } of messages) {
    if (!by || !p) continue
    if (p.vote) (c.votes[p.vote.p] ??= none())[by] = p.vote.i
    else if (p.re) {
      const on = (c.reactions[p.re.m] ??= none())
      if (p.re.k) on[by] = p.re.k
      else delete on[by]
    } else if (p.ed) {
      if (author.get(p.ed.m) === by) c.edits[p.ed.m] = p.ed.t
    } else if (p.mv) (c.moves[p.mv.m] ??= []).push({ by, c: p.mv.c })
  }
  return c
}

export type { GameKind }

// ---------- Messenger-style chat ----------

/** A message shortened to one line for a reply quote or the pinned bar. */
export function quoteOf(text: string, max = 90): string {
  const one = text.replace(/\s+/g, ' ').trim()
  return one.length > max ? `${one.slice(0, max - 1)}…` : one
}

/** Chat backgrounds anyone in the tour can choose (ids match the database check). `css` is the
 *  background of the message area; `dark` means bubbles from others need a darker look. */
export const CHAT_BACKGROUNDS = [
  { id: 'plain', label: 'Plain', css: 'transparent', dark: false },
  { id: 'mint', label: 'Mint', css: 'linear-gradient(160deg, #e3f4ec 0%, #f3faf6 55%, #d6efe3 100%)', dark: false },
  { id: 'dusk', label: 'Dusk', css: 'linear-gradient(170deg, #fde6d4 0%, #f7d2c4 45%, #e9c6d6 100%)', dark: false },
  { id: 'sand', label: 'Sand', css: 'linear-gradient(165deg, #f6eedc 0%, #efe2c6 100%)', dark: false },
  { id: 'sky', label: 'Sky', css: 'linear-gradient(170deg, #dcecfb 0%, #eef6fd 50%, #d3e6f7 100%)', dark: false },
  { id: 'rose', label: 'Rose', css: 'linear-gradient(170deg, #fbe3e6 0%, #f8eef0 55%, #f3d5da 100%)', dark: false },
  { id: 'night', label: 'Night', css: 'linear-gradient(170deg, #10261d 0%, #16302a 50%, #0c1d26 100%)', dark: true },
  {
    id: 'dots',
    label: 'Dots',
    css: 'radial-gradient(circle at 1px 1px, rgb(0 0 0 / 0.09) 1px, transparent 0) 0 0 / 18px 18px',
    dark: false,
  },
] as const
export type ChatBackground = (typeof CHAT_BACKGROUNDS)[number]['id']

type Bubble = { author_id: string | null; created_at: string }
const GAP = 5 * 60_000
const together = (a: Bubble | undefined, b: Bubble | undefined) =>
  Boolean(a && b && a.author_id === b.author_id && Math.abs(Date.parse(b.created_at) - Date.parse(a.created_at)) < GAP)

/** Where a bubble sits in a run of messages by the same person (rounded corners like Messenger). */
export function bubbleGroup(prev: Bubble | undefined, cur: Bubble, next: Bubble | undefined) {
  const up = together(prev, cur)
  const down = together(cur, next)
  return up && down ? 'middle' : up ? 'last' : down ? 'first' : 'single'
}
