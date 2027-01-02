// Haatmilao AI: the in-app assistant.
//
// Pressing a button for it plays one short scene, like two iPhones that touch: light swells up from the bottom edge and
// bends the page as it passes (lib/aiWave.ts). The chat pops up out of that light, and the light stays as a small face
// that holds the top of the chat: it blinks, listens, thinks and talks (assistant.css).
// The mic (useVoice) understands Bangla, English and Banglish mixed. Replies type themselves out (lib/voice.ts).
//
// Answers come from the ai-assistant Edge Function (5 safety layers, see
// supabase/functions/_shared/assistant-guard.ts). It acts for you: "open games" opens Games at
// once (a question only gets a button to the page); a drafted request opens in Ask; a message for your tour group shows with a Send button.
// Under each answer, up to 3 suggestion chips ("Make it shorter", "Write it in Bangla").
// The speaker reads an answer aloud with the phone's own voice, in Bangla or English.
// The chat is kept for this browser tab only (sessionStorage).
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type SyntheticEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { ArrowRight, ArrowUp, Check, LoaderCircle, Mic, PenLine, Send, Square, Trash2, Volume2, X } from 'lucide-react'
import { AiGlyph } from './NowGlyphs'
import { askAssistant, pageName, postToTour, speak, type ChatTurn } from '../lib/assistant'
import { canRecord, useVoice } from '../hooks/useVoice'
import { useSession } from '../hooks/useSession'
import { toldToOpen, typedLength } from '../lib/voice'
import { startersFor } from '../lib/starters'
import './assistant.css'
import { errorText } from '../lib/supabase'
import { t as tr } from '../lib/i18n'

const STORE = 'hm-assistant-chat'
const OPEN_EVENT = 'hm-open-assistant'
const MAX = 400
// Any button can open Haatmilao AI
// Pass a sentence to open it with that question typed in (not sent: the person taps send). As an onClick it gets the
// click event, which is not a sentence.
export function openAssistant(prompt?: string | SyntheticEvent) {
  window.dispatchEvent(new CustomEvent<string>(OPEN_EVENT, { detail: typeof prompt === 'string' ? prompt : '' }))
}

// Laptop sidebar (bottom) and phone top bar launchers
export function AiLauncher({ compact = false }: { compact?: boolean }) {
  return (
    <button
      onClick={openAssistant}
      className={`ai-launch ${compact ? 'h-9 min-w-11 px-2 text-sm' : 'h-12 w-full px-4 text-sm'}`}
      aria-label={tr('Open Haatmilao AI')}
    >
      <AiGlyph size={compact ? 16 : 19} className={compact ? 'max-[399px]:hidden' : ''} />
      {compact ? tr('AI') : tr('Haatmilao AI')}
    </button>
  )
}

// null: it could not be fetched, the chat opens without it
let light: Promise<typeof import('../lib/aiWave') | null> | undefined
const loadLight = () => (light ??= import('../lib/aiWave').catch(() => null))

