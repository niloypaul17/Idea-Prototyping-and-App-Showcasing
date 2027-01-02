// Every call of the Supabase client goes through here. Reads: the same one asked twice in the same moment goes out once,
// at most six are on their way, and a broken line or a busy server is tried again, three times, waiting longer each time.
// What writes is never repeated by itself. Sign-in, files and Edge Functions pass through untouched.

/** Database functions that only read (called with POST). tests/net.test.ts checks this against the migrations. */
export const READS = new Set(
  `admin_ai_flags admin_appeals admin_circles admin_dead_jobs admin_games_queue admin_inbox_counts admin_overview admin_relay_disputes
  admin_reports admin_storage admin_trust_info admin_user admin_users can_give_kudos circle_stats feed_page find_songs game_comment_stars
  game_leaderboard game_watch_list impact_stats kudos_board kudos_for my_admin_status my_chats my_credits my_game_rating my_game_summary
  my_handshakes my_relay_hops my_route_twins my_top_community my_trust_progress open_events people_requests posts_on_my_way profile_view
  proof_of_help quick_scan relation_to saved_page relay_next_handover spot_viewers storage_room stories_list story_answers_of story_streak
  story_viewers suggest_helpers tour_key_missing tour_preview tour_requests unread_chats`.split(/\s+/),
)
export function isRead(url: string, method = 'GET') {
  const path = new URL(url).pathname
  if (!path.startsWith('/rest/v1/')) return false
  return method === 'GET' || method === 'HEAD' || (method === 'POST' && READS.has(/^\/rest\/v1\/rpc\/(\w+)$/.exec(path)?.[1] ?? ''))
}

const BUSY = [429, 502, 503, 504, 520, 522]
/** two of the same count as one only this long: later the answer on its way may be older than what just changed */
const SAME_MS = 200

export function makeFetch(real: typeof fetch, { wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms)), limit = 20_000 } = {}): typeof fetch {
  const onTheWay = new Map<string, Promise<Response>>()
  const queue: (() => void)[] = []
  let free = 6

  async function once(input: string, init?: RequestInit) {
    if (free > 0) free--
    else await new Promise<void>((ok) => queue.push(ok))
    // the limit is for the first sign of an answer, a slow line may take longer to bring all of it
    const stop = new AbortController()
    const timer = setTimeout(() => stop.abort(new DOMException('The server did not answer', 'TimeoutError')), limit)
    try {
      return await real(input, { ...init, signal: stop.signal })
    } finally {
      clearTimeout(timer)
      const next = queue.shift()
      if (next) next()
      else free++
    }
  }
  async function patient(input: string, init?: RequestInit) {
    for (let n = 0; ; n++) {
      let told = 0
      try {
        const r = await once(input, init)
        if (n === 3 || !BUSY.includes(r.status)) return r
        told = Number(r.headers.get('retry-after')) || 0
      } catch (e) {
        if (n === 3 || (e as Error).name === 'TimeoutError') throw e
      }
      // a random part, so that many phones do not come back in the same second
      await wait(told ? Math.min(told, 10) * 1000 : 400 * 2 ** n * (1 + Math.random() * 0.5))
    }
  }

  return async (input, init) => {
    const url = input instanceof Request ? input.url : String(input)
    if (input instanceof Request || !isRead(url, init?.method)) {
      if (!url.includes('/rest/v1/')) return real(input, init)
      onTheWay.clear()
      try {
        return await real(input, init)
      } finally {
        onTheWay.clear() // what was asked while this was being written may be old
      }
    }
    const { signal, ...rest } = init ?? {}
    const key = JSON.stringify([url, rest.method, rest.body, [...new Headers(rest.headers)]])
    let answer = onTheWay.get(key)
    if (!answer) {
      answer = patient(url, rest)
      onTheWay.set(key, answer)
      const mine = answer
      const over = () => void (onTheWay.get(key) === mine && onTheWay.delete(key))
      setTimeout(over, SAME_MS)
      mine.then(over, over)
    }
    const copy = answer.then((r) => r.clone())
    if (!signal) return copy
    signal.throwIfAborted()
    return Promise.race([copy, new Promise<never>((_, no) => signal.addEventListener('abort', () => no(signal.reason), { once: true }))])
  }
}
