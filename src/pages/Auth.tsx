import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { ArrowLeft, Mail, X } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { afterLoginPath } from '../lib/afterLogin'
import { Button, Field, Notice, inputClass } from '../components/ui'
import { Backdrop } from '../components/Backdrop'
import { morphTo } from '../lib/morph'
import { IconOrbit } from '../components/IconOrbit'
import { TESTING } from '../lib/testing'
import { TestingNotice } from '../components/TestingNotice'
import '../components/auth.css'

// Sign in (/login) or sign up (/login?mode=signup).
// The page is only: Back, a top button that switches to the other one, the turning ring of feature icons
// around the logo (IconOrbit; coming from the welcome page the folded feature tiles glide onto it),
// and three buttons: Apple and Google (shown only for now: the owner will decide later, so they do
// nothing) and Email, which opens a glass sheet with the form.
// While TESTING (src/lib/testing.ts): sign in only, no Apple / Google, and the testing notice pops up.
export default function Auth() {
  const [params, setParams] = useSearchParams()
  const mode: 'signin' | 'signup' = !TESTING && params.get('mode') === 'signup' ? 'signup' : 'signin'
  const { state } = useLocation()
  // coming from the welcome page with a view transition: the ring glides in from there, at its angle
  const [entry] = useState(() => {
    const st = state as { fromWelcome?: boolean; orbitAngle?: number } | null
    return {
      morphing: Boolean(st?.fromWelcome) && 'startViewTransition' in document,
      angle: st?.orbitAngle ?? 0,
    }
  })
  const [sheet, setSheet] = useState<'closed' | 'open' | 'closing'>('closed')
  const [leaving, setLeaving] = useState(false)
  const angle = useRef(0) // the icon ring's angle right now (for the way back)
  const navigate = useNavigate()
  const verb = mode === 'signup' ? 'Sign up' : 'Sign in'

  const switchMode = () =>
    setParams(mode === 'signup' ? {} : { mode: 'signup' }, { replace: true, state })

  return (
    // auth-enter: the bar and buttons rise in after the ring lands; auth-leave: everything sinks away
    <div
      className={`relative mx-auto flex min-h-dvh w-full max-w-[480px] flex-col px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(20px,env(safe-area-inset-bottom))] ${sheet === 'open' ? 'auth-sheet-up' : ''} ${entry.morphing ? 'auth-enter' : ''} ${leaving ? 'auth-leave' : ''}`}
    >
      <Backdrop />
      <header className="flex items-center justify-between">
        <Link
          to="/welcome"
          onClick={(e) => {
            e.preventDefault()
            if (leaving) return
            // the way in, backwards: the bar and buttons sink while the ring settles back to its start
            // size, then its icons glide onto the welcome page's tiles, which open into cards there
            setLeaving(true)
            window.setTimeout(
              () => morphTo(navigate, '/welcome', { fromAuth: true, orbitAngle: angle.current }),
              320,
            )
          }}
          className="btn-glass size-11 rounded-full p-0 text-ink-700"
          aria-label="Back"
        >
          <ArrowLeft size={20} strokeWidth={1.5} />
        </Link>
        {TESTING ? (
          <Link to="/terms" className="btn-glass h-11 rounded-full px-5 text-[15px]">
            Terms
          </Link>
        ) : (
          <button
            type="button"
            onClick={switchMode}
            className="btn-glass h-11 rounded-full px-5 text-[15px]"
          >
            {/* the other page */}
            <span key={mode} className="rise-in">
              {mode === 'signup' ? 'Sign in' : 'Sign up'}
            </span>
          </button>
        )}
      </header>
      <TestingNotice page="signin" delay={entry.morphing ? 1100 : 500} />

      <h1 className="sr-only">{mode === 'signup' ? 'Create your Haatmilao account' : 'Sign in to Haatmilao'}</h1>

      <main className="flex flex-1 items-center">
        <IconOrbit morphing={entry.morphing} startAngle={entry.angle} angleOut={angle} />
      </main>

      <div className="auth-actions space-y-2.5">
        {/* Apple and Google: shown only for now (no action yet); hidden while testing */}
        {!TESTING && (
          <>
            <button type="button" className="auth-btn auth-apple">
              <AppleLogo /> {verb} with Apple
            </button>
            <button type="button" className="auth-btn auth-google">
              <GoogleLogo /> {verb} with Google
            </button>
          </>
        )}
        <button
          type="button"
          className="auth-btn btn-primary"
          onClick={() => setSheet('open')}
        >
          <Mail size={19} strokeWidth={1.8} /> {verb} with email
        </button>
        {TESTING && (
          <p className="pt-1 text-center text-xs leading-5 text-ink-500">
            In testing: registration is closed. By signing in you agree to the{' '}
            <Link to="/terms" className="font-medium text-accent-strong hover:underline">
              Terms and privacy
            </Link>
          </p>
        )}
      </div>

      {sheet !== 'closed' && (
        <EmailSheet
          mode={mode}
          closing={sheet === 'closing'}
          onClose={() => {
            setSheet('closing')
            window.setTimeout(() => setSheet('closed'), 280)
          }}
          onSwitch={switchMode}
        />
      )}
    </div>
  )
}

