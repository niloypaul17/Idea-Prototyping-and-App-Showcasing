// The things on a story that people use: a poll, a question box and a countdown. In the viewer they lie on a layer of their
// own above the buttons for the next and the previous story; the editor draws the same cards without buttons.
import { useEffect, useState, type FormEvent } from 'react'
import { Send } from 'lucide-react'
import { errorText, supabase } from '../../lib/supabase'
import { timeLeft, type Overlay, type StoryState } from '../../lib/extras'
import { num, t } from '../../lib/i18n'

export const isLive = (o: Overlay) => o.t === 'poll' || o.t === 'question' || o.t === 'countdown'
export const placeOf = (o: Overlay) => ({ left: `${o.x * 100}%`, top: `${o.y * 100}%`, fontSize: `${o.s * 5}cqw`, rotate: o.r ? `${o.r}deg` : undefined })

function Countdown({ o }: { o: Overlay }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 20_000)
    return () => clearInterval(id)
  }, [])
  const left = timeLeft(o.a ?? '')
  return (
    <span className="st-card st-count">
      <span className="st-ask">{o.v || t('What are you counting down to?')}</span>
      {left ? (
        <span className="st-clock">
          {([[left.d, 'days'], [left.h, 'hours'], [left.m, 'min']] as const).map(([n, word]) => <span key={word}><b>{num(n)}</b> {t(word)}</span>)}
        </span>
      ) : <span>{o.a ? t('It is time!') : t('Choose the day and the time')}</span>}
    </span>
  )
}

/** One card. `use`: what a tap does; without it the card is only a picture (the editor, and my own story). */
export function LiveCard({ o, state, use }: { o: Overlay; state?: StoryState; use?: { answer: (a: { choice?: number; body?: string }) => Promise<void>; typing: (on: boolean) => void } }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  if (o.t === 'countdown') return <Countdown o={o} />
  const send = async (a: { choice?: number; body?: string }) => {
    setBusy(true)
    await use?.answer(a)
    setBusy(false)
  }
  if (o.t === 'poll') {
    const votes = state?.votes, all = votes?.reduce((a, b) => a + b, 0) ?? 0
    return (
      <span className="st-card">
        <span className="st-ask">{o.v || t('Ask something')}</span>
        {(o.o ?? []).map((answer, i) => {
          const share = votes && all ? Math.round((votes[i] / all) * 100) : 0
          const inside = (
            <>
              {votes && <i style={{ width: `${share}%` }} aria-hidden />}
              <span>{answer || t('Answer {n}', { n: i + 1 })}</span>
              {votes && <b>{num(share)}%</b>}
            </>
          )
          return use && state?.voted === undefined
            ? <button key={i} type="button" disabled={busy} className="st-choice" onClick={() => void send({ choice: i })}>{inside}</button>
            : <span key={i} className={`st-choice ${state?.voted === i ? 'is-mine' : ''}`}>{inside}</span>
        })}
        {votes && <span className="st-small">{all === 1 ? t('1 vote') : t('{n} votes', { n: all })}</span>}
      </span>
    )
  }
  return (
    <span className="st-card">
      <span className="st-ask">{o.v || t('Ask something')}</span>
      {state?.answered ? <span className="st-small">{t('Sent. Only the author reads it.')}</span> : use ? (
        <form
          className="flex items-center gap-2"
          onSubmit={(e: FormEvent) => {
            e.preventDefault()
            if (text.trim()) void send({ body: text.trim() })
          }}
        >
          <input value={text} maxLength={200} onChange={(e) => setText(e.target.value)} onFocus={() => use.typing(true)} onBlur={() => use.typing(false)} placeholder={t('Your answer')} aria-label={t('Your answer')} className="st-line" />
          <button type="submit" disabled={busy || !text.trim()} aria-label={t('Send')} className="st-send"><Send size={18} aria-hidden /></button>
        </form>
      ) : <span className="st-line">{t('Your answer')}</span>}
    </span>
  )
}

/** In the viewer: the cards in their places. `onRest`: the story waits while somebody writes. */
export function StoryLive({ id, overlays, mine, state, onRest }: { id: string; overlays: Overlay[]; mine: boolean; state?: StoryState; onRest: (on: boolean) => void }) {
  const [now, setNow] = useState(state)
  const [error, setError] = useState('')
  async function answer(a: { choice?: number; body?: string }) {
    setError('')
    const { data, error: e } = await supabase.rpc('answer_story', { p_id: id, p_choice: a.choice ?? null, p_body: a.body ?? null })
    if (e) return setError(errorText(e))
    setNow(data as StoryState)
    onRest(false)
  }
  return (
    <div className="st-room st-over">
      <div className="st-stage">
        {overlays.filter(isLive).map((o) => <div key={o.t} className="st-placed st-live" style={placeOf(o)}><LiveCard o={o} state={now} use={mine ? undefined : { answer, typing: onRest }} /></div>)}
        {error && <p role="alert" className="st-wrong">{error}</p>}
      </div>
    </div>
  )
}
