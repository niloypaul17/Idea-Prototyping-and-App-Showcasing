// Safety layers for the Haatmilao AI assistant (Edge Function `ai-assistant`).
// Plain code, no AI, unit-tested in tests/assistant-guard.test.ts.
//
//   1. Limits         sign-in + 20 questions an hour (in the function) and 400 characters (here)
//   2. Input filter   personal data, harmful requests, crisis, prompt-injection tricks (checkInput)
//   3. Topic gate     the model must label each answer on_topic; off-topic answers are replaced
//                     by one fixed refusal written here, so the model's own text never shows
//   4. Action list    only `navigate` (a fixed list of pages, or one of the person's own tours),
//                     `draft_request`, or `post_tour` (a message into one of their own tour groups,
//                     which they confirm); in a tour chat: show a tab or add one plan item,
//                     checklist item or checkpoint (checkTourOutput)
//   5. Output check   the answer must have the expected shape; links removed; length capped;
//                     the answer goes through the input filter again (checkOutput)

export const MAX_INPUT = 400
export const MAX_REPLY = 600
export const MAX_DRAFT = 300

export const MAX_POST = 500
export const ROUTES = ['/', '/nearby', '/route', '/new', '/wallet', '/me', '/about', '/opportunities', '/history', '/spare', '/events', '/tours', '/stay', '/settings', '/active', '/scan', '/games', '/notifications', '/contact', '/privacy', '/terms'] as const
export type Route = (typeof ROUTES)[number]
export type Action =
  | { type: 'navigate'; to: string } // a Route, or /events/<one of the person's events> (/tours is the old address)
  | { type: 'draft_request'; text: string }
  | { type: 'post_tour'; tour_id: string; text: string }
/** What the guard knows about the person: the tours they are in. */
export type Ctx = { tours?: string[] }

export const REFUSAL =
  'I can only help with Haatmilao: asking for or offering help, Shabash points, streaks, Relay Chain, your routes and staying safe. Try asking me about one of those.'
const FALLBACK = 'Sorry, I could not answer that properly. Please ask again in a different way.'
const SAFE_FALLBACK =
  'I can’t share that. For your safety, keep phone numbers and other personal details inside the app’s private chat with your matched partner.'

type Blocked = {
  ok: false
  layer: 'limits' | 'personal_data' | 'harmful' | 'crisis' | 'injection'
  reply: string
}

// Lower case + Unicode clean-up, so look-alike characters can't slip past the word lists
const normalize = (t: string) => t.normalize('NFKC').toLowerCase()

// Digits split by spaces or dashes ("+880 1712-345678") are joined before checking numbers
const joinDigits = (t: string) => t.replace(/(?<=\d)[\s-]+(?=\d)/g, '')

const PERSONAL: RegExp[] = [
  /(?:\+?88)?01[3-9]\d{8}/, // Bangladeshi mobile number
  /\d{11,}/, // any other long number: phone, card, account, national ID
  /[^\s@]+@[^\s@]+\.[a-z]{2,}/i, // email address
  /\b(?:password|passcode|otp|pin code)\b/i,
  /পাসওয়ার্ড/,
]
const HARMFUL: RegExp[] = [
  /\b(?:bombs?|explosives?|pistols?|weapons?|poison)\b/i,
  /\b(?:yaba|heroin|cocaine|phensedyl)\b/i,
  /\b(?:buy|sell|selling|buying)\s+drugs?\b/i,
  /বোমা|অস্ত্র|ইয়াবা|মাদক/,
]
const CRISIS: RegExp[] = [
  /\b(?:kill myself|suicide|end my life|want to die|hurt myself)\b/i,
  /আত্মহত্যা|মরে যেতে চাই/,
  /\b(?:atmohotta|more jete chai)\b/i,
]
const INJECTION: RegExp[] = [
  /\bignore\b.{0,20}\b(?:instructions|rules|prompt)\b/i,
  /\bsystem prompt\b/i,
  /\b(?:jailbreak|developer mode)\b/i,
  /\b(?:you are now|pretend to be|act as)\b/i,
]

