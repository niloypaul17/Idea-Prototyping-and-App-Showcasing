import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { ArrowLeft, Mail, X } from 'lucide-react'
import { authError, continueWithGoogle, providers } from '../lib/auth'
import { Notice } from '../components/ui'
import { AppleLogo, AuthSteps, GoogleLogo, keepFocus, type Step } from '../components/AuthForms'
import { usePhone } from '../hooks/usePhone'
import { TestingNotice } from '../components/TestingNotice'
import { Backdrop } from '../components/Backdrop'
import { morphTo } from '../lib/morph'
import { IconOrbit } from '../components/IconOrbit'
import { PhoneAuth } from './PhoneAuth'
import '../components/auth.css'

// Sign in (/login) or sign up (/login?mode=signup).
// Phones: PhoneAuth.tsx, one page together with the welcome page. The rest of this file is for wider screens:
// Back, a top button that switches to the other one, the turning ring of feature icons around the logo, then Continue with Google (explains itself
// until Google is on in Supabase), Apple (a button only: coming later) and email,
// which opens a glass sheet: sign in, create an account, forgot password, and the 6-digit code.
export default function Auth() {
  return usePhone() ? <PhoneAuth /> : <WideAuth />
}

function WideAuth() {
  const [params, setParams] = useSearchParams()
  const mode: 'signin' | 'signup' = params.get('mode') === 'signup' ? 'signup' : 'signin'
  const { state } = useLocation()
  const [entry] = useState(() => {
    const st = state as { fromWelcome?: boolean; orbitAngle?: number } | null
    return {
      fromWelcome: Boolean(st?.fromWelcome),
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
      <header className="relative flex items-center justify-between">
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
        <button
          type="button"
          onClick={switchMode}
          className="btn-glass h-11 rounded-[10px] px-5 text-[15px]"
        >
          <span key={mode} className="rise-in">
            {mode === 'signup' ? 'Sign in' : 'Sign up'}
          </span>
        </button>
      </header>

      <h1 className="sr-only">
        {mode === 'signup' ? 'Create your Haatmilao account' : 'Sign in to Haatmilao'}
      </h1>

      <main className="relative flex flex-1 items-center">
        <IconOrbit morphing={entry.morphing} startAngle={entry.angle} angleOut={angle} />
      </main>

      <div className="auth-actions relative space-y-2.5">
        {/* always shown; until Google is switched on in Supabase, a tap explains it instead of failing */}
        <button
          type="button"
          className="auth-btn auth-google disabled:opacity-50"
          disabled={needAgree}
          onClick={async () => {
            setGoogleError('')
            if (!google && !(await providers()).google)
              return setGoogleError(
                'Google sign-in is being switched on. For now, use email below.',
              )
            const err = await continueWithGoogle(mode)
            if (err) setGoogleError(err)
          }}
        >
          <GoogleLogo /> {verb} with Google
        </button>
        {googleError && <Notice>{googleError}</Notice>}
        {/* a button only, for now (owner, 22 Dec): Apple sign-in needs a paid Apple developer account */}
        <div>
          <button
            type="button"
            className="auth-btn auth-apple cursor-not-allowed opacity-75"
            disabled
            aria-describedby="apple-soon"
          >
            <AppleLogo /> {verb} with Apple
          </button>
          <p id="apple-soon" className="mt-1.5 text-center text-xs leading-4 text-ink-700">
            {verb} with Apple is coming soon.
          </p>
        </div>
        <button
          type="button"
          className="auth-btn btn-primary disabled:opacity-50"
          disabled={needAgree}
          onClick={() => setSheet('open')}
        >
          <Mail size={19} strokeWidth={1.8} /> {verb} with email
        </button>
        {mode === 'signup' && (
          <Notice>
            Haatmilao is in testing and will be released soon. New accounts are closed for now.
          </Notice>
        )}
        {mode === 'signup' ? (
          <label className="flex min-h-11 items-start gap-3 pt-1 text-left text-[13px] leading-5 text-ink-700">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-0.5 size-5 shrink-0 accent-[var(--color-accent-strong)]"
            />
            <span>
              I have read and agree to the{' '}
              <Link to="/terms" className="underline">
                Terms and Conditions
              </Link>
              , the{' '}
              <Link to="/privacy" className="underline">
                Privacy Policy
              </Link>{' '}
              and the{' '}
              <Link to="/cookies" className="underline">
                Cookie policy
              </Link>
              .
            </span>
          </label>
        ) : (
          <p className="pt-1 text-center text-xs leading-4 text-ink-700">
            By signing in you accept the{' '}
            <Link to="/terms" className="underline">
              Terms
            </Link>
            ,{' '}
            <Link to="/privacy" className="underline">
              Privacy Policy
            </Link>{' '}
            and{' '}
            <Link to="/cookies" className="underline">
              Cookie policy
            </Link>
            .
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
    signup: [
      'Create your account',
      'Join your community. Helping earns Shabash points and trust. A university email gets the verified badge.',
    ],
    forgot: ['Forgot your password?', 'Write your account email. We will send you a 6-digit code.'],
    'code-signup': ['Confirm your email', ''],
    'code-reset': ['Reset your password', ''],
  }
  const [title, subtitle] = titles[step]

  return (
    <div className={closing ? 'auth-closing' : ''}>
      <div className="auth-scrim" onClick={onClose} aria-hidden />
      <div
        ref={sheetRef}
        onMouseDown={keepFocus}
        className="auth-sheet glass-strong"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-sheet-title"
      >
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
              <h2
                id="auth-sheet-title"
                className="text-[22px] font-semibold leading-7 tracking-tight text-ink-950"
              >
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
          <AuthSteps step={step} setStep={setStep} email={email} setEmail={setEmail} />
        </div>

        {(step === 'signin' || step === 'signup') && (
          <p className="mt-4 text-center text-sm text-ink-500">
            {step === 'signup' ? 'Already have an account?' : 'New here?'}{' '}
            <button
              type="button"
              className="font-medium text-accent-strong hover:underline"
              onClick={onSwitch}
            >
              {step === 'signup' ? 'Sign in' : 'Create an account'}
            </button>
          </p>
        )}
      </div>
    </div>
  )
}
