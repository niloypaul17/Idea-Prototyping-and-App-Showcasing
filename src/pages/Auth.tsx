import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { afterLoginPath } from '../lib/afterLogin'
import { Button, Field, Notice, inputClass } from '../components/ui'
import { Wordmark } from '../components/Logo'
import { Backdrop } from '../components/Backdrop'

// Sign in or create an account with email + password (and Google when it is switched on in Supabase).
export default function Auth() {
  const [params] = useSearchParams()
  const [mode, setMode] = useState<'signin' | 'signup'>(
    params.get('mode') === 'signup' ? 'signup' : 'signin',
  )
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [googleOn, setGoogleOn] = useState(false)
  const navigate = useNavigate()

  // Show the Google button only if the provider is enabled in the project settings.
  useEffect(() => {
    fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
    })
      .then((r) => r.json())
      .then((s) => setGoogleOn(Boolean(s?.external?.google)))
      .catch(() => setGoogleOn(false))
  }, [])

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

  return (
    <div className="mx-auto min-h-dvh w-full max-w-[480px] px-4 pt-4 pb-10 md:pt-16">
      <Backdrop />
      <Link
        to="/welcome"
        className="btn-glass size-11 rounded-full p-0 text-ink-700"
        aria-label="Back"
      >
        <ArrowLeft size={20} strokeWidth={1.5} />
      </Link>
      <div className="rise-in glass-strong mt-4 rounded-[24px] p-5">
        <Wordmark />
        <h1 className="mt-5 text-[24px] font-semibold leading-8 tracking-tight text-ink-950">
          {mode === 'signup' ? 'Create your account' : 'Sign in'}
        </h1>
        <p className="mt-1 text-sm text-ink-500">
          {mode === 'signup'
            ? 'You start with 3 time credits. Use your university email to get the verified badge.'
            : 'Welcome to your circles.'}
        </p>

        <form className="mt-6 space-y-4" onSubmit={submit}>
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
          <Button type="submit" className="w-full" busy={busy}>
            {mode === 'signup' ? 'Create account' : 'Sign in'}
          </Button>
        </form>

        {googleOn && (
          <Button
            kind="secondary"
            className="mt-3 w-full"
            onClick={() =>
              supabase.auth.signInWithOAuth({
                provider: 'google',
                options: { redirectTo: window.location.origin },
              })
            }
          >
            Continue with Google
          </Button>
        )}

        <p className="mt-6 text-center text-sm text-ink-500">
          {mode === 'signup' ? 'Already have an account?' : 'New here?'}{' '}
          <button
            className="font-medium text-accent-strong hover:underline"
            onClick={() => {
              setMode(mode === 'signup' ? 'signin' : 'signup')
              setError('')
            }}
          >
            {mode === 'signup' ? 'Sign in' : 'Create an account'}
          </button>
        </p>
      </div>
    </div>
  )
}
