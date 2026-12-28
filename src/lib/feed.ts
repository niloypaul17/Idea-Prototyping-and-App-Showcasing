// The community feed on Home: loading pages, posting (text, photos, one short video), reactions, signed file links.
// All writing goes through database functions (supabase/migrations/20261228090000_feed.sql); every new post is
// "pending" until the feed-scan function has checked it. Files are private: they open with signed links (mediaLinks.ts).
import { getReady, videoRoom } from './media'
import { Globe, HeartHandshake, Lock, Users } from 'lucide-react'
import { supabase } from './supabase'
import { hasExtras, isQuiet, type Extras, type Social, type Tagged } from './extras'

// hd: the original file; low: a small picture (of a video its first one), shown first; w, h: the size. Older posts have only path.
export type FeedMedia = { path: string; kind: 'photo' | 'video'; hd?: string; low?: string; w?: number; h?: number }
/** every stored file of these photos and videos */
export const mediaPaths = (media: FeedMedia[]) => media.flatMap((m) => [m.path, m.hd, m.low].filter((p) => p !== undefined))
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

/** True once the database has the passport and extras migrations. Until then the app hides those parts. */
let ready: Promise<boolean> | undefined
export function extrasReady() {
  ready ??= Promise.resolve(supabase.rpc('remove_my_tag', { p_post: '00000000-0000-0000-0000-000000000000' })).then(
    ({ error }) => !error,
    () => false,
  )
  return ready
}

/** True once posts can go up without the AI check (migration 20261230110000). */
let optional: Promise<boolean> | undefined
export function checkOptional() {
  // a made-up id: "Post not found" means the function is there
  optional ??= Promise.resolve(supabase.rpc('publish_unchecked', { p_id: '00000000-0000-0000-0000-000000000000' })).then(
    ({ error }) => error?.message === 'Post not found',
    () => false,
  )
  return optional
}

export const AUDIENCES = [
  { id: 'public', label: 'Public', note: 'Anyone on Haatmilao', icon: Globe },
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
const ORIGINALS_MAX = 60 * 1024 * 1024 // of one post together: the AI check has about a minute to read them
export const MAX_VIDEO_SECONDS = 30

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

export async function removePost(id: string) {
  const { data, error } = await supabase.rpc('delete_feed_post', { p_id: id })
  if (error) throw error
  const paths = mediaPaths((data ?? []) as FeedMedia[])
  if (paths.length) await supabase.storage.from('feed-media').remove(paths)
}

/** length of a video file in seconds (0 when the phone cannot read it) */
export function videoSeconds(file: File): Promise<number> {
  return new Promise((resolve) => {
    const v = document.createElement('video')
    const url = URL.createObjectURL(file)
    v.preload = 'metadata'
    v.onloadedmetadata = () => (URL.revokeObjectURL(url), resolve(Number.isFinite(v.duration) ? v.duration : 0))
    v.onerror = () => (URL.revokeObjectURL(url), resolve(0))
    v.src = url
  })
}

/** why a chosen file cannot be used, or null */
export async function fileProblem(file: File, videos: number): Promise<string | null> {
  if (file.type.startsWith('image/')) return null
  if (!file.type.startsWith('video/')) return 'Use a photo or a video.'
  if (videos >= MAX_VIDEOS) return 'Up to 3 videos per post.'
  const s = await videoSeconds(file)
  if (s > MAX_VIDEO_SECONDS + 1) return 'The video is longer than 30 seconds.'
  return null
}

// The database knows originals only once the AI check can read them (migration 20270108090000); until then: copies only.
let originals: Promise<boolean> | undefined
const originalsReady = () => (originals ??= Promise.resolve(supabase.rpc('original_fits', { p_name: 'x-hd.jpg' })).then((r) => r.data === true))

export type PostResult = { id: string; status: 'published' | 'rejected' | 'pending'; reason: string; checked?: false }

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
      if (r.status < 300) return done(null)
      let why = ''
      try {
        why = JSON.parse(r.responseText).message
      } catch {
        // not from our storage, for example a login page of a public Wi-Fi
      }
      done(new Error(why || 'The upload did not work. Try again.'))
    }
    r.onerror = r.onabort = () => done(new Error('The connection was lost. Try again.'))
    r.send(form)
  })
}

/** Remove a post that was never finished, and the files that were already up. False: no connection, try later. */
export async function dropPost(id: string, me: string): Promise<boolean> {
  const { data } = await supabase.storage.from('feed-media').list(`${me}/${id}`)
  if (data?.length) await supabase.storage.from('feed-media').remove(data.map((f) => `${me}/${id}/${f.name}`))
  const { error } = await supabase.rpc('delete_feed_post', { p_id: id })
  return !error || Boolean(error.code) // a code: the database answered, the post is gone already
}

