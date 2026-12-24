// Haatmilao AI: the in-app assistant.
//
// Pressing a button for it sends a thin coloured line round the edge of the screen, both ways from that button
// (lib/edge.ts), which settles to a quiet glow and gets brighter with your voice. The chat comes up from the
// bottom on phones and stands on the right on computers, so the page stays readable; press outside to close.
// Its face is our marigold on the painted wave: the petals turn faster while it thinks and open with your voice.
// The mic (useVoice) understands Bangla, English and Banglish mixed. Replies type themselves out (lib/voice.ts).
//
// Answers come from the ai-assistant Edge Function (5 safety layers, see
// supabase/functions/_shared/assistant-guard.ts). It acts for you: "open games" opens Games at
// once; a drafted request opens in Ask; a message for your tour group shows with a Send button.
// Under each answer, up to 3 suggestion chips ("Make it shorter", "Write it in Bangla").
// The speaker reads an answer aloud with the phone's own voice, in Bangla or English.
// The chat is kept for this browser tab only (sessionStorage).
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type SyntheticEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { ArrowRight, ArrowUp, Check, LoaderCircle, Mic, PenLine, Send, Square, Trash2, Volume2, X } from 'lucide-react'
import { AiGlyph } from './NowGlyphs'
import { PetalBadge } from './PetalBadge'
import { askAssistant, pageName, postToTour, speak, type ChatTurn } from '../lib/assistant'
import { canRecord, useVoice } from '../hooks/useVoice'
import { useSession } from '../hooks/useSession'
import { typedLength } from '../lib/voice'
import { EDGE_MS, edgeRun, type Bar } from '../lib/edge'
import { startersFor } from '../lib/starters'
import './assistant.css'
import { errorText } from '../lib/supabase'
import { t as tr } from '../lib/i18n'

const STORE = 'hm-assistant-chat'
const OPEN_EVENT = 'hm-open-assistant'
const MAX = 400
// Any button can open Haatmilao AI
// Pass a sentence to open it with that question typed in (not sent: the person taps send), and the click event, so
// the light starts at the pressed button. As an onClick it gets only the event.
export function openAssistant(prompt?: string | SyntheticEvent, press?: SyntheticEvent) {
  const e = typeof prompt === 'object' ? prompt : press
  const r = e?.currentTarget.getBoundingClientRect()
  window.dispatchEvent(new CustomEvent<Opened>(OPEN_EVENT, {
    detail: { ask: typeof prompt === 'string' ? prompt : '', x: r ? r.x + r.width / 2 : innerWidth / 2, y: r ? r.y + r.height / 2 : innerHeight },
  }))
}
type Opened = { ask: string; x: number; y: number }

// Laptop sidebar (bottom) and phone top bar launchers
export function AiLauncher({ compact = false }: { compact?: boolean }) {
  return (
    <button
      onClick={openAssistant}
      className={`ai-launch ${compact ? 'h-9 px-2.5 text-[14px]' : 'h-12 w-full px-4 text-[15px]'}`}
      aria-label={tr('Open Haatmilao AI')}
    >
      <AiGlyph size={compact ? 16 : 19} />
      {compact ? tr('AI') : tr('Haatmilao AI')}
    </button>
  )
}

type Phase = 'closed' | 'open' | 'closing'

