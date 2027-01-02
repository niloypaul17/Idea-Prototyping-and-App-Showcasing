// Full-screen story editor, opened after picking photos or a video from the phone (or the camera). One story
// per file. Words, stickers, filters, a place, tags and an event; then the AI check, like every post.
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRightLeft, Camera, CircleQuestionMark, PenLine as Pen, ImagePlus, LayoutTemplate, Minus, Palette, Plus, Split, Sticker, Type, Volume2, VolumeX, Wand2, X } from 'lucide-react'
import { extrasReady } from '../../lib/feed'
import { postLater } from '../../lib/posting'
import { clampOverlay, filterCss, overlayProblem, type Overlay, type PostEvent } from '../../lib/extras'
import { COLOURS, cellsFrom, collageFile, zoomTo, type Collage } from '../../lib/collage'
import { LAYOUTS, MAX_IN_LAYOUT, type LayoutId } from '../../lib/shapes'
import { pickTypes } from '../../lib/media'
import { Button } from '../ui'
import { AudiencePick, useAudience } from './AudiencePick'
import { Attach, type Attached } from './Attach'
import { CollageStage } from './CollageStage'
import { LookIcon } from './MediaLook'
import { isLive } from './StoryLive'
import { PaperPick } from './Paper'
import { paperFile, paperOf } from '../../lib/papers'
import { FilterRow, StickerTray, ThingBar, ToolButton } from './EditTools'
import { StoryCut } from './StoryCut'
import { StoryStage } from './StoryStage'
import { STORY_SECONDS, secondsOf } from '../../lib/storyCut'
import { AskBar, AskFields, PenBar, PenLayer, penFull } from './StoryTools'
import { CARD, CARD_COLOURS, CARD_LOOKS, shareCard, type CardStyle, type CardWords } from '../../lib/shareCard'
import { errorText, supabase } from '../../lib/supabase'
import { t as tr } from '../../lib/i18n'

