// How long the live AI check takes for each kind of post, as the app sends it. Posts are "only me", and removed again.
// Needs ffmpeg. The check allows 12 posts an hour for each person. Run: node scripts/scan-time.mjs [words photo ...]
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { signedIn } from './lib/look.mjs'

const dir = join(tmpdir(), 'hm-scan-time')
mkdirSync(dir, { recursive: true })
const file = (name, ...how) => {
  const at = join(dir, name)
  if (!existsSync(at)) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...how, at])
  return at
}
const scene = 'testsrc2=size=1080x1920:rate=30:duration=12', tone = ['-f', 'lavfi', '-i', 'sine=duration=12']
const photo = () => file('0.jpg', '-f', 'lavfi', '-i', 'mandelbrot=size=1536x2048', '-frames:v', '1', '-q:v', '4')
const big = () => file('0-hd.jpg', '-f', 'lavfi', '-i', 'mandelbrot=size=3024x4032', '-frames:v', '1', '-q:v', '2')
const small = () => file('0-s.jpg', '-f', 'lavfi', '-i', 'mandelbrot=size=960x1280', '-frames:v', '1', '-q:v', '8')
const video = () => file('0.mp4', '-f', 'lavfi', '-i', scene, ...tone, '-c:v', 'libx264', '-preset', 'veryfast', '-b:v', '5M', '-pix_fmt', 'yuv420p', '-c:a', 'aac')
const mov = () => file('0-hd.mov', '-f', 'lavfi', '-i', scene, ...tone, '-c:v', 'libx265', '-preset', 'ultrafast', '-x265-params', 'log-level=error', '-b:v', '16M', '-tag:v', 'hvc1', '-c:a', 'aac')
const KINDS = { words: [], photo: [photo], 'photo+small': [photo, small], 'photo+original': [photo, big], video: [video], 'video+original': [video, mov] }
// a film in parts: the files that scripts/e2e-long-video.mjs leaves behind
const film = (n) => () => join(tmpdir(), 'hm-long-video', n)
KINDS.long = ['0.mp4', '0-2.mp4', '0-hd.mov', '0-hd-2.mov', '0-hd-3.mov'].map(film)
const TYPE = { jpg: 'image/jpeg', mp4: 'video/mp4', mov: 'video/quicktime' }

const { db, id: me } = await signedIn(process.env.WHO && `${process.env.WHO}.demo@haatmilao.test`) // the app allows 5 posts an hour each: WHO=rafi
const { data: homes } = await db.from('circle_members').select('circle_id').eq('user_id', me).limit(1)
for (const kind of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(KINDS)) {
  const { data: id, error } = await db.rpc('create_feed_post', { p_circle: homes[0].circle_id, p_body: 'A calm test picture for our club', p_audience: 'private' })
  if (error) throw error
  try {
    const paths = []
    for (const make of KINDS[kind]) {
      const at = make(), name = at.split(/[\\/]/).pop(), path = `${me}/${id}/${name}`
      const up = await db.storage.from('feed-media').upload(path, readFileSync(at), { contentType: TYPE[name.split('.').pop()] })
      if (up.error) throw up.error
      paths.push(path)
    }
    if (paths.length) {
      const { error: e } = await db.rpc('attach_feed_media', { p_id: id, p_media: [kind === 'long' ? { path: paths[0], kind: 'video', parts: [{ p: paths[0], s: 121 }, { p: paths[1], s: 9 }], hd: paths[2], hdParts: [58, 58, 14].map((s, i) => ({ p: paths[2 + i], s })) } : { path: paths[0], kind: kind.startsWith('video') ? 'video' : 'photo', ...(paths[1]?.endsWith('-s.jpg') ? { low: paths[1], w: 1536, h: 2048 } : paths[1] ? { hd: paths[1] } : {}) }] })
      if (e) throw e
    }
    const t = Date.now()
    const { data, error: bad } = await db.functions.invoke('feed-scan', { body: { post_id: id } })
    const took = ((Date.now() - t) / 1000).toFixed(1)
    let hd = ''
    if (kind === 'long') {
      let up = 0, whole = 0
      for (let i = 0; i < 45 && !whole; i++) {
        const { data: rows } = await db.rpc('feed_page', { p_scope: 'public', p_post: id, p_limit: 1 })
        const at = ((Date.now() - t) / 1000).toFixed(0)
        if (rows?.[0]?.status === 'rejected') { hd = `, REFUSED: ${rows[0].reject_reason}`; break }
        if (rows?.[0]?.status === 'published') up ||= at
        if (up && rows?.[0]?.media?.[0]?.hdParts) whole = at
        else await new Promise((r) => setTimeout(r, 3000))
      }
      hd ||= `, up after ${up || 'NEVER'} s, its original read after ${whole || 'NEVER'} s`
    } else if (paths[1]?.endsWith('-s.jpg')) {
      const { data: rows } = await db.rpc('feed_page', { p_scope: 'public', p_post: id, p_limit: 1 })
      const m = rows?.[0]?.media?.[0]
      hd = m?.low === paths[1] && m.w === 1536 && m.h === 2048 ? ', with its small picture and size' : ', WITHOUT its small picture'
    } else if (paths[1]) {
      // the original may join the post a little later
      for (let i = 0; i < 40 && !hd; i++) {
        const { data: rows } = await db.rpc('feed_page', { p_scope: 'public', p_post: id, p_limit: 1 })
        if (rows?.[0]?.media?.[0]?.hd) hd = `, original there after ${((Date.now() - t) / 1000).toFixed(1)} s`
        else await new Promise((r) => setTimeout(r, 2000))
      }
      hd ||= ', original never came'
    }
    console.log(`${kind}: ${bad ? bad.message : data.status} after ${took} s${hd} (${data?.tried?.join(', ') ?? 'no details'})`)
  } finally {
    const { data } = await db.rpc('delete_feed_post', { p_id: id })
    const { data: left } = await db.storage.from('feed-media').list(`${me}/${id}`)
    const gone = [...new Set([...(data ?? []).flatMap((m) => [m.path, m.hd, m.low]).filter(Boolean), ...(left ?? []).map((f) => `${me}/${id}/${f.name}`)])]
    if (gone.length) await db.storage.from('feed-media').remove(gone)
  }
}