type Phase = 'closed' | 'open' | 'closing'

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
  const [typing, setTyping] = useState<number | null>(null) // the reply now being typed out
  const [scene, setScene] = useState(false) // this opening has the light: the chat waits for it
  const threadRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const cameFrom = useRef<HTMLElement | null>(null)
  const play = useRef<((host: HTMLElement) => void) | null>(null) // the scene for this opening, if there is one
  const starters = startersFor(useLocation().pathname)
  const name = useSession().profile?.full_name?.split(' ')[0]
  const navigate = useNavigate()
  const turnsRef = useRef(turns)
  turnsRef.current = turns
  const phaseRef = useRef(phase)
  phaseRef.current = phase

  const voice = useVoice({
    onText: (t) => {
      setText(t)
      void send(t) // like a voice assistant: when you stop speaking, it asks
    },
    onError: (m) => setError(m),
  })

  useEffect(() => {
    const show = async (e: Event) => {
      const ask = (e as CustomEvent<string>).detail
      cameFrom.current = document.activeElement as HTMLElement | null
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches
      // pressed right after the page came: wait a little for the light, but never long
      const wave = still || phaseRef.current !== 'closed' ? null : await Promise.race([loadLight(), new Promise<null>((done) => setTimeout(done, 400, null))])
      play.current = wave?.capture() ?? null // pictures the page before the chat is on it
      setScene(play.current !== null)
      if (ask) setText(ask)
      setPhase('open')
    }
    window.addEventListener(OPEN_EVENT, show)
    return () => window.removeEventListener(OPEN_EVENT, show)
  }, [])

  // the scene is fetched and tried out a moment after the page, so the first press does not wait for it
  useEffect(() => {
    const later = window.setTimeout(() => void loadLight().then((light) => phaseRef.current === 'closed' && light?.warm()), 1200)
    return () => window.clearTimeout(later)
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
    window.setTimeout(() => setPhase('closed'), 200)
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
      // "open games": go there at once. After a question the answer stays, with a button to open the page
      if (res.action?.type === 'navigate' && toldToOpen(q) && phaseRef.current === 'open') go(res.action.to)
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
  const state = listening ? tr('Listening…') : voice.status === 'working' ? tr('Writing what you said…') : busy ? tr('Thinking') : tr('Only about Haatmilao · can make mistakes')
  const mood = listening ? 'is-listening' : busy || voice.status === 'working' ? 'is-thinking' : typing !== null ? 'is-talking' : text ? 'is-reading' : ''

  return (
    <div
      className={`ai-stage ai-${phase} ${mood} ${scene ? 'ai-lit' : ''}`}
      style={{ '--ai-level': voice.level } as CSSProperties}
      role="dialog"
      aria-modal="true"
      aria-label={tr('Haatmilao AI')}
    >
      {/* invisible: tapping anywhere outside the panel closes it */}
      <button className="ai-catch" onClick={close} aria-label={tr('Close Haatmilao AI')} tabIndex={-1} />

      <div
        className="ai-scene"
        aria-hidden
        ref={(el) => {
          if (el) play.current?.(el)
          play.current = null // once
        }}
      >
        <i className="ai-veil" />
        <i className="ai-edge" />
      </div>

      <div className="ai-dock">
        <Pal />
        <div ref={panelRef} tabIndex={-1} className="ai-panel">
          <span className="ai-hands" aria-hidden>
            <i />
            <i />
          </span>
          <header className="ai-head">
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
                {starters.slice(0, 3).map(({ label, icon: Icon, sec }) => (
                  <button key={label} type="button" onClick={() => void send(tr(label))} className={`ai-starter sec-${sec}`}>
                    <Icon size={24} strokeWidth={2} aria-hidden />
                    <span>{tr(label)}</span>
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
                    <div key={i} data-turn>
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
                            className="ai-speak -mb-2 -ml-2"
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
                              className="ai-chip ai-chip-strong mt-2"
                            >
                              {tr('Open')} {pageName(t.action.to)}
                              <ArrowRight size={15} strokeWidth={1.75} />
                            </button>
                          )}
                      {i !== typing && t.action?.type === 'draft_request' && (
                        <div className="ai-card mt-2">
                          <p className="text-xs font-medium text-ink-500">{tr('Draft request')}</p>
                          <p className="mt-1">{t.action.text}</p>
                          <button
                            onClick={() =>
                              t.action?.type === 'draft_request' &&
                              go('/new', { draft: t.action.text })
                            }
                            className="ai-chip ai-chip-strong mt-2"
                          >
                            <PenLine size={15} strokeWidth={1.75} />
                            {tr('Use this draft')}
                          </button>
                        </div>
                      )}
                      {i !== typing && t.action?.type === 'post_tour' && (
                        <div className="ai-card mt-2">
                          <p className="text-xs font-medium text-ink-500">{tr('For your tour group')}</p>
                          <p className="mt-1 whitespace-pre-line">{t.action.text}</p>
                          {t.posted ? (
                            <p className="mt-2 flex items-center gap-1 text-sm font-medium text-accent-strong">
                              <Check size={15} strokeWidth={2.2} /> {tr('Sent to the group')}
                            </p>
                          ) : (
                            <div className="mt-2 flex flex-wrap gap-2">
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
                        <div className="mt-4 flex flex-wrap gap-2">
                          {t.suggestions!.map((s) => (
                            <button key={s} onClick={() => void send(s)} className="ai-chip text-left">
                              {s}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ),
                )}
                {busy && (
                  <p className="flex w-fit gap-2 py-2" aria-label={tr('Thinking')}>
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
            {error && <p role="alert" className="mt-4 text-sm leading-6 text-urgent">{tr(error)}</p>}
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
                className={`ai-icon-btn ${listening ? 'ai-mic-on' : ''}`}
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
        </div>
      </div>
    </div>
  )
}

// The light with a face. Only a picture: what it does is also written in the status line. Its moods are in assistant.css.
function Pal() {
  return (
    <svg className="ai-pal" viewBox="0 0 96 80" aria-hidden>
      <defs>
        <radialGradient id="ai-pal" cx="0.42" cy="0.34" r="0.72">
          <stop offset="0.25" stopColor="#fffdf6" />
          <stop offset="0.62" stopColor="#ffe7b8" />
          <stop offset="1" stopColor="#ffae3d" />
        </radialGradient>
      </defs>
      <path d="M50 4C58 9 57 15 63 18C80 25 90 39 90 56C90 72 82 84 48 84C14 84 6 72 6 56C6 36 20 21 38 17C45 15 44 9 50 4Z" fill="url(#ai-pal)" />
      <ellipse cx="22" cy="53" rx="7" ry="4.5" fill="#ff8fa3" opacity="0.75" />
      <ellipse cx="74" cy="53" rx="7" ry="4.5" fill="#ff8fa3" opacity="0.75" />
      <g className="ai-eyes" fill="#3a1a24">
        <ellipse cx="35" cy="42" rx="5" ry="7" />
        <ellipse cx="61" cy="42" rx="5" ry="7" />
        <circle cx="37" cy="39" r="1.9" fill="#fff" />
        <circle cx="63" cy="39" r="1.9" fill="#fff" />
      </g>
      <path className="ai-smile" d="M41 52Q48 59 55 52" fill="none" stroke="#3a1a24" strokeWidth="3" strokeLinecap="round" />
      <ellipse className="ai-mouth" cx="48" cy="54" rx="6" ry="5" fill="#8c1f3f" />
    </svg>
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
