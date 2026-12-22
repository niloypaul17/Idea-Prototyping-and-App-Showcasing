// "Enter the code": six boxes for the 6-digit code we email. Typing moves to the next box, Backspace
// goes back, pasting or the phone's one-time-code suggestion fills all six, and the code is checked
// as soon as the sixth digit is in (no button). Wrong code: the boxes shake and clear. Right code:
// the boxes fold into a green tick, then `onDone` runs. Resend unlocks after 60 seconds.
import { useEffect, useRef, useState } from 'react'
import { Check, RotateCw } from 'lucide-react'
import './code.css'
import { t as tr } from '../lib/i18n'

type Phase = 'typing' | 'checking' | 'wrong' | 'right'

export function CodeEntry({
  email,
  verify,
  resend,
  onDone,
  title = 'Enter the code',
}: {
  email: string
  /** check the code; '' when it is right, otherwise the message to show */
  verify: (code: string) => Promise<string>
  /** send a new code; '' when sent, otherwise the message to show */
  resend: () => Promise<string>
  onDone: () => void
  title?: string
}) {
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''))
  const [phase, setPhase] = useState<Phase>('typing')
  const [message, setMessage] = useState('')
  const [wait, setWait] = useState(60)
  const boxes = useRef<(HTMLInputElement | null)[]>([])

  useEffect(() => {
    boxes.current[0]?.focus()
  }, [])
  useEffect(() => {
    if (wait <= 0) return
    const t = window.setTimeout(() => setWait((w) => w - 1), 1000)
    return () => window.clearTimeout(t)
  }, [wait])

  async function check(code: string) {
    setPhase('checking')
    setMessage('')
    const err = await verify(code)
    if (err) {
      setPhase('wrong')
      setMessage(err)
      window.setTimeout(() => {
        setDigits(Array(6).fill(''))
        setPhase('typing')
        boxes.current[0]?.focus()
      }, 520)
      return
    }
    setPhase('right')
    window.setTimeout(onDone, 900)
  }

  function fill(from: number, text: string) {
    const clean = text.replace(/\D/g, '')
    if (!clean) return
    const next = [...digits]
    let i = from
    for (const ch of clean) {
      if (i > 5) break
      next[i++] = ch
    }
    setDigits(next)
    if (next.every(Boolean)) void check(next.join(''))
    else boxes.current[Math.min(i, 5)]?.focus()
  }

  const locked = phase === 'checking' || phase === 'right'

  return (
    <div className={`code-card is-${phase}`}>
      <div className="code-sheen" aria-hidden />
      <div className="relative">
        <h2 className="text-center text-[20px] font-semibold tracking-tight text-ink-950">{title}</h2>
        <p className="mt-1 text-center text-[13px] text-ink-500">
          {tr('Sent to')} <span className="font-medium text-ink-700">{email}</span>
        </p>

        <div className="code-row" role="group" aria-label={tr('6-digit code')}>
          {digits.map((d, i) => (
            <input
              key={i}
              ref={(el) => {
                boxes.current[i] = el
              }}
              className={`code-box ${d ? 'is-filled' : ''}`}
              style={{ ['--i' as string]: i }}
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={i === 0 ? 6 : 1}
              autoComplete={i === 0 ? 'one-time-code' : 'off'}
              aria-label={tr('Digit {v1}', { v1: i + 1 })}
              disabled={locked}
              value={d}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                const v = e.target.value
                if (v.length > 1) return fill(i, v) // autofill or fast typing
                const next = [...digits]
                next[i] = v.replace(/\D/g, '')
                setDigits(next)
                if (next[i] && i < 5) boxes.current[i + 1]?.focus()
                if (next.every(Boolean)) void check(next.join(''))
              }}
              onKeyDown={(e) => {
                if (e.key === 'Backspace' && !digits[i] && i > 0) {
                  const next = [...digits]
                  next[i - 1] = ''
                  setDigits(next)
                  boxes.current[i - 1]?.focus()
                } else if (e.key === 'ArrowLeft' && i > 0) boxes.current[i - 1]?.focus()
                else if (e.key === 'ArrowRight' && i < 5) boxes.current[i + 1]?.focus()
              }}
              onPaste={(e) => {
                e.preventDefault()
                fill(i, e.clipboardData.getData('text'))
              }}
            />
          ))}
          <span className="code-tick" aria-hidden>
            <Check size={34} strokeWidth={2.6} />
          </span>
        </div>

        <p className="code-status" aria-live="polite">
          {phase === 'checking' && tr('Checking...')}
          {phase === 'right' && tr('Code accepted')}
          {(phase === 'wrong' || phase === 'typing') && message}
        </p>

        <div className="mt-1 flex justify-center">
          <button
            type="button"
            className="code-resend"
            disabled={wait > 0 || locked}
            onClick={async () => {
              setMessage('')
              const err = await resend()
              if (err) setMessage(err)
              else {
                setMessage(tr('A new code is on its way.'))
                setWait(60)
              }
            }}
          >
            <RotateCw size={14} strokeWidth={2} aria-hidden />
            {wait > 0 ? (
              <>
                {tr('Resend in')} <span className="tabular-nums">0:{String(wait).padStart(2, '0')}</span>
              </>
            ) : (
              tr('Resend code')
            )}
          </button>
        </div>
        <p className="mt-3 text-center text-xs text-ink-500">
          {tr('The code works for 5 minutes. Check your spam folder if it is not in your inbox.')}
        </p>
      </div>
    </div>
  )
}
