// The community feed on Home: loading pages, posting (text, photos, one short video), reactions, signed file links.
// All writing goes through database functions (supabase/migrations/20261228090000_feed.sql); every new post is
// "pending" until the feed-scan function has checked it. Files are private: they open with signed links (mediaLinks.ts).
import { getReady, videoRoom, type Parts, type Ready } from './media'
import { Globe, HeartHandshake, Lock, Users } from 'lucide-react'
import { supabase } from './supabase'
import { once } from './once'
import { hasExtras, isQuiet, type Dress, type Extras, type Social, type Tagged } from './extras'

/** one file of a long video, and how many seconds it holds */
export type FilePart = { p: string; s: number }
// hd: the original file; low: a small picture (of a video its first one), shown first; w, h: the size. Older posts have only path.
// parts, hdParts: a long video lies in several files; the first of them is path (or hd).
export type FeedMedia = { path: string; kind: 'photo' | 'video'; parts?: FilePart[]; hd?: string; hdParts?: FilePart[]; low?: string; w?: number; h?: number }
/** the files to play for the copy or for the original, one after the other */
export const playList = (m: FeedMedia, path = m.path): FilePart[] => (path === m.hd ? m.hdParts : m.parts) ?? [{ p: path, s: 0 }]
/** every stored file of these photos and videos */
export const mediaPaths = (media: FeedMedia[]) => [...new Set(media.flatMap((m) => [m.path, m.hd, m.low, ...[...(m.parts ?? []), ...(m.hdParts ?? [])].map((x) => x.p)].filter((p) => p !== undefined)))]
export type Audience = 'public' | 'community' | 'handshake' | 'private'
export type FeedRow = {
  id: string
  author_id: string
  author_name: string
  author_avatar: string | null
  circle_id: string | null // null: posted without a community
  body: string
  audience: Audience
  status: 'pending' | 'published' | 'rejected' | 'hidden'
  reject_reason: string
  media: FeedMedia[]
  created_at: string
  reactions: Record<string, number>
  my_reaction: string | null
  comment_count: number
  extras?: Extras // missing until the database has migration 20261229100000
  social?: Social
}
export type Scope = 'handshake' | 'following' | 'public' | 'author' | 'tag'

/** Only the answer "no such function" means the database is older; a lost line must not hide things until the next start. */
const has = (fn: string, args: object) => Promise.resolve(supabase.rpc(fn, args)).then(({ error }) => error?.code !== 'PGRST202', () => true)

/** True once the database has the passport and extras migrations. Until then the app hides those parts. */
let ready: Promise<boolean> | undefined
export function extrasReady() {
  ready ??= has('remove_my_tag', { p_post: '00000000-0000-0000-0000-000000000000' })
  return ready
}

export const AUDIENCES = [
  { id: 'public', label: 'Public', note: 'Everyone, also people who get the link', icon: Globe },
  { id: 'community', label: 'My community', note: 'People in this community', icon: Users },
  { id: 'handshake', label: 'Handshakes only', note: 'People you shook hands with', icon: HeartHandshake },
  { id: 'private', label: 'Only me', note: 'Saved for you, nobody else sees it', icon: Lock },
] as const

// drawn in src/components/feed/ReactionFace.tsx; the database keeps the same list (react_feed)
export const REACTIONS = [
  { kind: 'like', label: 'Like' },
  { kind: 'love', label: 'Love' },
  { kind: 'haha', label: 'Haha' },
  { kind: 'wow', label: 'Wow' },
  { kind: 'sad', label: 'Sad' },
  { kind: 'care', label: 'Care' },
  { kind: 'angry', label: 'Angry' },
] as const
export type ReactionKind = (typeof REACTIONS)[number]['kind']

export const MAX_FILES = 10
export const MAX_VIDEOS = 3

export async function loadFeed(scope: Scope, circle: string | null, before?: string, author?: string, tag?: string): Promise<FeedRow[]> {
  const { data, error } = await supabase.rpc('feed_page', { p_scope: scope, p_circle: circle, p_before: before ?? null, p_limit: 10, p_author: author ?? null, ...(tag ? { p_tag: tag } : {}) })
  if (error) throw error
  return (data ?? []) as FeedRow[]
}

