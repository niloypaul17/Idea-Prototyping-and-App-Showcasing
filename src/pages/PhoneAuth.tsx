// Phones: welcome, sign in and sign up are ONE page (owner, 22 Dec), used by both /welcome and /login.
// Opening, once per app start on /welcome: two cords travel in from opposite corners and bend into the logo's two brackets,
// the shared square lands between them, and "Haat" and "milao" slide in from the two sides and meet. Then the logo flies to
// the corner, where it keeps shaking hands (LogoAssemble), while the waves sweep in and the form rises (RibbonScene).
// A tap skips the opening. Sign in <-> Sign up happens in place: the waves turn, the title and the fields change.
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { authError, continueWithGoogle, providers } from '../lib/auth'
import { AppleLogo, AuthSteps, GoogleLogo, keepFocus, type Step } from '../components/AuthForms'
import { LOGO_PATHS, LOGO_VIEWBOX } from '../components/Logo'
import { LogoAssemble } from '../components/LogoAssemble'
import { RibbonScene } from '../components/RibbonScene'
import { TestingNotice } from '../components/TestingNotice'
import { Notice } from '../components/ui'
import '../components/auth.css'
import '../components/phone-welcome.css'

const OPENING_MS = 2300
// one bracket of the logo as a line, carried on past the edge of the screen; the other bracket is the same line turned round
const CORD = 'M156 48H68A24 24 0 0 0 44 72V160C44 420 -160 470 -760 620'
const TITLES: Record<Step, [string, string]> = {
  signin: ['Welcome', 'Your community, in one app.'],
  signup: ['Join hands', 'One account for your campus, office and area.'],
  forgot: ['Forgot it?', 'We will email you a 6-digit code.'],
  'code-signup': ['Almost there', 'Write the code from your email.'],
  'code-reset': ['Almost there', 'Write the code from your email.'],
}

let opened = false // the opening has played since the app was started

