// Shown instead of the app to someone a main admin banned. Their sign-in stops working at the next
// token refresh (within an hour); until then this screen, and the database, keep them out.
import { useEffect, useState } from 'react'
import { LogOut } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { leaveApp } from './LeaveOverlay'
import { LogoAssemble } from './LogoAssemble'
import { Backdrop } from './Backdrop'
import { Button, Card } from './ui'

export function Suspended() {
  const [reason, setReason] = useState('')
  useEffect(() => {
    // only the banned person (and main admins) can read this row
    void supabase
      .from('bans')
      .select('reason')
      .maybeSingle()
      .then(({ data }) => setReason(data?.reason ?? ''))
  }, [])

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col justify-center px-4 py-10">
      <Backdrop live={false} />
      <Card className="rise-in p-6 text-center">
        <div className="flex justify-center">
          <LogoAssemble size={56} bare />
        </div>
        <h1 className="mt-4 text-[22px] font-semibold leading-7 tracking-tight text-ink-950">
          Your account is suspended
        </h1>
        <p className="mt-2 text-[15px] leading-6 text-ink-700">
          Haatmilao's admins suspended it after a report, to keep the people in your circles safe.
        </p>
        {reason && (
          <p className="mt-3 rounded-[12px] bg-ink-100/60 px-3 py-2.5 text-sm leading-5 text-ink-900">
            Reason: {reason}
          </p>
        )}
        <p className="mt-3 text-sm leading-5 text-ink-500">
          If you think this is a mistake, ask an admin of your circle to contact the Haatmilao team.
        </p>
        <Button
          kind="secondary"
          className="mt-5 w-full"
          onClick={() =>
            void leaveApp('logout', async () => {
              await supabase.auth.signOut()
            })
          }
        >
          <LogOut size={17} strokeWidth={1.75} /> Sign out
        </Button>
      </Card>
    </div>
  )
}
