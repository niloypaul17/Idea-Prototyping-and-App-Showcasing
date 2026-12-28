// Tools of the story editor that need more than a button: the pen, and the cards people answer (poll, question, countdown).
import { useRef, useState, type PointerEvent } from 'react'
import { ChartColumn, Hourglass, MessageCircleQuestion, Plus, Quote, Undo2, X } from 'lucide-react'
import { PEN_ROOM, TEXT_COLOURS, penLine, penSize, promptOf, type Overlay, type PenLine } from '../../lib/extras'
import { DateBoxes } from '../DateBoxes'
import { t } from '../../lib/i18n'

/** A drawing, also in the viewer. */
export function PenArt({ lines }: { lines: PenLine[] }) {
  return (
    <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" className="st-pen" aria-hidden>
      {lines.map((l, i) => <polyline key={i} points={l.d} stroke={TEXT_COLOURS[l.c] ?? '#fff'} style={{ strokeWidth: `${l.w * 0.9}cqw` }} />)}
    </svg>
  )
}

/** Lies over the stage while the pen is chosen. */
export function PenLayer({ colour, width, onLine }: { colour: string; width: 1 | 2 | 3; onLine: (l: PenLine) => void }) {
  const points = useRef<{ x: number; y: number }[]>([])
  const [now, setNow] = useState('')
  function add(e: PointerEvent<HTMLElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    points.current.push({ x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height })
    setNow(penLine(points.current))
  }
  function end() {
    if (points.current.length) onLine({ c: colour, w: width, d: penLine(points.current) })
    points.current = []
    setNow('')
  }
  return (
    <div
      className="st-draw"
      aria-label={t('Draw with your finger')}
      onPointerDown={(e) => e.isPrimary && (e.currentTarget.setPointerCapture(e.pointerId), add(e))}
      onPointerMove={(e) => e.isPrimary && points.current.length > 0 && add(e)}
      onPointerUp={end}
      onPointerCancel={end}
    >
      {now && <PenArt lines={[{ c: colour, w: width, d: now }]} />}
    </div>
  )
}

const small = 'grid size-11 shrink-0 place-items-center rounded-[10px] bg-white/15'
/** Colours, width and "take the last line away". */
export function PenBar({ lines, colour, width, onColour, onWidth, onUndo }: { lines: PenLine[]; colour: string; width: 1 | 2 | 3; onColour: (c: string) => void; onWidth: (w: 1 | 2 | 3) => void; onUndo: () => void }) {
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto">
      {Object.entries(TEXT_COLOURS).map(([c, hex]) => (
        <button key={c} type="button" aria-label={t(`Colour ${c}`)} aria-pressed={colour === c} onClick={() => onColour(c)} className={`${small} ${colour === c ? 'ring-2 ring-white' : ''}`}><span className="size-6 rounded-full border border-white" style={{ background: hex }} /></button>
      ))}
      <button type="button" className={small} aria-label={t('Thickness of the pen: {n} of 3', { n: width })} onClick={() => onWidth(((width % 3) + 1) as 1 | 2 | 3)}><span className="rounded-full bg-white" style={{ width: width * 5, height: width * 5 }} /></button>
      <button type="button" className={`${small} ml-auto disabled:opacity-40`} disabled={!lines.length} aria-label={t('Take the last line away')} onClick={onUndo}><Undo2 size={18} aria-hidden /></button>
    </div>
  )
}
export const penFull = (lines: PenLine[]) => lines.length >= 60 || penSize(lines) > PEN_ROOM

