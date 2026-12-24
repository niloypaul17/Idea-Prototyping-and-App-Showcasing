// The menu of one event on the Events page: hold its card, right-click it, or press "…".
// Leaving, cancelling and deleting ask first, with the same words and rules as inside the event.
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Bell, BellOff, CheckCheck, Copy, LogOut, Pin, PinOff, Share2, SquareArrowOutUpRight, Trash2, X, type LucideIcon } from 'lucide-react'
import { Button, Notice } from '../ui'
import { Sheet } from '../Sheet'
import { openTour, type TourLock } from '../../lib/e2ee'
import { END_ASK, END_BUTTON, endAction, shareInvite, type EndAction } from '../../lib/eventActions'
import { chatsChanged, setChatPrefs, type ChatRow } from '../../lib/chats'
import { errorText, supabase } from '../../lib/supabase'
import { t } from '../../lib/i18n'
import type { Tour } from '../../types'
import './chat.css'

export function EventMenu({ tour, chat, me, isOwner, members, onChanged, onClose }: {
  tour: Tour
  chat: ChatRow | undefined
  me: string
  isOwner: boolean
  members: number
  /** something changed: load the list again, and show this note */
  onChanged: (note?: string) => void
  onClose: () => void
}) {
  const navigate = useNavigate()
  const [sure, setSure] = useState<EndAction | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [lock, setLock] = useState<TourLock | null>(null)
  const open = tour.status === 'planning'

  // the invite link carries the key to the older messages, so get it ready while the menu is open
  useEffect(() => {
    let live = true
    if (open) openTour(tour.id, me).then((l) => live && setLock(l), () => {})
    return () => {
      live = false
    }
  }, [open, tour.id, me])

  async function run(what: () => Promise<string | void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const note = await what()
      onChanged(note || undefined)
      onClose()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }
  const end = (what: EndAction) => run(async () => {
    const { error } = await endAction(what, tour.id, isOwner, members)
    if (error) throw error
  })

  const item = (Icon: LucideIcon, label: string, onClick: () => void, danger = false) => (
    <li>
      <button type="button" disabled={busy} className={danger ? 'is-danger' : ''} onClick={onClick}>
        <Icon size={18} strokeWidth={1.8} aria-hidden /> {label}
      </button>
    </li>
  )

  return (
    <Sheet title={tour.title} onClose={onClose}>
      {error && <Notice>{error}</Notice>}
      {sure ? (
        <>
          <p className="text-[15px] leading-6 text-ink-900">{t(END_ASK[sure])}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button kind="quiet" onClick={() => setSure(null)}>{t('Keep it')}</Button>
            <Button kind="danger" busy={busy} onClick={() => void end(sure)}>{t(END_BUTTON[sure])}</Button>
          </div>
        </>
      ) : (
        <ul className="chat-menu">
          {item(SquareArrowOutUpRight, t('Open'), () => navigate(`/events/${tour.id}`))}
          {item(chat?.pinned_at ? PinOff : Pin, chat?.pinned_at ? t('Unpin') : t('Pin to the top'), () => void run(() => setChatPrefs(tour.id, { pinned: !chat?.pinned_at })))}
          {item(chat?.muted ? Bell : BellOff, chat?.muted ? t('Unmute') : t('Mute'), () => void run(() => setChatPrefs(tour.id, { muted: !chat?.muted })))}
          {Boolean(chat?.unread) && item(CheckCheck, t('Mark as read'), () => void run(async () => {
            const { error } = await supabase.rpc('mark_chat_read', { p_tour: tour.id })
            if (error) throw error
            chatsChanged()
          }))}
          {open && item(Copy, t('Copy code'), () => void run(async () => {
            await navigator.clipboard.writeText(tour.invite_code)
            return t('Code copied')
          }))}
          {open && item(Share2, t('Share invite'), () => void run(() => shareInvite(tour, lock)))}
          {item(LogOut, t('Leave'), () => setSure('leave'), true)}
          {isOwner && open && item(X, t('Cancel event'), () => setSure('cancel'), true)}
          {isOwner && item(Trash2, t('Delete event'), () => setSure('delete'), true)}
        </ul>
      )}
    </Sheet>
  )
}
