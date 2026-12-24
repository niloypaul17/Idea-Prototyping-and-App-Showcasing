// What shows under a post's words (or under a story): place, tagged people and the event card.
import { useState } from 'react'
import { Link } from 'react-router'
import { CalendarDays, Gamepad2, MapPin, CalendarHeart, Play, Users } from 'lucide-react'
import { supabase, errorText } from '../../lib/supabase'
import { textParts, type Extras, type Social } from '../../lib/extras'
import { locale, t } from '../../lib/i18n'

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
  const Icon = ev?.kind === 'tour' ? CalendarHeart : ev?.kind === 'game' ? Gamepad2 : CalendarDays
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
            <p className="truncate text-[15px] font-semibold text-ink-950">{ev.title}</p>
            <p className="truncate text-xs text-ink-700">
              {ev.kind === 'game' ? t('Game') : ev.at ? when(ev.at) : t('Tour')}
              {ev.place ? ` · ${ev.place}` : ''}
              {ev.kind === 'date' && s?.going ? t(' · {going} going', { going: s.going }) : ''}
            </p>
          </div>
          {ev.kind === 'game' && ev.ref && <Link to={/^[0-9a-f-]{36}$/.test(ev.ref) ? `/games/g/${ev.ref}` : `/games/${ev.ref}`} className={action}><Play size={16} aria-hidden /> {t('Play')}</Link>}
          {ev.kind === 'tour' && s?.tour === 'member' && <Link to={`/events/${ev.ref}`} className={action}>{t('Open')}</Link>}
          {ev.kind === 'tour' && s?.tour === 'asked' && <span className="text-xs font-medium text-ink-700">{t('Request sent')}</span>}
          {ev.kind === 'tour' && s?.tour === 'none' && <button type="button" className={action} onClick={() => void run('request_tour_join', () => ({ ...s, tour: 'asked' }))}>{t('Ask to join')}</button>}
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
