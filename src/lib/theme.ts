// Light / dark / system theme.
// The choice is saved in localStorage (key hm-theme). index.html applies it before the first paint,
// this file changes it later and keeps "system" in step when the phone or computer switches.
import { useState } from 'react'

export type ThemePref = 'light' | 'dark' | 'system'
const KEY = 'hm-theme'
const systemDark = () => matchMedia('(prefers-color-scheme: dark)').matches

export function getThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

// Put the resolved theme on <html data-theme> and the browser bar colour.
function apply(pref: ThemePref) {
  const dark = pref === 'dark' || (pref === 'system' && systemDark())
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#1c1c1e' : '#f7f6f3')
}

// Blend from one theme to the other: a cross-fade of the whole page where the browser supports
// View Transitions (Chrome, Edge, Safari 18+), otherwise a short colour fade (index.css .theme-fade).
function applySmoothly(pref: ThemePref) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown }
  if (doc.startViewTransition) {
    doc.startViewTransition(() => apply(pref))
    return
  }
  const html = document.documentElement
  html.classList.add('theme-fade')
  apply(pref)
  window.setTimeout(() => html.classList.remove('theme-fade'), 400)
}

export function setThemePref(pref: ThemePref) {
  try {
    localStorage.setItem(KEY, pref)
  } catch {
    /* private mode: the theme still changes for this visit */
  }
  applySmoothly(pref)
}

// Called once at start-up (main.tsx): while "system" is chosen, follow the device when it switches.
export function watchSystemTheme() {
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (getThemePref() === 'system') applySmoothly('system')
  })
}

// For the Appearance picker: the current choice and a setter.
export function useTheme() {
  const [pref, setPref] = useState<ThemePref>(getThemePref)
  return {
    pref,
    setPref: (p: ThemePref) => {
      setThemePref(p)
      setPref(p)
    },
  }
}
