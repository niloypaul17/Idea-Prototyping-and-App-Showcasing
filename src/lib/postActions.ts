// What people do with a post besides reacting: save it for themselves, share it, copy its link.
// Saved posts are rows of saved_posts that only their owner can read (migration 20270117090000).
import type { FeedRow } from './feed'
import { supabase } from './supabase'

export const SPEEDS = [0.15, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3]
export const postLink = (id: string) => `${location.origin}/feed/${id}`

const known = new Map<string, boolean>() // by person and post, so a menu that opens again knows it at once
export const savedNow = (me: string, id: string) => known.get(`${me}:${id}`)
export async function isSaved(me: string, id: string): Promise<boolean> {
  const { data, error } = await supabase.from('saved_posts').select('post_id').eq('post_id', id).maybeSingle()
  if (error) throw error
  known.set(`${me}:${id}`, Boolean(data))
  return Boolean(data)
}
export async function setSaved(me: string, id: string, on: boolean) {
  const { error } = on ? await supabase.from('saved_posts').insert({ post_id: id }) : await supabase.from('saved_posts').delete().eq('post_id', id)
  if (error && error.code !== '23505') throw error // 23505: it is saved already
  known.set(`${me}:${id}`, on)
}
export async function loadSaved(before?: string): Promise<{ saved_at: string; post: FeedRow }[]> {
  const { data, error } = await supabase.rpc('saved_page', { p_before: before ?? null })
  if (error) throw error
  return (data ?? []) as { saved_at: string; post: FeedRow }[]
}

/** The phone's share sheet, or the link copied; then its author hears of it. */
export async function sharePost(id: string): Promise<'shared' | 'copied' | null> {
  const sheet = Boolean(navigator.share)
  try {
    if (sheet) await navigator.share({ url: postLink(id) })
    else await navigator.clipboard.writeText(postLink(id))
  } catch {
    return null // closed the share sheet
  }
  void supabase.rpc('share_post', { p_post: id }).then() // without .then() supabase sends nothing
  return sheet ? 'shared' : 'copied'
}
