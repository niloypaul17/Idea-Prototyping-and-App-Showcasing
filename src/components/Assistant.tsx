// "Ask AI": a floating button and a chat sheet for help with using Haatmilao.
// The answers come from the ai-assistant Edge Function (5 safety layers, see
// supabase/functions/_shared/assistant-guard.ts). A suggested action is only a button: the
// person decides. The chat is kept for this browser tab only (sessionStorage).
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { ArrowRight, PenLine, Send, Sparkles, X } from 'lucide-react'
import { askAssistant, pageName, type ChatTurn } from '../lib/assistant'

const STORE = 'hm-assistant-chat'
const OPEN_EVENT = 'hm-open-assistant'

// Any button can open the assistant (the phone top bar uses this)
export const openAssistant = () => window.dispatchEvent(new Event(OPEN_EVENT))

// Phone top bar: a small "Ask AI" chip (the floating button is for tablets and laptops)
export function AskAiChip() {
  return (
    <button
      onClick={openAssistant}
      className="flex h-8 items-center gap-1 rounded-full bg-accent-tint px-2.5 text-[13px] font-semibold text-accent-strong"
      aria-label="Ask AI about Haatmilao"
    >
      <Sparkles size={15} strokeWidth={2} aria-hidden />
      Ask AI
    </button>
  )
}
const MAX = 400
const SUGGESTIONS = [
  'How do credits work?',
  'Help me ask for something',
  'What is a Relay Chain?',
  'How do I keep my streak?',
]

export function Assistant() {
  const [open, setOpen] = useState(false)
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
  const endRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const navigate = useNavigate()

  useEffect(() => {
    sessionStorage.setItem(STORE, JSON.stringify(turns.slice(-20)))
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [turns, busy])

  useEffect(() => {
    const show = () => setOpen(true)
    window.addEventListener(OPEN_EVENT, show)
    return () => window.removeEventListener(OPEN_EVENT, show)
  }, [])

  // Esc closes; focus the box when it opens
  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  async function send(message: string) {
    const q = message.trim()
    if (!q || busy) return
    setError('')
    setText('')
    const before = turns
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
    setOpen(false)
    navigate(to, state ? { state } : undefined)
  }

  return (
    <>
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="glass-strong fixed right-6 bottom-6 z-[1100] hidden h-12 items-center gap-2 rounded-full px-4 text-[15px] font-medium text-ink-950 shadow-lg transition-transform active:scale-95 md:flex"
          aria-label="Ask AI about Haatmilao"
        >
          <Sparkles size={18} strokeWidth={1.75} className="text-accent" />
          Ask AI
        </button>
      )}

      {open && (
        <div
          className="fixed inset-0 z-[1200]"
          role="dialog"
          aria-modal="true"
          aria-label="Haatmilao assistant"
        >
          <button
            className="absolute inset-0 bg-ink-950/25"
            onClick={() => setOpen(false)}
            aria-label="Close assistant"
            tabIndex={-1}
          />
          <section className="glass-strong absolute inset-x-0 bottom-0 flex h-[78dvh] flex-col rounded-t-[26px] md:inset-x-auto md:right-6 md:bottom-6 md:h-[600px] md:w-[400px] md:rounded-[26px]">
            <header className="flex items-center gap-2 border-b border-ink-900/8 px-4 py-3">
              <span className="flex size-8 items-center justify-center rounded-full bg-accent-tint text-accent-strong">
                <Sparkles size={16} strokeWidth={1.75} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-ink-950">Haatmilao assistant</p>
                <p className="text-[11px] text-ink-500">Only about this app · can make mistakes</p>
              </div>
              {turns.length > 0 && (
                <button
                  onClick={() => setTurns([])}
                  className="rounded-lg px-2 py-1 text-xs text-ink-500 hover:bg-ink-100"
                >
                  Clear
                </button>
              )}
              <button
                onClick={() => setOpen(false)}
                className="flex size-9 items-center justify-center rounded-lg text-ink-700 hover:bg-ink-100"
                aria-label="Close"
              >
                <X size={18} strokeWidth={1.75} />
              </button>
            </header>

            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
              {turns.length === 0 && (
                <div>
                  <p className="text-sm leading-5 text-ink-700">
                    Hi! I can help you use Haatmilao: asking for help, credits, your streak, Relay
                    Chain and staying safe. I can also open a page or draft a request for you.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {SUGGESTIONS.map((s) => (
                      <button
                        key={s}
                        onClick={() => void send(s)}
                        className="hairline rounded-full bg-surface/70 px-3 py-1.5 text-[13px] text-ink-900 hover:bg-surface"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {turns.map((t, i) =>
                t.role === 'user' ? (
                  <p
                    key={i}
                    className="ml-auto w-fit max-w-[85%] rounded-[18px] rounded-br-md bg-ink-900 px-3.5 py-2 text-sm leading-5 text-paper"
                  >
                    {t.text}
                  </p>
                ) : (
                  <div key={i} className="max-w-[90%]">
                    <p className="hairline w-fit rounded-[18px] rounded-bl-md bg-surface/80 px-3.5 py-2 text-sm leading-5 text-ink-950">
                      {t.text}
                    </p>
                    {t.action?.type === 'navigate' && (
                      <button
                        onClick={() => go(t.action!.type === 'navigate' ? t.action!.to : '/')}
                        className="btn-glass mt-2 h-9 px-3 text-[13px]"
                      >
                        Open {pageName(t.action.to)}
                        <ArrowRight size={15} strokeWidth={1.75} />
                      </button>
                    )}
                    {t.action?.type === 'draft_request' && (
                      <div className="glass-lite mt-2 rounded-[16px] p-3">
                        <p className="text-[11px] font-medium text-ink-500">Draft request</p>
                        <p className="mt-0.5 text-sm text-ink-950">{t.action.text}</p>
                        <button
                          onClick={() =>
                            t.action?.type === 'draft_request' &&
                            go('/new', { draft: t.action.text })
                          }
                          className="btn-primary mt-2 h-9 px-3 text-[13px]"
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
                  className="flex w-fit gap-1 rounded-[18px] bg-surface/80 px-3.5 py-3"
                  aria-label="Thinking"
                >
                  {[0, 1, 2].map((d) => (
                    <span
                      key={d}
                      className="typing-dot size-1.5 rounded-full bg-ink-500"
                      style={{ animationDelay: `${d * 160}ms` }}
                    />
                  ))}
                </p>
              )}
              {error && <p className="text-sm text-urgent">{error}</p>}
              <div ref={endRef} />
            </div>

            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault()
                void send(text)
              }}
              className="border-t border-ink-900/8 px-3 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]"
            >
              <div className="flex items-end gap-2">
                <textarea
                  ref={inputRef}
                  value={text}
                  maxLength={MAX}
                  rows={1}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      void send(text)
                    }
                  }}
                  placeholder="Ask about Haatmilao…"
                  aria-label="Your question"
                  className="hairline max-h-28 min-h-11 flex-1 resize-none rounded-[14px] bg-surface/80 px-3 py-2.5 text-base leading-6 focus:border-accent focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy || text.trim().length < 2}
                  className="btn-primary size-11 shrink-0 rounded-full p-0 disabled:opacity-40"
                  aria-label="Send"
                >
                  <Send size={17} strokeWidth={1.75} />
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-ink-500">
                Don’t share phone numbers or passwords here. Powered by free Gemini / Groq.
              </p>
            </form>
          </section>
        </div>
      )}
    </>
  )
}
