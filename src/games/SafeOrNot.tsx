// Safe or Not? screen: one situation at a time. Choose Safe or Not safe, see whether you were right and a
// one-line tip, then the next one. After five, the answers go to GamePlay (rules: safe-or-not.ts).
import { useState } from 'react'
import { Check, ShieldAlert, ShieldCheck, X } from 'lucide-react'
import { Button } from '../components/ui'
import type { SafeAnswer, SafePuzzle } from '../../supabase/functions/_shared/games/safe-or-not.ts'
import type { ScreenProps } from './types'

export default function SafeOrNot({ puzzle, onDone, color, busy }: ScreenProps<SafePuzzle, SafeAnswer>) {
  const [answers, setAnswers] = useState<boolean[]>([])
  const [shown, setShown] = useState(false) // the current card's answer is revealed
  const i = shown ? answers.length - 1 : answers.length
  const card = puzzle.cards[i]
  const last = answers.length === puzzle.cards.length

  function choose(safe: boolean) {
    setAnswers((a) => [...a, safe])
    setShown(true)
  }
  function next() {
    if (last) onDone(answers)
    else setShown(false)
  }

  const picked = shown ? answers[i] : null
  const right = picked !== null && picked === card.safe
  return (
    <div>
      <ol className="flex gap-1.5" aria-label="Progress">
        {puzzle.cards.map((c, k) => (
          <li
            key={k}
            className="h-1.5 flex-1 rounded-full"
            style={{
              background:
                k < answers.length
                  ? answers[k] === c.safe
                    ? 'var(--color-accent)'
                    : 'var(--color-urgent)'
                  : k === i
                    ? color
                    : 'rgb(27 26 23 / 0.1)',
            }}
          />
        ))}
      </ol>

      <article key={i} className="game-result-pop glass-strong mt-4 rounded-[24px] p-5">
        <p className="text-[13px] font-medium text-ink-500">
          Situation {i + 1} of {puzzle.cards.length}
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
              <span className="font-semibold">{right ? 'Right. ' : `Not quite: this is ${card.safe ? 'safe' : 'not safe'}. `}</span>
              {card.tip}
            </span>
          </div>
        )}
      </article>

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        {!shown ? (
          <>
            <button
              type="button"
              onClick={() => choose(true)}
              className="flex h-16 items-center justify-center gap-2 rounded-[18px] bg-accent text-[17px] font-semibold text-white active:scale-[0.98]"
            >
              <ShieldCheck size={22} strokeWidth={1.75} /> Safe
            </button>
            <button
              type="button"
              onClick={() => choose(false)}
              className="flex h-16 items-center justify-center gap-2 rounded-[18px] bg-urgent text-[17px] font-semibold text-white active:scale-[0.98]"
            >
              <ShieldAlert size={22} strokeWidth={1.75} /> Not safe
            </button>
          </>
        ) : (
          <Button className="col-span-2" onClick={next} busy={busy}>
            {last ? 'See my score' : 'Next situation'}
          </Button>
        )}
      </div>
    </div>
  )
}
