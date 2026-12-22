// History: one timeline of everything I did in Haatmilao (asks, helps, offers, relay hops I
// carried, applications I sent). Pure function, so it is unit-tested (tests/history.test.ts).
// No imports on purpose: Node runs the tests on this file directly.

import { num, t } from './i18n.ts'

export type HistoryPost = {
  id: string
  title: string
  type: 'ask' | 'offer'
  status: 'open' | 'matched' | 'done' | 'cancelled'
  author_id: string
  requester_id: string | null
  helper_id: string | null
  created_at: string
  matched_at: string | null
  done_at: string | null
}
export type HistoryHop = {
  id: string
  post_id: string
  hop_no: number
  status: 'asked' | 'accepted' | 'carrying' | 'delivered'
  drop_label: string
  pickup_at: string
  delivered_at: string | null
  credits: number
}
export type HistoryApp = {
  id: string
  listing_id: string
  status: 'sent' | 'seen' | 'shortlisted' | 'declined'
  created_at: string
  listing: { title: string; kind: 'job' | 'internship' | 'to_let' } | null
}

export type HistoryKind = 'asked' | 'helped' | 'offered' | 'carried' | 'applied'
export type HistoryItem = {
  key: string
  kind: HistoryKind
  title: string
  status: string
  at: string // ISO time used for sorting and display
  to: string // where tapping it goes
}

const POST_STATUS = { open: 'Still open', matched: 'In progress', done: 'Done', cancelled: 'Cancelled' }
const HOP_STATUS = {
  asked: 'Asked to carry',
  accepted: 'Accepted',
  carrying: 'Carrying',
  delivered: 'Delivered',
}
const APP_STATUS = {
  sent: 'Sent',
  seen: 'Seen',
  shortlisted: 'Shortlisted',
  declined: 'Not this time',
}

// my role in a request: I helped (also when someone took my offer), I asked, or I offered
function roleIn(me: string, p: HistoryPost): HistoryKind | null {
  if (p.helper_id === me) return 'helped'
  if (p.requester_id === me || (p.author_id === me && p.type === 'ask')) return 'asked'
  if (p.author_id === me) return 'offered'
  return null
}

export function buildHistory(
  me: string,
  data: { posts: HistoryPost[]; hops: HistoryHop[]; apps: HistoryApp[] },
): HistoryItem[] {
  const items: HistoryItem[] = []
  for (const p of data.posts) {
    const kind = roleIn(me, p)
    if (!kind) continue
    items.push({
      key: `post-${p.id}`,
      kind,
      title: p.title,
      status: t(POST_STATUS[p.status]),
      at: p.done_at ?? p.matched_at ?? p.created_at,
      to: `/post/${p.id}`,
    })
  }
  for (const h of data.hops) {
    items.push({
      key: `hop-${h.id}`,
      kind: 'carried',
      title: t('Relay leg {n} to {place}', { n: h.hop_no, place: h.drop_label }),
      status: `${t(HOP_STATUS[h.status])} · ${num(h.credits)} ${t('Shabash points')}`,
      at: h.delivered_at ?? h.pickup_at,
      to: `/post/${h.post_id}`,
    })
  }
  for (const a of data.apps) {
    items.push({
      key: `app-${a.id}`,
      kind: 'applied',
      title: a.listing?.title ?? t('A listing that was removed'),
      status: t(APP_STATUS[a.status]),
      at: a.created_at,
      to: `/opportunities/${a.listing_id}`,
    })
  }
  return items.sort((x, y) => y.at.localeCompare(x.at))
}
