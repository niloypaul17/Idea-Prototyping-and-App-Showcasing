// Events: one group can be a tour, a party, a study project or something else ('direct' = a private chat).
// This file says what each kind has, and does the small maths. No React (tested in tests/events.test.ts).

export type EventType = 'tour' | 'party' | 'study' | 'other' | 'direct'

export const EVENT_TYPES: { id: Exclude<EventType, 'direct'>; label: string; hint: string; name: string }[] = [
  { id: 'tour', label: 'Tour', hint: 'Tickets, hotels, map and day plan', name: 'Sajek weekend' },
  { id: 'party', label: 'Party', hint: 'Guests, food and who brings what', name: 'Mitu’s birthday' },
  { id: 'study', label: 'Study project', hint: 'Tasks, due dates, files and links', name: 'Physics lab report' },
  { id: 'other', label: 'Something else', hint: 'A place, a day and who is coming', name: 'Football on Friday' },
]

// Everything a group can open: panels and tiles in the chat's "+" tray. "share" and "people" are not in a private chat.
const GROUP = ['code', 'share', 'costs', 'check', 'people', 'games']
const CHAT = ['play', 'search', 'files', 'pinned', 'document', 'photo', 'hd', 'poll', 'look']
const OWN: Record<EventType, string[]> = {
  tour: [...GROUP, 'map', 'plan', 'stay', 'travel', 'tickets', 'ticket'],
  party: [...GROUP, 'guests', 'food', 'map'],
  study: [...GROUP, 'tasks', 'links'],
  other: [...GROUP, 'guests', 'map'],
  direct: [],
}

/** Does this kind of group have this tool? */
export const hasTool = (type: EventType | undefined, tool: string) => CHAT.includes(tool) || OWN[type ?? 'tour'].includes(tool)

// The examples shown in the empty lists and boxes, so a study group is never asked about bus tickets.
export const EXAMPLES: Record<Exclude<EventType, 'direct'>, { costs: string; cost: string; bring: string; thing: string }> = {
  tour: { costs: 'Note what each person paid, for example bus tickets, hotel or food.', cost: 'Bus tickets', bring: 'Add what to bring and who brings it: tickets, power bank, first-aid kit…', thing: 'Power bank' },
  party: { costs: 'Note what each person paid, for example cake, decoration or food.', cost: 'Cake', bring: 'Add what to bring and who brings it: candles, plates, a speaker…', thing: 'Candles' },
  study: { costs: 'Note what each person paid, for example study materials, a subscription or printing.', cost: 'Printing', bring: 'Add what to bring and who brings it: notes, a calculator, a laptop…', thing: 'Calculator' },
  other: { costs: 'Note what each person paid, for example food or transport.', cost: 'Food', bring: 'Add what to bring and who brings it: water, snacks, a charger…', thing: 'Water' },
}
export const examplesFor = (type: EventType | undefined) => EXAMPLES[!type || type === 'direct' ? 'tour' : type]

type Answer = { rsvp?: 'going' | 'maybe' | 'no' | null; extra_guests?: number }

/** How many people are coming, each with their guests. */
export function headCount(members: Answer[]) {
  const sum = (r: Answer['rsvp']) => members.filter((m) => m.rsvp === r).reduce((n, m) => n + 1 + (m.extra_guests ?? 0), 0)
  return { going: sum('going'), maybe: sum('maybe'), no: members.filter((m) => m.rsvp === 'no').length, waiting: members.filter((m) => !m.rsvp).length }
}

/** Food for everyone: the amount for one person times the people coming (at least one), without 0.30000000000000004. */
export const foodFor = (perPerson: number, people: number) => Math.round(perPerson * Math.max(1, people) * 100) / 100

/** The group's own order first (dragged), then the rest in the order they came. */
export function inOrder<T extends { position?: number | null }>(items: T[], byDefault: (a: T, b: T) => number = () => 0): T[] {
  return [...items].sort((a, b) =>
    a.position != null && b.position != null ? a.position - b.position : a.position != null ? -1 : b.position != null ? 1 : byDefault(a, b),
  )
}

/** What I pinned first (the newest pin on top), then the rest as it was. */
export const pinnedFirst = <T extends { pinned_at?: string | null }>(items: T[]): T[] =>
  [...items].sort((a, b) => (b.pinned_at ?? '').localeCompare(a.pinned_at ?? ''))

/** Move one item to another place in a list. */
export function moved<T>(list: T[], from: number, to: number): T[] {
  const out = [...list]
  out.splice(Math.max(0, Math.min(list.length - 1, to)), 0, ...out.splice(from, 1))
  return out
}

/** A web address someone typed, or null: "docs.google.com/x" gets https:// in front, anything but http(s) is refused. */
export function webLink(s: string): string | null {
  const typed = s.trim()
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`
  try {
    const u = new URL(withScheme)
    return /^https?:$/.test(u.protocol) && u.hostname.includes('.') && u.href.length <= 500 ? u.href : null
  } catch {
    return null
  }
}
