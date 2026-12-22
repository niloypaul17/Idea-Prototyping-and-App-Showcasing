// Haatmilao AI: the in-app assistant.
//
// Opening it sends a wave across the screen: rings of light spread out from the lower middle and fade
// (the app gives a little bounce; the first two rings bend the app behind them like real ripples)
// while the floating glass panel rises
// about one fifth of the screen tall: its edge is a turning green glass gradient with a soft glow,
// and sound-waves ride along the top. The rest of the app stays visible; tap outside to close.
// The mic (useVoice) understands Bangla, English and Banglish mixed, on every phone; the waves move
// with your voice. Replies type themselves out (typedLength in src/lib/voice.ts).
// All motion is CSS + SVG (assistant.css), no libraries.
//
// Answers come from the ai-assistant Edge Function (5 safety layers, see
// supabase/functions/_shared/assistant-guard.ts). It acts for you: "open games" opens Games at
// once; a drafted request opens in Ask; a message for your tour group shows with a Send button.
// Under each answer, up to 3 suggestion chips ("Make it shorter", "Write it in Bangla").
// The speaker reads an answer aloud with the phone's own voice, in Bangla or English.
// The chat is kept for this browser tab only (sessionStorage).
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { ArrowRight, ArrowUp, Check, LoaderCircle, Mic, PenLine, Send, Square, Volume2, X } from 'lucide-react'
import { AiGlyph } from './NowGlyphs'
import { askAssistant, pageName, postToTour, speak, type ChatTurn } from '../lib/assistant'
import { canRecord, useVoice } from '../hooks/useVoice'
import { typedLength } from '../lib/voice'
import { RINGS, WAVE_MS, ringAt, waveCenter } from '../lib/wave'
import './assistant.css'
import { t as tr } from '../lib/i18n'

const STORE = 'hm-assistant-chat'
const OPEN_EVENT = 'hm-open-assistant'
const MAX = 400
const BURST_MS = WAVE_MS // the rings (src/lib/wave.ts)
// the panel rises while the rings are still spreading (owner, 4 Dec): it starts 0.2 s in (assistant.css
// .ai-dock) and the text box takes focus once it is up
const PANEL_MS = 600
const SUGGESTIONS = [
  'How do Shabash points work?',
  'Help me ask for something',
  'Open games',
  'Message my tour group',
  'What is a Relay Chain?',
]

// Any button can open Haatmilao AI
// Pass a sentence to open it with that question typed in (not sent: the person taps send). As an onClick it gets the click event, which is ignored.
export const openAssistant = (prompt?: unknown) =>
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: typeof prompt === 'string' ? prompt : '' }))

