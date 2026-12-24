// Small, tested pieces behind voice typing (src/hooks/useVoice.ts) and the typing-style replies
// in Haatmilao AI. No browser APIs here, so tests/voice.test.ts can run them in Node.

// Audio formats to record in, best first. Chrome/Edge/Android: webm. iPhone Safari: mp4.
// Firefox: ogg. All of them can be read by the speech-to-text model.
const FORMATS = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']

/** The first format this browser can record ('' = let the browser pick). */
export function pickMime(canRecord: (mime: string) => boolean): string {
  return FORMATS.find((m) => canRecord(m)) ?? ''
}

// When to stop listening on its own, like a voice assistant does.
export const SPEECH_LEVEL = 0.035 // loudness (0 to 1) that counts as someone speaking
export const QUIET_MS = 1400 // after words, this long a pause = finished
export const NO_SPEECH_MS = 7000 // nobody spoke at all within this time = give up
export const MAX_MS = 30000 // never record longer than this

export type ListenState = { start: number; heard: boolean; lastLoud: number }

export const startListen = (now: number): ListenState => ({
  start: now,
  heard: false,
  lastLoud: now,
})

/**
 * One check of the mic (about 10 times a second). `level` is the loudness right now.
 * stop: null = keep listening; 'done' = they finished speaking; 'silent' = nobody spoke.
 */
export function listenStep(
  s: ListenState,
  level: number,
  now: number,
): { state: ListenState; stop: null | 'done' | 'silent' } {
  const loud = level >= SPEECH_LEVEL
  const state = loud ? { ...s, heard: true, lastLoud: now } : s
  if (now - s.start >= MAX_MS) return { state, stop: state.heard ? 'done' : 'silent' }
  if (!state.heard && now - s.start >= NO_SPEECH_MS) return { state, stop: 'silent' }
  if (state.heard && !loud && now - state.lastLoud >= QUIET_MS) return { state, stop: 'done' }
  return { state, stop: null }
}

/**
 * Typing-style replies: how many characters of a reply to show `elapsed` ms after it arrived.
 * At least 60 characters a second, and fast enough that any reply finishes in about 2 seconds.
 */
export function typedLength(elapsed: number, total: number): number {
  const perMs = Math.max(60 / 1000, total / 2000)
  return Math.min(total, Math.floor(elapsed * perMs))
}

const ASKS = /\?|^(how|what|why|when|where|which|who|can|could|does|do|is|are|should|will)\b|\b(kivabe|kibhabe|keno|kothay)\b|কীভাবে|কিভাবে|কেন|কোথায়|^কী |^কি /i
const TELLS = /^(please |pls |hey |ok |now )*(open|go to|take me|show me|bring me)\b|\b(kholo|khulo|khule (dao|den|din)|niye (jao|cholo|chalo))\b|খোলো|খুলো|খোলেন|খুলুন|খুলে (দাও|দেন|দিন)|নিয়ে (যাও|চলো|যান)/i
/** "open games", "গেমস খোলো": go there at once. A question ("how do I open a game?") gets its answer and a button. */
export const toldToOpen = (q: string) => TELLS.test(q.trim()) && !ASKS.test(q.trim())
