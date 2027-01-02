// After the first useful thing somebody does (a post, a message, a request), once per account on this device and never on
// opening the app: ask for what the app needs, one tap each
// (browsers allow these requests only after a tap). Each row says why, and shows when it is allowed.
//   Notifications  replies, tour messages, someone near needs help
//   Location       requests near you, check-ins on a tour (the exact spot is never shown to others)
//   Microphone     voice notes and talking to Haatmilao AI
//   Camera         scanning a QR code to finish a help, photos for ads and tour chats
// "Done" or "Not now" closes it. Settings > Permissions shows the same list (PermissionsList) so anyone
// who said no, or skipped it, can allow things later.
import { useEffect, useState } from 'react'
import { Bell, Camera, MapPin, Mic, Check } from 'lucide-react'
import { useSession } from '../hooks/useSession'
import { onDidSomething, pushSupported, turnPushOn } from '../lib/push'
import { Sheet } from './Sheet'
import { Button } from './ui'
import { t as tr } from '../lib/i18n'

type Key = 'notifications' | 'geolocation' | 'microphone' | 'camera'
type State = 'granted' | 'denied' | 'prompt' | 'unsupported'

const ROWS: { key: Key; icon: typeof Bell; title: string; why: string }[] = [
  { key: 'notifications', icon: Bell, title: 'Notifications', why: 'Replies, tour messages, and help needed near you.' },
  { key: 'geolocation', icon: MapPin, title: 'Location', why: 'Requests near you, tour check-ins and the temperature on Home. Others never see your exact spot.' },
  { key: 'microphone', icon: Mic, title: 'Microphone', why: 'Voice notes, tour calls and talking to Haatmilao AI.' },
  { key: 'camera', icon: Camera, title: 'Camera', why: 'Scan the QR code to finish a help, photos and video calls.' },
]

const seenKey = (id: string) => `hm-permissions-asked:${id}`

async function current(key: Key): Promise<State> {
  try {
    if (key === 'notifications') {
      if (!pushSupported()) return 'unsupported'
      return Notification.permission === 'default' ? 'prompt' : Notification.permission
    }
    if (key === 'geolocation' && !navigator.geolocation) return 'unsupported'
    if ((key === 'microphone' || key === 'camera') && !navigator.mediaDevices?.getUserMedia) return 'unsupported'
    const r = await navigator.permissions.query({ name: key as PermissionName })
    return r.state
  } catch {
    return 'prompt' // Safari and Firefox can't say for camera and microphone: offer the button
  }
}

async function ask(key: Key): Promise<string> {
  if (key === 'notifications') return turnPushOn()
  if (key === 'geolocation')
    return new Promise((done) =>
      navigator.geolocation.getCurrentPosition(
        () => done(''),
        () => done('Location is blocked. Allow it for this site in your browser settings.'),
        { timeout: 15000 },
      ),
    )
  try {
    const stream = await navigator.mediaDevices.getUserMedia(key === 'camera' ? { video: true } : { audio: true })
    stream.getTracks().forEach((t) => t.stop()) // only the permission was needed
    return ''
  } catch {
    return `The ${key} is blocked. Allow it for this site in your browser settings.`
  }
}

export function PermissionsSheet() {
  const me = useSession().session?.user.id
  const [open, setOpen] = useState(false)
  const [states, setStates] = useState<Partial<Record<Key, State>>>({})
  const [msg, setMsg] = useState('')
  const [done, setDone] = useState(false)

  useEffect(() => {
    if (!me || localStorage.getItem(seenKey(me))) return
    let live = true
    const ask = () => void Promise.all(ROWS.map(async (r) => [r.key, await current(r.key)] as const)).then((list) => {
      if (!live) return
      setStates(Object.fromEntries(list))
      // everything already allowed (or not possible here): don't show it at all
      if (list.every(([, s]) => s === 'granted' || s === 'unsupported')) localStorage.setItem(seenKey(me), '1')
      else window.setTimeout(() => live && setOpen(true), 1200)
    })
    const stop = onDidSomething(() => (stop(), ask()))
    return () => {
      live = false
      stop()
    }
  }, [me])

  if (!open || !me) return null
  const close = () => {
    localStorage.setItem(seenKey(me), '1')
    setDone(true)
  }

  return (
    <Sheet title={tr('Allow access')} subtitle={tr('So Haatmilao can work fully. You can change these any time.')} onClose={() => setOpen(false)} dismiss={done}>
      <PermissionsList states={states} setStates={setStates} setMsg={setMsg} />
      {msg && <p className="mt-2 text-xs text-urgent">{msg}</p>}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button kind="quiet" className="h-11! text-sm!" onClick={close}>
          {tr('Not now')}
        </Button>
        <Button className="h-11! text-sm!" onClick={close}>
          {tr('Done')}
        </Button>
      </div>
    </Sheet>
  )
}

type States = Partial<Record<Key, State>>

/** One row per permission with "Allow" (or "Try again" after a no). Used by the sheet and by Settings. */
export function PermissionsList({
  states,
  setStates,
  setMsg,
}: {
  states: States
  setStates: (f: (s: States) => States) => void
  setMsg: (m: string) => void
}) {
  const shown = ROWS.filter((r) => states[r.key] !== 'unsupported')
  return (
    <ul className="space-y-2">
      {shown.map(({ key, icon: Icon, title, why }) => {
        const s = states[key]
        return (
          <li key={key} className="flex items-center gap-2 rounded-2xl border border-ink-100 p-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-tint text-accent-strong">
              <Icon size={19} strokeWidth={1.8} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-ink-950">{tr(title)}</span>
              <span className="block text-xs leading-4 text-ink-500">{tr(why)}</span>
            </span>
            {s === 'granted' ? (
              <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-accent-strong">
                <Check size={14} strokeWidth={2.4} /> {tr('Allowed')}
              </span>
            ) : (
              <button
                type="button"
                className="tour-quick shrink-0"
                aria-label={s === 'denied' ? tr('{title} is blocked. Try again', { title }) : tr('Allow {v1}', { v1: tr(title) })}
                onClick={async () => {
                  setMsg('')
                  const err = await ask(key)
                  if (err) setMsg(err)
                  setStates((x) => ({ ...x, [key]: err ? 'denied' : 'granted' }))
                }}
              >
                {s === 'denied' ? tr('Try again') : tr('Allow')}
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** Settings > Permissions: the same list, always available. */
export function PermissionsSettings() {
  const [states, setStates] = useState<States>({})
  const [msg, setMsg] = useState('')
  useEffect(() => {
    let live = true
    void Promise.all(ROWS.map(async (r) => [r.key, await current(r.key)] as const)).then(
      (list) => live && setStates(Object.fromEntries(list)),
    )
    return () => {
      live = false
    }
  }, [])
  const blocked = Object.values(states).includes('denied')
  return (
    <div>
      <PermissionsList states={states} setStates={setStates} setMsg={setMsg} />
      {msg && <p className="mt-2 text-xs text-urgent">{msg}</p>}
      {blocked && (
        <p className="mt-2 text-xs leading-4 text-ink-500">
          {tr('Blocked earlier? Phones don\'t ask twice. Tap the lock or "i" next to the address (or open the app\'s site settings), allow it there, then come back and tap Try again.')}
        </p>
      )}
    </div>
  )
}