// Laptop sidebar (bottom) and phone top bar launchers
export function AiLauncher({ compact = false }: { compact?: boolean }) {
  return (
    <button
      onClick={openAssistant}
      className={`ai-launch ${compact ? 'h-8 px-2.5 text-[13px]' : 'h-12 w-full px-4 text-[15px]'}`}
      aria-label={tr('Open Haatmilao AI')}
    >
      <AiGlyph size={compact ? 16 : 19} />
      {compact ? tr('AI') : tr('Haatmilao AI')}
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

type Phase = 'closed' | 'opening' | 'open' | 'closing'

export function Assistant() {
  const [phase, setPhase] = useState<Phase>('closed')
  const [burst, setBurst] = useState(false) // the opening wave, on until the rings fade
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
  const [typing, setTyping] = useState<number | null>(null) // the reply now being typed out
  const threadRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const turnsRef = useRef(turns)
  turnsRef.current = turns

  const voice = useVoice({
    onText: (t) => {
      setText(t)
      void send(t) // like a voice assistant: when you stop speaking, it asks
    },
    onError: (m) => setError(m),
  })

  useEffect(() => {
    const show = (e: Event) => {
      const asked = (e as CustomEvent<string>).detail
      if (asked) setText(asked)
      setPhase('opening')
      setBurst(true)
      // the app (page, bars) gives a small bounce as the first ring goes out; see .ai-bounce in assistant.css
      document.documentElement.classList.add('ai-bounce')
      window.setTimeout(() => document.documentElement.classList.remove('ai-bounce'), 900)
      window.setTimeout(() => setPhase((p) => (p === 'opening' ? 'open' : p)), PANEL_MS)
      window.setTimeout(() => setBurst(false), BURST_MS)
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
    voice.cancel()
    setTyping(null)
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
        setTyping(copy.length) // the new reply's place in the list: type it out
        return [
          ...copy,
          {
            role: 'assistant',
            text: res.reply,
            action: res.action,
            suggestions: res.suggestions,
            blocked: res.blocked,
          },
        ]
      })
      // "open games": go there right away (a moment to read the answer first)
      const a = res.action
      if (a?.type === 'navigate') window.setTimeout(() => go(a.to), 1100)
    } catch (e) {
      setError(e instanceof Error ? e.message : tr('Something went wrong.'))
    }
    setBusy(false)
  }

  // send the message it wrote into my tour group, then mark it as sent
  async function postIt(i: number) {
    const t = turnsRef.current[i]
    if (t?.action?.type !== 'post_tour') return
    setError('')
    const problem = await postToTour(t.action.tour_id, t.action.text)
    if (problem) return setError(problem)
    setTurns((all) => all.map((x, j) => (j === i ? { ...x, posted: true } : x)))
  }

  function go(to: string, state?: unknown) {
    close()
    navigate(to, state ? { state } : undefined)
  }

  if (phase === 'closed') return null
  const listening = voice.status === 'listening'
  const mood = listening ? 'is-listening' : busy || voice.status === 'working' ? 'is-thinking' : ''

  return (
    <div
      className={`ai-stage ai-${phase} ${burst ? 'ai-bursting' : ''} ${mood}`}
      style={{ '--ai-level': voice.level } as CSSProperties}
      role="dialog"
      aria-modal="true"
      aria-label={tr('Haatmilao AI')}
    >
      {/* invisible: tapping anywhere outside the panel closes it */}
      <button className="ai-catch" onClick={close} aria-label={tr('Close Haatmilao AI')} tabIndex={-1} />

      {/* the opening wave (rings spreading across the screen); the panel comes up while it runs */}
      {burst && (
        <div className="ai-burst" aria-hidden>
          <WaveCanvas />
        </div>
      )}

      {/* the floating glass panel, about 1/5 of the screen */}
      <div className="ai-dock">
        <div className="ai-glow" aria-hidden />
        {/* sound-waves riding on the top edge */}
        <svg className="ai-waves" viewBox="0 0 1200 60" preserveAspectRatio="none" aria-hidden>
          <defs>
            <linearGradient id="ai-wave-grad" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" style={{ stopColor: 'var(--brand-hi)' }} stopOpacity="0" />
              <stop offset="0.25" style={{ stopColor: 'var(--color-brand)' }} />
              <stop offset="0.5" stopColor="#d9fbe9" />
              <stop offset="0.75" stopColor="#0f8a5f" />
              <stop offset="1" style={{ stopColor: 'var(--brand-hi)' }} stopOpacity="0" />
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
                  <span className="ai-name">{tr('Haatmilao AI')}</span> {tr('Ask about help, Shabash points, your streak or Relay Chain.')}
                  <span className="hidden sm:inline">
                    {' '}
                    {tr('Type, or tap the mic and talk in Bangla, English or Banglish.')}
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
                      <div className="flex items-end gap-1">
                        <p className="ai-bubble ai-bubble-ai">
                          {i === typing ? (
                            <TypedText text={t.text} onDone={() => setTyping(null)} />
                          ) : (
                            t.text
                          )}
                        </p>
                        {i !== typing && 'speechSynthesis' in window && (
                          <button
                            type="button"
                            onClick={() => speak(t.text)}
                            className="ai-speak"
                            aria-label={tr('Read aloud')}
                            title={tr('Read aloud')}
                          >
                            <Volume2 size={15} strokeWidth={1.8} />
                          </button>
                        )}
                      </div>
                      {i === typing
                        ? null
                        : t.action?.type === 'navigate' && (
                            <button
                              onClick={() => go(t.action!.type === 'navigate' ? t.action!.to : '/')}
                              className="ai-chip ai-chip-strong mt-1.5"
                            >
                              {tr('Open')} {pageName(t.action.to)}
                              <ArrowRight size={15} strokeWidth={1.75} />
                            </button>
                          )}
                      {i !== typing && t.action?.type === 'draft_request' && (
                        <div className="ai-bubble ai-bubble-ai mt-1.5">
                          <p className="text-[12px] font-medium text-ink-500">{tr('Draft request')}</p>
                          <p className="mt-0.5">{t.action.text}</p>
                          <button
                            onClick={() =>
                              t.action?.type === 'draft_request' &&
                              go('/new', { draft: t.action.text })
                            }
                            className="ai-chip ai-chip-strong mt-1.5"
                          >
                            <PenLine size={15} strokeWidth={1.75} />
                            {tr('Use this draft')}
                          </button>
                        </div>
                      )}
                      {i !== typing && t.action?.type === 'post_tour' && (
                        <div className="ai-bubble ai-bubble-ai mt-1.5">
                          <p className="text-[12px] font-medium text-ink-500">{tr('For your tour group')}</p>
                          <p className="mt-0.5 whitespace-pre-line">{t.action.text}</p>
                          {t.posted ? (
                            <p className="mt-1.5 flex items-center gap-1 text-[13px] font-medium text-accent-strong">
                              <Check size={15} strokeWidth={2.2} /> {tr('Sent to the group')}
                            </p>
                          ) : (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              <button onClick={() => void postIt(i)} className="ai-chip ai-chip-strong">
                                <Send size={15} strokeWidth={1.75} /> {tr('Send to the group')}
                              </button>
                              <button
                                onClick={() => t.action?.type === 'post_tour' && go(`/tours/${t.action.tour_id}?tab=chat`)}
                                className="ai-chip"
                              >
                                {tr('Open the chat')}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                      {i === turns.length - 1 && i !== typing && (t.suggestions?.length ?? 0) > 0 && (
                        <div className="no-scrollbar -mx-1 mt-1.5 flex gap-1.5 overflow-x-auto px-1">
                          {t.suggestions!.map((s) => (
                            <button key={s} onClick={() => void send(s)} className="ai-chip shrink-0">
                              {s}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ),
                )}
                {busy && (
                  <p
                    className="ai-bubble ai-bubble-ai flex w-fit gap-1.5 py-2.5"
                    aria-label={tr('Thinking')}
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
              <AiGlyph size={16} />
            </span>
            <input
              ref={inputRef}
              value={text}
              maxLength={MAX}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                listening
                  ? tr('Listening…')
                  : voice.status === 'working'
                    ? tr('Writing what you said…')
                    : tr('Ask anything…')
              }
              aria-label={tr('Your question')}
              className="h-10 min-w-0 flex-1 bg-transparent px-1 text-base text-ink-950 placeholder:text-ink-500 focus:outline-none"
            />
            {canRecord && (
              // one mic for Bangla, English and Banglish; its ring grows with your voice
              <button
                type="button"
                onClick={() => {
                  setError('')
                  voice.toggle()
                }}
                disabled={voice.status === 'working'}
                className={`ai-icon-btn ${listening ? 'ai-mic-on' : ''}`}
                style={
                  listening
                    ? { boxShadow: `0 0 0 ${3 + voice.level * 12}px rgb(43 176 119 / 0.28)` }
                    : undefined
                }
                aria-label={
                  listening ? tr('Stop and send') : voice.status === 'working' ? tr('Writing') : tr('Speak')
                }
                aria-pressed={listening}
              >
                {listening ? (
                  <Square size={14} strokeWidth={2.4} fill="currentColor" />
                ) : voice.status === 'working' ? (
                  <LoaderCircle size={18} strokeWidth={2} className="animate-spin" />
                ) : (
                  <Mic size={18} strokeWidth={1.9} />
                )}
              </button>
            )}
            <button
              type="submit"
              disabled={busy || text.trim().length < 2}
              className="ai-send"
              aria-label={tr('Send')}
            >
              <ArrowUp size={18} strokeWidth={2.2} />
            </button>
            <button type="button" onClick={close} className="ai-icon-btn" aria-label={tr('Close')}>
              <X size={18} strokeWidth={1.9} />
            </button>
          </form>
          <p className="ai-note">
            {tr('Only about Haatmilao · can make mistakes')}
            {turns.length > 0 && (
              <>
                {' · '}
                <button onClick={() => setTurns([])} className="underline-offset-2 hover:underline">
                  {tr('Clear chat')}
                </button>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  )
}

// A reply that types itself out, a few letters at a time (about 2 seconds for any length).
// Screen readers get the whole reply at once; the moving letters are hidden from them.
function TypedText({ text, onDone }: { text: string; onDone: () => void }) {
  const [shown, setShown] = useState(0)
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    const start = performance.now()
    let raf = requestAnimationFrame(function tick(now) {
      const n = typedLength(now - start, text.length)
      setShown(n)
      if (n < text.length) raf = requestAnimationFrame(tick)
      else done.current()
    })
    return () => cancelAnimationFrame(raf)
  }, [text])
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {text.slice(0, shown)}
        <span className="ai-caret" />
      </span>
    </>
  )
}

// The opening wave on one screen-sized canvas: each frame draws the thin rings from src/lib/wave.ts
// (a faint green glow under a 2 px white line), from the bottom centre. Cheap enough for phones.
function WaveCanvas() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = Math.min(2, window.devicePixelRatio || 1) // 2x is sharp enough and half the work of 3x
    const w = window.innerWidth
    const h = window.innerHeight
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    ctx.scale(dpr, dpr)
    const { x, y } = waveCenter(w, h)
    const t0 = performance.now()
    let frame = 0
    const draw = (now: number) => {
      const t = now - t0
      ctx.clearRect(0, 0, w, h)
      for (let i = 0; i < RINGS; i++) {
        const r = ringAt(t, i, w, h)
        if (!r) continue
        ctx.beginPath()
        ctx.ellipse(x, y, r.rx, r.ry, 0, 0, Math.PI * 2)
        ctx.lineWidth = r.width * 6 // faint green glow
        ctx.strokeStyle = `rgb(43 176 119 / ${0.12 * r.alpha})`
        ctx.stroke()
        ctx.lineWidth = r.width * 2.5
        ctx.strokeStyle = `rgb(95 211 156 / ${0.3 * r.alpha})`
        ctx.stroke()
        ctx.lineWidth = r.width // the bright line
        ctx.strokeStyle = `rgb(255 255 255 / ${0.92 * r.alpha})`
        ctx.stroke()
      }
      if (t < WAVE_MS) frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [])
  return <canvas ref={ref} className="ai-wave-canvas" />
}
