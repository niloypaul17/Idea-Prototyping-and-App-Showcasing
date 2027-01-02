// A video longer than a story may be: a strip of its pictures, and a window on it that shows which 90 seconds go in.
// The start moves to the nearest full picture of the film, because from there it can be cut without changing anything.
import { useEffect, useState, type CSSProperties } from 'react'
import { STORY_SECONDS, cleanStart, filmStrip } from '../../lib/storyCut'
import { t } from '../../lib/i18n'

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function StoryCut({ file, seconds, from, onChange }: { file: File; seconds: number; from: number; onChange: (from: number) => void }) {
  const [at, setAt] = useState(from)
  const [pictures, setPictures] = useState<string[]>([])
  useEffect(() => {
    let here = true
    void filmStrip(file, seconds, (p) => here && setPictures((l) => [...l, p])).catch(() => undefined) // a film this phone cannot draw: the strip stays plain
    return () => void (here = false)
  }, [file, seconds])
  // when the finger rests: the exact start
  useEffect(() => {
    if (at === from) return
    let here = true
    const timer = window.setTimeout(() => void cleanStart(file, at).then((x) => here && (setAt(x), onChange(x)), () => here && onChange(at)), 250)
    return () => {
      here = false
      window.clearTimeout(timer)
    }
  }, [at, from, file, onChange])
  const last = seconds - STORY_SECONDS
  return (
    <div className="st-cut">
      <p>{t('A story can be 90 seconds. Move the frame to choose them.')}</p>
      <div className="st-strip" style={{ '--from': `${(100 * at) / seconds}%`, '--len': `${(100 * STORY_SECONDS) / seconds}%` } as CSSProperties}>
        {pictures.map((p) => <img key={p} src={p} alt="" />)}
        <span aria-hidden />
        <input type="range" min={0} max={last} step={0.5} value={Math.min(at, last)} onChange={(e) => setAt(Number(e.target.value))} aria-label={t('Where the story starts')} aria-valuetext={`${clock(at)} - ${clock(at + STORY_SECONDS)}`} />
      </div>
      <p className="tabular-nums">{clock(at)} - {clock(at + STORY_SECONDS)}</p>
    </div>
  )
}
