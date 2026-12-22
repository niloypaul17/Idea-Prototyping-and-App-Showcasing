// The email part of signing in, shared by the laptop sheet (Auth.tsx) and the phone page (PhoneAuth.tsx):
// sign in, create an account, forgot password, and the 6-digit codes. Also the Google and Apple logos.
import { useState, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { afterLoginPath } from '../lib/afterLogin'
import {
  resendSignupCode,
  sendResetCode,
  signInWithEmail,
  signUpWithEmail,
  verifyEmailCode,
} from '../lib/auth'
import { checkEmail } from '../lib/validate'
import { CodeEntry } from './CodeEntry'
import { RegistrationForm, type Pager } from './RegistrationForm'
import { FormField, PasswordInput, fieldInput, useTouched } from './form'
import { Button, Notice } from './ui'
import { t } from '../lib/i18n'

// While a code is being checked, the app must not jump away the moment the session appears:
// the code card first shows its green tick (App reads this flag on /login and /welcome).
export const AUTH_HOLD = 'hm-auth-hold'

// Put on the box around a form (onMouseDown). Pressing a button must not take the focus from an empty field: its error
// line would appear, push the button away under the finger, and the tap would be lost.
export const keepFocus = (e: MouseEvent) => {
  if ((e.target as Element).closest('button')) e.preventDefault()
}

export type Step = 'signin' | 'signup' | 'forgot' | 'code-signup' | 'code-reset'

/** The form of the current step. `pager`: the phone page, where sign-up comes in two short parts. */
export function AuthSteps({
  step,
  setStep,
  email,
  setEmail,
  pager,
}: {
  step: Step
  setStep: (s: Step) => void
  email: string
  setEmail: (v: string) => void
  pager?: Pager
}) {
  const navigate = useNavigate()
  const goIn = () => {
    sessionStorage.removeItem(AUTH_HOLD)
    navigate(afterLoginPath(), { replace: true })
  }

  return (
    <>
      {step === 'signin' && (
        <SignInForm
          autoFocus={!pager}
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
          pager={pager}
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
    </>
  )
}

function SignInForm({
  autoFocus,
  email,
  setEmail,
  onForgot,
  onUnconfirmed,
  onDone,
}: {
  autoFocus: boolean // not on phones: the keyboard would cover the page as it opens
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
      <FormField label={t('Email')} error={errors.email} show={Boolean(touched.email)}>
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
            autoFocus={autoFocus}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onBlur={() => touch('email')}
          />
        )}
      </FormField>
      <FormField label={t('Password')} error={errors.password} show={Boolean(touched.password)}>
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
        <button
          type="button"
          className="text-sm font-medium text-accent-strong hover:underline"
          onClick={onForgot}
        >
          {t('Forgot password?')}
        </button>
      </div>
      {error && <Notice>{error}</Notice>}
      <Button type="submit" className="h-12 w-full rounded-[10px]" busy={busy}>
        {t('Sign in')}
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
      <FormField label={t('Your account email')} error={emailError} show={Boolean(touched.email)}>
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
      <Button
        type="submit"
        className="h-12 w-full rounded-[10px]"
        busy={busy}
        disabled={Boolean(emailError)}
      >
        {t('Send the code')}
      </Button>
      <BackLink onClick={onBack}>{t('Back to sign in')}</BackLink>
    </form>
  )
}

function BackLink({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <div className="flex justify-center">
      <button
        type="button"
        className="text-sm font-medium text-accent-strong hover:underline"
        onClick={onClick}
      >
        {children}
      </button>
    </div>
  )
}

// Apple's logo, one colour (Simple Icons, CC0)
export function AppleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
    </svg>
  )
}

// Google's "G" in its four colours
export function GoogleLogo() {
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
