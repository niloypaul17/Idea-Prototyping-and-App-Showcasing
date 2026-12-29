// Stickers, words, a drawing and a filter on one photo or video of a post, over the whole screen. The file itself is not
// touched: what is placed is kept beside it (Dress in lib/extras.ts) and can be changed later.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { PenLine as Pen, Sticker, Type, Wand2, X } from 'lucide-react'
import { clampOverlay, type Dress, type Overlay } from '../../lib/extras'
import { t } from '../../lib/i18n'
import { Button } from '../ui'
import { FilterRow, StickerTray, ThingBar, ToolButton } from './EditTools'
import type { Shown } from './MediaLook'
import { StoryStage } from './StoryStage'
import { PenBar, PenLayer, penFull } from './StoryTools'

type Tool = '' | 'sticker' | 'pen' | 'filter'

/** `filter`: the filter of the whole post, seen when this one has none */
export function MediaEditor({ media, filter, onDone, onClose }: { media: Shown; filter?: string; onDone: (d: Dress) => void; onClose: () => void }) {
  const [dress, setDress] = useState<Dress>(media.dress ?? {})
  const [selected, setSelected] = useState(-1)
  const [tool, setTool] = useState<Tool>('')
  const [pen, setPen] = useState<{ c: string; w: 1 | 2 | 3 }>({ c: 'coral', w: 2 })
  const [note, setNote] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const things = dress.overlays ?? []
  const sel = things[selected]
  const drawn = things.find((o) => o.t === 'pen')?.p ?? []
  const put = (overlays: Overlay[]) => setDress((d) => ({ ...d, overlays }))
  const change = (i: number, p: Partial<Overlay>) => put(things.map((o, n) => (n === i ? clampOverlay({ ...o, ...p }) : o)))
  const drop = (i: number) => (put(things.filter((_, n) => n !== i)), setSelected(-1))
  const setDrawn = (p: typeof drawn) => put([...things.filter((o) => o.t !== 'pen'), ...(p.length ? [{ t: 'pen', x: 0.5, y: 0.5, s: 1, p } as Overlay] : [])])
  function add(o: Overlay) {
    if (things.length >= 12) return setNote(t('That is enough for one photo.'))
    put([...things, o])
    setSelected(things.length)
    setTool('')
  }
  const pick = (id: Tool) => (setTool(tool === id ? '' : id), setSelected(-1))

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    box.current?.focus()
    // Escape closes this one, not the sheet under it
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && (e.stopImmediatePropagation(), onClose())
    window.addEventListener('keydown', onKey, true)
    return () => (window.removeEventListener('keydown', onKey, true), before?.focus())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return createPortal(
    <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={media.kind === 'video' ? t('Edit video') : t('Edit photo')} className="fixed inset-0 z-[2000] flex flex-col gap-2 bg-black px-4 pt-[calc(8px+env(safe-area-inset-top))] pb-[calc(10px+env(safe-area-inset-bottom))] text-white outline-none">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onClose} aria-label={t('Close without saving')} className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/15"><X size={20} aria-hidden /></button>
        <p className="text-sm font-semibold">{media.kind === 'video' ? t('Edit video') : t('Edit photo')}</p>
        <Button className="h-11! px-4! text-sm!" onClick={() => (onDone({ filter: dress.filter, overlays: things.filter((o) => o.t !== 'text' || o.v?.trim()) }), onClose())}>{t('Done')}</Button>
      </div>
      <div className="min-h-0 flex-1">
        <StoryStage natural url={media.url!} pieces={media.pieces} video={media.kind === 'video'} muted extras={{ filter: dress.filter ?? filter, overlays: things }} selected={selected} onSelect={setSelected} onDrag={change} onBin={drop} onBroken={() => setNote(t('This browser cannot show this file, but you can still post it.'))} over={tool === 'pen' && !penFull(drawn) && <PenLayer colour={pen.c} width={pen.w} onLine={(l) => setDrawn([...drawn, l])} />} />
      </div>
      {sel && sel.t !== 'pen' && tool !== 'pen' && <div className="space-y-2"><ThingBar o={sel} onChange={(p) => change(selected, p)} onRemove={() => drop(selected)} /></div>}
      {tool === 'pen' && <PenBar lines={drawn} colour={pen.c} width={pen.w} onColour={(c) => setPen({ ...pen, c })} onWidth={(w) => setPen({ ...pen, w })} onUndo={() => setDrawn(drawn.slice(0, -1))} />}
      {tool === 'sticker' && <StickerTray onAdd={add} />}
      {tool === 'filter' && <FilterRow value={dress.filter} onChange={(f) => setDress((d) => ({ ...d, filter: f }))} />}
      <div className="flex overflow-x-auto">
        <ToolButton on={false} label={t('Text')} icon={Type} onClick={() => add({ t: 'text', v: '', x: 0.5, y: 0.5, s: 1.4, c: 'white' })} />
        <ToolButton on={tool === 'sticker'} label={t('Stickers')} icon={Sticker} onClick={() => pick('sticker')} />
        <ToolButton on={tool === 'pen'} label={t('Draw')} icon={Pen} onClick={() => pick('pen')} />
        <ToolButton on={tool === 'filter'} label={t('Filters')} icon={Wand2} onClick={() => pick('filter')} />
      </div>
      <p role="status" className="min-h-4 text-center text-xs text-white/70">{note || (tool === 'pen' && penFull(drawn) ? t('The drawing is full. Take a line away to go on.') : '')}</p>
    </div>,
    document.body,
  )
}
