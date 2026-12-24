import { dbText } from './dbText'
import { errorText, supabase } from './supabase'

// What the ai-assistant Edge Function may do. The app checks it again here:
//   navigate      a page to open (a fixed list, or one of my tours): at once if told to, else a button
//   draft_request fills the Ask form (I post it)
//   post_tour     a message for one of my tour groups (I see it and tap Send)
export type AssistantAction =
  | { type: 'navigate'; to: string }
  | { type: 'draft_request'; text: string }
  | { type: 'post_tour'; tour_id: string; text: string }

export type ChatTurn = {
  role: 'user' | 'assistant'
  text: string
  action?: AssistantAction | null
  suggestions?: string[]
  posted?: boolean // a post_tour message that was sent
  blocked?: boolean // stopped by a safety layer: not sent back as history
}

const PAGES: Record<string, string> = {
  '/': 'Home',
  '/nearby': 'Help',
  '/route': 'My way',
  '/new': 'Ask',
  '/wallet': 'Shabash points',
  '/me': 'Profile',
  '/about': 'About & impact',
  '/opportunities': 'Jobs',
  '/history': 'History',
  '/spare': 'Spare minutes',
  '/events': 'Events',
  '/tours': 'Events', // the old address, still used by the server's list
  '/stay': 'Book a stay',
  '/tickets': 'Book tickets',
  '/settings': 'Settings',
  '/active': 'Active now',
  '/scan': 'Quick scan',
  '/games': 'Games',
  '/notifications': 'Notifications',
  '/contact': 'Contact us',
  '/privacy': 'Privacy',
  '/terms': 'Terms',
}
const TOUR_PAGE = /^\/(events|tours)\/[0-9a-f-]{36}$/
export const pageName = (to: string) => PAGES[to] ?? (TOUR_PAGE.test(to) ? 'your event' : null)

function checked(a: unknown): AssistantAction | null {
  if (!a || typeof a !== 'object') return null
  const x = a as Record<string, unknown>
  if (x.type === 'navigate' && typeof x.to === 'string' && pageName(x.to)) return { type: 'navigate', to: x.to }
  if (x.type === 'draft_request' && typeof x.text === 'string')
    return { type: 'draft_request', text: x.text.slice(0, 300) }
  if (x.type === 'post_tour' && typeof x.tour_id === 'string' && typeof x.text === 'string')
    return { type: 'post_tour', tour_id: x.tour_id, text: x.text.slice(0, 500) }
  return null
}

// Ask the assistant. The Gemini/Groq keys stay on the server.
export async function askAssistant(text: string, history: ChatTurn[]) {
  const { data, error } = await supabase.functions.invoke('ai-assistant', {
    body: {
      text,
      history: history
        .filter((t) => !t.blocked)
        .slice(-6)
        .map(({ role, text }) => ({ role, text })),
    },
  })
  if (error) {
    let message = 'The assistant is busy right now. Please try again in a minute.'
    try {
      const body = await (error as { context?: Response }).context?.json()
      if (body?.error) message = dbText(String(body.error))
    } catch {
      /* keep the default */
    }
    throw new Error(message)
  }
  const suggestions = Array.isArray(data.suggestions)
    ? (data.suggestions as unknown[]).filter((s): s is string => typeof s === 'string').slice(0, 3)
    : []
  return {
    reply: String(data.reply ?? ''),
    action: checked(data.action),
    suggestions,
    blocked: Boolean(data.blocked),
  }
}

/** Send the message the assistant wrote into my tour group (I tapped Send). Like every chat
 *  message it is locked on this phone first (end-to-end encrypted, see lib/e2ee.ts). */
export async function postToTour(tourId: string, text: string) {
  try {
    const { data } = await supabase.auth.getUser()
    if (!data.user) return 'Please sign in again.'
    const { openTour } = await import('./e2ee')
    const lock = await openTour(tourId, data.user.id)
    const { error } = await supabase.rpc('send_tour_message', {
      p_tour: tourId,
      p_kind: 'text',
      p_body: await lock.encrypt({ t: text }),
    })
    return error?.message ?? ''
  } catch (e) {
    return errorText(e)
  }
}

/** Read a reply aloud with the phone's own voice (free, on the device), in Bangla or English. */
export function speak(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false
  const synth = window.speechSynthesis
  synth.cancel()
  const bangla = /[ঀ-৿]/.test(text)
  const u = new SpeechSynthesisUtterance(text)
  u.lang = bangla ? 'bn-BD' : 'en-IN'
  const voices = synth.getVoices()
  u.voice =
    voices.find((v) => v.lang.toLowerCase().startsWith(bangla ? 'bn' : 'en-in')) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(bangla ? 'bn' : 'en')) ??
    null
  u.rate = bangla ? 0.95 : 1
  synth.speak(u)
  return true
}
