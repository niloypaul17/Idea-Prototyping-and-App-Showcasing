// Tour chat helpers, no React (tested in tests/tourChat.test.ts):
//   handles      @mitu for each member (made unique when two share a first name)
//   mentions     what is being typed after @, suggestions, putting the chosen one in, finding them
//   AI messages  "[[show:map]]" at the end of a Haatmilao AI message becomes a button

export type Person = { id: string; name: string }
export type MentionOption = { id: string | null; handle: string; label: string; kind: 'person' | 'everyone' | 'ai' }

export const AI_HANDLE = 'haatmilaoai'
export const ALL_HANDLE = 'everyone'
export const TOUR_TABS = ['chat', 'plan', 'check', 'costs', 'map', 'files', 'people'] as const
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
    { id: null, handle: ALL_HANDLE, label: 'Everyone in the tour', kind: 'everyone' },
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
