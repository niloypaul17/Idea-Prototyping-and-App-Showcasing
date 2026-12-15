// Makes the 1200x630 share picture (public/og.png) used by link previews. Run: node scripts/make-og.mjs
import { chromium } from 'playwright-core'
import { existsSync, readFileSync } from 'node:fs'
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
const logo = readFileSync('public/favicon.svg', 'utf8')
const html = `<body style="margin:0;width:1200px;height:630px;background:#f3eee9;font-family:system-ui,sans-serif;color:#171717;display:flex;align-items:center;padding:0 90px;box-sizing:border-box;gap:56px;position:relative;overflow:hidden">
<div style="position:absolute;right:-120px;top:-120px;width:480px;height:480px;border-radius:50%;background:#f4770b;opacity:.9"></div>
<div style="width:210px;height:210px;flex:none">${logo.replace('<svg ', '<svg width="210" height="210" ').replaceAll('#0f7a4d', '#171717')}</div>
<div style="position:relative"><div style="font-size:92px;font-weight:700;letter-spacing:-2px">Haatmilao</div>
<div style="font-size:38px;line-height:1.3;margin-top:14px;color:#45403b;max-width:640px">Help each other, play, plan tours, and find jobs and rooms.</div></div></body>`
const b = await chromium.launch({ executablePath: chrome.find((p) => existsSync(p)) ?? chrome[0] })
const p = await b.newPage({ viewport: { width: 1200, height: 630 } })
await p.setContent(html)
await p.screenshot({ path: 'public/og.png' })
await b.close()