// several photos on one sheet: `parts` are the photos, `sheet` how they lie on it
// paper: only words, on this background; the file is the background itself
// seconds: of a video longer than a story may be, and from: where the story starts in it
type Item = Attached & { file: File; url: string; caption: string; seconds?: number; from?: number; parts?: File[]; sheet?: Collage; paper?: string }
const item = (file: File): Item => ({ file, url: URL.createObjectURL(file), caption: '', extras: { overlays: [] }, tagged: [] })
type Tool = '' | 'card' | 'paper' | 'text' | 'sticker' | 'pen' | 'ask' | 'filter' | 'layout' | 'more'
/** why a picked file cannot be a story, or null */
const storyProblem = (f: File) => (/^(image|video)\//.test(f.type) ? null : 'Use a photo or a video.')
const isPhoto = (i: Item) => !i.sheet && !i.paper && i.file.type.startsWith('image/')

export function StoryEditor({ files, me, event, card, paper, onClose }: {
  files: File[]
  me: string
  event?: PostEvent // something from the app that this story shares: its button shows under the story
  card?: CardWords // the first file is a card drawn from these words: its look can be changed
  paper?: string // the file is this background: the story is made of words
  onClose: () => void
}) {
  const [items, setItems] = useState<Item[]>(() => files.map((f) => ({ ...item(f), paper, extras: { overlays: paper ? [{ t: 'text', v: '', x: 0.5, y: 0.45, s: 1.6, c: paperOf(paper)!.ink }] : [], ...(event ? { event } : {}) } })))
  const [at, setAt] = useState(0)
  const [selected, setSelected] = useState(paper ? 0 : -1)
  // two or more photos: the layouts are offered straight away
  const [tool, setTool] = useState<Tool>(() => (card ? 'card' : paper ? 'paper' : files.filter((f) => f.type.startsWith('image/')).length > 1 ? 'layout' : ''))
  const [style, setStyle] = useState<CardStyle>(() => ({ look: 'waves', colour: card ? CARD[card.kind].colour : '' }))
  const drawing = useRef(0)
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

  // which of the videos are too long
  const asked = useRef(new Set<string>())
  useEffect(() => {
    for (const i of items) {
      if (asked.current.has(i.url) || !i.file.type.startsWith('video/')) continue
      asked.current.add(i.url)
      void secondsOf(i.file).then((seconds) => seconds > STORY_SECONDS + 0.5 && setItems((l) => l.map((x) => (x.url === i.url ? { ...x, seconds, from: 0 } : x))), () => undefined)
    }
  }, [items])
  const startAt = useCallback((from: number) => setItems((l) => l.map((x, n) => (n === at ? { ...x, from } : x))), [at])
  const film = cur?.file.type.startsWith('video/') && !cur.sheet
  const patch = (fn: (i: Item) => Item) => setItems((l) => l.map((x, n) => (n === at ? fn(x) : x)))
  const overlays = cur?.extras.overlays ?? []
  const setOverlays = (next: Overlay[]) => patch((i) => ({ ...i, extras: { ...i.extras, overlays: next } }))
  const add = (o: Overlay) => {
    if (overlays.length >= 12) return setNote(tr('That is enough for one story.'))
    setOverlays([...overlays, o])
    setSelected(overlays.length)
  }
  const change = (i: number, p: Partial<Overlay>) => (setNote(''), setOverlays(overlays.map((o, n) => (n === i ? clampOverlay({ ...o, ...p }) : o))))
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

  const cardUrl = useRef(items[0]?.url) // the card among the stories
  const onCard = Boolean(card) && cur?.url === cardUrl.current
  /** the same words in another look; what lies on the card stays */
  async function restyle(p: Partial<CardStyle>) {
    const next = { ...style, ...p }, mine = ++drawing.current, old = cardUrl.current
    setStyle(next)
    try {
      const file = await shareCard(card!, next)
      if (mine !== drawing.current) return // a later choice is on its way
      const url = (cardUrl.current = URL.createObjectURL(file))
      setItems((l) => l.map((i) => (i.url === old ? { ...i, file, url } : i)))
      URL.revokeObjectURL(old)
    } catch (e) {
      setNote(errorText(e))
    }
  }

  /** the same words on another background; words in its black or white change with it */
  async function repaper(id: string) {
    const mine = ++drawing.current, old = cur
    const [before, after] = [paperOf(old.paper)!.ink, paperOf(id)!.ink]
    try {
      const file = await paperFile(id)
      if (mine !== drawing.current) return // a later choice is on its way
      const url = URL.createObjectURL(file)
      setItems((l) => l.map((i) => (i.url === old.url ? { ...i, file, url, paper: id, extras: { ...i.extras, overlays: i.extras.overlays?.map((o) => (o.t === 'text' && (o.c ?? 'white') === before ? { ...o, c: after } : o)) } } : i)))
      URL.revokeObjectURL(old.url)
    } catch (e) {
      setNote(tr(errorText(e)))
    }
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
      if (i.paper && !i.extras.overlays?.some((o) => o.t !== 'text' || o.v?.trim())) return (setAt(n), setNote(tr('Write something first')))
      const bad = (i.extras.overlays ?? []).findIndex((o) => overlayProblem(o))
      if (bad >= 0) return (setAt(n), setSelected(bad), setTool(''), setNote(tr(overlayProblem(i.extras.overlays![bad])!)))
    }
    for (const { sheet, file, from, extras, tagged, caption } of items) {
      const words = (extras.overlays ?? []).filter((o) => o.t !== 'text' || o.v?.trim()).map((o) => (o.t === 'poll' ? { ...o, o: o.o!.filter((x) => x.trim()) } : o))
      const places = [...new Set(words.flatMap((o) => (o.t === 'location' && o.v ? [o.v] : [])))].join(' · ')
      postLater({ circle: seen.circleId, body: ready ? '' : caption, audience: seen.value.audience, files: sheet ? async () => [await collageFile(sheet)] : [file], me, story: true, from: from ?? 0, extras: { ...extras, location: places || undefined, overlays: words.length ? words : undefined }, tagged })
    }
    onClose()
  }

  const bar = (id: Tool, label: string, Icon: typeof Type, onClick?: () => void) => (
    <ToolButton key={id} on={tool === id} label={label} icon={Icon} onClick={onClick ?? (() => (setTool(tool === id ? '' : id), setSelected(-1)))} />
  )
  const small = 'grid size-11 shrink-0 place-items-center rounded-xl bg-white/15'

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={tr('New story')} className="fixed inset-0 z-[2000] flex flex-col gap-2 bg-black px-4 pt-[calc(8px+env(safe-area-inset-top))] pb-[calc(10px+env(safe-area-inset-bottom))] text-white">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onClose} aria-label={tr('Close without sharing')} className={small}><X size={20} aria-hidden /></button>
        <p className="text-sm font-semibold">{tr('New story{v1}', { v1: items.length > 1 ? tr(' ({v1} of {length})', { v1: at + 1, length: items.length }) : '' })}</p>
        <input ref={camera} type="file" accept={pickTypes()} capture="environment" hidden onChange={(e) => more(e.target.files)} />
        <button type="button" onClick={() => camera.current?.click()} aria-label={tr('Take another with the camera')} className={small}><Camera size={20} aria-hidden /></button>
      </div>

      <div className="min-h-0 flex-1">
        <StoryStage key={cur.url} url={cur.url} video={film} span={cur.from === undefined ? undefined : { from: cur.from, len: STORY_SECONDS }} muted={cur.extras.mute || tool === 'more'} onFit={(fit) => patch((i) => ({ ...i, extras: { ...i.extras, fit } }))} art={cur.sheet && <CollageStage value={cur.sheet} chosen={cell} onChoose={(i) => (setCell(i), setSelected(-1))} onCell={(i, c) => setSheet({ cells: cur.sheet!.cells.map((x, n) => (n === i ? c : x)) })} filter={filterCss(cur.extras.filter)} />} extras={cur.extras} tagged={cur.tagged} selected={selected} onSelect={setSelected} onDrag={change} onBin={drop} over={tool === 'pen' && !penFull(drawn) && <PenLayer colour={pen.c} width={pen.w} onLine={(l) => setDrawn([...drawn, l])} />}>
          {film && (
            <button type="button" role="switch" aria-checked={!cur.extras.mute} aria-label={tr('Sound of the video')} onClick={() => (patch((i) => ({ ...i, extras: { ...i.extras, mute: i.extras.mute ? undefined : true } })), setNote(cur.extras.mute ? tr('People hear what your camera recorded.') : tr('The sound is taken out before the video is sent. Nobody can hear it.')))}>
              {cur.extras.mute ? <VolumeX size={20} aria-hidden /> : <Volume2 size={20} aria-hidden />}
            </button>
          )}
        </StoryStage>
      </div>

      {film && cur.seconds && <StoryCut key={`cut:${cur.url}`} file={cur.file} seconds={cur.seconds} from={cur.from ?? 0} onChange={startAt} />}

      {items.length > 1 && (
        <div className="flex gap-2 overflow-x-auto">
          {items.map((i, n) => (
            <button key={i.url} type="button" aria-label={tr('Story {v1}', { v1: n + 1 })} aria-pressed={n === at} onClick={() => (setAt(n), setSelected(-1))} className={`size-11 shrink-0 overflow-hidden rounded-lg border-2 ${n === at ? 'border-white' : 'border-transparent'}`}>
              {i.file.type.startsWith('video/') ? <video src={i.url} muted className="size-full object-cover" /> : <img src={i.url} alt="" className="size-full object-cover" />}
            </button>
          ))}
        </div>
      )}

      {sel && sel.t !== 'pen' && tool !== 'pen' && (
        <div className="space-y-2">
        {isLive(sel) && <AskFields key={sel.t} o={sel} onChange={(p) => change(selected, p)} />}
        <ThingBar o={sel} onChange={(p) => change(selected, p)} onRemove={() => drop(selected)} />
        </div>
      )}
      {tool === 'pen' && <PenBar lines={drawn} colour={pen.c} width={pen.w} onColour={(c) => setPen({ ...pen, c })} onWidth={(w) => setPen({ ...pen, w })} onUndo={() => setDrawn(drawn.slice(0, -1))} />}
      {tool === 'ask' && <AskBar overlays={overlays} onAdd={(o) => (add(o), setTool(''))} />}

      {tool === 'card' && onCard && (
        <div className="space-y-2">
          <div className="flex gap-2 overflow-x-auto" role="radiogroup" aria-label={tr('Look of the card')}>
            {CARD_LOOKS.filter((l) => l.id !== 'photo' || card!.photo).map((l) => <button key={l.id} type="button" role="radio" aria-checked={style.look === l.id} onClick={() => void restyle({ look: l.id })} className={`h-11 shrink-0 rounded-xl px-4 text-sm ${style.look === l.id ? 'bg-white text-black' : 'bg-white/15'}`}>{tr(l.label)}</button>)}
          </div>
          <div className="flex gap-1 overflow-x-auto" role="radiogroup" aria-label={tr('Colour of the card')}>
            {CARD_COLOURS.map((c) => <button key={c.hex} type="button" role="radio" aria-checked={style.colour === c.hex} aria-label={tr(c.label)} onClick={() => void restyle({ colour: c.hex })} className="grid size-11 shrink-0 place-items-center"><span className={`size-8 rounded-full border-2 ${style.colour === c.hex ? 'border-white ring-2 ring-white/50' : 'border-white/40'}`} style={{ background: c.hex }} /></button>)}
          </div>
        </div>
      )}
      {tool === 'paper' && cur.paper && <PaperPick dark value={cur.paper} onPick={(id) => void repaper(id)} />}
      {tool === 'layout' && (
        <div className="space-y-2">
          <input ref={gallery} type="file" accept="image/heic,image/heif,image/*" multiple hidden onChange={(e) => void addPhotos(e.target.files)} />
          {photos.length < 2 && !cur.sheet ? (
            <button type="button" onClick={() => gallery.current?.click()} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-white/15 text-sm"><ImagePlus size={18} aria-hidden /> {tr('Add photos to put several on one story')}</button>
          ) : (
            <div className="flex gap-2 overflow-x-auto" role="radiogroup" aria-label={tr('Layout')}>
              <button type="button" role="radio" aria-checked={!cur.sheet} disabled={busy} onClick={() => cur.sheet && takeApart()} className={`flex h-[68px] w-[68px] shrink-0 flex-col items-center justify-center gap-1 rounded-xl text-xs ${cur.sheet ? 'bg-white/15' : 'bg-white/30'}`}><Split size={22} aria-hidden /> {tr('Separate')}</button>
              {LAYOUTS.map((l) => (
                <button key={l.id} type="button" role="radio" aria-checked={cur.sheet?.layout === l.id} disabled={busy} onClick={() => void layOut(l.id)} className={`flex h-[68px] w-[68px] shrink-0 flex-col items-center justify-center gap-1 rounded-xl text-xs ${cur.sheet?.layout === l.id ? 'bg-white/30' : 'bg-white/15'}`}>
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
        <StickerTray onAdd={(o) => (add(o), setTool(''))} />
      )}
      {tool === 'filter' && (
        <FilterRow value={cur.extras.filter} onChange={(filter) => patch((i) => ({ ...i, extras: { ...i.extras, filter } }))} />
      )}
      {tool === 'more' && (
        <div className="max-h-[36dvh] overflow-y-auto rounded-2xl bg-surface p-2 text-ink-900">
          <Attach value={cur} onChange={attach} longest={15} onPlace={(name) => (add({ t: 'location', v: name.slice(0, 80), x: 0.5, y: 0.25 + 0.09 * overlays.filter((o) => o.t === 'location').length, s: 1 }), setTool(''), setNote(tr('Drag the place onto its photo. You can add more places.')))} />
        </div>
      )}

      {ready ? (
        <div className="flex overflow-x-auto">
          {onCard && bar('card', tr('Look'), Palette)}
          {cur.paper && bar('paper', tr('Look'), Palette, () => setTool(tool === 'paper' ? '' : 'paper'))}
          {bar('text', tr('Text'), Type, () => (add({ t: 'text', v: '', x: 0.5, y: 0.5, s: 1.4, c: paperOf(cur.paper)?.ink ?? 'white' }), setTool('')))}
          {bar('sticker', tr('Stickers'), Sticker)}
          {bar('pen', tr('Draw'), Pen)}
          {bar('ask', tr('Ask'), CircleQuestionMark)}
          {bar('filter', tr('Filters'), Wand2)}
          {!onCard && (cur.sheet || isPhoto(cur)) && bar('layout', tr('Layout'), LayoutTemplate)}
          {bar('more', tr('More'), Plus)}
        </div>
      ) : (
        <input value={cur.caption} maxLength={200} onChange={(e) => patch((i) => ({ ...i, caption: e.target.value }))} placeholder={tr('Add a few words (optional)')} aria-label={tr('Words on your story')} className="h-11 rounded-xl bg-white/15 px-4 text-base text-white placeholder:text-white/60" />
      )}

      <div className="flex gap-2">
        <AudiencePick dark value={seen.value} onChange={seen.change} />
        <Button className="shrink-0 px-6!" busy={busy} onClick={share}>{tr('Share')}</Button>
      </div>
      {streak && streak.days > 0 && <Streak days={streak.days} today={streak.today} />}
      <p role="status" className="text-center text-xs text-white/70">{note || (penFull(drawn) && tool === 'pen' ? tr('The drawing is full. Take a line away to go on.') : tr('Haatmilao AI looks at stories first. Only nudity is blurred until somebody taps.'))}</p>
    </div>,
    document.body,
  )
}

/** Seven marks: one for each day in a row with a story. */
function Streak({ days, today }: { days: number; today: boolean }) {
  const full = days % 7 || 7
  return (
    <p className="flex items-center justify-center gap-2 text-xs text-white/85">
      <span className="flex gap-1" aria-hidden>{Array.from({ length: 7 }, (_, i) => <span key={i} className={`h-1.5 w-4 rounded-lg ${i < full ? 'bg-[#ffc23d]' : 'bg-white/25'}`} />)}</span>
      {today ? (days === 1 ? tr('Day 1 with a story') : tr('{n} days in a row with a story', { n: days })) : tr('Share today and it is {n} days in a row', { n: days + 1 })}
    </p>
  )
}
