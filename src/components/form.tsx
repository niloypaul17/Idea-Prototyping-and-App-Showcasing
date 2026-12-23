// Form pieces shared by sign-up, sign-in, password reset and profile settings.
// Errors wait until you leave a field (blur), then show under it with an icon, linked to the input
// by aria-describedby so screen readers read them too. While you type in a field that already shows
// an error, it updates live, so it disappears the moment the value is fixed.
import { useId, useMemo, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { AlertCircle, Check } from 'lucide-react'
import { passwordRules, passwordStrength } from '../lib/validate'
import './form.css'
import { t as tr } from '../lib/i18n'

export const fieldInput =
  'hairline h-12 w-full rounded-[12px] bg-surface/80 px-3 text-base text-ink-900 shadow-[inset_0_1px_2px_rgb(27_26_23/0.06)] transition-[border-color,background-color,box-shadow] placeholder:text-ink-500 focus:border-accent-strong focus:bg-surface focus:outline-none'

/** Touched state for a set of fields: errors show only after the first blur (or a submit attempt). */
export function useTouched<K extends string>() {
  const [touched, setTouched] = useState<Partial<Record<K, boolean>>>({})
  return {
    touched,
    touch: (k: K) => setTouched((t) => (t[k] ? t : { ...t, [k]: true })),
    touchAll: (keys: K[]) => setTouched(Object.fromEntries(keys.map((k) => [k, true])) as Record<K, boolean>),
  }
}

/** Label + control + error line. `children` receives the ids to put on the input. */
export function FormField({
  label,
  error,
  show,
  hint,
  children,
}: {
  label: string
  error: string
  show: boolean
  hint?: ReactNode
  children: (a: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode
}) {
  const id = useId()
  const errId = `${id}-err`
  const hintId = `${id}-hint`
  const visible = show && Boolean(error)
  const describedBy = [visible ? errId : '', hint ? hintId : ''].filter(Boolean).join(' ') || undefined
  return (
    <div className={`form-field ${visible ? 'is-invalid' : ''}`}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink-700">
        {label}
      </label>
      {children({ id, describedBy, invalid: visible })}
      {hint && (
        <div id={hintId} className="mt-1.5 text-xs leading-4 text-ink-500">
          {hint}
        </div>
      )}
      <div aria-live="polite">
        {visible && (
          <p id={errId} className="form-error">
            <AlertCircle size={14} strokeWidth={2} aria-hidden className="mt-px shrink-0" />
            <span>{tr(error)}</span>
          </p>
        )}
      </div>
    </div>
  )
}

/** The eye button: an open eye; showing the password draws a slash across it and the pupil closes. */
export function EyeToggle({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className={`eye-btn ${shown ? 'is-shown' : ''}`}
      onClick={onToggle}
      aria-label={shown ? tr('Hide password') : tr('Show password')}
      aria-pressed={shown}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
        <path className="eye-lid" d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" />
        <circle className="eye-pupil" cx="12" cy="12" r="3" />
        <path className="eye-slash" d="M4 4l16 16" />
      </svg>
    </button>
  )
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'>

export function PasswordInput({
  value,
  onChange,
  invalid,
  ...rest
}: InputProps & { value: string; onChange: (v: string) => void; invalid?: boolean }) {
  const [shown, setShown] = useState(false)
  return (
    <div className="relative">
      <input
        {...rest}
        type={shown ? 'text' : 'password'}
        className={`${fieldInput} pr-12`}
        aria-invalid={invalid || undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoCapitalize="none"
        spellCheck={false}
      />
      <div className="absolute inset-y-0 right-1 flex items-center">
        <EyeToggle shown={shown} onToggle={() => setShown((s) => !s)} />
      </div>
    </div>
  )
}

/** The strength bar under a new password, with the five rules ticked off as they are met. */
export function StrengthMeter({ password }: { password: string }) {
  const s = passwordStrength(password)
  const r = passwordRules(password)
  const label = { empty: 'Use 8 or more characters', weak: 'Weak', moderate: 'Moderate', strong: 'Strong' }[s.level]
  const rules: [boolean, string][] = [
    [r.length, '8 or more characters'],
    [r.upper, 'A capital letter'],
    [r.lower, 'A small letter'],
    [r.number, 'A number'],
    [r.symbol, 'A symbol (! @ # ?)'],
  ]
  return (
    <div className="mt-2">
      <div className="flex items-center gap-2">
        <div className={`strength-track is-${s.level}`} aria-hidden>
          <span style={{ transform: `scaleX(${Math.max(0.04, s.score)})` }} />
        </div>
        <span className={`strength-label is-${s.level}`} aria-live="polite">
          {tr(label)}
        </span>
      </div>
      <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
        {rules.map(([ok, text]) => (
          <li key={text} className={`rule ${ok ? 'is-ok' : ''}`}>
            <span className="rule-dot" aria-hidden>
              <Check size={10} strokeWidth={3} />
            </span>
            {text}
            <span className="sr-only">{ok ? tr(' (done)') : tr(' (missing)')}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** +880 fixed in front, then the 10 digits. Pasting 01712-345678 or +8801712345678 also works. */
export function PhoneInput({
  digits,
  onDigits,
  invalid,
  ...rest
}: InputProps & { digits: string; onDigits: (d: string) => void; invalid?: boolean }) {
  return (
    <div className={`phone-wrap hairline ${invalid ? 'is-invalid' : ''}`}>
      <span className="phone-prefix" aria-hidden>
        +880
      </span>
      <input
        {...rest}
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        placeholder={tr('17XXXXXXXX')}
        aria-invalid={invalid || undefined}
        className="phone-input"
        value={digits}
        onChange={(e) => {
          let d = e.target.value.replace(/\D/g, '')
          if (d.startsWith('880')) d = d.slice(3)
          if (d.startsWith('0')) d = d.slice(1)
          onDigits(d.slice(0, 10))
        }}
      />
    </div>
  )
}

/** Type to narrow the list, pick with a tap or the arrow keys and Enter. Only listed cities count. */
export function CityInput({
  value,
  onChange,
  options,
  invalid,
  id,
  describedBy,
  onBlur,
  placeholder = 'Start typing, like Dhaka',
}: {
  value: string
  onChange: (v: string) => void
  options: string[]
  invalid?: boolean
  id: string
  describedBy?: string
  onBlur?: () => void
  placeholder?: string
}) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const listId = `${id}-list`
  const blurTimer = useRef(0)
  const matches = useMemo(() => {
    const q = value.trim().toLowerCase()
    if (!q) return options.slice(0, 80)
    const starts = options.filter((o) => o.toLowerCase().startsWith(q))
    const has = options.filter((o) => !o.toLowerCase().startsWith(q) && o.toLowerCase().includes(q))
    return [...starts, ...has].slice(0, 80)
  }, [value, options])

  const pick = (v: string) => {
    onChange(v)
    setOpen(false)
  }

  return (
    <div className="relative">
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && matches[active] ? `${listId}-${active}` : undefined}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        placeholder={tr(placeholder)}
        className={fieldInput}
        value={value}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChange(e.target.value)
          setActive(0)
          setOpen(true)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setOpen(true)
            setActive((a) => Math.min(a + 1, matches.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((a) => Math.max(a - 1, 0))
          } else if (e.key === 'Enter' && open && matches[active]) {
            e.preventDefault()
            pick(matches[active])
          } else if (e.key === 'Escape') setOpen(false)
        }}
        onBlur={() => {
          // let a tap on the list land first
          blurTimer.current = window.setTimeout(() => {
            setOpen(false)
            // a typed name in other letter case still counts
            const exact = options.find((o) => o.toLowerCase() === value.trim().toLowerCase())
            if (exact && exact !== value) onChange(exact)
            onBlur?.()
          }, 120)
        }}
      />
      {open && matches.length > 0 && (
        <ul id={listId} role="listbox" className="pop city-list glass-strong" aria-label={tr('Cities')}>
          {matches.map((m, i) => (
            <li
              key={m}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? 'is-active' : ''}
              onPointerDown={(e) => {
                e.preventDefault()
                window.clearTimeout(blurTimer.current)
                pick(m)
                onBlur?.()
              }}
            >
              {m}
            </li>
          ))}
        </ul>
      )}
      {open && matches.length === 0 && (
        <div className="pop city-list glass-strong px-3 py-2.5 text-sm text-ink-500">
          {tr('No city with that name. Check the spelling.')}
        </div>
      )}
    </div>
  )
}

/** Accepting the Terms and the Privacy Policy (links open in a new tab, so the form keeps its values). */
export function TermsCheck({
  checked,
  onChange,
  error,
  show,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  error: string
  show: boolean
}) {
  const id = useId()
  const visible = show && Boolean(error)
  return (
    <div>
      <label className="terms-check" htmlFor={id}>
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-describedby={visible ? `${id}-err` : undefined}
          aria-invalid={visible || undefined}
        />
        <span className="terms-box" aria-hidden>
          <Check size={13} strokeWidth={3} />
        </span>
        <span className="text-sm leading-5 text-ink-700">
          {tr('I am 13 or older and I accept the')}{' '}
          <a href="/terms" target="_blank" rel="noopener" className="font-medium text-accent-strong underline">
            {tr('Terms and Conditions')}
          </a>{' '}
          {tr('and the')}{' '}
          <a href="/privacy" target="_blank" rel="noopener" className="font-medium text-accent-strong underline">
            {tr('Privacy Policy')}
          </a>
          .
        </span>
      </label>
      {visible && (
        <p id={`${id}-err`} className="form-error">
          <AlertCircle size={14} strokeWidth={2} aria-hidden className="mt-px shrink-0" />
          <span>{tr(error)}</span>
        </p>
      )}
    </div>
  )
}
