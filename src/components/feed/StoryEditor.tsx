// Full-screen story editor, opened after picking photos or a video from the phone (or the camera). One story
// per file. Words, stickers, filters, a place, tags and an event; then the AI check, like every post.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Camera, Minus, Plus, Sticker, Trash2, Type, Wand2, X } from 'lucide-react'
import { AUDIENCES, createPost, extrasReady, scan, type Audience } from '../../lib/feed'
import { FILTERS, STICKERS, TEXT_COLOURS, clampOverlay, type Overlay } from '../../lib/extras'
import { pickTypes } from '../../lib/media'
import { errorText } from '../../lib/supabase'
import { Button } from '../ui'
import { Attach, type Attached } from './Attach'
import { STICKER_ART, StoryStage } from './StoryStage'
import { num, t as tr } from '../../lib/i18n'

type Item = Attached & { file: File; url: string; caption: string }
const item = (file: File): Item => ({ file, url: URL.createObjectURL(file), caption: '', extras: { overlays: [] }, tagged: [] })
type Tool = '' | 'text' | 'sticker' | 'filter' | 'more'

export function StoryEditor({ files, circle, me, problem, onClose, onDone }: {
  files: File[]
  circle: string
  me: string
  problem: (f: File) => Promise<string | null>
  onClose: () => void
  onDone: () => void
}) {
  const [items, setItems] = useState<Item[]>(() => files.map(item))
  const [at, setAt] = useState(0)
  const [selected, setSelected] = useState(-1)
  const [tool, setTool] = useState<Tool>('')
  const [audience, setAudience] = useState<Audience>('community')
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [done, setDone] = useState(false)
  const camera = useRef<HTMLInputElement>(null)
  const cur = items[Math.min(at, items.length - 1)]
  useEffect(() => void extrasReady().then(setReady), [])
  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => void (document.body.style.overflow = '')
  }, [])

  const patch = (fn: (i: Item) => Item) => setItems((l) => l.map((x, n) => (n === at ? fn(x) : x)))
  const overlays = cur?.extras.overlays ?? []
  const setOverlays = (next: Overlay[]) => patch((i) => ({ ...i, extras: { ...i.extras, overlays: next } }))
  const add = (o: Overlay) => {
    if (overlays.length >= 12) return setNote(tr('That is enough for one story.'))
    setOverlays([...overlays, o])
    setSelected(overlays.length)
  }
  const change = (i: number, p: Partial<Overlay>) => setOverlays(overlays.map((o, n) => (n === i ? clampOverlay({ ...o, ...p }) : o)))
  const sel = overlays[selected]

  // a chosen place, tags or event also appear on the picture, where they can be moved
  function attach(a: Attached) {
    let next = a.extras.overlays ?? []
    const want = { location: Boolean(a.extras.location), people: a.tagged.length > 0, event: Boolean(a.extras.event) }
    ;(['location', 'people', 'event'] as const).forEach((t, n) => {
      const has = next.some((o) => o.t === t)
      if (want[t] && !has) next = [...next, { t, x: 0.5, y: 0.7 + n * 0.08, s: 1 }]
      if (!want[t] && has) next = next.filter((o) => o.t !== t)
    })
    setSelected(-1)
    patch((i) => ({ ...i, tagged: a.tagged, extras: { ...a.extras, overlays: next } }))
  }

  async function more(list: FileList | null) {
    for (const f of Array.from(list ?? [])) {
      const bad = await problem(f)
      if (bad) setNote(tr(bad))
      else setItems((l) => [...l, item(f)].slice(0, 10))
    }
  }

  async function share() {
    if (busy) return
    setBusy(true)
    setNote('')
    const left = [...items]
    let pending = 0
    let rejected = ''
    try {
      while (left.length) {
        const i = left[0]
        const words = (i.extras.overlays ?? []).filter((o) => o.t !== 'text' || o.v?.trim())
        const r = await createPost({ circle, body: ready ? '' : i.caption, audience, files: [i.file], me, story: true, extras: { ...i.extras, overlays: words.length ? words : undefined }, tagged: i.tagged, onVideo: (share) => setNote(share < 1 ? tr('Getting the video ready… {n}%', { n: num(Math.round(share * 100)) }) : tr('Uploading…')), onCheck: () => setNote(tr('AI is checking, about a minute…')) })
        if (r.status === 'pending') (pending++, void scan(r.id))
        if (r.status === 'rejected') rejected = r.reason
        left.shift()
        setItems([...left])
        setAt(0)
        onDone()
      }
      setNote(rejected ? tr('{rejected} Only you can see that one.', { rejected }) : pending ? tr('Haatmilao AI is busy. Only you see it until it is checked.') : tr('Your story is live for 24 hours.'))
      setDone(true)
    } catch (e) {
      setNote(errorText(e)) // what is left stays in the editor, so you can try again
    }
    setBusy(false)
  }

  const bar = (id: Tool, label: string, Icon: typeof Type, onClick?: () => void) => (
    <button type="button" aria-pressed={tool === id} onClick={onClick ?? (() => setTool(tool === id ? '' : id))} className={`flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-[10px] text-xs ${tool === id ? 'bg-white/20' : ''}`}>
      <Icon size={18} aria-hidden /> {label}
    </button>
  )
  const small = 'grid size-11 shrink-0 place-items-center rounded-[10px] bg-white/15'

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={tr('New story')} className="fixed inset-0 z-[2000] flex flex-col gap-2 bg-black px-3 pt-[calc(8px+env(safe-area-inset-top))] pb-[calc(10px+env(safe-area-inset-bottom))] text-white">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onClose} aria-label={tr('Close without sharing')} className={small}><X size={20} aria-hidden /></button>
        <p className="text-sm font-semibold">{done ? tr('Story') : tr('New story{v1}', { v1: items.length > 1 ? tr(' ({v1} of {length})', { v1: at + 1, length: items.length }) : '' })}</p>
        <input ref={camera} type="file" accept={pickTypes()} capture="environment" hidden onChange={(e) => void more(e.target.files)} />
        <button type="button" onClick={() => camera.current?.click()} aria-label={tr('Take another with the camera')} className={small}><Camera size={20} aria-hidden /></button>
      </div>

      {done || !cur ? (
        <div className="grid flex-1 place-content-center gap-4 text-center">
          <p role="status" className="text-base leading-6">{tr(note)}</p>
          <Button onClick={onClose}>{tr('Done')}</Button>
        </div>
      ) : (
        <>
          <div className="min-h-0 flex-1">
            <StoryStage url={cur.url} video={cur.file.type.startsWith('video/')} extras={cur.extras} tagged={cur.tagged} selected={selected} onSelect={setSelected} onDrag={(i, x, y) => change(i, { x, y })} />
          </div>

          {items.length > 1 && (
            <div className="flex gap-2 overflow-x-auto">
              {items.map((i, n) => (
                <button key={i.url} type="button" aria-label={tr('Story {v1}', { v1: n + 1 })} aria-pressed={n === at} onClick={() => (setAt(n), setSelected(-1))} className={`size-11 shrink-0 overflow-hidden rounded-[8px] border-2 ${n === at ? 'border-white' : 'border-transparent'}`}>
                  {i.file.type.startsWith('video/') ? <video src={i.url} muted className="size-full object-cover" /> : <img src={i.url} alt="" className="size-full object-cover" />}
                </button>
              ))}
            </div>
          )}

          {sel && (
            <div className="flex items-center gap-2">
              <button type="button" className={small} aria-label={tr('Smaller')} onClick={() => change(selected, { s: sel.s - 0.2 })}><Minus size={18} aria-hidden /></button>
              <button type="button" className={small} aria-label={tr('Bigger')} onClick={() => change(selected, { s: sel.s + 0.2 })}><Plus size={18} aria-hidden /></button>
              {sel.t === 'text' && (
                <>
                  <input value={sel.v ?? ''} maxLength={100} autoFocus onChange={(e) => change(selected, { v: e.target.value })} placeholder={tr('Type here')} aria-label={tr('Words')} className="h-11 min-w-0 flex-1 rounded-[10px] bg-white/15 px-3 text-[16px] text-white placeholder:text-white/60" />
                  <button type="button" className={small} aria-label={tr('Change colour')} onClick={() => { const c = Object.keys(TEXT_COLOURS); change(selected, { c: c[(c.indexOf(sel.c ?? 'white') + 1) % c.length] }) }}>
                    <span className="size-5 rounded-full border border-white" style={{ background: TEXT_COLOURS[sel.c ?? 'white'] }} />
                  </button>
                </>
              )}
              {(sel.t === 'text' || sel.t === 'sticker') && <button type="button" className={`${small} ml-auto`} aria-label={tr('Remove')} onClick={() => (setOverlays(overlays.filter((_, n) => n !== selected)), setSelected(-1))}><Trash2 size={18} aria-hidden /></button>}
            </div>
          )}

          {tool === 'sticker' && (
            <div className="flex gap-2 overflow-x-auto">
              {STICKERS.map((id) => {
                const s = STICKER_ART[id]
                return <button key={id} type="button" onClick={() => (add({ t: 'sticker', v: id, x: 0.5, y: 0.35, s: 1 }), setTool(''))} className="flex h-11 shrink-0 items-center gap-1.5 rounded-[10px] bg-white/15 px-3 text-sm"><s.icon size={16} aria-hidden /> {s.word}</button>
              })}
            </div>
          )}
          {tool === 'filter' && (
            <div className="flex gap-2 overflow-x-auto">
              {FILTERS.map((f) => <button key={f.id} type="button" aria-pressed={(cur.extras.filter ?? '') === f.id} onClick={() => patch((i) => ({ ...i, extras: { ...i.extras, filter: f.id || undefined } }))} className={`h-11 shrink-0 rounded-[10px] px-3 text-sm ${(cur.extras.filter ?? '') === f.id ? 'bg-white text-black' : 'bg-white/15'}`}>{tr(f.label)}</button>)}
            </div>
          )}
          {tool === 'more' && (
            <div className="max-h-[36dvh] overflow-y-auto rounded-[14px] bg-surface p-2 text-ink-950">
              <Attach value={cur} onChange={attach} />
            </div>
          )}

          {ready ? (
            <div className="flex gap-1">
              {bar('text', 'Text', Type, () => (add({ t: 'text', v: '', x: 0.5, y: 0.5, s: 1.4, c: 'white' }), setTool('')))}
              {bar('sticker', 'Stickers', Sticker)}
              {bar('filter', 'Filters', Wand2)}
              {bar('more', 'Place, tag', Plus)}
            </div>
          ) : (
            <input value={cur.caption} maxLength={200} onChange={(e) => patch((i) => ({ ...i, caption: e.target.value }))} placeholder={tr('Add a few words (optional)')} aria-label={tr('Words on your story')} className="h-11 rounded-[10px] bg-white/15 px-3 text-[16px] text-white placeholder:text-white/60" />
          )}

          <div className="flex gap-2">
            <label className="min-w-0 flex-1">
              <span className="sr-only">{tr('Who can see it')}</span>
              <select value={audience} onChange={(e) => setAudience(e.target.value as Audience)} className="h-12 w-full rounded-[12px] bg-white/15 px-3 text-sm text-white [&>option]:text-black">
                {AUDIENCES.filter((a) => a.id !== 'private').map((a) => <option key={a.id} value={a.id}>{tr(a.label)}</option>)}
              </select>
            </label>
            <Button className="shrink-0 px-6!" busy={busy} onClick={() => void share()}>{tr('Share')}</Button>
          </div>
          <p role="status" className="text-center text-xs text-white/70">{note || tr('Haatmilao AI checks stories before others see them.')}</p>
        </>
      )}
    </div>,
    document.body,
  )
}
