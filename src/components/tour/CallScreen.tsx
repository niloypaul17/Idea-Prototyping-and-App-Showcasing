// A tour call, full screen: everyone's video (or their initials for a voice call), your own picture in
// the corner, and the buttons at the bottom: mute, camera on/off, flip camera, hang up.
// The call itself is src/lib/call.ts (end-to-end encrypted, phone to phone).
import { useEffect, useReducer, useRef, useState } from 'react'
import { Lock, Mic, MicOff, PhoneOff, SwitchCamera, Video, VideoOff } from 'lucide-react'
import { TourCall, type CallKind, type CallPeer } from '../../lib/call'
import type { TourLock } from '../../lib/e2ee'
import { Avatar } from '../ui'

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
        {peer.state !== 'connected' && <span className="opacity-70"> · connecting</span>}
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
  onEnd,
}: {
  tourId: string
  title: string
  me: string
  lock: TourLock
  kind: CallKind
  names: Record<string, string>
  onEnd: () => void
}) {
  const [, redraw] = useReducer((x: number) => x + 1, 0)
  const [error, setError] = useState('')
  const [started] = useState(() => Date.now())
  const [now, setNow] = useState(() => Date.now())
  const [c, setC] = useState<TourCall | null>(null)
  const mine = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const c = new TourCall({ tourId, me, lock, kind, onChange: redraw })
    setC(c) // the call lives outside React (lib/call.ts); onChange redraws this screen
    void c.join().then((e) => e && setError(e))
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
  const secs = Math.floor((now - started) / 1000)
  const hasCam = Boolean(c?.local?.getVideoTracks().length)

  return (
    <div className="call-screen" role="dialog" aria-label={`Call in ${title}`}>
      <header className="call-head">
        <p className="text-[17px] font-semibold">{title}</p>
        <p className="mt-0.5 flex items-center justify-center gap-1.5 text-xs opacity-80">
          <Lock size={12} aria-hidden /> End-to-end encrypted ·{' '}
          {peers.length ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}` : 'Calling the group…'}
        </p>
      </header>

      <div className={`call-grid n-${Math.min(peers.length, 5)}`}>
        {peers.length === 0 && (
          <div className="call-wait">
            <Avatar name={title} size={88} />
            <p className="mt-4 text-sm opacity-80">Waiting for others to join. Everyone got a notification.</p>
          </div>
        )}
        {peers.map((p) => (
          <Tile key={p.session} peer={p} name={names[p.user] ?? 'Member'} />
        ))}
      </div>

      {hasCam && c?.camOn && <video ref={mine} autoPlay playsInline muted className="call-self" />}
      {error && <p className="call-error" role="alert">{error}</p>}

      <div className="call-controls">
        <button type="button" className={`call-btn ${c?.micOn ? '' : 'is-off'}`} aria-label={c?.micOn ? 'Mute' : 'Unmute'} onClick={() => c?.toggleMic()}>
          {c?.micOn ? <Mic size={24} /> : <MicOff size={24} />}
        </button>
        {hasCam && (
          <>
            <button type="button" className={`call-btn ${c?.camOn ? '' : 'is-off'}`} aria-label={c?.camOn ? 'Turn the camera off' : 'Turn the camera on'} onClick={() => c?.toggleCam()}>
              {c?.camOn ? <Video size={24} /> : <VideoOff size={24} />}
            </button>
            <button type="button" className="call-btn" aria-label="Switch camera" onClick={() => void c?.flip()}>
              <SwitchCamera size={24} />
            </button>
          </>
        )}
        <button type="button" className="call-btn is-end" aria-label="Leave the call" onClick={onEnd}>
          <PhoneOff size={26} />
        </button>
      </div>
    </div>
  )
}
