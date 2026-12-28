// Plays a long video that lies in several files as if it were one, with one time line. Two video elements take turns: while
// one plays, the next part is already loaded in the other. They stay the same two for the whole film, because an iPhone only
// lets an element play with sound that was started by a tap once.
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Pause, Play, Volume2, VolumeX } from 'lucide-react'
import { t } from '../../lib/i18n'
import './parts.css'

export type Piece = { url: string; s: number }
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** The video on the screen inside `box`, and how far the whole film is (0 to 1). */
export const videoIn = (box: HTMLElement | null) => box?.querySelector<HTMLVideoElement>('video[data-on]') ?? box?.querySelector('video') ?? null
export const shareOf = (v: HTMLVideoElement) => {
  const total = Number(v.dataset.total) || v.duration
  return Number.isFinite(total) && total > 0 ? ((Number(v.dataset.from) || 0) + v.currentTime) / total : 0
}

export function PartsPlayer({ pieces, controls, autoPlay, muted = false, loop, poster, label, className = '', style, onFirst, onPaint, onEnd, onBroken }: {
  pieces: Piece[]
  controls?: boolean
  autoPlay?: boolean
  muted?: boolean
  loop?: boolean
  poster?: string
  label: string
  className?: string
  style?: CSSProperties
  onFirst?: (v: HTMLVideoElement) => void // the first picture is there
  onPaint?: (v: HTMLVideoElement) => void
  onEnd?: () => void
  onBroken?: () => void // this browser cannot open the film
}) {
  const box = useRef<HTMLDivElement>(null)
  const [k, setK] = useState(0) // the part on the screen
  const [used, setUsed] = useState(Boolean(autoPlay)) // before the first tap nothing is loaded but the poster
  const [on, setOn] = useState(false)
  const [off, setOff] = useState(muted)
  const [now, setNow] = useState(0)
  const jump = useRef<{ part: number; at: number; play: boolean } | null>(null)
  const from = pieces.map((_, i) => pieces.slice(0, i).reduce((n, p) => n + p.s, 0))
  const total = from[from.length - 1] + pieces[pieces.length - 1].s
  const slot = (i: number) => box.current?.querySelectorAll('video')[i % 2] ?? null
  const quiet = muted || off

  function start() {
    setUsed(true)
    const [v, other] = [slot(k), slot(k + 1)]
    void v?.play().catch(() => undefined)
    // the same tap also counts for the other element
    if (other && k + 1 < pieces.length) void other.play().then(() => other !== slot(k) && (other.pause(), (other.currentTime = 0)), () => undefined)
  }
  const toggle = () => (on ? slot(k)?.pause() : start())

  function ended(i: number) {
    if (i !== k) return
    if (i + 1 < pieces.length || loop) {
      const next = (i + 1) % pieces.length
      if (next === i + 1) void slot(next)?.play().catch(() => setOn(false)) // at once; React draws the change a moment later
      else jump.current = { part: next, at: 0, play: true }
      setK(next)
    } else {
      setOn(false)
      onEnd?.()
    }
  }
  function seek(to: number) {
    const at = Math.min(total - 0.05, Math.max(0, to))
    const part = Math.max(0, from.findLastIndex((x) => x <= at))
    setNow(at)
    setUsed(true)
    if (part === k) {
      const v = slot(k)
      if (v) v.currentTime = at - from[k]
    } else {
      slot(k)?.pause()
      jump.current = { part, at: at - from[part], play: on }
      setK(part)
    }
  }
  /** after a jump to another part: go to the moment as soon as that file is open */
  function land(i: number) {
    const j = jump.current
    const v = slot(i)
    if (!j || j.part !== i || !v || v.readyState < 1) return
    jump.current = null
    v.currentTime = j.at
    if (j.play) void v.play().catch(() => setOn(false))
  }
  useEffect(() => land(k))

  return (
    <div ref={box} className={`parts ${controls ? 'has-bar' : ''}`} data-playing={on || undefined}>
      {[0, 1].map((s) => {
        const i = k % 2 === s ? k : k + 1
        const p = pieces[i]
        const active = i === k
        return (
          <video
            key={s}
            src={p && (used || active) ? p.url : undefined}
            poster={i === 0 ? poster : undefined}
            preload={used ? 'auto' : poster ? 'none' : 'metadata'}
            playsInline
            muted={quiet}
            autoPlay={autoPlay && i === 0 && !jump.current}
            data-on={active || undefined}
            data-from={from[i] ?? 0}
            data-total={total}
            aria-hidden={!active}
            aria-label={active ? label : undefined}
            tabIndex={-1}
            className={className}
            style={{ ...style, ...(active ? {} : { opacity: 0 }) }}
            onClick={controls && active ? toggle : undefined}
            onLoadedMetadata={(e) => {
              if (active && e.currentTarget.videoWidth === 0) return onBroken?.()
              if (i === 0 && active) onFirst?.(e.currentTarget)
              land(i)
            }}
            onLoadedData={(e) => active && onPaint?.(e.currentTarget)}
            onTimeUpdate={(e) => {
              if (!active) return
              setNow(from[i] + e.currentTarget.currentTime)
              onPaint?.(e.currentTarget)
            }}
            onPlay={() => active && setOn(true)}
            onPause={(e) => active && !e.currentTarget.ended && setOn(false)}
            onEnded={() => ended(i)}
            onError={() => active && p && onBroken?.()}
          />
        )
      })}
      {controls && (
        <div className="parts-bar">
          <button type="button" onClick={toggle} aria-label={on ? t('Pause') : t('Play')}>{on ? <Pause size={20} fill="currentColor" aria-hidden /> : <Play size={20} fill="currentColor" aria-hidden />}</button>
          <input type="range" min={0} max={total} step={0.1} value={Math.min(now, total)} aria-label={t('Moment in the video')} aria-valuetext={`${clock(now)} / ${clock(total)}`} style={{ '--share': `${(100 * now) / total}%` } as CSSProperties} onChange={(e) => seek(Number(e.target.value))} />
          <span className="parts-time">{clock(now)} / {clock(total)}</span>
          {!muted && <button type="button" onClick={() => setOff(!off)} aria-label={off ? t('Turn sound on') : t('Turn sound off')}>{off ? <VolumeX size={20} aria-hidden /> : <Volume2 size={20} aria-hidden />}</button>}
        </div>
      )}
    </div>
  )
}