// The email form in a glass sheet from the bottom. Close: ✕, Esc, tap outside, or swipe it down.
function EmailSheet({
  mode,
  closing,
  onClose,
  onSwitch,
}: {
  mode: 'signin' | 'signup'
  closing: boolean
  onClose: () => void
  onSwitch: () => void
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const sheetRef = useRef<HTMLDivElement>(null)
  const pull = useRef({ id: -1, startY: 0, dy: 0 })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const result =
      mode === 'signup'
        ? await supabase.auth.signUp({
            email,
            password,
            options: { data: { full_name: name.trim() } },
          })
        : await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (result.error) return setError(errorText(result.error))
    if (!result.data.session)
      return setError('Check your email to confirm the account, then sign in.')
    navigate(afterLoginPath(), { replace: true })
  }

  // swipe down on the top bar of the sheet to close it
  function down(e: PointerEvent) {
    // not from the ✕ button: capturing the pointer here would take its click away
    if ((e.target as Element).closest('button')) return
    pull.current = { id: e.pointerId, startY: e.clientY, dy: 0 }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent) {
    const p = pull.current
    if (e.pointerId !== p.id || !sheetRef.current) return
    p.dy = Math.max(0, e.clientY - p.startY)
    sheetRef.current.style.transition = 'none'
    sheetRef.current.style.transform = `translateY(${p.dy}px)`
  }
  function up(e: PointerEvent) {
    const p = pull.current
    if (e.pointerId !== p.id || !sheetRef.current) return
    p.id = -1
    const el = sheetRef.current
    el.style.transition = 'transform 0.3s cubic-bezier(0.2, 1, 0.3, 1)'
    if (p.dy > 90) {
      el.style.transform = 'translateY(105%)'
      window.setTimeout(onClose, 200)
    } else {
      el.style.transform = ''
    }
  }

  return (
    <div className={closing ? 'auth-closing' : ''}>
      <div className="auth-scrim" onClick={onClose} aria-hidden />
      <div
        ref={sheetRef}
        className="auth-sheet glass-strong"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-sheet-title"
      >
        {/* the grab bar + title row: drag it down to close */}
        <div
          className="-mx-5 cursor-grab touch-none px-5 pb-1"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          <div className="mx-auto h-1.5 w-10 rounded-full bg-ink-300/60" aria-hidden />
          <div className="mt-3 flex items-start justify-between gap-3">
            <div>
              <h2
                id="auth-sheet-title"
                className="text-[22px] font-semibold leading-7 tracking-tight text-ink-950"
              >
                {mode === 'signup' ? 'Create your account' : 'Sign in with email'}
              </h2>
              <p className="mt-1 text-sm leading-5 text-ink-500">
                {mode === 'signup'
                  ? 'You start with 3 time credits. A university email gets the verified badge.'
                  : 'Welcome back to your circles.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="btn-glass size-9 shrink-0 rounded-full p-0 text-ink-700"
              aria-label="Close"
            >
              <X size={17} strokeWidth={1.8} />
            </button>
          </div>
        </div>

        <form className="mt-4 space-y-4" onSubmit={submit}>
          {mode === 'signup' && (
            <Field label="Full name">
              <input
                className={inputClass}
                required
                maxLength={60}
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
          )}
          <Field label="Email">
            <input
              className={inputClass}
              type="email"
              required
              autoFocus
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label="Password" hint={mode === 'signup' ? 'At least 8 characters' : undefined}>
            <input
              className={inputClass}
              type="password"
              required
              minLength={mode === 'signup' ? 8 : 1}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          {error && <Notice>{error}</Notice>}
          <Button type="submit" className="h-12 w-full rounded-full" busy={busy}>
            {mode === 'signup' ? 'Create account' : 'Sign in'}
          </Button>
        </form>
        {TESTING ? (
          <p className="mt-4 text-center text-sm text-ink-500">
            New here? Registration is closed while Haatmilao is in testing.
          </p>
        ) : (
        <p className="mt-4 text-center text-sm text-ink-500">
          {mode === 'signup' ? 'Already have an account?' : 'New here?'}{' '}
          <button
            type="button"
            className="font-medium text-accent-strong hover:underline"
            onClick={() => {
              setError('')
              onSwitch()
            }}
          >
            {mode === 'signup' ? 'Sign in' : 'Create an account'}
          </button>
        </p>
        )}
      </div>
    </div>
  )
}

// Apple's logo (shown on Apple's own sign-in button style)
function AppleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M16.37 12.6c-.02-2.3 1.88-3.4 1.96-3.46-1.07-1.56-2.73-1.78-3.32-1.8-1.41-.14-2.76.83-3.48.83-.72 0-1.82-.81-3-.79-1.54.02-2.97.9-3.76 2.28-1.6 2.78-.41 6.9 1.15 9.16.76 1.1 1.67 2.34 2.86 2.3 1.15-.05 1.58-.74 2.97-.74 1.38 0 1.77.74 2.98.72 1.23-.02 2.01-1.12 2.76-2.23.87-1.28 1.23-2.52 1.25-2.58-.03-.01-2.4-.92-2.42-3.66l.05-.03ZM14.1 5.86c.63-.77 1.06-1.83.94-2.89-.91.04-2.01.61-2.66 1.37-.58.67-1.09 1.75-.96 2.79 1.02.08 2.05-.52 2.68-1.27Z" />
    </svg>
  )
}

// Google's "G" in its four colours
function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.94l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z"
      />
    </svg>
  )
}
