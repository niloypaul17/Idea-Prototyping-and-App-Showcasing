// Posts and stories are sent from here, after their window has closed: one after the other, while people go on using the
// app. PostingBar.tsx shows how far each one is, and open lists get the new post through useMyPosts.
// The files leave from this phone, so the app has to stay open until they are up. What is cut off is tidied up or
// finished the next time the app opens (recover).
import { useEffect, useSyncExternalStore, type Dispatch, type SetStateAction } from 'react'
import { flushSync } from 'react-dom'
import { Lost, createPost, dropPost, loadOne, newWay, scan, type FeedRow, type PostResult, type Way } from './feed'
import { didSomething } from './push'
import { errorText } from './supabase'

/** `files` may be a function: work such as drawing a photo layout then happens in the background too */
type Args = Omit<Parameters<typeof createPost>[0], 'files' | 'way' | 'onShare' | 'onCheck' | 'onId'> & { files: File[] | (() => Promise<File[]>) }
export type Job = { key: number; args: Args; state: 'waiting' | 'sending' | 'checking' | 'live' | 'rejected' | 'busy' | 'long' | 'failed'; share: number; reason: string; unchecked?: boolean; blur?: string; picture?: string; way: Way }

let jobs: Job[] = []
let last = 0
let running = false
const seers = new Set<() => void>()
const lists = new Set<(id: string, story: boolean) => void>()
const set = (next: Job[]) => {
  jobs = next
  seers.forEach((f) => f())
}
const change = (key: number, p: Partial<Job>) => set(jobs.map((j) => (j.key === key ? { ...j, ...p } : j)))

export function postLater(args: Args) {
  set([...jobs, { key: ++last, args, state: 'waiting', share: 0, reason: '', way: newWay() }])
  void run()
}
export function tryAgain(key: number) {
  change(key, { state: 'waiting', share: 0 })
  void run()
}
export function closeJob(key: number) {
  const j = jobs.find((x) => x.key === key)
  if (j?.picture) URL.revokeObjectURL(j.picture)
  if (j?.state === 'failed' && j.way.id) void dropPost(j.way.id, j.args.me).then((over) => over && remember(j.args.me, j.way.id)) // thrown away: the parts that were up go too
  set(jobs.filter((x) => x.key !== key))
}
export const useJobs = () => useSyncExternalStore((f) => (seers.add(f), () => void seers.delete(f)), () => jobs)

// ---- what was not finished when the app was closed: by person, post id and the step it was in
const KEY = 'hm-unfinished:'
const unfinished = (me: string): Record<string, 'files' | 'check'> => {
  try {
    return JSON.parse(localStorage.getItem(KEY + me) ?? '{}')
  } catch {
    return {}
  }
}
export function remember(me: string, id: string, step?: 'files' | 'check') {
  const { [id]: _, ...rest } = unfinished(me)
  try {
    localStorage.setItem(KEY + me, JSON.stringify(step ? { ...rest, [id]: step } : rest))
  } catch {
    // no storage: an unfinished post stays in the person's own feed, where they can remove it
  }
}
/** Finish or remove what an earlier visit left. What another window of the app is sending right now is left alone. */
export async function recover(me: string) {
  // the lock is only for reading the list: a new post must not wait for this
  const left = await navigator.locks?.request('hm-posting', { ifAvailable: true }, (lock) => (lock ? Object.entries(unfinished(me)) : []))
  for (const [id, step] of left ?? []) {
    if (jobs.some((j) => j.way.id === id)) continue // still on the screen: "Try again" goes on with what is up
    const over = step === 'check' ? (await scan(id), true) : await dropPost(id, me)
    if (over) remember(me, id)
  }
}

async function run() {
  if (running) return
  running = true
  const all: Promise<void>[] = []
  const work = async () => {
    for (let j; (j = jobs.find((x) => x.state === 'waiting')); ) {
      const job = j
      // the next one may start while the AI still looks at this one
      await new Promise<void>((sent) => all.push(send(job, sent).then(sent)))
    }
    running = false
    await Promise.all(all)
  }
  const me = jobs[0]?.args.me
  await (navigator.locks ? navigator.locks.request('hm-posting', { mode: 'shared' }, work) : work())
  if (me) void recover(me)
}

async function send({ key, args, way }: Job, sent: () => void) {
  const { me, story = false } = args
  const news = (id: string) => lists.forEach((f) => f(id, story))
  for (let tries = 1; ; tries++) {
    let away = false // phones stop an upload when the app goes to the background
    const look = () => void (away ||= document.hidden || !navigator.onLine)
    document.addEventListener('visibilitychange', look)
    window.addEventListener('offline', look)
    try {
      change(key, { state: 'sending', share: 0 })
      const files = typeof args.files === 'function' ? await args.files() : args.files
      const first = files.find((f) => f.type.startsWith('image/'))
      if (first && !jobs.find((j) => j.key === key)?.picture) change(key, { picture: URL.createObjectURL(first) })
      let id = ''
      const r = await createPost({
        ...args,
        files,
        way,
        onId: (x) => remember(me, (id = x), 'files'),
        onShare: (share) => change(key, { share }),
        onCheck: () => {
          remember(me, id, 'check')
          change(key, { state: 'checking', share: 1 })
          news(id)
          sent()
        },
      })
      const tell = ({ status, reason, checked, queued, blur }: Omit<PostResult, 'id'>) => {
        change(key, { state: status === 'published' ? 'live' : status === 'rejected' ? 'rejected' : queued ? 'long' : 'busy', reason, unchecked: checked === false, blur })
        news(r.id)
      }
      tell(r)
      didSomething()
      if (r.status === 'pending' && !r.queued) {
        await backAgain() // the AI was busy, or the phone cut the line in the background: once more
        tell(await scan(r.id))
      }
      return remember(me, r.id)
    } catch (e) {
      look()
      if ((away || e instanceof Lost) && tries < 5) {
        await new Promise((ok) => setTimeout(ok, away ? 0 : 2000 * tries))
        await backAgain()
      }
      else return change(key, { state: 'failed', reason: errorText(e) })
    } finally {
      document.removeEventListener('visibilitychange', look)
      window.removeEventListener('offline', look)
    }
  }
}
const backAgain = () =>
  new Promise<void>((ok) => {
    const timer = setInterval(() => !document.hidden && navigator.onLine && (clearInterval(timer), ok()), 1000)
  })

/** Called with every post or story of mine that is up, and again when its check is over. */
export function useMyPosts(fn: (id: string, story: boolean) => void) {
  useEffect(() => {
    lists.add(fn)
    return () => void lists.delete(fn)
  }, [fn])
}

/** Puts my new post on top of an open list (or updates it there) without moving what is being read. */
export async function addMyPost(id: string, setRows: Dispatch<SetStateAction<FeedRow[] | null>>, fits: (r: FeedRow) => boolean) {
  const row = await loadOne(id).catch(() => null)
  if (!row) return
  const before = document.documentElement.scrollHeight
  flushSync(() => setRows((l) => l && (l.some((r) => r.id === id) ? l.map((r) => (r.id === id ? row : r)) : fits(row) ? [row, ...l] : l)))
  // Safari does not keep the place by itself
  if (window.scrollY > 400 && !CSS.supports('overflow-anchor', 'auto')) window.scrollBy(0, document.documentElement.scrollHeight - before)
}
