// A date typed into three boxes (day, month, year) instead of a calendar pop-up (owner, 16 Dec). The value is
// the same "YYYY-MM-DD" a date input gives ('' while unfinished, impossible or outside min/max). With `time`, a
// time box follows and the value is "YYYY-MM-DDTHH:MM".
import { useRef, useState, type FocusEvent } from 'react'
import { joinDate, splitDate } from '../lib/dateParts'
import { inputClass } from './ui'
import { t as tr } from '../lib/i18n'

const BOXES = [
  { name: 'Day', hint: 'DD', len: 2, auto: 'bday-day' },
  { name: 'Month', hint: 'MM', len: 2, auto: 'bday-month' },
  { name: 'Year', hint: 'YYYY', len: 4, auto: 'bday-year' },
]

export function DateBoxes({ value, onChange, label, id, min, max, time, birthday, invalid, describedBy, onBlur, className = inputClass }: {
  value: string
  onChange: (v: string) => void
  label: string
  id?: string
  min?: string
  max?: string
  time?: boolean
  birthday?: boolean
  invalid?: boolean
  describedBy?: string
  onBlur?: () => void
  className?: string
}) {
  const [parts, setParts] = useState(() => splitDate(value))
  const [clock, setClock] = useState(value.slice(11, 16))
  const [seen, setSeen] = useState(value)
  const boxes = useRef<(HTMLInputElement | null)[]>([])

  const iso = joinDate(...parts)
  const low = iso !== '' && min !== undefined && iso < min
  const high = iso !== '' && max !== undefined && iso > max
  const made = (date: string, t: string) => (!date ? '' : !time ? date : t ? `${date}T${t}` : '')

  // the parent changed the value itself (a check-out moved with the check-in): show that
  if (value !== seen) {
    setSeen(value)
    if (value && value !== made(iso, clock)) {
      setParts(splitDate(value))
      setClock(value.slice(11, 16))
    }
  }
  function send(next: [string, string, string], t: string) {
    const date = joinDate(...next)
    const ok = date && !(min && date < min) && !(max && date > max)
    onChange(made(ok ? date : '', t))
  }
  function type(i: number, text: string) {
    const next = [...parts] as [string, string, string]
    next[i] = text.replace(/\D/g, '').slice(0, BOXES[i].len)
    setParts(next)
    send(next, clock)
    if (i < 2 && next[i].length === 2 && parts[i].length < 2) boxes.current[i + 1]?.focus()
  }
  const left = (e: FocusEvent) => !e.currentTarget.contains(e.relatedTarget) && onBlur?.()

  return (
    <div role="group" aria-label={label} onBlur={left}>
      <div className="flex gap-2">
        {BOXES.map((b, i) => (
          <input
            key={b.name}
            ref={(el) => {
              boxes.current[i] = el
            }}
            id={i === 0 ? id : undefined}
            type="text"
            inputMode="numeric"
            autoComplete={birthday ? b.auto : 'off'}
            aria-label={`${label}: ${tr(b.name).toLowerCase()}`}
            aria-describedby={describedBy}
            aria-invalid={invalid || low || high || undefined}
            placeholder={tr(b.hint)}
            value={parts[i]}
            onChange={(e) => type(i, e.target.value)}
            onKeyDown={(e) => e.key === 'Backspace' && !parts[i] && i > 0 && (e.preventDefault(), boxes.current[i - 1]?.focus())}
            className={`${className} min-w-0! px-1! text-center tabular-nums ${i === 2 ? 'flex-[1.7]' : 'flex-1'} basis-0`}
          />
        ))}
      </div>
      {time && (
        <input type="time" aria-label={tr('{label}: time', { label })} value={clock} onChange={(e) => (setClock(e.target.value), send(parts, e.target.value))} className={`${className} mt-2`} />
      )}
      {(low || high) && <p role="alert" className="mt-1 text-xs text-urgent">{low ? tr('Choose {v1} or later.', { v1: splitDate(min!).join('/') }) : tr('Choose {v1} or earlier.', { v1: splitDate(max!).join('/') })}</p>}
    </div>
  )
}
