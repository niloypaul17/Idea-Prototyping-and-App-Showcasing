// The last lists and my own profile stay on this device, so the app shows them at once and then refreshes them.
// Only for the person signed in, gone at sign-out. Never private chats.
const START = 'hm-kept:'

export function keep(me: string, name: string, value: unknown) {
  try {
    const text = JSON.stringify({ me, value })
    if (text.length < 300_000) localStorage.setItem(START + name, text)
  } catch {
    // no room or no storage: then it is loaded each time
  }
}
export function kept<T>(me: string, name: string): T | null {
  try {
    const x = JSON.parse(localStorage.getItem(START + name) ?? 'null')
    return x?.me === me ? (x.value as T) : null
  } catch {
    return null
  }
}
export function forgetKept() {
  for (const k of Object.keys(localStorage)) if (k.startsWith(START)) localStorage.removeItem(k)
}
