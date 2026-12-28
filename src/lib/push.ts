// Push notifications on this phone or computer (Web Push, free). The public key below is meant to be
// public; the private one is a Supabase secret used only by the push Edge Function.
import { getLang } from './i18n'
import { supabase } from './supabase'

export const VAPID_PUBLIC_KEY =
  'BM9_CEJBCsdwtu_q1EH9-D1gWJlBUM7SnUsADyD2IaAcy8JnBLPyCKMH4h9_BLygdt-pAHSo7bWFdmohNAKZg9U'

export const pushSupported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4)
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

/** On iPhone and iPad only the app on the Home Screen can get notifications, never a tab in Safari (from iOS 16.4). */
export const needsHomeScreen = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    ? !window.matchMedia('(display-mode: standalone)').matches
    : false

const wanted = (id: string) => `hm-push:${id}` // this person wants notifications on this device, also after signing in again

async function subscription() {
  if (!pushSupported()) return null
  return (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) ?? null
}

export async function pushIsOn(): Promise<boolean> {
  return pushSupported() && Notification.permission === 'granted' && Boolean(await subscription())
}

/** Subscribe this device (when it is not yet) and note in the database that it belongs to me now. '' = saved. */
async function save(me: string): Promise<string> {
  const reg = await navigator.serviceWorker.ready
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }))
  const j = sub.toJSON()
  if (!j.endpoint || !j.keys) return 'Could not save this device. Try again.'
  const { error } = await supabase.rpc('save_push_device', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_lang: getLang() })
  if (error) return 'Could not save this device. Try again.'
  localStorage.setItem(wanted(me), '1')
  return ''
}

/** Ask permission, subscribe this device and save it. '' = on, otherwise why not. */
export async function turnPushOn(): Promise<string> {
  if (!pushSupported()) return 'This browser cannot show notifications. On iPhone, add Haatmilao to the Home Screen first.'
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return 'Notifications are blocked. Allow them for this site in your browser settings.'
  const { data } = await supabase.auth.getSession()
  if (!data.session) return 'Please sign in again.'
  try {
    return await save(data.session.user.id)
  } catch {
    return 'Could not save this device. Try again.'
  }
}

export async function turnPushOff() {
  const { data } = await supabase.auth.getSession()
  if (data.session) localStorage.removeItem(wanted(data.session.user.id))
  await forgetDevice()
}

/** This device gets nothing more. Both at once: when the line is bad, one of the two is enough (an address the browser gave up is
 *  refused by its push service, and the worker then deletes the row). */
export async function forgetDevice() {
  const sub = await subscription()
  if (!sub) return
  await Promise.allSettled([sub.unsubscribe(), supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)])
}

/** At each start: browsers change the address of a device now and then, and the service worker cannot tell the database. */
export async function keepDevice(me: string) {
  if (!pushSupported() || Notification.permission !== 'granted') return
  if (localStorage.getItem(wanted(me)) || (await subscription())) await save(me)
}

/** Sign out on this device. The next person on it must not get my notifications. */
export async function signOutHere() {
  // a bad line must not keep anybody signed in
  await Promise.race([forgetDevice().catch(() => undefined), new Promise((r) => setTimeout(r, 4000))])
  void navigator.clearAppBadge?.().catch(() => undefined)
  await supabase.auth.signOut()
}

const USEFUL = 'hm-did-something'
/** After something useful (a post, a message, a request): a good moment to ask for permissions (PermissionsSheet). */
export const didSomething = () => void window.dispatchEvent(new Event(USEFUL))
export function onDidSomething(run: () => void) {
  window.addEventListener(USEFUL, run)
  return () => window.removeEventListener(USEFUL, run)
}
