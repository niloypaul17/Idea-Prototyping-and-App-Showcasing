// Listens for new messages while the app is open: keeps the badges fresh, and when someone I can write to
// privately calls me, shows the full-screen "is calling you" with Answer and Decline. With the app closed the
// push notification does this job (supabase/functions/push).
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Phone, PhoneOff, Video } from 'lucide-react'
import { useSession } from '../hooks/useSession'
import { chatName, chatsChanged, myChats } from '../lib/chats'
import { openTour } from '../lib/e2ee'
import { supabase } from '../lib/supabase'
import { Avatar } from './ui'
import type { TourMessage } from './tour/TourChat'
import { t } from '../lib/i18n'
import './tour/chat.css'

type Ring = { id: string; tour: string; name: string; photo: string | null; kind: 'audio' | 'video' }

export function ChatWatch() {
  const me = useSession().session?.user.id
  const navigate = useNavigate()
  const [ring, setRing] = useState<Ring | null>(null)

  useEffect(() => {
    if (!me) return
    let live = true
    async function incoming(m: TourMessage) {
      if (document.querySelector('.call-screen')) return // already in a call
      const [chat] = await myChats(m.tour_id)
      if (chat?.event_type !== 'direct' || chat.muted) return
      const o = await openTour(m.tour_id, me!).then((l) => l.decrypt(m.body), () => null)
      if (live) setRing({ id: m.id, tour: m.tour_id, name: chatName(chat), photo: chat.other_avatar, kind: o?.call ?? 'audio' })
    }
    // row level security: only messages of chats I am in arrive here
    const ch = supabase
      .channel(`my-chats:${me}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'tour_messages' }, (p) => {
        const m = p.new as TourMessage
        if (m.author_id === me || m.silent) return
        chatsChanged()
        if (m.tag === 'call') void incoming(m).catch(() => {})
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tour_messages', filter: 'tag=eq.call' }, (p) => {
        const m = p.new as TourMessage
        if (m.call_ended_at) setRing((r) => (r?.id === m.id ? null : r)) // they hung up
      })
      .subscribe()
    return () => {
      live = false
      void supabase.removeChannel(ch)
    }
  }, [me])

  useEffect(() => {
    if (!ring) return
    const stop = ringTone()
    const t = window.setTimeout(() => setRing(null), 45_000)
    return () => {
      stop()
      window.clearTimeout(t)
    }
  }, [ring])

  if (!ring) return null
  const video = ring.kind === 'video'
  return (
    <div className="call-screen" role="alertdialog" aria-modal="true" aria-label={t('{name} is calling you', { name: ring.name })}>
      <div className="call-wait flex-1">
        <span className="call-pulse"><Avatar name={ring.name} photo={ring.photo} size={112} /></span>
        <p className="mt-6 text-[24px] font-semibold">{ring.name}</p>
        <p className="mt-1 text-[16px] opacity-85">{video ? t('Video call') : t('Voice call')}</p>
      </div>
      <div className="flex justify-center gap-16 px-6 pb-[calc(48px+env(safe-area-inset-bottom))]">
        <button type="button" className="call-answer" onClick={() => {
          void supabase.rpc('end_tour_call', { p_tour: ring.tour, p_known: false }).then()
          setRing(null)
        }}>
          <span className="is-no"><PhoneOff size={28} aria-hidden /></span> {t('Decline')}
        </button>
        <button type="button" autoFocus className="call-answer" onClick={() => {
          setRing(null)
          void navigate(`/messages/${ring.tour}?call=${ring.kind}`)
        }}>
          <span className="is-yes">{video ? <Video size={28} aria-hidden /> : <Phone size={28} aria-hidden />}</span> {t('Answer')}
        </button>
      </div>
    </div>
  )
}

/** Two soft notes every two seconds, made by the browser (no sound file). Silent when it isn't allowed to play. */
function ringTone() {
  let ctx: AudioContext | null = null
  const once = () => {
    navigator.vibrate?.([300, 150, 300])
    try {
      ctx ??= new AudioContext()
      for (const [i, hz] of [660, 880].entries()) {
        const o = ctx.createOscillator()
        const g = ctx.createGain()
        const at = ctx.currentTime + i * 0.28
        o.frequency.value = hz
        g.gain.setValueAtTime(0, at)
        g.gain.linearRampToValueAtTime(0.18, at + 0.03)
        g.gain.exponentialRampToValueAtTime(0.001, at + 0.5)
        o.connect(g).connect(ctx.destination)
        o.start(at)
        o.stop(at + 0.55)
      }
    } catch {
      // no sound: the screen and the vibration still tell
    }
  }
  once()
  const t = window.setInterval(once, 2000)
  return () => {
    window.clearInterval(t)
    navigator.vibrate?.(0)
    void ctx?.close()
  }
}