export async function loadOne(id: string): Promise<FeedRow | null> {
  const { data, error } = await supabase.rpc('feed_page', { p_scope: 'public', p_post: id, p_limit: 1 })
  if (error) throw error
  return ((data ?? []) as FeedRow[])[0] ?? null
}

export async function react(post: string, kind: string | null) {
  const { error } = await supabase.rpc('react_feed', { p_post: post, p_kind: kind })
  if (error) throw error
}

// what I changed since the lists were loaded: a card that scrolls away and comes back is made again from the old list
const edited = new Map<string, FeedRow>()
export const newest = (row: FeedRow): FeedRow => {
  const mine = edited.get(row.id)
  return mine && (mine.extras?.edited ?? '') > (row.extras?.edited ?? '') ? { ...row, body: mine.body, audience: mine.audience, circle_id: mine.circle_id, extras: mine.extras, media: mine.media, status: mine.status, reject_reason: mine.reject_reason } : row
}
/** Save my changes. New files go up first, while the post stays as it is; `way` knows what is up when the line breaks. The post
 *  that comes back is "pending" when something in it has to be checked: then ask with lookAgain. */
export async function editPost(row: FeedRow, a: { body: string; audience: Audience; circle: string | null; files?: (string | File)[]; dress?: Dress[]; way: Way; onShare?: (share: number) => void; stopped?: () => boolean }): Promise<FeedRow | null> {
  const fresh = (a.files ?? []).filter((f) => typeof f !== 'string')
  if (fresh.length) {
    await roomFor(fresh)
    a.way.id ||= String(Date.now()) // a long number: never the name of a file that is there already
    await sendFiles(fresh, `${row.author_id}/${row.id}/${a.way.id}`, a.way, isQuiet(row.extras), a.onShare)
  }
  if (a.stopped?.()) return null
  const media = a.files?.map((f) => (typeof f === 'string' ? { path: f } : a.way.media[fresh.indexOf(f)]))
  const { data, error } = await supabase.rpc('edit_feed_post', { p_id: row.id, p_body: a.body, p_audience: a.audience, p_circle: a.audience === 'community' ? a.circle : null, ...(media ? { p_media: media } : {}), ...(a.dress ? { p_dress: a.dress } : {}) })
  if (error) throw error
  const next = (await loadOne(row.id).catch(() => null)) ?? { ...row, body: a.body.trim(), audience: a.audience, circle_id: a.audience === 'community' ? a.circle : row.circle_id, extras: data as FeedRow['extras'] }
  edited.set(row.id, next)
  return next
}
/** Have my post checked, and get it as it is after that. */
export async function lookAgain(id: string): Promise<FeedRow | null> {
  await scan(id)
  const next = await loadOne(id).catch(() => null)
  if (next) edited.set(id, next)
  return next
}

export async function removePost(id: string) {
  const { data, error } = await supabase.rpc('delete_feed_post', { p_id: id })
  if (error) throw error
  const paths = mediaPaths((data ?? []) as FeedMedia[])
  if (paths.length) await supabase.storage.from('feed-media').remove(paths)
}

/** why a chosen file cannot be used, or null */
export function fileProblem(file: File, videos: number): string | null {
  if (file.type.startsWith('image/')) return null
  if (!file.type.startsWith('video/')) return 'Use a photo or a video.'
  if (videos >= MAX_VIDEOS) return 'Up to 3 videos per post.'
  return null
}

/** the photos and videos of a post as MediaLook wants them; `urls`: the signed links */
export const shownMedia = (row: Pick<FeedRow, 'media' | 'extras'>, urls: Record<string, string>) =>
  row.media.map((m, i) => ({ key: m.path, kind: m.kind, url: urls[m.kind === 'photo' ? (m.low ?? m.path) : m.path], small: m.low && urls[m.low], w: m.w, h: m.h, hd: Boolean(m.hd), pieces: m.parts && m.parts.every((x) => urls[x.p]) ? m.parts.map((x) => ({ url: urls[x.p], s: x.s })) : undefined, place: row.extras?.places?.[i] || undefined, dress: row.extras?.dress?.[i] }))

