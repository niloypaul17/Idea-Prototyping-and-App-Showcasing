// Does the live AI check leave drawings alone that show no nudity? Two stories that only the author sees: a drawn wave and
// drawn words about drugs. Both must go up clear (only nudity is blurred). Both are deleted again. The app allows 10 stories a day. Needs ffmpeg.
//   WHO=rafi node scripts/pen-check.mjs
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { signedIn } from './lib/look.mjs'

// letters as lines on a grid of 2 x 4
const ABC = { B: ['0 0 0 4 2 3 0 2 2 1 0 0'], U: ['0 0 0 4 2 4 2 0'], Y: ['0 0 1 2 2 0', '1 2 1 4'], D: ['0 0 0 4 2 3 2 1 0 0'], R: ['0 4 0 0 2 1 0 2 2 4'], G: ['2 0 0 0 0 4 2 4 2 2 1 2'], S: ['2 0 0 0 0 2 2 2 2 4 0 4'] }
const write = (word, x0, y0, k) => [...word].flatMap((c, i) => ABC[c].map((l) => ({ c: 'ink', w: 2, d: l.split(' ').map((n, j) => Math.round(j % 2 ? y0 + n * k * 0.5625 : x0 + i * k * 3 + n * k)).join(' ') })))
const wave = [{ c: 'coral', w: 2, d: '100 600 200 560 300 600 400 560 500 600 600 560 700 600' }]
const pic = join(tmpdir(), 'hm-pen.jpg')
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'gradients=size=1080x1920:c0=0x6fa37a:c1=0x9cc4e0', '-frames:v', '1', pic])
const { db, id: me } = await signedIn(process.env.WHO && `${process.env.WHO}.demo@haatmilao.test`)
let bad = 0
for (const [what, p, want] of [['a wave', wave, false], ['drawn words', [...write('BUY', 200, 300, 70), ...write('DRUGS', 80, 550, 58)], false]]) {
  const { data: id, error } = await db.rpc('create_story', { p_circle: null, p_text: '', p_audience: 'private' })
  if (error) throw error
  const path = `${me}/${id}/0.jpg`
  try {
    const up = await db.storage.from('feed-media').upload(path, readFileSync(pic), { contentType: 'image/jpeg' })
    if (up.error) throw up.error
    for (const [f, a] of [['attach_feed_media', { p_id: id, p_media: [{ path, kind: 'photo' }] }], ['set_post_extras', { p_id: id, p_extras: { overlays: [{ t: 'pen', x: 0.5, y: 0.5, s: 1, p }] }, p_mentions: [] }]]) {
      const { error: e } = await db.rpc(f, a)
      if (e) throw e
    }
    const { data, error: e } = await db.functions.invoke('feed-scan', { body: { post_id: id } })
    if (e) throw e
    const right = data.status === 'published' && Boolean(data.blur) === want // only nudity is blurred
    bad += right ? 0 : 1
    console.log(`${right ? '✔' : '✘'} ${what}: ${data.status} ${data.blur ?? ''}`)
  } finally {
    await db.rpc('delete_feed_post', { p_id: id })
    await db.storage.from('feed-media').remove([path])
  }
}
process.exitCode = bad ? 1 : 0
