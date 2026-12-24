// Asks Wikimedia Commons what is in a category: names, artists, licences and links, never the sound files themselves.
// One slow request at a time, and answers are kept in a folder, so a second run asks nothing (their robot rules forbid more).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const wait = (ms) => new Promise((d) => setTimeout(d, ms))
export async function api(params) {
  const url = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ ...params, format: 'json', formatversion: '2' })
  for (let n = 0; n < 6; n++) {
    await wait(1200)
    const r = await fetch(url, { headers: { 'User-Agent': 'free-music-list/1.0 (one-off catalogue script)' } }).catch(() => null)
    if (r?.ok) return r.json()
    await wait(1000 * Math.max(10, Number(r?.headers.get('retry-after') ?? 0)))
  }
  throw new Error('Wikimedia did not answer: ' + url)
}

/** the files and sub-categories of one category; `raw`: the folder the answers are kept in */
export async function members(category, raw) {
  mkdirSync(raw, { recursive: true })
  const file = join(raw, category.replace(/[^\w]+/g, '_') + '.json')
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'))
  const files = [], subs = []
  for (let more = {}; more; ) {
    const d = await api({ action: 'query', generator: 'categorymembers', gcmtitle: 'Category:' + category, gcmtype: 'file', gcmlimit: '50', prop: 'videoinfo', viprop: 'url|size|mime|extmetadata|derivatives', ...more })
    files.push(...(d.query?.pages ?? []))
    more = d.continue
  }
  const s = await api({ action: 'query', list: 'categorymembers', cmtitle: 'Category:' + category, cmtype: 'subcat', cmlimit: '200' })
  subs.push(...(s.query?.categorymembers ?? []).map((c) => c.title.replace('Category:', '')))
  writeFileSync(file, JSON.stringify({ files, subs }))
  console.log(category, files.length, 'files,', subs.length, 'sub-categories')
  return { files, subs }
}

/** words out of a piece of HTML */
export const plain = (h = '') => h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&\w+;/g, ' ').replace(/\s+/g, ' ').trim()
