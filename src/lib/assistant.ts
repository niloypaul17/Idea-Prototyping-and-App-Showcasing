import { supabase } from './supabase'

// What the ai-assistant Edge Function may suggest. The app checks it again and the person must
// tap to confirm; nothing happens on its own.
export type AssistantAction =
  | {
      type: 'navigate'
      to:
        | '/'
        | '/nearby'
        | '/route'
        | '/new'
        | '/wallet'
        | '/me'
        | '/about'
        | '/opportunities'
        | '/history'
        | '/spare'
        | '/tours'
        | '/settings'
        | '/active'
        | '/scan'
        | '/games'
    }
  | { type: 'draft_request'; text: string }

export type ChatTurn = {
  role: 'user' | 'assistant'
  text: string
  action?: AssistantAction | null
  blocked?: boolean // stopped by a safety layer: not sent back as history
}

const PAGES: Record<string, string> = {
  '/': 'Home',
  '/nearby': 'Nearby',
  '/route': 'My way',
  '/new': 'Ask',
  '/wallet': 'Credits',
  '/me': 'Profile',
  '/about': 'About & impact',
  '/opportunities': 'Opportunities',
  '/history': 'History',
  '/spare': 'Spare minutes',
  '/tours': 'Tours',
  '/settings': 'Settings',
  '/active': 'Active now',
  '/scan': 'Quick scan',
  '/games': 'Games',
}
export const pageName = (to: string) => PAGES[to] ?? null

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
      if (body?.error) message = body.error
    } catch {
      /* keep the default */
    }
    throw new Error(message)
  }
  // second check of the action on this side: unknown pages or types are ignored
  const a = data.action as AssistantAction | null
  const action =
    a?.type === 'navigate' && pageName(a.to)
      ? a
      : a?.type === 'draft_request' && typeof a.text === 'string'
        ? { type: 'draft_request' as const, text: a.text.slice(0, 300) }
        : null
  return { reply: String(data.reply ?? ''), action, blocked: Boolean(data.blocked) }
}
