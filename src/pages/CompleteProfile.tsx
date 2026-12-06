// "Finish your profile": shown once to anyone signed in without birth date, mobile and city
// (a Google sign-up, or an account made before these were asked). Name and email come from the
// account; the rest is asked here.
// Coming from "Sign in with Google" with a Google account that had no Haatmilao account yet, it first
// asks: create one with this Google account? No = the just-made account is deleted again.
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { LogOut, UserPlus } from 'lucide-react'
import { useSession } from '../hooks/useSession'
import { supabase, errorText } from '../lib/supabase'
import { OAUTH_INTENT, isBrandNew } from '../lib/auth'
import { afterLoginPath } from '../lib/afterLogin'
import { Backdrop } from '../components/Backdrop'
import { LogoAssemble } from '../components/LogoAssemble'
import { Button, Card, Notice } from '../components/ui'
import { RegistrationForm } from '../components/RegistrationForm'

export default function CompleteProfile() {
  const { session, profile, refresh } = useSession()
  const navigate = useNavigate()
  const [ask, setAsk] = useState(
    () => sessionStorage.getItem(OAUTH_INTENT) === 'signin' && isBrandNew(session),
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const email = session?.user.email ?? ''
  const meta = session?.user.user_metadata ?? {}
  const name = profile?.full_name || String(meta.full_name ?? meta.name ?? '')

  async function cancelNewAccount() {
    setBusy(true)
    setError('')
    const { error } = await supabase.functions.invoke('delete-account', { body: { confirm: 'DELETE' } })
    sessionStorage.removeItem(OAUTH_INTENT)
    await supabase.auth.signOut()
    setBusy(false)
    if (error) setError(errorText(error))
    navigate('/login', { replace: true })
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[520px] flex-col px-4 pt-[max(20px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]">
      <Backdrop live={false} />
      <div className="flex justify-center pt-2">
        <LogoAssemble size={52} bare />
      </div>

      {ask ? (
        <Card className="rise-in mt-6 p-6 text-center">
          <h1 className="text-[22px] font-semibold leading-7 tracking-tight text-ink-950">No account yet</h1>
          <p className="mt-2 text-[15px] leading-6 text-ink-700">
            No Haatmilao account uses <span className="font-medium text-ink-900">{email}</span>. Do you want to create
            one with this Google account?
          </p>
          {error && (
            <div className="mt-3 text-left">
              <Notice>{error}</Notice>
            </div>
          )}
          <Button
            className="mt-5 h-12 w-full"
            onClick={() => {
              sessionStorage.removeItem(OAUTH_INTENT)
              setAsk(false)
            }}
          >
            <UserPlus size={18} strokeWidth={1.8} /> Create my account
          </Button>
          <Button kind="secondary" className="mt-2.5 w-full" busy={busy} onClick={() => void cancelNewAccount()}>
            No, go back
          </Button>
        </Card>
      ) : (
        <Card className="rise-in mt-6 p-5">
          <h1 className="text-[22px] font-semibold leading-7 tracking-tight text-ink-950">Finish your profile</h1>
          <p className="mt-1 mb-4 text-sm leading-5 text-ink-500">
            A few details keep Haatmilao safe for everyone. Your birth date and mobile number stay private.
          </p>
          <RegistrationForm
            withEmail={false}
            initialName={name}
            lockedEmail={email}
            submitLabel="Continue"
            onSubmit={async (v) => {
              const { error } = await supabase.rpc('save_private_profile', {
                p_full_name: v.fullName,
                p_birth_date: v.birthDate,
                p_phone: v.phone,
                p_city: v.city,
                p_terms_version: v.termsVersion,
              })
              if (error) return errorText(error)
              sessionStorage.removeItem(OAUTH_INTENT)
              await refresh()
              navigate(afterLoginPath(), { replace: true })
              return ''
            }}
          />
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              className="inline-flex items-center gap-1.5 text-sm text-ink-500 hover:text-ink-900"
              onClick={() => void supabase.auth.signOut()}
            >
              <LogOut size={15} strokeWidth={1.8} /> Sign out
            </button>
          </div>
        </Card>
      )}
    </div>
  )
}
