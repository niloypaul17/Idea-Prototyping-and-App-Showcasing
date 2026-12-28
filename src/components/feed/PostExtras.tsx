// What shows under a post's words (or under a story): place, tagged people and the card of an event, game, request, job or room.
// The card's title, state and button come from the real row in the database, not from the post.
import { useState } from 'react'
import { Link } from 'react-router'
import { BookOpenText, BriefcaseBusiness, CalendarDays, Gamepad2, HeartHandshake, House, MapPin, CalendarHeart, Play, Users } from 'lucide-react'
import { supabase, errorText } from '../../lib/supabase'
import { textParts, type Extras, type Social } from '../../lib/extras'
import { EVENT_TYPES } from '../../lib/events'
import { didSomething } from '../../lib/push'
import { locale, moneyLocale, t } from '../../lib/i18n'

/** Words with https links and #hashtags made tappable. */
export function Linked({ text }: { text: string }) {
  return (
    <>
      {textParts(text).map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noopener noreferrer nofollow ugc" className="break-all text-accent-strong underline">{p}</a>
        ) : /^#.{2}/.test(p) ? (
          <Link key={i} to={`/tag/${encodeURIComponent(p.slice(1).toLowerCase())}`} className="font-medium text-accent-strong">{p}</Link>
        ) : (
          p
        ),
      )}
    </>
  )
}

const when = (at: string) => new Date(at).toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', ...(at.length > 10 ? { hour: 'numeric', minute: '2-digit' } : {}) })

export function PostExtras({ post, extras, social, me }: { post: string; extras?: Extras; social?: Social; me: string }) {
  const [s, setS] = useState(social)
  const [error, setError] = useState('')
  const ev = extras?.event
  const names = s && (s.mentions.length > 1 || s.mentions.some((m) => m.id === me)) // the header already names one person
  if (!extras?.location && !ev && !names) return null

  async function run(fn: string, after: (data: unknown) => Social) {
    setError('')
    const { data, error: e } = await supabase.rpc(fn, { p_post: post })
    if (e) return setError(errorText(e))
    setS(after(data))
  }
  /** Join, or ask to join: the database decides which, and says so */
  async function join() {
    setError('')
    const { data, error: e } = await supabase.rpc('join_event', { p_post: post })
    if (e) return setError(errorText(e))
    didSomething()
    setS((x) => x && { ...x, card: { ...x.card, state: (data as { state: string }).state === 'joined' ? 'member' : 'asked' } })
  }
  async function takeBack() {
    setError('')
    const { error: e } = await supabase.rpc('withdraw_join', { p_tour: ev?.ref })
    if (e) return setError(errorText(e))
    setS((x) => x && { ...x, card: { ...x.card, state: 'ask' } })
  }
  const card = s?.card
  const Icon = ev ? { tour: CalendarHeart, game: Gamepad2, date: CalendarDays, help: HeartHandshake, job: BriefcaseBusiness, to_let: House, tuition: BookOpenText }[ev.kind] : CalendarDays
  const kindName = ev && { tour: EVENT_TYPES.find((x) => x.id === card?.type)?.label ?? 'Event', game: 'Game', date: '', help: card?.type === 'offer' ? 'Offers help' : 'Needs help', job: 'Job', to_let: 'To-let', tuition: card?.type === 'teach' ? 'I can teach' : 'Tutor wanted' }[ev.kind]
  const at = card?.at ?? ev?.at
  const under = ev && [
    kindName && t(kindName), at && ev.kind !== 'game' && when(at), card?.place ?? (ev.kind === 'date' ? ev.place : ''), card?.pay, card?.rent && `৳${card.rent.toLocaleString(moneyLocale())} / ${t('month')}`,
    card?.by && t('by {name}', { name: card.by }), ev.kind === 'date' && s?.going ? t('{going} going', { going: s.going }) : '',
  ].filter(Boolean).join(' · ')
  // where the button of a request, a job or a room leads, and what it says
  const go = ev && card && (card.state === 'open' || card.state === 'mine') ? { help: ['/post/', card.type === 'offer' ? 'I need this' : 'I can help'], job: ['/opportunities/', 'Apply'], to_let: ['/to-let/', 'See the room'], tuition: ['/opportunities/', 'Contact'] }[ev.kind as string] : undefined
  const action = 'btn-glass h-11 shrink-0 gap-1.5 px-3 text-sm'
  return (
    <div className="mt-2 space-y-2">
      {extras?.location && <p className="flex items-center gap-1.5 text-sm text-ink-700"><MapPin size={14} aria-hidden /> {extras.location}</p>}
      {names && (
        <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-ink-700">
          <Users size={14} aria-hidden /> {t('with')}
          {s.mentions.map((m, i) => <Link key={m.id} to={`/u/${m.id}`} className="font-medium text-ink-950">{m.name}{i < s.mentions.length - 1 ? ',' : ''}</Link>)}
          {s.mentions.some((m) => m.id === me) && <button type="button" className="min-h-11 underline" onClick={() => void run('remove_my_tag', () => ({ ...s, mentions: s.mentions.filter((m) => m.id !== me) }))}>{t('Remove my tag')}</button>}
        </p>
      )}
      {ev && (
        <div className="flex items-center gap-3 rounded-[14px] border border-ink-300 bg-surface/70 p-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-accent-tint text-accent-strong"><Icon size={20} aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-[15px] leading-5 font-semibold text-ink-950">{card?.title ?? ev.title}</p>
            <p className="text-[13px] leading-5 text-ink-700">{under}</p>
            {card?.state === 'members' && <p className="text-[13px] leading-5 text-ink-700">{t('Only members of {name} can open it.', { name: card.community ?? '' })}</p>}
            {card?.state === 'asked' && <button type="button" className="-mb-2 min-h-11 text-[13px] text-ink-700 underline" onClick={() => void takeBack()}>{t('Take my request back')}</button>}
          </div>
          {card?.state === 'closed' && <span className="shrink-0 text-sm font-medium text-ink-700">{t('Closed')}</span>}
          {ev.kind === 'game' && ev.ref && card?.state !== 'closed' && <Link to={/^[0-9a-f-]{36}$/.test(ev.ref) ? `/games/g/${ev.ref}` : `/games/${ev.ref}`} className={action}><Play size={16} aria-hidden /> {t('Play')}</Link>}
          {go && <Link to={`${go[0]}${ev.ref}`} className={action}>{card?.state === 'mine' ? t('Open') : t(go[1])}</Link>}
          {ev.kind === 'tour' && card?.state === 'member' && <Link to={`/events/${ev.ref}`} className={action}>{t('Open')}</Link>}
          {ev.kind === 'tour' && card?.state === 'asked' && <span className="shrink-0 text-right text-[13px] leading-4 font-medium text-ink-700">{t('Waiting for approval')}</span>}
          {ev.kind === 'tour' && (card?.state === 'join' || card?.state === 'ask') && <button type="button" className={action} onClick={() => void join()}>{card.state === 'join' ? t('Join') : t('Ask to join')}</button>}
          {ev.kind === 'date' && s && (
            <button type="button" aria-pressed={s.im_going} className={`${action} ${s.im_going ? 'text-accent-strong' : ''}`} onClick={() => void run('toggle_going', (on) => ({ ...s, im_going: Boolean(on), going: s.going + (on ? 1 : -1) }))}>
              {s.im_going ? t('Going') : t('I\'m going')}
            </button>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-urgent">{error}</p>}
    </div>
  )
}
