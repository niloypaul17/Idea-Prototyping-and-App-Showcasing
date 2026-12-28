// Comments under a feed post: plain text (no links), 10 seconds apart. New ones from other people arrive live.
import { useCallback, useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { supabase, errorText } from '../../lib/supabase'
import { timeAgo } from '../../lib/format'
import { Avatar } from '../ui'
import { ReportButton } from '../ReportSheet'
import { t } from '../../lib/i18n'

type Comment = { id: string; author_id: string; body: string; created_at: string; author: { full_name: string; avatar: string | null } | null }

export function Comments({ postId, postAuthor, me, onCount }: { postId: string; postAuthor: string; me: string; onCount: (n: number) => void }) {
  const [list, setList] = useState<Comment[] | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const { data, error: e } = await supabase
      .from('feed_comments')
      .select('id, author_id, body, created_at, author:profiles!author_id(full_name, avatar)')
      .eq('post_id', postId)
      .order('created_at')
      .limit(100)
    if (e) return (setError(errorText(e)), setList((l) => l ?? []))
    const rows = data as unknown as Comment[]
    setList(rows)
    onCount(rows.length)
  }, [postId, onCount])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
    const ch = supabase
      .channel(`feed-comments-${postId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'feed_comments', filter: `post_id=eq.${postId}` }, () => void load())
      .subscribe()
    return () => void supabase.removeChannel(ch)
  }, [postId, load])

  async function send() {
    const body = text.trim()
    if (!body || busy) return
    setBusy(true)
    setError('')
    const { error: e } = await supabase.rpc('comment_feed', { p_post: postId, p_body: body })
    setBusy(false)
    if (e) return setError(errorText(e))
    setText('')
    void load()
  }
  async function remove(id: string) {
    if (!window.confirm(t('Delete this comment?'))) return
    const { error: e } = await supabase.rpc('delete_feed_comment', { p_id: id })
    if (e) setError(errorText(e))
    else void load()
  }

  return (
    <div className="mt-3 space-y-3 border-t border-ink-300/50 pt-3">
      {list === null ? (
        <p className="text-sm text-ink-700">{t('Loading comments…')}</p>
      ) : list.length === 0 ? (
        <p className="text-sm text-ink-700">{t('No comments yet. Be the first.')}</p>
      ) : (
        <ul className="space-y-3">
          {list.map((c) => (
            <li key={c.id} className="flex gap-2.5">
              <Avatar name={c.author?.full_name ?? '?'} photo={c.author?.avatar} size={32} />
              <div className="min-w-0 flex-1">
                <div className="rounded-[14px] bg-ink-100/70 px-3 py-2">
                  <p className="text-sm font-semibold text-ink-950">{c.author?.full_name ?? t('Someone')}</p>
                  <p className="whitespace-pre-wrap break-words text-[15px] leading-5 text-ink-900">{c.body}</p>
                </div>
                <p className="mt-0.5 flex items-center gap-3 px-2 text-xs text-ink-700">
                  {timeAgo(c.created_at)}
                  {(c.author_id === me || postAuthor === me) && (
                    <button type="button" onClick={() => void remove(c.id)} aria-label={t('Delete this comment')} className="inline-flex min-h-11 items-center gap-1 hover:text-urgent">
                      <Trash2 size={13} aria-hidden /> {t('Delete')}
                    </button>
                  )}
                  {c.author_id !== me && <ReportButton kind="feed_comment" target={c.id} targetUser={c.author_id} targetName={c.author?.full_name} look="line" />}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <label className="sr-only" htmlFor={`c-${postId}`}>{t('Write a comment')}</label>
        <input
          id={`c-${postId}`}
          value={text}
          maxLength={500}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), void send())}
          placeholder={t('Write a comment')}
          className="h-11 min-w-0 flex-1 rounded-[12px] border border-ink-300 bg-surface px-3 text-[16px] text-ink-950 placeholder:text-ink-500"
        />
        <button type="button" onClick={() => void send()} disabled={busy || !text.trim()} className="btn-primary h-11 shrink-0 px-4 text-[15px] disabled:opacity-50">
          {t('Send')}
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-urgent">{error}</p>}
    </div>
  )
}
