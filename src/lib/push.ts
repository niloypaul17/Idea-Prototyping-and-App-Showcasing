// Push notifications on this phone or computer (Web Push, free). The public key below is meant to be
// public; the private one is a Supabase secret used only by the push Edge Function.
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

export async function pushIsOn(): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== 'granted') return false
  const reg = await navigator.serviceWorker.getRegistration()
  return Boolean(await reg?.pushManager.getSubscription())
}

/** Ask permission, subscribe this device and save it. '' = on, otherwise why not. */
export async function turnPushOn(): Promise<string> {
  if (!pushSupported()) return 'This browser cannot show notifications. On iPhone, add Haatmilao to the Home Screen first.'
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return 'Notifications are blocked. Allow them for this site in your browser settings.'
  const reg = await navigator.serviceWorker.ready
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }))
  const j = sub.toJSON()
  const { data } = await supabase.auth.getUser()
  if (!data.user || !j.endpoint || !j.keys) return 'Please sign in again.'
  const { error } = await supabase.from('push_subscriptions').upsert(
    { endpoint: j.endpoint, user_id: data.user.id, p256dh: j.keys.p256dh, auth: j.keys.auth },
    { onConflict: 'endpoint', ignoreDuplicates: true },
  )
  return error ? 'Could not save this device. Try again.' : ''
}

export async function turnPushOff() {
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (sub) {
    await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
    await sub.unsubscribe()
  }
}

/** After an action that notifies people (a mention, @everyone): send the pushes now. */
export function sendPendingPushes() {
  void supabase.functions.invoke('push', { body: {} }).catch(() => undefined)
}
