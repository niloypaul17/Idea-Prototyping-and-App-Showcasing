// Chat recovery (lib/recovery.ts): make a code that opens all my chats on a new phone, or type it on that phone.
// `quiet` (on the Messages page): only shows itself when there is something to do.
import { useEffect, useState } from 'react'
import { Check, Copy, Download, KeyRound } from 'lucide-react'
import { useSession } from '../hooks/useSession'
import { newRecoveryCode, openWithCode, recoveryState } from '../lib/e2ee'
import { chatsChanged } from '../lib/chats'
import { errorText } from '../lib/supabase'
import { Decode } from './Decode'
import { Sheet } from './Sheet'
import { Button, Card, Notice, inputClass } from './ui'
import { t } from '../lib/i18n'

export function RecoveryCard({ quiet = false }: { quiet?: boolean }) {
  const me = useSession().session?.user.id ?? ''
  const [state, setState] = useState<{ hasCode: boolean; missing: boolean } | null>(null)
  const [code, setCode] = useState('') // the new code, on screen once
  const [typed, setTyped] = useState('')
  const [sure, setSure] = useState(false) // asked once more before the old code stops working
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (me) recoveryState(me).then(setState, () => setState(quiet ? null : { hasCode: false, missing: false }))
  }, [me, quiet])
  if (!state || (quiet && state.hasCode && !state.missing && !done && !code)) return null

  async function make() {
    if (state!.hasCode && !sure) return setSure(true)
    setBusy(true)
    setError('')
    try {
      setCode(await newRecoveryCode(me))
      setState({ hasCode: true, missing: false })
    } catch (e) {
      setError(errorText(e))
    }
    setSure(false)
    setBusy(false)
  }
  async function open() {
    setBusy(true)
    setError('')
    try {
      const n = await openWithCode(me, typed)
      if (n === null) setError(t('That code does not open your chats. Check each letter and try again.'))
      else {
        setState({ hasCode: true, missing: false })
        setDone(t('Your older messages are open on this phone now.'))
        chatsChanged()
      }
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }

  return (
    <Card className="p-4">
      <h3 className="flex items-center gap-2 text-[16px] font-semibold text-ink-950"><KeyRound size={18} className="text-accent-strong" aria-hidden /> {state.missing ? t('Open your older messages here') : t('Chat recovery code')}</h3>
      {done ? (
        <p className="mt-1.5 flex items-start gap-1.5 text-[15px] leading-6 text-ink-700" role="status"><Check size={18} className="mt-0.5 shrink-0 text-accent-strong" aria-hidden /> {done}</p>
      ) : state.missing ? (
        <form className="mt-1.5 space-y-2.5" onSubmit={(e) => (e.preventDefault(), void open())}>
          <p className="text-[15px] leading-6 text-ink-700">{t('This phone is new to your chats. Type your 24-character recovery code to read everything again.')}</p>
          <label className="sr-only" htmlFor="recovery-code">{t('Recovery code')}</label>
          <input id="recovery-code" className={`${inputClass} font-mono uppercase`} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" maxLength={40} />
          <Button type="submit" disabled={busy || typed.trim().length < 24} className="w-full">{busy ? t('Opening…') : t('Open my messages')}</Button>
        </form>
      ) : (
        <p className="mt-1.5 text-[15px] leading-6 text-ink-700">
          {state.hasCode
            ? t('You have a code. Type it on a new phone to read all your chats there. If you lost it, make a new one: the old one stops working.')
            : t('If you lose or change your phone, this code brings all your messages back. We never see it, so we can’t send it to you later.')}
        </p>
      )}
      {error && <div className="mt-2.5"><Notice>{error}</Notice></div>}
      {sure && (
        <div className="mt-2.5"><Notice>{state.missing ? t('Messages this phone can’t open yet would be lost for good. Type your old code first if you have it.') : t('The old code will stop working. Make a new one?')}</Notice></div>
      )}
      {!done && !(quiet && state.missing) && (
        <div className="mt-3 flex gap-2">
          {sure && <Button kind="quiet" className="flex-1" onClick={() => setSure(false)}>{t('Cancel')}</Button>}
          <Button kind={state.missing ? 'quiet' : undefined} className="flex-1" disabled={busy} onClick={() => void make()}>{busy && !typed ? t('Making your code…') : state.hasCode ? t('Make a new code') : t('Make my code')}</Button>
        </div>
      )}

      {code && (
        <Sheet title={t('Your recovery code')} subtitle={t('Write it down or save it now. It is shown only this once.')} onClose={() => setCode('')}>
          <p className="chat-code is-long"><Decode text={code} /></p>
          <p className="mt-3 text-[15px] leading-6 text-ink-700">{t('Anyone with this code and your login can read your chats, so keep it to yourself. Without it and without your old phone, nobody can open old messages, not even us.')}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" className="btn-glass h-12 gap-2 text-[15px] font-medium" onClick={() => void navigator.clipboard.writeText(code).then(() => setCopied(true), () => {})}>{copied ? <Check size={17} aria-hidden /> : <Copy size={17} aria-hidden />} {copied ? t('Copied') : t('Copy')}</button>
            <a className="btn-glass h-12 gap-2 text-[15px] font-medium" download="haatmilao-recovery-code.txt" href={`data:text/plain;charset=utf-8,${encodeURIComponent(`Haatmilao: ${code}\n`)}`}><Download size={17} aria-hidden /> {t('Save as a file')}</a>
          </div>
          <Button className="mt-2 w-full" onClick={() => setCode('')}>{t('I saved it')}</Button>
        </Sheet>
      )}
    </Card>
  )
}
