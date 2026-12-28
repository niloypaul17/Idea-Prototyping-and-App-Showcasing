// Shown instead of the app to someone a main admin deactivated: why, and a box to write to the admins
// (send_appeal, 3 a day). The database refuses everything else they try. When an admin reactivates
// the account, the app opens normally at the next load.
import { useEffect, useState } from 'react'
import { CheckCircle2, LogOut, Send } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { signOutHere } from '../lib/push'
import { timeAgo } from '../lib/format'
import { SUPPORT_EMAIL } from '../lib/site'
import { leaveApp } from './LeaveOverlay'
import { LogoAssemble } from './LogoAssemble'
import { Backdrop } from './Backdrop'
import { Button, Card, Notice } from './ui'
import { fieldInput } from './form'
import { t } from '../lib/i18n'

interface Appeal {
  id: string
  message: string
  status: string
  created_at: string
}

export function Suspended() {
  const [reason, setReason] = useState('')
  const [appeals, setAppeals] = useState<Appeal[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = () =>
    void supabase
      .from('account_appeals')
      .select('id, message, status, created_at')
      .order('created_at', { ascending: false })
      .limit(10)
      .then(({ data }) => setAppeals((data as Appeal[]) ?? []))

  useEffect(() => {
    void supabase
      .from('bans')
      .select('reason')
      .maybeSingle()
      .then(({ data }) => setReason(data?.reason ?? ''))
    load()
  }, [])

  async function send() {
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc('send_appeal', { p_message: text })
    setBusy(false)
    if (error) return setError(errorText(error))
    setText('')
    load()
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col justify-center px-4 py-10">
      <Backdrop live={false} />
      <Card className="rise-in p-6">
        <div className="flex justify-center">
          <LogoAssemble size={56} bare />
        </div>
        <h1 className="mt-4 text-center text-[22px] font-semibold leading-7 tracking-tight text-ink-950">
          {t('Your account is deactivated')}
        </h1>
        <p className="mt-2 text-center text-base leading-6 text-ink-700">
          {t('Haatmilao\'s admins paused it to keep the people in your communities safe.')}
        </p>
        {reason && (
          <p className="mt-3 rounded-[12px] bg-ink-100/60 px-3 py-2.5 text-sm leading-5 text-ink-900">{t('Reason:')} {reason}</p>
        )}

        <label className="mt-5 block">
          <span className="mb-1.5 block text-sm font-medium text-ink-700">{t('Write to the admins')}</span>
          <textarea
            className={`${fieldInput} h-28 resize-none py-2.5`}
            maxLength={500}
            placeholder={t('Explain what happened. Be short and polite.')}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <span className="mt-1 block text-right text-xs tabular-nums text-ink-500">{text.length} / 500</span>
        </label>
        {error && <Notice>{error}</Notice>}
        <Button className="mt-2 w-full" busy={busy} disabled={text.trim().length < 1} onClick={() => void send()}>
          <Send size={16} strokeWidth={1.8} /> {t('Send message')}
        </Button>

        {appeals.length > 0 && (
          <ul className="mt-5 space-y-2">
            {appeals.map((a) => (
              <li key={a.id} className="rounded-[12px] bg-ink-100/50 px-3 py-2.5">
                <p className="text-sm leading-5 text-ink-900">{a.message}</p>
                <p className="mt-1 flex items-center gap-1 text-xs text-ink-500">
                  {a.status === 'read' && <CheckCircle2 size={12} strokeWidth={2} className="text-accent-strong" aria-hidden />}
                  {a.status === 'read' ? t('Read by an admin') : t('Sent')} · {timeAgo(a.created_at)}
                </p>
              </li>
            ))}
          </ul>
        )}

        <p className="mt-4 text-center text-xs leading-4 text-ink-500">
          {t('You can also email')} <a className="underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
        </p>
        <Button
          kind="secondary"
          className="mt-4 w-full"
          onClick={() =>
            void leaveApp('logout', async () => {
              await signOutHere()
            })
          }
        >
          <LogOut size={17} strokeWidth={1.75} /> {t('Sign out')}
        </Button>
      </Card>
    </div>
  )
}
