// "Notifications on this device": a switch that subscribes this phone or browser, says why it is off, and (Settings) sends a
// test. PushKinds: which kinds ring this person's devices; the list in the app keeps everything.
import { useEffect, useState } from 'react'
import { BellRing, Share, SquarePlus, ToggleRight } from 'lucide-react'
import { needsHomeScreen, pushIsOn, pushSupported, turnPushOff, turnPushOn } from '../lib/push'
import { errorText, supabase } from '../lib/supabase'

import { t } from '../lib/i18n'
import { Button, Card } from './ui'

export function PushToggle({ test = false }: { test?: boolean }) {
  const [on, setOn] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  useEffect(() => {
    void pushIsOn().then(setOn)
  }, [])

  if (needsHomeScreen()) return <HomeScreenGuide />
  const able = pushSupported()
  const why = !able
    ? 'This browser cannot show notifications.'
    : Notification.permission === 'denied'
      ? 'Blocked in your browser. Open the settings of this site (the lock beside the address), allow notifications, then come back.'
      : on
        ? 'Messages, calls, comments, help and news from your events.'
        : 'Off on this device. Turn it on to hear about messages, help and events.'

  async function flip() {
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
  }
  async function tryIt() {
    setBusy(true)
    const { error } = await supabase.rpc('send_test_push')
    setNote(error ? errorText(error) : 'Sent. It should arrive in a few seconds.')
    setBusy(false)
  }

  return (
    <div className="glass rounded-[16px] p-3.5">
      <div className="flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-tint text-accent-strong">
          <BellRing size={17} strokeWidth={1.8} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-medium text-ink-950">{t('Notifications on this device')}</p>
          <p className="text-[13px] leading-[18px] text-ink-700" role="status">{t(note || why)}</p>
        </div>
        {able && (
          <button type="button" role="switch" aria-checked={on} aria-label={t('Notifications on this device')} disabled={busy} className={`switch ${on ? 'is-on' : ''}`} onClick={() => void flip()}>
            <span />
          </button>
        )}
      </div>
      {test && on && (
        <Button kind="secondary" busy={busy} className="mt-3 h-11! w-full text-[15px]" onClick={() => void tryIt()}>{t('Send me a test')}</Button>
      )}
    </div>
  )
}

/** Safari on iPhone: the three steps, drawn with the icons people see there. */
function HomeScreenGuide() {
  const steps = [
    { icon: Share, text: 'Tap Share in Safari' },
    { icon: SquarePlus, text: 'Choose "Add to Home Screen"' },
    { icon: ToggleRight, text: 'Open Haatmilao from there and turn this on' },
  ]
  return (
    <Card className="p-4">
      <p className="text-[15px] font-medium text-ink-950">{t('On iPhone, notifications need the app on your Home Screen')}</p>
      <ol className="mt-3 grid grid-cols-3 gap-2">
        {steps.map(({ icon: Icon, text }) => (
          <li key={text} className="rounded-[12px] bg-ink-100/50 p-2.5 text-center">
            <Icon size={26} strokeWidth={1.6} className="mx-auto text-accent-strong" aria-hidden />
            <span className="mt-1.5 block text-[13px] leading-[18px] text-ink-900">{t(text)}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-[13px] text-ink-700">{t('Needs iOS 16.4 or newer.')}</p>
    </Card>
  )
}

const KINDS = [
  { id: 'chats', label: 'Messages and calls' },
  { id: 'help', label: 'Help' },
  { id: 'events', label: 'Events' },
  { id: 'people', label: 'Follows and handshakes' },
  { id: 'feed_comment', label: 'Comments and replies' },
  { id: 'like', label: 'Reactions' },
  { id: 'posts', label: 'Shares of your posts' },
  { id: 'job', label: 'Jobs, rooms and applications' },
  { id: 'game', label: 'Games' },
]

export function PushKinds() {
  const [off, setOff] = useState<string[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    void supabase.from('notification_off').select('kinds').maybeSingle().then(({ data }) => setOff((data?.kinds as string[] | undefined) ?? []))
  }, [])
  async function flip(id: string) {
    if (!off) return
    const next = off.includes(id) ? off.filter((k) => k !== id) : [...off, id]
    setError('')
    setOff(next)
    const { error: e } = await supabase.rpc('set_notification_off', { p_kinds: next })
    if (e) {
      setOff(off) // not saved: the switch goes back
      setError(errorText(e))
    }
  }
  return (
    <Card className="p-4">
      <p className="text-[15px] font-medium text-ink-950">{t('What your devices tell you about')}</p>
      <p className="text-[13px] leading-[18px] text-ink-700">{t('The list in the app always keeps everything.')}</p>
      <ul className="mt-2 divide-y divide-ink-900/8">
        {KINDS.map((k) => {
          const on = !off?.includes(k.id)
          return (
            <li key={k.id} className="flex min-h-12 items-center justify-between gap-3 text-[15px] text-ink-950">
              {t(k.label)}
              <button type="button" role="switch" aria-checked={on} aria-label={t(k.label)} disabled={!off} className={`switch ${on ? 'is-on' : ''}`} onClick={() => void flip(k.id)}>
                <span />
              </button>
            </li>
          )
        })}
      </ul>
      {error && <p role="alert" className="mt-1 text-sm text-urgent">{t(error)}</p>}
    </Card>
  )
}
