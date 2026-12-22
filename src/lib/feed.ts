// The community feed on Home: loading pages, posting (text, photos, one short video), reactions, signed file links.
// All writing goes through database functions (supabase/migrations/20261228090000_feed.sql); every new post is
// "pending" until the feed-scan function has checked it. Files are private: links are signed and short-lived.
import imageCompression from 'browser-image-compression'
import { Globe, HeartHandshake, Lock, Users } from 'lucide-react'
import { supabase } from './supabase'
import { hasExtras, type Extras, type Social, type Tagged } from './extras'

export type FeedMedia = { path: string; kind: 'photo' | 'video' }
export type Audience = 'public' | 'community' | 'handshake' | 'private'
export type FeedRow = {
  id: string
  author_id: string
  author_name: string
  author_avatar: string | null
  circle_id: string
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
export type Scope = 'community' | 'following' | 'public' | 'author' | 'tag'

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
  { id: 'community', label: 'My community', note: 'People in this community', icon: Users },
  { id: 'public', label: 'Public', note: 'Anyone on Haatmilao', icon: Globe },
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

export const MAX_FILES = 4 // 4 photos, or 3 photos and a video
export const MAX_VIDEO_BYTES = 10 * 1024 * 1024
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
  const paths = ((data ?? []) as FeedMedia[]).map((m) => m.path)
  if (paths.length) await supabase.storage.from('feed-media').remove(paths)
}

// short-lived signed links, kept for a while so scrolling back does not ask again
const urls = new Map<string, { url: string; until: number }>()
export async function signedUrls(paths: string[]): Promise<Record<string, string>> {
  const now = Date.now()
  const need = paths.filter((p) => !urls.has(p) || urls.get(p)!.until < now)
  if (need.length) {
    const { data } = await supabase.storage.from('feed-media').createSignedUrls(need, 3600)
    for (const d of data ?? []) if (d.path && d.signedUrl) urls.set(d.path, { url: d.signedUrl, until: now + 3300_000 })
  }
  return Object.fromEntries(paths.filter((p) => urls.has(p)).map((p) => [p, urls.get(p)!.url]))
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
export async function fileProblem(file: File, haveVideo: boolean): Promise<string | null> {
  if (file.type.startsWith('image/')) return null
  if (!['video/mp4', 'video/webm'].includes(file.type)) return 'Use a photo, or an MP4 or WebM video.'
  if (haveVideo) return 'One video per post.'
  if (file.size > MAX_VIDEO_BYTES) return 'The video is over 10 MB. Trim it or record it at a lower quality (about 20 seconds).'
  const s = await videoSeconds(file)
  if (s > MAX_VIDEO_SECONDS + 1) return 'The video is longer than 30 seconds.'
  return null
}

export type PostResult = { id: string; status: 'published' | 'rejected' | 'pending'; reason: string; checked?: false }

/** Create the post (pending), upload the files, then have the AI check it. Nothing is left behind if a step fails. */
export async function createPost(a: { circle: string; body: string; audience: Audience; files: File[]; me: string; story?: boolean; extras?: Extras; tagged?: Tagged[]; check?: boolean }): Promise<PostResult> {
  const { data: id, error } = a.story
    ? await supabase.rpc('create_story', { p_circle: a.circle, p_text: a.body, p_audience: a.audience })
    : await supabase.rpc('create_feed_post', { p_circle: a.circle, p_body: a.body, p_audience: a.audience })
  if (error) throw error
  const uploaded: string[] = []
  try {
    const media: FeedMedia[] = []
    for (const [n, f] of a.files.entries()) {
      const video = f.type.startsWith('video/')
      const blob = video ? f : await imageCompression(f, { maxSizeMB: 0.5, maxWidthOrHeight: 1600, fileType: 'image/jpeg', useWebWorker: false }) // re-drawn: location data in the photo is dropped
      const ext = video ? (f.type === 'video/webm' ? 'webm' : 'mp4') : 'jpg'
      const path = `${a.me}/${id}/${n}.${ext}`
      const up = await supabase.storage.from('feed-media').upload(path, blob, { contentType: video ? f.type : 'image/jpeg' })
      if (up.error) throw up.error
      uploaded.push(path)
      media.push({ path, kind: video ? 'video' : 'photo' })
    }
    if (media.length) {
      const { error: e2 } = await supabase.rpc('attach_feed_media', { p_id: id, p_media: media })
      if (e2) throw e2
    }
    // must land before the check below, so the checker reads it too
    if (hasExtras(a.extras ?? {}, a.tagged ?? [])) {
      const { error: e3 } = await supabase.rpc('set_post_extras', { p_id: id, p_extras: a.extras ?? {}, p_mentions: (a.tagged ?? []).map((t) => t.id) })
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
  return { id, ...(await scan(id)) }
}

/** ask the checker about a pending post (also used to retry "still checking") */
export async function scan(id: string): Promise<{ status: PostResult['status']; reason: string }> {
  const { data, error } = await supabase.functions.invoke('feed-scan', { body: { post_id: id } })
  if (error || !data) return { status: 'pending', reason: '' }
  return { status: data.status === 'published' || data.status === 'rejected' ? data.status : 'pending', reason: data.reason ?? '' }
}
