// Links to the private files of posts and stories. A link is signed for 12 hours and kept on this device until then: with
// the same address again the browser shows the file it already has, a new address means downloading it again. Signing out
// forgets them (useSession.tsx).
import { supabase } from './supabase'

const KEY = 'hm-media-links'
const HOURS = 12
type Link = [url: string, until: number]
const links = new Map<string, Link>(saved())
function saved(): [string, Link][] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]')
  } catch {
    return []
  }
}

let wanted = new Set<string>()
let asking: Promise<void> | undefined
async function ask() {
  await Promise.resolve() // every post drawn in this moment comes along: one request instead of one each
  const paths = [...wanted]
  wanted = new Set()
  asking = undefined
  const now = Date.now()
  const { data } = await supabase.storage.from('feed-media').createSignedUrls(paths, HOURS * 3600)
  for (const d of data ?? []) if (d.path && d.signedUrl) links.set(d.path, [d.signedUrl, now + (HOURS - 0.5) * 3600_000])
  for (const [p, l] of links) if (l[1] < now) links.delete(p)
  try {
    localStorage.setItem(KEY, JSON.stringify([...links].slice(-300)))
  } catch {
    // a full or closed storage: they are asked for again next time
  }
}

export async function signedUrls(paths: string[]): Promise<Record<string, string>> {
  const need = paths.filter((p) => (links.get(p)?.[1] ?? 0) < Date.now())
  if (need.length) {
    need.forEach((p) => wanted.add(p))
    await (asking ??= ask())
  }
  return Object.fromEntries(paths.flatMap((p) => (links.has(p) ? [[p, links.get(p)![0]]] : [])))
}

/** links that came with a shared post (pages/Shared.tsx) */
export function keepLinks(urls: Record<string, string>, hours: number) {
  for (const [p, url] of Object.entries(urls)) links.set(p, [url, Date.now() + (hours - 0.5) * 3600_000])
}

export function forgetLinks() {
  links.clear()
  localStorage.removeItem(KEY)
}
