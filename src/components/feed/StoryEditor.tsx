// Full-screen story editor, opened after picking photos or a video from the phone (or the camera). One story
// per file. Words, stickers, filters, a place, tags and an event; then the AI check, like every post.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRightLeft, Camera, CircleQuestionMark, PenLine as Pen, RotateCcw, RotateCw, ImagePlus, LayoutTemplate, Minus, Palette, Plus, Split, Sticker, Trash2, Type, Volume2, VolumeX, Wand2, X } from 'lucide-react'
import { extrasReady } from '../../lib/feed'
import { postLater } from '../../lib/posting'
import { FILTERS, STICKERS, STYLES, TEXT_COLOURS, clampOverlay, filterCss, overlayProblem, type Overlay, type PostEvent } from '../../lib/extras'
import { COLOURS, cellsFrom, collageFile, zoomTo, type Collage } from '../../lib/collage'
import { LAYOUTS, MAX_IN_LAYOUT, type LayoutId } from '../../lib/shapes'
import { pickTypes } from '../../lib/media'
import { Button } from '../ui'
import { AudiencePick, useAudience } from './AudiencePick'
import { Attach, type Attached } from './Attach'
import { CollageStage } from './CollageStage'
import { LookIcon } from './MediaLook'
import { isLive } from './StoryLive'
import { STICKER_ART, StoryStage } from './StoryStage'
import { AskBar, AskFields, PenBar, PenLayer, penFull } from './StoryTools'
import { EmojiPicker } from '../tour/EmojiPicker'
import { supabase } from '../../lib/supabase'
import { t as tr } from '../../lib/i18n'