const dhakaDay = () => new Date(Date.now() + 6 * 3_600_000).toISOString().slice(0, 10)
/** Poll, question, countdown, and the question of the day. */
export function AskBar({ overlays, onAdd }: { overlays: Overlay[]; onAdd: (o: Overlay) => void }) {
  const has = (k: Overlay['t']) => overlays.some((o) => o.t === k)
  const kinds = [
    ['poll', 'Poll', ChartColumn, { v: '', o: ['', ''] }],
    ['question', 'Question', MessageCircleQuestion, { v: '' }],
    ['countdown', 'Countdown', Hourglass, { v: '', a: '' }],
  ] as const
  const today = promptOf(dhakaDay())
  const button = 'flex h-12 items-center justify-center gap-2 rounded-[12px] bg-white/15 px-2 text-sm disabled:opacity-40'
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2">
        {kinds.map(([k, label, Icon, start]) => (
          <button key={k} type="button" disabled={has(k)} className={button} onClick={() => onAdd({ t: k, x: 0.5, y: 0.45, s: 1, ...start, ...('o' in start ? { o: [...start.o] } : {}) } as Overlay)}><Icon size={17} aria-hidden /> {t(label)}</button>
        ))}
      </div>
      <button type="button" className={`${button} w-full justify-start text-left`} onClick={() => onAdd({ t: 'text', v: t(today).slice(0, 100), x: 0.5, y: 0.2, s: 1.2, c: 'white', f: 'label' })}>
        <Quote size={17} aria-hidden className="shrink-0" /> <span className="min-w-0"><span className="text-white/75">{t('Today:')}</span> {t(today)}</span>
      </button>
    </div>
  )
}

const field = 'h-11 w-full min-w-0 rounded-[10px] bg-white/15 px-3 text-[16px] text-white placeholder:text-white/60'
/** The words of the chosen card. */
export function AskFields({ o, onChange }: { o: Overlay; onChange: (p: Partial<Overlay>) => void }) {
  const answers = o.o ?? []
  const [day, time] = (o.a ?? '').split('T')
  // the day and the time are chosen one after the other; `a` is only whole when both are there
  const when = (d: string, h: string) => onChange({ a: `${d}T${h}` })
  return (
    <div className="space-y-2">
      <input value={o.v ?? ''} maxLength={o.t === 'countdown' ? 40 : 100} onChange={(e) => onChange({ v: e.target.value })} placeholder={o.t === 'countdown' ? t('What are you counting down to?') : t('Your question')} aria-label={o.t === 'countdown' ? t('Name of the countdown') : t('Your question')} className={field} />
      {o.t === 'poll' && (
        <div className="grid grid-cols-2 gap-2">
          {answers.map((a, i) => (
            <span key={i} className="relative">
              <input value={a} maxLength={40} onChange={(e) => onChange({ o: answers.map((x, n) => (n === i ? e.target.value : x)) })} placeholder={t('Answer {n}', { n: i + 1 })} aria-label={t('Answer {n}', { n: i + 1 })} className={`${field} ${answers.length > 2 ? 'pr-11!' : ''}`} />
              {answers.length > 2 && <button type="button" aria-label={t('Remove answer {n}', { n: i + 1 })} onClick={() => onChange({ o: answers.filter((_, n) => n !== i) })} className="absolute inset-y-0 right-0 grid w-11 place-items-center"><X size={16} aria-hidden /></button>}
            </span>
          ))}
          {answers.length < 4 && <button type="button" onClick={() => onChange({ o: [...answers, ''] })} className="flex h-11 items-center justify-center gap-1.5 rounded-[10px] bg-white/15 text-sm"><Plus size={16} aria-hidden /> {t('Answer')}</button>}
        </div>
      )}
      {o.t === 'countdown' && (
        <div className="grid grid-cols-[1fr_7rem] gap-2 rounded-[12px] bg-surface p-2 text-ink-900">
          <DateBoxes label={t('Day')} value={day ?? ''} onChange={(d) => when(d, time ?? '')} />
          <input type="time" value={time ?? ''} onChange={(e) => when(day ?? '', e.target.value)} aria-label={t('Time')} className="hairline h-12 rounded-[10px] bg-surface px-2 text-[16px]" />
        </div>
      )}
    </div>
  )
}
