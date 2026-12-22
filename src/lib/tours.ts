// Tours: the small maths behind the Tour screen (tested in tests/tours.test.ts).
// Costs are notes only ("who paid what"): nobody pays anyone through Haatmilao.

import { locale, t as t_ } from './i18n.ts'

export type Cost = { paid_by: string; amount: number } // amount in taka

export type Settlement = {
  total: number // taka spent in all
  share: number // each member's fair share (taka, rounded for display)
  balances: Record<string, number> // + = should get money back, - = owes
  transfers: { from: string; to: string; amount: number }[] // "who pays whom" to even it out
}

/**
 * Split all costs evenly between the members and say who pays whom.
 * Works in whole poisha (1/100 taka) so nothing is lost to rounding: when the total does not
 * divide evenly, the first members in the list pay one poisha more. Someone who paid but has left
 * the tour still gets their money back (they just have no share).
 */
export function settleUp(members: string[], costs: Cost[]): Settlement {
  const paid = new Map<string, number>() // poisha
  for (const c of costs)
    paid.set(c.paid_by, (paid.get(c.paid_by) ?? 0) + Math.round(c.amount * 100))
  const total = [...paid.values()].reduce((s, v) => s + v, 0)

  const n = members.length
  const base = n ? Math.floor(total / n) : 0
  const extra = n ? total - base * n : 0
  const bal = new Map<string, number>()
  members.forEach((m, i) => bal.set(m, (paid.get(m) ?? 0) - base - (i < extra ? 1 : 0)))
  for (const [who, p] of paid) if (!bal.has(who)) bal.set(who, p)

  // greedy: the one who owes most pays the one owed most, until everyone is even
  const owe = [...bal].filter(([, v]) => v < 0).map(([k, v]) => ({ k, v: -v }))
  const get = [...bal].filter(([, v]) => v > 0).map(([k, v]) => ({ k, v }))
  owe.sort((a, b) => b.v - a.v)
  get.sort((a, b) => b.v - a.v)
  const transfers: Settlement['transfers'] = []
  let i = 0
  let j = 0
  while (i < owe.length && j < get.length) {
    const x = Math.min(owe[i].v, get[j].v)
    transfers.push({ from: owe[i].k, to: get[j].k, amount: x / 100 })
    owe[i].v -= x
    get[j].v -= x
    if (owe[i].v === 0) i++
    if (get[j].v === 0) j++
  }

  return {
    total: total / 100,
    share: n ? Math.round(total / n) / 100 : 0,
    balances: Object.fromEntries([...bal].map(([k, v]) => [k, v / 100])),
    transfers,
  }
}

/** Where a tour is in time, from its dates and today's date (all 'YYYY-MM-DD', Dhaka). */
export function tourPhase(start: string | null, end: string | null, today: string): 'open' | 'upcoming' | 'on' | 'ended' {
  if (!start || !end) return 'open' // no date chosen
  if (today < start) return 'upcoming'
  if (today <= end) return 'on'
  return 'ended'
}

/** The link friends open to join a tour. */
/** The invite link. With a secret the new member can read the old chat at once (src/lib/inviteKey.ts). */
export const inviteLink = (origin: string, code: string, secret = '') =>
  `${origin}/events/join/${code}${secret ? `#k=${secret}` : ''}`

/** Today's date in Dhaka as 'YYYY-MM-DD' (the dates the database compares against). */
export const dhakaToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date())

/** '2026-12-12' -> 'Sat 12 Dec' */
export const dayLabel = (d: string) =>
  new Intl.DateTimeFormat(locale(), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${d}T00:00:00Z`))

/** One day, or 'first – last'. */
export const datesLabel = (t: { start_date: string | null; end_date: string | null }) =>
  !t.start_date || !t.end_date
    ? t_('No date yet')
    : t.start_date === t.end_date
    ? dayLabel(t.start_date)
    : `${dayLabel(t.start_date)} – ${dayLabel(t.end_date)}`
