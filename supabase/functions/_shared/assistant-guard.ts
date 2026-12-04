// Safety layers for the Haatmilao AI assistant (Edge Function `ai-assistant`).
// Plain code, no AI, unit-tested in tests/assistant-guard.test.ts.
//
//   1. Limits         sign-in + 20 questions an hour (in the function) and 400 characters (here)
//   2. Input filter   personal data, harmful requests, crisis, prompt-injection tricks (checkInput)
//   3. Topic gate     the model must label each answer on_topic; off-topic answers are replaced
//                     by one fixed refusal written here, so the model's own text never shows
//   4. Action list    only `navigate` (to a fixed list of pages) or `draft_request`; the app asks
//                     the user to confirm before doing anything
//   5. Output check   the answer must have the expected shape; links removed; length capped;
//                     the answer goes through the input filter again (checkOutput)

export const MAX_INPUT = 400
export const MAX_REPLY = 600
export const MAX_DRAFT = 300

export const ROUTES = ['/', '/nearby', '/route', '/new', '/wallet', '/me', '/about', '/opportunities', '/history', '/spare', '/tours', '/settings', '/active', '/scan', '/games'] as const
export type Route = (typeof ROUTES)[number]
export type Action = { type: 'navigate'; to: Route } | { type: 'draft_request'; text: string }

export const REFUSAL =
  'I can only help with Haatmilao: asking for or offering help, credits, streaks, Relay Chain, your routes and staying safe. Try asking me about one of those.'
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
  onTopic: boolean
  layer?: 'schema' | 'action' | 'output_filter'
}

// Remove links, squeeze spaces, cut long answers at a word
function tidy(reply: string): string {
  let r = reply.replace(/\b(?:https?:\/\/|www\.)\S*/gi, '').replace(/\s+/g, ' ').trim()
  if (r.length > MAX_REPLY) r = r.slice(0, MAX_REPLY - 1).replace(/\s+\S*$/, '') + '…'
  return r
}

function checkAction(a: unknown): Action | null {
  if (!a || typeof a !== 'object') return null
  const x = a as Record<string, unknown>
  if (x.type === 'navigate' && (ROUTES as readonly unknown[]).includes(x.to))
    return { type: 'navigate', to: x.to as Route }
  if (x.type === 'draft_request' && typeof x.text === 'string') {
    const text = x.text.trim().slice(0, MAX_DRAFT)
    const safe = checkInput(text)
    return safe.ok ? { type: 'draft_request', text } : null
  }
  return null
}

export function checkOutput(raw: unknown): Checked {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null
  if (!o || typeof o.reply !== 'string' || typeof o.on_topic !== 'boolean')
    return { reply: FALLBACK, action: null, onTopic: true, layer: 'schema' }

  if (!o.on_topic) return { reply: REFUSAL, action: null, onTopic: false }

  const reply = tidy(o.reply)
  if (!reply) return { reply: FALLBACK, action: null, onTopic: true, layer: 'schema' }
  const t = normalize(reply)
  if (hits(PERSONAL, joinDigits(t)) || hits(HARMFUL, t))
    return { reply: SAFE_FALLBACK, action: null, onTopic: true, layer: 'output_filter' }

  const action = checkAction(o.action)
  const dropped = o.action != null && action === null
  return { reply, action, onTopic: true, ...(dropped ? { layer: 'action' as const } : {}) }
}
