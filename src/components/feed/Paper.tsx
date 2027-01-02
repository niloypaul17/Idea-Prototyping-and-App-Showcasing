// Words on a background (lib/papers.ts): how they stand in a post, and the row to choose one from.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Ban, ImagePlus, Palette } from 'lucide-react'
import { PAPERS, isColour, paperOf, paperUrl } from '../../lib/papers'
import { t } from '../../lib/i18n'
import './paper.css'

/** photo: the address of the author's picture, when that is the background */
export function Paper({ id, photo, letters, children }: { id: string; photo?: string; letters: number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [high, setHigh] = useState(600) // of 600 wide: the drawing has the shape of the box, so its border is never cut
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setHigh(Math.round((600 * e.target.clientHeight) / (e.target.clientWidth || 1))))
    watch.observe(box.current!)
    return () => watch.disconnect()
  }, [])
  const image = id === 'photo' ? photo && `linear-gradient(rgb(8 9 11 / 0.56), rgb(8 9 11 / 0.56)), url("${photo}")` : `url("${paperUrl(id, high)}")`
  return (
    <div ref={box} className={`paper ${letters <= 50 ? 'is-big' : letters <= 120 ? 'is-middle' : ''}`} style={{ backgroundImage: image || undefined, color: paperOf(id)?.letters ?? '#fff' }}>
      <div>{children}</div>
    </div>
  )
}

/** dark: on the black editor of a story. onPhoto: a photo of one's own can be chosen too. */
export function PaperPick({ value, dark, onPick, onNone, onPhoto }: { value?: string; dark?: boolean; onPick: (id: string) => void; onNone?: () => void; onPhoto?: () => void }) {
  const wait = useRef(0)
  const own = value && isColour(value) ? value : ''
  const box = (on: boolean) => `paper-pick ${on ? 'is-on' : ''} ${dark ? 'is-dark' : ''}`
  return (
    <div className="flex gap-2 overflow-x-auto p-1" role="group" aria-label={t('Background')}>
      {onNone && <button type="button" className={box(!value)} aria-pressed={!value} aria-label={t('No background')} onClick={onNone}><Ban size={18} aria-hidden /></button>}
      {PAPERS.map((p) => (
        <button key={p.id} type="button" className={box(value === p.id)} aria-pressed={value === p.id} aria-label={t(p.label)} title={t(p.label)} onClick={() => onPick(p.id)} style={{ backgroundImage: `url("${paperUrl(p.id)}")` }} />
      ))}
      <label className={box(Boolean(own))} style={own ? { background: own, color: paperOf(own)!.letters } : undefined} title={t('Your own colour')}>
        <Palette size={18} aria-hidden />
        {/* while a finger moves over the colours there is a new one every moment */}
        <input type="color" aria-label={t('Your own colour')} value={own || '#0b6f65'} onChange={(e) => { const c = e.target.value.toLowerCase(); clearTimeout(wait.current); wait.current = window.setTimeout(() => onPick(c), 80) }} />
      </label>
      {onPhoto && <button type="button" className={box(value === 'photo')} aria-pressed={value === 'photo'} aria-label={t('Your own photo')} title={t('Your own photo')} onClick={onPhoto}><ImagePlus size={18} aria-hidden /></button>}
    </div>
  )
}
