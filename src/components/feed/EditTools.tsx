// Tools that the story editor and the photo editor of posts share: the bar of the chosen thing, stickers, filters.
import { Minus, Plus, RotateCcw, RotateCw, Trash2, type LucideIcon } from 'lucide-react'
import { FILTERS, STICKERS, STYLES, TEXT_COLOURS, type Overlay } from '../../lib/extras'
import { t } from '../../lib/i18n'
import { EmojiPicker } from '../tour/EmojiPicker'
import { STICKER_ART } from './StoryStage'

const small = 'grid size-11 shrink-0 place-items-center rounded-xl bg-white/15'

/** bigger, turned, another colour, away; and the words of a text */
export function ThingBar({ o, onChange, onRemove }: { o: Overlay; onChange: (p: Partial<Overlay>) => void; onRemove: () => void }) {
  return (
    <>
      <div className="flex items-center gap-2 overflow-x-auto">
        <button type="button" className={small} aria-label={t('Smaller')} onClick={() => onChange({ s: o.s - 0.2 })}><Minus size={18} aria-hidden /></button>
        <button type="button" className={small} aria-label={t('Bigger')} onClick={() => onChange({ s: o.s + 0.2 })}><Plus size={18} aria-hidden /></button>
        <button type="button" className={small} aria-label={t('Turn left')} onClick={() => onChange({ r: (o.r ?? 0) - 15 })}><RotateCcw size={18} aria-hidden /></button>
        <button type="button" className={small} aria-label={t('Turn right')} onClick={() => onChange({ r: (o.r ?? 0) + 15 })}><RotateCw size={18} aria-hidden /></button>
        {o.t === 'text' && (
          <>
            <button type="button" className="h-11 min-w-16 shrink-0 rounded-xl bg-white/15 px-2 text-sm" aria-label={t('Way of writing')} onClick={() => onChange({ f: STYLES[(STYLES.findIndex((f) => f.id === (o.f ?? 'plain')) + 1) % STYLES.length].id })}>{t(STYLES.find((f) => f.id === (o.f ?? 'plain'))!.label)}</button>
            <button type="button" className={small} aria-label={t('Change colour')} onClick={() => { const c = Object.keys(TEXT_COLOURS); onChange({ c: c[(c.indexOf(o.c ?? 'white') + 1) % c.length] }) }}>
              <span className="size-5 rounded-full border border-white" style={{ background: TEXT_COLOURS[o.c ?? 'white'] }} />
            </button>
          </>
        )}
        <button type="button" className={`${small} ml-auto`} aria-label={t('Remove')} onClick={() => onRemove()}><Trash2 size={18} aria-hidden /></button>
      </div>
      {o.t === 'text' && <textarea rows={(o.v?.length ?? 0) > 40 || o.v?.includes('\n') ? 3 : 1} value={o.v ?? ''} maxLength={280} autoFocus onChange={(e) => onChange({ v: e.target.value })} placeholder={t('Type here')} aria-label={t('Words')} className="block min-h-11 w-full resize-none rounded-xl bg-white/15 px-4 py-2 text-base text-white placeholder:text-white/60" />}
    </>
  )
}

export function StickerTray({ onAdd }: { onAdd: (o: Overlay) => void }) {
  return (
    <div className="max-h-[34dvh] space-y-2 overflow-y-auto">
    <div className="flex flex-wrap gap-2">
      {STICKERS.map((id) => {
        const s = STICKER_ART[id]
        return <button key={id} type="button" onClick={() => onAdd({ t: 'sticker', v: id, x: 0.5, y: 0.35, s: 1 })} className="flex h-11 shrink-0 items-center gap-2 rounded-xl bg-white/15 px-4 text-sm"><s.icon size={16} aria-hidden /> {t(s.word)}</button>
      })}
    </div>
    <div className="rounded-2xl bg-surface p-2 text-ink-900"><EmojiPicker onPick={(e) => onAdd({ t: 'text', v: e, x: 0.5, y: 0.4, s: 2.4 })} /></div>
    </div>
  )
}

export function FilterRow({ value, onChange }: { value?: string; onChange: (id?: string) => void }) {
  return (
    <div className="flex gap-2 overflow-x-auto">
      {FILTERS.map((f) => <button key={f.id} type="button" aria-pressed={(value ?? '') === f.id} onClick={() => onChange(f.id || undefined)} className={`h-11 shrink-0 rounded-xl px-4 text-sm ${(value ?? '') === f.id ? 'bg-white text-black' : 'bg-white/15'}`}>{t(f.label)}</button>)}
    </div>
  )
}

export function ToolButton({ on, label, icon: Icon, onClick }: { on: boolean; label: string; icon: LucideIcon; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`flex min-h-11 min-w-[50px] flex-1 shrink-0 flex-col items-center justify-center gap-1 rounded-xl text-xs whitespace-nowrap ${on ? 'bg-white/20' : ''}`}>
      <Icon size={18} aria-hidden /> {label}
    </button>
  )
}