export type PostResult = { id: string; status: 'published' | 'rejected' | 'pending'; reason: string; checked?: false; queued?: boolean; blur?: string }

/** The line broke. What is up already stays, and the next try goes on from there. */
export class Lost extends Error {}

/** Upload one file and tell how far it is, which the Supabase client cannot do. Answers the error, or null. */
async function upload(path: string, file: File, onShare: (share: number) => void): Promise<Error | null> {
  const { data } = await supabase.auth.getSession()
  const form = new FormData()
  form.append('cacheControl', '2592000') // 30 days: a file never changes under its name
  form.append('', file)
  return new Promise((done) => {
    const r = new XMLHttpRequest()
    r.open('POST', `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/feed-media/${path}`)
    r.setRequestHeader('authorization', `Bearer ${data.session?.access_token}`)
    r.setRequestHeader('apikey', import.meta.env.VITE_SUPABASE_ANON_KEY)
    r.upload.onprogress = (e) => e.lengthComputable && onShare(e.loaded / e.total)
    r.onload = () => {
      // 409: the file is up already, only the answer got lost
      if (r.status < 300 || r.responseText.includes('Duplicate')) return done(null)
      if (r.status >= 500) return done(new Lost('The connection was lost. Try again.'))
      let why = ''
      try {
        why = JSON.parse(r.responseText).message
      } catch {
        // not from our storage, for example a login page of a public Wi-Fi
      }
      done(new Error(why || 'The upload did not work. Try again.'))
    }
    r.onerror = r.onabort = () => done(new Lost('The connection was lost. Try again.'))
    r.send(form)
  })
}

/** Remove a post that was never finished, and the files that were already up. False: no connection, try later. */
export async function dropPost(id: string, me: string): Promise<boolean> {
  const { data } = await supabase.storage.from('feed-media').list(`${me}/${id}`, { limit: 1000 })
  if (data?.length) await supabase.storage.from('feed-media').remove(data.map((f) => `${me}/${id}/${f.name}`))
  const { error } = await supabase.rpc('delete_feed_post', { p_id: id })
  return !error || Boolean(error.code) // a code: the database answered, the post is gone already
}

/** How far a post is. createPost fills it in, so a second try goes on where the first one stopped. */
export type Way = { key: string; id: string; media: FeedMedia[]; parts: Record<string, FilePart[]>; ready?: Ready; attached: boolean }
export const newWay = (): Way => ({ key: crypto.randomUUID(), id: '', media: [], parts: {}, attached: false })

async function roomFor(files: File[]) {
  if (!files.length) return
  const { data: room } = await supabase.rpc('storage_room')
  if (typeof room === 'number' && files.reduce((n, f) => n + f.size, 0) > room) throw new Error('Storage is full. Nobody can add files until an admin makes room.')
}

/** Get the files ready and send them, one after the other, as `folder` + number. `way` notes what is up. */
async function sendFiles(files: File[], folder: string, way: Way, quiet: boolean, onShare?: (share: number) => void) {
  const room = videoRoom(files)
  for (const [n, f] of files.entries()) {
    if (way.media[n]) continue
    const part = (share: number) => onShare?.((n + share) / files.length) // every file counts the same
    part(0)
    const film = f.type.startsWith('video/')
    const start = film ? 0.3 : 0 // the first copy of a video is made before anything is sent
    // kept until this file is up: after a broken line the copy is not made again
    const { shown, original, small, w, h } = (way.ready ??= await getReady(f, (share) => part(share * start), room, quiet))
    const at = `${folder}${n}`
    /** one film or photo under one name: whole, or part after part */
    const put = async (base: string, what: File | Parts, from: number, to: number): Promise<FilePart[]> => {
      const show = (share: number) => part(from + (to - from) * share)
      const send = async (path: string, file: File, lo: number, hi: number) => {
        const bad = await upload(path, file, (share) => show(lo + (hi - lo) * share))
        if (bad) throw bad
      }
      const name = (file: File, k: number) => `${base}${k ? `-${k + 1}` : ''}.${file.name.split('.').pop()}`
      if (what instanceof File) {
        await send(name(what, 0), what, 0, 1)
        return [{ p: name(what, 0), s: 0 }]
      }
      const up = (way.parts[base] ??= [])
      let before = 0
      for await (const x of what(up.length)) {
        const path = name(x.file, up.length)
        await send(path, x.file, before, x.share)
        up.push({ p: path, s: Math.round(x.seconds * 1000) / 1000 })
        before = x.share
      }
      return up
    }
    const middle = original ? start + (1 - start) * 0.4 : 1
    const copy = await put(at, shown, start, middle)
    const hd = original ? await put(`${at}-hd`, original, middle, 1) : []
    const one: FeedMedia = { path: copy[0].p, kind: film ? 'video' : 'photo', ...(copy.length > 1 ? { parts: copy } : {}), ...(hd.length ? { hd: hd[0].p } : {}), ...(hd.length > 1 ? { hdParts: hd } : {}), ...(w && h ? { w, h } : {}) }
    // a small picture that is refused is no loss, the feed then shows the copy
    if (small && !(await upload(`${at}-s.jpg`, small, () => undefined))) one.low = `${at}-s.jpg`
    way.media[n] = one
    way.ready = undefined
  }
}

