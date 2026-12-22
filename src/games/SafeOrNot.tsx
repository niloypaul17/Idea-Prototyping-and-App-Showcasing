// Safe or Not? screen: one situation at a time. Choose Safe or Not safe, see whether you were right and a
// one-line tip, then the next one. After five, the answers go to GamePlay (rules: safe-or-not-rules.ts).
// The app never has the answers (anti-cheat, owner 6 Dec): the cards come without them, and each answer
// and tip comes from the server (`reveal`) after your pick is saved there.
import { useState } from 'react'
import { Check, ShieldAlert, ShieldCheck, X } from 'lucide-react'
import { Button } from '../components/ui'
import type {
  PublicSafePuzzle,
  SafeAnswer,
  SafeReveal,
} from '../../supabase/functions/_shared/games/safe-or-not-rules.ts'
import type { ScreenProps } from './types'
import { t as tr } from '../lib/i18n'

export default function SafeOrNot({ puzzle, onDone, color, busy, reveal }: ScreenProps<PublicSafePuzzle, SafeAnswer>) {
  const [answers, setAnswers] = useState<boolean[]>([])
  const [truth, setTruth] = useState<SafeReveal[]>([]) // what the server revealed, card by card
  const [shown, setShown] = useState(false) // the current card's answer is revealed
  const [asking, setAsking] = useState(false)
  const [askError, setAskError] = useState<string | null>(null)
  const i = shown ? answers.length - 1 : answers.length
  const card = { ...puzzle.cards[i], ...truth[i] }
  const last = answers.length === puzzle.cards.length

  async function choose(safe: boolean) {
    if (!reveal || asking) return
    setAsking(true)
    setAskError(null)
    try {
      const r = (await reveal(answers.length, safe)) as SafeReveal
      setTruth((t) => [...t, r])
      setAnswers((a) => [...a, safe])
      setShown(true)
    } catch (e) {
      setAskError(e instanceof Error ? e.message : 'Could not check your answer. Try again.')
    } finally {
      setAsking(false)
    }
  }
  function next() {
    if (last) onDone(answers)
    else setShown(false)
  }

  const picked = shown ? answers[i] : null
  const right = picked !== null && picked === card.safe
  return (
    <div>
      <ol className="flex gap-1.5" aria-label={tr('Progress')}>
        {puzzle.cards.map((_, k) => (
          <li
            key={k}
            className="h-1.5 flex-1 rounded-full"
            style={{
              background:
                k < answers.length
                  ? answers[k] === truth[k]?.safe
                    ? 'var(--color-accent)'
                    : 'var(--color-urgent)'
                  : k === i
                    ? color
                    : 'rgb(27 26 23 / 0.1)',
            }}
          />
        ))}
      </ol>

      <article key={i} className="game-result-pop glass-strong mt-4 rounded-2xl p-5">
        <p className="text-[13px] font-medium text-ink-500">
          {tr('Situation')} {i + 1} {tr('of')} {puzzle.cards.length}
        </p>
        <p className="mt-2 text-[19px] font-medium leading-7 text-ink-950">{card.text}</p>
        {shown && (
          <div
            className={`mt-4 flex gap-2 rounded-[14px] p-3 text-[15px] leading-5 ${
              right ? 'bg-accent-tint text-accent-strong' : 'bg-urgent-tint text-urgent'
            }`}
            role="status"
          >
            {right ? <Check size={18} strokeWidth={2} className="mt-px shrink-0" /> : <X size={18} strokeWidth={2} className="mt-px shrink-0" />}
            <span>
              <span className="font-semibold">{right ? tr('Right. ') : tr('Not quite: this is {v1}. ', { v1: card.safe ? tr('safe') : tr('not safe') })}</span>
              {tr(card.tip)}
            </span>
          </div>
        )}
      </article>

      {askError && <p className="mt-3 text-[15px] text-urgent" role="alert">{askError}</p>}
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        {!shown ? (
          <>
            <button
              type="button"
              onClick={() => void choose(true)}
              disabled={asking}
              className="flex h-16 items-center justify-center gap-2 rounded-[18px] bg-accent text-[17px] font-semibold text-on-accent active:scale-[0.98]"
            >
              <ShieldCheck size={22} strokeWidth={1.75} /> {tr('Safe')}
            </button>
            <button
              type="button"
              onClick={() => void choose(false)}
              disabled={asking}
              className="flex h-16 items-center justify-center gap-2 rounded-[18px] bg-urgent text-[17px] font-semibold text-white active:scale-[0.98]"
            >
              <ShieldAlert size={22} strokeWidth={1.75} /> {tr('Not safe')}
            </button>
          </>
        ) : (
          <Button className="col-span-2" onClick={next} busy={busy}>
            {last ? tr('See my score') : tr('Next situation')}
          </Button>
        )}
      </div>
    </div>
  )
}