/** Create the post (pending), upload the files, then have the AI check it. Nothing is left behind if a step fails. */
export async function createPost(a: { circle: string | null; body: string; audience: Audience; files: File[]; me: string; story?: boolean; extras?: Extras; tagged?: Tagged[]; check?: boolean; onId?: (id: string) => void; onShare?: (share: number) => void; onCheck?: () => void }): Promise<PostResult> {
  const { data: id, error } = a.story
    ? await supabase.rpc('create_story', { p_circle: a.circle, p_text: a.body, p_audience: a.audience })
    : await supabase.rpc('create_feed_post', { p_circle: a.circle, p_body: a.body, p_audience: a.audience })
  if (error) throw error
  a.onId?.(id)
  const uploaded: string[] = []
  try {
    const media: FeedMedia[] = []
    const room = videoRoom(a.files)
    const smalls: { of: FeedMedia; path: string; file: File }[] = []
    let kept = 0 // bytes of originals so far
    for (const [n, f] of a.files.entries()) {
      const part = (share: number) => a.onShare?.((n + share) / a.files.length) // every file counts the same
      part(0)
      const start = f.type.startsWith('video/') ? 0.4 : 0 // a video is made smaller first
      const { shown, original: whole, small, w, h } = await getReady(f, (share) => part(share * start), room, isQuiet(a.extras))
      const original = whole && kept + whole.size <= ORIGINALS_MAX ? whole : undefined
      kept += original?.size ?? 0
      const at = `${a.me}/${id}/${n}`
      const hdFits = original && (await originalsReady())
      const all = shown.size + (hdFits ? original.size : 0)
      const send = async (path: string, file: File, before = 0) => {
        const error = await upload(path, file, (share) => part(start + ((1 - start) * (before + share * file.size)) / all))
        if (!error) uploaded.push(path)
        return error
      }
      const path = `${at}.${shown.name.split('.').pop()}`
      const bad = await send(path, shown)
      if (bad) throw bad
      const hd = hdFits && `${at}-hd.${original.name.split('.').pop()}`
      const noHd = hd && (await send(hd, original, shown.size)) // no room for more originals: the copy is enough
      const one: FeedMedia = { path, kind: f.type.startsWith('video/') ? 'video' : 'photo', ...(hd && !noHd ? { hd } : {}), ...(w && h ? { w, h } : {}) }
      media.push(one)
      if (small) smalls.push({ of: one, path: `${at}-s.jpg`, file: small })
    }
    // The small pictures go last: the database counts the files of a post, and what the post needs must fit first. One that
    // is refused is no loss, the feed then shows the copy.
    await Promise.all(smalls.map(async (s) => {
      if (await upload(s.path, s.file, () => undefined)) return
      uploaded.push(s.path)
      s.of.low = s.path
    }))
    if (media.length) {
      const { error: e2 } = await supabase.rpc('attach_feed_media', { p_id: id, p_media: media })
      if (e2) throw e2
    }
    // must land before the check below, so the checker reads it too
    if (hasExtras(a.extras ?? {}, a.tagged ?? [])) {
      const song = a.extras?.song // only which one and which part: the database adds the name and the credit
      const { error: e3 } = await supabase.rpc('set_post_extras', { p_id: id, p_extras: { ...a.extras, ...(song ? { song: { id: song.id, from: song.from, len: song.len, own: !a.extras?.mute } } : {}) }, p_mentions: (a.tagged ?? []).map((t) => t.id) })
      if (e3) throw e3
    }
  } catch (e) {
    if (uploaded.length) await supabase.storage.from('feed-media').remove(uploaded)
    await supabase.rpc('delete_feed_post', { p_id: id })
    throw e
  }
  // words only may skip the check; photos, videos and stories are always checked
  if (a.check === false && !a.story && !a.files.length) {
    const { error: e4 } = await supabase.rpc('publish_unchecked', { p_id: id })
    if (!e4) return { id, status: 'published', reason: '', checked: false }
  }
  a.onCheck?.() // from here on the server does the work; reading an original takes the AI about a minute
  return { id, ...(await scan(id)) }
}

/** ask the checker about a pending post (also used to retry "still checking") */
export async function scan(id: string): Promise<{ status: PostResult['status']; reason: string }> {
  const { data, error } = await supabase.functions.invoke('feed-scan', { body: { post_id: id } })
  if (error || !data) return { status: 'pending', reason: '' }
  return { status: data.status === 'published' || data.status === 'rejected' ? data.status : 'pending', reason: data.reason ?? '' }
}