// several photos on one sheet: `parts` are the photos, `sheet` how they lie on it
type Item = Attached & { file: File; url: string; caption: string; parts?: File[]; sheet?: Collage }
const item = (file: File): Item => ({ file, url: URL.createObjectURL(file), caption: '', extras: { overlays: [] }, tagged: [] })
type Tool = '' | 'text' | 'sticker' | 'pen' | 'ask' | 'filter' | 'layout' | 'more'
/** why a picked file cannot be a story, or null */
const storyProblem = (f: File) => (/^(image|video)\//.test(f.type) ? null : 'Use a photo or a video.')
const isPhoto = (i: Item) => !i.sheet && i.file.type.startsWith('image/')

export function StoryEditor({ files, me, event, onClose }: {
  files: File[]
  me: string
  event?: PostEvent // something from the app that this story shares: its button shows under the story
  onClose: () => void
}) {
  const [items, setItems] = useState<Item[]>(() => files.map((f) => ({ ...item(f), extras: { overlays: [], ...(event ? { event } : {}) } })))
  const [at, setAt] = useState(0)
  const [selected, setSelected] = useState(-1)
  // two or more photos: the layouts are offered straight away
  const [tool, setTool] = useState<Tool>(() => (files.filter((f) => f.type.startsWith('image/')).length > 1 ? 'layout' : ''))
  const [cell, setCell] = useState(-1) // the chosen photo on a sheet
  const seen = useAudience()
  const [ready, setReady] = useState(false)
  const [pen, setPen] = useState<{ c: string; w: 1 | 2 | 3 }>({ c: 'coral', w: 2 })
  const [streak, setStreak] = useState<{ days: number; today: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const camera = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLInputElement>(null)
  const cur = items[Math.min(at, items.length - 1)]
  useEffect(() => void extrasReady().then(setReady), [])
  useEffect(() => void supabase.rpc('story_streak').then(({ data }) => data && setStreak(data)), [])
  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => void (document.body.style.overflow = '')
  }, [])

  const film = cur?.file.type.startsWith('video/') && !cur.sheet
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
  const drawn = overlays.find((o) => o.t === 'pen')?.p ?? []
  const setDrawn = (p: typeof drawn) => {
    const rest = overlays.filter((o) => o.t !== 'pen')
    setOverlays(p.length ? [...rest, { t: 'pen', x: 0.5, y: 0.5, s: 1, p }] : rest)
  }
  /** away with it; tagged people and the event leave the story too */
  function drop(i: number) {
    const o = overlays[i]
    patch((x) => ({ ...x, tagged: o?.t === 'people' ? [] : x.tagged, extras: { ...x.extras, event: o?.t === 'event' ? undefined : x.extras.event, overlays: overlays.filter((_, n) => n !== i) } }))
    setSelected(-1)
  }

  const photos = items.filter(isPhoto)
  const setSheet = (p: Partial<Collage>) => patch((i) => ({ ...i, sheet: { ...i.sheet!, ...p } }))
  async function layOut(layout: LayoutId) {
    if (cur?.sheet) return setSheet({ layout })
    const use = [cur, ...photos.filter((i) => i !== cur)].filter(isPhoto).slice(0, MAX_IN_LAYOUT)
    setBusy(true)
    try {
      const sheet = { layout, cells: await cellsFrom(use.map((i) => i.file)), colour: COLOURS[0] }
      setItems((l) => [{ ...use[0], parts: use.map((i) => i.file), sheet }, ...l.filter((i) => !use.includes(i))])
      setAt(0)
      setCell(-1)
      setNote('')
    } catch {
      setNote(tr('One of the photos could not be opened. Use a JPG or PNG photo.'))
    }
    setBusy(false)
  }
  function takeApart() {
    cur.sheet?.cells.forEach((c) => c.picture.close())
    setItems((l) => [...(cur.parts ?? []).map(item), ...l.filter((i) => i !== cur)])
    setAt(0)
  }
  /** put more photos on the sheet, or next to the one that is there */
  async function addPhotos(list: FileList | null) {
    const more = Array.from(list ?? []).filter((f) => f.type.startsWith('image/'))
    if (gallery.current) gallery.current.value = ''
    if (!more.length) return
    if (!cur?.sheet) return setItems((l) => [...l, ...more.map(item)].slice(0, 10))
    const room = more.slice(0, MAX_IN_LAYOUT - cur.sheet.cells.length)
    try {
      const cells = await cellsFrom(room)
      patch((i) => ({ ...i, parts: [...(i.parts ?? []), ...room], sheet: { ...i.sheet!, cells: [...i.sheet!.cells, ...cells] } }))
    } catch {
      setNote(tr('One of the photos could not be opened. Use a JPG or PNG photo.'))
    }
  }
  /** the chosen photo and the next one change places */
  function swap() {
    const n = (cell + 1) % cur.sheet!.cells.length
    const cells = [...cur.sheet!.cells]
    ;[cells[cell], cells[n]] = [cells[n], cells[cell]]
    setSheet({ cells })
    setCell(n)
  }

  // tags or an event also appear on the picture, where they can be moved
  function attach(a: Attached) {
    let next = a.extras.overlays ?? []
    const want = { people: a.tagged.length > 0, event: Boolean(a.extras.event) }
    ;(['people', 'event'] as const).forEach((t, n) => {
      const has = next.some((o) => o.t === t)
      if (want[t] && !has) next = [...next, { t, x: 0.5, y: 0.7 + n * 0.08, s: 1 }]
      if (!want[t] && has) next = next.filter((o) => o.t !== t)
    })
    setSelected(-1)
    // a new song takes the place of the video's own sound; the button on the video brings that back
    const song = Boolean(a.extras.song)
    const mute = song === Boolean(cur.extras.song) ? a.extras.mute : (song && film) || undefined
    patch((i) => ({ ...i, tagged: a.tagged, extras: { ...a.extras, mute, overlays: next } }))
  }

  function more(list: FileList | null) {
    for (const f of Array.from(list ?? [])) {
      const bad = storyProblem(f)
      if (bad) setNote(tr(bad))
      else setItems((l) => [...l, item(f)].slice(0, 10))
    }
  }

  /** hands the stories over and closes: they are sent in the background, one after the other (lib/posting.ts) */
  function share() {
    for (const [n, i] of items.entries()) {
      const bad = (i.extras.overlays ?? []).findIndex((o) => overlayProblem(o))
      if (bad >= 0) return (setAt(n), setSelected(bad), setTool(''), setNote(tr(overlayProblem(i.extras.overlays![bad])!)))
    }
    for (const { sheet, file, extras, tagged, caption } of items) {
      const words = (extras.overlays ?? []).filter((o) => o.t !== 'text' || o.v?.trim()).map((o) => (o.t === 'poll' ? { ...o, o: o.o!.filter((x) => x.trim()) } : o))
      const places = [...new Set(words.flatMap((o) => (o.t === 'location' && o.v ? [o.v] : [])))].join(' · ')
      postLater({ circle: seen.circleId, body: ready ? '' : caption, audience: seen.value.audience, files: sheet ? async () => [await collageFile(sheet)] : [file], me, story: true, extras: { ...extras, location: places || undefined, overlays: words.length ? words : undefined }, tagged })
    }
    onClose()
  }

  const bar = (id: Tool, label: string, Icon: typeof Type, onClick?: () => void) => (
    <button type="button" aria-pressed={tool === id} onClick={onClick ?? (() => (setTool(tool === id ? '' : id), setSelected(-1)))} className={`flex min-h-11 min-w-[50px] flex-1 shrink-0 flex-col items-center justify-center gap-0.5 rounded-[10px] text-xs whitespace-nowrap ${tool === id ? 'bg-white/20' : ''}`}>
      <Icon size={18} aria-hidden /> {label}
    </button>
  )
  const small = 'grid size-11 shrink-0 place-items-center rounded-[10px] bg-white/15'

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={tr('New story')} className="fixed inset-0 z-[2000] flex flex-col gap-2 bg-black px-3 pt-[calc(8px+env(safe-area-inset-top))] pb-[calc(10px+env(safe-area-inset-bottom))] text-white">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onClose} aria-label={tr('Close without sharing')} className={small}><X size={20} aria-hidden /></button>
        <p className="text-sm font-semibold">{tr('New story{v1}', { v1: items.length > 1 ? tr(' ({v1} of {length})', { v1: at + 1, length: items.length }) : '' })}</p>
        <input ref={camera} type="file" accept={pickTypes()} capture="environment" hidden onChange={(e) => more(e.target.files)} />
        <button type="button" onClick={() => camera.current?.click()} aria-label={tr('Take another with the camera')} className={small}><Camera size={20} aria-hidden /></button>
      </div>

      <div className="min-h-0 flex-1">
        <StoryStage key={cur.url} url={cur.url} video={film} muted={cur.extras.mute || tool === 'more'} onFit={(fit) => patch((i) => ({ ...i, extras: { ...i.extras, fit } }))} art={cur.sheet && <CollageStage value={cur.sheet} chosen={cell} onChoose={(i) => (setCell(i), setSelected(-1))} onCell={(i, c) => setSheet({ cells: cur.sheet!.cells.map((x, n) => (n === i ? c : x)) })} filter={filterCss(cur.extras.filter)} />} extras={cur.extras} tagged={cur.tagged} selected={selected} onSelect={setSelected} onDrag={change} onBin={drop} over={tool === 'pen' && !penFull(drawn) && <PenLayer colour={pen.c} width={pen.w} onLine={(l) => setDrawn([...drawn, l])} />}>
          {film && (
            <button type="button" role="switch" aria-checked={!cur.extras.mute} aria-label={tr('Sound of the video')} onClick={() => (patch((i) => ({ ...i, extras: { ...i.extras, mute: i.extras.mute ? undefined : true } })), setNote(cur.extras.mute ? tr('People hear what your camera recorded.') : tr('The sound is taken out before the video is sent. Nobody can hear it.')))}>
              {cur.extras.mute ? <VolumeX size={20} aria-hidden /> : <Volume2 size={20} aria-hidden />}
            </button>
          )}
        </StoryStage>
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

      {sel && sel.t !== 'pen' && tool !== 'pen' && (
        <div className="space-y-2">
        {isLive(sel) && <AskFields key={sel.t} o={sel} onChange={(p) => change(selected, p)} />}
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <button type="button" className={small} aria-label={tr('Smaller')} onClick={() => change(selected, { s: sel.s - 0.2 })}><Minus size={18} aria-hidden /></button>
          <button type="button" className={small} aria-label={tr('Bigger')} onClick={() => change(selected, { s: sel.s + 0.2 })}><Plus size={18} aria-hidden /></button>
          <button type="button" className={small} aria-label={tr('Turn left')} onClick={() => change(selected, { r: (sel.r ?? 0) - 15 })}><RotateCcw size={18} aria-hidden /></button>
          <button type="button" className={small} aria-label={tr('Turn right')} onClick={() => change(selected, { r: (sel.r ?? 0) + 15 })}><RotateCw size={18} aria-hidden /></button>
          {sel.t === 'text' && (
            <>
              <button type="button" className="h-11 min-w-16 shrink-0 rounded-[10px] bg-white/15 px-2 text-sm" aria-label={tr('Way of writing')} onClick={() => change(selected, { f: STYLES[(STYLES.findIndex((f) => f.id === (sel.f ?? 'plain')) + 1) % STYLES.length].id })}>{tr(STYLES.find((f) => f.id === (sel.f ?? 'plain'))!.label)}</button>
              <button type="button" className={small} aria-label={tr('Change colour')} onClick={() => { const c = Object.keys(TEXT_COLOURS); change(selected, { c: c[(c.indexOf(sel.c ?? 'white') + 1) % c.length] }) }}>
                <span className="size-5 rounded-full border border-white" style={{ background: TEXT_COLOURS[sel.c ?? 'white'] }} />
              </button>
            </>
          )}
          <button type="button" className={`${small} ml-auto`} aria-label={tr('Remove')} onClick={() => drop(selected)}><Trash2 size={18} aria-hidden /></button>
        </div>
        {sel.t === 'text' && <input value={sel.v ?? ''} maxLength={100} autoFocus onChange={(e) => change(selected, { v: e.target.value })} placeholder={tr('Type here')} aria-label={tr('Words')} className="h-11 w-full rounded-[10px] bg-white/15 px-3 text-[16px] text-white placeholder:text-white/60" />}
        </div>
      )}
      {tool === 'pen' && <PenBar lines={drawn} colour={pen.c} width={pen.w} onColour={(c) => setPen({ ...pen, c })} onWidth={(w) => setPen({ ...pen, w })} onUndo={() => setDrawn(drawn.slice(0, -1))} />}
      {tool === 'ask' && <AskBar overlays={overlays} onAdd={(o) => (add(o), setTool(''))} />}

      {tool === 'layout' && (
        <div className="space-y-2">
          <input ref={gallery} type="file" accept="image/heic,image/heif,image/*" multiple hidden onChange={(e) => void addPhotos(e.target.files)} />
          {photos.length < 2 && !cur.sheet ? (
            <button type="button" onClick={() => gallery.current?.click()} className="flex h-12 w-full items-center justify-center gap-2 rounded-[12px] bg-white/15 text-sm"><ImagePlus size={18} aria-hidden /> {tr('Add photos to put several on one story')}</button>
          ) : (
            <div className="flex gap-2 overflow-x-auto" role="radiogroup" aria-label={tr('Layout')}>
              <button type="button" role="radio" aria-checked={!cur.sheet} disabled={busy} onClick={() => cur.sheet && takeApart()} className={`flex h-[68px] w-[68px] shrink-0 flex-col items-center justify-center gap-1 rounded-[12px] text-xs ${cur.sheet ? 'bg-white/15' : 'bg-white/30'}`}><Split size={22} aria-hidden /> {tr('Separate')}</button>
              {LAYOUTS.map((l) => (
                <button key={l.id} type="button" role="radio" aria-checked={cur.sheet?.layout === l.id} disabled={busy} onClick={() => void layOut(l.id)} className={`flex h-[68px] w-[68px] shrink-0 flex-col items-center justify-center gap-1 rounded-[12px] text-xs ${cur.sheet?.layout === l.id ? 'bg-white/30' : 'bg-white/15'}`}>
                  <LookIcon look={l.id} count={cur.sheet?.cells.length ?? Math.min(MAX_IN_LAYOUT, photos.length)} tall={16 / 9} size={34} /> {tr(l.label)}
                </button>
              ))}
            </div>
          )}
          {cur.sheet && (
            <div className="flex items-center gap-2">
              {cell >= 0 && cur.sheet.cells[cell] ? (
                <>
                  <button type="button" className={small} aria-label={tr('Smaller')} onClick={() => setSheet({ cells: cur.sheet!.cells.map((c, n) => (n === cell ? zoomTo(c, c.zoom - 0.2) : c)) })}><Minus size={18} aria-hidden /></button>
                  <button type="button" className={small} aria-label={tr('Bigger')} onClick={() => setSheet({ cells: cur.sheet!.cells.map((c, n) => (n === cell ? zoomTo(c, c.zoom + 0.2) : c)) })}><Plus size={18} aria-hidden /></button>
                  <button type="button" className={small} aria-label={tr('Change places with the next photo')} onClick={swap}><ArrowRightLeft size={18} aria-hidden /></button>
                </>
              ) : (
                <p className="min-w-0 flex-1 text-xs leading-5 text-white/80">{tr('Tap a photo to move it or make it bigger.')}</p>
              )}
              <button type="button" className={`${small} ml-auto`} aria-label={tr('Change the colour of the lines')} onClick={() => setSheet({ colour: COLOURS[(COLOURS.indexOf(cur.sheet!.colour) + 1) % COLOURS.length] })}><Palette size={18} aria-hidden /></button>
              {cur.sheet.cells.length < MAX_IN_LAYOUT && <button type="button" className={small} aria-label={tr('Add more photos')} onClick={() => gallery.current?.click()}><ImagePlus size={18} aria-hidden /></button>}
            </div>
          )}
        </div>
      )}
      {tool === 'sticker' && (
        <div className="max-h-[34dvh] space-y-2 overflow-y-auto">
        <div className="flex flex-wrap gap-2">
          {STICKERS.map((id) => {
            const s = STICKER_ART[id]
            return <button key={id} type="button" onClick={() => (add({ t: 'sticker', v: id, x: 0.5, y: 0.35, s: 1 }), setTool(''))} className="flex h-11 shrink-0 items-center gap-1.5 rounded-[10px] bg-white/15 px-3 text-sm"><s.icon size={16} aria-hidden /> {tr(s.word)}</button>
          })}
        </div>
        <div className="rounded-[14px] bg-surface p-2 text-ink-900"><EmojiPicker onPick={(e) => (add({ t: 'text', v: e, x: 0.5, y: 0.4, s: 2.4 }), setTool(''))} /></div>
        </div>
      )}
      {tool === 'filter' && (
        <div className="flex gap-2 overflow-x-auto">
          {FILTERS.map((f) => <button key={f.id} type="button" aria-pressed={(cur.extras.filter ?? '') === f.id} onClick={() => patch((i) => ({ ...i, extras: { ...i.extras, filter: f.id || undefined } }))} className={`h-11 shrink-0 rounded-[10px] px-3 text-sm ${(cur.extras.filter ?? '') === f.id ? 'bg-white text-black' : 'bg-white/15'}`}>{tr(f.label)}</button>)}
        </div>
      )}
      {tool === 'more' && (
        <div className="max-h-[36dvh] overflow-y-auto rounded-[14px] bg-surface p-2 text-ink-900">
          <Attach value={cur} onChange={attach} longest={15} onPlace={(name) => (add({ t: 'location', v: name.slice(0, 80), x: 0.5, y: 0.25 + 0.09 * overlays.filter((o) => o.t === 'location').length, s: 1 }), setTool(''), setNote(tr('Drag the place onto its photo. You can add more places.')))} />
        </div>
      )}

      {ready ? (
        <div className="flex overflow-x-auto">
          {bar('text', tr('Text'), Type, () => (add({ t: 'text', v: '', x: 0.5, y: 0.5, s: 1.4, c: 'white' }), setTool('')))}
          {bar('sticker', tr('Stickers'), Sticker)}
          {bar('pen', tr('Draw'), Pen)}
          {bar('ask', tr('Ask'), CircleQuestionMark)}
          {bar('filter', tr('Filters'), Wand2)}
          {(cur.sheet || isPhoto(cur)) && bar('layout', tr('Layout'), LayoutTemplate)}
          {bar('more', tr('More'), Plus)}
        </div>
      ) : (
        <input value={cur.caption} maxLength={200} onChange={(e) => patch((i) => ({ ...i, caption: e.target.value }))} placeholder={tr('Add a few words (optional)')} aria-label={tr('Words on your story')} className="h-11 rounded-[10px] bg-white/15 px-3 text-[16px] text-white placeholder:text-white/60" />
      )}

      <div className="flex gap-2">
        <AudiencePick dark value={seen.value} onChange={seen.change} />
        <Button className="shrink-0 px-6!" busy={busy} onClick={share}>{tr('Share')}</Button>
      </div>
      {streak && streak.days > 0 && <Streak days={streak.days} today={streak.today} />}
      <p role="status" className="text-center text-xs text-white/70">{note || (penFull(drawn) && tool === 'pen' ? tr('The drawing is full. Take a line away to go on.') : tr('Haatmilao AI checks stories before others see them.'))}</p>
    </div>,
    document.body,
  )
}

/** Seven marks: one for each day in a row with a story. */
function Streak({ days, today }: { days: number; today: boolean }) {
  const full = days % 7 || 7
  return (
    <p className="flex items-center justify-center gap-2 text-xs text-white/85">
      <span className="flex gap-1" aria-hidden>{Array.from({ length: 7 }, (_, i) => <span key={i} className={`h-1.5 w-4 rounded-[2px] ${i < full ? 'bg-[#ffc23d]' : 'bg-white/25'}`} />)}</span>
      {today ? (days === 1 ? tr('Day 1 with a story') : tr('{n} days in a row with a story', { n: days })) : tr('Share today and it is {n} days in a row', { n: days + 1 })}
    </p>
  )
}
