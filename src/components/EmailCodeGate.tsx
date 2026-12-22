// Shown instead of the app to a new Google account until its email is confirmed with a 6-digit code
// (every new account gets a code, the same as email sign-ups). We email the code once when this
// opens; "Send again" unlocks after 60 seconds. The code signs this person in again by email, and
// the database marks the email as checked only for a session that really came from that code
// (confirm_email_by_code checks how the session signed in).
import { useEffect, useRef, useState } from 'react'
import { LogOut, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { confirmEmailCode, sendEmailCode } from '../lib/auth'
import { useSession } from '../hooks/useSession'
import { leaveApp } from './LeaveOverlay'
import { LogoAssemble } from './LogoAssemble'
import { Backdrop } from './Backdrop'
import { CodeEntry } from './CodeEntry'
import { Button, Card, Notice } from './ui'
import { t } from '../lib/i18n'

const SENT_KEY = 'hm-email-code-sent'

export function EmailCodeGate() {
  const { session, refresh } = useSession()
  const email = session?.user.email ?? ''
  const [error, setError] = useState('')
  const asked = useRef(false)

  useEffect(() => {
    // one email per visit: a reload within a minute does not send another
    const last = Number(sessionStorage.getItem(SENT_KEY) ?? 0)
    if (asked.current || !email || Date.now() - last < 60_000) return
    asked.current = true
    sessionStorage.setItem(SENT_KEY, String(Date.now()))
    void sendEmailCode(email).then(setError)
  }, [email])

  // cancel = sign out and go back to the welcome page (the app stays locked until the email is confirmed)
  const cancel = () =>
    void leaveApp('logout', async () => {
      sessionStorage.removeItem(SENT_KEY)
      await supabase.auth.signOut()
    })

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col justify-center px-4 py-10">
      <Backdrop live={false} />
      <Card className="rise-in relative p-6">
        <button
          type="button"
          onClick={cancel}
          aria-label={t('Cancel and sign out')}
          title={t('Cancel and sign out')}
          className="absolute top-3 right-3 grid size-9 place-items-center rounded-full text-ink-500 transition-colors hover:bg-ink-900/6 hover:text-ink-950"
        >
          <X size={20} strokeWidth={1.8} />
        </button>
        <div className="flex justify-center">
          <LogoAssemble size={56} bare />
        </div>
        <h1 className="mt-4 text-center text-[22px] font-semibold leading-7 tracking-tight text-ink-950">
          {t('Confirm your email')}
        </h1>
        <p className="mt-2 text-center text-[15px] leading-6 text-ink-700">
          {t('We sent a 6-digit code to')} <span className="font-medium text-ink-950">{email}</span>{t('. It works for 5 minutes.')}
        </p>
        {error && <Notice>{error}</Notice>}
        <div className="mt-4">
          <CodeEntry
            email={email}
            title={t('Enter the code')}
            verify={(code) => confirmEmailCode(email, code)}
            resend={() => {
              sessionStorage.setItem(SENT_KEY, String(Date.now()))
              return sendEmailCode(email)
            }}
            onDone={() => {
              sessionStorage.removeItem(SENT_KEY)
              void refresh()
            }}
          />
        </div>
        <p className="mt-4 text-center text-xs leading-4 text-ink-500">
          {t('No email? Look in Spam or Promotions, or send it again after a minute.')}
        </p>
        <Button
          kind="secondary"
          className="mt-4 w-full"
          onClick={cancel}
        >
          <LogOut size={17} strokeWidth={1.75} /> {t('Use another account')}
        </Button>
      </Card>
    </div>
  )
}
