// A tour call, full screen: everyone's video (or their initials for a voice call), your own picture in
// the corner, and the buttons at the bottom: mute, camera on/off, flip camera, hang up.
// The call itself is src/lib/call.ts (end-to-end encrypted, phone to phone).
// A call ends when nobody is left in it: the last person who hangs up ends it, it ends by itself when
// nobody joins within a minute or when everyone else has left, and someone who taps Join on a call
// that is already empty ends it too. Ended calls show their length in the chat and can't be joined.
import { useEffect, useReducer, useRef, useState } from 'react'
import { Lock, Mic, MicOff, MonitorUp, PhoneOff, SwitchCamera, Video, VideoOff } from 'lucide-react'
import { TourCall, type CallKind, type CallPeer } from '../../lib/call'
import { supabase } from '../../lib/supabase'
import type { TourLock } from '../../lib/e2ee'
import { Avatar } from '../ui'
import { num, t as tr } from '../../lib/i18n'

function Tile({ peer, name }: { peer: CallPeer; name: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  const hasVideo = Boolean(peer.stream?.getVideoTracks().some((t) => t.enabled && t.readyState === 'live'))
  useEffect(() => {
    if (ref.current && peer.stream && ref.current.srcObject !== peer.stream) ref.current.srcObject = peer.stream
  })
  return (
    <div className="call-tile">
      {/* the video element also plays the sound, so it stays even when there is no picture */}
      <video ref={ref} autoPlay playsInline className={hasVideo ? '' : 'sr-only'} />
      {!hasVideo && <Avatar name={name} size={72} />}
      <p className="call-name">
        {name}
        {peer.state !== 'connected' && <span className="opacity-70"> {tr('· connecting')}</span>}
      </p>
    </div>
  )
}

export function CallScreen({
  tourId,
  title,
  me,
  lock,
  kind,
  names,
  joining,
  direct = false,
  photo,
  ended = false,
  onEnd,
}: {
  tourId: string
  title: string
  me: string
  lock: TourLock
  kind: CallKind
  names: Record<string, string>
  /** true when joining a call someone else started */
  joining: boolean
  /** a private chat: two people, other words */
  direct?: boolean
  photo?: string | null
  /** the call was ended from outside while nobody was in it with me: the other person declined */
  ended?: boolean
  /** closes the screen; `note` says how the call ended, for a short message */
  onEnd: (note?: string) => void
}) {
  const [, redraw] = useReducer((x: number) => x + 1, 0)
  const [error, setError] = useState('')
  const [started] = useState(() => Date.now())
  const [now, setNow] = useState(() => Date.now())
  const [c, setC] = useState<TourCall | null>(null)
  const mine = useRef<HTMLVideoElement>(null)
  const hadPeers = useRef(false) // someone was in the call with me at some point
  const done = useRef(false)

  // Leave. End the call for everyone only when we are sure nobody else is in it:
  // we were connected and the others left, or we started it and nobody came, or we joined,
  // listened for 12 s (`checked`) and heard nobody. Never after an error (mic blocked), never
  // when the call said it is full, never when we only listened for a moment.
  // `known` = we know how long the call lasted.
  async function finish(note?: string, known = true, checked = false) {
    if (done.current || !c) return
    done.current = true
    const sure = c.subscribed && !c.full && !error && (hadPeers.current || !joining || checked)
    const alone = c.peers.size === 0
    c.leave()
    if (alone && sure) await supabase.rpc('end_tour_call', { p_tour: tourId, p_known: known })
    onEnd(note)
  }

  useEffect(() => {
    const c = new TourCall({ tourId, me, lock, kind, onChange: redraw })
    setC(c) // the call lives outside React (lib/call.ts); onChange redraws this screen
    void c.join().then((e) => e && setError(tr(e)))
    const leave = () => c.leave()
    window.addEventListener('pagehide', leave)
    return () => {
      window.removeEventListener('pagehide', leave)
      c.leave()
    }
  }, [tourId, me, lock, kind])

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [])

  useEffect(() => {
    if (mine.current && c?.local && mine.current.srcObject !== c.local) mine.current.srcObject = c.local
  })

  const peers = c ? [...c.peers.values()] : []
  // remember that someone was here (runs before the effect below, which reads it)
  useEffect(() => {
    if (peers.length) hadPeers.current = true
  })

  // nobody here: end the call. Everyone else left: after 4 s. Started and nobody came: after 60 s.
  // Joined an empty call (its last phone switched off, so it never ended): after 12 s.
  const empty = Boolean(c) && peers.length === 0
  useEffect(() => {
    if (!empty || error) return // with an error the screen stays until the person closes it
    if (c?.full) return void finish(tr('This call is full (6 people at most).'))
    const [wait, note, known] = hadPeers.current
      ? [4000, tr('Everyone left, so the call ended.'), true]
      : joining
        ? [12_000, tr('That call had already ended. Tap call to start a new one.'), false]
        : [60_000, tr('Nobody joined, so the call ended.'), true]
    const t = window.setTimeout(() => void finish(note, known, true), wait)
    return () => window.clearTimeout(t)
    // only when the call becomes empty or someone arrives; not on the clock's redraw every second
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empty, joining, error, c?.full])

  useEffect(() => {
    if (ended && empty && !hadPeers.current && !joining) void finish(tr('No answer this time.'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ended, empty, joining])

  const secs = Math.floor((now - started) / 1000)
  const hasCam = Boolean(c?.local?.getVideoTracks().length)

  return (
    <div className="call-screen" role="dialog" aria-label={direct ? tr('Call with {name}', { name: title }) : tr('Call in {title}', { title })}>
      <header className="call-head">
        <p className="text-[17px] font-semibold">{title}</p>
        <p className="mt-0.5 flex items-center justify-center gap-1.5 text-xs opacity-80">
          <Lock size={12} aria-hidden /> {tr('End-to-end encrypted ·')}{' '}
          {peers.length ? num(`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`) : direct ? tr('Calling…') : tr('Calling the group…')}
        </p>
      </header>

      <div className={`call-grid n-${Math.min(peers.length, 5)}`}>
        {peers.length === 0 && (
          <div className="call-wait">
            <Avatar name={title} photo={photo} size={88} />
            <p className="mt-4 text-[15px] opacity-85">{direct ? tr('Waiting for {name} to answer.', { name: title.split(' ')[0] }) : tr('Waiting for others to join. Everyone got a notification.')}</p>
          </div>
        )}
        {peers.map((p) => (
          <Tile key={p.session} peer={p} name={names[p.user] ?? 'Member'} />
        ))}
      </div>

      {hasCam && c?.camOn && <video ref={mine} autoPlay playsInline muted className="call-self" />}
      {error && <p className="call-error" role="alert">{error}</p>}

      <div className="call-controls">
        <button type="button" className={`call-btn ${c?.micOn ? '' : 'is-off'}`} aria-label={c?.micOn ? tr('Mute') : tr('Unmute')} onClick={() => c?.toggleMic()}>
          {c?.micOn ? <Mic size={24} /> : <MicOff size={24} />}
        </button>
        {hasCam && (
          <>
            <button type="button" className={`call-btn ${c?.camOn ? '' : 'is-off'}`} aria-label={c?.camOn ? tr('Turn the camera off') : tr('Turn the camera on')} onClick={() => c?.toggleCam()}>
              {c?.camOn ? <Video size={24} /> : <VideoOff size={24} />}
            </button>
            <button type="button" className="call-btn" aria-label={tr('Switch camera')} onClick={() => void c?.flip()}>
              <SwitchCamera size={24} />
            </button>
            {'getDisplayMedia' in navigator.mediaDevices && (
              <button type="button" className={`call-btn ${c?.screen ? 'is-on' : ''}`} aria-pressed={Boolean(c?.screen)} aria-label={c?.screen ? tr('Stop sharing my screen') : tr('Share my screen')} onClick={() => void c?.shareScreen()}>
                <MonitorUp size={24} />
              </button>
            )}
          </>
        )}
        <button type="button" className="call-btn is-end" aria-label={tr('Leave the call')} onClick={() => void finish()}>
          <PhoneOff size={26} />
        </button>
      </div>
    </div>
  )
}