export function Assistant() {
  const [phase, setPhase] = useState<Phase>('closed')
  const [bars, setBars] = useState<Bar[]>([]) // the light round the screen
  const [running, setRunning] = useState(false) // until its two ends meet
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
  const panelRef = useRef<HTMLDivElement>(null)
  const cameFrom = useRef<HTMLElement | null>(null)
  const starters = startersFor(useLocation().pathname)
  const name = useSession().profile?.full_name?.split(' ')[0]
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
    let timer = 0
    const show = (e: Event) => {
      const { ask, x, y } = (e as CustomEvent<Opened>).detail
      if (ask) setText(ask)
      cameFrom.current = document.activeElement as HTMLElement | null
      setBars(edgeRun(x, y, window.innerWidth, window.innerHeight))
      setRunning(true)
      setPhase('open')
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setRunning(false), EDGE_MS)
    }
    window.addEventListener(OPEN_EVENT, show)
    return () => {
      window.removeEventListener(OPEN_EVENT, show)
      window.clearTimeout(timer)
    }
  }, [])

  useEffect(() => {
    sessionStorage.setItem(STORE, JSON.stringify(turns.slice(-20)))
    // short panel: show a new reply from its first line (scroll to where it starts);
    // while thinking, show the dots at the bottom
    const el = threadRef.current
    if (!el) return
    if (turns.length === 0) return void (el.scrollTop = 0) // the first questions, from the top
    const last = el.querySelector<HTMLElement>('[data-turn]:last-of-type')
    el.scrollTop = !busy && last ? last.offsetTop - 8 : el.scrollHeight
  }, [turns, busy, phase])

  // Esc closes. With a mouse the text box is ready to type in; on a phone that would open the keyboard over the answers
  useEffect(() => {
    if (phase === 'open') (matchMedia('(hover: hover)').matches ? inputRef : panelRef).current?.focus()
    if (phase === 'closed') return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase]) // eslint-disable-line react-hooks/exhaustive-deps

  function close() {
    voice.cancel()
    setTyping(null)
    setPhase('closing')
    window.setTimeout(() => setPhase('closed'), 170)
    cameFrom.current?.focus({ preventScroll: true })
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
      setError(errorText(e))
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
  const fresh = turns.length === 0
  const state = listening ? tr('Listening…') : voice.status === 'working' ? tr('Writing what you said…') : busy ? tr('Thinking') : fresh ? tr('Type, or talk in Bangla, English or Banglish.') : ''
  const mood = listening ? 'is-listening' : busy || voice.status === 'working' ? 'is-thinking' : ''

  return (
    <div
      className={`ai-stage ai-${phase} ${running ? 'is-running' : ''} ${mood}`}
      style={{ '--ai-level': voice.level } as CSSProperties}
      role="dialog"
      aria-modal="true"
      aria-label={tr('Haatmilao AI')}
    >
      {/* invisible: tapping anywhere outside the panel closes it */}
      <button className="ai-catch" onClick={close} aria-label={tr('Close Haatmilao AI')} tabIndex={-1} />

      <div className="ai-edge" aria-hidden>
        <div className="ai-edge-glow" />
        <div className="ai-edge-lines">
          {bars.map((b, i) => {
            const flat = b.side === 'top' || b.side === 'bottom'
            const style: CSSProperties = {
              [flat ? 'left' : 'top']: `${b.from * 100}%`,
              [flat ? 'width' : 'height']: `${b.size * 100}%`,
              background: `linear-gradient(${flat ? '90deg' : '180deg'}, ${b.colors.join(', ')})`,
              transformOrigin: b.back ? '100% 100%' : '0 0',
              animationDelay: `${b.delay * EDGE_MS}ms`,
              animationDuration: `${b.time * EDGE_MS}ms`,
            }
            return <i key={i} className={`ai-edge-${b.side}`} style={style} />
          })}
        </div>
      </div>

      <div className="ai-dock">
        <div ref={panelRef} tabIndex={-1} className="ai-panel">
          <header className={`ai-head sec-ai ${fresh ? 'is-fresh' : ''}`}>
            <svg className="page-waves" viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden>
              {['one', 'two', 'thread'].map((c) => (
                <path key={c} className={`page-wave-${c}`} d="M0 20C120 2 260 2 420 18S760 42 1000 14" />
              ))}
            </svg>
            <PetalBadge icon={AiGlyph} />
            <div className="ai-title">
              <h2>{!fresh ? tr('Haatmilao AI') : name ? tr('What do you need, {name}?', { name }) : tr('What do you need?')}</h2>
              <p role="status">{state}</p>
            </div>
            {!fresh && (
              <button type="button" onClick={() => setTurns([])} className="ai-icon-btn" aria-label={tr('Clear chat')} title={tr('Clear chat')}>
                <Trash2 size={18} strokeWidth={1.9} />
              </button>
            )}
            <button type="button" onClick={close} className="ai-icon-btn" aria-label={tr('Close')}>
              <X size={20} strokeWidth={1.9} />
            </button>
          </header>
          {/* conversation */}
          <div ref={threadRef} className="ai-thread" aria-live="polite">
            {turns.length === 0 ? (
              <div className="ai-starters">
                {starters.map(({ label, icon: Icon, sec }) => (
                  <button key={label} type="button" onClick={() => void send(tr(label))} className={`ai-starter sec-${sec}`}>
                    <span className="ai-starter-icon">
                      <Icon size={19} strokeWidth={2} aria-hidden />
                    </span>
                    {tr(label)}
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-4">
                {turns.map((t, i) =>
                  t.role === 'user' ? (
                    <p key={i} data-turn className="ai-bubble ai-bubble-me">
                      {t.text}
                    </p>
                  ) : (
                    <div key={i} data-turn className="ai-reply sec-ai">
                      <PetalBadge icon={AiGlyph} size={32} />
                      <div className="min-w-0">
                        <p className="ai-answer">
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
                            className="ai-speak -mb-2 -ml-3"
                            aria-label={tr('Read aloud')}
                            title={tr('Read aloud')}
                          >
                            <Volume2 size={15} strokeWidth={1.8} />
                          </button>
                        )}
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
                        <div className="ai-card mt-2">
                          <p className="text-xs font-medium text-ink-500">{tr('Draft request')}</p>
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
                        <div className="ai-card mt-2">
                          <p className="text-xs font-medium text-ink-500">{tr('For your tour group')}</p>
                          <p className="mt-0.5 whitespace-pre-line">{t.action.text}</p>
                          {t.posted ? (
                            <p className="mt-1.5 flex items-center gap-1 text-sm font-medium text-accent-strong">
                              <Check size={15} strokeWidth={2.2} /> {tr('Sent to the group')}
                            </p>
                          ) : (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              <button onClick={() => void postIt(i)} className="ai-chip ai-chip-strong">
                                <Send size={15} strokeWidth={1.75} /> {tr('Send to the group')}
                              </button>
                              <button
                                onClick={() => t.action?.type === 'post_tour' && go(`/events/${t.action.tour_id}?tab=chat`)}
                                className="ai-chip"
                              >
                                {tr('Open the chat')}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                      {i === turns.length - 1 && i !== typing && (t.suggestions?.length ?? 0) > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {t.suggestions!.map((s) => (
                            <button key={s} onClick={() => void send(s)} className="ai-chip text-left">
                              {s}
                            </button>
                          ))}
                        </div>
                      )}
                      </div>
                    </div>
                  ),
                )}
                {busy && (
                  <p className="ai-reply sec-ai items-center" aria-label={tr('Thinking')}>
                    <PetalBadge icon={AiGlyph} size={32} />
                    <span className="flex gap-1.5">
                    {[0, 1, 2].map((d) => (
                      <span
                        key={d}
                        className="typing-dot size-1.5 rounded-full bg-accent"
                        style={{ animationDelay: `${d * 160}ms` }}
                      />
                    ))}
                    </span>
                  </p>
                )}
              </div>
            )}
            {error && <p role="alert" className="mt-3 text-[15px] leading-6 text-urgent">{tr(error)}</p>}
          </div>

          {/* input row */}
          <form
            className="ai-bar"
            onSubmit={(e: FormEvent) => {
              e.preventDefault()
              void send(text)
            }}
          >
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
                className={`ai-icon-btn ai-mic ${listening ? 'ai-mic-on' : ''}`}
                style={
                  listening
                    ? { boxShadow: `0 0 0 ${3 + voice.level * 12}px color-mix(in srgb, var(--color-accent) 28%, transparent)` }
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
            {(text.trim() || !canRecord) && (
              <button type="submit" disabled={busy || text.trim().length < 2} className="ai-send" aria-label={tr('Send')}>
                <ArrowUp size={20} strokeWidth={2.2} />
              </button>
            )}
          </form>
          <p className="ai-note">
            {tr('Only about Haatmilao · can make mistakes')}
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
