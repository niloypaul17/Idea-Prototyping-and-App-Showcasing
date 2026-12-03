// Haatmilao AI: the in-app assistant.
//
// Opening it sends a green glass water wave up from the bottom of the screen: two layers of
// "water" with flowing wavy crests (the front one is frosted glass over the app), the app gives a
// little bounce as the wave hits it, and the water drains back down into a floating glass panel
// about one fifth of the screen tall: its edge is a turning green glass gradient with a soft glow,
// and sound-waves ride along the top. The rest of the app stays visible; tap outside to close.
// The mic uses the browser's free speech recognition; the waves grow while you speak.
// All motion is CSS + SVG (assistant.css), no libraries.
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
const BURST_MS = 1200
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
  { d: wavePath(400, 14, 30), cls: 'ai-wave-1' },
  { d: wavePath(600, 20, 30), cls: 'ai-wave-2' },
  { d: wavePath(300, 9, 30), cls: 'ai-wave-3' },
]

// the highlight line on the water's crest: the same curve as the wave mask in assistant.css
// (one 600 px wave, repeated), so it sits exactly on the edge of the water
const CREST =
  'M 0 30 Q 150 2 300 30 Q 450 58 600 30 Q 750 2 900 30 Q 1050 58 1200 30 Q 1350 2 1500 30 Q 1650 58 1800 30 Q 1950 2 2100 30 Q 2250 58 2400 30'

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
  const threadRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const turnsRef = useRef(turns)
  turnsRef.current = turns

  const dictation = useDictation({
    lang,
    onInterim: (t) => setText(t),
    onFinal: (t) => void send(t), // like Siri: when you stop speaking, it asks
    onError: (m) => setError(m),
  })

  useEffect(() => {
    const show = () => {
      setPhase('opening')
      // the app (page, bars) gives a small bounce as the wave hits it; see .ai-bounce in assistant.css
      document.documentElement.classList.add('ai-bounce')
      window.setTimeout(() => document.documentElement.classList.remove('ai-bounce'), 900)
      window.setTimeout(() => setPhase((p) => (p === 'opening' ? 'open' : p)), BURST_MS)
    }
    window.addEventListener(OPEN_EVENT, show)
    return () => window.removeEventListener(OPEN_EVENT, show)
  }, [])

  useEffect(() => {
    sessionStorage.setItem(STORE, JSON.stringify(turns.slice(-20)))
    // short panel: show a new reply from its first line (scroll to where it starts);
    // while thinking, show the dots at the bottom
    const el = threadRef.current
    if (!el) return
    const last = el.querySelector<HTMLElement>('[data-turn]:last-of-type')
    el.scrollTop = !busy && last ? last.offsetTop - 8 : el.scrollHeight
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
      {/* invisible: tapping anywhere outside the panel closes it */}
      <button className="ai-catch" onClick={close} aria-label="Close Haatmilao AI" tabIndex={-1} />

      {/* the water wave, only while opening: a back layer and a frosted glass front layer, each
          with a flowing crest; the front crest has a bright glass highlight line */}
      {phase === 'opening' && (
        <div className="ai-burst" aria-hidden>
          <div className="ai-water ai-water-back" />
          <div className="ai-water ai-water-front">
            <svg className="ai-crest" width="2400" height="60" viewBox="0 0 2400 60">
              <path d={CREST} />
            </svg>
          </div>
        </div>
      )}

      {/* the floating glass panel, about 1/5 of the screen */}
      <div className="ai-dock">
        <div className="ai-glow" aria-hidden />
        {/* sound-waves riding on the top edge */}
        <svg className="ai-waves" viewBox="0 0 1200 60" preserveAspectRatio="none" aria-hidden>
          <defs>
            <linearGradient id="ai-wave-grad" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="#5fd39c" stopOpacity="0" />
              <stop offset="0.25" stopColor="#2bb077" />
              <stop offset="0.5" stopColor="#d9fbe9" />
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

        <div className="ai-panel">
          {/* conversation */}
          <div ref={threadRef} className="ai-thread" aria-live="polite">
            {turns.length === 0 ? (
              <div className="space-y-2">
                <p className="ai-hello">
                  <span className="ai-name">Haatmilao AI</span> Ask about help, credits, your streak
                  or Relay Chain.
                  <span className="hidden sm:inline">
                    {' '}
                    Type, or tap the mic and speak Bangla or English.
                  </span>
                </p>
                <div className="no-scrollbar -mx-3 flex gap-1.5 overflow-x-auto px-3">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} onClick={() => void send(s)} className="ai-chip shrink-0">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {turns.map((t, i) =>
                  t.role === 'user' ? (
                    <p key={i} data-turn className="ai-bubble ai-bubble-me">
                      {t.text}
                    </p>
                  ) : (
                    <div key={i} data-turn className="max-w-[94%]">
                      <p className="ai-bubble ai-bubble-ai">{t.text}</p>
                      {t.action?.type === 'navigate' && (
                        <button
                          onClick={() => go(t.action!.type === 'navigate' ? t.action!.to : '/')}
                          className="ai-chip ai-chip-strong mt-1.5"
                        >
                          Open {pageName(t.action.to)}
                          <ArrowRight size={15} strokeWidth={1.75} />
                        </button>
                      )}
                      {t.action?.type === 'draft_request' && (
                        <div className="ai-bubble ai-bubble-ai mt-1.5">
                          <p className="text-[11px] font-medium text-ink-500">Draft request</p>
                          <p className="mt-0.5">{t.action.text}</p>
                          <button
                            onClick={() =>
                              t.action?.type === 'draft_request' &&
                              go('/new', { draft: t.action.text })
                            }
                            className="ai-chip ai-chip-strong mt-1.5"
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
                  <p
                    className="ai-bubble ai-bubble-ai flex w-fit gap-1.5 py-2.5"
                    aria-label="Thinking"
                  >
                    {[0, 1, 2].map((d) => (
                      <span
                        key={d}
                        className="typing-dot size-1.5 rounded-full bg-accent"
                        style={{ animationDelay: `${d * 160}ms` }}
                      />
                    ))}
                  </p>
                )}
              </div>
            )}
            {error && <p className="ai-bubble ai-bubble-ai mt-2 text-urgent">{error}</p>}
          </div>

          {/* input row */}
          <form
            className="ai-bar"
            onSubmit={(e: FormEvent) => {
              e.preventDefault()
              void send(text)
            }}
          >
            <span className="ai-orb" aria-hidden>
              <Sparkles size={15} strokeWidth={2} />
            </span>
            <input
              ref={inputRef}
              value={text}
              maxLength={MAX}
              onChange={(e) => setText(e.target.value)}
              placeholder={dictation.listening ? 'Listening…' : 'Ask anything…'}
              aria-label="Your question"
              className="h-10 min-w-0 flex-1 bg-transparent px-1 text-base text-ink-950 placeholder:text-ink-500 focus:outline-none"
            />
            {canDictate && (
              <>
                {/* which language the mic listens for (tap to switch) */}
                <button
                  type="button"
                  onClick={() => setLang(lang === 'bn-BD' ? 'en-US' : 'bn-BD')}
                  className="ai-lang"
                  title="Voice typing language: tap to switch"
                  aria-label={`Voice typing language: ${lang === 'bn-BD' ? 'Bangla' : 'English'}. Tap to switch.`}
                >
                  <span className="ai-lang-cap">Voice</span>
                  {lang === 'bn-BD' ? 'বাংলা' : 'English'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError('')
                    dictation.toggle()
                  }}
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
          </form>
          <p className="ai-note">
            Only about Haatmilao · can make mistakes
            {turns.length > 0 && (
              <>
                {' · '}
                <button onClick={() => setTurns([])} className="underline-offset-2 hover:underline">
                  Clear chat
                </button>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  )
}