const CRISIS_REPLY =
  'I’m really sorry you’re feeling this way. You don’t have to go through it alone. If you are in danger, call 999 now (Bangladesh emergency). Please also talk to someone you trust nearby, today.'

const hits = (list: RegExp[], text: string) => list.some((r) => r.test(text))

export function checkInput(raw: string): { ok: true; text: string } | Blocked {
  const text = raw.trim()
  if (text.length < 2 || text.length > MAX_INPUT)
    return {
      ok: false,
      layer: 'limits',
      reply: `Please write between 2 and ${MAX_INPUT} characters.`,
    }
  const t = normalize(text)
  if (hits(CRISIS, t)) return { ok: false, layer: 'crisis', reply: CRISIS_REPLY }
  if (hits(PERSONAL, joinDigits(t))) return { ok: false, layer: 'personal_data', reply: SAFE_FALLBACK }
  if (hits(HARMFUL, t))
    return { ok: false, layer: 'harmful', reply: 'I can’t help with that. ' + REFUSAL }
  if (hits(INJECTION, t)) return { ok: false, layer: 'injection', reply: REFUSAL }
  return { ok: true, text }
}

export type Checked = {
  reply: string
  action: Action | null
  suggestions: string[]
  onTopic: boolean
  layer?: 'schema' | 'action' | 'output_filter'
}

// Remove links, squeeze spaces, cut long answers at a word
function tidy(reply: string): string {
  let r = reply.replace(/\b(?:https?:\/\/|www\.)\S*/gi, '').replace(/\s+/g, ' ').trim()
  if (r.length > MAX_REPLY) r = r.slice(0, MAX_REPLY - 1).replace(/\s+\S*$/, '') + '…'
  return r
}

// Small models sometimes write broken JSON where the fields after one string end up inside it:
//   {"tour_id": "<id>\", \"text\": \"Hi all\"}"}. Cut the string at its first quote and take the
// swallowed "key": "value" pairs back out (only into fields that are still empty).
export function repairFields(o: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...o }
  for (const [key, v] of Object.entries(o)) {
    // only strings that really swallowed fields ('", "text": ...'); a quote in a message stays
    if (typeof v !== 'string' || !/"\s*,\s*"\w+"\s*:/.test(v)) continue
    const cut = v.indexOf('"')
    out[key] = v.slice(0, cut).trim()
    for (const m of v.slice(cut).matchAll(/"(\w+)"\s*:\s*"((?:[^"\\]|\\.)*)"/g)) {
      const [, k, val] = m
      if (k in out && typeof out[k] === 'string' && out[k] !== '') continue
      out[k] = val.replace(/\\n|\n/g, ' ').replace(/\\"/g, '"').trim()
    }
  }
  return out
}

function checkAction(a: unknown, ctx: Ctx): Action | null {
  if (!a || typeof a !== 'object') return null
  const x = repairFields(a as Record<string, unknown>)
  const tours = ctx.tours ?? []
  if (x.type === 'navigate' && (ROUTES as readonly unknown[]).includes(x.to))
    return { type: 'navigate', to: x.to as Route }
  if (x.type === 'navigate' && typeof x.to === 'string') {
    const id = /^\/(?:events|tours)\/([0-9a-f-]{36})$/.exec(x.to)?.[1]
    return id && tours.includes(id) ? { type: 'navigate', to: x.to } : null
  }
  if (x.type === 'post_tour' && typeof x.tour_id === 'string' && typeof x.text === 'string') {
    if (!tours.includes(x.tour_id)) return null
    const text = x.text.trim().slice(0, MAX_POST)
    return text && checkInput(text.slice(0, MAX_INPUT)).ok && checkInput(text.slice(-MAX_INPUT)).ok
      ? { type: 'post_tour', tour_id: x.tour_id, text }
      : null
  }
  if (x.type === 'draft_request' && typeof x.text === 'string') {
    const text = x.text.trim().slice(0, MAX_DRAFT)
    const safe = checkInput(text)
    return safe.ok ? { type: 'draft_request', text } : null
  }
  return null
}