export function PhoneAuth() {
  const [params, setParams] = useSearchParams()
  const mode = params.get('mode') === 'signup' ? 'signup' : 'signin'
  const { pathname } = useLocation()
  const sheet = useRef<HTMLElement>(null)
  const corner = useRef<HTMLDivElement>(null)
  // no opening after signing out: LeaveOverlay flies its own logo here
  const [opening, setOpening] = useState(
    () =>
      !opened &&
      pathname === '/welcome' &&
      !document.documentElement.classList.contains('hm-leaving'),
  )
  const [played] = useState(opening)
  const [touched, setTouched] = useState(false) // someone used the page: later changes come in without the opening's wait
  const [step, setStep] = useState<Step>(mode)
  const [email, setEmail] = useState('')
  const [part, setPart] = useState<1 | 2>(1)
  const [agreed, setAgreed] = useState(false) // sign-up needs a ticked (never pre-ticked) box
  // Google sends a refused new account back with the reason after the # (registration is closed while testing)
  const [error, setError] = useState(() => {
    const why = new URLSearchParams(window.location.hash.slice(1)).get('error_description')
    return why ? authError(why.replace(/\+/g, ' ')) : ''
  })
  const verb = mode === 'signup' ? 'Sign up' : 'Sign in'
  const [title, subtitle] =
    step === 'signup' && part === 2
      ? ['About you', 'So people know who they are helping.']
      : TITLES[step]
  const start = step === 'signin' || (step === 'signup' && part === 1) // the other ways in show here only

  useEffect(() => {
    setStep(mode)
    setPart(1)
  }, [mode])

  useEffect(() => {
    if (!opening) return
    const t = window.setTimeout(() => setOpening(false), OPENING_MS)
    return () => window.clearTimeout(t)
  }, [opening])

  // the opening is over: the corner logo starts where the big one was, and flies home
  useEffect(() => {
    if (opening) return
    opened = true
    const el = corner.current?.querySelector('.logo-mark')
    if (!played || !el) return
    const r = el.getBoundingClientRect()
    const dx = innerWidth / 2 - (r.left + r.width / 2)
    const dy = innerHeight * 0.44 - (r.top + r.height / 2)
    el.animate(
      [{ transform: `translate(${dx}px, ${dy}px) scale(${104 / r.width})` }, { transform: 'none' }],
      {
        duration: 800,
        easing: 'cubic-bezier(0.5, 0, 0.15, 1)',
      },
    )
  }, [opening, played])

  const show = (next: 'signin' | 'signup') => {
    setError('')
    setStep(next) // also leaves "forgot password" and the code, where the mode is already right
    setPart(1)
    setParams(next === 'signup' ? { mode: 'signup' } : {}, { replace: true })
    window.scrollTo(0, 0)
  }

  async function google() {
    setError('')
    if (mode === 'signup' && !agreed)
      return setError(
        'First tick the box to accept the Terms and Conditions and the Privacy Policy.',
      )
    if (!(await providers()).google)
      return setError('Google sign-in is being switched on. For now, use your email.')
    const err = await continueWithGoogle(mode)
    if (err) setError(err)
  }

  return (
    <div
      className={`pw pw-${mode} ${opening ? 'pw-opening' : ''} ${played && !touched ? 'pw-played' : ''}`}
    >
      <RibbonScene pose={opening ? 'away' : mode} sheet={sheet} />

      <header className="pw-head">
        {/* data-hero-logo: where the logo lands after signing out (LeaveOverlay). A new key restarts its loop as it flies */}
        <div ref={corner} data-hero-logo="" className="pw-corner">
          <LogoAssemble key={String(opening)} size={32} inline fromRest />
        </div>
        <div key={title} className="pw-title">
          <h1 className="text-[34px] font-semibold leading-[38px] tracking-tight">{title}</h1>
          <p className="mt-1 text-[15px] leading-5">{subtitle}</p>
        </div>
      </header>

      <main ref={sheet} className="pw-sheet" onClickCapture={() => setTouched(true)}>
        <div key={step + part} className="pw-form" onMouseDown={keepFocus}>
          {step === 'signup' && part === 1 && (
            <p className="mb-3 text-[13px] leading-[18px] text-urgent">
              Haatmilao is in testing. New accounts are closed for now.
            </p>
          )}
          <AuthSteps
            step={step}
            setStep={setStep}
            email={email}
            setEmail={setEmail}
            pager={{ part, setPart, agreed, setAgreed }}
          />

          {start && (
            <>
              <p className="pw-or">or continue with</p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  className="auth-btn auth-google"
                  aria-label={`${verb} with Google`}
                  onClick={() => void google()}
                >
                  <GoogleLogo /> Google
                </button>
                {/* a button only, for now (owner, 22 Dec): Apple sign-in needs a paid Apple developer account */}
                <button
                  type="button"
                  className="auth-btn auth-google cursor-not-allowed"
                  disabled
                  aria-label={`${verb} with Apple`}
                  aria-describedby="apple-soon"
                >
                  <AppleLogo /> Apple
                </button>
              </div>
              <p id="apple-soon" className="mt-2 text-center text-xs leading-4 text-ink-700">
                {verb} with Apple is coming soon.
              </p>
            </>
          )}
          {error && (
            <div className="mt-3">
              <Notice>{error}</Notice>
            </div>
          )}

          <p className="mt-3 text-center text-[15px] text-ink-700">
            {step === 'signin'
              ? 'New here?'
              : step === 'signup'
                ? 'Already have an account?'
                : null}{' '}
            {step !== 'forgot' && (
              <button
                type="button"
                className="min-h-11 px-1 font-semibold text-accent-strong"
                onClick={() => show(step === 'signin' ? 'signup' : 'signin')}
              >
                {step === 'signin' ? 'Sign up' : step === 'signup' ? 'Sign in' : 'Back to sign in'}
              </button>
            )}
          </p>
          {step === 'signup' && part === 2 && (
            <p className="text-center">
              <button
                type="button"
                className="min-h-11 px-3 text-sm font-medium text-accent-strong"
                onClick={() => setPart(1)}
              >
                Back to name and email
              </button>
            </p>
          )}
          {step === 'signin' && (
            <p className="mt-1 text-center text-xs leading-5 text-ink-700">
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
              .{' '}
              <Link to="/about" className="underline">
                How it works
              </Link>
            </p>
          )}
        </div>
      </main>

      {opening ? (
        <div className="pw-opening-stage" onPointerDown={() => setOpening(false)} aria-hidden>
          <svg
            className="pw-cords"
            width={104}
            height={104}
            viewBox={LOGO_VIEWBOX}
            fill="none"
            strokeWidth={32}
            strokeLinecap="round"
          >
            <path className="pw-cord" d={CORD} stroke="#c4e4d8" />
            <path className="pw-cord" d={CORD} stroke="#f2b53a" transform="rotate(180 128 128)" />
            <path className="pw-square" d={LOGO_PATHS[2]} fill="#ffffff" />
          </svg>
          <p className="pw-name">
            <span>Haat</span>
            <span>milao</span>
          </p>
          <p className="pw-bangla" lang="bn">
            হাত মেলাও
          </p>
        </div>
      ) : (
        <TestingNotice page="welcome" delay={played ? 2600 : 900} />
      )}
    </div>
  )
}
