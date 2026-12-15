// Colour theme (Settings > Appearance): six accents. Saved on this device (hm-accent, read by
// public/boot-theme.js before the first paint) and on the account (profile_private.theme), so a new
// phone picks it up after sign-in.
import { supabase } from './supabase'

export const ACCENTS = [
  { id: 'orange', label: 'Orange', swatch: '#f4770b' },
  { id: 'green', label: 'Green', swatch: '#0f7a4d' },
  { id: 'blue', label: 'Blue', swatch: '#1f63c6' },
  { id: 'red', label: 'Red', swatch: '#c0362c' },
  { id: 'teal', label: 'Teal', swatch: '#0e7c86' },
  { id: 'rose', label: 'Rose', swatch: '#c22d63' },
] as const
export type AccentId = (typeof ACCENTS)[number]['id']

const KEY = 'hm-accent'
const isAccent = (v: unknown): v is AccentId => ACCENTS.some((a) => a.id === v)

export function getAccent(): AccentId {
  try {
    const v = localStorage.getItem(KEY)
    return isAccent(v) ? v : 'orange'
  } catch {
    return 'orange'
  }
}

/** Put the accent on <html>; orange = no attribute (the default colours). */
export function applyAccent(v: string | null | undefined) {
  // shortcut: 'green' used to be the default for everyone, so it means orange until migration 20261224090000_theme_orange_default
  // is applied; remove this line (and the one in public/boot-theme.js) after that, so an explicit green choice survives
  if (v === 'green' && !localStorage.getItem('hm-accent-v2')) v = 'orange'
  if (!isAccent(v)) return
  const html = document.documentElement
  if (v === 'orange') delete html.dataset.accent
  else html.dataset.accent = v
  try {
    localStorage.setItem(KEY, v)
  } catch {
    /* private mode */
  }
}

/** Change it now (with a soft cross-fade) and save it on the account. */
export async function chooseAccent(v: AccentId) {
  localStorage.setItem('hm-accent-v2', '1') // an explicit choice: from now on green really means green
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown }
  if (doc.startViewTransition) doc.startViewTransition(() => applyAccent(v))
  else applyAccent(v)
  await supabase.rpc('set_theme', { p_theme: v })
}
