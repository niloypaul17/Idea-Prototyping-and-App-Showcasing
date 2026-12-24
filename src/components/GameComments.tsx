// A game's rating and comments, under its description. Anyone signed in can read the comments; you can rate
// and comment on other people's live games. Plain text only. The author, the game's owner and admins can
// delete a comment (database rules: supabase/migrations/20261227090000_game_comments.sql). The colours come
// from the creator's page theme (currentColor), so this sits well on any of them.
import { useCallback, useEffect, useState } from 'react'
import { Star, Trash2 } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { timeAgo } from '../lib/format'
import { t } from '../lib/i18n'
import { ReportButton } from './ReportSheet'
import { Spinner } from './ui'

type Comment = { id: string; user_id: string; body: string; created_at: string }

export function GameComments({ gameId, live, isOwner, me, mineStars, onRate, ratingLine }: {
  gameId: string
  live: boolean
  isOwner: boolean
  me: string
  mineStars: number | null
  onRate: (n: number) => void
  ratingLine: string
}) {
  const [list, setList] = useState<Comment[] | null>(null)
  const [names, setNames] = useState<Record<string, string>>({})
  const [stars, setStars] = useState<Record<string, number>>({})
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [hover, setHover] = useState(0)

  const load = useCallback(async () => {
    const { data } = await supabase.from('hub_comments').select('id, user_id, body, created_at').eq('game_id', gameId).order('created_at', { ascending: false }).limit(50)
    const rows = (data as Comment[] | null) ?? []
    setList(rows)
    const ids = [...new Set(rows.map((c) => c.user_id))]
    if (ids.length) {
      const [{ data: people }, { data: given }] = await Promise.all([
        supabase.from('profiles').select('id, full_name').in('id', ids),
        supabase.rpc('game_comment_stars', { p_id: gameId }),
      ])
      setNames(Object.fromEntries(((people as { id: string; full_name: string }[] | null) ?? []).map((p) => [p.id, p.full_name])))
      setStars(Object.fromEntries(((given as { user_id: string; stars: number }[] | null) ?? []).map((s) => [s.user_id, s.stars])))
    }
  }, [gameId])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  async function send() {
    const body = text.trim()
    if (!body || busy) return
    setBusy(true)
    setError('')
    const { error: e } = await supabase.rpc('comment_game', { p_id: gameId, p_body: body })
    setBusy(false)
    if (e) return setError(errorText(e))
    setText('')
    void load()
  }
  async function remove(id: string) {
    if (!window.confirm(t('Delete this comment?'))) return
    const { error: e } = await supabase.rpc('delete_comment', { p_id: id })
    if (e) setError(errorText(e))
    else void load()
  }

  const shownStars = hover || mineStars || 0
  return (
    <section aria-labelledby="game-comments" className="space-y-3 border-t border-current/15 pt-4">
      <h2 id="game-comments" className="text-lg font-semibold">{t('Rating and comments')}</h2>
      {ratingLine && <p className="text-sm opacity-80">{ratingLine}</p>}

      {live && !isOwner && (
        <div>
          <p className="mb-1 text-sm font-medium">{mineStars ? t('Your rating') : t('Rate this game')}</p>
          <div className="flex gap-1" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" aria-label={`${n} ${n === 1 ? 'star' : 'stars'}`} aria-pressed={mineStars === n} className="grid size-11 place-items-center" onMouseEnter={() => setHover(n)} onClick={() => onRate(n)}>
                <Star size={28} strokeWidth={1.6} fill={n <= shownStars ? 'currentColor' : 'none'} />
              </button>
            ))}
          </div>
        </div>
      )}
      {isOwner && live && <p className="text-sm opacity-80">{t('You can’t rate your own game, but you can answer comments below.')}</p>}

      {live ? (
        <div className="space-y-2">
          <label htmlFor="game-comment" className="sr-only">{t('Write a comment')}</label>
          <textarea
            id="game-comment"
            value={text}
            maxLength={500}
            rows={3}
            onChange={(e) => setText(e.target.value)}
            placeholder={t('Say what you liked, or what could be better')}
            className="w-full rounded-[10px] border border-current/25 bg-transparent p-3 text-[15px] placeholder:opacity-60"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs opacity-70">{text.length} {t('/ 500 · no links')}</span>
            <button type="button" disabled={busy || !text.trim()} onClick={() => void send()} className="inline-flex h-11 items-center rounded-[10px] border border-current px-5 text-[15px] font-semibold disabled:opacity-40">
              {busy ? t('Posting…') : t('Post comment')}
            </button>
          </div>
        </div>
      ) : (
        <p className="text-sm opacity-80">{t('Comments open when the game is live.')}</p>
      )}
      {error && <p role="alert" className="text-sm font-medium">{error}</p>}

      {list === null ? !error && <Spinner rows={2} /> : list.length === 0 ? (
        <p className="text-sm opacity-80">{t('No comments yet. Be the first.')}</p>
      ) : (
        <ul className="space-y-3">
          {list.map((c) => (
            <li key={c.id} className="rounded-[10px] p-3" style={{ background: 'rgba(127,127,127,0.12)' }}>
              <div className="flex items-center gap-2 text-sm">
                <span className="font-semibold">{names[c.user_id] ?? t('Member')}</span>
                {stars[c.user_id] ? (
                  <span className="inline-flex items-center gap-0.5" aria-label={t('{v1} out of 5 stars', { v1: stars[c.user_id] })}>
                    <Star size={13} fill="currentColor" aria-hidden /> {stars[c.user_id]}
                  </span>
                ) : null}
                <span className="ml-auto text-xs opacity-70">{timeAgo(c.created_at)}</span>
                {(c.user_id === me || isOwner) && (
                  <button type="button" aria-label={t('Delete this comment')} className="grid size-11 place-items-center" onClick={() => void remove(c.id)}>
                    <Trash2 size={15} aria-hidden />
                  </button>
                )}
              </div>
              <p className="mt-1 whitespace-pre-line break-words text-base leading-6">{c.body}</p>
              <ReportButton kind="hub_comment" target={c.id} targetUser={c.user_id} targetName={names[c.user_id]} look="line" className="opacity-80" />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
