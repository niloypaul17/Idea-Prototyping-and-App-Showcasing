// "Notifications on this device": a switch that subscribes this phone or browser to push messages.
import { useEffect, useState } from 'react'
import { BellRing } from 'lucide-react'
import { pushIsOn, pushSupported, turnPushOff, turnPushOn } from '../lib/push'
import { t } from '../lib/i18n'

export function PushToggle() {
  const [on, setOn] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  useEffect(() => {
    void pushIsOn().then(setOn)
  }, [])

  if (!pushSupported()) return null

  return (
    <div className="glass flex items-center gap-3 rounded-[16px] p-3.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-tint text-accent-strong">
        <BellRing size={17} strokeWidth={1.8} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium text-ink-950">{t('Notifications on this device')}</p>
        <p className="text-xs leading-4 text-ink-500">{note || t('Messages, calls, mentions and news from your events.')}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={t('Notifications on this device')}
        disabled={busy}
        className={`switch ${on ? 'is-on' : ''}`}
        onClick={async () => {
          setBusy(true)
          setNote('')
          if (on) {
            await turnPushOff()
            setOn(false)
          } else {
            const err = await turnPushOn()
            if (err) setNote(err)
            else setOn(true)
          }
          setBusy(false)
        }}
      >
        <span />
      </button>
    </div>
  )
}
