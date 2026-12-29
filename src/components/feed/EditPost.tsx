// Change my own post: its words, who sees it, and its photos and videos (add, take out, stickers and filters). New files are
// sent from here, so the sheet stays open until they are up; the post itself stays as it was until the change is saved.
import { useEffect, useRef, useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { useSession } from '../../hooks/useSession'
import { MAX_FILES, editPost, extrasReady, fileProblem, newWay, shownMedia, type FeedRow } from '../../lib/feed'
import { filterCss, type Dress } from '../../lib/extras'
import { num, t } from '../../lib/i18n'
import { pickTypes } from '../../lib/media'
import { errorText } from '../../lib/supabase'
import { Sheet } from '../Sheet'
import { Button } from '../ui'
import { AudiencePick, type Seen } from './AudiencePick'
import { MediaEditor } from './MediaEditor'
import { MediaLook, type Shown } from './MediaLook'
import { MediaTile } from './MediaTile'

type Item = { key: string; dress?: Dress; file?: File } // key: the path of a file that is up, or the address of a new one
const clean = (items: Item[]) => items.map((i): Dress => ({ ...(i.dress?.filter ? { filter: i.dress.filter } : {}), ...(i.dress?.overlays?.length ? { overlays: i.dress.overlays } : {}) }))

export function EditPost({ row, urls, onSaved, onClose }: { row: FeedRow; urls: Record<string, string>; onSaved: (row: FeedRow) => void; onClose: () => void }) {
  const { circles } = useSession()
  const [text, setText] = useState(row.body)
  const [seen, setSeen] = useState<Seen>({ audience: row.audience, community: row.circle_id ?? circles[0]?.id ?? '' })
  const before = row.media.map((m, i): Item => ({ key: m.path, dress: row.extras?.dress?.[i] }))
  const [items, setItems] = useState(before)
  const [editing, setEditing] = useState('') // the key of the photo in the editor
  const [share, setShare] = useState<number | null>(null) // how much of the new files is up; null: nothing is being saved
  const [error, setError] = useState('')
  const pick = useRef<HTMLInputElement>(null)
  const way = useRef(newWay())
  const gone = useRef(false)
  const made = useRef<string[]>([])
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
      made.current.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [])

  const up = shownMedia(row, urls)
  const shown = items.map((i): Shown => ({ ...(i.file ? { key: i.key, url: i.key, kind: i.file.type.startsWith('video/') ? 'video' : 'photo' } : up.find((u) => u.key === i.key)!), dress: i.dress }))
  const inHand = shown.find((s) => s.key === editing)
  const fresh = items.some((i) => i.file)
  const filter = filterCss(row.extras?.filter)
  const setFiles = (next: Item[]) => ((way.current = newWay()), setItems(next)) // what is up already belongs to the old choice

  function add(list: FileList | null) {
    setError('')
    const next = [...items]
    let videos = shown.filter((s) => s.kind === 'video').length
    for (const file of Array.from(list ?? [])) {
      if (next.length >= MAX_FILES) {
        setError(t('Up to {MAX_FILES} files per post.', { MAX_FILES }))
        break
      }
      const bad = fileProblem(file, videos)
      if (bad) {
        setError(t(bad))
        continue
      }
      if (file.type.startsWith('video/')) videos++
      const key = URL.createObjectURL(file)
      made.current.push(key)
      next.push({ key, file })
    }
    setFiles(next)
    if (pick.current) pick.current.value = ''
  }

  async function save() {
    setShare(0)
    setError('')
    try {
      await extrasReady()
      const moved = items.map((i) => i.key).join() !== before.map((i) => i.key).join()
      const dress = clean(items)
      const next = await editPost(row, {
        body: text, audience: seen.audience, circle: seen.community || null, way: way.current, onShare: setShare, stopped: () => gone.current,
        files: moved ? items.map((i) => i.file ?? i.key) : undefined,
        dress: moved || JSON.stringify(dress) !== JSON.stringify(clean(before)) ? dress : undefined,
      })
      if (!next) return // closed before everything was up: nothing has changed
      onSaved(next)
      onClose()
    } catch (e) {
      setError(errorText(e))
      setShare(null)
    }
  }

  return (
    <>
      <Sheet title={t('Edit post')} onClose={onClose}>
        <fieldset disabled={share !== null} className="min-w-0 space-y-4">
          <div>
            <textarea
              autoFocus
              aria-label={t('What is on your mind?')}
              value={text}
              maxLength={2000}
              onChange={(e) => setText(e.target.value)}
              rows={4}
              className="block w-full resize-none rounded-2xl border border-ink-300 bg-surface p-4 text-base leading-6 text-ink-950"
            />
            <p className="mt-1 text-right text-xs leading-5 text-ink-700">{text.length}/2000</p>
          </div>
          {items.length > 0 && (
            <ul className="grid grid-cols-2 gap-2 min-[360px]:grid-cols-3">
              {shown.map((m, i) => <MediaTile key={m.key} media={m} n={i + 1} filter={filter} onEdit={() => setEditing(m.key)} onRemove={() => setFiles(items.filter((x) => x.key !== m.key))} />)}
            </ul>
          )}
          <input ref={pick} type="file" accept={pickTypes()} multiple hidden onChange={(e) => add(e.target.files)} />
          <Button kind="secondary" className="h-11! px-4! text-sm!" onClick={() => pick.current?.click()} disabled={items.length >= MAX_FILES}>
            <ImagePlus size={18} aria-hidden /> {t('Photo or video')}
          </Button>
          {items.length > 0 && (
            <>
              <p className="text-xs leading-5 text-ink-700">{t('Tap a photo or video to add stickers, words, a drawing or a filter.')}</p>
              <div className="mx-auto max-w-[300px]" aria-label={t('How it will look')} role="group"><MediaLook media={shown} look={row.extras?.look} filter={filter} /></div>
            </>
          )}
          <AudiencePick value={seen} onChange={setSeen} />
          {fresh && <p className="text-xs leading-5 text-ink-700">{t('Haatmilao AI looks at new photos and videos first. Until then only you can see the post.')}</p>}
          {error && <p role="alert" className="text-sm text-urgent">{error}</p>}
          <Button className="w-full" busy={share !== null} disabled={!text.trim() && items.length === 0} onClick={() => void save()}>{t('Save changes')}</Button>
          {share !== null && fresh && <p role="status" className="text-center text-xs leading-5 text-ink-700">{t('Sending {n}%. Closing this stops it, and your post stays as it was.', { n: num(Math.round(share * 100)) })}</p>}
        </fieldset>
      </Sheet>
      {inHand?.url && <MediaEditor key={editing} media={inHand} filter={row.extras?.filter} onDone={(dress) => setItems((l) => l.map((i) => (i.key === editing ? { ...i, dress } : i)))} onClose={() => setEditing('')} />}
    </>
  )
}
