import { useCallback, useEffect, useState } from 'react'
import { LockKeyhole, MapPinned } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { Button, Card, Notice } from './ui'
import type { Post } from '../types'
import { t } from '../lib/i18n'

type Person = { id: string; name: string }

// Address Vault, the asker's side: the exact spot stays hidden. The person who posted can share it
// with ONE matched person at a time (it hides itself after 6 hours) and hide it again at once.
// The database decides who may see it (post_locations policy, share_spot / hide_spot).
export function SpotShare({ post, me, onChanged }: { post: Post; me: string; onChanged: () => void }) {
  const [people, setPeople] = useState<Person[]>([])
  const [shared, setShared] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    // who could see it: the matched partner, or the carriers of a relay who said yes
    let ids: string[]
    if (post.category === 'relay') {
      const { data } = await supabase
        .from('relay_hops')
        .select('carrier_id, status')
        .eq('post_id', post.id)
      ids = (data ?? [])
        .filter((h) => h.status === 'accepted' || h.status === 'carrying')
        .map((h) => h.carrier_id as string)
    } else {
      ids = [post.helper_id, post.requester_id].filter((x): x is string => !!x && x !== me)
    }
    ids = [...new Set(ids)]
    const [{ data: names }, { data: views }] = await Promise.all([
      ids.length
        ? supabase.from('profiles').select('id, full_name').in('id', ids)
        : Promise.resolve({ data: [] as { id: string; full_name: string }[] }),
      supabase.rpc('spot_viewers', { p_post: post.id }),
    ])
    setPeople(
      ids.map((id) => ({
        id,
        name: ((names ?? []).find((n) => n.id === id)?.full_name || 'Your partner').split(' ')[0],
      })),
    )
    setShared(new Set((views ?? []).map((v: { viewer_id: string }) => v.viewer_id)))
  }, [post.id, post.category, post.helper_id, post.requester_id, me])

  useEffect(() => {
    void load()
  }, [load])

  async function toggle(p: Person) {
    setBusy(p.id)
    setError('')
    const on = shared.has(p.id)
    const { error: e } = on
      ? await supabase.rpc('hide_spot', { p_post: post.id, p_viewer: p.id })
      : await supabase.rpc('share_spot', { p_post: post.id, p_viewer: p.id })
    if (e) setError(errorText(e))
    setBusy('')
    await load()
    onChanged()
  }

  if (post.status !== 'matched' || people.length === 0) return null

  return (
    <Card className="p-4">
      <p className="flex items-center gap-2 text-sm font-medium text-ink-950">
        <LockKeyhole size={16} strokeWidth={1.75} /> {t('Your exact spot is hidden')}
      </p>
      <p className="mt-1 text-sm leading-5 text-ink-500">
        {post.meet_label
          ? t('They can see the area and your meeting point ({meet_label}). ', { meet_label: post.meet_label })
          : t('They can see the area only. ')}
        {t('Share the exact spot only when you feel comfortable. It hides itself after 6 hours.')}
      </p>
      <ul className="mt-3 space-y-2">
        {people.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-sm text-ink-950">
              <MapPinned size={16} strokeWidth={1.75} className="text-ink-500" /> {p.name}
            </span>
            <Button
              kind={shared.has(p.id) ? 'secondary' : 'primary'}
              busy={busy === p.id}
              onClick={() => void toggle(p)}
            >
              {shared.has(p.id) ? t('Hide again') : t('Share exact spot')}
            </Button>
          </li>
        ))}
      </ul>
      {error && (
        <div className="mt-3">
          <Notice tone="caution">{error}</Notice>
        </div>
      )}
    </Card>
  )
}