/** Create the post (pending), upload the files, then have the AI check it. When a step fails nothing is left behind, except
 *  after a broken line (Lost): then `way` knows what is up. */
export async function createPost(a: { circle: string | null; body: string; audience: Audience; files: File[]; me: string; story?: boolean; extras?: Extras; tagged?: Tagged[]; way?: Way; onId?: (id: string) => void; onShare?: (share: number) => void; onCheck?: () => void }): Promise<PostResult> {
  const way = a.way ?? newWay()
  await roomFor(a.files)
  if (!way.id) {
    const { data, error } = await once(way.key, (key) =>
      (a.story
        ? supabase.rpc('create_story', { p_circle: a.circle, p_text: a.body, p_audience: a.audience })
        : supabase.rpc('create_feed_post', { p_circle: a.circle, p_body: a.body, p_audience: a.audience })
      ).setHeader('x-client-key', key),
    )
    if (error) throw error
    way.id = data!
  }
  const id = way.id
  a.onId?.(id)
  try {
    await sendFiles(a.files, `${a.me}/${id}/`, way, isQuiet(a.extras), a.onShare)
    if (way.media.length && !way.attached) {
      const { error } = await supabase.rpc('attach_feed_media', { p_id: id, p_media: way.media })
      if (error) throw error.code ? error : new Lost('The connection was lost. Try again.')
      way.attached = true
    }
    // must land before the check below, so the checker reads it too
    if (hasExtras(a.extras ?? {}, a.tagged ?? [])) {
      const song = a.extras?.song // only which one and which part: the database adds the name and the credit
      const { error: e3 } = await supabase.rpc('set_post_extras', { p_id: id, p_extras: { ...a.extras, ...(song ? { song: { id: song.id, from: song.from, len: song.len, own: !a.extras?.mute } } : {}) }, p_mentions: (a.tagged ?? []).map((t) => t.id) })
      if (e3) throw e3.code ? e3 : new Lost('The connection was lost. Try again.')
    }
  } catch (e) {
    if (!(e instanceof Lost)) {
      await dropPost(id, a.me)
      Object.assign(way, { ready: undefined }, newWay())
    }
    throw e
  }
  // only nudity is looked for, so words alone need no check; photos, videos and stories do
  if (!a.story && !a.files.length) {
    const { error: e4 } = await supabase.rpc('publish_unchecked', { p_id: id })
    if (!e4) return { id, status: 'published', reason: '', checked: false }
  }
  a.onCheck?.() // from here on the server does the work
  return { id, ...(await scan(id)) }
}

/** ask the checker about a pending post (also used to retry "still checking") */
export async function scan(id: string): Promise<Omit<PostResult, 'id' | 'checked'>> {
  const { data, error } = await supabase.functions.invoke('feed-scan', { body: { post_id: id } })
  if (error || !data) return { status: 'pending', reason: '' }
  return { status: data.status === 'published' || data.status === 'rejected' ? data.status : 'pending', reason: data.reason ?? '', queued: data.queued === true, blur: data.blur }
}
