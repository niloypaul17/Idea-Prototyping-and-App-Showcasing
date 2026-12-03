// Haatmilao AI: the in-app assistant.
//
// Opening it plays a full-screen glass "burst": a soft green glass wave rises from the bottom,
// glowing sound-waves sweep across, the screen edges light up green, and it settles into a slim
// full-width glass bar at the bottom (animated glass edge with a green glow). Replies float above
// the bar as glass bubbles. The mic uses the browser's free speech recognition; the waves grow
// while you speak. All motion is CSS + SVG (assistant.css), no libraries.
//
// Answers come from the ai-assistant Edge Function (5 safety layers, see
// supabase/functions/_shared/assistant-guard.ts). A suggested action is only a button: the
// person decides. The chat is kept for this browser tab only (sessionStorage).
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { ArrowRight, ArrowUp, Mic, PenLine, Sparkles, X } from 'lucide-react'
import { askAssistant, pageName, type ChatTurn } from '../lib/assistant'
import { canDictate, useDictation } from '../hooks/useDictation'
import './assistant.css'

const STORE = 'hm-assistant-chat'
const OPEN_EVENT = 'hm-open-assistant'
const MAX = 400
const BURST_MS = 950
const SUGGESTIONS = [
  'How do credits work?',
  'Help me ask for something',
  'What is a Relay Chain?',
  'How do I keep my streak?',
]

// Any button can open Haatmilao AI
export const openAssistant = () => window.dispatchEvent(new Event(OPEN_EVENT))

// Laptop sidebar (bottom) and phone top bar launchers
export function AiLauncher({ compact = false }: { compact?: boolean }) {
  return (
    <button
      onClick={openAssistant}
      className={`ai-launch ${compact ? 'h-8 px-2.5 text-[13px]' : 'h-12 w-full px-4 text-[15px]'}`}
      aria-label="Open Haatmilao AI"
    >
      <Sparkles size={compact ? 15 : 18} strokeWidth={2} aria-hidden />
      {compact ? 'AI' : 'Haatmilao AI'}
    </button>
  )
}

// One glowing sine wave, drawn twice as wide as the screen so it can slide sideways forever.
function wavePath(wavelength: number, amp: number, mid = 80) {
  let d = `M 0 ${mid}`
  for (let x = 0; x <= 2400; x += 12) {
    d += ` L ${x} ${(mid + amp * Math.sin((2 * Math.PI * x) / wavelength)).toFixed(1)}`
  }
  return d
}
const WAVES = [
  { d: wavePath(400, 26), cls: 'ai-wave-1' },
  { d: wavePath(600, 34), cls: 'ai-wave-2' },
  { d: wavePath(300, 16), cls: 'ai-wave-3' },
]

type Phase = 'closed' | 'opening' | 'open' | 'closing'

