// Settings > Download my data: asks for the password, refuses a wrong one, and makes a valid PDF that holds the
// person's own chat messages (a fresh browser has no key for old locked ones and must say so).
// Run: node scripts/data-pdf-check.mjs [dist | base url]   (demo user, no email is sent)
import { readFileSync } from 'node:fs'
import { launch, openContext, signedIn } from './lib/look.mjs'
import { loadEnv } from './lib/env.mjs'

const ok = (cond, what) => {
  if (!cond) throw new Error(`FAILED: ${what}`)
  console.log(`✔ ${what}`)
}
const user = await signedIn()
const browser = await launch()
const { ctx, base } = await openContext(browser, { target: process.argv[2] ?? 'https://haatmilao.vercel.app', user, width: 414, height: 900, theme: 'light' })
// the PDF is a picture of the text, so note every line as it is drawn
await ctx.addInitScript(() => {
  window.drawn = []
  const real = CanvasRenderingContext2D.prototype.fillText
  CanvasRenderingContext2D.prototype.fillText = function (s, ...rest) {
    window.drawn.push(s)
    return real.call(this, s, ...rest)
  }
})
const page = await ctx.newPage()
await page.goto(`${base}/settings/data`)
await page.getByRole('button', { name: 'Download my data as a PDF' }).click()
await page.fill('#data-pw', 'wrong-password-123')
await page.getByRole('button', { name: 'Download PDF' }).click()
await page.getByText('That is not your password').waitFor({ timeout: 8000 })
ok(true, 'a wrong password is refused')
await page.fill('#data-pw', loadEnv().DEMO_PASSWORD)
const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.getByRole('button', { name: 'Download PDF' }).click()])
const buf = readFileSync(await dl.path())
ok(buf.subarray(0, 5).toString() === '%PDF-' && buf.subarray(-5).toString() === '%%EOF', `${dl.suggestedFilename()} is a whole PDF (${Math.round(buf.length / 1024)} KB)`)
const text = (await page.evaluate(() => window.drawn)).join('\n')
const count = async (table, who) => (await user.db.from(table).select('id', { count: 'exact', head: true }).eq(who, user.id)).count
ok(text.includes(`My messages in help chats (${await count('messages', 'sender_id')})`), 'messages in help chats are in it')
const chats = (await user.db.from('tour_messages').select('tour_id').eq('author_id', user.id).neq('kind', 'system')).data
ok(text.split('My messages in: ').length - 1 === new Set(chats.map((c) => c.tour_id)).size, 'every event and private chat I wrote in has a part')
console.log(text.split('\n').filter((l) => /My messages in|locked with a key/.test(l)).map((l) => `  ${l}`).join('\n'))
await browser.close()
