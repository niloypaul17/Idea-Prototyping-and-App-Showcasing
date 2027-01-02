// What can be done with a post: save, message, share, copy, and the speed of a video. As a bar over the whole-screen view,
// or as lines in the "..." menu of its card. A post only its author sees has no link to give away.
import { useEffect, useRef, useState } from 'react'
import { Bookmark, BookmarkCheck, Copy, Gauge, Link2, MessageSquareShare, Share2, type LucideIcon } from 'lucide-react'
import type { FeedRow } from '../../lib/feed'
import { SPEEDS, isSaved, postLink, savedNow, setSaved, sharePost } from '../../lib/postActions'
import { errorText, supabase } from '../../lib/supabase'
import { num, t } from '../../lib/i18n'
import { ChatPick } from '../tour/ForwardSheet'

type Tool = { id: string; label: string; icon: LucideIcon; run: () => void; on?: boolean }

export function PostTools({ row, me = '', menu, speed, onSpeed, onBusy, onDone }: {
  row?: FeedRow // without one (a shared link, no account) there is only the speed
  me?: string
  menu?: boolean
  speed?: number // of the video that is open
  onSpeed?: (x: number) => void
  onBusy?: (busy: boolean) => void // something is open: the bar must stay
  onDone?: () => void // the menu can close
}) {
  const [saved, setMark] = useState(() => (row ? savedNow(me, row.id) : false) ?? false)
  const [open, setOpen] = useState<'' | 'speed' | 'copy' | 'message'>('')
  const [note, setNote] = useState('')
  const id = row?.id
  const from = useRef<HTMLElement | null>(null) // the button that opened the list of chats gets the focus back
  useEffect(() => void (id && isSaved(me, id).then(setMark, () => undefined)), [me, id])
  useEffect(() => onBusy?.(open !== ''), [open, onBusy])
  useEffect(() => {
    if (!note) return
    const timer = window.setTimeout(() => (setNote(''), onDone?.()), 1600)
    return () => window.clearTimeout(timer)
  }, [note, onDone])

  async function save() {
    setMark(!saved)
    try {
      await setSaved(me, id!, !saved)
      setNote(saved ? t('Taken out of your saved posts') : t('Saved. Find it in Settings or on your profile.'))
    } catch (e) {
      setMark(saved)
      setNote(errorText(e))
    }
  }
  async function copy(what: string, done: string) {
    setOpen('')
    try {
      await navigator.clipboard.writeText(what)
      setNote(done)
    } catch {
      setNote(t('This browser did not allow copying.'))
    }
  }
  const link = row?.status === 'published' && row.audience !== 'private'
  const copyLink = () => void copy(postLink(id!), t('Link copied'))
  const copyWords = () => void copy(row!.body, t('Words copied'))
  const both = link && Boolean(row?.body)
  const tools: Tool[] = []
  if (row?.status === 'published') tools.push({ id: 'save', label: saved ? t('Saved') : t('Save'), icon: saved ? BookmarkCheck : Bookmark, run: () => void save(), on: saved })
  if (link) tools.push({ id: 'message', label: t('Message'), icon: MessageSquareShare, run: () => ((from.current = document.activeElement as HTMLElement), setOpen('message')) })
  if (link && !menu) tools.push({ id: 'share', label: t('Share'), icon: Share2, run: () => void sharePost(id!).then((how) => how === 'copied' && setNote(t('Link copied'))) })
  if (menu) {
    if (link) tools.push({ id: 'link', label: t('Copy link'), icon: Link2, run: copyLink })
    if (row?.body) tools.push({ id: 'words', label: t('Copy words'), icon: Copy, run: copyWords })
  } else if (link || row?.body) tools.push({ id: 'copy', label: t('Copy'), icon: Copy, run: both ? () => setOpen(open === 'copy' ? '' : 'copy') : link ? copyLink : copyWords })
  if (speed && onSpeed) tools.push({ id: 'speed', label: speed === 1 ? t('Speed') : `${num(speed)}x`, icon: Gauge, run: () => setOpen(open === 'speed' ? '' : 'speed'), on: speed !== 1 })

  const sheet = open === 'message' && (
    <ChatPick
      title={t('Send to')}
      me={me}
      send={async (c, lock) => {
        const { error } = await supabase.rpc('send_tour_message', { p_tour: c.id, p_kind: 'text', p_body: await lock.encrypt({ t: postLink(id!) }), p_mime: null })
        if (error) throw error
      }}
      onClose={(to) => (setOpen(''), from.current?.focus(), to ? setNote(t('Sent to {name}', { name: to })) : onDone?.())}
    />
  )
  if (menu)
    return (
      <>
        {tools.map((x) => (
          <button key={x.id} type="button" aria-pressed={x.on} onClick={x.run} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-4 text-left text-sm text-ink-950">
            <x.icon size={16} aria-hidden /> {x.label}
          </button>
        ))}
        {note && <p role="status" className="px-4 py-2 text-sm leading-5 text-ink-700">{note}</p>}
        {sheet}
      </>
    )
  if (!tools.length) return null
  return (
    <div className="full-tools">
      {note && <p role="status" className="full-note">{note}</p>}
      {open === 'speed' && (
        <div className="full-choices" role="radiogroup" aria-label={t('Speed')}>
          {SPEEDS.map((x) => <button key={x} type="button" role="radio" aria-checked={x === speed} onClick={() => (onSpeed!(x), setOpen(''))}>{num(x)}x</button>)}
        </div>
      )}
      {open === 'copy' && (
        <div className="full-choices" role="group" aria-label={t('Copy')}>
          <button type="button" onClick={copyLink}>{t('Copy link')}</button>
          <button type="button" onClick={copyWords}>{t('Copy words')}</button>
        </div>
      )}
      <div className="full-row">
        {tools.map((x) => (
          <button key={x.id} type="button" onClick={x.run} aria-pressed={x.id === 'save' ? x.on : undefined} aria-expanded={x.id === 'speed' || (x.id === 'copy' && both) ? open === x.id : undefined} data-on={x.on || undefined}>
            <x.icon size={20} aria-hidden /> <span>{x.label}</span>
          </button>
        ))}
      </div>
      {sheet}
    </div>
  )
}
