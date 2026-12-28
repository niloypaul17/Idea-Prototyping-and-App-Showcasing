// Admin panel > Storage: how much of the free room for files is used, by what, and the posts that take most of it.
// The app never deletes anything by itself to make room; here an admin can.
import { useCallback, useEffect, useState } from 'react'
import { supabase, errorText } from '../lib/supabase'
import { timeAgo } from '../lib/format'
import { num, t } from '../lib/i18n'
import { Button, Card, Notice, Spinner } from './ui'

interface Room {
  used: number
  wall: number
  buckets: { id: string; bytes: number | null; files: number }[]
  posts: { id: string; author: string; body: string; story: boolean; created_at: string; bytes: number | null }[]
}
const NAMES: Record<string, string> = {
  'feed-media': 'Posts and stories', 'tour-files': 'Event chats and files', 'chat-photos': 'Photos in private chats', avatars: 'Profile photos', cvs: 'CVs',
  'listing-photos': 'Photos of rooms and jobs', 'game-files': 'Games', 'game-media': 'Pictures of games', 'relay-photos': 'Relay photos',
}
const mb = (n: number | null) => t('{n} MB', { n: num(Math.round((n ?? 0) / 104857.6) / 10) })

export function AdminStorage() {
  const [room, setRoom] = useState<Room | null>(null)
  const [error, setError] = useState('')
  const [sure, setSure] = useState('')
  const [busy, setBusy] = useState('')
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_storage')
    if (error) setError(errorText(error))
    else setRoom(data as Room)
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  async function remove(id: string) {
    setBusy(id)
    const { error } = await supabase.rpc('delete_feed_post', { p_id: id })
    setBusy('')
    setSure('')
    if (error) return setError(errorText(error))
    setRoom((r) => r && { ...r, posts: r.posts.filter((p) => p.id !== id) })
  }

  if (!room) return error ? <Notice>{error}</Notice> : <Spinner />
  const share = Math.min(100, Math.round((room.used * 100) / room.wall))
  return (
    <div className="space-y-4">
      {error && <Notice>{error}</Notice>}
      <Card className="p-4">
        <h2 className="text-[15px] font-medium text-ink-950">{t('{used} of {all} used', { used: mb(room.used), all: mb(room.wall) })}</h2>
        <div role="progressbar" aria-label={t('Storage used')} aria-valuenow={share} aria-valuemin={0} aria-valuemax={100} className="mt-3 h-2 overflow-hidden rounded bg-ink-100">
          <div className={`h-full ${share >= 85 ? 'bg-red-600' : 'bg-accent'}`} style={{ width: `${share}%` }} />
        </div>
        <p className="mt-3 text-sm leading-5 text-ink-700">{t('The last 100 MB stay free. When they are reached, nobody can add files until something is deleted.')}</p>
        <dl className="mt-3 divide-y divide-ink-100 text-sm">
          {room.buckets.map((b) => (
            <div key={b.id} className="flex justify-between gap-3 py-2">
              <dt className="text-ink-950">{t(NAMES[b.id] ?? b.id)}</dt>
              <dd className="text-ink-700">{mb(b.bytes)}, {t('{n} files', { n: num(b.files) })}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <section>
        <h2 className="mb-2 px-1 text-sm font-medium text-ink-700">{t('Posts that take the most room')}</h2>
        <div className="space-y-2">
          {room.posts.map((p) => (
            <Card key={p.id} className="flex items-center gap-3 p-3.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink-950">{p.author}{p.body && `: ${p.body}`}</p>
                <p className="text-sm text-ink-700">{mb(p.bytes)}, {p.story && `${t('Story')}, `}{timeAgo(p.created_at)}</p>
              </div>
              <Button kind={sure === p.id ? 'danger' : 'secondary'} busy={busy === p.id} onClick={() => (sure === p.id ? void remove(p.id) : setSure(p.id))}>{sure === p.id ? t('Delete for good') : t('Delete')}</Button>
            </Card>
          ))}
        </div>
        <p className="mt-2 px-1 text-sm text-ink-700">{t('The files of a deleted post are cleared during the next night.')}</p>
      </section>
    </div>
  )
}
