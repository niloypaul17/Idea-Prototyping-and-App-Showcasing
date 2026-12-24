// Shared by the scripts that look at the app in a real browser: the built app (dist/) or a live address, signed in as a demo
// user without going through the sign-in screen.
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv, newClient } from './env.mjs'
import { DIST_BASE, serveDist } from './dist.mjs'

const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
export const launch = (o = {}) => chromium.launch({ executablePath: CHROME.find((p) => existsSync(p)) ?? CHROME[0], ...o })

/** A demo user's session and a database client that acts as that user. */
export async function signedIn(email = 'mitu.demo@haatmilao.test') {
  const env = loadEnv()
  const db = newClient(env)
  const { data, error } = await db.auth.signInWithPassword({ email, password: env.DEMO_PASSWORD })
  if (error) throw new Error(`${email}: ${error.message}`)
  const ref = new URL(env.VITE_SUPABASE_URL).hostname.split('.')[0]
  return { db, id: data.user.id, store: { [`sb-${ref}-auth-token`]: JSON.stringify(data.session), [`hm-permissions-asked:${data.user.id}`]: '1' } }
}

/** A browser window of its own. `target`: 'dist' or an address. `user`: from signedIn(), or nothing for a visitor. */
export async function openContext(browser, { target = 'dist', user, width = 1280, height = 800, theme, lang, reduce = false } = {}) {
  const base = target === 'dist' ? DIST_BASE : target.replace(/\/$/, '')
  const phone = width < 768
  const ctx = await browser.newContext({
    viewport: { width, height }, isMobile: phone, hasTouch: phone, serviceWorkers: 'block', reducedMotion: reduce ? 'reduce' : 'no-preference',
    colorScheme: theme ?? 'light', geolocation: { latitude: 23.8219, longitude: 90.4262 }, permissions: ['geolocation'],
  })
  if (target === 'dist') await serveDist(ctx)
  const store = { ...user?.store, ...(theme ? { 'hm-theme': theme } : {}), ...(lang ? { 'hm-lang': lang } : {}) }
  await ctx.addInitScript((s) => {
    try {
      for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v)
      sessionStorage.setItem('hm-testing-seen', '1')
    } catch { /* a page without storage */ }
  }, store)
  return { ctx, base }
}