export function Assistant() {
  const [phase, setPhase] = useState<Phase>('closed')
  const [turns, setTurns] = useState<ChatTurn[]>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(STORE) ?? '[]')
    } catch {
      return []
    }
  })
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [lang, setLang] = useState<'bn-BD' | 'en-US'>('bn-BD')
  const endRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const turnsRef = useRef(turns)
  turnsRef.current = turns

  const dictation = useDictation({
    lang,
    onInterim: (t) => setText(t),
    onFinal: (t) => void send(t), // like Siri: when you stop speaking, it asks
  })

  useEffect(() => {
    const show = () => {
      setPhase('opening')
      window.setTimeout(() => setPhase((p) => (p === 'opening' ? 'open' : p)), BURST_MS)
    }
    window.addEventListener(OPEN_EVENT, show)
    return () => window.removeEventListener(OPEN_EVENT, show)
  }, [])

  useEffect(() => {
    sessionStorage.setItem(STORE, JSON.stringify(turns.slice(-20)))
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [turns, busy])

  // Esc closes; focus the box once the burst is over
  useEffect(() => {
    if (phase === 'open') inputRef.current?.focus()
    if (phase === 'closed') return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase]) // eslint-disable-line react-hooks/exhaustive-deps

  function close() {
    if (dictation.listening) dictation.toggle()
    setPhase('closing')
    window.setTimeout(() => setPhase('closed'), 320)
  }

  async function send(message: string) {
    const q = message.trim()
    if (q.length < 2 || busy) return
    setError('')
    setText('')
    const before = turnsRef.current
    setTurns([...before, { role: 'user', text: q }])
    setBusy(true)
    try {
      const res = await askAssistant(q, before)
      setTurns((t) => {
        const copy = [...t]
        if (res.blocked) copy[copy.length - 1] = { ...copy[copy.length - 1], blocked: true }
        return [
          ...copy,
          { role: 'assistant', text: res.reply, action: res.action, blocked: res.blocked },
        ]
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.')
    }
    setBusy(false)
  }

  function go(to: string, state?: unknown) {
    close()
    navigate(to, state ? { state } : undefined)
  }

  if (phase === 'closed') return null
  const mood = dictation.listening ? 'is-listening' : busy ? 'is-thinking' : ''

  return (
    <div
      className={`ai-stage ai-${phase} ${mood}`}
      role="dialog"
      aria-modal="true"
      aria-label="Haatmilao AI"
    >
      {/* glass veil over the app; tap it to close */}
      <button className="ai-veil" onClick={close} aria-label="Close Haatmilao AI" tabIndex={-1} />
      {/* the burst: a glass wave rising from the bottom, and a ring of light */}
      <div className="ai-burst" aria-hidden />
      <div className="ai-ring" aria-hidden />
      {/* screen edges glow green (Siri / Galaxy style) */}
      <div className="ai-edge" aria-hidden />
      {/* glowing sound-waves behind the bar */}
      <svg className="ai-waves" viewBox="0 0 1200 160" preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id="ai-wave-grad" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#5fd39c" stopOpacity="0" />
            <stop offset="0.25" stopColor="#2bb077" />
            <stop offset="0.5" stopColor="#a7f0cd" />
            <stop offset="0.75" stopColor="#0f8a5f" />
            <stop offset="1" stopColor="#5fd39c" stopOpacity="0" />
          </linearGradient>
        </defs>
        {WAVES.map((w) => (
          <g key={w.cls} className={`ai-wave ${w.cls}`}>
            <path d={w.d} />
          </g>
        ))}
      </svg>

      {/* conversation: glass bubbles floating above the bar */}
      <div className="ai-thread" aria-live="polite">
        <div className="mx-auto w-full max-w-[720px] space-y-2.5 px-4">
          <div className="flex items-center justify-center gap-2 pb-1">
            <span className="ai-name">
              <Sparkles size={14} strokeWidth={2} aria-hidden /> Haatmilao AI
            </span>
            {turns.length > 0 && (
              <button onClick={() => setTurns([])} className="ai-chip">
                Clear
              </button>
            )}
          </div>

          {turns.length === 0 && (
            <div className="ai-bubble ai-bubble-ai mx-auto text-center">
              Hi! Ask me anything about Haatmilao: asking for help, credits, your streak, Relay
              Chain or staying safe. Type, or tap the mic and speak Bangla or English.
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => (
                  <button key={s} onClick={() => void send(s)} className="ai-chip">
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {turns.map((t, i) =>
            t.role === 'user' ? (
              <p key={i} className="ai-bubble ai-bubble-me">
                {t.text}
              </p>
            ) : (
              <div key={i} className="max-w-[92%]">
                <p className="ai-bubble ai-bubble-ai">{t.text}</p>
                {t.action?.type === 'navigate' && (
                  <button
                    onClick={() => go(t.action!.type === 'navigate' ? t.action!.to : '/')}
                    className="ai-chip ai-chip-strong mt-2"
                  >
                    Open {pageName(t.action.to)}
                    <ArrowRight size={15} strokeWidth={1.75} />
                  </button>
                )}
                {t.action?.type === 'draft_request' && (
                  <div className="ai-bubble ai-bubble-ai mt-2">
                    <p className="text-[11px] font-medium text-ink-500">Draft request</p>
                    <p className="mt-0.5">{t.action.text}</p>
                    <button
                      onClick={() =>
                        t.action?.type === 'draft_request' && go('/new', { draft: t.action.text })
                      }
                      className="ai-chip ai-chip-strong mt-2"
                    >
                      <PenLine size={15} strokeWidth={1.75} />
                      Use this draft
                    </button>
                  </div>
                )}
              </div>
            ),
          )}
          {busy && (
            <p className="ai-bubble ai-bubble-ai flex w-fit gap-1.5 py-3" aria-label="Thinking">
              {[0, 1, 2].map((d) => (
                <span
                  key={d}
                  className="typing-dot size-1.5 rounded-full bg-accent"
                  style={{ animationDelay: `${d * 160}ms` }}
                />
              ))}
            </p>
          )}
          {error && <p className="ai-bubble ai-bubble-ai text-urgent">{error}</p>}
          <div ref={endRef} />
        </div>
      </div>

      {/* the slim full-width glass bar */}
      <form
        className="ai-bar"
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          void send(text)
        }}
      >
        <div className="mx-auto flex h-16 w-full max-w-[760px] items-center gap-1.5 px-3">
          <span className="ai-orb" aria-hidden>
            <Sparkles size={16} strokeWidth={2} />
          </span>
          <input
            ref={inputRef}
            value={text}
            maxLength={MAX}
            onChange={(e) => setText(e.target.value)}
            placeholder={dictation.listening ? 'Listening…' : 'Ask Haatmilao AI…'}
            aria-label="Your question"
            className="h-11 min-w-0 flex-1 bg-transparent px-1 text-base text-ink-950 placeholder:text-ink-500 focus:outline-none"
          />
          {canDictate && (
            <>
              <button
                type="button"
                onClick={() => setLang(lang === 'bn-BD' ? 'en-US' : 'bn-BD')}
                className="ai-icon-btn text-[12px] font-semibold"
                aria-label={`Voice language: ${lang === 'bn-BD' ? 'Bangla' : 'English'}`}
              >
                {lang === 'bn-BD' ? 'বাং' : 'EN'}
              </button>
              <button
                type="button"
                onClick={dictation.toggle}
                className={`ai-icon-btn ${dictation.listening ? 'ai-mic-on' : ''}`}
                aria-label={dictation.listening ? 'Stop listening' : 'Speak'}
                aria-pressed={dictation.listening}
              >
                <Mic size={18} strokeWidth={1.9} />
              </button>
            </>
          )}
          <button
            type="submit"
            disabled={busy || text.trim().length < 2}
            className="ai-send"
            aria-label="Send"
          >
            <ArrowUp size={18} strokeWidth={2.2} />
          </button>
          <button type="button" onClick={close} className="ai-icon-btn" aria-label="Close">
            <X size={18} strokeWidth={1.9} />
          </button>
        </div>
        <p className="ai-note">
          Only about Haatmilao · can make mistakes
          <span className="hidden sm:inline"> · don’t share phone numbers or passwords</span>
        </p>
      </form>
    </div>
  )
}
