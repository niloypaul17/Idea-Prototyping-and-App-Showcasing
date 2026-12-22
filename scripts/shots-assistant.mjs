// Frames of the Haatmilao AI opening burst and the settled floating panel, for checking the motion.
// Run: node scripts/shots-assistant.mjs <base> <outDir>   (THEME=dark for dark mode)
// No AI call is made unless ASK=1 (then one question at phone width).
import { existsSync, mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { loadEnv } from './lib/env.mjs'

const env = loadEnv()
const [base = 'https://haatmilao.vercel.app', out = 'docs/screenshots/assistant'] =
  process.argv.slice(2)
const exe = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync)
const browser = await chromium.launch({ executablePath: exe })

for (const width of [375, 1440]) {
  const phone = width < 768
  const ctx = await browser.newContext({
    viewport: { width, height: phone ? 812 : 900 },
    deviceScaleFactor: phone ? 2 : 1,
    isMobile: phone,
    hasTouch: phone,
  })
  if (process.env.THEME)
    await ctx.addInitScript((t) => localStorage.setItem('hm-theme', t), process.env.THEME)
  const page = await ctx.newPage()
  await page.goto(`${base}/login`)
  await page.locator('button:has-text("with email"), input[type=email]').first().click() // laptop: a button opens the form
  await page.fill('input[type=email]', 'mitu.demo@haatmilao.test')
  await page.fill('input[type=password]', env.DEMO_PASSWORD)
  await page.click('button[type=submit]')
  await page.waitForURL(`${base}/`)
  await page.waitForTimeout(2500)
  mkdirSync(`${out}/${width}`, { recursive: true })
  // hold the app's 1.48 s "opening is over" timer and the animation frames, so the frames below
  // can be taken slowly: the wave canvas is drawn by requestAnimationFrame, fed fake times here
  await page.evaluate(() => {
    const st = window.setTimeout
    window.__held = []
    window.setTimeout = (fn, ms, ...a) =>
      ms === 1480 ? (window.__held.push(fn), 0) : st(fn, ms, ...a)
    window.__raf = []
    window.__realRaf = window.requestAnimationFrame
    window.requestAnimationFrame = (cb) => (window.__raf.push(cb), 1)
    window.__tClick = performance.now()
  })
  await page.click('[aria-label="Open Haatmilao AI"]:visible')
  await page.waitForSelector('.ai-wave-canvas')
  for (const at of [150, 400, 700, 1000]) {
    await page.evaluate((ms) => {
      // CSS animations (bounce, panel) frozen at the same moment
      document.getAnimations().forEach((a) => {
        a.pause()
        a.currentTime = ms
      })
      window.__raf.splice(0).forEach((cb) => cb(window.__tClick + ms))
    }, at)
    await page.screenshot({ path: `${out}/${width}/burst-${at}.png` })
  }
  await page.evaluate(() => {
    window.requestAnimationFrame = window.__realRaf
    window.__raf.splice(0).forEach((cb) => window.requestAnimationFrame(cb))
    document.getAnimations().forEach((a) => a.play())
    window.__held.forEach((fn) => fn())
  })
  await page.waitForTimeout(1600)
  const h = await page.evaluate(
    () => document.querySelector('.ai-dock')?.getBoundingClientRect().height,
  )
  await page.screenshot({ path: `${out}/${width}/settled.png` })
  // ASK=1: also ask one suggested question (one AI call) and capture the reply
  if (process.env.ASK && phone) {
    await page.click('text=How do credits work?')
    await page
      .waitForFunction(() => !document.querySelector('[aria-label="Thinking"]'), null, {
        timeout: 30000,
      })
      .catch(() => {})
    await page.waitForTimeout(800)
    await page.screenshot({ path: `${out}/${width}/reply.png` })
  }
  console.log(
    `✔ ${width}px: panel ${Math.round(h)} px tall = ${Math.round((h / (phone ? 812 : 900)) * 100)}% of the screen`,
  )
  await ctx.close()
}
await browser.close()
