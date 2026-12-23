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
    ?.setAttribute('content', dark ? '#0a1630' : '#fff3dc')
}

// A drop of ink: a closed shape round the pressed button that grows until it covers the screen. Its edge is uneven at
// first and evens out. Every step has the same number of points, so the browser can move from one to the next.
function ink(x: number, y: number, size: number) {
  const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) * 1.12
  const points = Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2
    const edge = 1 + (0.16 * Math.sin(a * 3 + 1) + 0.1 * Math.sin(a * 7)) * (1 - size)
    const r = reach * size * edge
    return `${(x + r * Math.cos(a)).toFixed(1)}px ${(y + r * Math.sin(a)).toFixed(1)}px`
  })
  return `polygon(${points.join(',')})`
}

// Change the theme so it can be seen: from a pressed button the new theme spreads over the page like ink (owner, 23 Dec;
// it plays with "reduce motion" on too, as a tap asked for it). Without a button (the phone switched by itself) the page
// cross-fades. Browsers without View Transitions get a short colour fade (index.css .theme-fade).
function applySmoothly(pref: ThemePref, from?: Element) {
  const html = document.documentElement
  if (!('startViewTransition' in document)) {
    html.classList.add('theme-fade')
    apply(pref)
    window.setTimeout(() => html.classList.remove('theme-fade'), 400)
    return
  }
  const r = from?.getBoundingClientRect()
  if (r) html.classList.add('theme-ink')
  const change = document.startViewTransition(() => apply(pref))
  if (!r) return
  const [x, y] = [r.left + r.width / 2, r.top + r.height / 2]
  change.ready
    .then(() =>
      html.animate(
        { clipPath: [0, 0.3, 0.65, 1].map((s) => ink(x, y, s)) },
        { duration: 480, easing: 'cubic-bezier(0.45, 0, 0.25, 1)', pseudoElement: '::view-transition-new(root)' },
      ),
    )
    .catch(() => {}) // another change came first: the theme is set all the same
  void change.finished.finally(() => html.classList.remove('theme-ink'))
}

/** `from`: the button that was pressed, where the new theme spreads from. */
export function setThemePref(pref: ThemePref, from?: Element) {
  try {
    localStorage.setItem(KEY, pref)
  } catch {
    /* private mode: the theme still changes for this visit */
  }
  applySmoothly(pref, from)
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
    setPref: (p: ThemePref, from?: Element) => {
      setThemePref(p, from)
      setPref(p)
    },
  }
}