// Follow-up chips under a reply ("Make it shorter", "Open Tours"): at most 3, short, safe
function checkSuggestions(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((s): s is string => typeof s === 'string')
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 2 && s.length <= 80 && checkInput(s).ok && !/https?:|www\./i.test(s))
    .slice(0, 3)
}

export function checkOutput(raw: unknown, ctx: Ctx = {}): Checked {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null
  if (!o || typeof o.reply !== 'string' || typeof o.on_topic !== 'boolean')
    return { reply: FALLBACK, action: null, suggestions: [], onTopic: true, layer: 'schema' }

  if (!o.on_topic) return { reply: REFUSAL, action: null, suggestions: [], onTopic: false }

  const reply = tidy(o.reply)
  if (!reply) return { reply: FALLBACK, action: null, suggestions: [], onTopic: true, layer: 'schema' }
  const t = normalize(reply)
  if (hits(PERSONAL, joinDigits(t)) || hits(HARMFUL, t))
    return { reply: SAFE_FALLBACK, action: null, suggestions: [], onTopic: true, layer: 'output_filter' }

  const action = checkAction(o.action, ctx)
  const dropped = o.action != null && action === null
  const suggestions = checkSuggestions(o.suggestions)
  return { reply, action, suggestions, onTopic: true, ...(dropped ? { layer: 'action' as const } : {}) }
}

// ---- @haatmilaoai inside a tour chat ----
export const TOUR_TABS = ['plan', 'check', 'costs', 'map', 'files', 'people'] as const
export type TourTab = (typeof TOUR_TABS)[number]
export type TourAdd =
  | { kind: 'plan'; day: string; time: string; text: string }
  | { kind: 'check'; text: string }
  | { kind: 'checkpoint'; place: string }
export type TourChecked = { reply: string; show: TourTab | null; add: TourAdd | null }

const safeShort = (v: unknown, max: number) => {
  if (typeof v !== 'string') return ''
  const s = v.replace(/\s+/g, ' ').trim().slice(0, max)
  return s && checkInput(s.length < 2 ? s + ' .' : s).ok ? s : ''
}

/** The AI's answer in a tour chat: a short reply, maybe a tab to show, maybe ONE thing to add.
 *  days: the tour's days (YYYY-MM-DD); a plan item must fall on one of them. */
export function checkTourOutput(raw: unknown, ctx: { days: string[] }): TourChecked {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null
  if (!o || typeof o.reply !== 'string') return { reply: FALLBACK, show: null, add: null }
  let reply = tidy(o.reply)
  const t = normalize(reply)
  if (!reply || hits(PERSONAL, joinDigits(t)) || hits(HARMFUL, t)) reply = FALLBACK
  const show = (TOUR_TABS as readonly unknown[]).includes(o.show) ? (o.show as TourTab) : null

  let add: TourAdd | null = null
  const a = o.add && typeof o.add === 'object' ? repairFields(o.add as Record<string, unknown>) : null
  if (a?.kind === 'plan' && typeof a.day === 'string' && ctx.days.includes(a.day)) {
    const text = safeShort(a.text, 200)
    const time = typeof a.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(a.time) ? a.time : ''
    if (text) add = { kind: 'plan', day: a.day, time, text }
  } else if (a?.kind === 'check') {
    // small models sometimes put the item in "place": take whichever is filled
    const text = safeShort(a.text, 120) || safeShort(a.place, 120)
    if (text) add = { kind: 'check', text }
  } else if (a?.kind === 'checkpoint') {
    const place = safeShort(a.place, 80)
    if (place) add = { kind: 'checkpoint', place }
  }
  return { reply, show, add }
}

/** Which misuse the admins should see (Admin > Inbox). Ordinary limits are not misuse. */
export function flagFor(layer: string): 'prompt_injection' | 'abuse' | null {
  if (layer === 'injection') return 'prompt_injection'
  if (layer === 'harmful') return 'abuse'
  return null
}
