import { useEffect, useRef, useState, type FormEvent, type PointerEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { ArrowLeft, Mail, X } from 'lucide-react'
import { afterLoginPath } from '../lib/afterLogin'
import {
  authError,
  continueWithGoogle,
  providers,
  resendSignupCode,
  sendResetCode,
  signInWithEmail,
  signUpWithEmail,
  verifyEmailCode,
} from '../lib/auth'
import { checkEmail } from '../lib/validate'
import { Button, Notice } from '../components/ui'
import { TestingNotice } from '../components/TestingNotice'
import { Backdrop } from '../components/Backdrop'
import { morphTo } from '../lib/morph'
import { IconOrbit } from '../components/IconOrbit'
import { CodeEntry } from '../components/CodeEntry'
import { RegistrationForm } from '../components/RegistrationForm'
import { FormField, PasswordInput, fieldInput, useTouched } from '../components/form'
import '../components/auth.css'

// While a code is being checked, the app must not jump away the moment the session appears:
// the code card first shows its green tick (App reads this flag on /login).
export const AUTH_HOLD = 'hm-auth-hold'

type Step = 'signin' | 'signup' | 'forgot' | 'code-signup' | 'code-reset'

// Sign in (/login) or sign up (/login?mode=signup).
// The page: Back, a top button that switches to the other one, the turning ring of feature icons
// around the logo, then Continue with Google (explains itself until Google is on in Supabase) and email,
// which opens a glass sheet: sign in, create an account, forgot password, and the 6-digit code.
export default function Auth() {
  const [params, setParams] = useSearchParams()
  const mode: 'signin' | 'signup' = params.get('mode') === 'signup' ? 'signup' : 'signin'
  const { state } = useLocation()
  const [entry] = useState(() => {
    const st = state as { fromWelcome?: boolean; orbitAngle?: number } | null
    return {
      morphing: Boolean(st?.fromWelcome) && 'startViewTransition' in document,
      angle: st?.orbitAngle ?? 0,
    }
  })
  const [sheet, setSheet] = useState<'closed' | 'open' | 'closing'>('closed')
  const [leaving, setLeaving] = useState(false)
  const [google, setGoogle] = useState(false)
  // Google sends a refused new account back with the reason after the # (registration is closed while testing)
  const [googleError, setGoogleError] = useState(() => {
    const why = new URLSearchParams(window.location.hash.slice(1)).get('error_description')
    return why ? authError(why.replace(/\+/g, ' ')) : ''
  })
  const [agreed, setAgreed] = useState(false) // sign-up needs a ticked (never pre-ticked) box
  const needAgree = mode === 'signup' && !agreed
  const angle = useRef(0)
  const navigate = useNavigate()
  const verb = mode === 'signup' ? 'Sign up' : 'Sign in'

  useEffect(() => {
    void providers().then((p) => setGoogle(p.google))
  }, [])

  const switchMode = () =>
    setParams(mode === 'signup' ? {} : { mode: 'signup' }, { replace: true, state })

  return (
    <div
      className={`auth-page relative mx-auto flex min-h-dvh w-full max-w-[480px] flex-col px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(20px,env(safe-area-inset-bottom))] ${sheet === 'open' ? 'auth-sheet-up' : ''} ${entry.morphing ? 'auth-enter' : ''} ${leaving ? 'auth-leave' : ''}`}
    >
      <TestingNotice page="signin" delay={900} />
      <Backdrop />
      <header className="flex items-center justify-between">
        <Link
          to="/welcome"
          onClick={(e) => {
            e.preventDefault()
            if (leaving) return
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
        <button type="button" onClick={switchMode} className="btn-glass h-11 rounded-[10px] px-5 text-[15px]">
          <span key={mode} className="rise-in">
            {mode === 'signup' ? 'Sign in' : 'Sign up'}
          </span>
        </button>
      </header>

      <h1 className="sr-only">{mode === 'signup' ? 'Create your Haatmilao account' : 'Sign in to Haatmilao'}</h1>

      <main className="flex flex-1 items-center">
        <IconOrbit morphing={entry.morphing} startAngle={entry.angle} angleOut={angle} />
      </main>

      <div className="auth-actions space-y-2.5">
        {/* always shown; until Google is switched on in Supabase, a tap explains it instead of failing */}
        <button
          type="button"
          className="auth-btn auth-google disabled:opacity-50"
          disabled={needAgree}
          onClick={async () => {
            setGoogleError('')
            if (!google && !(await providers()).google)
              return setGoogleError('Google sign-in is being switched on. For now, use email below.')
            const err = await continueWithGoogle(mode)
            if (err) setGoogleError(err)
          }}
        >
          <GoogleLogo /> {verb} with Google
        </button>
        {googleError && <Notice>{googleError}</Notice>}
        <button type="button" className="auth-btn btn-primary disabled:opacity-50" disabled={needAgree} onClick={() => setSheet('open')}>
          <Mail size={19} strokeWidth={1.8} /> {verb} with email
        </button>
        {mode === 'signup' && <Notice>Haatmilao is in testing and will be released soon. New accounts are closed for now.</Notice>}
        {mode === 'signup' ? (
          <label className="flex min-h-11 items-start gap-3 pt-1 text-left text-[13px] leading-5 text-ink-700">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--color-accent-strong)]" />
            <span>
              I have read and agree to the{' '}
              <Link to="/terms" className="underline">Terms and Conditions</Link>, the{' '}
              <Link to="/privacy" className="underline">Privacy Policy</Link> and the{' '}
              <Link to="/cookies" className="underline">Cookie policy</Link>.
            </span>
          </label>
        ) : (
          <p className="pt-1 text-center text-xs leading-4 text-ink-700">
            By signing in you accept the <Link to="/terms" className="underline">Terms</Link>,{' '}
            <Link to="/privacy" className="underline">Privacy Policy</Link> and{' '}
            <Link to="/cookies" className="underline">Cookie policy</Link>.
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
  const [step, setStep] = useState<Step>(mode)
  const [email, setEmail] = useState('')
  const navigate = useNavigate()
  const sheetRef = useRef<HTMLDivElement>(null)
  const pull = useRef({ id: -1, startY: 0, dy: 0 })

  // the top Sign in / Sign up button switches the sheet too
  useEffect(() => {
    setStep(mode)
  }, [mode])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const goIn = () => {
    sessionStorage.removeItem(AUTH_HOLD)
    navigate(afterLoginPath(), { replace: true })
  }

  function down(e: PointerEvent) {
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

  const titles: Record<Step, [string, string]> = {
    signin: ['Sign in with email', 'Welcome back to your communities.'],
    signup: ['Create your account', 'Join your community. Helping earns Shabash points and trust. A university email gets the verified badge.'],
    forgot: ['Forgot your password?', 'Write your account email. We will send you a 6-digit code.'],
    'code-signup': ['Confirm your email', ''],
    'code-reset': ['Reset your password', ''],
  }
  const [title, subtitle] = titles[step]

  return (
    <div className={closing ? 'auth-closing' : ''}>
      <div className="auth-scrim" onClick={onClose} aria-hidden />
      <div ref={sheetRef} className="auth-sheet glass-strong" role="dialog" aria-modal="true" aria-labelledby="auth-sheet-title">
        <div
          className="-mx-5 cursor-grab touch-none px-5 pb-1"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          <div className="mx-auto h-1.5 w-10 rounded-full bg-ink-300/60" aria-hidden />
          <div className="mt-3 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="auth-sheet-title" className="text-[22px] font-semibold leading-7 tracking-tight text-ink-950">
                {title}
              </h2>
              {subtitle && <p className="mt-1 text-sm leading-5 text-ink-500">{subtitle}</p>}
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

        <div key={step} className="mt-4 rise-in">
          {step === 'signin' && (
            <SignInForm
              email={email}
              setEmail={setEmail}
              onForgot={() => setStep('forgot')}
              onUnconfirmed={() => setStep('code-signup')}
              onDone={goIn}
            />
          )}
          {step === 'signup' && (
            <RegistrationForm
              withEmail
              submitLabel="Create account"
              onSubmit={async (v) => {
                const r = await signUpWithEmail(v)
                if (r.error) return r.error
                setEmail(v.email)
                if (r.session) goIn()
                else setStep('code-signup') // confirmations on: the code is in their inbox
                return ''
              }}
            />
          )}
          {step === 'forgot' && (
            <ForgotForm
              email={email}
              setEmail={setEmail}
              onSent={() => setStep('code-reset')}
              onBack={() => setStep('signin')}
            />
          )}
          {step === 'code-signup' && (
            <CodeEntry
              email={email}
              verify={async (code) => {
                sessionStorage.setItem(AUTH_HOLD, '1')
                const err = await verifyEmailCode(email, code, 'signup')
                if (err) sessionStorage.removeItem(AUTH_HOLD)
                return err
              }}
              resend={() => resendSignupCode(email)}
              onDone={goIn}
            />
          )}
          {step === 'code-reset' && (
            <CodeEntry
              email={email}
              verify={async (code) => {
                sessionStorage.setItem(AUTH_HOLD, '1')
                const err = await verifyEmailCode(email, code, 'recovery')
                if (err) sessionStorage.removeItem(AUTH_HOLD)
                return err
              }}
              resend={() => sendResetCode(email)}
              onDone={() => {
                sessionStorage.removeItem(AUTH_HOLD)
                navigate('/reset-password', { replace: true })
              }}
            />
          )}
        </div>

        {(step === 'signin' || step === 'signup') && (
          <p className="mt-4 text-center text-sm text-ink-500">
            {step === 'signup' ? 'Already have an account?' : 'New here?'}{' '}
            <button type="button" className="font-medium text-accent-strong hover:underline" onClick={onSwitch}>
              {step === 'signup' ? 'Sign in' : 'Create an account'}
            </button>
          </p>
        )}
      </div>
    </div>
  )
}

function SignInForm({
  email,
  setEmail,
  onForgot,
  onUnconfirmed,
  onDone,
}: {
  email: string
  setEmail: (v: string) => void
  onForgot: () => void
  onUnconfirmed: () => void
  onDone: () => void
}) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { touched, touch, touchAll } = useTouched<'email' | 'password'>()
  const errors = { email: checkEmail(email), password: password ? '' : 'Write your password.' }

  async function submit(e: FormEvent) {
    e.preventDefault()
    touchAll(['email', 'password'])
    if (errors.email || errors.password) return
    setBusy(true)
    setError('')
    const r = await signInWithEmail(email, password)
    setBusy(false)
    if (r.unconfirmed) {
      await resendSignupCode(email)
      return onUnconfirmed()
    }
    if (r.error) return setError(r.error)
    onDone()
  }

  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      <FormField label="Email" error={errors.email} show={Boolean(touched.email)}>
        {({ id, describedBy, invalid }) => (
          <input
            id={id}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            className={fieldInput}
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onBlur={() => touch('email')}
          />
        )}
      </FormField>
      <FormField label="Password" error={errors.password} show={Boolean(touched.password)}>
        {({ id, describedBy, invalid }) => (
          <PasswordInput
            id={id}
            aria-describedby={describedBy}
            invalid={invalid}
            autoComplete="current-password"
            maxLength={72}
            value={password}
            onChange={setPassword}
            onBlur={() => touch('password')}
          />
        )}
      </FormField>
      <div className="-mt-1 flex justify-end">
        <button type="button" className="text-sm font-medium text-accent-strong hover:underline" onClick={onForgot}>
          Forgot password?
        </button>
      </div>
      {error && <Notice>{error}</Notice>}
      <Button type="submit" className="h-12 w-full rounded-[10px]" busy={busy}>
        Sign in
      </Button>
    </form>
  )
}

function ForgotForm({
  email,
  setEmail,
  onSent,
  onBack,
}: {
  email: string
  setEmail: (v: string) => void
  onSent: () => void
  onBack: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { touched, touch } = useTouched<'email'>()
  const emailError = checkEmail(email)

  return (
    <form
      className="space-y-4"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault()
        touch('email')
        if (emailError) return
        setBusy(true)
        setError('')
        const err = await sendResetCode(email)
        setBusy(false)
        if (err) return setError(err)
        onSent()
      }}
    >
      <FormField label="Your account email" error={emailError} show={Boolean(touched.email)}>
        {({ id, describedBy, invalid }) => (
          <input
            id={id}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            className={fieldInput}
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onBlur={() => touch('email')}
          />
        )}
      </FormField>
      {error && <Notice>{error}</Notice>}
      <Button type="submit" className="h-12 w-full rounded-[10px]" busy={busy} disabled={Boolean(emailError)}>
        Send the code
      </Button>
      <BackLink onClick={onBack}>Back to sign in</BackLink>
    </form>
  )
}

function BackLink({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <div className="flex justify-center">
      <button type="button" className="text-sm font-medium text-accent-strong hover:underline" onClick={onClick}>
        {children}
      </button>
    </div>
  )
}

// Google's "G" in its four colours
export function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.94l3.66-2.84Z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z" />
    </svg>
  )
}
